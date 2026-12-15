import React, { useState } from "react";
import { CheckCircle2, Database, FileUp, RefreshCw, ShieldAlert, Upload } from "lucide-react";
import type { ExamRecord, ImportBatchPayload } from "../../shared/types";
import {
  adminImportBatch,
  adminListMissingR2,
  adminSyncBundledCatalog,
  adminUploadExamPdfToR2,
  fetchCv7991Health,
} from "../cv7991ApiClient";

interface AdminPageProps {
  onDataUpdated: () => void;
}

const BATCH_SIZE = 100;

function extractImportQueues(rawParsed: unknown): Array<{
  kind: ImportBatchPayload["kind"];
  items: Array<Record<string, unknown>>;
}> {
  const queues: Array<{ kind: ImportBatchPayload["kind"]; items: Array<Record<string, unknown>> }> = [];

  if (Array.isArray(rawParsed)) {
    const arr = rawParsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
    if (arr.length > 0) {
      const sample = arr[0];
      if ("yccd_brief" in sample || "part_code" in sample || "cognitive_level" in sample || "content" in sample) {
        queues.push({ kind: "question_blueprint_items", items: arr });
      } else {
        queues.push({ kind: "exams_catalog", items: arr });
      }
    }
    return queues;
  }

  if (!rawParsed || typeof rawParsed !== "object") return queues;
  const root = rawParsed as Record<string, unknown>;
  const obj =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const pickArray = (...keys: string[]): Array<Record<string, unknown>> => {
    for (const k of keys) {
      const val = obj[k];
      if (Array.isArray(val) && val.length > 0) {
        return val.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
      }
    }
    return [];
  };

  const cats = pickArray("categories", "taxonomy_categories");
  if (cats.length > 0) queues.push({ kind: "categories", items: cats });

  const exams = pickArray(
    "exams_catalog",
    "exams_catalog_sample",
    "matrix_exams",
    "exams",
    "documentRepository",
  );
  const catalog2067 = [
    ...pickArray("thptExams"),
    ...pickArray("dgnlExams"),
  ];
  const azotaLib = pickArray("examLibrary");

  const combinedExams: Array<Record<string, unknown>> = [...exams, ...catalog2067];
  const derivedBlueprints: Array<Record<string, unknown>> = [];

  for (const ex of azotaLib) {
    combinedExams.push(ex);
    if (Array.isArray(ex.questions)) {
      for (const q of ex.questions) {
        if (q && typeof q === "object") {
          derivedBlueprints.push({
            ...(q as Record<string, unknown>),
            exam_id: ex.azotaId ?? ex.id,
            exam_title: ex.title,
            exam_period: ex.purposeName,
            grade: ex.gradeLevel ?? (q as Record<string, unknown>).grade,
          });
        }
      }
    }
  }

  if (combinedExams.length > 0) {
    queues.push({ kind: "exams_catalog", items: combinedExams });
  }

  const bps = pickArray(
    "question_blueprint_items",
    "question_blueprint_items_sample",
    "matrix_question_blueprints",
    "blueprints",
    "questions",
  );
  const allBps = [...bps, ...derivedBlueprints];
  if (allBps.length > 0) {
    queues.push({ kind: "question_blueprint_items", items: allBps });
  }

  return queues;
}

export const AdminPage: React.FC<AdminPageProps> = ({ onDataUpdated }) => {
  // Kept strictly in React state memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState("");
  const [importing, setImporting] = useState(false);
  const [syncingBundled, setSyncingBundled] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [checkingR2, setCheckingR2] = useState(false);
  const [missingR2Exams, setMissingR2Exams] = useState<ExamRecord[]>([]);
  const [totalMissingR2, setTotalMissingR2] = useState<number | null>(null);
  const [uploadingExamId, setUploadingExamId] = useState<number | null>(null);

  const handleSyncBundledCatalog = async () => {
    setError(null);
    setImportSummary(null);
    if (!adminToken.trim()) {
      setError("Vui lòng nhập ADMIN_TOKEN trước khi đồng bộ kho nội bộ.");
      return;
    }
    setSyncingBundled(true);
    try {
      const res = await adminSyncBundledCatalog(adminToken);
      const health = await fetchCv7991Health().catch(() => null);
      setImportSummary(
        `Đã đồng bộ kho nội bộ (${res.examsSeeded.toLocaleString("vi-VN")} đề · ${res.blueprintsSeeded.toLocaleString("vi-VN")} đặc tả). Tổng kho D1 hiện tại: ${
          health
            ? `${health.matrix_exams.toLocaleString("vi-VN")} đề · ${health.matrix_question_blueprints.toLocaleString("vi-VN")} đặc tả.`
            : "đã cập nhật."
        }`,
      );
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đồng bộ kho nội bộ thất bại.");
    } finally {
      setSyncingBundled(false);
    }
  };

  const handleJsonImportFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setImportSummary(null);
    if (!adminToken.trim()) {
      setError("Vui lòng nhập ADMIN_TOKEN trước khi chạy batch import.");
      return;
    }

    setImporting(true);
    setProgressPercent(0);
    setProgressLabel(`Đang đọc tệp ${file.name}...`);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const queues = extractImportQueues(parsed);

      const totalItems = queues.reduce((s, q) => s + q.items.length, 0);
      if (totalItems === 0) {
        throw new Error(
          "Không tìm thấy dữ liệu đề thi hoặc đặc tả hợp lệ (hỗ trợ exams_catalog, exams, examLibrary, thptExams/dgnlExams, question_blueprint_items, questions).",
        );
      }

      let processed = 0;
      let importedCount = 0;
      let skippedCount = 0;

      for (const q of queues) {
        for (let i = 0; i < q.items.length; i += BATCH_SIZE) {
          const chunk = q.items.slice(i, i + BATCH_SIZE);
          setProgressLabel(
            `Đang nạp ${q.kind}: ${Math.min(i + chunk.length, q.items.length).toLocaleString("vi-VN")} / ${q.items.length.toLocaleString("vi-VN")}...`,
          );
          const res = await adminImportBatch(adminToken, {
            kind: q.kind,
            items: chunk,
          });
          processed += chunk.length;
          importedCount += res.imported;
          skippedCount += res.skipped || 0;
          setProgressPercent(Math.round((processed / totalItems) * 100));
        }
      }

      const health = await fetchCv7991Health().catch(() => null);
      setProgressLabel("Hoàn tất đồng bộ lên Cloudflare D1.");
      setImportSummary(
        `Đã nạp ${importedCount.toLocaleString("vi-VN")} / ${totalItems.toLocaleString("vi-VN")} bản ghi${
          skippedCount > 0 ? ` (bỏ qua ${skippedCount.toLocaleString("vi-VN")} dòng thiếu nội dung)` : ""
        }. Tổng hiện tại trên D1: ${
          health
            ? `${health.matrix_exams.toLocaleString("vi-VN")} đề · ${health.matrix_question_blueprints.toLocaleString("vi-VN")} đặc tả`
            : "đã cập nhật"
        }.`,
      );
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import JSON thất bại.");
    } finally {
      setImporting(false);
    }
  };

  const handleLoadMissingR2 = async () => {
    setError(null);
    if (!adminToken.trim()) {
      setError("Vui lòng nhập ADMIN_TOKEN để kiểm tra tệp R2.");
      return;
    }
    setCheckingR2(true);
    try {
      const res = await adminListMissingR2(adminToken, 40);
      setMissingR2Exams(res.items);
      setTotalMissingR2(res.totalMissing);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể kiểm tra danh sách thiếu R2.");
    } finally {
      setCheckingR2(false);
    }
  };

  const handleUploadFileToR2 = async (examId: number, file: File | null) => {
    if (!file) return;
    if (!adminToken.trim()) {
      setError("Vui lòng nhập ADMIN_TOKEN.");
      return;
    }
    setError(null);
    setUploadingExamId(examId);
    try {
      await adminUploadExamPdfToR2(adminToken, { examId, file });
      setMissingR2Exams((prev) => prev.filter((e) => e.id !== examId));
      setTotalMissingR2((c) => (c !== null ? Math.max(0, c - 1) : c));
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tải PDF lên R2 thất bại.");
    } finally {
      setUploadingExamId(null);
    }
  };

  const handleMirrorPdfFromSource = async (exam: ExamRecord) => {
    if (!adminToken.trim()) {
      setError("Vui lòng nhập ADMIN_TOKEN.");
      return;
    }
    let pdfUrl = "";
    try {
      const arr = JSON.parse(exam.pdf_urls_json) as string[];
      pdfUrl = arr[0] || "";
    } catch {
      pdfUrl = "";
    }
    if (!pdfUrl) {
      setError(`Đề #${exam.id} chưa có URL PDF nguồn.`);
      return;
    }
    setError(null);
    setUploadingExamId(exam.id);
    try {
      await adminUploadExamPdfToR2(adminToken, {
        examId: exam.id,
        sourcePdfUrl: pdfUrl,
      });
      setMissingR2Exams((prev) => prev.filter((e) => e.id !== exam.id));
      setTotalMissingR2((c) => (c !== null ? Math.max(0, c - 1) : c));
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đồng bộ PDF sang R2 thất bại.");
    } finally {
      setUploadingExamId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* ADMIN_TOKEN Auth Box */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Xác thực Quản trị Edge (`Authorization: Bearer ADMIN_TOKEN`)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Token chỉ giữ tạm trong bộ nhớ phiên hiện tại (không lưu xuống trình duyệt) để bảo vệ các endpoint `/api/admin/*`.
            </p>
          </div>
        </div>

        <input
          type="password"
          value={adminToken}
          onChange={(e) => setAdminToken(e.target.value)}
          placeholder="Nhập ADMIN_TOKEN..."
          className="w-full max-w-md rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Batch JSON Importer (100 records/batch) + Bundled Sync */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Đồng bộ Hàng loạt Kho đề &amp; `toanmath-exam-matrix-bank.json` lên D1
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hỗ trợ đa định dạng JSON (`exams_catalog`, `exams`, `examLibrary`, `thptExams/dgnlExams`, `question_blueprint_items`, `questions`). Tự động chuẩn hóa ID/slug và chia batch 100 bản ghi.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingBundled || importing}
            onClick={handleSyncBundledCatalog}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Database className={`h-3.5 w-3.5 ${syncingBundled ? "animate-pulse" : ""}`} />
            <span>{syncingBundled ? "Đang đồng bộ kho nội bộ..." : "Đồng bộ Kho nội bộ (508 đề · 414 đặc tả)"}</span>
          </button>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 p-6 text-center cursor-pointer hover:border-sky-500 transition-colors">
          <FileUp className="h-6 w-6 text-slate-500 dark:text-slate-400" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Chọn hoặc kéo thả tệp JSON (`toanmath-exam-matrix-bank.json`, Azota, VinaTest...)
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Tối đa 100 bản ghi / batch · Tự động chuẩn hóa trường thiếu &amp; cập nhật chỉ mục FTS5
          </span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={importing}
            onChange={(e) => handleJsonImportFile(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>

        {(importing || progressPercent > 0) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <span>{progressLabel}</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                style={{ width: `${progressPercent}%` }}
                className="h-full bg-sky-600 transition-all duration-150"
              />
            </div>
          </div>
        )}

        {importSummary && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{importSummary}</span>
          </div>
        )}
      </div>

      {/* R2 Storage Audit & Upload */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Kiểm tra &amp; Lưu trữ PDF trên Cloudflare R2 (`thuvientks-r2`)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {totalMissingR2 !== null
                ? `Còn ${totalMissingR2.toLocaleString("vi-VN")} đề chưa có bản sao PDF trên R2.`
                : "Kiểm tra danh sách các đề chưa đồng bộ tệp PDF lên R2."}
            </p>
          </div>
          <button
            type="button"
            disabled={checkingR2}
            onClick={handleLoadMissingR2}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingR2 ? "animate-spin" : ""}`} />
            <span>Kiểm tra đề chưa có R2</span>
          </button>
        </div>

        {missingR2Exams.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-700 rounded-lg border border-slate-200 dark:border-slate-700">
            {missingR2Exams.map((exam) => {
              const busy = uploadingExamId === exam.id;
              return (
                <div
                  key={exam.id}
                  className="p-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {exam.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      #{exam.id} · {exam.grade} · {exam.exam_period}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{busy ? "Đang tải..." : "Upload PDF"}</span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        disabled={busy}
                        onChange={(e) => handleUploadFileToR2(exam.id, e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleMirrorPdfFromSource(exam)}
                      className="rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-45 cursor-pointer"
                    >
                      Đồng bộ PDF nguồn
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
    </div>
  );
};
