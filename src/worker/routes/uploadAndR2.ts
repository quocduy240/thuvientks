/**
 * Hono Router: R2 Upload/Delete, Admin D1 Seed Metadata & External Media Mirroring.
 */

import { Hono } from "hono";
import {
  ensureCanonicalLibrarySchema,
  type LibraryWorkerBindings,
} from "../../infrastructure/cloudflare/libraryWorkerRoutes";
import { isAdminAuthorized } from "../middleware/corsAndAuth";
import type { D1PreparedStatement, Env, WorkerHonoVariables } from "../types";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  getUploadExtension,
  inferContentType,
  invalidateEdgeCaches,
  invalidateKvKeys,
  isSafeHttpsExternalUrl,
  jsonResponse,
  safeJsonParse,
  sanitizeUploadKey,
  sha256Hex,
} from "../utils/edgeUtils";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export function createUploadAndR2Router() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.post("/api/upload", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ success: false, error: "Chỉ Quản trị viên đã xác thực mới có quyền tải tệp lên kho." }, 403, cors);
    }

    let formData: FormData;
    try {
      formData = await c.req.raw.formData();
    } catch {
      return jsonResponse({ error: "Yêu cầu multipart/form-data hợp lệ." }, 400, cors);
    }

    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      return jsonResponse({ error: "Thiếu trường 'file' trong formData." }, 400, cors);
    }

    const file = fileEntry as File;
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return jsonResponse(
        { error: `Kích thước tệp phải từ 1 byte đến ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB.` },
        400,
        cors,
      );
    }

    const tenantId = String(formData.get("tenantId") || "tks-national").slice(0, 64);
    const safeName = sanitizeUploadKey(file.name);
    const ext = getUploadExtension(safeName);
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      return jsonResponse(
        { error: "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận PNG, JPG, WEBP, PDF, MP3, WAV, M4A." },
        400,
        cors,
      );
    }

    const uniqueId = crypto.randomUUID();
    const objectKey = `uploads/${Date.now()}-${uniqueId}-${safeName}`;
    const contentType = inferContentType(safeName);
    const buffer = await file.arrayBuffer();
    const digest = (await sha256Hex(buffer)).slice(0, 32);
    const publicUrl = `/api/files/${objectKey}`;

    await c.env.R2.put(objectKey, buffer, { httpMetadata: { contentType } });

    await c.env.DB.prepare(
      `INSERT INTO media_assets (id, tenant_id, object_key, public_url, source_url, content_type, size_bytes, sha256, visibility)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'public_cdn')`,
    )
      .bind(`asset-${uniqueId.slice(0, 12)}`, tenantId, objectKey, publicUrl, contentType, buffer.byteLength, digest)
      .run();

    const origin = new URL(c.req.raw.url).origin;
    invalidateEdgeCaches(c.executionCtx, c.env, origin, ["cache:files_list", "cache:snapshot"], ["/api/cf/snapshot"]);
    return jsonResponse(
      {
        ok: true,
        success: true,
        id: `asset-${uniqueId.slice(0, 12)}`,
        key: objectKey,
        objectKey,
        url: publicUrl,
        contentType,
        sizeBytes: buffer.byteLength,
      },
      201,
      cors,
    );
  });

  app.delete("/api/files/*", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Chỉ Quản trị viên đã xác thực mới có quyền xóa tệp." }, 403, cors);
    }
    const pathname = new URL(c.req.raw.url).pathname;
    const objectKey = decodeURIComponent(pathname.slice("/api/files/".length)).replace(/^\/+/, "");
    if (!objectKey || objectKey.includes("..")) {
      return jsonResponse({ error: "Invalid object key" }, 400, cors);
    }
    await c.env.R2.delete(objectKey);
    await c.env.DB.prepare("DELETE FROM media_assets WHERE object_key = ?").bind(objectKey).run();
    const origin = new URL(c.req.raw.url).origin;
    invalidateEdgeCaches(
      c.executionCtx,
      c.env,
      origin,
      ["cache:files_list", "cache:snapshot"],
      [`/api/files/${objectKey}`, "/api/cf/snapshot"],
    );
    return jsonResponse({ ok: true, deletedKey: objectKey }, 200, cors);
  });

  app.post("/api/cf/admin/seed-d1", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới có quyền đồng bộ dữ liệu." }, 403, cors);
    }
    await ensureCanonicalLibrarySchema(c.env.DB as unknown as LibraryWorkerBindings["DB"]);
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO tenants (id, slug, name, org_type, active_stages)
       VALUES ('tks-national', 'toankhaisang-hub', 'Hệ sinh thái Toán Khai Sáng Toàn quốc', 'national_hub', '["preschool","primary","middle","high"]')`,
    ).run();

    const body = (await c.req.json().catch(() => ({}))) as { mediaUrls?: string[] };
    const discoveredUrls = new Set<string>();
    if (Array.isArray(body.mediaUrls)) {
      for (const u of body.mediaUrls) {
        if (typeof u === "string" && isSafeHttpsExternalUrl(u.trim())) {
          discoveredUrls.add(u.trim());
        }
      }
    }

    const qMediaRows = await c.env.DB.prepare(
      "SELECT media_urls_json, content FROM questions WHERE deleted_at IS NULL AND (media_urls_json LIKE '%https://%' OR content LIKE '%https://%') LIMIT 1000",
    ).all<{ media_urls_json: string | null; content: string | null }>();

    const httpsUrlPattern = /https:\/\/[^\s"'<>)\]]+/gi;
    for (const row of qMediaRows.results || []) {
      const mediaArr = safeJsonParse<string[]>(row.media_urls_json, []);
      for (const u of mediaArr) {
        if (typeof u === "string" && isSafeHttpsExternalUrl(u)) discoveredUrls.add(u);
      }
      const contentMatches = (row.content || "").match(httpsUrlPattern) || [];
      for (const m of contentMatches) {
        if (/\.(png|jpg|jpeg|webp|gif|mp3|wav)(\?|$)/i.test(m) && isSafeHttpsExternalUrl(m)) {
          discoveredUrls.add(m);
        }
      }
    }

    let mediaRegistered = 0;
    const mediaStmts: D1PreparedStatement[] = [];
    for (const sourceUrl of Array.from(discoveredUrls).slice(0, 150)) {
      const existingMedia = await c.env.DB.prepare(
        "SELECT id FROM media_assets WHERE source_url = ? LIMIT 1",
      )
        .bind(sourceUrl)
        .first<{ id: string }>();
      if (existingMedia) continue;
      const cleanUrl = sourceUrl.split("?")[0] || "";
      const extMatch = cleanUrl.match(/\.([a-zA-Z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : "png";
      const safeExt = ["png", "jpg", "jpeg", "webp", "gif", "mp3", "wav"].includes(ext) ? ext : "png";
      const contentType =
        safeExt === "mp3"
          ? "audio/mpeg"
          : safeExt === "wav"
            ? "audio/wav"
            : safeExt === "jpg" || safeExt === "jpeg"
              ? "image/jpeg"
              : `image/${safeExt}`;
      const assetId = `media-${crypto.randomUUID().slice(0, 12)}`;
      const objectKey = `mirror/${assetId}.${safeExt}`;
      mediaStmts.push(
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO media_assets (id, tenant_id, object_key, source_url, content_type, size_bytes)
           VALUES (?, 'tks-national', ?, ?, ?, 0)`,
        ).bind(assetId, objectKey, sourceUrl, contentType),
      );
      mediaRegistered++;
    }
    for (let i = 0; i < mediaStmts.length; i += 30) {
      await c.env.DB.batch(mediaStmts.slice(i, i + 30));
    }

    const [exams, questions, learners] = await Promise.all([
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM exams WHERE deleted_at IS NULL").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM questions WHERE deleted_at IS NULL").first<{ cnt: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM learners").first<{ cnt: number }>(),
    ]);

    c.executionCtx.waitUntil(c.env.KV.put("kv:library:version", String(Date.now())).catch(() => undefined));
    invalidateKvKeys(c.executionCtx, c.env.KV, ["cache:snapshot", "cache:library:stats:v2"]);
    return jsonResponse(
      {
        ok: true,
        examsSeeded: exams?.cnt || 0,
        questionsSeeded: questions?.cnt || 0,
        learnersSeeded: learners?.cnt || 0,
        mediaRegistered,
        message: `Đã đồng bộ cơ sở dữ liệu (${exams?.cnt || 0} đề, ${questions?.cnt || 0} câu hỏi, ${mediaRegistered} tệp media mới).`,
      },
      200,
      cors,
    );
  });

  app.post("/api/cf/admin/mirror-media", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới có quyền đồng bộ media." }, 403, cors);
    }
    const pending = await c.env.DB.prepare(
      "SELECT id, object_key, source_url, content_type FROM media_assets WHERE source_url IS NOT NULL AND (size_bytes IS NULL OR size_bytes = 0) LIMIT 30",
    ).all<{ id: string; object_key: string; source_url: string; content_type: string }>();

    let mirroredCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const sampleAssets: Array<{ sourceUrl: string; r2Url: string; objectKey: string }> = [];

    const rewriteQuestionUrls = async (sourceUrl: string, localUrl: string) => {
      await c.env.DB.prepare(
        `UPDATE questions
         SET media_urls_json = REPLACE(media_urls_json, ?, ?),
             content = REPLACE(content, ?, ?),
             updated_at = ?
         WHERE deleted_at IS NULL AND (media_urls_json LIKE ? OR content LIKE ?)`,
      )
        .bind(sourceUrl, localUrl, sourceUrl, localUrl, new Date().toISOString(), `%${sourceUrl}%`, `%${sourceUrl}%`)
        .run()
        .catch(() => undefined);
    };

    for (const item of pending.results || []) {
      if (!isSafeHttpsExternalUrl(item.source_url)) {
        failedCount++;
        continue;
      }
      const localUrl = `/api/files/${item.object_key}`;
      const existing = await c.env.R2.head(item.object_key);
      if (existing) {
        await c.env.DB.prepare("UPDATE media_assets SET size_bytes = ? WHERE id = ?")
          .bind(existing.size || 1, item.id)
          .run()
          .catch(() => undefined);
        await rewriteQuestionUrls(item.source_url, localUrl);
        skippedCount++;
        continue;
      }
      try {
        const resp = await fetch(item.source_url, { redirect: "error" });
        if (!resp.ok) {
          failedCount++;
          continue;
        }
        const respType = (resp.headers.get("content-type") || "").toLowerCase();
        if (respType && !respType.startsWith("image/") && !respType.startsWith("audio/")) {
          failedCount++;
          continue;
        }
        const buf = await resp.arrayBuffer();
        if (buf.byteLength <= 0 || buf.byteLength > 10 * 1024 * 1024) {
          failedCount++;
          continue;
        }
        await c.env.R2.put(item.object_key, buf, {
          httpMetadata: { contentType: respType || item.content_type },
        });
        await c.env.DB.prepare("UPDATE media_assets SET size_bytes = ? WHERE id = ?")
          .bind(buf.byteLength, item.id)
          .run();
        await rewriteQuestionUrls(item.source_url, localUrl);
        sampleAssets.push({ sourceUrl: item.source_url, r2Url: localUrl, objectKey: item.object_key });
        mirroredCount++;
      } catch {
        failedCount++;
      }
    }
    const remainingRow = await c.env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM media_assets WHERE source_url IS NOT NULL AND (size_bytes IS NULL OR size_bytes = 0)",
    ).first<{ cnt: number }>();
    const remainingPending = remainingRow?.cnt || 0;

    c.executionCtx.waitUntil(c.env.KV.put("kv:library:version", String(Date.now())).catch(() => undefined));
    invalidateKvKeys(c.executionCtx, c.env.KV, ["cache:snapshot", "cache:files_list", "cache:library:stats:v2"]);
    return jsonResponse(
      {
        ok: true,
        scannedUrls: (pending.results || []).length,
        mirroredCount,
        skippedCount,
        failedCount,
        remainingPending,
        sampleAssets,
        message: `Đã lưu ${mirroredCount} tệp media về kho lưu trữ nội bộ (bỏ qua ${skippedCount}, lỗi ${failedCount}${remainingPending > 0 ? `, còn ${remainingPending} URL chờ` : ""}).`,
      },
      200,
      cors,
    );
  });

  return app;
}
