import {
  ensureCv7991SchemaAndSeed,
  invalidateCv7991ExamCache,
  type D1Like,
  type D1PreparedLike,
  type KvLike,
  type R2Like,
} from "../catalog/service";
import type { ExamRecord, ImportBatchPayload } from "../../../shared/types";

const MAX_BATCH_SIZE = 100;

function isSafeToanmathPdfUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "toanmath.com" || host.endsWith(".toanmath.com");
  } catch {
    return false;
  }
}

export async function runCv7991ImportBatch(
  db: D1Like,
  kv: KvLike | undefined,
  payload: ImportBatchPayload,
): Promise<{ imported: number; kind: ImportBatchPayload["kind"] }> {
  await ensureCv7991SchemaAndSeed(db);

  if (!payload || !Array.isArray(payload.items)) {
    throw new Error("Thiếu danh sách items để import.");
  }
  if (payload.items.length === 0) {
    return { imported: 0, kind: payload.kind };
  }
  if (payload.items.length > MAX_BATCH_SIZE) {
    throw new Error(`Mỗi batch import tối đa ${MAX_BATCH_SIZE} bản ghi.`);
  }

  const statements: D1PreparedLike[] = [];

  if (payload.kind === "categories") {
    for (const raw of payload.items) {
      const id = Number(raw.id);
      const slug = String(raw.slug || "").trim();
      const name = String(raw.name || "").trim();
      if (!Number.isFinite(id) || !slug || !name) continue;
      statements.push(
        db
          .prepare(
            `INSERT INTO categories (id, slug, name, parent_id, post_count)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               slug = excluded.slug,
               name = excluded.name,
               parent_id = excluded.parent_id,
               post_count = excluded.post_count`,
          )
          .bind(
            id,
            slug.slice(0, 240),
            name.slice(0, 240),
            Number(raw.parent_id) || 0,
            Number(raw.post_count) || 0,
          ),
      );
    }
  } else if (payload.kind === "exams_catalog") {
    for (const raw of payload.items) {
      const id = Number(raw.id);
      const slug = String(raw.slug || "").trim();
      const title = String(raw.title || "").trim();
      if (!Number.isFinite(id) || !slug || !title) continue;

      const partCountsJson =
        typeof raw.part_counts_json === "string"
          ? raw.part_counts_json
          : JSON.stringify(raw.part_counts || {});
      const pdfUrlsJson =
        typeof raw.pdf_urls_json === "string"
          ? raw.pdf_urls_json
          : JSON.stringify(Array.isArray(raw.pdf_urls) ? raw.pdf_urls : []);

      statements.push(
        db
          .prepare(
            `INSERT INTO matrix_exams (
              id, slug, title, published_at, grade, exam_period,
              has_answer_key, has_cv7991_structure, parsed_question_count,
              part_counts_json, pdf_urls_json, r2_object_key, source_url
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              slug = excluded.slug,
              title = excluded.title,
              published_at = excluded.published_at,
              grade = excluded.grade,
              exam_period = excluded.exam_period,
              has_answer_key = excluded.has_answer_key,
              has_cv7991_structure = excluded.has_cv7991_structure,
              parsed_question_count = excluded.parsed_question_count,
              part_counts_json = excluded.part_counts_json,
              pdf_urls_json = excluded.pdf_urls_json,
              r2_object_key = COALESCE(matrix_exams.r2_object_key, excluded.r2_object_key),
              source_url = excluded.source_url`,
          )
          .bind(
            id,
            slug.slice(0, 250),
            title.slice(0, 500),
            String(raw.published_at || new Date().toISOString().slice(0, 10)).slice(0, 32),
            String(raw.grade || "THPT Chung").slice(0, 64),
            String(raw.exam_period || "Kiem tra khac").slice(0, 64),
            raw.has_answer_key ? 1 : 0,
            raw.has_cv7991_structure ? 1 : 0,
            Number(raw.parsed_question_count) || 0,
            partCountsJson,
            pdfUrlsJson,
            raw.r2_object_key ? String(raw.r2_object_key) : null,
            String(raw.source_url || "").slice(0, 600),
          ),
      );
    }
  } else if (payload.kind === "question_blueprint_items") {
    for (const raw of payload.items) {
      const examId = Number(raw.exam_id);
      const yccdBrief = String(raw.yccd_brief || "").trim();
      if (!Number.isFinite(examId) || !yccdBrief) continue;

      const explicitId = raw.id !== undefined && raw.id !== null ? Number(raw.id) : null;
      if (explicitId && Number.isFinite(explicitId)) {
        statements.push(
          db
            .prepare(
              `INSERT INTO matrix_question_blueprints (
                id, exam_id, grade, exam_period, part_code, question_no, points,
                strand, topic, cognitive_level, is_real_world, yccd_brief, pdf_url
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                exam_id = excluded.exam_id,
                grade = excluded.grade,
                exam_period = excluded.exam_period,
                part_code = excluded.part_code,
                question_no = excluded.question_no,
                points = excluded.points,
                strand = excluded.strand,
                topic = excluded.topic,
                cognitive_level = excluded.cognitive_level,
                is_real_world = excluded.is_real_world,
                yccd_brief = excluded.yccd_brief,
                pdf_url = excluded.pdf_url`,
            )
            .bind(
              explicitId,
              examId,
              String(raw.grade || "Lop 12").slice(0, 64),
              String(raw.exam_period || "Kiem tra khac").slice(0, 64),
              String(raw.part_code || "PART_1_MCQ").slice(0, 32),
              Number(raw.question_no) || 1,
              raw.points !== undefined && raw.points !== null ? Number(raw.points) : null,
              String(raw.strand || "So, Dai so va Giai tich").slice(0, 120),
              String(raw.topic || "Ham so & Dao ham").slice(0, 120),
              String(raw.cognitive_level || "Hieu").slice(0, 32),
              raw.is_real_world ? 1 : 0,
              yccdBrief.slice(0, 2000),
              String(raw.pdf_url || "").slice(0, 600),
            ),
        );
      } else {
        statements.push(
          db
            .prepare(
              `INSERT INTO matrix_question_blueprints (
                exam_id, grade, exam_period, part_code, question_no, points,
                strand, topic, cognitive_level, is_real_world, yccd_brief, pdf_url
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              examId,
              String(raw.grade || "Lop 12").slice(0, 64),
              String(raw.exam_period || "Kiem tra khac").slice(0, 64),
              String(raw.part_code || "PART_1_MCQ").slice(0, 32),
              Number(raw.question_no) || 1,
              raw.points !== undefined && raw.points !== null ? Number(raw.points) : null,
              String(raw.strand || "So, Dai so va Giai tich").slice(0, 120),
              String(raw.topic || "Ham so & Dao ham").slice(0, 120),
              String(raw.cognitive_level || "Hieu").slice(0, 32),
              raw.is_real_world ? 1 : 0,
              yccdBrief.slice(0, 2000),
              String(raw.pdf_url || "").slice(0, 600),
            ),
        );
      }
    }
  } else {
    throw new Error("Loại batch import không hợp lệ.");
  }

  if (statements.length > 0) {
    await db.batch(statements);
    // Keep FTS5 index synchronized if present
    if (payload.kind === "question_blueprint_items") {
      try {
        await db.prepare("INSERT INTO blueprints_fts(blueprints_fts) VALUES('rebuild')").run();
      } catch {
        // Ignore if FTS5 table isn't provisioned yet
      }
    }
    await invalidateCv7991ExamCache(kv);
  }

  return { imported: statements.length, kind: payload.kind };
}

export async function listExamsMissingR2(
  db: D1Like,
  limit = 40,
): Promise<{ items: ExamRecord[]; totalMissing: number }> {
  await ensureCv7991SchemaAndSeed(db);
  const safeLimit = Math.min(100, Math.max(1, limit));
  const countRow = await db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM matrix_exams WHERE r2_object_key IS NULL OR r2_object_key = ''",
    )
    .first<{ cnt: number }>();
  const { results } = await db
    .prepare(
      `SELECT id, slug, title, published_at, grade, exam_period, has_answer_key,
              has_cv7991_structure, parsed_question_count, part_counts_json,
              pdf_urls_json, r2_object_key, source_url
       FROM matrix_exams
       WHERE r2_object_key IS NULL OR r2_object_key = ''
       ORDER BY has_cv7991_structure DESC, published_at DESC, id DESC
       LIMIT ?`,
    )
    .bind(safeLimit)
    .all<ExamRecord>();
  return { items: results, totalMissing: countRow?.cnt ?? 0 };
}

export async function uploadPdfToR2ForExam(
  db: D1Like,
  kv: KvLike | undefined,
  r2: R2Like | undefined,
  opts: {
    examId: number;
    fileBytes?: ArrayBuffer;
    contentType?: string;
    fileName?: string;
    sourcePdfUrl?: string;
  },
): Promise<{ examId: number; r2_object_key: string; sizeBytes: number }> {
  await ensureCv7991SchemaAndSeed(db);
  if (!r2) {
    throw new Error("R2 bucket chưa được cấu hình.");
  }
  const exam = await db
    .prepare("SELECT id, slug FROM matrix_exams WHERE id = ?")
    .bind(opts.examId)
    .first<{ id: number; slug: string }>();
  if (!exam) {
    throw new Error(`Không tìm thấy đề thi ID ${opts.examId}.`);
  }

  let bytes = opts.fileBytes;
  let contentType = opts.contentType || "application/pdf";

  if (!bytes && opts.sourcePdfUrl) {
    if (!isSafeToanmathPdfUrl(opts.sourcePdfUrl)) {
      throw new Error(
        "Chỉ cho phép đồng bộ PDF trực tiếp từ tên miền hợp lệ (https://toanmath.com) hoặc tải lên tệp PDF thủ công.",
      );
    }
    const fetched = await fetch(opts.sourcePdfUrl);
    if (!fetched.ok) {
      throw new Error(`Không thể tải PDF nguồn (HTTP ${fetched.status}).`);
    }
    bytes = await fetched.arrayBuffer();
    contentType = fetched.headers.get("content-type") || "application/pdf";
  }

  if (!bytes || bytes.byteLength === 0) {
    throw new Error("Tệp PDF trống hoặc chưa được chọn.");
  }
  if (bytes.byteLength > 25 * 1024 * 1024) {
    throw new Error("Kích thước tệp PDF vượt quá giới hạn 25MB.");
  }

  const safeSlug = exam.slug.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80);
  const objectKey = `cv7991-exams/${exam.id}-${safeSlug}.pdf`;

  await r2.put(objectKey, bytes, {
    httpMetadata: { contentType: contentType.includes("pdf") ? "application/pdf" : contentType },
  });

  await db
    .prepare("UPDATE matrix_exams SET r2_object_key = ? WHERE id = ?")
    .bind(objectKey, exam.id)
    .run();
  await invalidateCv7991ExamCache(kv);

  return {
    examId: exam.id,
    r2_object_key: objectKey,
    sizeBytes: bytes.byteLength,
  };
}
