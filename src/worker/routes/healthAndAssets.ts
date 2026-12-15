/**
 * Hono Router: Health Check, R2 Public Media Streaming, Items CRUD, Snapshot & Admin Session Auth.
 */

import { Hono } from "hono";
import { isSafeHttpOrRelativeUrl } from "../../core/ai-security";
import type { Env, ExecutionContext, WorkerHonoVariables } from "../types";
import {
  checkRateLimit,
  invalidateEdgeCaches,
  jsonResponse,
  matchEdgeCache,
  putEdgeCache,
} from "../utils/edgeUtils";
import {
  authenticateRequest,
  buildCorsHeaders,
  clearAdminSessionCookie,
  createAdminSessionCookie,
  isAdminAuthorized,
  verifyTurnstileIfConfigured,
} from "../middleware/corsAndAuth";

export function createHealthAndAssetsRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.get("/api/health", (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    return jsonResponse({ ok: true, timestamp: new Date().toISOString() }, 200, cors);
  });

  app.get("/api/files", async (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const authCtx = await authenticateRequest(c.req.raw, c.env);
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Unauthorized: Chỉ Quản trị viên mới có quyền xem danh sách tệp." }, 401, cors);
    }
    const rows = await c.env.DB.prepare(
      "SELECT id, tenant_id, object_key, public_url, content_type, size_bytes, created_at FROM media_assets ORDER BY created_at DESC LIMIT 100",
    ).all<Record<string, unknown>>();
    return jsonResponse({ ok: true, files: rows.results || [] }, 200, cors);
  });

  const handlePublicMediaStream = async (c: {
    req: { raw: Request };
    env: Env;
    executionCtx: ExecutionContext;
    get: (k: "cors") => Record<string, string>;
  }) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const edgeHit = await matchEdgeCache(c.req.raw);
    if (edgeHit) return edgeHit;

    const pathname = new URL(c.req.raw.url).pathname;
    const prefix = pathname.startsWith("/api/files/") ? "/api/files/" : "/api/cf/media/";
    const objectKey = decodeURIComponent(pathname.slice(prefix.length)).replace(/^\/+/, "");
    if (!objectKey || objectKey.includes("..")) {
      return jsonResponse({ error: "Đường dẫn tệp không hợp lệ." }, 400, cors);
    }
    const obj = await c.env.R2.get(objectKey);
    if (!obj || !obj.body) {
      return jsonResponse({ error: "Không tìm thấy tệp." }, 404, cors);
    }
    const headers = new Headers(cors);
    if (typeof obj.writeHttpMetadata === "function") {
      obj.writeHttpMetadata(headers);
    }
    const resolvedCt =
      headers.get("Content-Type") || obj.httpMetadata?.contentType || "application/octet-stream";
    headers.set("Content-Type", resolvedCt);
    if (resolvedCt.includes("svg") || resolvedCt.includes("html")) {
      headers.set("Content-Disposition", "attachment");
    }
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("etag", obj.httpEtag);
    headers.set("Cache-Control", "public, max-age=86400");
    const resp = new Response(obj.body, { status: 200, headers });
    putEdgeCache(c.executionCtx, c.req.raw, resp, "public, max-age=86400");
    return resp;
  };

  app.get("/api/files/*", (c) => handlePublicMediaStream(c));
  app.get("/api/cf/media/*", (c) => handlePublicMediaStream(c));

  app.get("/api/items", async (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const edgeHit = await matchEdgeCache(c.req.raw);
    if (edgeHit) return edgeHit;

    const cacheKey = "cache:items:all";
    const cached = await c.env.KV.get<unknown[]>(cacheKey, "json");
    if (cached) {
      const resp = jsonResponse(
        { data: cached },
        200,
        cors,
        { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" },
      );
      putEdgeCache(c.executionCtx, c.req.raw, resp, "public, max-age=30, stale-while-revalidate=60");
      return resp;
    }
    const { results } = await c.env.DB.prepare("SELECT * FROM items ORDER BY id DESC").all();
    c.executionCtx.waitUntil(
      c.env.KV.put(cacheKey, JSON.stringify(results || []), { expirationTtl: 300 }).catch(() => undefined),
    );
    const resp = jsonResponse(
      { data: results || [] },
      200,
      cors,
      { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" },
    );
    putEdgeCache(c.executionCtx, c.req.raw, resp, "public, max-age=30, stale-while-revalidate=60");
    return resp;
  });

  app.get("/api/cf/snapshot", async (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const authCtx = await authenticateRequest(c.req.raw, c.env);
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Unauthorized: Chỉ Quản trị viên mới có quyền xem thống kê hệ thống." }, 401, cors);
    }
    const [tenants, learners, exams, questions, media, live, aiAgg] = await Promise.all([
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM tenants").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM learners").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM exams").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM questions").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM media_assets").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM live_sessions").first<{ cnt: number }>(),
      c.env.DB.prepare(
        "SELECT COUNT(*) AS entries, COALESCE(SUM(hit_count), 0) AS hits, COALESCE(SUM(estimated_tokens_saved), 0) AS saved FROM ai_response_cache",
      ).first<{ entries: number; hits: number; saved: number }>(),
    ]);

    return jsonResponse(
      {
        mode: "cloudflare_worker",
        d1TablesReady: 16,
        tenantsCount: tenants?.cnt || 0,
        learnersCount: learners?.cnt || 0,
        examsCount: exams?.cnt || 0,
        questionsCount: questions?.cnt || 0,
        mediaMirroredCount: media?.cnt || 0,
        mediaExternalPendingCount: 0,
        liveSessionsCount: live?.cnt || 0,
        aiCache: {
          totalEntries: aiAgg?.entries || 0,
          totalHits: aiAgg?.hits || 0,
          estimatedTokensSaved: aiAgg?.saved || 0,
          lastUpdatedAt: new Date().toISOString(),
        },
      },
      200,
      cors,
      { "Cache-Control": "private, no-store" },
    );
  });

  app.get("/api/auth/session", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const googleAdminOk = Boolean(
      authCtx.firebaseUser?.emailVerified && (await isAdminAuthorized(c.env, authCtx)),
    );
    return jsonResponse(
      {
        authenticated: authCtx.isAdminToken || googleAdminOk,
        configured: Boolean((c.env.ADMIN_TOKEN || "").trim()) || true,
        authMethod: authCtx.isAdminToken ? "token" : googleAdminOk ? "google" : null,
        googleAdminEmail: googleAdminOk ? authCtx.firebaseUser?.email || null : null,
      },
      200,
      cors,
    );
  });

  app.post("/api/auth/logout", (c) => {
    const cors = c.get("cors");
    return jsonResponse(
      { success: true },
      200,
      cors,
      { "Set-Cookie": clearAdminSessionCookie(c.req.raw) },
    );
  });

  app.post("/api/auth/verify", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const rateKey = c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`auth-verify:${rateKey}`, 10)) {
      return jsonResponse({ success: false, error: "Thử đăng nhập quá nhiều lần. Vui lòng đợi 1 phút." }, 429, cors);
    }
    if (!c.env.ADMIN_TOKEN) {
      return jsonResponse(
        { success: false, error: "Tính năng quản trị hệ thống chưa được kích hoạt." },
        503,
        cors,
      );
    }
    const turnstileHeader = c.req.header("CF-Turnstile-Token");
    if (!(await verifyTurnstileIfConfigured(turnstileHeader, c.req.header("CF-Connecting-IP") || null, c.env))) {
      return jsonResponse({ success: false, error: "Xác minh bảo mật không thành công." }, 403, cors);
    }
    if (!authCtx.isAdminToken) {
      return jsonResponse({ success: false, error: "Mã xác thực quản trị không đúng." }, 401, cors);
    }
    const cookie = await createAdminSessionCookie(c.env, c.req.raw);
    return jsonResponse({ success: true }, 200, cors, { "Set-Cookie": cookie });
  });

  app.post("/api/items", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ success: false, error: "Chỉ Quản trị viên đã xác thực mới có quyền thêm học liệu." }, 403, cors);
    }
    const body = (await c.req.json()) as { title?: string; description?: string; image_url?: string };
    const title = String(body.title || "").trim().slice(0, 200);
    if (!title) return jsonResponse({ error: "Thiếu tiêu đề học liệu." }, 400, cors);
    const imageUrl = body.image_url ? String(body.image_url).trim().slice(0, 500) : "";
    if (imageUrl && !isSafeHttpOrRelativeUrl(imageUrl)) {
      return jsonResponse({ error: "Liên kết hình ảnh không hợp lệ." }, 400, cors);
    }
    const res = await c.env.DB.prepare("INSERT INTO items (title, description, image_url) VALUES (?, ?, ?)")
      .bind(title, String(body.description || "").slice(0, 2000), imageUrl)
      .run();
    const origin = new URL(c.req.raw.url).origin;
    invalidateEdgeCaches(c.executionCtx, c.env, origin, ["cache:items:all"], ["/api/items"]);
    return jsonResponse({ success: true, meta: res.meta }, 201, cors);
  });

  app.put("/api/items", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ success: false, error: "Chỉ Quản trị viên đã xác thực mới có quyền sửa học liệu." }, 403, cors);
    }
    const id = c.req.query("id");
    const body = (await c.req.json()) as { title?: string; description?: string; image_url?: string };
    const title = String(body.title || "").trim().slice(0, 200);
    if (!id || !title) return jsonResponse({ error: "Thiếu id hoặc title" }, 400, cors);
    await c.env.DB.prepare("UPDATE items SET title = ?, description = ?, image_url = ? WHERE id = ?")
      .bind(title, String(body.description || "").slice(0, 2000), String(body.image_url || "").slice(0, 500), id)
      .run();
    const origin = new URL(c.req.raw.url).origin;
    invalidateEdgeCaches(c.executionCtx, c.env, origin, ["cache:items:all"], ["/api/items"]);
    return jsonResponse({ success: true }, 200, cors);
  });

  app.delete("/api/items", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ success: false, error: "Chỉ Quản trị viên đã xác thực mới có quyền xóa học liệu." }, 403, cors);
    }
    const id = c.req.query("id");
    if (!id) return jsonResponse({ error: "Thiếu id" }, 400, cors);
    await c.env.DB.prepare("DELETE FROM items WHERE id = ?").bind(id).run();
    const origin = new URL(c.req.raw.url).origin;
    invalidateEdgeCaches(c.executionCtx, c.env, origin, ["cache:items:all"], ["/api/items"]);
    return jsonResponse({ success: true }, 200, cors);
  });

  return app;
}
