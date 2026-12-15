/**
 * Worker CORS, Mutation Auth Guard, Feature Entitlement Gates, Member Governance Schema & Turnstile.
 */

import {
  DEFAULT_FEATURE_ENTITLEMENTS,
  evaluateFeatureAccess,
  getFeatureTierFromConfig,
  normalizeFeatureEntitlementConfig,
  type FeatureEntitlementConfig,
  type FeatureKey,
} from "../../core/feature-entitlements";
import type { AuthContext, D1Database, Env } from "../types";
import { jsonResponse, safeJsonParse } from "../utils/edgeUtils";
import {
  authenticateRequest,
  clearAdminSessionCookie,
  createAdminSessionCookie,
  isAdminAuthorized,
  isRootAdminEmail,
  ROOT_ADMIN_EMAIL,
} from "./firebaseJwtAuth";

export {
  authenticateRequest,
  clearAdminSessionCookie,
  createAdminSessionCookie,
  isAdminAuthorized,
  isRootAdminEmail,
  ROOT_ADMIN_EMAIL,
};

export const FEATURE_CONFIG_KV_KEY = "config:feature_entitlements_v1";

export const DEFAULT_ALLOWED_ORIGINS = new Set([
  "https://thuvien.toankhaisang.app",
  "https://toankhaisang.app",
  "https://www.toankhaisang.app",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
]);

export function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Webhook-Signature",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
  if (
    origin &&
    (DEFAULT_ALLOWED_ORIGINS.has(origin) ||
      allowed.includes(origin) ||
      origin.endsWith(".run.app") ||
      origin.endsWith(".workers.dev") ||
      origin.endsWith(".pages.dev"))
  ) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
    headers["Vary"] = "Origin";
  }
  return headers;
}

let memberSchemaMigrated = false;

export async function ensureMemberGovernanceSchema(db: D1Database): Promise<void> {
  if (memberSchemaMigrated) return;
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS system_settings (
          setting_key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )`,
      )
      .run();

    const alterCols = [
      "ALTER TABLE users ADD COLUMN access_status TEXT NOT NULL DEFAULT 'pending'",
      "ALTER TABLE users ADD COLUMN plan_tier TEXT NOT NULL DEFAULT 'free'",
      "ALTER TABLE users ADD COLUMN identity_status TEXT NOT NULL DEFAULT 'unverified'",
      "ALTER TABLE users ADD COLUMN registered_role TEXT",
      "ALTER TABLE users ADD COLUMN school_name TEXT DEFAULT ''",
      "ALTER TABLE users ADD COLUMN grade_or_subject TEXT DEFAULT ''",
      "ALTER TABLE users ADD COLUMN phone TEXT DEFAULT ''",
      "ALTER TABLE users ADD COLUMN verification_detail TEXT DEFAULT ''",
      "ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN registration_completed INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN approved_by TEXT",
      "ALTER TABLE users ADD COLUMN approved_at TEXT",
    ];
    for (const stmt of alterCols) {
      await db.prepare(stmt).run().catch(() => undefined);
    }
    memberSchemaMigrated = true;
  } catch {
    // Non-fatal if schema already matches
  }
}

export async function loadFeatureConfigWorker(env: Env): Promise<FeatureEntitlementConfig> {
  try {
    const cached = await env.KV.get<FeatureEntitlementConfig>(FEATURE_CONFIG_KV_KEY, "json");
    if (cached && cached.teacher && cached.student) {
      return normalizeFeatureEntitlementConfig(cached);
    }
  } catch {
    // KV miss
  }
  try {
    await ensureMemberGovernanceSchema(env.DB);
    const row = await env.DB.prepare(
      "SELECT value_json FROM system_settings WHERE setting_key = 'feature_entitlements'",
    ).first<{ value_json: string }>();
    if (row?.value_json) {
      const parsed = normalizeFeatureEntitlementConfig(safeJsonParse(row.value_json, null));
      await env.KV.put(FEATURE_CONFIG_KV_KEY, JSON.stringify(parsed), {
        expirationTtl: 300,
      }).catch(() => undefined);
      return parsed;
    }
  } catch {
    // Fallback to default matrix
  }
  return DEFAULT_FEATURE_ENTITLEMENTS;
}

export async function enforceWorkerFeatureAccess(
  featureKey: FeatureKey,
  env: Env,
  authCtx: AuthContext,
  cors: Record<string, string>,
): Promise<Response | null> {
  if (authCtx.isAdminToken) return null;
  const user = authCtx.firebaseUser;
  if (user && user.emailVerified && isRootAdminEmail(user.email)) return null;

  const config = await loadFeatureConfigWorker(env);
  const tierRequired = getFeatureTierFromConfig(featureKey, config);
  if (tierRequired === "disabled") {
    return jsonResponse(
      { error: "Tính năng này hiện đang được Quản trị viên tạm đóng.", code: "feature_disabled" },
      403,
      cors,
    );
  }
  if (!user) return null;

  await ensureMemberGovernanceSchema(env.DB);
  const row = await env.DB.prepare(
    "SELECT is_admin, persona_mode, account_status, access_status, plan_tier FROM users WHERE uid = ?",
  )
    .bind(user.uid)
    .first<{
      is_admin: number;
      persona_mode: "student" | "teacher" | "volunteer";
      account_status: "active" | "suspended";
      access_status: "pending" | "approved" | "revoked" | null;
      plan_tier: "free" | "paid" | null;
    }>();

  if (row?.is_admin === 1 || !row) return null;

  const evalRes = evaluateFeatureAccess({
    featureKey,
    profile: {
      personaMode: row.persona_mode || "student",
      accountStatus: row.account_status || "active",
      accessStatus: row.access_status || "pending",
      planTier: row.plan_tier || "free",
    },
    isAdmin: false,
    config,
  });

  if (!evalRes.allowed) {
    return jsonResponse(
      {
        error: evalRes.reason || "Tài khoản chưa được cấp quyền sử dụng tính năng này.",
        code: evalRes.code,
        requiredTier: evalRes.tierRequired,
      },
      403,
      cors,
    );
  }
  return null;
}

export function requireMutationAuth(
  pathname: string,
  method: string,
  authCtx: AuthContext,
  cors: Record<string, string>,
): Response | null {
  const isMutation =
    method === "POST" || method === "PUT" || method === "DELETE" || pathname === "/api/upload";
  if (!isMutation) return null;

  if (
    pathname === "/api/cf/webhooks/vietqr" ||
    pathname === "/api/cf/webhooks/microvideo-ready" ||
    pathname === "/api/cf/zpd/record-attempt" ||
    pathname === "/api/cf/zpd/generate-15m-drill" ||
    pathname === "/api/auth/verify" ||
    pathname === "/api/auth/logout" ||
    pathname === "/api/cf/library/track-attempt" ||
    pathname === "/api/exam-studio/submissions" ||
    /^\/api\/exam-studio\/room\/[^/]+\/submit$/.test(pathname) ||
    pathname === "/api/cf/ai-library/solve-now" ||
    pathname === "/api/matrix/assemble" ||
    pathname === "/api/matrix/export" ||
    pathname.startsWith("/api/admin/")
  ) {
    return null;
  }

  if (
    pathname === "/api/upload" ||
    pathname.startsWith("/api/files/") ||
    pathname === "/api/items"
  ) {
    if (!authCtx.isAdminToken && !authCtx.firebaseUser) {
      return jsonResponse(
        { success: false, error: "Unauthorized: Yêu cầu đăng nhập Gmail Quản trị hoặc Mã xác thực hợp lệ." },
        401,
        cors,
      );
    }
    return null;
  }

  if (!authCtx.isAdminToken && !authCtx.firebaseUser) {
    return jsonResponse(
      { error: "Unauthorized: Yêu cầu Authorization Bearer Token hợp lệ." },
      401,
      cors,
    );
  }
  return null;
}

export async function verifyTurnstileIfConfigured(
  token: unknown,
  remoteIp: string | null,
  env: Env,
): Promise<boolean> {
  const secret = (env.CLOUDFLARE_TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) return true;
  const responseToken = typeof token === "string" ? token.trim() : "";
  if (!responseToken) return false;
  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", responseToken);
    if (remoteIp) form.set("remoteip", remoteIp);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}
