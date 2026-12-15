import {
  ensureCv7991SchemaAndSeed,
  invalidateCv7991ExamCache,
  type D1Like,
  type D1PreparedLike,
  type KvLike,
  type R2Like,
} from "../catalog/service";
import type {
  CognitiveLevel,
  ExamRecord,
  GradeLevel,
  ImportBatchPayload,
  MathStrand,
  PartCode,
} from "../../../shared/types";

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

function stableNumericId(rawId: unknown, seedText: string): number | null {
  if (typeof rawId === "number" && Number.isFinite(rawId) && rawId > 0) {
    return Math.floor(rawId);
  }
  if (typeof rawId === "string" && /^\d+$/.test(rawId.trim())) {
    const parsed = Number(rawId.trim());
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  const basis = String(rawId || seedText || "").trim();
  if (!basis) return null;
  let h = 2166136261;
  for (let i = 0; i < basis.length; i++) {
    h ^= basis.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 700000 + ((h >>> 0) % 200000000);
}

function slugifyVietnamese(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 220);
}

function normalizeGradeValue(raw: unknown): GradeLevel {
  const s = String(raw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (s.includes("10")) return "Lop 10";
  if (s.includes("11")) return "Lop 11";
  if (s.includes("12") || s.includes("tn thpt") || s.includes("tot nghiep")) return "Lop 12";
  if (s.includes("on thi") || s.includes("dgnl") || s.includes("dgtd")) return "THPT / On thi";
  return "THPT Chung";
}

function normalizePartCodeValue(raw: unknown): PartCode {
  const s = String(raw || "").toLowerCase();
  if (s === "part_2_tf" || s.includes("true_false") || s.includes("dung") || s === "2") {
    return "PART_2_TF";
  }
  if (s === "part_3_short" || s.includes("short") || s.includes("ngan") || s === "3") {
    return "PART_3_SHORT";
  }
  if (s === "part_4_essay" || s.includes("essay") || s.includes("tu luan") || s === "4") {
    return "PART_4_ESSAY";
  }
  return "PART_1_MCQ";
}

function normalizeCognitiveLevelValue(raw: unknown): CognitiveLevel {
  const s = String(raw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (s.includes("nhan_biet") || s === "biet" || s === "nb" || s === "1") return "Biet";
  if (s.includes("van_dung") || s.includes("van dung") || s === "vd" || s === "vdc" || s === "3" || s === "4") {
    return "Van dung";
  }
  return "Hieu";
}

function normalizeStrandValue(raw: unknown, topicText = ""): MathStrand {
  const s = `${String(raw || "")} ${topicText}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (s.includes("xac suat") || s.includes("thong ke")) return "Thong ke va Xac suat";
  if (s.includes("hinh hoc") || s.includes("do luong") || s.includes("oxyz") || s.includes("khong gian") || s.includes("vecto")) {
    return "Hinh hoc va Do luong";
  }
  return "So, Dai so va Giai tich";
}

export async function runCv7991ImportBatch(
  db: D1Like,
  kv: KvLike | undefined,
  payload: ImportBatchPayload,
): Promise<{
  imported: number;
  skipped: number;
  totalReceived: number;
  kind: ImportBatchPayload["kind"];
}> {
  await ensureCv7991SchemaAndSeed(db);

  if (!payload || !Array.isArray(payload.items)) {
    throw new Error("Thiếu danh sách items để import.");
  }
  if (payload.items.length === 0) {
    return { imported: 0, skipped: 0, totalReceived: 0, kind: payload.kind };
  }
  if (payload.items.length > MAX_BATCH_SIZE) {
    throw new Error(`Mỗi batch import tối đa ${MAX_BATCH_SIZE} bản ghi.`);
  }

  const statements: D1PreparedLike[] = [];
  let skipped = 0;

  if (payload.kind === "categories") {
    for (const raw of payload.items) {
      const name = String(raw.name || raw.title || "").trim();
      const id = stableNumericId(raw.id, name || String(raw.slug || ""));
      const slug = String(raw.slug || "").trim() || (name ? slugifyVietnamese(name) : id ? `cat-${id}` : "");
      if (!id || !slug || !name) {
        skipped++;
        continue;
      }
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
      const rawSlug = String(raw.slug || "").trim();
      const title = String(raw.title || raw.name || raw.exam_title || rawSlug).trim();
      const id = stableNumericId(raw.id ?? raw.azotaId ?? raw.exam_id, rawSlug || title);
      const slug = rawSlug || (title ? `${slugifyVietnamese(title)}-${id}` : id ? `exam-${id}` : "");
      if (!id || !slug || !title) {
        skipped++;
        continue;
      }

      const partCountsJson =
        typeof raw.part_counts_json === "string"
          ? raw.part_counts_json
          : JSON.stringify(raw.part_counts || raw.partCounts || {});
      const pdfUrlsJson =
        typeof raw.pdf_urls_json === "string"
          ? raw.pdf_urls_json
          : JSON.stringify(
              Array.isArray(raw.pdf_urls)
                ? raw.pdf_urls
                : raw.pdfUrl || raw.pdfPageUrl
                  ? [raw.pdfUrl || raw.pdfPageUrl]
                  : [],
            );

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
            String(raw.published_at || raw.createdAt || new Date().toISOString()).slice(0, 10),
            normalizeGradeValue(raw.grade ?? raw.gradeLevel ?? title),
            String(raw.exam_period || raw.purposeName || "Kiem tra khac").slice(0, 64),
            raw.has_answer_key === 0 ? 0 : 1,
            raw.has_cv7991_structure ? 1 : 0,
            Number(raw.parsed_question_count ?? raw.questionCount) || 0,
            partCountsJson,
            pdfUrlsJson,
            raw.r2_object_key ? String(raw.r2_object_key) : null,
            String(raw.source_url || raw.pdfPageUrl || raw.pdfUrl || "").slice(0, 600),
          ),
      );
    }
  } else if (payload.kind === "question_blueprint_items") {
    for (const raw of payload.items) {
      const yccdBrief = String(
        raw.yccd_brief || raw.yccd || raw.brief || raw.content || raw.description || raw.topic || "",
      )
        .replace(/\s+/g, " ")
        .trim();
      const examId =
        stableNumericId(raw.exam_id ?? raw.examId ?? raw.azotaDocumentId, String(raw.exam_title || "bank")) ?? 38497;
      if (!yccdBrief) {
        skipped++;
        continue;
      }

      const topicStr = String(raw.topic || raw.chapter || "Ham so & Dao ham").slice(0, 120);
      const partCode = normalizePartCodeValue(raw.part_code ?? raw.format);
      const cogLevel = normalizeCognitiveLevelValue(raw.cognitive_level ?? raw.difficulty);
      const strand = normalizeStrandValue(raw.strand, `${topicStr} ${yccdBrief}`);
      const grade = normalizeGradeValue(raw.grade ?? "Lop 12");

      const explicitId =
        raw.id !== undefined && raw.id !== null
          ? stableNumericId(raw.id, `${examId}:${raw.question_no || ""}:${yccdBrief}`)
          : null;

      if (explicitId) {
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
              grade,
              String(raw.exam_period || "Kiem tra khac").slice(0, 64),
              partCode,
              Number(raw.question_no ?? raw.rawIndex) || 1,
              raw.points !== undefined && raw.points !== null ? Number(raw.points) : null,
              strand,
              topicStr,
              cogLevel,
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
              grade,
              String(raw.exam_period || "Kiem tra khac").slice(0, 64),
              partCode,
              Number(raw.question_no ?? raw.rawIndex) || 1,
              raw.points !== undefined && raw.points !== null ? Number(raw.points) : null,
              strand,
              topicStr,
              cogLevel,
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
    if (payload.kind === "question_blueprint_items") {
      try {
        await db.prepare("INSERT INTO blueprints_fts(blueprints_fts) VALUES('rebuild')").run();
      } catch {
        // Ignore if FTS5 table isn't provisioned yet
      }
    }
    await invalidateCv7991ExamCache(kv);
  }

  return {
    imported: statements.length,
    skipped,
    totalReceived: payload.items.length,
    kind: payload.kind,
  };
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
