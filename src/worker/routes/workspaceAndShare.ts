/**
 * Hono Router: Live Sessions (mounted), Workspace Sync Map, Offline Submissions, Lesson Plans & Share Portal.
 */

import { Hono } from "hono";
import { buildCorsHeaders } from "../middleware/corsAndAuth";
import type { Env, WorkerHonoVariables } from "../types";
import { invalidateKvKeys, jsonResponse, safeJsonParse } from "../utils/edgeUtils";
import { createLiveSessionsRouter } from "./liveSessions";

export function createWorkspaceAndShareRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.route("/", createLiveSessionsRouter());

  app.get("/api/cf/workspace/sync-map", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const cacheKey = `cache:sync_map:${user.uid}`;
    const cached = await c.env.KV.get<Record<string, unknown>>(cacheKey, "json");
    if (cached) return jsonResponse({ ok: true, syncMap: cached, cached: true }, 200, cors);

    const row = await c.env.DB.prepare(
      "SELECT sync_map_json FROM external_class_links WHERE teacher_uid = ?",
    )
      .bind(user.uid)
      .first<{ sync_map_json: string }>();
    const syncMap = safeJsonParse<Record<string, unknown>>(row?.sync_map_json, {
      classroomToCourse: {},
      studentToGoogleUser: {},
      assignmentToCourseWork: {},
    });
    c.executionCtx.waitUntil(
      c.env.KV.put(cacheKey, JSON.stringify(syncMap), { expirationTtl: 300 }).catch(() => undefined),
    );
    return jsonResponse({ ok: true, syncMap, cached: false }, 200, cors);
  });

  app.put("/api/cf/workspace/sync-map", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const body = (await c.req.json()) as { syncMap?: Record<string, unknown> };
    const serialized = JSON.stringify(body?.syncMap || {}).slice(0, 250000);
    await c.env.DB.prepare(
      `INSERT INTO external_class_links (teacher_uid, sync_map_json, updated_at)
       VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(teacher_uid) DO UPDATE SET sync_map_json = excluded.sync_map_json, updated_at = excluded.updated_at`,
    )
      .bind(user.uid, serialized)
      .run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:sync_map:${user.uid}`]);
    return jsonResponse({ ok: true }, 200, cors);
  });

  app.post("/api/cf/submissions/sync", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const body = (await c.req.json()) as {
      idempotencyKey?: string;
      examId?: string;
      examTitle?: string;
      score10?: number;
      totalQuestions?: number;
      completedAt?: string;
      answers?: Record<string, string>;
    };
    const idempotencyKey = String(body.idempotencyKey || "").trim().slice(0, 140);
    const examId = String(body.examId || "").trim().slice(0, 140);
    if (!idempotencyKey || !examId) {
      return jsonResponse({ error: "Thiếu idempotencyKey hoặc examId." }, 400, cors);
    }
    const syncedAt = new Date().toISOString();
    const clampedScore = Math.max(0, Math.min(10, Number(body.score10 || 0)));
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO offline_submissions
       (idempotency_key, user_uid, exam_id, exam_title, score10, total_questions, answers_json, completed_at, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        idempotencyKey,
        user.uid,
        examId,
        String(body.examTitle || "Bài thi Toán Khai Sáng").slice(0, 240),
        clampedScore,
        Math.max(0, Number(body.totalQuestions || 0)),
        JSON.stringify(body.answers || {}).slice(0, 100000),
        String(body.completedAt || syncedAt),
        syncedAt,
      )
      .run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:submissions:${user.uid}`, "cache:snapshot"]);
    return jsonResponse({ ok: true, syncedAt }, 200, cors);
  });

  app.get("/api/cf/lesson-plans", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const cacheKey = `cache:lesson_plans:${user.uid}`;
    const cached = await c.env.KV.get<unknown[]>(cacheKey, "json");
    if (cached) return jsonResponse({ ok: true, lessonPlans: cached, cached: true }, 200, cors);

    const rows = await c.env.DB.prepare(
      `SELECT lp.*, asg.access_code AS quick_quiz_access_code
       FROM lesson_plans lp
       LEFT JOIN tks_exam_assignments asg ON asg.id = lp.quick_quiz_exam_id
       WHERE lp.author_uid = ?
       ORDER BY lp.updated_at DESC
       LIMIT 50`,
    )
      .bind(user.uid)
      .all<Record<string, unknown>>();
    const lessonPlans = (rows.results || []).map((r) => ({
      id: r.id,
      authorUid: r.author_uid,
      authorName: r.author_name,
      subjectName: r.subject_name,
      gradeLevel: r.grade_level,
      textbookSeries: r.textbook_series,
      lessonTitle: r.lesson_title,
      durationPeriods: r.duration_periods,
      objectives: safeJsonParse<Record<string, unknown>>(r.objectives_json, {}),
      equipment: r.equipment_text,
      activities: safeJsonParse<Record<string, unknown>>(r.activities_json, {}),
      homework: r.homework_text,
      quickQuizSeeds: safeJsonParse<unknown[]>(r.quick_quiz_seeds_json, []),
      interactiveEmbeds: safeJsonParse<unknown[]>(r.interactive_embeds_json, []),
      quickQuizExamId: r.quick_quiz_exam_id ? String(r.quick_quiz_exam_id) : undefined,
      quickQuizAccessCode: r.quick_quiz_access_code ? String(r.quick_quiz_access_code) : undefined,
      googleDocUrl: r.google_doc_url || undefined,
      googleSlidesUrl: r.google_slides_url || undefined,
      shareSlug: r.share_slug || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
    c.executionCtx.waitUntil(
      c.env.KV.put(cacheKey, JSON.stringify(lessonPlans), { expirationTtl: 120 }).catch(() => undefined),
    );
    return jsonResponse({ ok: true, lessonPlans, cached: false }, 200, cors);
  });

  app.post("/api/cf/lesson-plans", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const body = (await c.req.json()) as Record<string, unknown>;
    const id = String(body.id || `lp-${crypto.randomUUID().slice(0, 10)}`);
    const now = new Date().toISOString();
    await c.env.DB.prepare("ALTER TABLE lesson_plans ADD COLUMN interactive_embeds_json TEXT NOT NULL DEFAULT '[]'")
      .run()
      .catch(() => undefined);
    await c.env.DB.prepare("ALTER TABLE lesson_plans ADD COLUMN quick_quiz_exam_id TEXT").run().catch(() => undefined);
    await c.env.DB.prepare(
      `INSERT INTO lesson_plans (id, author_uid, author_name, subject_name, grade_level, textbook_series, lesson_title, duration_periods, objectives_json, equipment_text, activities_json, homework_text, quick_quiz_seeds_json, interactive_embeds_json, quick_quiz_exam_id, google_doc_url, google_slides_url, share_slug, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         subject_name = excluded.subject_name, grade_level = excluded.grade_level, textbook_series = excluded.textbook_series,
         lesson_title = excluded.lesson_title, duration_periods = excluded.duration_periods, objectives_json = excluded.objectives_json,
         equipment_text = excluded.equipment_text, activities_json = excluded.activities_json, homework_text = excluded.homework_text,
         quick_quiz_seeds_json = excluded.quick_quiz_seeds_json, interactive_embeds_json = excluded.interactive_embeds_json,
         quick_quiz_exam_id = excluded.quick_quiz_exam_id, google_doc_url = excluded.google_doc_url,
         google_slides_url = excluded.google_slides_url, share_slug = excluded.share_slug, updated_at = excluded.updated_at
       WHERE lesson_plans.author_uid = excluded.author_uid`,
    )
      .bind(
        id,
        user.uid,
        String(body.authorName || user.name),
        String(body.subjectName || "Toán học"),
        String(body.gradeLevel || "Lớp 12"),
        String(body.textbookSeries || "Kết nối tri thức"),
        String(body.lessonTitle || "Giáo án CV 5512"),
        Number(body.durationPeriods || 2),
        JSON.stringify(body.objectives || {}),
        String(body.equipment || ""),
        JSON.stringify(body.activities || {}),
        String(body.homework || ""),
        JSON.stringify(body.quickQuizSeeds || []),
        JSON.stringify(body.interactiveEmbeds || []),
        body.quickQuizExamId ? String(body.quickQuizExamId) : null,
        body.googleDocUrl ? String(body.googleDocUrl) : null,
        body.googleSlidesUrl ? String(body.googleSlidesUrl) : null,
        body.shareSlug ? String(body.shareSlug) : null,
        String(body.createdAt || now),
        now,
      )
      .run();

    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:lesson_plans:${user.uid}`]);
    return jsonResponse({ ok: true, lessonPlan: { ...body, id, authorUid: user.uid, updatedAt: now } }, 201, cors);
  });

  app.delete("/api/cf/lesson-plans/*", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const id = decodeURIComponent(new URL(c.req.raw.url).pathname.slice("/api/cf/lesson-plans/".length));
    await c.env.DB.prepare("DELETE FROM lesson_plans WHERE id = ? AND author_uid = ?").bind(id, user.uid).run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:lesson_plans:${user.uid}`]);
    return jsonResponse({ ok: true }, 200, cors);
  });

  app.get("/api/cf/share/:slug", async (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const slug = decodeURIComponent(c.req.param("slug"));
    const cacheKey = `cache:share:${slug}`;
    c.executionCtx.waitUntil(
      c.env.DB.prepare("UPDATE shared_resources SET view_count = view_count + 1 WHERE share_slug = ?")
        .bind(slug)
        .run()
        .catch(() => undefined),
    );
    const cached = await c.env.KV.get<Record<string, unknown>>(cacheKey, "json");
    if (cached) return jsonResponse({ ok: true, resource: cached, cached: true }, 200, cors);

    const row = await c.env.DB.prepare("SELECT * FROM shared_resources WHERE share_slug = ?")
      .bind(slug)
      .first<Record<string, unknown>>();
    if (!row) return jsonResponse({ error: "Không tìm thấy tài nguyên chia sẻ." }, 404, cors);
    const resource = {
      id: row.id,
      shareSlug: row.share_slug,
      resourceType: row.resource_type,
      authorUid: row.author_uid,
      authorName: row.author_name,
      title: row.title,
      subjectName: row.subject_name,
      gradeLevel: row.grade_level,
      summary: row.summary,
      payload: safeJsonParse<Record<string, unknown>>(row.payload_json, {}),
      googleDriveUrl: row.google_drive_url || undefined,
      allowRemix: Boolean(row.allow_remix),
      viewCount: Number(row.view_count || 0),
      remixCount: Number(row.remix_count || 0),
      createdAt: row.created_at,
    };
    c.executionCtx.waitUntil(
      c.env.KV.put(cacheKey, JSON.stringify(resource), { expirationTtl: 300 }).catch(() => undefined),
    );
    return jsonResponse({ ok: true, resource, cached: false }, 200, cors);
  });

  app.post("/api/cf/share", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const body = (await c.req.json()) as Record<string, unknown>;
    const resourceType =
      body.resourceType === "exam_matrix" || body.resourceType === "material" ? body.resourceType : "lesson_plan";
    const shareSlug = String(body.shareSlug || "").trim() || `tks-${crypto.randomUUID().slice(0, 8)}`;
    const id = `sr-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    await c.env.DB.prepare(
      `INSERT INTO shared_resources (id, share_slug, resource_type, author_uid, author_name, title, subject_name, grade_level, summary, payload_json, google_drive_url, allow_remix, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(share_slug) DO UPDATE SET
         title = excluded.title, summary = excluded.summary, payload_json = excluded.payload_json, google_drive_url = excluded.google_drive_url
       WHERE shared_resources.author_uid = excluded.author_uid`,
    )
      .bind(
        id,
        shareSlug,
        resourceType,
        user.uid,
        String(body.authorName || user.name),
        String(body.title || "Học liệu Toán Khai Sáng"),
        String(body.subjectName || "Toán học"),
        String(body.gradeLevel || "Lớp 12"),
        String(body.summary || ""),
        JSON.stringify(body.payload || {}),
        body.googleDriveUrl ? String(body.googleDriveUrl) : null,
        body.allowRemix === false ? 0 : 1,
        now,
      )
      .run();

    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:share:${shareSlug}`]);
    return jsonResponse(
      {
        ok: true,
        resource: {
          id,
          shareSlug,
          resourceType,
          authorUid: user.uid,
          authorName: String(body.authorName || user.name),
          title: String(body.title || "Học liệu Toán Khai Sáng"),
          subjectName: String(body.subjectName || "Toán học"),
          gradeLevel: String(body.gradeLevel || "Lớp 12"),
          summary: String(body.summary || ""),
          payload: body.payload || {},
          googleDriveUrl: body.googleDriveUrl ? String(body.googleDriveUrl) : undefined,
          allowRemix: body.allowRemix !== false,
          viewCount: 0,
          remixCount: 0,
          createdAt: now,
        },
      },
      201,
      cors,
    );
  });

  app.post("/api/cf/share/:slug/remix", async (c) => {
    const cors = c.get("cors");
    const slug = decodeURIComponent(c.req.param("slug"));
    await c.env.DB.prepare(
      "UPDATE shared_resources SET remix_count = remix_count + 1 WHERE share_slug = ? AND allow_remix = 1",
    )
      .bind(slug)
      .run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:share:${slug}`]);
    const row = await c.env.DB.prepare("SELECT * FROM shared_resources WHERE share_slug = ?")
      .bind(slug)
      .first<Record<string, unknown>>();
    if (!row) return jsonResponse({ error: "Không tìm thấy tài nguyên chia sẻ." }, 404, cors);
    return jsonResponse(
      {
        ok: true,
        resource: {
          id: row.id,
          shareSlug: row.share_slug,
          resourceType: row.resource_type,
          authorUid: row.author_uid,
          authorName: row.author_name,
          title: row.title,
          subjectName: row.subject_name,
          gradeLevel: row.grade_level,
          summary: row.summary,
          payload: safeJsonParse<Record<string, unknown>>(row.payload_json, {}),
          googleDriveUrl: row.google_drive_url || undefined,
          allowRemix: Boolean(row.allow_remix),
          viewCount: Number(row.view_count || 0),
          remixCount: Number(row.remix_count || 0),
          createdAt: row.created_at,
        },
      },
      200,
      cors,
    );
  });

  return app;
}
