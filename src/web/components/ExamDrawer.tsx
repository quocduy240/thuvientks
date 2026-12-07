import React, { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";
import { COGNITIVE_LEVEL_META, PART_DEFINITIONS } from "../../shared/constants";
import type { ExamRecord, QuestionBlueprint } from "../../shared/types";
import { fetchExamDetail } from "../cv7991ApiClient";

interface ExamDrawerProps {
  examId: number | null;
  onClose: () => void;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const ExamDrawer: React.FC<ExamDrawerProps> = ({ examId, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exam, setExam] = useState<ExamRecord | null>(null);
  const [blueprints, setBlueprints] = useState<QuestionBlueprint[]>([]);

  useEffect(() => {
    if (!examId) {
      setExam(null);
      setBlueprints([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchExamDetail(examId)
      .then((res) => {
        if (cancelled) return;
        setExam(res.exam);
        setBlueprints(res.blueprints);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Không thể tải chi tiết đề thi.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [examId]);

  if (!examId) return null;

  const partCounts = exam
    ? safeParseJson<Record<string, number>>(exam.part_counts_json, {})
    : {};
  const pdfUrls = exam ? safeParseJson<string[]>(exam.pdf_urls_json, []) : [];
  const r2Url = exam?.r2_object_key
    ? `/api/cv7991/r2/${encodeURIComponent(exam.r2_object_key).replace(/%2F/g, "/")}`
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết đề thi và đặc tả CV 7991"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-700 px-6 py-4">
          <div className="space-y-1 min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {exam?.title || `Đang tải đề #${examId}...`}
            </h3>
            {exam && (
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                ID #{exam.id} · {exam.grade} · {exam.exam_period} · {exam.published_at}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn chi tiết"
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {loading && (
            <div className="space-y-3">
              <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-32 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {!loading && exam && (
            <>
              {/* Structure Breakdown Phần I-IV */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Cấu trúc dạng thức (Phần I–IV)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(["PART_1_MCQ", "PART_2_TF", "PART_3_SHORT", "PART_4_ESSAY"] as const).map(
                    (code) => (
                      <div
                        key={code}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5"
                      >
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {PART_DEFINITIONS[code].shortLabel}
                        </div>
                        <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                          {partCounts[code] ?? 0} câu
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>

              {/* PDF & R2 Links */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tài liệu PDF gốc &amp; Lưu trữ R2
                </h4>
                <div className="flex flex-wrap gap-2.5">
                  {r2Url && (
                    <a
                      href={r2Url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Tải PDF từ Cloudflare R2</span>
                    </a>
                  )}
                  {pdfUrls.map((u, idx) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Tải PDF gốc {pdfUrls.length > 1 ? `#${idx + 1}` : ""}</span>
                    </a>
                  ))}
                  {exam.source_url && (
                    <a
                      href={exam.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Trang nguồn</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Blueprints List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Đặc tả câu hỏi đã trích xuất ({blueprints.length})
                  </h4>
                </div>
                {blueprints.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-500 dark:text-slate-400">
                    Đề thi này chưa có bảng đặc tả từng câu chi tiết. Bạn vẫn có thể tải PDF gốc hoặc đồng bộ file PDF lên R2 ở mục Quản trị.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-700 rounded-lg border border-slate-200 dark:border-slate-700">
                    {blueprints.map((bp) => (
                      <div key={bp.id} className="p-3.5 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            Câu {bp.question_no} · {PART_DEFINITIONS[bp.part_code]?.shortLabel || bp.part_code}
                          </span>
                          <span>
                            {COGNITIVE_LEVEL_META[bp.cognitive_level]?.label || bp.cognitive_level}
                            {bp.points ? ` · ${bp.points.toFixed(2)}đ` : ""}
                            {bp.is_real_world ? " · Thực tế" : ""}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                          {bp.yccd_brief}
                        </p>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {bp.strand} / {bp.topic}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
