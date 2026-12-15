import type {
  CategoryRecord,
  CognitiveLevel,
  Cv7991HealthStats,
  ExamRecord,
  GradeLevel,
  MathStrand,
  MatrixTemplateRecord,
  PartCode,
  QuestionBlueprint,
} from "../../../shared/types";
import {
  CV7991_BUNDLED_BLUEPRINTS,
  CV7991_BUNDLED_CATEGORIES,
  CV7991_BUNDLED_EXAMS,
} from "../../../shared/cv7991BundledCatalog";

export interface D1PreparedLike {
  bind(...values: unknown[]): D1PreparedLike;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
  all<T = unknown>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
}

export interface D1Like {
  prepare(query: string): D1PreparedLike;
  batch<T = unknown>(
    statements: D1PreparedLike[],
  ): Promise<Array<{ results: T[]; success: boolean; meta: Record<string, unknown> }>>;
}

export interface KvLike {
  get(key: string, type?: "text"): Promise<string | null>;
  get<T = unknown>(key: string, type: "json"): Promise<T | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2Like {
  get(key: string): Promise<{
    key: string;
    size?: number;
    httpEtag?: string;
    httpMetadata?: { contentType?: string };
    body: ReadableStream<Uint8Array> | null;
  } | null>;
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
}

let schemaBootstrapped = false;
let bundledCatalogEnsured = false;

async function runChunkedBatch(db: D1Like, statements: D1PreparedLike[], chunkSize = 80): Promise<void> {
  for (let i = 0; i < statements.length; i += chunkSize) {
    await db.batch(statements.slice(i, i + chunkSize));
  }
}

export async function syncBundledCv7991Catalog(
  db: D1Like,
  kv?: KvLike,
): Promise<{
  categoriesSeeded: number;
  examsSeeded: number;
  blueprintsSeeded: number;
}> {
  const catStmts = CV7991_BUNDLED_CATEGORIES.map((c) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO categories (id, slug, name, parent_id, post_count) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(c.id, c.slug, c.name, c.parent_id, c.post_count),
  );
  await runChunkedBatch(db, catStmts, 80);

  const examStmts = CV7991_BUNDLED_EXAMS.map((e) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO matrix_exams (
          id, slug, title, published_at, grade, exam_period,
          has_answer_key, has_cv7991_structure, parsed_question_count,
          part_counts_json, pdf_urls_json, r2_object_key, source_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        e.id,
        e.slug,
        e.title,
        e.published_at,
        e.grade,
        e.exam_period,
        e.has_answer_key,
        e.has_cv7991_structure,
        e.parsed_question_count,
        e.part_counts_json,
        e.pdf_urls_json,
        e.r2_object_key,
        e.source_url,
      ),
  );
  await runChunkedBatch(db, examStmts, 80);

  const bpStmts = CV7991_BUNDLED_BLUEPRINTS.map((bp) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO matrix_question_blueprints ( id,
          exam_id, grade, exam_period, part_code, question_no, points,
          strand, topic, cognitive_level, is_real_world, yccd_brief, pdf_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        bp.id,
        bp.exam_id,
        bp.grade,
        bp.exam_period,
        bp.part_code,
        bp.question_no,
        bp.points,
        bp.strand,
        bp.topic,
        bp.cognitive_level,
        bp.is_real_world,
        bp.yccd_brief,
        bp.pdf_url,
      ),
  );
  await runChunkedBatch(db, bpStmts, 80);

  try {
    await db.prepare("INSERT INTO blueprints_fts(blueprints_fts) VALUES('rebuild')").run();
  } catch {
    // Ignore if FTS5 table isn't provisioned yet
  }
  await invalidateCv7991ExamCache(kv);

  return {
    categoriesSeeded: CV7991_BUNDLED_CATEGORIES.length,
    examsSeeded: CV7991_BUNDLED_EXAMS.length,
    blueprintsSeeded: CV7991_BUNDLED_BLUEPRINTS.length,
  };
}

export async function ensureCv7991SchemaAndSeed(db: D1Like): Promise<void> {
  if (!schemaBootstrapped) {
    const ddl = [
      `CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        parent_id INTEGER NOT NULL DEFAULT 0,
        post_count INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS matrix_exams (
        id INTEGER PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        published_at TEXT NOT NULL,
        grade TEXT NOT NULL,
        exam_period TEXT NOT NULL,
        has_answer_key INTEGER NOT NULL DEFAULT 0,
        has_cv7991_structure INTEGER NOT NULL DEFAULT 0,
        parsed_question_count INTEGER NOT NULL DEFAULT 0,
        part_counts_json TEXT NOT NULL DEFAULT '{}',
        pdf_urls_json TEXT NOT NULL DEFAULT '[]',
        r2_object_key TEXT DEFAULT NULL,
        source_url TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS matrix_question_blueprints (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        exam_id INTEGER NOT NULL,
        grade TEXT NOT NULL,
        exam_period TEXT NOT NULL,
        part_code TEXT NOT NULL,
        question_no INTEGER NOT NULL,
        points REAL,
        strand TEXT NOT NULL,
        topic TEXT NOT NULL,
        cognitive_level TEXT NOT NULL,
        is_real_world INTEGER NOT NULL DEFAULT 0,
        yccd_brief TEXT NOT NULL,
        pdf_url TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (exam_id) REFERENCES matrix_exams(id)
      )`,
      `CREATE TABLE IF NOT EXISTS matrix_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        grade TEXT NOT NULL,
        exam_period TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 90,
        total_points REAL NOT NULL DEFAULT 10.0,
        ratio_json TEXT NOT NULL DEFAULT '{"Biet":40,"Hieu":30,"Van dung":30}',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS matrix_template_slots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        template_id INTEGER NOT NULL,
        strand TEXT NOT NULL,
        topic TEXT NOT NULL,
        part_code TEXT NOT NULL,
        cognitive_level TEXT NOT NULL,
        question_count INTEGER NOT NULL DEFAULT 1,
        points_per_question REAL NOT NULL DEFAULT 0.25,
        selected_blueprint_ids_json TEXT NOT NULL DEFAULT '[]',
        FOREIGN KEY (template_id) REFERENCES matrix_templates(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_me_filter ON matrix_exams(grade, exam_period, has_cv7991_structure)`,
      `CREATE INDEX IF NOT EXISTS idx_me_date ON matrix_exams(published_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_mqb_filter ON matrix_question_blueprints(grade, part_code, strand, cognitive_level)`,
      `CREATE INDEX IF NOT EXISTS idx_mqb_exam ON matrix_question_blueprints(exam_id)`,
    ];
    for (const stmt of ddl) {
      await db.prepare(stmt).run();
    }
    schemaBootstrapped = true;
  }

  if (!bundledCatalogEnsured) {
    const [examCountRow, bpCountRow] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS cnt FROM matrix_exams").first<{ cnt: number }>(),
      db.prepare("SELECT COUNT(*) AS cnt FROM matrix_question_blueprints").first<{ cnt: number }>(),
    ]);
    const examCnt = examCountRow?.cnt ?? 0;
    const bpCnt = bpCountRow?.cnt ?? 0;
    if (examCnt < 50 || bpCnt < 100) {
      await syncBundledCv7991Catalog(db);
    }
    bundledCatalogEnsured = true;
  }
}

const EXAMS_CACHE_VERSION_KEY = "kv:cv7991:exams:ver";

export async function getExamsCacheVersion(kv?: KvLike): Promise<string> {
  if (!kv) return "1";
  const v = await kv.get(EXAMS_CACHE_VERSION_KEY, "text").catch(() => null);
  return v || "1";
}

export async function invalidateCv7991ExamCache(kv?: KvLike): Promise<void> {
  if (!kv) return;
  await kv.put(EXAMS_CACHE_VERSION_KEY, String(Date.now()), { expirationTtl: 86400 }).catch(() => {});
}

export async function getCv7991HealthStats(db: D1Like): Promise<Cv7991HealthStats> {
  await ensureCv7991SchemaAndSeed(db);
  await db.prepare("SELECT 1 AS ok").first();
  const [examsRow, bpRow, catRow, tplRow, r2Row] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS cnt FROM matrix_exams").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM matrix_question_blueprints").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM categories").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM matrix_templates").first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM matrix_exams WHERE r2_object_key IS NOT NULL AND r2_object_key != ''")
      .first<{ cnt: number }>(),
  ]);
  return {
    ok: true,
    matrix_exams: examsRow?.cnt ?? 0,
    matrix_question_blueprints: bpRow?.cnt ?? 0,
    categories: catRow?.cnt ?? 0,
    matrix_templates: tplRow?.cnt ?? 0,
    r2_synced_exams: r2Row?.cnt ?? 0,
  };
}

export async function listCategories(db: D1Like, kv?: KvLike): Promise<CategoryRecord[]> {
  await ensureCv7991SchemaAndSeed(db);
  const ver = await getExamsCacheVersion(kv);
  const cacheKey = `categories:${ver}`;
  if (kv) {
    const cached = await kv.get<CategoryRecord[]>(cacheKey, "json").catch(() => null);
    if (cached) return cached;
  }
  const { results } = await db
    .prepare("SELECT id, slug, name, parent_id, post_count FROM categories ORDER BY post_count DESC, id ASC")
    .all<CategoryRecord>();
  if (kv) {
    await kv.put(cacheKey, JSON.stringify(results), { expirationTtl: 300 }).catch(() => {});
  }
  return results;
}

export interface ListExamsParams {
  grade?: string;
  period?: string;
  has_cv7991?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export async function listExams(
  db: D1Like,
  kv: KvLike | undefined,
  params: ListExamsParams,
): Promise<{
  items: ExamRecord[];
  total: number;
  page: number;
  limit: number;
  source: "KV_CACHE" | "D1_DATABASE";
}> {
  await ensureCv7991SchemaAndSeed(db);
  const grade = (params.grade || "").trim();
  const period = (params.period || "").trim();
  const hasCv = params.has_cv7991 === "1" ? "1" : params.has_cv7991 === "0" ? "0" : "all";
  const q = (params.q || "").trim();
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
  const offset = (page - 1) * limit;

  const ver = await getExamsCacheVersion(kv);
  const cacheKey = `exams:${ver}:${grade || "all"}:${period || "all"}:${hasCv}:${page}:${limit}`;
  if (!q && kv) {
    const cached = await kv
      .get<{ items: ExamRecord[]; total: number; page: number; limit: number }>(cacheKey, "json")
      .catch(() => null);
    if (cached) {
      return { ...cached, source: "KV_CACHE" };
    }
  }

  const whereClauses: string[] = [];
  const binds: unknown[] = [];

  if (grade) {
    whereClauses.push("grade = ?");
    binds.push(grade);
  }
  if (period) {
    whereClauses.push("exam_period = ?");
    binds.push(period);
  }
  if (hasCv === "1") {
    whereClauses.push("has_cv7991_structure = 1");
  } else if (hasCv === "0") {
    whereClauses.push("has_cv7991_structure = 0");
  }
  if (q) {
    whereClauses.push("(title LIKE ? OR slug LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM matrix_exams ${whereSql}`)
    .bind(...binds)
    .first<{ cnt: number }>();
  const total = totalRow?.cnt ?? 0;

  const { results } = await db
    .prepare(
      `SELECT id, slug, title, published_at, grade, exam_period, has_answer_key,
              has_cv7991_structure, parsed_question_count, part_counts_json,
              pdf_urls_json, r2_object_key, source_url
       FROM matrix_exams
       ${whereSql}
       ORDER BY published_at DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
    .bind(...binds, limit, offset)
    .all<ExamRecord>();

  if (!q && kv) {
    await kv
      .put(cacheKey, JSON.stringify({ items: results, total, page, limit }), {
        expirationTtl: 300,
      })
      .catch(() => {});
  }

  return { items: results, total, page, limit, source: "D1_DATABASE" };
}

export async function getExamDetailById(
  db: D1Like,
  examId: number,
): Promise<{ exam: ExamRecord; blueprints: QuestionBlueprint[] } | null> {
  await ensureCv7991SchemaAndSeed(db);
  const exam = await db
    .prepare(
      `SELECT id, slug, title, published_at, grade, exam_period, has_answer_key,
              has_cv7991_structure, parsed_question_count, part_counts_json,
              pdf_urls_json, r2_object_key, source_url
       FROM matrix_exams WHERE id = ?`,
    )
    .bind(examId)
    .first<ExamRecord>();

  if (!exam) return null;

  const { results: blueprints } = await db
    .prepare(
      `SELECT id, exam_id, grade, exam_period, part_code, question_no, points,
              strand, topic, cognitive_level, is_real_world, yccd_brief, pdf_url
       FROM matrix_question_blueprints
       WHERE exam_id = ?
       ORDER BY part_code ASC, question_no ASC, id ASC`,
    )
    .bind(examId)
    .all<QuestionBlueprint>();

  return { exam, blueprints };
}

export interface ListBlueprintsParams {
  grade?: GradeLevel | string;
  part_code?: PartCode | string;
  strand?: MathStrand | string;
  topic?: string;
  cognitive_level?: CognitiveLevel | string;
  is_real_world?: string;
  q?: string;
  page?: number;
  limit?: number;
}

function sanitizeFtsQuery(raw: string): string {
  const tokens = raw
    .replace(/["'*^():\-/\\]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 8);
  return tokens.map((t) => `${t}*`).join(" ");
}

export async function listBlueprints(
  db: D1Like,
  params: ListBlueprintsParams,
): Promise<{
  items: Array<QuestionBlueprint & { exam_title?: string }>;
  total: number;
  page: number;
  limit: number;
  fts_used: boolean;
}> {
  await ensureCv7991SchemaAndSeed(db);
  const whereClauses: string[] = [];
  const binds: unknown[] = [];

  if (params.grade) {
    whereClauses.push("b.grade = ?");
    binds.push(params.grade);
  }
  if (params.part_code) {
    whereClauses.push("b.part_code = ?");
    binds.push(params.part_code);
  }
  if (params.strand) {
    whereClauses.push("b.strand = ?");
    binds.push(params.strand);
  }
  if (params.topic) {
    whereClauses.push("b.topic = ?");
    binds.push(params.topic);
  }
  if (params.cognitive_level) {
    whereClauses.push("b.cognitive_level = ?");
    binds.push(params.cognitive_level);
  }
  if (params.is_real_world === "1" || params.is_real_world === "0") {
    whereClauses.push("b.is_real_world = ?");
    binds.push(Number(params.is_real_world));
  }

  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
  const offset = (page - 1) * limit;
  const rawQ = (params.q || "").trim();
  const ftsQuery = rawQ ? sanitizeFtsQuery(rawQ) : "";

  if (ftsQuery) {
    try {
      const ftsWhere = [...whereClauses, "b.id IN (SELECT rowid FROM blueprints_fts WHERE blueprints_fts MATCH ?)"];
      const ftsBinds = [...binds, ftsQuery];
      const whereSql = `WHERE ${ftsWhere.join(" AND ")}`;
      const countRow = await db
        .prepare(`SELECT COUNT(*) AS cnt FROM matrix_question_blueprints b ${whereSql}`)
        .bind(...ftsBinds)
        .first<{ cnt: number }>();
      const { results } = await db
        .prepare(
          `SELECT b.id, b.exam_id, b.grade, b.exam_period, b.part_code, b.question_no, b.points,
                  b.strand, b.topic, b.cognitive_level, b.is_real_world, b.yccd_brief, b.pdf_url,
                  e.title AS exam_title
           FROM matrix_question_blueprints b
           LEFT JOIN matrix_exams e ON e.id = b.exam_id
           ${whereSql}
           ORDER BY b.id DESC
           LIMIT ? OFFSET ?`,
        )
        .bind(...ftsBinds, limit, offset)
        .all<QuestionBlueprint & { exam_title?: string }>();
      return { items: results, total: countRow?.cnt ?? 0, page, limit, fts_used: true };
    } catch {
      // Fallback to parameterized LIKE when FTS5 virtual table is not initialized
    }
  }

  if (rawQ) {
    whereClauses.push("(b.yccd_brief LIKE ? OR b.topic LIKE ?)");
    binds.push(`%${rawQ}%`, `%${rawQ}%`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const countRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM matrix_question_blueprints b ${whereSql}`)
    .bind(...binds)
    .first<{ cnt: number }>();

  const { results } = await db
    .prepare(
      `SELECT b.id, b.exam_id, b.grade, b.exam_period, b.part_code, b.question_no, b.points,
              b.strand, b.topic, b.cognitive_level, b.is_real_world, b.yccd_brief, b.pdf_url,
              e.title AS exam_title
       FROM matrix_question_blueprints b
       LEFT JOIN matrix_exams e ON e.id = b.exam_id
       ${whereSql}
       ORDER BY b.id DESC
       LIMIT ? OFFSET ?`,
    )
    .bind(...binds, limit, offset)
    .all<QuestionBlueprint & { exam_title?: string }>();

  return { items: results, total: countRow?.cnt ?? 0, page, limit, fts_used: false };
}

export async function listMatrixTemplates(db: D1Like): Promise<MatrixTemplateRecord[]> {
  await ensureCv7991SchemaAndSeed(db);
  const { results: templates } = await db
    .prepare(
      "SELECT id, name, grade, exam_period, duration_minutes, total_points, ratio_json, created_at FROM matrix_templates ORDER BY id DESC LIMIT 40",
    )
    .all<Omit<MatrixTemplateRecord, "slots">>();

  const out: MatrixTemplateRecord[] = [];
  for (const tpl of templates) {
    const { results: slots } = await db
      .prepare(
        `SELECT id, template_id, strand, topic, part_code, cognitive_level,
                question_count, points_per_question, selected_blueprint_ids_json
         FROM matrix_template_slots
         WHERE template_id = ?
         ORDER BY id ASC`,
      )
      .bind(tpl.id)
      .all<MatrixTemplateRecord["slots"][number]>();
    out.push({ ...tpl, slots });
  }
  return out;
}

export async function saveMatrixTemplate(
  db: D1Like,
  payload: {
    name: string;
    grade: string;
    exam_period: string;
    duration_minutes: number;
    total_points: number;
    ratio_json: string;
    slots: Array<{
      strand: string;
      topic?: string;
      part_code: string;
      cognitive_level: string;
      question_count: number;
      points_per_question: number;
      selected_blueprint_ids?: number[];
    }>;
  },
): Promise<{ id: number }> {
  await ensureCv7991SchemaAndSeed(db);
  const res = await db
    .prepare(
      `INSERT INTO matrix_templates (name, grade, exam_period, duration_minutes, total_points, ratio_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      payload.name.slice(0, 180),
      payload.grade,
      payload.exam_period,
      payload.duration_minutes,
      payload.total_points,
      payload.ratio_json,
    )
    .run();

  const templateId = Number(res.meta?.last_row_id || 0);
  if (templateId > 0 && payload.slots.length > 0) {
    const slotStmts = payload.slots.map((s) =>
      db
        .prepare(
          `INSERT INTO matrix_template_slots (
            template_id, strand, topic, part_code, cognitive_level,
            question_count, points_per_question, selected_blueprint_ids_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          templateId,
          s.strand,
          s.topic || "",
          s.part_code,
          s.cognitive_level,
          s.question_count,
          s.points_per_question,
          JSON.stringify(s.selected_blueprint_ids || []),
        ),
    );
    await db.batch(slotStmts);
  }
  return { id: templateId };
}
