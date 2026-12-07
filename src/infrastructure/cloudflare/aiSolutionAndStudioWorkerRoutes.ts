/**
 * @tks/cloudflare — Autonomous AI Solution Library + MOET Exam Studio Worker Routes
 * Pure Web Standard Runtime (Cloudflare D1 + KV + R2 + Gemini REST).
 * No Node.js built-ins. Parameterized SQL only.
 */

import {
  AI_GUARDRAIL_SYSTEM_RULE,
  sanitizeAiStructuredValue,
  sanitizePromptText,
  wrapUntrustedBlock,
} from "../../core/ai-security";
import type {
  AiAlternativeSolutionMethod,
  AiQuestionSolutionRecord,
  AiSolverConfig,
  AiSolverRunRecord,
} from "../../adapters/cloudflareEdgeClient";

export interface AiAndStudioBindings {
  DB: {
    prepare(query: string): {
      bind(...values: unknown[]): {
        first<T = unknown>(colName?: string): Promise<T | null>;
        run<T = unknown>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
        all<T = unknown>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
      };
      first<T = unknown>(colName?: string): Promise<T | null>;
      run<T = unknown>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
      all<T = unknown>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
    };
  };
  KV: {
    get(key: string, type?: "text"): Promise<string | null>;
    get<T = unknown>(key: string, type: "json"): Promise<T | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
    delete(key: string): Promise<void>;
  };
  R2: {
    get(key: string): Promise<{ body: ReadableStream<Uint8Array> | null } | null>;
    put(
      key: string,
      value: string | ArrayBuffer,
      options?: { httpMetadata?: { contentType?: string } },
    ): Promise<unknown>;
  };
  GEMINI_API_KEY?: string;
}

export const DEFAULT_AI_SOLVER_CONFIG: AiSolverConfig = {
  enabled: true,
  dailyFreeQuotaCap: 180,
  batchSizePerRun: 5,
  primaryModel: "gemini-3.1-flash-lite",
  fallbackModel: "gemini-4-hydrogen",
  refreshPopularAfterHours: 72,
  maxAlternativeMethods: 3,
};

const AI_SOLVER_CONFIG_KV_KEY = "kv:ai_solver:config_v1";
const AI_SOLVER_COOLDOWN_KV_KEY = "kv:ai_solver:cooldown";

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function aiQuotaKvKey(dateKey: string): string {
  return `kv:ai_solver:quota:${dateKey}`;
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function normalizeAiSolverConfig(raw: unknown): AiSolverConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AI_SOLVER_CONFIG };
  const r = raw as Partial<AiSolverConfig>;
  return {
    enabled: r.enabled !== false,
    dailyFreeQuotaCap: Math.max(10, Math.min(2000, Math.round(Number(r.dailyFreeQuotaCap) || 180))),
    batchSizePerRun: Math.max(1, Math.min(20, Math.round(Number(r.batchSizePerRun) || 5))),
    primaryModel:
      typeof r.primaryModel === "string" && r.primaryModel.trim()
        ? r.primaryModel.trim().slice(0, 64)
        : DEFAULT_AI_SOLVER_CONFIG.primaryModel,
    fallbackModel:
      typeof r.fallbackModel === "string" && r.fallbackModel.trim()
        ? r.fallbackModel.trim().slice(0, 64)
        : DEFAULT_AI_SOLVER_CONFIG.fallbackModel,
    refreshPopularAfterHours: Math.max(
      1,
      Math.min(720, Math.round(Number(r.refreshPopularAfterHours) || 72)),
    ),
    maxAlternativeMethods: Math.max(
      1,
      Math.min(6, Math.round(Number(r.maxAlternativeMethods) || 3)),
    ),
  };
}

let aiStudioSchemaMigrated = false;

export async function ensureAiAndStudioSchema(db: AiAndStudioBindings["DB"]): Promise<void> {
  if (aiStudioSchemaMigrated) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS system_settings (
      setting_key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE TABLE IF NOT EXISTS ai_question_solutions (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL UNIQUE,
      exam_id TEXT,
      content_hash TEXT NOT NULL,
      popularity_score REAL NOT NULL DEFAULT 0,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      ai_answer_key TEXT NOT NULL,
      teacher_answer_key TEXT NOT NULL DEFAULT '',
      is_key_aligned INTEGER NOT NULL DEFAULT 1,
      solution_markdown TEXT NOT NULL,
      alternative_methods_json TEXT NOT NULL DEFAULT '[]',
      model_used TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
      revision_number INTEGER NOT NULL DEFAULT 1,
      r2_object_key TEXT,
      quota_date TEXT NOT NULL,
      last_solved_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_ai_sol_exam ON ai_question_solutions(exam_id)`,
    `CREATE INDEX IF NOT EXISTS idx_ai_sol_popularity ON ai_question_solutions(popularity_score DESC, revision_number ASC)`,
    `CREATE INDEX IF NOT EXISTS idx_ai_sol_refresh ON ai_question_solutions(last_solved_at ASC)`,
    `CREATE TABLE IF NOT EXISTS ai_solver_runs (
      id TEXT PRIMARY KEY,
      trigger_source TEXT NOT NULL,
      run_phase TEXT NOT NULL,
      processed_count INTEGER NOT NULL DEFAULT 0,
      aligned_count INTEGER NOT NULL DEFAULT 0,
      mismatch_count INTEGER NOT NULL DEFAULT 0,
      quota_used_today INTEGER NOT NULL DEFAULT 0,
      quota_limit_today INTEGER NOT NULL DEFAULT 180,
      model_used TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE TABLE IF NOT EXISTS tks_exam_templates (
      id TEXT PRIMARY KEY,
      author_uid TEXT NOT NULL,
      author_name TEXT NOT NULL,
      title TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT 'Lớp 12',
      subject TEXT NOT NULL DEFAULT 'Toán học',
      folder_id TEXT NOT NULL DEFAULT 'de_thi',
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      raw_markdown TEXT NOT NULL,
      figures_json TEXT NOT NULL DEFAULT '[]',
      print_profile_json TEXT NOT NULL DEFAULT '{}',
      visibility TEXT NOT NULL DEFAULT 'private',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE TABLE IF NOT EXISTS exam_print_templates (
      id TEXT PRIMARY KEY,
      owner_uid TEXT NOT NULL,
      name TEXT NOT NULL,
      profile_json TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE TABLE IF NOT EXISTS tks_exam_assignments (
      id TEXT PRIMARY KEY,
      teacher_uid TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      title TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      raw_markdown TEXT NOT NULL,
      figures_json TEXT NOT NULL DEFAULT '[]',
      answer_key_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE TABLE IF NOT EXISTS tks_exam_submissions (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      student_uid TEXT,
      student_name TEXT NOT NULL,
      student_class TEXT NOT NULL DEFAULT '',
      answers_json TEXT NOT NULL DEFAULT '{}',
      score10 REAL NOT NULL DEFAULT 0,
      graded_details_json TEXT NOT NULL DEFAULT '{}',
      submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
  ];
  for (const sql of statements) {
    await db.prepare(sql).run().catch(() => undefined);
  }
  aiStudioSchemaMigrated = true;
}

export async function loadAiSolverConfigWorker(env: AiAndStudioBindings): Promise<AiSolverConfig> {
  try {
    const cached = await env.KV.get<AiSolverConfig>(AI_SOLVER_CONFIG_KV_KEY, "json");
    if (cached && typeof cached.dailyFreeQuotaCap === "number") {
      return normalizeAiSolverConfig(cached);
    }
  } catch {
    // KV miss
  }
  try {
    await ensureAiAndStudioSchema(env.DB);
    const row = await env.DB.prepare(
      "SELECT value_json FROM system_settings WHERE setting_key = 'ai_solver_config'",
    ).first<{ value_json: string }>();
    if (row?.value_json) {
      const cfg = normalizeAiSolverConfig(safeParseJson(row.value_json, null));
      await env.KV.put(AI_SOLVER_CONFIG_KV_KEY, JSON.stringify(cfg), {
        expirationTtl: 300,
      }).catch(() => undefined);
      return cfg;
    }
  } catch {
    // Fallback
  }
  return { ...DEFAULT_AI_SOLVER_CONFIG };
}

function mapAiSolutionRow(row: Record<string, unknown>): AiQuestionSolutionRecord {
  return {
    id: String(row.id || ""),
    questionId: String(row.question_id || ""),
    examId: row.exam_id ? String(row.exam_id) : null,
    popularityScore: Number(row.popularity_score || 0),
    attemptCount: Number(row.attempt_count || 0),
    aiAnswerKey: String(row.ai_answer_key || ""),
    teacherAnswerKey: String(row.teacher_answer_key || ""),
    isKeyAligned: Boolean(Number(row.is_key_aligned ?? 1)),
    solutionMarkdown: String(row.solution_markdown || ""),
    alternativeMethods: safeParseJson<AiAlternativeSolutionMethod[]>(
      row.alternative_methods_json,
      [],
    ),
    modelUsed: String(row.model_used || "gemini-3.1-flash-lite"),
    revisionNumber: Number(row.revision_number || 1),
    r2ObjectKey: row.r2_object_key ? String(row.r2_object_key) : null,
    quotaDate: String(row.quota_date || todayDateKey()),
    lastSolvedAt: String(row.last_solved_at || row.updated_at || new Date().toISOString()),
  };
}

function extractTeacherAnswerKey(qRow: Record<string, unknown>): string {
  const format = String(qRow.format || "mcq");
  if (format === "true_false") {
    const stmts = safeParseJson<Array<{ id?: string; isTrue?: boolean }>>(
      qRow.statements_json,
      [],
    );
    if (stmts.length > 0) {
      return stmts
        .map((s, idx) => `${s.id || String.fromCharCode(97 + idx)}:${s.isTrue ? "Đ" : "S"}`)
        .join(" ");
    }
  }
  if (format === "short_answer") {
    return String(qRow.short_answer_value || "").trim();
  }
  return String(qRow.correct_option_id || "").trim().toUpperCase();
}

function normalizeComparableKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
}

async function callGeminiSolverJson(params: {
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction: string;
}): Promise<{
  status: number;
  data?: {
    aiAnswerKey: string;
    solutionMarkdown: string;
    approachTitle?: string;
    approachTag?: string;
  };
  errorText?: string;
}> {
  const body = {
    systemInstruction: { parts: [{ text: params.systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: params.prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2,
      maxOutputTokens: 1600,
    },
  };
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey,
        "User-Agent": "toankhaisang-autonomous-solver",
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return { status: res.status, errorText: errText.slice(0, 240) };
  }
  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "{}";
  const parsed = sanitizeAiStructuredValue(safeParseJson<Record<string, unknown>>(text, {}));
  const aiAnswerKey = sanitizePromptText(parsed.aiAnswerKey, 120);
  const solutionMarkdown = sanitizePromptText(parsed.solutionMarkdown, 6000);
  if (!solutionMarkdown) {
    return { status: 502, errorText: "Empty solutionMarkdown" };
  }
  return {
    status: 200,
    data: {
      aiAnswerKey,
      solutionMarkdown,
      approachTitle: sanitizePromptText(parsed.approachTitle, 120),
      approachTag: sanitizePromptText(parsed.approachTag, 64),
    },
  };
}

interface CandidateQuestionRow extends Record<string, unknown> {
  id: string;
  exam_id: string | null;
  content: string;
  content_hash: string;
  format: string;
  options_json: string;
  correct_option_id: string;
  statements_json: string;
  short_answer_value: string;
  explanation: string;
  grade: number;
  subject_id: string;
  topic: string;
  usage_count: number;
  exam_attempt_count: number;
  popularity_score: number;
  existing_sol_id?: string | null;
  existing_alt_json?: string | null;
  existing_rev?: number | null;
}

export async function runAutonomousAiSolverBatch(
  env: AiAndStudioBindings,
  options?: {
    triggerSource?: "cron" | "admin_manual" | "queue";
    maxItems?: number;
    mode?: "auto" | "initial_coverage" | "popular_refresh";
  },
): Promise<{ ok: boolean; run: AiSolverRunRecord; message: string }> {
  await ensureAiAndStudioSchema(env.DB);
  const cfg = await loadAiSolverConfigWorker(env);
  const dateKey = todayDateKey();
  const triggerSource = options?.triggerSource || "cron";
  const batchLimit = Math.max(
    1,
    Math.min(20, Number(options?.maxItems) || cfg.batchSizePerRun || 5),
  );

  const usedRaw = await env.KV.get<number>(aiQuotaKvKey(dateKey), "json").catch(() => null);
  let quotaUsedToday = typeof usedRaw === "number" ? usedRaw : 0;

  const cooldownUntil = await env.KV.get<string>(AI_SOLVER_COOLDOWN_KV_KEY, "json").catch(
    () => null,
  );

  const recordRun = async (params: {
    phase: string;
    processed: number;
    aligned: number;
    mismatch: number;
    status: string;
    summary: string;
    modelUsed: string;
  }): Promise<AiSolverRunRecord> => {
    const run: AiSolverRunRecord = {
      id: `aisrun-${crypto.randomUUID().slice(0, 12)}`,
      triggerSource,
      runPhase: params.phase,
      processedCount: params.processed,
      alignedCount: params.aligned,
      mismatchCount: params.mismatch,
      quotaUsedToday,
      quotaLimitToday: cfg.dailyFreeQuotaCap,
      modelUsed: params.modelUsed,
      status: params.status,
      summary: params.summary,
      createdAt: new Date().toISOString(),
    };
    await env.DB.prepare(
      `INSERT INTO ai_solver_runs (id, trigger_source, run_phase, processed_count, aligned_count, mismatch_count, quota_used_today, quota_limit_today, model_used, status, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        run.id,
        run.triggerSource,
        run.runPhase,
        run.processedCount,
        run.alignedCount,
        run.mismatchCount,
        run.quotaUsedToday,
        run.quotaLimitToday,
        run.modelUsed,
        run.status,
        run.summary,
        run.createdAt,
      )
      .run()
      .catch(() => undefined);
    return run;
  };

  if (!cfg.enabled && triggerSource === "cron") {
    const run = await recordRun({
      phase: "paused",
      processed: 0,
      aligned: 0,
      mismatch: 0,
      status: "skipped",
      summary: "AI chạy ngầm đang tạm tắt theo cấu hình Quản trị.",
      modelUsed: cfg.primaryModel,
    });
    return { ok: true, run, message: run.summary };
  }

  if (cooldownUntil && Date.parse(cooldownUntil) > Date.now()) {
    const run = await recordRun({
      phase: "quota_cooldown",
      processed: 0,
      aligned: 0,
      mismatch: 0,
      status: "cooldown",
      summary: `AI Free API đang tạm nghỉ (429 Cooldown) đến ${cooldownUntil} để bảo toàn hạn mức.`,
      modelUsed: cfg.primaryModel,
    });
    return { ok: true, run, message: run.summary };
  }

  if (quotaUsedToday >= cfg.dailyFreeQuotaCap) {
    const run = await recordRun({
      phase: "daily_quota_cap",
      processed: 0,
      aligned: 0,
      mismatch: 0,
      status: "quota_reached",
      summary: `Đã đạt trần Free Quota hôm nay (${quotaUsedToday}/${cfg.dailyFreeQuotaCap} lượt). Tự động mở lại vào 00:00 UTC.`,
      modelUsed: cfg.primaryModel,
    });
    return { ok: true, run, message: run.summary };
  }

  const remainingQuota = Math.max(0, cfg.dailyFreeQuotaCap - quotaUsedToday);
  const takeCount = Math.min(batchLimit, remainingQuota);
  const mode = options?.mode || "auto";

  // Pass 1: Unsolved questions prioritized by popularity (exam attempts * 3 + question usage * 2)
  let candidates: CandidateQuestionRow[] = [];
  let activePhase = "initial_coverage";

  if (mode !== "popular_refresh") {
    const res = await env.DB.prepare(
      `SELECT q.id, q.exam_id, q.content, q.content_hash, q.format, q.options_json,
              q.correct_option_id, q.statements_json, q.short_answer_value, q.explanation,
              q.grade, q.subject_id, q.topic, COALESCE(q.usage_count, 0) AS usage_count,
              COALESCE(e.attempt_count, 0) AS exam_attempt_count,
              (COALESCE(e.attempt_count, 0) * 3.0 + COALESCE(q.usage_count, 0) * 2.0) AS popularity_score
       FROM questions q
       LEFT JOIN exams e ON e.id = q.exam_id
       LEFT JOIN ai_question_solutions sol ON sol.question_id = q.id
       WHERE q.deleted_at IS NULL AND sol.id IS NULL
       ORDER BY popularity_score DESC, q.updated_at DESC
       LIMIT ?`,
    )
      .bind(takeCount)
      .all<CandidateQuestionRow>();
    candidates = res.results || [];
  }

  // Pass 2: Popular refresh — once library coverage catches up (or explicit popular_refresh),
  // revisit popular questions to generate alternative solution methods (Casio / Tư duy nhanh / Hình học hóa)
  if (candidates.length === 0 && mode !== "initial_coverage") {
    activePhase = "popular_refresh";
    const cutoffIso = new Date(
      Date.now() - cfg.refreshPopularAfterHours * 3600 * 1000,
    ).toISOString();
    const res = await env.DB.prepare(
      `SELECT q.id, q.exam_id, q.content, q.content_hash, q.format, q.options_json,
              q.correct_option_id, q.statements_json, q.short_answer_value, q.explanation,
              q.grade, q.subject_id, q.topic, COALESCE(q.usage_count, 0) AS usage_count,
              COALESCE(e.attempt_count, 0) AS exam_attempt_count,
              (COALESCE(e.attempt_count, 0) * 3.0 + COALESCE(q.usage_count, 0) * 2.0) AS popularity_score,
              sol.id AS existing_sol_id,
              sol.alternative_methods_json AS existing_alt_json,
              sol.revision_number AS existing_rev
       FROM questions q
       INNER JOIN ai_question_solutions sol ON sol.question_id = q.id
       LEFT JOIN exams e ON e.id = q.exam_id
       WHERE q.deleted_at IS NULL
         AND (sol.last_solved_at <= ? OR sol.revision_number < ?)
       ORDER BY popularity_score DESC, sol.revision_number ASC, sol.last_solved_at ASC
       LIMIT ?`,
    )
      .bind(cutoffIso, cfg.maxAlternativeMethods + 1, takeCount)
      .all<CandidateQuestionRow>();
    candidates = res.results || [];
  }

  if (candidates.length === 0) {
    const run = await recordRun({
      phase: activePhase,
      processed: 0,
      aligned: 0,
      mismatch: 0,
      status: "completed",
      summary: "Toàn bộ câu hỏi hiện tại đã có lời giải AI đầy đủ và cập nhật mới nhất.",
      modelUsed: cfg.primaryModel,
    });
    return { ok: true, run, message: run.summary };
  }

  const apiKey = (env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    const run = await recordRun({
      phase: activePhase,
      processed: 0,
      aligned: 0,
      mismatch: 0,
      status: "missing_api_key",
      summary: "Chưa cấu hình GEMINI_API_KEY trên Worker Secrets để chạy AI Solver.",
      modelUsed: cfg.primaryModel,
    });
    return { ok: false, run, message: run.summary };
  }

  let processed = 0;
  let aligned = 0;
  let mismatch = 0;
  let lastModelUsed = cfg.primaryModel;

  for (const item of candidates) {
    const teacherKey = extractTeacherAnswerKey(item);
    const options = safeParseJson<Array<{ id?: string; text?: string }>>(item.options_json, []);
    const stmts = safeParseJson<Array<{ id?: string; text?: string }>>(item.statements_json, []);
    const optionsBlock =
      options.length > 0
        ? `Các lựa chọn:\n${options.map((o) => `- ${o.id}: ${o.text}`).join("\n")}`
        : stmts.length > 0
          ? `Các mệnh đề Đúng/Sai:\n${stmts.map((s) => `- ${s.id}: ${s.text}`).join("\n")}`
          : "Dạng trả lời ngắn / Tự luận.";

    const existingAlts = safeParseJson<AiAlternativeSolutionMethod[]>(item.existing_alt_json, []);
    const isRefreshPass = Boolean(item.existing_sol_id);

    const prompt = isRefreshPass
      ? `ĐÂY LÀ CÂU HỎI ĐƯỢC HỌC SINH LÀM NHIỀU NHẤT (Lượt làm: ${item.exam_attempt_count + item.usage_count}).
Hãy bổ sung MỘT PHƯƠNG PHÁP GIẢI KHÁC MỚI (ví dụ: Bấm máy Casio 580VNX, Tư duy loại trừ nhanh, Đồ thị hóa, hoặc Tọa độ hóa Oxyz) khác với các hướng giải trước (${existingAlts.map((a) => a.title).join(", ") || "Cách chuẩn SGK"}).
${wrapUntrustedBlock("question_content", item.content, 2400)}
${optionsBlock}
Trả về JSON với các trường:
{
  "aiAnswerKey": "Đáp án ngắn gọn (ví dụ A hoặc a:Đ b:S c:Đ d:S hoặc giá trị số)",
  "approachTitle": "Tên phương pháp giải mới (VD: Cách 2 - Tư duy Casio nhanh)",
  "approachTag": "casio | quick_trick | visual_graph | alternative",
  "solutionMarkdown": "Lời giải chi tiết trình bày LaTeX $...$ rõ ràng từng bước"
}`
      : `Hãy giải độc lập, chính xác 100% câu hỏi Toán/Khoa học sau đây để lưu vào Thư viện Lời giải AI riêng.
Lớp ${item.grade || 12} · Chủ đề: ${item.topic || "Tổng hợp"}
${wrapUntrustedBlock("question_content", item.content, 2400)}
${optionsBlock}
Trả về JSON chính xác theo cấu trúc:
{
  "aiAnswerKey": "Chỉ ghi đáp án chốt (VD: A hoặc a:Đ b:S c:Đ d:S hoặc 12.5)",
  "approachTitle": "Phương pháp giải chuẩn chi tiết",
  "approachTag": "canonical_step_by_step",
  "solutionMarkdown": "Bài giải chi tiết, sư phạm, dùng $...$ cho công thức LaTeX"
}`;

    const systemInstruction = `Bạn là Giáo sư Toán Học Khai Sáng giải đề độc lập. Không bịa đặt đáp án. Nếu đề là trắc nghiệm 4 lựa chọn, aiAnswerKey chỉ ghi chữ cái A/B/C/D. Nếu Đúng/Sai ghi dạng "a:Đ b:S c:Đ d:S".\n${AI_GUARDRAIL_SYSTEM_RULE}`;

    let modelUsed = cfg.primaryModel;
    let callRes = await callGeminiSolverJson({
      apiKey,
      model: modelUsed,
      prompt,
      systemInstruction,
    });

    if (callRes.status === 429 || callRes.status >= 500) {
      modelUsed = cfg.fallbackModel;
      callRes = await callGeminiSolverJson({
        apiKey,
        model: modelUsed,
        prompt,
        systemInstruction,
      });
    }

    if (callRes.status === 429) {
      const nextCooldown = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      await env.KV.put(AI_SOLVER_COOLDOWN_KV_KEY, JSON.stringify(nextCooldown), {
        expirationTtl: 1200,
      }).catch(() => undefined);
      const run = await recordRun({
        phase: activePhase,
        processed,
        aligned,
        mismatch,
        status: "cooldown",
        summary: `Gặp giới hạn Free API (HTTP 429). Đã lưu ${processed} lời giải trước khi kích hoạt nghỉ 20 phút.`,
        modelUsed,
      });
      return { ok: true, run, message: run.summary };
    }

    if (!callRes.data) continue;

    lastModelUsed = modelUsed;
    quotaUsedToday += 1;
    await env.KV.put(aiQuotaKvKey(dateKey), JSON.stringify(quotaUsedToday), {
      expirationTtl: 86400 * 2,
    }).catch(() => undefined);

    const nowIso = new Date().toISOString();
    const isAligned =
      !teacherKey ||
      normalizeComparableKey(callRes.data.aiAnswerKey) === normalizeComparableKey(teacherKey) ||
      normalizeComparableKey(callRes.data.aiAnswerKey).startsWith(
        normalizeComparableKey(teacherKey),
      );

    if (isAligned) aligned += 1;
    else mismatch += 1;

    const revNumber = isRefreshPass ? Number(item.existing_rev || 1) + 1 : 1;
    const nextAlts: AiAlternativeSolutionMethod[] = isRefreshPass
      ? [
          ...existingAlts,
          {
            title: callRes.data.approachTitle || `Cách giải bổ sung #${revNumber}`,
            approachTag: callRes.data.approachTag || "alternative",
            contentMarkdown: callRes.data.solutionMarkdown,
            modelUsed,
            createdAt: nowIso,
          },
        ].slice(-cfg.maxAlternativeMethods)
      : existingAlts;

    const solId = item.existing_sol_id || `aisol-${crypto.randomUUID().slice(0, 12)}`;
    const r2Key = `ai-solutions/${item.exam_id || "standalone"}/${item.id}-v${revNumber}.json`;

    const existingRow = isRefreshPass
      ? await env.DB.prepare("SELECT solution_markdown FROM ai_question_solutions WHERE id = ?")
          .bind(solId)
          .first<{ solution_markdown: string }>()
      : null;

    const primaryMarkdown = isRefreshPass
      ? existingRow?.solution_markdown || callRes.data.solutionMarkdown
      : callRes.data.solutionMarkdown;

    await env.DB.prepare(
      `INSERT INTO ai_question_solutions (
         id, question_id, exam_id, content_hash, popularity_score, attempt_count,
         ai_answer_key, teacher_answer_key, is_key_aligned, solution_markdown,
         alternative_methods_json, model_used, revision_number, r2_object_key,
         quota_date, last_solved_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(question_id) DO UPDATE SET
         exam_id = COALESCE(excluded.exam_id, ai_question_solutions.exam_id),
         popularity_score = excluded.popularity_score,
         attempt_count = excluded.attempt_count,
         ai_answer_key = excluded.ai_answer_key,
         teacher_answer_key = excluded.teacher_answer_key,
         is_key_aligned = excluded.is_key_aligned,
         solution_markdown = excluded.solution_markdown,
         alternative_methods_json = excluded.alternative_methods_json,
         model_used = excluded.model_used,
         revision_number = excluded.revision_number,
         r2_object_key = excluded.r2_object_key,
         quota_date = excluded.quota_date,
         last_solved_at = excluded.last_solved_at,
         updated_at = excluded.updated_at`,
    )
      .bind(
        solId,
        item.id,
        item.exam_id || null,
        item.content_hash || item.id,
        Number(item.popularity_score || 0),
        Number(item.exam_attempt_count || 0) + Number(item.usage_count || 0),
        callRes.data.aiAnswerKey || teacherKey || "N/A",
        teacherKey,
        isAligned ? 1 : 0,
        primaryMarkdown,
        JSON.stringify(nextAlts),
        modelUsed,
        revNumber,
        r2Key,
        dateKey,
        nowIso,
        nowIso,
        nowIso,
      )
      .run();

    const record: AiQuestionSolutionRecord = {
      id: solId,
      questionId: item.id,
      examId: item.exam_id || null,
      popularityScore: Number(item.popularity_score || 0),
      attemptCount: Number(item.exam_attempt_count || 0) + Number(item.usage_count || 0),
      aiAnswerKey: callRes.data.aiAnswerKey || teacherKey || "N/A",
      teacherAnswerKey: teacherKey,
      isKeyAligned: isAligned,
      solutionMarkdown: primaryMarkdown,
      alternativeMethods: nextAlts,
      modelUsed,
      revisionNumber: revNumber,
      r2ObjectKey: r2Key,
      quotaDate: dateKey,
      lastSolvedAt: nowIso,
    };

    await env.R2.put(r2Key, JSON.stringify({ ...record, questionContent: item.content }, null, 2), {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    }).catch(() => undefined);

    await env.KV.put(`kv:ai_sol:q:${item.id}`, JSON.stringify(record), {
      expirationTtl: 3600,
    }).catch(() => undefined);

    processed += 1;
  }

  const run = await recordRun({
    phase: activePhase,
    processed,
    aligned,
    mismatch,
    status: "completed",
    summary: `Hoàn tất giải ${processed} câu (${activePhase === "popular_refresh" ? "Cập nhật phương pháp mới đề phổ biến" : "Phủ kho theo độ phổ biến"}): khớp ${aligned}, lệch ${mismatch}.`,
    modelUsed: lastModelUsed,
  });

  return { ok: true, run, message: run.summary };
}

export async function handleAiSolutionAndStudioWorkerRoutes(params: {
  request: Request;
  pathname: string;
  url: URL;
  env: AiAndStudioBindings;
  ctx: { waitUntil(p: Promise<unknown>): void };
  cors: Record<string, string>;
  user: { uid: string; email: string; name: string } | null;
  isAdmin: boolean;
  isStaff: boolean;
  jsonResponse: (data: unknown, status: number, cors: Record<string, string>) => Response;
}): Promise<Response | null> {
  const { request, pathname, url, env, ctx, cors, user, isAdmin, isStaff, jsonResponse } = params;

  // 1. Track Popularity & Exam Attempts (public/authenticated telemetry)
  if (request.method === "POST" && pathname === "/api/cf/library/track-attempt") {
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as {
      examId?: string;
      questionIds?: string[];
    };
    const now = new Date().toISOString();
    if (body.examId) {
      await env.DB.prepare(
        "UPDATE exams SET attempt_count = COALESCE(attempt_count, 0) + 1, updated_at = ? WHERE id = ?",
      )
        .bind(now, String(body.examId).slice(0, 120))
        .run()
        .catch(() => undefined);
    }
    const qIds = Array.isArray(body.questionIds)
      ? body.questionIds.map((q) => String(q).slice(0, 120)).filter(Boolean).slice(0, 60)
      : [];
    for (const qId of qIds) {
      await env.DB.prepare(
        "UPDATE questions SET usage_count = COALESCE(usage_count, 0) + 1, updated_at = ? WHERE id = ?",
      )
        .bind(now, qId)
        .run()
        .catch(() => undefined);
      await env.DB.prepare(
        `UPDATE ai_question_solutions
         SET attempt_count = attempt_count + 1,
             popularity_score = popularity_score + 2.0,
             updated_at = ?
         WHERE question_id = ?`,
      )
        .bind(now, qId)
        .run()
        .catch(() => undefined);
    }
    return jsonResponse({ ok: true }, 200, cors);
  }

  // 2. AI Solution Library Queries
  if (request.method === "GET" && pathname === "/api/cf/ai-library/stats") {
    await ensureAiAndStudioSchema(env.DB);
    const cfg = await loadAiSolverConfigWorker(env);
    const dateKey = todayDateKey();
    const usedTodayRaw = await env.KV.get<number>(aiQuotaKvKey(dateKey), "json").catch(() => null);
    const cooldownUntil = await env.KV.get<string>(AI_SOLVER_COOLDOWN_KV_KEY, "json").catch(
      () => null,
    );

    const [qCountRow, eCountRow, solAggRow, popularExamsRows, recentSolRows, recentRunRows] =
      await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM questions WHERE deleted_at IS NULL").first<{
          cnt: number;
        }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM exams WHERE deleted_at IS NULL").first<{
          cnt: number;
        }>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS solved,
                  COALESCE(SUM(CASE WHEN is_key_aligned = 1 THEN 1 ELSE 0 END), 0) AS aligned,
                  COALESCE(SUM(CASE WHEN is_key_aligned = 0 THEN 1 ELSE 0 END), 0) AS mismatch
           FROM ai_question_solutions`,
        ).first<{ solved: number; aligned: number; mismatch: number }>(),
        env.DB.prepare(
          `SELECT e.id, e.title, e.grade, e.subject_id, COALESCE(e.attempt_count, 0) AS attempt_count,
                  (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.deleted_at IS NULL) AS question_count,
                  (SELECT COUNT(*) FROM ai_question_solutions s WHERE s.exam_id = e.id) AS ai_solved_count,
                  (SELECT COUNT(*) FROM ai_question_solutions s WHERE s.exam_id = e.id AND s.is_key_aligned = 1) AS ai_aligned_count
           FROM exams e
           WHERE e.deleted_at IS NULL
           ORDER BY COALESCE(e.attempt_count, 0) DESC, e.updated_at DESC
           LIMIT 10`,
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          "SELECT * FROM ai_question_solutions ORDER BY popularity_score DESC, updated_at DESC LIMIT 12",
        ).all<Record<string, unknown>>(),
        env.DB.prepare("SELECT * FROM ai_solver_runs ORDER BY created_at DESC LIMIT 12").all<
          Record<string, unknown>
        >(),
      ]);

    const totalQuestions = qCountRow?.cnt || 0;
    const solvedCount = solAggRow?.solved || 0;
    const alignedCount = solAggRow?.aligned || 0;
    const mismatchCount = solAggRow?.mismatch || 0;
    const usedToday = typeof usedTodayRaw === "number" ? usedTodayRaw : 0;

    return jsonResponse(
      {
        ok: true,
        config: cfg,
        quota: {
          date: dateKey,
          usedToday,
          remainingToday: Math.max(0, cfg.dailyFreeQuotaCap - usedToday),
          dailyCap: cfg.dailyFreeQuotaCap,
          cooldownUntil,
        },
        coverage: {
          totalQuestionsInLibrary: totalQuestions,
          solvedQuestionsCount: solvedCount,
          unsolvedQuestionsCount: Math.max(0, totalQuestions - solvedCount),
          coveragePercent:
            totalQuestions > 0 ? Math.min(100, Math.round((solvedCount / totalQuestions) * 100)) : 0,
          alignedCount,
          mismatchCount,
          alignmentRatePercent:
            solvedCount > 0 ? Math.round((alignedCount / solvedCount) * 100) : 100,
          totalExamsCount: eCountRow?.cnt || 0,
        },
        topPopularExams: (popularExamsRows.results || []).map((r) => ({
          id: String(r.id),
          title: String(r.title),
          grade: Number(r.grade || 12),
          subjectId: String(r.subject_id || "math"),
          attemptCount: Number(r.attempt_count || 0),
          questionCount: Number(r.question_count || 0),
          aiSolvedCount: Number(r.ai_solved_count || 0),
          aiAlignedCount: Number(r.ai_aligned_count || 0),
        })),
        recentSolutions: (recentSolRows.results || []).map(mapAiSolutionRow),
        recentRuns: (recentRunRows.results || []).map((r) => ({
          id: String(r.id),
          triggerSource: String(r.trigger_source),
          runPhase: String(r.run_phase),
          processedCount: Number(r.processed_count || 0),
          alignedCount: Number(r.aligned_count || 0),
          mismatchCount: Number(r.mismatch_count || 0),
          quotaUsedToday: Number(r.quota_used_today || 0),
          quotaLimitToday: Number(r.quota_limit_today || 180),
          modelUsed: String(r.model_used || ""),
          status: String(r.status || ""),
          summary: String(r.summary || ""),
          createdAt: String(r.created_at || ""),
        })),
      },
      200,
      cors,
    );
  }

  if (request.method === "GET" && pathname.startsWith("/api/cf/ai-library/question/")) {
    await ensureAiAndStudioSchema(env.DB);
    const questionId = decodeURIComponent(
      pathname.slice("/api/cf/ai-library/question/".length),
    ).trim();
    if (!questionId) return jsonResponse({ solution: null }, 200, cors);

    const cached = await env.KV.get<AiQuestionSolutionRecord>(
      `kv:ai_sol:q:${questionId}`,
      "json",
    ).catch(() => null);
    if (cached) {
      return jsonResponse({ ok: true, solution: cached, cached: true }, 200, cors);
    }

    const row = await env.DB.prepare(
      "SELECT * FROM ai_question_solutions WHERE question_id = ? LIMIT 1",
    )
      .bind(questionId)
      .first<Record<string, unknown>>();
    if (!row) return jsonResponse({ ok: true, solution: null }, 200, cors);
    const mapped = mapAiSolutionRow(row);
    ctx.waitUntil(
      env.KV.put(`kv:ai_sol:q:${questionId}`, JSON.stringify(mapped), {
        expirationTtl: 3600,
      }).catch(() => undefined),
    );
    return jsonResponse({ ok: true, solution: mapped }, 200, cors);
  }

  if (request.method === "GET" && pathname.startsWith("/api/cf/ai-library/exam/")) {
    await ensureAiAndStudioSchema(env.DB);
    const examId = decodeURIComponent(pathname.slice("/api/cf/ai-library/exam/".length)).trim();
    const rows = await env.DB.prepare(
      `SELECT sol.*
       FROM ai_question_solutions sol
       WHERE sol.exam_id = ?
          OR sol.question_id IN (SELECT question_id FROM exam_question_links WHERE exam_id = ?)
       ORDER BY sol.popularity_score DESC`,
    )
      .bind(examId, examId)
      .all<Record<string, unknown>>();
    const solutions = (rows.results || []).map(mapAiSolutionRow);
    const solutionsByQuestionId: Record<string, AiQuestionSolutionRecord> = {};
    let alignedCount = 0;
    for (const sol of solutions) {
      solutionsByQuestionId[sol.questionId] = sol;
      if (sol.isKeyAligned) alignedCount += 1;
    }
    return jsonResponse(
      {
        ok: true,
        solutions,
        solutionsByQuestionId,
        alignedCount,
        totalSolved: solutions.length,
      },
      200,
      cors,
    );
  }

  if (request.method === "POST" && pathname === "/api/cf/admin/ai-solver/run-batch") {
    if (!isAdmin) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới có quyền kích hoạt AI Solver." }, 403, cors);
    }
    const body = (await request.json().catch(() => ({}))) as {
      maxItems?: number;
      mode?: "auto" | "initial_coverage" | "popular_refresh";
    };
    const res = await runAutonomousAiSolverBatch(env, {
      triggerSource: "admin_manual",
      maxItems: body.maxItems,
      mode: body.mode || "auto",
    });
    return jsonResponse(res, 200, cors);
  }

  if (request.method === "PUT" && pathname === "/api/cf/admin/ai-solver/config") {
    if (!isAdmin) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới có quyền lưu cấu hình AI Solver." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const current = await loadAiSolverConfigWorker(env);
    const body = (await request.json().catch(() => ({}))) as Partial<AiSolverConfig>;
    const merged = normalizeAiSolverConfig({ ...current, ...body });
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO system_settings (setting_key, value_json, updated_by, updated_at)
       VALUES ('ai_solver_config', ?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
    )
      .bind(JSON.stringify(merged), user?.email || "Admin", now)
      .run();
    await env.KV.put(AI_SOLVER_CONFIG_KV_KEY, JSON.stringify(merged), {
      expirationTtl: 300,
    }).catch(() => undefined);
    return jsonResponse({ ok: true, config: merged }, 200, cors);
  }

  // 3. Portable MOET Exam Studio Endpoints (/api/exam-studio/* & aliases)
  if (pathname === "/api/library" && request.method === "GET") {
    return jsonResponse({ folders: [], resources: [] }, 200, cors);
  }

  if (pathname === "/api/library/resources" && request.method === "POST") {
    if (!user && !isAdmin) {
      return jsonResponse({ error: "Yêu cầu đăng nhập để lưu vào Thư viện." }, 401, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = `tpl-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const title = sanitizePromptText(body.title, 180) || "Đề Toán Chuẩn BGD";
    const rawMarkdown = String(body.contentMarkdown || "");
    await env.DB.prepare(
      `INSERT INTO tks_exam_templates (id, author_uid, author_name, title, grade, subject, folder_id, raw_markdown, visibility, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        user?.uid || "admin",
        String(body.ownerName || user?.name || "Giáo viên TKS").slice(0, 100),
        title,
        String(body.grade || "Lớp 12").slice(0, 40),
        String(body.subjectTopic || "Toán học").slice(0, 80),
        String(body.folderId || "de_thi").slice(0, 64),
        rawMarkdown,
        body.scope === "center_shared" ? "public" : "private",
        now,
        now,
      )
      .run();
    return jsonResponse({ ok: true, id, title }, 201, cors);
  }

  if (pathname === "/api/platform/config" && request.method === "GET") {
    return jsonResponse({ ok: true, config: null }, 200, cors);
  }

  if (pathname === "/api/exam-studio/templates" && request.method === "GET") {
    await ensureAiAndStudioSchema(env.DB);
    const rows = await env.DB.prepare(
      "SELECT * FROM tks_exam_templates ORDER BY updated_at DESC LIMIT 40",
    ).all<Record<string, unknown>>();
    const templates = (rows.results || []).map((r) => {
      const parsed = safeParseJson<Record<string, unknown>>(r.print_profile_json, {});
      return {
        id: String(r.id),
        code: String(parsed.code || `MOET-${new Date().getFullYear()}`),
        title: String(r.title),
        circularRef: String(parsed.circularRef || "Cập nhật chuẩn Bộ GD&ĐT"),
        updatedYear: String(parsed.updatedYear || "2025–2026"),
        gradeScope: String(r.grade || "Lớp 12"),
        durationMinutes: Number(r.duration_minutes || 90),
        summary: String(parsed.summary || ""),
        isOfficialLatest: true,
        cognitiveMatrix: parsed.cognitiveMatrix || {
          nhanBiet: 30,
          thongHieu: 40,
          vanDung: 20,
          vanDungCao: 10,
        },
        sections: Array.isArray(parsed.sections) ? parsed.sections : [],
        scaffoldMarkdown: String(r.raw_markdown || ""),
        sampleLatexSnippets: Array.isArray(parsed.sampleLatexSnippets)
          ? parsed.sampleLatexSnippets
          : [],
        updatedAt: String(r.updated_at || ""),
      };
    });
    return jsonResponse({ templates }, 200, cors);
  }

  if (pathname === "/api/exam-studio/templates" && request.method === "POST") {
    if (!isStaff && !isAdmin) {
      return jsonResponse({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được lưu mẫu đề." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const title = sanitizePromptText(body.title, 180);
    if (!title) return jsonResponse({ error: "Thiếu tiêu đề mẫu đề." }, 400, cors);
    const id = typeof body.id === "string" && body.id.trim() ? body.id.trim() : `moet-tpl-${Date.now()}`;
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO tks_exam_templates (id, author_uid, author_name, title, grade, duration_minutes, raw_markdown, print_profile_json, visibility, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'public', ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         grade = excluded.grade,
         duration_minutes = excluded.duration_minutes,
         raw_markdown = excluded.raw_markdown,
         print_profile_json = excluded.print_profile_json,
         updated_at = excluded.updated_at`,
    )
      .bind(
        id,
        user?.uid || "admin",
        user?.name || "Giáo viên TKS",
        title,
        String(body.gradeScope || "Lớp 12").slice(0, 40),
        Math.max(15, Math.min(180, Number(body.durationMinutes) || 90)),
        String(body.scaffoldMarkdown || ""),
        JSON.stringify({
          code: body.code,
          circularRef: body.circularRef,
          updatedYear: body.updatedYear,
          summary: body.summary,
          cognitiveMatrix: body.cognitiveMatrix,
          sections: body.sections,
          sampleLatexSnippets: body.sampleLatexSnippets,
        }),
        now,
        now,
      )
      .run();
    return jsonResponse({ ok: true, template: { ...body, id, title, updatedAt: now } }, 201, cors);
  }

  if (pathname === "/api/exam-studio/print-templates" && request.method === "GET") {
    await ensureAiAndStudioSchema(env.DB);
    const rows = await env.DB.prepare(
      "SELECT profile_json FROM exam_print_templates ORDER BY is_default DESC, updated_at DESC LIMIT 60",
    ).all<{ profile_json: string }>();
    const templates = (rows.results || [])
      .map((r) => safeParseJson<Record<string, unknown> | null>(r.profile_json, null))
      .filter(Boolean);
    return jsonResponse({ templates }, 200, cors);
  }

  if (pathname === "/api/exam-studio/print-templates" && request.method === "POST") {
    if (!isStaff && !isAdmin) {
      return jsonResponse({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được lưu mẫu in." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const name = sanitizePromptText(body.name, 96);
    if (!name) return jsonResponse({ error: "Thiếu tên mẫu in." }, 400, cors);
    const id = typeof body.id === "string" && body.id.trim() ? body.id.trim() : `ptpl-${Date.now()}`;
    const now = new Date().toISOString();
    const profile = { ...body, id, name, ownerEmail: user?.email || "", isDefault: false, updatedAt: now };
    await env.DB.prepare(
      `INSERT INTO exam_print_templates (id, owner_uid, name, profile_json, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, profile_json = excluded.profile_json, updated_at = excluded.updated_at`,
    )
      .bind(id, user?.uid || "admin", name, JSON.stringify(profile), now, now)
      .run();
    return jsonResponse({ ok: true, template: profile }, 200, cors);
  }

  if (request.method === "DELETE" && pathname.startsWith("/api/exam-studio/print-templates/")) {
    if (!isStaff && !isAdmin) {
      return jsonResponse({ error: "Không có quyền xóa mẫu in." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const id = decodeURIComponent(pathname.slice("/api/exam-studio/print-templates/".length));
    await env.DB.prepare("DELETE FROM exam_print_templates WHERE id = ? AND is_default = 0")
      .bind(id)
      .run();
    return jsonResponse({ ok: true, deletedId: id }, 200, cors);
  }

  if (pathname === "/api/exam-studio/agent-state" && request.method === "GET") {
    const teacherEmail = url.searchParams.get("teacherEmail") || user?.email || "teacher@toankhaisang.app";
    const teacherName = url.searchParams.get("teacherName") || user?.name || "Giáo viên Toán Khai Sáng";
    const nowIso = new Date().toISOString();
    return jsonResponse(
      {
        plans: [],
        license: {
          teacherEmail,
          teacherName,
          planId: "free_basic",
          status: "active",
          quotaMonthly: 30,
          quotaUsedThisMonth: 0,
          preferredCircularCode: "BGD-2025",
          updatedAt: nowIso,
        },
        allLicenses: [],
        economics: {
          activeLicensesCount: 1,
          pendingApprovalsCount: 0,
          totalRetailRevenueVnd: 0,
          totalWholesaleApiCostVnd: 0,
          estimatedGrossMarginVnd: 0,
        },
      },
      200,
      cors,
    );
  }

  if (
    (pathname === "/api/exam-studio/agent-request-upgrade" ||
      pathname === "/api/exam-studio/agent-approve") &&
    request.method === "POST"
  ) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return jsonResponse(
      {
        ok: true,
        license: {
          teacherEmail: String(body.teacherEmail || user?.email || "teacher@toankhaisang.app"),
          teacherName: String(body.teacherName || user?.name || "Giáo viên TKS"),
          planId: String(body.requestedPlanId || "free_basic"),
          status: "active",
          quotaMonthly: 60,
          quotaUsedThisMonth: 0,
          personaPrompt: String(body.personaPrompt || ""),
          preferredCircularCode: String(body.preferredCircularCode || "BGD-2025"),
          updatedAt: new Date().toISOString(),
        },
      },
      200,
      cors,
    );
  }

  if (pathname === "/api/exam-studio/ai-generate-exam" && request.method === "POST") {
    if (!isStaff && !isAdmin) {
      return jsonResponse({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được dùng AI soạn đề." }, 403, cors);
    }
    const apiKey = (env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return jsonResponse({ error: "GEMINI_API_KEY chưa được cấu hình trên Cloudflare Worker." }, 503, cors);
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const grade = sanitizePromptText(body.grade, 40) || "Lớp 12";
    const topic = sanitizePromptText(body.topic, 180) || "Hàm số & Hình học không gian";
    const difficultyFocus = sanitizePromptText(body.difficultyFocus, 140) || "Cân bằng 30-40-20-10";
    const mode = body.mode === "shuffle_variant" ? "shuffle_variant" : "generate_new";

    const prompt = `Hãy soạn 1 đề kiểm tra Toán học (${grade}, chủ đề: ${topic}, trọng tâm độ khó: ${difficultyFocus}, chế độ: ${mode}) chuẩn cấu trúc Bộ GD&ĐT (Phần I Trắc nghiệm 4 lựa chọn, Phần II Đúng/Sai, Phần III Trả lời ngắn), kèm đáp án chi tiết.
${mode === "shuffle_variant" && body.currentDraft ? wrapUntrustedBlock("currentDraft", String(body.currentDraft), 2500) : ""}
Trả về JSON: { "suggestedTitle": string, "summary": string, "contentMarkdown": string, "latexSnippets": string[], "contextualTips": string[], "onlineQuestions": [{ "label": string, "promptText": string, "maxPoints": number, "questionType": "multiple_choice" | "true_false" | "short_answer" | "essay", "expectedAnswer": string, "topicTag": string }] }`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: `Bạn là Trợ lý Soạn Đề Toán Chuẩn Bộ GD&ĐT.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: 3500 },
        }),
      },
    );
    if (!res.ok) {
      return jsonResponse({ error: `AI Gateway HTTP ${res.status}` }, 502, cors);
    }
    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const parsed = sanitizeAiStructuredValue(
      safeParseJson<Record<string, unknown>>(
        payload.candidates?.[0]?.content?.parts?.[0]?.text || "{}",
        {},
      ),
    );
    return jsonResponse({ ok: true, result: parsed }, 200, cors);
  }

  if (pathname === "/api/exam-studio/assignments" && request.method === "GET") {
    await ensureAiAndStudioSchema(env.DB);
    const [asgRows, subRows] = await Promise.all([
      env.DB.prepare("SELECT * FROM tks_exam_assignments ORDER BY created_at DESC LIMIT 40").all<
        Record<string, unknown>
      >(),
      env.DB.prepare("SELECT * FROM tks_exam_submissions ORDER BY submitted_at DESC LIMIT 80").all<
        Record<string, unknown>
      >(),
    ]);
    return jsonResponse(
      {
        assignments: (asgRows.results || []).map((a) => ({
          id: String(a.id),
          title: String(a.title),
          durationMinutes: Number(a.duration_minutes || 90),
          teacherName: String(a.teacher_name || ""),
          questions: safeParseJson(a.answer_key_json, []),
          createdAt: String(a.created_at || ""),
        })),
        submissions: (subRows.results || []).map((s) => ({
          id: String(s.id),
          assignmentId: String(s.assignment_id),
          studentName: String(s.student_name),
          score10: Number(s.score10 || 0),
          submittedAt: String(s.submitted_at || ""),
        })),
      },
      200,
      cors,
    );
  }

  if (pathname === "/api/exam-studio/assignments" && request.method === "POST") {
    if (!isStaff && !isAdmin) {
      return jsonResponse({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được giao đề." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const title = sanitizePromptText(body.title, 180);
    if (!title) return jsonResponse({ error: "Thiếu tiêu đề bài kiểm tra." }, 400, cors);
    const id = `asg-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO tks_exam_assignments (id, teacher_uid, teacher_name, title, duration_minutes, raw_markdown, figures_json, answer_key_json, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`,
    )
      .bind(
        id,
        user?.uid || "admin",
        String(body.teacherName || user?.name || "Giáo viên TKS").slice(0, 100),
        title,
        Math.max(10, Math.min(180, Number(body.durationMinutes) || 90)),
        String(body.contentMarkdown || ""),
        JSON.stringify(body.figures || []),
        JSON.stringify(body.questions || []),
        now,
      )
      .run();
    return jsonResponse({ ok: true, id, title }, 201, cors);
  }

  if (pathname === "/api/exam-studio/submissions" && request.method === "POST") {
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = `sub-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO tks_exam_submissions (id, assignment_id, student_uid, student_name, student_class, answers_json, score10, graded_details_json, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        String(body.assignmentId || ""),
        user?.uid || null,
        String(body.studentName || user?.name || "Học sinh").slice(0, 100),
        String(body.grade || "Lớp 12").slice(0, 40),
        JSON.stringify(body.answers || {}),
        Number(body.score10 || 0),
        JSON.stringify(body.details || {}),
        now,
      )
      .run();
    return jsonResponse({ ok: true, id, submittedAt: now }, 201, cors);
  }

  return null;
}
