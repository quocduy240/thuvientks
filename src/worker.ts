/**
 * Toán Khai Sáng — Cloudflare Workers Unified Edge Gateway
 * Pure Web Standard Runtime (Hono + D1 + KV + R2 + Assets SPA + Gemini REST + WebCrypto Auth).
 * Deploy: `npm run build && npx wrangler deploy`
 */

import { Hono } from "hono";
import {
  handleAiSolutionAndStudioWorkerRoutes,
  runAutonomousAiSolverBatch,
  type AiAndStudioBindings,
} from "./infrastructure/cloudflare/aiSolutionAndStudioWorkerRoutes";
import {
  handleWorkerLibraryRoutes,
  type LibraryWorkerBindings,
} from "./infrastructure/cloudflare/libraryWorkerRoutes";
import {
  createCv7991HonoApp,
  type Cv7991WorkerBindings,
} from "./modules/cv7991/cv7991HonoApp";
import {
  authenticateRequest,
  buildCorsHeaders,
  isAdminAuthorized,
  requireMutationAuth,
} from "./worker/middleware/corsAndAuth";
import {
  createTenantThemeRouter,
  resolveTenantFromRequest,
} from "./worker/middleware/tenantResolver";
import { createAiGatewayRouter } from "./worker/routes/aiGateway";
import { createHealthAndAssetsRouter } from "./worker/routes/healthAndAssets";
import { createMemberAndVneduRouter } from "./worker/routes/memberAndVnedu";
import { createMicroVideoJobsRouter } from "./worker/routes/microVideoJobs";
import { createUploadAndR2Router } from "./worker/routes/uploadAndR2";
import { createWorkspaceAndShareRouter } from "./worker/routes/workspaceAndShare";
import { createZpdRadarRouter } from "./worker/routes/zpdRadar";
import type { Env, ExecutionContext, WorkerHonoVariables } from "./worker/types";
import { invalidateKvKeys, jsonResponse } from "./worker/utils/edgeUtils";

export { ArenaRoomDurableObject } from "./worker/durable-objects/ArenaRoomDurableObject";

export type {
  AuthContext,
  D1Database,
  D1PreparedStatement,
  D1Result,
  Env,
  ExecutionContext,
  Fetcher,
  KVNamespace,
  R2Bucket,
  R2ObjectBody,
  VerifiedFirebaseUser,
} from "./worker/types";

function isPublicReadWithoutAuthCtx(method: string, pathname: string): boolean {
  if (method !== "GET") return false;
  return (
    pathname === "/api/health" ||
    pathname === "/api/files" ||
    pathname.startsWith("/api/files/") ||
    pathname.startsWith("/api/cf/media/") ||
    pathname === "/api/items" ||
    pathname === "/api/cf/snapshot" ||
    pathname === "/api/cf/live-sessions" ||
    /^\/api\/cf\/share\/[^/]+$/.test(pathname) ||
    pathname === "/api/cf/feature-config" ||
    pathname === "/api/cf/tenant-theme" ||
    pathname === "/api/cf/zpd/weaknesses" ||
    pathname === "/api/cf/zpd/remedial-questions" ||
    /^\/api\/cf\/arena\/[^/]+\/ws$/.test(pathname)
  );
}

function isCv7991Path(pathname: string): boolean {
  return (
    pathname === "/api/cv7991/health" ||
    pathname.startsWith("/api/cv7991/") ||
    pathname === "/api/categories" ||
    pathname === "/api/exams" ||
    pathname.startsWith("/api/exams/") ||
    pathname === "/api/blueprints" ||
    pathname.startsWith("/api/matrix/") ||
    pathname.startsWith("/api/admin/")
  );
}

function isAiStudioPath(pathname: string): boolean {
  return (
    pathname === "/api/cf/library/track-attempt" ||
    pathname === "/api/cf/library/preview-import" ||
    pathname === "/api/cf/library/commit-import" ||
    pathname.startsWith("/api/cf/ai-library/") ||
    pathname.startsWith("/api/cf/admin/ai-solver/") ||
    pathname.startsWith("/api/exam-studio/") ||
    pathname === "/api/library" ||
    pathname === "/api/library/resources" ||
    pathname === "/api/platform/config"
  );
}

const apiApp = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

apiApp.use("/api/*", async (c, next) => {
  const cors = buildCorsHeaders(c.req.raw, c.env);
  c.set("cors", cors);
  const tenant = await resolveTenantFromRequest(c.req.raw, c.env);
  c.set("tenant", tenant);
  const pathname = new URL(c.req.raw.url).pathname;

  if (!isPublicReadWithoutAuthCtx(c.req.method, pathname)) {
    const authCtx = await authenticateRequest(c.req.raw, c.env);
    c.set("authCtx", authCtx);
    const authBlock = requireMutationAuth(pathname, c.req.method, authCtx, cors);
    if (authBlock) return authBlock;
  }

  await next();
});

apiApp.route("/", createHealthAndAssetsRouter());
apiApp.route("/", createTenantThemeRouter());
apiApp.route("/", createUploadAndR2Router());
apiApp.route("/", createMemberAndVneduRouter());
apiApp.route("/", createWorkspaceAndShareRouter());
apiApp.route("/", createAiGatewayRouter());
apiApp.route("/", createZpdRadarRouter());
apiApp.route("/", createMicroVideoJobsRouter());

apiApp.get("/api/cf/arena/:matchId/ws", async (c) => {
  const cors = c.get("cors");
  if (!c.env.ARENA_ROOM) {
    return jsonResponse(
      { error: "Phòng thi Live WebSocket chưa kích hoạt binding ARENA_ROOM Durable Object." },
      503,
      cors,
    );
  }
  const matchId = c.req.param("matchId");
  const tenant = c.get("tenant");
  const scopedKey = `${tenant?.tenantId || "tks-national"}:${matchId}`;
  const id = c.env.ARENA_ROOM.idFromName(scopedKey);
  const stub = c.env.ARENA_ROOM.get(id);
  const upstreamUrl = new URL(c.req.raw.url);
  if (tenant?.tenantId && !upstreamUrl.searchParams.has("tenantId")) {
    upstreamUrl.searchParams.set("tenantId", tenant.tenantId);
  }
  return stub.fetch(new Request(upstreamUrl.toString(), c.req.raw));
});

apiApp.all("/api/*", async (c) => {
  const cors = c.get("cors");
  const url = new URL(c.req.raw.url);
  const pathname = url.pathname;

  if (isCv7991Path(pathname)) {
    const honoApp = createCv7991HonoApp();
    const honoRes = await honoApp.fetch(
      c.req.raw,
      c.env as unknown as Cv7991WorkerBindings,
      c.executionCtx as unknown as Parameters<typeof honoApp.fetch>[2],
    );
    const mergedHeaders = new Headers(honoRes.headers);
    for (const [k, v] of Object.entries(cors)) {
      mergedHeaders.set(k, v);
    }
    return new Response(honoRes.body, {
      status: honoRes.status,
      statusText: honoRes.statusText,
      headers: mergedHeaders,
    });
  }

  const authCtx = c.get("authCtx") || (await authenticateRequest(c.req.raw, c.env));
  const user = authCtx.firebaseUser;

  if (isAiStudioPath(pathname)) {
    const adminOk = await isAdminAuthorized(c.env, authCtx);
    let staffOk = adminOk;
    if (!staffOk && user && user.emailVerified) {
      const uRow = await c.env.DB.prepare("SELECT persona_mode, access_status FROM users WHERE uid = ?")
        .bind(user.uid)
        .first<{ persona_mode?: string; access_status?: string }>()
        .catch(() => null);
      staffOk = Boolean(
        !uRow ||
          ((uRow.persona_mode === "teacher" || uRow.persona_mode === "volunteer") &&
            uRow.access_status !== "revoked"),
      );
    }
    const aiStudioResp = await handleAiSolutionAndStudioWorkerRoutes({
      request: c.req.raw,
      pathname,
      url,
      env: c.env as unknown as AiAndStudioBindings,
      ctx: c.executionCtx,
      cors,
      user: user ? { uid: user.uid, email: user.email, name: user.name } : null,
      isAdmin: adminOk,
      isStaff: staffOk,
      jsonResponse,
    });
    if (aiStudioResp) return aiStudioResp;
  }

  if (pathname.startsWith("/api/cf/library")) {
    const adminOk = await isAdminAuthorized(c.env, authCtx);
    const tenant = c.get("tenant");
    const libResp = await handleWorkerLibraryRoutes({
      request: c.req.raw,
      pathname,
      url,
      env: c.env as unknown as LibraryWorkerBindings,
      ctx: c.executionCtx,
      cors,
      user: user ? { uid: user.uid, email: user.email, name: user.name } : null,
      isAdmin: adminOk,
      tenantId: tenant?.tenantId || "tks-national",
      jsonResponse,
      invalidateKvKeys: (execCtx, kv, keys) =>
        invalidateKvKeys(execCtx as ExecutionContext, kv as unknown as Env["KV"], keys),
    });
    if (libResp) return libResp;
  }

  return jsonResponse({ error: "Edge endpoint not found" }, 404, cors);
});

async function serveSpaAsset(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  if (!env.ASSETS) {
    return jsonResponse({ error: "ASSETS binding chưa sẵn sàng." }, 404, cors);
  }
  const pathname = new URL(request.url).pathname;
  const assetRes = await env.ASSETS.fetch(request);
  const ct = assetRes.headers.get("Content-Type") || "";
  const isStaticAssetRequest =
    pathname.startsWith("/assets/") ||
    /\.(?:js|mjs|css|map|json|woff2?|ttf|png|jpe?g|svg|webp|ico|webmanifest)$/i.test(pathname);

  if (isStaticAssetRequest && ct.includes("text/html")) {
    return new Response("Asset version expired or not found", {
      status: 404,
      headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const headers = new Headers(assetRes.headers);
  if (
    pathname === "/" ||
    pathname.endsWith(".html") ||
    pathname === "/sw.js" ||
    pathname === "/registerSW.js" ||
    pathname === "/manifest.webmanifest"
  ) {
    headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
  } else if (pathname.startsWith("/assets/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  return new Response(assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const cors = buildCorsHeaders(request, env);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith("/api/")) {
      return serveSpaAsset(request, env, cors);
    }
    return apiApp.fetch(request, env, ctx as unknown as Parameters<typeof apiApp.fetch>[2]);
  },

  async scheduled(_controller: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runAutonomousAiSolverBatch(env as unknown as AiAndStudioBindings, {
        triggerSource: "cron",
        mode: "auto",
      }).catch(() => undefined),
    );
  },
};
