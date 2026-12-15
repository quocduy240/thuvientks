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
import {
  computeContentHash,
  normalizeExternalExam,
  type CognitiveLevel,
  type MoetQuestionType,
  type NormalizedQuestionV2,
  type SupportedImportPlatform,
} from "../../core/universal-exam-importer";
import {
  assembleQuestionsFromMatrix,
  generateShuffledExamVariants,
  gradeMoetSubmission,
  type GeneratedExamVariant,
  type MatrixCellSpec,
  type MoetMatrixBlueprint,
} from "../../core/moet-matrix-engine";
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
const AI_SOLVER_CRON_LOCK_KV_KEY = "cron:ai_solver:lock";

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
    `CREATE TABLE IF NOT EXISTS exam_matrices (
      id TEXT PRIMARY KEY,
      author_uid TEXT NOT NULL,
      title TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT '12',
      subject TEXT NOT NULL DEFAULT 'Toán học',
      total_points REAL NOT NULL DEFAULT 10.0,
      cells_json TEXT NOT NULL DEFAULT '[]',
      selected_question_ids_json TEXT NOT NULL DEFAULT '[]',
      ai_filled_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE TABLE IF NOT EXISTS external_question_sources (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      source_hash TEXT NOT NULL,
      external_uid TEXT,
      raw_meta_json TEXT NOT NULL DEFAULT '{}',
      imported_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_ext_q_sources_hash ON external_question_sources(source_hash)`,
    `CREATE TABLE IF NOT EXISTS tks_exam_assignments (
      id TEXT PRIMARY KEY,
      teacher_uid TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      title TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      raw_markdown TEXT NOT NULL,
      figures_json TEXT NOT NULL DEFAULT '[]',
      answer_key_json TEXT NOT NULL DEFAULT '{}',
      matrix_id TEXT,
      access_code TEXT,
      time_limit_minutes INTEGER NOT NULL DEFAULT 90,
      shuffle_mode TEXT NOT NULL DEFAULT 'full',
      variants_json TEXT NOT NULL DEFAULT '[]',
      anti_cheat_json TEXT NOT NULL DEFAULT '{}',
      allow_guest_roster INTEGER NOT NULL DEFAULT 1,
      start_at TEXT,
      end_at TEXT,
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
    `ALTER TABLE tks_exam_assignments ADD COLUMN matrix_id TEXT`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN access_code TEXT`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN time_limit_minutes INTEGER NOT NULL DEFAULT 90`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN shuffle_mode TEXT NOT NULL DEFAULT 'full'`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN variants_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN anti_cheat_json TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN allow_guest_roster INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN start_at TEXT`,
    `ALTER TABLE tks_exam_assignments ADD COLUMN end_at TEXT`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_tks_assignments_code ON tks_exam_assignments(access_code)`,
    `ALTER TABLE lesson_plans ADD COLUMN interactive_embeds_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE lesson_plans ADD COLUMN quick_quiz_exam_id TEXT`,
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
    const stmts = safeParseJson<Array<{ id?: string; isTrue?: boolean; isCorrect?: boolean }>>(
      qRow.options_json ?? qRow.statements_json,
      [],
    );
    if (stmts.length > 0) {
      return stmts
        .map((s, idx) => `${s.id || String.fromCharCode(97 + idx)}:${(s.isTrue ?? s.isCorrect) ? "Đ" : "S"}`)
        .join(" ");
    }
  }
  if (format === "short_answer") {
    return String(qRow.answer_key ?? qRow.short_answer_value ?? "").trim();
  }
  return String(qRow.answer_key ?? qRow.correct_option_id ?? "").trim().toUpperCase();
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
  answer_key?: string;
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

function cognitiveToDifficulty(level: CognitiveLevel): string {
  if (level === "NB") return "nhan_biet";
  if (level === "TH") return "thong_hieu";
  if (level === "VD") return "van_dung";
  return "van_dung_cao";
}

function difficultyToCognitive(diff: string): CognitiveLevel {
  const d = String(diff || "").toLowerCase();
  if (d === "nhan_biet" || d === "nb") return "NB";
  if (d === "van_dung" || d === "vd") return "VD";
  if (d === "van_dung_cao" || d === "vdc") return "VDC";
  return "TH";
}

function generateShortAccessCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function sanitizeVariantForStudent(variant: GeneratedExamVariant) {
  return {
    variantCode: variant.variantCode,
    questions: variant.questions.map((q) => ({
      uid: q.uid,
      originalQuestionId: q.originalQuestionId,
      orderIndex: q.orderIndex,
      questionType: q.questionType,
      stem: q.stem,
      options: q.options?.map((o) => ({ id: o.id, text: o.text })),
      statements: q.statements?.map((s) => ({ id: s.id, text: s.text })),
      chapter: q.chapter,
      topic: q.topic,
      cognitiveLevel: q.cognitiveLevel,
      points: q.points,
    })),
  };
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
    Math.min(5, Number(options?.maxItems) || cfg.batchSizePerRun || 5),
  );

  const existingLock = env.KV
    ? await env.KV.get(AI_SOLVER_CRON_LOCK_KV_KEY).catch(() => null)
    : null;
  if (existingLock) {
    const run: AiSolverRunRecord = {
      id: `aisrun-${crypto.randomUUID().slice(0, 12)}`,
      triggerSource,
      runPhase: "locked",
      processedCount: 0,
      alignedCount: 0,
      mismatchCount: 0,
      quotaUsedToday: 0,
      quotaLimitToday: cfg.dailyFreeQuotaCap,
      modelUsed: cfg.primaryModel,
      status: "skipped_locked",
      summary: `Bỏ qua lượt chạy do khóa phân tán ${AI_SOLVER_CRON_LOCK_KV_KEY} đang hoạt động.`,
      createdAt: new Date().toISOString(),
    };
    return { ok: true, run, message: run.summary };
  }

  if (env.KV) {
    await env.KV.put(AI_SOLVER_CRON_LOCK_KV_KEY, new Date().toISOString(), {
      expirationTtl: 600,
    }).catch(() => undefined);
  }

  try {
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
    const takeCount = Math.min(5, batchLimit, remainingQuota);
    const mode = options?.mode || "auto";

  // Pass 1: Unsolved questions prioritized by popularity (exam attempts * 3 + question usage * 2)
  let candidates: CandidateQuestionRow[] = [];
  let activePhase = "initial_coverage";

  if (mode !== "popular_refresh") {
    const res = await env.DB.prepare(
      `SELECT q.id, q.exam_id, q.content, q.content_hash, q.format, q.options_json,
              q.answer_key, q.explanation,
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
              q.answer_key, q.explanation,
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
        summary: `Gặp giới hạn Free API (HTTP 429). Dừng sớm và lưu ${processed} lời giải trước khi kích hoạt nghỉ 20 phút.`,
        modelUsed,
      });
      return { ok: true, run, message: run.summary };
    }

    if (callRes.status >= 500) {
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
        summary: `Gặp giới hạn Free API (HTTP 429). Dừng sớm và lưu ${processed} lời giải trước khi kích hoạt nghỉ 20 phút.`,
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
  } finally {
    if (env.KV) {
      await env.KV.delete(AI_SOLVER_CRON_LOCK_KV_KEY).catch(() => undefined);
    }
  }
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

  // =========================================================================
  // 4. ON-DEMAND PRIORITY AI SOLVER (/api/cf/ai-library/solve-now)
  // =========================================================================
  if (pathname === "/api/cf/ai-library/solve-now" && request.method === "POST") {
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as {
      questionId?: string;
      examId?: string;
      assignmentAccessCode?: string;
      content?: string;
      format?: string;
      options?: Array<{ id?: string; text?: string }>;
      statements?: Array<{ id?: string; text?: string }>;
      teacherAnswerKey?: string;
      grade?: number;
      topic?: string;
      forceRefresh?: boolean;
    };

    const qId = String(body.questionId || "").trim().slice(0, 128);
    if (!qId && !body.content) {
      return jsonResponse({ error: "Thiếu questionId hoặc nội dung câu hỏi." }, 400, cors);
    }

    // Access guard: authenticated user, staff/admin, or valid published room code
    if (!user && !isAdmin && !isStaff) {
      const code = String(body.assignmentAccessCode || "").trim().toUpperCase();
      if (!code) {
        return jsonResponse({ error: "Yêu cầu đăng nhập hoặc mã phòng thi hợp lệ để giải ngay." }, 401, cors);
      }
      const roomCheck = await env.DB.prepare(
        "SELECT id FROM tks_exam_assignments WHERE access_code = ? AND status = 'published' LIMIT 1",
      )
        .bind(code)
        .first<{ id: string }>();
      if (!roomCheck) {
        return jsonResponse({ error: "Mã phòng thi không hợp lệ." }, 403, cors);
      }
    }

    // Check KV & D1 cache first unless forceRefresh is requested by staff/admin
    if (qId && !(body.forceRefresh && (isAdmin || isStaff))) {
      const kvCached = await env.KV.get<AiQuestionSolutionRecord>(`kv:ai_sol:q:${qId}`, "json").catch(
        () => null,
      );
      if (kvCached) {
        return jsonResponse({ ok: true, solution: kvCached, cached: true }, 200, cors);
      }
      const d1Row = await env.DB.prepare(
        "SELECT * FROM ai_question_solutions WHERE question_id = ? LIMIT 1",
      )
        .bind(qId)
        .first<Record<string, unknown>>();
      if (d1Row) {
        const mapped = mapAiSolutionRow(d1Row);
        ctx.waitUntil(
          env.KV.put(`kv:ai_sol:q:${qId}`, JSON.stringify(mapped), {
            expirationTtl: 3600,
          }).catch(() => undefined),
        );
        return jsonResponse({ ok: true, solution: mapped, cached: true }, 200, cors);
      }
    }

    // Load question details from D1 if missing content
    let stem = String(body.content || "").trim();
    let examId = body.examId ? String(body.examId) : null;
    let format = String(body.format || "mcq");
    let options = Array.isArray(body.options) ? body.options : [];
    let statements = Array.isArray(body.statements) ? body.statements : [];
    let teacherKey = String(body.teacherAnswerKey || "").trim();
    let grade = Number(body.grade || 12);
    let topic = String(body.topic || "Tổng hợp");
    let contentHash = computeContentHash(stem || qId, "mcq");

    if (qId && !stem) {
      const qRow = await env.DB.prepare("SELECT * FROM questions WHERE id = ? LIMIT 1")
        .bind(qId)
        .first<Record<string, unknown>>();
      if (qRow) {
        stem = String(qRow.content || "");
        examId = examId || (qRow.exam_id ? String(qRow.exam_id) : null);
        format = String(qRow.format || "mcq");
        const parsedOpts = safeParseJson<Array<{ id?: string; text?: string }>>(qRow.options_json, []);
        if (format === "true_false") statements = parsedOpts;
        else options = parsedOpts;
        teacherKey = teacherKey || extractTeacherAnswerKey(qRow);
        grade = Number(qRow.grade || 12);
        topic = String(qRow.topic || "Tổng hợp");
        contentHash = String(qRow.content_hash || contentHash);
      }
    }

    if (!stem) {
      return jsonResponse({ error: "Không tìm thấy nội dung câu hỏi để giải." }, 404, cors);
    }

    const cfg = await loadAiSolverConfigWorker(env);
    const dateKey = todayDateKey();
    const usedRaw = await env.KV.get<number>(aiQuotaKvKey(dateKey), "json").catch(() => null);
    let quotaUsedToday = typeof usedRaw === "number" ? usedRaw : 0;

    if (quotaUsedToday >= cfg.dailyFreeQuotaCap) {
      return jsonResponse(
        { error: `Đã chạm hạn mức AI Solver miễn phí hôm nay (${quotaUsedToday}/${cfg.dailyFreeQuotaCap}).` },
        429,
        cors,
      );
    }

    const apiKey = (env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return jsonResponse({ error: "Chưa cấu hình GEMINI_API_KEY trên Worker Secrets." }, 503, cors);
    }

    const optionsBlock =
      options.length > 0
        ? `Các lựa chọn:\n${options.map((o) => `- ${o.id}: ${o.text}`).join("\n")}`
        : statements.length > 0
          ? `Các mệnh đề Đúng/Sai:\n${statements.map((s) => `- ${s.id}: ${s.text}`).join("\n")}`
          : "Dạng trả lời ngắn / Tự luận.";

    const prompt = `Giải ngay câu hỏi ưu tiên sau đây với phong cách sư phạm Toán Khai Sáng, từng bước rõ ràng.
Lớp ${grade} · Chủ đề: ${sanitizePromptText(topic, 120)}
${wrapUntrustedBlock("question_content", stem, 2400)}
${optionsBlock}
Trả về JSON:
{
  "aiAnswerKey": "Đáp án chốt ngắn gọn (A/B/C/D hoặc a:Đ b:S c:Đ d:S hoặc giá trị số)",
  "approachTitle": "Phương pháp giải ưu tiên",
  "approachTag": "canonical_step_by_step",
  "solutionMarkdown": "Lời giải chi tiết bằng Markdown + LaTeX $...$"
}`;

    const systemInstruction = `Bạn là Giáo sư Toán Học Khai Sáng giải đề độc lập. Không bịa đặt đáp án.\n${AI_GUARDRAIL_SYSTEM_RULE}`;
    let modelUsed = cfg.primaryModel;
    let callRes = await callGeminiSolverJson({ apiKey, model: modelUsed, prompt, systemInstruction });
    if (callRes.status === 429 || callRes.status >= 500) {
      modelUsed = cfg.fallbackModel;
      callRes = await callGeminiSolverJson({ apiKey, model: modelUsed, prompt, systemInstruction });
    }
    if (!callRes.data) {
      return jsonResponse(
        { error: callRes.errorText || `AI Solver lỗi HTTP ${callRes.status}` },
        callRes.status === 429 ? 429 : 502,
        cors,
      );
    }

    quotaUsedToday += 1;
    await env.KV.put(aiQuotaKvKey(dateKey), JSON.stringify(quotaUsedToday), {
      expirationTtl: 86400 * 2,
    }).catch(() => undefined);

    const resolvedQId = qId || `ondemand_${contentHash}`;
    const nowIso = new Date().toISOString();
    const isAligned =
      !teacherKey ||
      normalizeComparableKey(callRes.data.aiAnswerKey) === normalizeComparableKey(teacherKey) ||
      normalizeComparableKey(callRes.data.aiAnswerKey).startsWith(normalizeComparableKey(teacherKey));

    const solId = `aisol-${crypto.randomUUID().slice(0, 12)}`;
    const r2Key = `ai-solutions/${examId || "ondemand"}/${resolvedQId}-v1.json`;

    await env.DB.prepare(
      `INSERT INTO ai_question_solutions (
         id, question_id, exam_id, content_hash, popularity_score, attempt_count,
         ai_answer_key, teacher_answer_key, is_key_aligned, solution_markdown,
         alternative_methods_json, model_used, revision_number, r2_object_key,
         quota_date, last_solved_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, 10, 1, ?, ?, ?, ?, '[]', ?, 1, ?, ?, ?, ?, ?)
       ON CONFLICT(question_id) DO UPDATE SET
         ai_answer_key = excluded.ai_answer_key,
         is_key_aligned = excluded.is_key_aligned,
         solution_markdown = excluded.solution_markdown,
         model_used = excluded.model_used,
         revision_number = ai_question_solutions.revision_number + 1,
         last_solved_at = excluded.last_solved_at,
         updated_at = excluded.updated_at`,
    )
      .bind(
        solId,
        resolvedQId,
        examId,
        contentHash,
        callRes.data.aiAnswerKey || teacherKey || "N/A",
        teacherKey,
        isAligned ? 1 : 0,
        callRes.data.solutionMarkdown,
        modelUsed,
        r2Key,
        dateKey,
        nowIso,
        nowIso,
        nowIso,
      )
      .run();

    const record: AiQuestionSolutionRecord = {
      id: solId,
      questionId: resolvedQId,
      examId,
      popularityScore: 10,
      attemptCount: 1,
      aiAnswerKey: callRes.data.aiAnswerKey || teacherKey || "N/A",
      teacherAnswerKey: teacherKey,
      isKeyAligned: isAligned,
      solutionMarkdown: callRes.data.solutionMarkdown,
      alternativeMethods: [],
      modelUsed,
      revisionNumber: 1,
      r2ObjectKey: r2Key,
      quotaDate: dateKey,
      lastSolvedAt: nowIso,
    };

    ctx.waitUntil(
      Promise.all([
        env.R2.put(r2Key, JSON.stringify({ ...record, questionContent: stem }, null, 2), {
          httpMetadata: { contentType: "application/json; charset=utf-8" },
        }).catch(() => undefined),
        env.KV.put(`kv:ai_sol:q:${resolvedQId}`, JSON.stringify(record), {
          expirationTtl: 3600,
        }).catch(() => undefined),
      ]),
    );

    return jsonResponse(
      {
        ok: true,
        solution: record,
        cached: false,
        quotaRemaining: Math.max(0, cfg.dailyFreeQuotaCap - quotaUsedToday),
      },
      200,
      cors,
    );
  }

  // =========================================================================
  // 5. UNIVERSAL EXAM IMPORTER (/api/cf/library/preview-import & commit-import)
  // =========================================================================
  if (pathname === "/api/cf/library/preview-import" && request.method === "POST") {
    if (!user && !isAdmin && !isStaff) {
      return jsonResponse({ error: "Yêu cầu đăng nhập để nhập học liệu." }, 401, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as {
      content?: string;
      platformHint?: SupportedImportPlatform;
      title?: string;
      grade?: string;
      subject?: string;
      durationMinutes?: number;
    };
    const content = String(body.content || "");
    if (!content.trim()) {
      return jsonResponse({ error: "Nội dung nhập trống." }, 400, cors);
    }

    const parsed = normalizeExternalExam({
      content,
      platformHint: body.platformHint,
      title: body.title,
      grade: body.grade,
      subject: body.subject,
      durationMinutes: body.durationMinutes,
    });

    const hashes = parsed.questions.map((q) => q.contentHash);
    const existingByHash = new Map<string, string>();
    for (let i = 0; i < hashes.length; i += 40) {
      const chunk = hashes.slice(i, i + 40);
      if (chunk.length === 0) continue;
      const placeholders = chunk.map(() => "?").join(",");
      const found = await env.DB.prepare(
        `SELECT id, content_hash FROM questions WHERE content_hash IN (${placeholders}) AND deleted_at IS NULL`,
      )
        .bind(...chunk)
        .all<{ id: string; content_hash: string }>();
      for (const r of found.results || []) {
        if (r.content_hash) existingByHash.set(r.content_hash, r.id);
      }
    }

    const items = parsed.questions.map((q) => ({
      ...q,
      isDuplicate: existingByHash.has(q.contentHash),
      existingQuestionId: existingByHash.get(q.contentHash) || null,
    }));

    return jsonResponse(
      {
        ok: true,
        result: { ...parsed, questions: items },
        duplicateCount: items.filter((i) => i.isDuplicate).length,
        newCount: items.filter((i) => !i.isDuplicate).length,
      },
      200,
      cors,
    );
  }

  if (pathname === "/api/cf/library/commit-import" && request.method === "POST") {
    if (!user && !isAdmin && !isStaff) {
      return jsonResponse({ error: "Yêu cầu đăng nhập để lưu vào Kho chuẩn." }, 401, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      grade?: string;
      subject?: string;
      durationMinutes?: number;
      platform?: SupportedImportPlatform;
      questions?: NormalizedQuestionV2[];
      duplicateStrategy?: "skip" | "overwrite";
      createExamRecord?: boolean;
    };

    const incoming = Array.isArray(body.questions) ? body.questions : [];
    if (incoming.length === 0) {
      return jsonResponse({ error: "Không có câu hỏi nào để lưu." }, 400, cors);
    }

    const strategy = body.duplicateStrategy === "overwrite" ? "overwrite" : "skip";
    const batchId = `uimp-${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const title = sanitizePromptText(body.title, 180) || "Bộ đề nhập đa nền tảng";
    const gradeNum = Number(String(body.grade || "12").replace(/\D/g, "")) || 12;
    const examId = body.createExamRecord !== false ? `ex-imp-${crypto.randomUUID().slice(0, 10)}` : null;

    // Check existing hashes
    const hashes = incoming.map((q) => q.contentHash || computeContentHash(q.stem, q.questionType));
    const existingByHash = new Map<string, string>();
    for (let i = 0; i < hashes.length; i += 40) {
      const chunk = hashes.slice(i, i + 40);
      if (chunk.length === 0) continue;
      const placeholders = chunk.map(() => "?").join(",");
      const found = await env.DB.prepare(
        `SELECT id, content_hash FROM questions WHERE content_hash IN (${placeholders}) AND deleted_at IS NULL`,
      )
        .bind(...chunk)
        .all<{ id: string; content_hash: string }>();
      for (const r of found.results || []) {
        if (r.content_hash) existingByHash.set(r.content_hash, r.id);
      }
    }

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const savedQuestionIds: string[] = [];

    if (examId) {
      const partCounts = {
        mcq: incoming.filter((q) => q.questionType === "mcq").length,
        trueFalse: incoming.filter((q) => q.questionType === "true_false").length,
        shortAnswer: incoming.filter((q) => q.questionType === "short_answer").length,
        essay: incoming.filter((q) => q.questionType === "essay").length,
        total: incoming.length,
      };
      await env.DB.prepare(
        `INSERT INTO exams (
          id, slug, content_hash, tenant_id, visibility_scope, approval_status, author_uid, author_name,
          title, description, stage, grade, subject_id, curriculum, purpose_code, source_type, origin_source,
          duration_minutes, question_count, part_counts_json, created_at, updated_at
        ) VALUES (?, ?, ?, 'tks-national', 'federated_global', 'approved', ?, ?, ?, '', ?, ?, 'math', 'GDPT_2018', 'OTHER', 'universal_import', ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          examId,
          `imp-${batchId}`,
          computeContentHash(title, "mcq"),
          user?.uid || "admin",
          user?.name || "Giáo viên TKS",
          title,
          gradeNum >= 10 ? "high" : gradeNum >= 6 ? "middle" : "primary",
          gradeNum,
          body.platform || "word_markup",
          Number(body.durationMinutes || 90),
          incoming.length,
          JSON.stringify(partCounts),
          now,
          now,
        )
        .run()
        .catch(() => undefined);
    }

    for (let idx = 0; idx < incoming.length; idx++) {
      const q = incoming[idx];
      const hash = q.contentHash || computeContentHash(q.stem, q.questionType);
      const existingId = existingByHash.get(hash);
      const optionsJson =
        q.questionType === "true_false"
          ? JSON.stringify(
              (q.statements || []).map((s) => ({
                id: s.id,
                text: s.text,
                isTrue: s.isCorrect,
                isCorrect: s.isCorrect,
              })),
            )
          : JSON.stringify(q.options || []);
      const difficulty = cognitiveToDifficulty(q.cognitiveLevel);
      const stage = gradeNum >= 10 ? "high" : gradeNum >= 6 ? "middle" : "primary";

      let finalId = existingId || `q-${crypto.randomUUID().slice(0, 12)}`;

      if (existingId && strategy === "skip") {
        skippedCount++;
        savedQuestionIds.push(existingId);
      } else if (existingId && strategy === "overwrite") {
        updatedCount++;
        savedQuestionIds.push(existingId);
        await env.DB.prepare(
          `UPDATE questions
           SET chapter = ?, topic = ?, format = ?, difficulty = ?, content = ?,
               options_json = ?, answer_key = ?, explanation = ?, updated_at = ?
           WHERE id = ?`,
        )
          .bind(
            q.chapter || "Tổng hợp",
            q.topic || q.chapter || "Tổng hợp",
            q.questionType,
            difficulty,
            q.stem,
            optionsJson,
            q.correctAnswer || "",
            q.solutionMarkdown || "",
            now,
            existingId,
          )
          .run();
      } else {
        addedCount++;
        savedQuestionIds.push(finalId);
        await env.DB.prepare(
          `INSERT INTO questions (
            id, exam_id, content_hash, legacy_id, tenant_id, visibility_scope, approval_status,
            author_uid, author_name, curriculum, stage, grade, subject_id, chapter, topic,
            format, question_type, difficulty, content, options_json, answer_key, explanation,
            origin_source, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'tks-national', 'federated_global', 'approved', ?, ?, 'GDPT_2018', ?, ?, 'math', ?, ?, ?, 'calculation', ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            finalId,
            examId,
            hash,
            q.uid,
            user?.uid || "admin",
            user?.name || "Giáo viên TKS",
            stage,
            gradeNum,
            q.chapter || "Tổng hợp",
            q.topic || q.chapter || "Tổng hợp",
            q.questionType,
            difficulty,
            q.stem,
            optionsJson,
            q.correctAnswer || "",
            q.solutionMarkdown || "",
            q.sourcePlatform || body.platform || "word_markup",
            now,
            now,
          )
          .run();

        await env.DB.prepare(
          `INSERT INTO external_question_sources (id, question_id, platform, source_hash, external_uid, raw_meta_json, imported_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            `eqs-${crypto.randomUUID().slice(0, 12)}`,
            finalId,
            q.sourcePlatform || body.platform || "word_markup",
            hash,
            q.uid,
            JSON.stringify({ batchId, title }),
            now,
          )
          .run()
          .catch(() => undefined);
      }

      if (examId) {
        const partGroup =
          q.questionType === "mcq" ? 1 : q.questionType === "true_false" ? 2 : q.questionType === "short_answer" ? 3 : 4;
        await env.DB.prepare(
          `INSERT OR IGNORE INTO exam_question_links (exam_id, question_id, sort_order, part_group, points)
           VALUES (?, ?, ?, ?, ?)`,
        )
          .bind(examId, finalId, idx + 1, partGroup, Number(q.points) || 0.25)
          .run()
          .catch(() => undefined);
      }
    }

    const r2Key = `library/universal-imports/${batchId}.json`;
    await env.R2.put(
      r2Key,
      JSON.stringify({ batchId, title, platform: body.platform, questions: incoming, importedAt: now }),
      { httpMetadata: { contentType: "application/json; charset=utf-8" } },
    ).catch(() => undefined);

    await env.DB.prepare(
      `INSERT INTO library_import_batches (id, source_format, source_name, imported_by_uid, imported_by_name, exams_added, questions_added, questions_skipped, r2_archive_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        batchId,
        body.platform || "word_markup",
        title,
        user?.uid || "admin",
        user?.name || "Giáo viên TKS",
        examId ? 1 : 0,
        addedCount + updatedCount,
        skippedCount,
        r2Key,
        now,
      )
      .run()
      .catch(() => undefined);

    ctx.waitUntil(
      Promise.all([
        env.KV.delete("cache:snapshot").catch(() => undefined),
        env.KV.delete("cache:library:stats:v2").catch(() => undefined),
        env.KV.put("kv:library:version", JSON.stringify(Date.now()), { expirationTtl: 86400 * 30 }).catch(() => undefined),
      ]),
    );

    return jsonResponse(
      {
        ok: true,
        batchId,
        examId,
        addedCount,
        updatedCount,
        skippedCount,
        questionIds: savedQuestionIds,
      },
      201,
      cors,
    );
  }

  // =========================================================================
  // 6. MOET MATRIX BUILDER, ONLINE EXAM ROOM & ANALYTICS
  // =========================================================================
  if (pathname === "/api/exam-studio/matrices" && request.method === "GET") {
    await ensureAiAndStudioSchema(env.DB);
    const rows = await env.DB.prepare(
      "SELECT * FROM exam_matrices ORDER BY updated_at DESC LIMIT 40",
    ).all<Record<string, unknown>>();
    const matrices = (rows.results || []).map((r) => ({
      id: String(r.id),
      authorUid: String(r.author_uid),
      title: String(r.title),
      grade: String(r.grade || "12"),
      subject: String(r.subject || "Toán học"),
      totalPoints: Number(r.total_points || 10),
      cells: safeParseJson<MatrixCellSpec[]>(r.cells_json, []),
      selectedQuestionIds: safeParseJson<string[]>(r.selected_question_ids_json, []),
      aiFilledCount: Number(r.ai_filled_count || 0),
      createdAt: String(r.created_at || ""),
      updatedAt: String(r.updated_at || ""),
    }));
    return jsonResponse({ ok: true, matrices }, 200, cors);
  }

  if (pathname === "/api/exam-studio/matrix/build-and-publish" && request.method === "POST") {
    if (!isStaff && !isAdmin && !user) {
      return jsonResponse({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được thao tác ma trận đề." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const body = (await request.json().catch(() => ({}))) as {
      action?: "assemble_only" | "publish";
      matrix?: MoetMatrixBlueprint;
      selectedQuestions?: NormalizedQuestionV2[];
      extraPool?: NormalizedQuestionV2[];
      autoGenerateMissingWithAi?: boolean;
      variantCodes?: string[];
      shuffleMode?: "full" | "keep_parts" | "none";
      allowGuestRoster?: boolean;
      antiCheat?: { blockCopy?: boolean; trackTabSwitch?: boolean };
      startAt?: string;
      endAt?: string;
    };

    const matrix: MoetMatrixBlueprint = body.matrix || {
      id: `mtx-${crypto.randomUUID().slice(0, 10)}`,
      title: "Đề kiểm tra Ma trận GDPT 2018",
      grade: "12",
      subject: "Toán học",
      durationMinutes: 90,
      totalPoints: 10.0,
      cells: [],
    };
    const now = new Date().toISOString();
    const matrixId = matrix.id || `mtx-${crypto.randomUUID().slice(0, 10)}`;

    let selectedQuestions: NormalizedQuestionV2[] = Array.isArray(body.selectedQuestions)
      ? body.selectedQuestions
      : [];
    let missingCells: Array<{ cell: MatrixCellSpec; missingCount: number }> = [];
    let aiGeneratedCount = 0;

    if (selectedQuestions.length === 0 && matrix.cells.length > 0) {
      // Load candidate pool from D1 questions
      const gradeNum = Number(String(matrix.grade || "12").replace(/\D/g, "")) || 12;
      const d1Rows = await env.DB.prepare(
        `SELECT * FROM questions
         WHERE deleted_at IS NULL AND (grade = ? OR approval_status = 'approved')
         ORDER BY CASE WHEN grade = ? THEN 0 ELSE 1 END, usage_count ASC, updated_at DESC
         LIMIT 450`,
      )
        .bind(gradeNum, gradeNum)
        .all<Record<string, unknown>>();

      const d1Pool: NormalizedQuestionV2[] = (d1Rows.results || []).map((r, idx) => {
        const format = (String(r.format || "mcq") as MoetQuestionType) || "mcq";
        const parsedOpts = safeParseJson<Array<Record<string, unknown>>>(r.options_json, []);
        const ansKey = String(r.answer_key || "");
        return {
          uid: String(r.id),
          orderIndex: idx + 1,
          questionType: format,
          stem: String(r.content || ""),
          options:
            format === "mcq"
              ? parsedOpts.map((o, oIdx) => ({
                  id: String(o.id || String.fromCharCode(65 + oIdx)),
                  text: String(o.text || ""),
                  isCorrect:
                    Boolean(o.isCorrect) ||
                    String(o.id || "").toUpperCase() === ansKey.trim().toUpperCase(),
                }))
              : undefined,
          statements:
            format === "true_false"
              ? parsedOpts.slice(0, 4).map((s, sIdx) => ({
                  id: (String(s.id || String.fromCharCode(97 + sIdx)).toLowerCase() as "a" | "b" | "c" | "d"),
                  text: String(s.text || ""),
                  isCorrect: Boolean(s.isTrue ?? s.isCorrect),
                }))
              : undefined,
          correctAnswer:
            format === "true_false"
              ? parsedOpts
                  .slice(0, 4)
                  .map((s) => ((s.isTrue ?? s.isCorrect) ? "Đ" : "S"))
                  .join("-")
              : ansKey,
          solutionMarkdown: r.explanation ? String(r.explanation) : undefined,
          grade: String(r.grade || matrix.grade),
          subject: matrix.subject,
          chapter: String(r.chapter || "Tổng hợp"),
          topic: String(r.topic || r.chapter || "Tổng hợp"),
          cognitiveLevel: difficultyToCognitive(String(r.difficulty || "")),
          points: format === "mcq" ? 0.25 : format === "true_false" ? 1.0 : format === "short_answer" ? 0.5 : 1.0,
          sourcePlatform: "tks_json_v2",
          contentHash: String(r.content_hash || computeContentHash(String(r.content || ""), format)),
        };
      });

      const mergedPool = [...(Array.isArray(body.extraPool) ? body.extraPool : []), ...d1Pool];
      const assembled = assembleQuestionsFromMatrix(matrix, mergedPool);
      selectedQuestions = assembled.selectedQuestions;
      missingCells = assembled.missingCells;

      // Optional Gemini AI fill for missing cells (with untrusted data delimiting)
      if (body.autoGenerateMissingWithAi && missingCells.length > 0 && (env.GEMINI_API_KEY || "").trim()) {
        const apiKey = (env.GEMINI_API_KEY || "").trim();
        const specsText = missingCells
          .slice(0, 6)
          .map(
            (m, i) =>
              `${i + 1}. Số lượng ${m.missingCount} câu | Dạng: ${m.cell.questionType} | Mức độ: ${m.cell.cognitiveLevel} | Điểm/câu: ${m.cell.pointsPerQuestion} | Chương/Chủ đề: ${wrapUntrustedBlock("topic", `${m.cell.chapter} - ${m.cell.topic}`, 160)}`,
          )
          .join("\n");

        const aiResp = await fetch(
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
                    text: `Bạn là Chuyên gia soạn đề Toán chuẩn Bộ GD&ĐT 2025.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
                  },
                ],
              },
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `Hãy sinh chính xác các câu hỏi còn thiếu cho ma trận đề lớp ${sanitizePromptText(matrix.grade, 20)} môn ${sanitizePromptText(matrix.subject, 60)}:\n${specsText}\nTrả về JSON: { "questions": [{ "questionType": "mcq" | "true_false" | "short_answer" | "essay", "cognitiveLevel": "NB" | "TH" | "VD" | "VDC", "chapter": string, "stem": string, "options": [{"id": "A", "text": string}], "statements": [{"id": "a", "text": string, "isCorrect": boolean}], "correctAnswer": string, "solutionMarkdown": string, "points": number }] }`,
                    },
                  ],
                },
              ],
              generationConfig: { responseMimeType: "application/json", maxOutputTokens: 3500 },
            }),
          },
        ).catch(() => null);

        if (aiResp && aiResp.ok) {
          const payload = (await aiResp.json().catch(() => ({}))) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const parsedAi = sanitizeAiStructuredValue(
            safeParseJson<{ questions?: Array<Record<string, unknown>> }>(
              payload.candidates?.[0]?.content?.parts?.[0]?.text || "{}",
              {},
            ),
          );
          const aiQs = Array.isArray(parsedAi.questions) ? parsedAi.questions : [];
          for (const rawQ of aiQs) {
            const stem = String(rawQ.stem || "").trim();
            if (!stem) continue;
            const qType = (String(rawQ.questionType || "mcq") as MoetQuestionType) || "mcq";
            const qId = `q-ai-${crypto.randomUUID().slice(0, 10)}`;
            const normalizedAi: NormalizedQuestionV2 = {
              uid: qId,
              orderIndex: selectedQuestions.length + 1,
              questionType: qType,
              stem,
              options: Array.isArray(rawQ.options)
                ? (rawQ.options as Array<{ id: string; text: string }>).map((o) => ({
                    id: String(o.id || "A"),
                    text: String(o.text || ""),
                    isCorrect: String(o.id || "").toUpperCase() === String(rawQ.correctAnswer || "").toUpperCase(),
                  }))
                : undefined,
              statements: Array.isArray(rawQ.statements)
                ? (rawQ.statements as Array<{ id: "a" | "b" | "c" | "d"; text: string; isCorrect: boolean }>)
                : undefined,
              correctAnswer: String(rawQ.correctAnswer || (qType === "mcq" ? "A" : "0")),
              solutionMarkdown: String(rawQ.solutionMarkdown || ""),
              grade: matrix.grade,
              subject: matrix.subject,
              chapter: String(rawQ.chapter || "Tổng hợp"),
              topic: String(rawQ.chapter || "AI Matrix Fill"),
              cognitiveLevel: (String(rawQ.cognitiveLevel || "TH") as CognitiveLevel) || "TH",
              points: Number(rawQ.points) > 0 ? Number(rawQ.points) : 0.25,
              sourcePlatform: "tks_json_v2",
              contentHash: computeContentHash(stem, qType),
            };
            selectedQuestions.push(normalizedAi);
            aiGeneratedCount++;
          }
          if (aiGeneratedCount > 0) {
            missingCells = [];
          }
        }
      }
    }

    if (body.action === "assemble_only") {
      return jsonResponse(
        {
          ok: true,
          matrixId,
          selectedQuestions,
          missingCells,
          aiGeneratedCount,
          totalMatchedPoints: Number(
            selectedQuestions.reduce((acc, q) => acc + (Number(q.points) || 0), 0).toFixed(2),
          ),
        },
        200,
        cors,
      );
    }

    if (selectedQuestions.length === 0) {
      return jsonResponse({ error: "Ma trận chưa có câu hỏi nào để xuất bản phòng thi." }, 400, cors);
    }

    // Persist exam_matrices
    await env.DB.prepare(
      `INSERT INTO exam_matrices (id, author_uid, title, grade, subject, total_points, cells_json, selected_question_ids_json, ai_filled_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         cells_json = excluded.cells_json,
         selected_question_ids_json = excluded.selected_question_ids_json,
         ai_filled_count = excluded.ai_filled_count,
         updated_at = excluded.updated_at`,
    )
      .bind(
        matrixId,
        user?.uid || "admin",
        matrix.title,
        matrix.grade,
        matrix.subject,
        matrix.totalPoints,
        JSON.stringify(matrix.cells),
        JSON.stringify(selectedQuestions.map((q) => q.uid)),
        aiGeneratedCount,
        now,
        now,
      )
      .run();

    const variantCodes =
      Array.isArray(body.variantCodes) && body.variantCodes.length > 0
        ? body.variantCodes.slice(0, 8)
        : ["101", "102", "103", "104"];
    const shuffleMode = body.shuffleMode || "full";
    const variants = generateShuffledExamVariants(selectedQuestions, variantCodes, shuffleMode, matrixId);

    const assignmentId = `asg-${crypto.randomUUID().slice(0, 10)}`;
    const accessCode = generateShortAccessCode();
    const durationMin = Math.max(5, Math.min(240, Number(matrix.durationMinutes) || 90));

    await env.DB.prepare(
      `INSERT INTO tks_exam_assignments (
         id, teacher_uid, teacher_name, title, duration_minutes, raw_markdown, figures_json, answer_key_json,
         matrix_id, access_code, time_limit_minutes, shuffle_mode, variants_json, anti_cheat_json,
         allow_guest_roster, start_at, end_at, status, created_at
       ) VALUES (?, ?, ?, ?, ?, '', '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`,
    )
      .bind(
        assignmentId,
        user?.uid || "admin",
        user?.name || "Giáo viên Toán Khai Sáng",
        matrix.title,
        durationMin,
        JSON.stringify(variants[0]?.answerKey || {}),
        matrixId,
        accessCode,
        durationMin,
        shuffleMode,
        JSON.stringify(variants),
        JSON.stringify(body.antiCheat || { blockCopy: true, trackTabSwitch: true }),
        body.allowGuestRoster !== false ? 1 : 0,
        body.startAt || null,
        body.endAt || null,
        now,
      )
      .run();

    return jsonResponse(
      {
        ok: true,
        assignmentId,
        accessCode,
        shareUrl: `https://thuvien.toankhaisang.app/?exam=${accessCode}`,
        matrixId,
        variants,
        aiGeneratedCount,
      },
      201,
      cors,
    );
  }

  if (request.method === "GET" && pathname.startsWith("/api/exam-studio/room/")) {
    await ensureAiAndStudioSchema(env.DB);
    const code = decodeURIComponent(pathname.slice("/api/exam-studio/room/".length)).trim().toUpperCase();
    const row = await env.DB.prepare(
      "SELECT * FROM tks_exam_assignments WHERE UPPER(access_code) = ? OR id = ? LIMIT 1",
    )
      .bind(code, code.toLowerCase())
      .first<Record<string, unknown>>();
    if (!row) {
      return jsonResponse({ error: "Không tìm thấy phòng thi với mã này." }, 404, cors);
    }
    const variants = safeParseJson<GeneratedExamVariant[]>(row.variants_json, []);
    const reqVariant = url.searchParams.get("variant");
    const chosenVariant =
      (reqVariant ? variants.find((v) => v.variantCode === reqVariant) : null) ||
      variants[Math.floor(Math.random() * Math.max(1, variants.length))] ||
      null;

    return jsonResponse(
      {
        ok: true,
        room: {
          id: String(row.id),
          accessCode: String(row.access_code || code),
          title: String(row.title),
          teacherName: String(row.teacher_name || "Giáo viên Toán Khai Sáng"),
          durationMinutes: Number(row.time_limit_minutes || row.duration_minutes || 90),
          allowGuestRoster: Boolean(Number(row.allow_guest_roster ?? 1)),
          antiCheat: safeParseJson<Record<string, unknown>>(row.anti_cheat_json, {
            blockCopy: true,
            trackTabSwitch: true,
          }),
          availableVariantCodes: variants.map((v) => v.variantCode),
          variant: chosenVariant ? sanitizeVariantForStudent(chosenVariant) : null,
          rawMarkdown: chosenVariant ? "" : String(row.raw_markdown || ""),
        },
      },
      200,
      cors,
    );
  }

  if (request.method === "POST" && /^\/api\/exam-studio\/room\/[^/]+\/submit$/.test(pathname)) {
    await ensureAiAndStudioSchema(env.DB);
    const code = decodeURIComponent(
      pathname.replace(/^\/api\/exam-studio\/room\//, "").replace(/\/submit$/, ""),
    )
      .trim()
      .toUpperCase();
    const row = await env.DB.prepare(
      "SELECT * FROM tks_exam_assignments WHERE UPPER(access_code) = ? OR id = ? LIMIT 1",
    )
      .bind(code, code.toLowerCase())
      .first<Record<string, unknown>>();
    if (!row) {
      return jsonResponse({ error: "Phòng thi không tồn tại hoặc đã đóng." }, 404, cors);
    }

    const allowGuest = Boolean(Number(row.allow_guest_roster ?? 1));
    if (!allowGuest && !user) {
      return jsonResponse({ error: "Phòng thi yêu cầu đăng nhập tài khoản học sinh." }, 401, cors);
    }

    const body = (await request.json().catch(() => ({}))) as {
      studentName?: string;
      studentClass?: string;
      variantCode?: string;
      answers?: Record<string, unknown>;
      tabSwitchCount?: number;
      timeSpentSeconds?: number;
      idempotencyKey?: string;
    };

    const studentName = sanitizePromptText(body.studentName || user?.name || "Học sinh", 100) || "Học sinh";
    const studentClass = sanitizePromptText(body.studentClass || "", 40);
    const variants = safeParseJson<GeneratedExamVariant[]>(row.variants_json, []);
    const chosenVariant =
      variants.find((v) => v.variantCode === body.variantCode) || variants[0] || null;
    const answers = body.answers && typeof body.answers === "object" ? body.answers : {};

    const graded = chosenVariant
      ? gradeMoetSubmission(chosenVariant.questions, answers)
      : { score10: 0, totalEarned: 0, totalPossible: 10, details: [] };

    const subId = body.idempotencyKey
      ? `sub-${String(body.idempotencyKey).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 36)}`
      : `sub-${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT OR IGNORE INTO tks_exam_submissions (
         id, assignment_id, student_uid, student_name, student_class,
         answers_json, score10, graded_details_json, submitted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        subId,
        String(row.id),
        user?.uid || null,
        studentName,
        studentClass,
        JSON.stringify(answers),
        graded.score10,
        JSON.stringify({
          variantCode: chosenVariant?.variantCode || "101",
          totalEarned: graded.totalEarned,
          totalPossible: graded.totalPossible,
          tabSwitchCount: Math.max(0, Math.round(Number(body.tabSwitchCount) || 0)),
          timeSpentSeconds: Math.max(0, Math.round(Number(body.timeSpentSeconds) || 0)),
          details: graded.details,
        }),
        now,
      )
      .run();

    return jsonResponse(
      {
        ok: true,
        submissionId: subId,
        submittedAt: now,
        score10: graded.score10,
        totalEarned: graded.totalEarned,
        totalPossible: graded.totalPossible,
        details: graded.details,
      },
      201,
      cors,
    );
  }

  if (request.method === "GET" && /^\/api\/exam-studio\/assignments\/[^/]+\/matrix-analytics$/.test(pathname)) {
    if (!isStaff && !isAdmin && !user) {
      return jsonResponse({ error: "Chỉ Giáo viên hoặc Quản trị viên mới xem được thống kê ma trận." }, 403, cors);
    }
    await ensureAiAndStudioSchema(env.DB);
    const code = decodeURIComponent(
      pathname.replace(/^\/api\/exam-studio\/assignments\//, "").replace(/\/matrix-analytics$/, ""),
    )
      .trim()
      .toUpperCase();

    const asg = await env.DB.prepare(
      "SELECT * FROM tks_exam_assignments WHERE UPPER(access_code) = ? OR id = ? LIMIT 1",
    )
      .bind(code, code.toLowerCase())
      .first<Record<string, unknown>>();
    if (!asg) {
      return jsonResponse({ error: "Không tìm thấy bài thi." }, 404, cors);
    }

    const [subRows, matrixRow] = await Promise.all([
      env.DB.prepare(
        "SELECT * FROM tks_exam_submissions WHERE assignment_id = ? ORDER BY submitted_at DESC LIMIT 300",
      )
        .bind(String(asg.id))
        .all<Record<string, unknown>>(),
      asg.matrix_id
        ? env.DB.prepare("SELECT * FROM exam_matrices WHERE id = ? LIMIT 1")
            .bind(String(asg.matrix_id))
            .first<Record<string, unknown>>()
        : Promise.resolve(null),
    ]);

    const variants = safeParseJson<GeneratedExamVariant[]>(asg.variants_json, []);
    const baseQuestions = variants[0]?.questions || [];
    const submissions = (subRows.results || []).map((s) => {
      const meta = safeParseJson<{
        variantCode?: string;
        tabSwitchCount?: number;
        timeSpentSeconds?: number;
        details?: Array<{
          questionId: string;
          earnedPoints: number;
          maxPoints: number;
          isFullCredit: boolean;
        }>;
      }>(s.graded_details_json, {});
      return {
        id: String(s.id),
        studentName: String(s.student_name),
        studentClass: String(s.student_class || ""),
        score10: Number(s.score10 || 0),
        variantCode: meta.variantCode || "101",
        tabSwitchCount: Number(meta.tabSwitchCount || 0),
        timeSpentSeconds: Number(meta.timeSpentSeconds || 0),
        details: Array.isArray(meta.details) ? meta.details : [],
        submittedAt: String(s.submitted_at || ""),
      };
    });

    const qStatsMap = new Map<string, { attempts: number; earnedSum: number; maxSum: number; fullCredit: number }>();
    for (const sub of submissions) {
      for (const d of sub.details) {
        const prev = qStatsMap.get(d.questionId) || { attempts: 0, earnedSum: 0, maxSum: 0, fullCredit: 0 };
        prev.attempts += 1;
        prev.earnedSum += Number(d.earnedPoints || 0);
        prev.maxSum += Number(d.maxPoints || 0);
        if (d.isFullCredit) prev.fullCredit += 1;
        qStatsMap.set(d.questionId, prev);
      }
    }

    const questionPerformance = baseQuestions.map((q) => {
      const st = qStatsMap.get(q.uid) || qStatsMap.get(q.originalQuestionId);
      const accuracyPercent =
        st && st.maxSum > 0 ? Math.round((st.earnedSum / st.maxSum) * 100) : 0;
      return {
        questionId: q.originalQuestionId || q.uid,
        chapter: q.chapter,
        cognitiveLevel: q.cognitiveLevel,
        questionType: q.questionType,
        stemPreview: q.stem.slice(0, 120),
        attempts: st?.attempts || 0,
        accuracyPercent,
        weakFlag: Boolean(st && st.attempts > 0 && accuracyPercent < 60),
      };
    });

    const avgScore10 =
      submissions.length > 0
        ? Number((submissions.reduce((a, b) => a + b.score10, 0) / submissions.length).toFixed(2))
        : 0;

    return jsonResponse(
      {
        ok: true,
        assignment: {
          id: String(asg.id),
          accessCode: String(asg.access_code || ""),
          title: String(asg.title),
          createdAt: String(asg.created_at),
        },
        matrixCells: matrixRow ? safeParseJson<MatrixCellSpec[]>(matrixRow.cells_json, []) : [],
        summary: {
          submissionCount: submissions.length,
          avgScore10,
          highestScore10: submissions.length > 0 ? Math.max(...submissions.map((s) => s.score10)) : 0,
          tabSwitchAlertCount: submissions.filter((s) => s.tabSwitchCount > 0).length,
        },
        questionPerformance,
        weakQuestions: baseQuestions.filter((q) => {
          const perf = questionPerformance.find(
            (p) => p.questionId === (q.originalQuestionId || q.uid),
          );
          return perf?.weakFlag;
        }),
        submissions: submissions.map(({ details: _d, ...rest }) => rest),
      },
      200,
      cors,
    );
  }

  return null;
}
