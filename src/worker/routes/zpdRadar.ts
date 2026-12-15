/**
 * Hono Router: ZPD Error Radar & 15-Minute Remedial Drill Generator (Zero-LLM).
 */

import { Hono } from "hono";
import { sanitizePromptText } from "../../core/ai-security";
import { resolveTenantIsolationScope } from "../middleware/tenantResolver";
import type { Env, WorkerHonoVariables } from "../types";
import { checkRateLimit, jsonResponse, safeJsonParse } from "../utils/edgeUtils";

const VALID_LEVELS = new Set(["nhan_biet", "thong_hieu", "van_dung", "van_dung_cao"]);

function normalizeCognitiveLevel(raw: unknown): "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao" {
  const s = String(raw || "thong_hieu").trim().toLowerCase();
  return VALID_LEVELS.has(s)
    ? (s as "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao")
    : "thong_hieu";
}

function getLowerTiers(level: string): string[] {
  if (level === "van_dung_cao") return ["van_dung", "thong_hieu", "nhan_biet"];
  if (level === "van_dung") return ["thong_hieu", "nhan_biet"];
  return ["nhan_biet"];
}

function mapD1QuestionToClient(row: Record<string, unknown>) {
  const format = String(row.format || "mcq");
  const parsedOpts = safeJsonParse<unknown[]>(row.options_json, []);
  const gradeNum = Number(row.grade || 12);
  return {
    id: String(row.id),
    subjectId: String(row.subject_id || "math"),
    topicId: "zpd-remedial",
    trackIds: ["track-lop-12"],
    format: format === "true_false" || format === "short_answer" ? format : "mcq",
    questionType: String(row.question_type || "calculation") === "theory" ? "theory" : "calculation",
    difficulty: normalizeCognitiveLevel(row.difficulty),
    grade: `GRADE_${gradeNum}`,
    chapter: String(row.chapter || "Ôn tập nền tảng ZPD"),
    topic: String(row.topic || "Chữa hổng kiến thức"),
    questionCategory: String(row.micro_skill || row.topic || "Chữa hổng ZPD"),
    content: String(row.content || ""),
    options: format === "mcq" ? parsedOpts : undefined,
    correctOptionId:
      format === "mcq" && ["A", "B", "C", "D"].includes(String(row.answer_key || "").toUpperCase())
        ? String(row.answer_key).toUpperCase()
        : undefined,
    statements: format === "true_false" ? parsedOpts : undefined,
    shortAnswerValue: format === "short_answer" ? String(row.answer_key || "") : undefined,
    explanation: String(row.explanation || ""),
  };
}

export function createZpdRadarRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.post("/api/cf/zpd/record-attempt", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const ip = c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`zpd-record:${authCtx.firebaseUser?.uid || ip}`, 40)) {
      return jsonResponse({ error: "Vượt giới hạn ghi nhận ZPD trong phút." }, 429, cors);
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      clientSessionId?: string;
      attempts?: Array<{
        questionId?: string;
        subjectCode?: string;
        topicCode?: string;
        cognitiveLevel?: string;
        isCorrect?: boolean;
      }>;
      questionId?: string;
      subjectCode?: string;
      topicCode?: string;
      cognitiveLevel?: string;
      isCorrect?: boolean;
    };

    const userUid =
      authCtx.firebaseUser?.uid ||
      sanitizePromptText(body.clientSessionId, 80) ||
      `guest-${ip.slice(0, 24)}`;

    const rawAttempts = Array.isArray(body.attempts)
      ? body.attempts.slice(0, 40)
      : [
          {
            questionId: body.questionId,
            subjectCode: body.subjectCode,
            topicCode: body.topicCode,
            cognitiveLevel: body.cognitiveLevel,
            isCorrect: body.isCorrect,
          },
        ];

    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const item of rawAttempts) {
      if (typeof item.isCorrect !== "boolean") continue;
      const subjectCode = sanitizePromptText(item.subjectCode || "math", 48) || "math";
      const topicCode = sanitizePromptText(item.topicCode || "Tổng hợp", 120) || "Tổng hợp";
      const cogLevel = normalizeCognitiveLevel(item.cognitiveLevel);
      const isCorrect = item.isCorrect;

      const existing = await c.env.DB.prepare(
        "SELECT mastery_score, attempts_count, wrong_count FROM student_zpd_mastery WHERE user_uid = ? AND subject_code = ? AND topic_code = ? AND cognitive_level = ?",
      )
        .bind(userUid, subjectCode, topicCode, cogLevel)
        .first<{ mastery_score: number; attempts_count: number; wrong_count: number }>()
        .catch(() => null);

      const oldMastery = existing ? Number(existing.mastery_score) : 0.5;
      const newMastery = Number(
        Math.max(0.05, Math.min(0.99, 0.7 * oldMastery + 0.3 * (isCorrect ? 1 : 0))).toFixed(4),
      );
      const nextAttempts = (existing?.attempts_count || 0) + 1;
      const nextWrong = (existing?.wrong_count || 0) + (isCorrect ? 0 : 1);

      await c.env.DB.prepare(
        "INSERT INTO student_zpd_mastery (user_uid, subject_code, topic_code, cognitive_level, mastery_score, attempts_count, wrong_count, last_attempted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_uid, subject_code, topic_code, cognitive_level) DO UPDATE SET mastery_score = excluded.mastery_score, attempts_count = excluded.attempts_count, wrong_count = excluded.wrong_count, last_attempted_at = excluded.last_attempted_at",
      )
        .bind(userUid, subjectCode, topicCode, cogLevel, newMastery, nextAttempts, nextWrong, nowIso)
        .run();

      updatedCount += 1;
    }

    return jsonResponse({ ok: true, userUid, updatedCount }, 200, cors);
  });

  app.get("/api/cf/zpd/weaknesses", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const clientSessionId = sanitizePromptText(c.req.query("clientSessionId"), 80);
    const ip = c.req.header("CF-Connecting-IP") || "anon";
    const userUid = authCtx.firebaseUser?.uid || clientSessionId || `guest-${ip.slice(0, 24)}`;

    const rows = await c.env.DB.prepare(
      "SELECT subject_code, topic_code, cognitive_level, mastery_score, attempts_count, wrong_count, last_attempted_at FROM student_zpd_mastery WHERE user_uid = ? ORDER BY mastery_score ASC, wrong_count DESC LIMIT 6",
    )
      .bind(userUid)
      .all<{
        subject_code: string;
        topic_code: string;
        cognitive_level: string;
        mastery_score: number;
        attempts_count: number;
        wrong_count: number;
        last_attempted_at: string;
      }>()
      .catch(() => ({ results: [] }));

    return jsonResponse(
      {
        ok: true,
        targetMastery: 0.75,
        weaknesses: (rows.results || []).map((r) => ({
          subjectCode: r.subject_code,
          topicCode: r.topic_code,
          cognitiveLevel: r.cognitive_level,
          masteryScore: Number(r.mastery_score || 0),
          attemptsCount: Number(r.attempts_count || 0),
          wrongCount: Number(r.wrong_count || 0),
          lastAttemptedAt: r.last_attempted_at,
        })),
      },
      200,
      cors,
    );
  });

  app.get("/api/cf/zpd/remedial-questions", async (c) => {
    const cors = c.get("cors");
    const questionId = sanitizePromptText(c.req.query("questionId"), 120);
    if (!questionId) {
      return jsonResponse({ error: "Thiếu questionId." }, 400, cors);
    }

    const tenant = c.get("tenant");
    const tenantScope = resolveTenantIsolationScope(tenant?.tenantId || "tks-national");

    const source = await c.env.DB.prepare(
      "SELECT subject_id, topic, difficulty FROM questions WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(questionId)
      .first<{ subject_id: string; topic: string; difficulty: string }>()
      .catch(() => null);

    const subjectId = source?.subject_id || sanitizePromptText(c.req.query("subjectId"), 32) || "math";
    const topic = source?.topic || sanitizePromptText(c.req.query("topic"), 120) || "";
    const lowerTiers = getLowerTiers(source?.difficulty || "van_dung");
    const placeholders = lowerTiers.map(() => "?").join(",");

    let candidateIds: string[] = [];
    if (c.env.QUESTION_INDEX && topic) {
      try {
        const vecRes = await c.env.QUESTION_INDEX.query([], {
          topK: 5,
          filter: { topic, difficulty: { $in: lowerTiers } },
        });
        candidateIds = (vecRes.matches || []).map((m) => m.id).filter((id) => id !== questionId);
      } catch {
        candidateIds = [];
      }
    }

    let rows: Record<string, unknown>[] = [];
    if (candidateIds.length > 0) {
      const idPlaceholders = candidateIds.map(() => "?").join(",");
      const found = await c.env.DB.prepare(
        `SELECT * FROM questions WHERE deleted_at IS NULL AND ${tenantScope.sqlFilter} AND id IN (${idPlaceholders}) LIMIT 5`,
      )
        .bind(...tenantScope.params, ...candidateIds)
        .all<Record<string, unknown>>()
        .catch(() => ({ results: [] }));
      rows = found.results || [];
    }

    if (rows.length === 0) {
      const topicLike = topic ? `%${topic.slice(0, 24)}%` : "%";
      const found = await c.env.DB.prepare(
        `SELECT * FROM questions WHERE deleted_at IS NULL AND ${tenantScope.sqlFilter} AND approval_status = 'approved' AND subject_id = ? AND difficulty IN (${placeholders}) AND id != ? AND (topic LIKE ? OR chapter LIKE ?) ORDER BY usage_count DESC LIMIT 5`,
      )
        .bind(...tenantScope.params, subjectId, ...lowerTiers, questionId, topicLike, topicLike)
        .all<Record<string, unknown>>()
        .catch(() => ({ results: [] }));
      rows = found.results || [];
    }

    return jsonResponse(
      {
        ok: true,
        sourceTopic: topic,
        remedialQuestions: rows.map(mapD1QuestionToClient),
      },
      200,
      cors,
    );
  });

  app.post("/api/cf/zpd/generate-15m-drill", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const body = (await c.req.json().catch(() => ({}))) as {
      clientSessionId?: string;
      weakTopics?: string[];
      subjectCode?: string;
    };

    const ip = c.req.header("CF-Connecting-IP") || "anon";
    const userUid =
      authCtx.firebaseUser?.uid ||
      sanitizePromptText(body.clientSessionId, 80) ||
      `guest-${ip.slice(0, 24)}`;

    const tenant = c.get("tenant");
    const tenantScope = resolveTenantIsolationScope(tenant?.tenantId || "tks-national");

    const weakRows = await c.env.DB.prepare(
      "SELECT subject_code, topic_code, mastery_score FROM student_zpd_mastery WHERE user_uid = ? AND mastery_score < 0.72 ORDER BY mastery_score ASC, wrong_count DESC LIMIT 4",
    )
      .bind(userUid)
      .all<{ subject_code: string; topic_code: string; mastery_score: number }>()
      .catch(() => ({ results: [] }));

    const weakTopics = Array.from(
      new Set([
        ...(weakRows.results || []).map((r) => r.topic_code),
        ...(Array.isArray(body.weakTopics) ? body.weakTopics.map((t) => sanitizePromptText(t, 80)) : []),
      ].filter(Boolean)),
    ).slice(0, 4);

    const subjectCode =
      sanitizePromptText(body.subjectCode || weakRows.results?.[0]?.subject_code || "math", 32) ||
      "math";

    const pickedMap = new Map<string, Record<string, unknown>>();
    for (const topic of weakTopics) {
      if (pickedMap.size >= 10) break;
      const pat = `%${topic.slice(0, 24)}%`;
      const found = await c.env.DB.prepare(
        `SELECT * FROM questions WHERE deleted_at IS NULL AND ${tenantScope.sqlFilter} AND approval_status = 'approved' AND difficulty IN ('nhan_biet', 'thong_hieu') AND (topic LIKE ? OR chapter LIKE ? OR micro_skill LIKE ?) ORDER BY usage_count DESC LIMIT 4`,
      )
        .bind(...tenantScope.params, pat, pat, pat)
        .all<Record<string, unknown>>()
        .catch(() => ({ results: [] }));
      for (const row of found.results || []) {
        if (!pickedMap.has(String(row.id)) && pickedMap.size < 10) {
          pickedMap.set(String(row.id), row);
        }
      }
    }

    if (pickedMap.size < 10) {
      const remaining = 10 - pickedMap.size;
      const fallback = await c.env.DB.prepare(
        `SELECT * FROM questions WHERE deleted_at IS NULL AND ${tenantScope.sqlFilter} AND approval_status = 'approved' AND subject_id = ? AND difficulty IN ('nhan_biet', 'thong_hieu') ORDER BY usage_count DESC LIMIT ?`,
      )
        .bind(...tenantScope.params, subjectCode, remaining)
        .all<Record<string, unknown>>()
        .catch(() => ({ results: [] }));
      for (const row of fallback.results || []) {
        if (!pickedMap.has(String(row.id)) && pickedMap.size < 10) {
          pickedMap.set(String(row.id), row);
        }
      }
    }

    const questions = Array.from(pickedMap.values()).map(mapD1QuestionToClient);

    return jsonResponse(
      {
        ok: true,
        title: "Đề Chữa Hổng Kiến Thức 15 Phút (Vùng ZPD)",
        durationMinutes: 15,
        weakTopics,
        questions,
      },
      200,
      cors,
    );
  });

  return app;
}
