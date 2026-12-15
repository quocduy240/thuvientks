/**
 * Hono Middleware & Helpers: Multi-Tenant Hostname Resolution + Strict Data Isolation.
 */

import { Hono } from "hono";
import type { Env, TenantThemeContext, WorkerHonoVariables } from "../types";
import { jsonResponse, safeJsonParse } from "../utils/edgeUtils";

export const DEFAULT_NATIONAL_TENANT: TenantThemeContext = {
  tenantId: "tks-national",
  hostname: "thuvien.toankhaisang.app",
  brandName: "Toán Khai Sáng",
  primaryColor: "#1d4ed8",
  logoUrl: null,
  isCustomDomain: false,
};

const NATIONAL_HOST_PATTERNS = new Set([
  "localhost",
  "127.0.0.1",
  "thuvien.toankhaisang.app",
  "toankhaisang.app",
  "www.toankhaisang.app",
]);

export function extractHostnameFromRequest(request: Request): string {
  const rawHost =
    request.headers.get("X-Forwarded-Host") ||
    request.headers.get("Host") ||
    new URL(request.url).hostname ||
    "";
  return rawHost.split(",")[0].trim().split(":")[0].toLowerCase();
}

export function isNationalPlatformHost(hostname: string): boolean {
  if (!hostname) return true;
  if (NATIONAL_HOST_PATTERNS.has(hostname)) return true;
  return (
    hostname.endsWith(".workers.dev") ||
    hostname.endsWith(".pages.dev") ||
    hostname.endsWith(".run.app")
  );
}

export function resolveTenantIsolationScope(tenantId: string): {
  sqlFilter: string;
  params: [string];
} {
  const safeTenantId = (tenantId || "tks-national").trim() || "tks-national";
  return {
    sqlFilter: "(visibility_scope = 'federated_global' OR tenant_id = ?)",
    params: [safeTenantId],
  };
}

export function canAccessTenantScopedRecord(
  record: { tenant_id?: unknown; visibility_scope?: unknown },
  currentTenantId: string,
): boolean {
  const scope = String(record.visibility_scope || "federated_global");
  if (scope === "federated_global") return true;
  const recordTenant = String(record.tenant_id || "tks-national");
  return recordTenant === (currentTenantId || "tks-national");
}

export async function resolveTenantFromRequest(
  request: Request,
  env: Env,
): Promise<TenantThemeContext> {
  const hostname = extractHostnameFromRequest(request);
  if (isNationalPlatformHost(hostname)) {
    return DEFAULT_NATIONAL_TENANT;
  }

  const kvStore = env.TENANT_HOST_MAP || env.KV;
  const kvKey = `tenant_host:${hostname}`;

  try {
    const cachedRaw = await kvStore.get(kvKey);
    if (cachedRaw) {
      const parsed = safeJsonParse<TenantThemeContext | null>(cachedRaw, null);
      if (parsed && parsed.tenantId) return parsed;
    }
  } catch {
    // Cache miss
  }

  try {
    const row = await env.DB.prepare(
      "SELECT tenant_id, brand_name, logo_r2_key, primary_color FROM tenant_domains WHERE hostname = ? AND is_active = 1 LIMIT 1",
    )
      .bind(hostname)
      .first<{
        tenant_id: string;
        brand_name: string;
        logo_r2_key: string | null;
        primary_color: string | null;
      }>();

    if (row && row.tenant_id) {
      const resolved: TenantThemeContext = {
        tenantId: row.tenant_id,
        hostname,
        brandName: row.brand_name || "Toán Khai Sáng",
        primaryColor: row.primary_color || "#1d4ed8",
        logoUrl: row.logo_r2_key ? `/api/files/${row.logo_r2_key.replace(/^\/+/, "")}` : null,
        isCustomDomain: true,
      };
      await kvStore.put(kvKey, JSON.stringify(resolved), { expirationTtl: 3600 }).catch(() => undefined);
      return resolved;
    }
  } catch {
    // Table optional before migration 0003 runs
  }

  return DEFAULT_NATIONAL_TENANT;
}

export function createTenantThemeRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.get("/api/cf/tenant-theme", async (c) => {
    const cors = c.get("cors");
    const tenant = c.get("tenant") || (await resolveTenantFromRequest(c.req.raw, c.env));
    return jsonResponse(
      { ok: true, tenant },
      200,
      cors,
      { "Cache-Control": "public, max-age=300" },
    );
  });

  return app;
}
