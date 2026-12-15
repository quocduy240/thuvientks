import { Hono } from "hono";
import { requireCv7991Admin, type Cv7991AuthBindings } from "../../shared/auth";
import { errorResponse, okResponse } from "../../shared/response";
import { cv7991SecurityHeaders } from "../../shared/security-headers";
import type { AssembleMatrixRequest, ImportBatchPayload } from "../../shared/types";
import {
  getCv7991HealthStats,
  getExamDetailById,
  listBlueprints,
  listCategories,
  listExams,
  listMatrixTemplates,
  saveMatrixTemplate,
  syncBundledCv7991Catalog,
  type D1Like,
  type KvLike,
  type R2Like,
} from "./catalog/service";
import { assembleCv7991Matrix, Cv7991ValidationError } from "./matrix/assembler";
import { exportMatrixToCsv, exportMatrixToPrintableHtml } from "./matrix/exporter";
import {
  listExamsMissingR2,
  runCv7991ImportBatch,
  uploadPdfToR2ForExam,
} from "./admin/importer";

export interface Cv7991WorkerBindings extends Cv7991AuthBindings {
  DB: D1Like;
  KV?: KvLike;
  R2?: R2Like;
  BUCKET?: R2Like;
  isFirebaseAuthenticated?: boolean;
}

export function createCv7991HonoApp() {
  const app = new Hono<{ Bindings: Cv7991WorkerBindings }>();

  app.use("*", cv7991SecurityHeaders);

  // 1. Health & Stats
  app.get("/api/cv7991/health", async (c) => {
    try {
      const stats = await getCv7991HealthStats(c.env.DB);
      return okResponse(c, stats);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi kiểm tra sức khỏe ngân hàng CV 7991.",
        500,
      );
    }
  });

  // 2. Categories & Exams Catalog (KV Cache TTL 300s)
  app.get("/api/categories", async (c) => {
    try {
      const items = await listCategories(c.env.DB, c.env.KV);
      return okResponse(c, { items, total: items.length });
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi đọc danh mục chuyên đề.",
        500,
      );
    }
  });

  app.get("/api/exams", async (c) => {
    try {
      const result = await listExams(c.env.DB, c.env.KV, {
        grade: c.req.query("grade"),
        period: c.req.query("period"),
        has_cv7991: c.req.query("has_cv7991"),
        q: c.req.query("q"),
        page: Number(c.req.query("page") || 1),
        limit: Number(c.req.query("limit") || 20),
      });
      return okResponse(
        c,
        { items: result.items },
        {
          total: result.total,
          page: result.page,
          limit: result.limit,
          source: result.source,
        },
      );
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi truy vấn danh sách đề thi.",
        500,
      );
    }
  });

  app.get("/api/exams/:id", async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return errorResponse(c, "ID đề thi không hợp lệ.", 400);
    }
    try {
      const detail = await getExamDetailById(c.env.DB, id);
      if (!detail) {
        return errorResponse(c, "Không tìm thấy đề thi yêu cầu.", 404);
      }
      return okResponse(c, detail);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi đọc chi tiết đề thi.",
        500,
      );
    }
  });

  // 3. Question Blueprints Search (FTS5 + Taxonomy Filters)
  app.get("/api/blueprints", async (c) => {
    try {
      const result = await listBlueprints(c.env.DB, {
        grade: c.req.query("grade"),
        part_code: c.req.query("part_code"),
        strand: c.req.query("strand"),
        topic: c.req.query("topic"),
        cognitive_level: c.req.query("cognitive_level"),
        is_real_world: c.req.query("is_real_world"),
        q: c.req.query("q"),
        page: Number(c.req.query("page") || 1),
        limit: Number(c.req.query("limit") || 20),
      });
      return okResponse(
        c,
        { items: result.items },
        {
          total: result.total,
          page: result.page,
          limit: result.limit,
          fts_used: result.fts_used,
        },
      );
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi truy vấn đặc tả câu hỏi.",
        500,
      );
    }
  });

  // 4. Assemble Matrix (Strict 10.0 points validation per CV 7991)
  app.post("/api/matrix/assemble", async (c) => {
    try {
      const body = (await c.req.json()) as AssembleMatrixRequest;
      const assembled = await assembleCv7991Matrix(c.env.DB, body);
      return okResponse(c, assembled);
    } catch (err) {
      if (err instanceof Cv7991ValidationError) {
        return errorResponse(c, err.message, 400, { total_points: err.totalPoints });
      }
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi lắp ráp ma trận đề.",
        500,
      );
    }
  });

  // 5. Matrix Templates (GET & POST)
  app.get("/api/matrix/templates", async (c) => {
    try {
      const templates = await listMatrixTemplates(c.env.DB);
      return okResponse(c, { items: templates });
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi tải mẫu ma trận đã lưu.",
        500,
      );
    }
  });

  app.post("/api/matrix/templates", async (c) => {
    try {
      const body = (await c.req.json()) as {
        name: string;
        grade: string;
        exam_period: string;
        duration_minutes: number;
        total_points: number;
        ratio_json?: string;
        slots: Array<{
          strand: string;
          topic?: string;
          part_code: string;
          cognitive_level: string;
          question_count: number;
          points_per_question: number;
          selected_blueprint_ids?: number[];
        }>;
      };
      if (!body.name || !Array.isArray(body.slots) || body.slots.length === 0) {
        return errorResponse(c, "Thiếu tên mẫu hoặc danh sách ô ma trận.", 400);
      }
      const saved = await saveMatrixTemplate(c.env.DB, {
        name: body.name,
        grade: body.grade || "Lop 12",
        exam_period: body.exam_period || "Kiem tra khac",
        duration_minutes: Number(body.duration_minutes) || 90,
        total_points: Number(body.total_points) || 10.0,
        ratio_json: body.ratio_json || '{"Biet":40,"Hieu":30,"Van dung":30}',
        slots: body.slots,
      });
      return okResponse(c, saved, undefined, 201);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi lưu mẫu ma trận.",
        500,
      );
    }
  });

  // 6. Export Matrix (CSV UTF-8 BOM or Printable A4 HTML)
  app.post("/api/matrix/export", async (c) => {
    try {
      const body = (await c.req.json()) as {
        format?: "csv" | "html";
        matrix: Awaited<ReturnType<typeof assembleCv7991Matrix>>;
      };
      if (!body.matrix || !Array.isArray(body.matrix.questions)) {
        return errorResponse(c, "Thiếu dữ liệu ma trận để xuất.", 400);
      }
      const format = body.format === "csv" ? "csv" : "html";
      if (format === "csv") {
        const csv = exportMatrixToCsv(body.matrix);
        return new Response(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="ma-tran-dac-ta-cv7991.csv"',
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
      const html = exportMatrixToPrintableHtml(body.matrix);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'self'; style-src 'unsafe-inline'; script-src 'none'",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi xuất file ma trận.",
        500,
      );
    }
  });

  // Public stream for R2-archived CV 7991 PDF files
  app.get("/api/cv7991/r2/*", async (c) => {
    const prefix = "/api/cv7991/r2/";
    const key = decodeURIComponent(c.req.path.slice(prefix.length)).replace(/^\/+/, "");
    if (!key || key.includes("..") || !key.startsWith("cv7991-exams/")) {
      return errorResponse(c, "Đường dẫn tệp R2 không hợp lệ.", 400);
    }
    const r2 = c.env.R2 || c.env.BUCKET;
    if (!r2) return errorResponse(c, "R2 chưa được cấu hình.", 500);
    const obj = await r2.get(key);
    if (!obj || !obj.body) {
      return errorResponse(c, "Không tìm thấy tệp PDF trên R2.", 404);
    }
    return new Response(obj.body, {
      status: 200,
      headers: {
        "Content-Type": obj.httpMetadata?.contentType || "application/pdf",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=86400",
      },
    });
  });

  // 7. Admin Protected Routes (Require Authorization: Bearer <ADMIN_TOKEN>)
  app.use("/api/admin/*", requireCv7991Admin);

  app.post("/api/admin/import", async (c) => {
    try {
      const body = (await c.req.json()) as ImportBatchPayload;
      const result = await runCv7991ImportBatch(c.env.DB, c.env.KV, body);
      return okResponse(c, result);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi import batch lên D1.",
        400,
      );
    }
  });

  app.post("/api/admin/sync-bundled", async (c) => {
    try {
      const result = await syncBundledCv7991Catalog(c.env.DB, c.env.KV);
      return okResponse(c, result);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi đồng bộ kho đề nội bộ.",
        500,
      );
    }
  });

  app.get("/api/admin/r2/missing", async (c) => {
    try {
      const limit = Number(c.req.query("limit") || 40);
      const result = await listExamsMissingR2(c.env.DB, limit);
      return okResponse(c, result);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi kiểm tra trạng thái lưu trữ R2.",
        500,
      );
    }
  });

  app.post("/api/admin/r2/upload", async (c) => {
    try {
      const r2 = c.env.R2 || c.env.BUCKET;
      const contentType = c.req.header("content-type") || "";
      if (contentType.includes("multipart/form-data")) {
        const formData = await c.req.formData();
        const examId = Number(formData.get("examId"));
        const file = formData.get("file") as File | null;
        if (!Number.isFinite(examId) || !file) {
          return errorResponse(c, "Thiếu examId hoặc tệp PDF tải lên.", 400);
        }
        const bytes = await file.arrayBuffer();
        const uploaded = await uploadPdfToR2ForExam(c.env.DB, c.env.KV, r2, {
          examId,
          fileBytes: bytes,
          contentType: file.type || "application/pdf",
          fileName: file.name,
        });
        return okResponse(c, uploaded);
      }

      const jsonBody = (await c.req.json()) as { examId?: number; sourcePdfUrl?: string };
      if (!jsonBody.examId || !jsonBody.sourcePdfUrl) {
        return errorResponse(c, "Thiếu examId hoặc sourcePdfUrl.", 400);
      }
      const uploaded = await uploadPdfToR2ForExam(c.env.DB, c.env.KV, r2, {
        examId: Number(jsonBody.examId),
        sourcePdfUrl: jsonBody.sourcePdfUrl,
      });
      return okResponse(c, uploaded);
    } catch (err) {
      return errorResponse(
        c,
        err instanceof Error ? err.message : "Lỗi tải PDF lên R2.",
        400,
      );
    }
  });

  return app;
}
