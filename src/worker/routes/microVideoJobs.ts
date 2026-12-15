/**
 * Hono Router: Micro-Video Auto-Viral Queue Producer & Ready Webhook (Module D).
 */

import { Hono } from "hono";
import { sanitizePromptText } from "../../core/ai-security";
import { isAdminAuthorized } from "../middleware/corsAndAuth";
import type { Env, WorkerHonoVariables } from "../types";
import { invalidateKvKeys, jsonResponse } from "../utils/edgeUtils";

export function createMicroVideoJobsRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.post("/api/cf/admin/enqueue-top-wrong-videos", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới được xếp hàng tạo Micro-Video 60s." }, 403, cors);
    }

    const body = (await c.req.json().catch(() => ({}))) as { limit?: number };
    const limit = Math.max(1, Math.min(10, Number(body.limit || 5) || 5));

    const candidateRows = await c.env.DB.prepare(
      "SELECT q.id, q.exam_id, q.subject_id, q.topic, q.content, q.answer_key, q.explanation, COALESCE(MAX(z.wrong_count), 0) AS wrong_hits FROM questions q LEFT JOIN student_zpd_mastery z ON z.topic_code = q.topic AND z.subject_code = q.subject_id WHERE q.deleted_at IS NULL AND q.approval_status = 'approved' AND q.id NOT IN (SELECT question_id FROM microvideo_jobs WHERE status IN ('queued', 'rendering', 'ready')) GROUP BY q.id ORDER BY wrong_hits DESC, q.usage_count DESC LIMIT ?",
    )
      .bind(limit)
      .all<{
        id: string;
        exam_id: string | null;
        subject_id: string;
        topic: string;
        content: string;
        answer_key: string;
        explanation: string;
        wrong_hits: number;
      }>()
      .catch(() => ({ results: [] }));

    const rows = candidateRows.results || [];
    const jobs: Array<{ id: string; questionId: string; qrTargetUrl: string; wrongHits: number }> = [];
    const nowIso = new Date().toISOString();

    for (const row of rows) {
      const jobId = `mv-${crypto.randomUUID().slice(0, 12)}`;
      const examRef = row.exam_id || "bank";
      const qrTargetUrl = `https://thuvien.toankhaisang.app/?exam=${encodeURIComponent(examRef)}&q=${encodeURIComponent(row.id)}`;

      await c.env.DB.prepare(
        "INSERT INTO microvideo_jobs (id, question_id, status, qr_target_url, created_at) VALUES (?, ?, 'queued', ?, ?)",
      )
        .bind(jobId, row.id, qrTargetUrl, nowIso)
        .run();

      if (c.env.VIDEO_RENDER_QUEUE) {
        await c.env.VIDEO_RENDER_QUEUE.send({
          jobId,
          questionId: row.id,
          subjectId: row.subject_id,
          topic: row.topic,
          content: row.content.slice(0, 1500),
          answerKey: row.answer_key,
          explanation: (row.explanation || "").slice(0, 1500),
          qrTargetUrl,
          targetDurationSeconds: 60,
        });
      }

      jobs.push({
        id: jobId,
        questionId: row.id,
        qrTargetUrl,
        wrongHits: Number(row.wrong_hits || 0),
      });
    }

    return jsonResponse(
      {
        ok: true,
        enqueuedCount: jobs.length,
        queueDispatched: Boolean(c.env.VIDEO_RENDER_QUEUE),
        jobs,
      },
      201,
      cors,
    );
  });

  app.post("/api/cf/webhooks/microvideo-ready", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Token quản trị hoặc quyền xác thực webhook không hợp lệ." }, 403, cors);
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      jobId?: string;
      questionId?: string;
      r2VideoKey?: string;
      qrTargetUrl?: string;
    };

    const questionId = sanitizePromptText(body.questionId, 120);
    const jobId = sanitizePromptText(body.jobId, 120);
    const r2VideoKey = String(body.r2VideoKey || "").trim().replace(/^\/+/, "");

    if (!r2VideoKey || r2VideoKey.includes("..") || (!questionId && !jobId)) {
      return jsonResponse({ error: "Thiếu questionId/jobId hoặc r2VideoKey hợp lệ." }, 400, cors);
    }

    const renderedAt = new Date().toISOString();
    if (jobId) {
      await c.env.DB.prepare(
        "UPDATE microvideo_jobs SET status = 'ready', r2_video_key = ?, rendered_at = ? WHERE id = ?",
      )
        .bind(r2VideoKey, renderedAt, jobId)
        .run();
    } else {
      const existing = await c.env.DB.prepare(
        "SELECT id FROM microvideo_jobs WHERE question_id = ? LIMIT 1",
      )
        .bind(questionId)
        .first<{ id: string }>()
        .catch(() => null);

      if (existing?.id) {
        await c.env.DB.prepare(
          "UPDATE microvideo_jobs SET status = 'ready', r2_video_key = ?, rendered_at = ? WHERE id = ?",
        )
          .bind(r2VideoKey, renderedAt, existing.id)
          .run();
      } else {
        const newJobId = `mv-${crypto.randomUUID().slice(0, 12)}`;
        const qrUrl =
          sanitizePromptText(body.qrTargetUrl, 240) ||
          `https://thuvien.toankhaisang.app/?exam=bank&q=${encodeURIComponent(questionId)}`;
        await c.env.DB.prepare(
          "INSERT INTO microvideo_jobs (id, question_id, status, r2_video_key, qr_target_url, created_at, rendered_at) VALUES (?, ?, 'ready', ?, ?, ?, ?)",
        )
          .bind(newJobId, questionId, r2VideoKey, qrUrl, renderedAt, renderedAt)
          .run();
      }
    }

    await c.env.KV.put("kv:library:version", JSON.stringify(Date.now()), {
      expirationTtl: 86400 * 30,
    }).catch(() => undefined);
    invalidateKvKeys(c.executionCtx, c.env.KV, ["cache:snapshot"]);

    return jsonResponse({ ok: true, questionId, jobId, r2VideoKey, renderedAt }, 200, cors);
  });

  return app;
}
