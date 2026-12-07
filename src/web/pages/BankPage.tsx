import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Search } from "lucide-react";
import {
  COGNITIVE_LEVEL_META,
  EXAM_PERIODS,
  GRADE_LEVELS,
  MATH_STRAND_META,
  PART_DEFINITIONS,
} from "../../shared/constants";
import type { ExamRecord, QuestionBlueprint } from "../../shared/types";
import { fetchBlueprints, fetchExams } from "../cv7991ApiClient";
import { ExamDrawer } from "../components/ExamDrawer";

type BankSubMode = "exams" | "blueprints";

function parsePartSummary(partCountsJson: string): string {
  try {
    const obj = JSON.parse(partCountsJson) as Record<string, number>;
    const parts: string[] = [];
    if (obj.PART_1_MCQ) parts.push(`PI: ${obj.PART_1_MCQ}`);
    if (obj.PART_2_TF) parts.push(`PII: ${obj.PART_2_TF}`);
    if (obj.PART_3_SHORT) parts.push(`PIII: ${obj.PART_3_SHORT}`);
    if (obj.PART_4_ESSAY) parts.push(`PIV: ${obj.PART_4_ESSAY}`);
    return parts.length > 0 ? parts.join(" · ") : "Chưa tách phần";
  } catch {
    return "Chưa tách phần";
  }
}

export const BankPage: React.FC = () => {
  const [subMode, setSubMode] = useState<BankSubMode>("exams");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [grade, setGrade] = useState("");
  const [period, setPeriod] = useState("");
  const [onlyCv7991, setOnlyCv7991] = useState(false);

  // Blueprint filters
  const [partCode, setPartCode] = useState("");
  const [strand, setStrand] = useState("");
  const [cognitiveLevel, setCognitiveLevel] = useState("");
  const [onlyRealWorld, setOnlyRealWorld] = useState(false);

  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [blueprints, setBlueprints] = useState<Array<QuestionBlueprint & { exam_title?: string }>>([]);
  const [total, setTotal] = useState(0);
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null);

  const limit = 15;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (subMode === "exams") {
        const res = await fetchExams({
          grade,
          period,
          has_cv7991: onlyCv7991 ? "1" : "",
          q: searchQuery,
          page,
          limit,
        });
        setExams(res.items);
        setTotal(res.total);
      } else {
        const res = await fetchBlueprints({
          grade,
          part_code: partCode,
          strand,
          cognitive_level: cognitiveLevel,
          is_real_world: onlyRealWorld ? "1" : "",
          q: searchQuery,
          page,
          limit,
        });
        setBlueprints(res.items);
        setTotal(res.total);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu kho đề.");
    } finally {
      setLoading(false);
    }
  }, [
    subMode,
    grade,
    period,
    onlyCv7991,
    partCode,
    strand,
    cognitiveLevel,
    onlyRealWorld,
    searchQuery,
    page,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const resetFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setGrade("");
    setPeriod("");
    setOnlyCv7991(false);
    setPartCode("");
    setStrand("");
    setCognitiveLevel("");
    setOnlyRealWorld(false);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Filter & Search Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 self-start">
            <button
              type="button"
              onClick={() => {
                setSubMode("exams");
                setPage(1);
              }}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subMode === "exams"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              Danh mục Đề thi
            </button>
            <button
              type="button"
              onClick={() => {
                setSubMode("blueprints");
                setPage(1);
              }}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subMode === "blueprints"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              Tìm kiếm Đặc tả FTS5
            </button>
          </div>

          <form onSubmit={handleSubmitSearch} className="flex flex-1 max-w-xl gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  subMode === "exams"
                    ? "Tìm tên đề thi, trường, sở GD&ĐT..."
                    : "Tìm theo YCCĐ (VD: tối ưu, tích phân, Oxyz, xác suất)..."
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tìm kiếm
            </button>
          </form>
        </div>

        {/* Taxonomy Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <select
            aria-label="Lọc theo khối lớp"
            value={grade}
            onChange={(e) => {
              setGrade(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="">Tất cả khối lớp</option>
            {GRADE_LEVELS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>

          {subMode === "exams" ? (
            <>
              <select
                aria-label="Lọc theo kỳ thi"
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">Tất cả kỳ thi</option>
                {EXAM_PERIODS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyCv7991}
                  onChange={(e) => {
                    setOnlyCv7991(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600"
                />
                <span>Chỉ hiện đề có đặc tả CV 7991</span>
              </label>
            </>
          ) : (
            <>
              <select
                aria-label="Lọc theo dạng thức phần"
                value={partCode}
                onChange={(e) => {
                  setPartCode(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">Tất cả dạng thức (Phần I–IV)</option>
                {Object.values(PART_DEFINITIONS).map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo mạch kiến thức"
                value={strand}
                onChange={(e) => {
                  setStrand(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">Tất cả mạch kiến thức</option>
                {Object.values(MATH_STRAND_META).map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo mức độ nhận thức"
                value={cognitiveLevel}
                onChange={(e) => {
                  setCognitiveLevel(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">Tất cả mức độ</option>
                {Object.values(COGNITIVE_LEVEL_META).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyRealWorld}
                  onChange={(e) => {
                    setOnlyRealWorld(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600"
                />
                <span>Bài toán thực tế</span>
              </label>
            </>
          )}

          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Results Table / List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-700 px-5 py-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold">
            {subMode === "exams" ? "Kết quả Kho Đề thi" : "Kết quả Ngân hàng Đặc tả YCCĐ"}
          </span>
          <span className="font-mono tabular-nums">
            Tổng: {total.toLocaleString("vi-VN")} bản ghi · Trang {page}/{totalPages}
          </span>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4, 5].map((k) => (
              <div
                key={k}
                className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : subMode === "exams" ? (
          exams.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Không tìm thấy đề thi nào khớp bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Xóa bộ lọc để xem toàn bộ kho
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-700">
              {exams.map((exam) => (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => setSelectedExamId(exam.id)}
                  className="w-full px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {exam.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>#{exam.id}</span>
                      <span>·</span>
                      <span>{exam.grade}</span>
                      <span>·</span>
                      <span>{exam.exam_period}</span>
                      <span>·</span>
                      <span>{exam.published_at}</span>
                      <span>·</span>
                      <span>{parsePartSummary(exam.part_counts_json)}</span>
                      {exam.has_cv7991_structure === 1 && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            Chuẩn CV 7991
                          </span>
                        </>
                      )}
                      {exam.r2_object_key && (
                        <>
                          <span>·</span>
                          <span className="text-sky-700 dark:text-sky-400 font-semibold">
                            Đã lưu R2
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 shrink-0 whitespace-nowrap">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Xem cấu trúc &amp; PDF</span>
                  </span>
                </button>
              ))}
            </div>
          )
        ) : blueprints.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Không tìm thấy đặc tả câu hỏi nào khớp truy vấn.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {blueprints.map((bp) => (
              <div
                key={bp.id}
                className="px-5 py-4 space-y-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>
                    Đặc tả #{bp.id} · {bp.grade} · {PART_DEFINITIONS[bp.part_code]?.shortLabel || bp.part_code} ·{" "}
                    {COGNITIVE_LEVEL_META[bp.cognitive_level]?.label || bp.cognitive_level}
                    {bp.is_real_world === 1 ? " · Thực tế" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedExamId(bp.exam_id)}
                    className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Mở đề gốc #{bp.exam_id}
                  </button>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  {bp.yccd_brief}
                </p>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {bp.strand} / {bp.topic}
                  {bp.exam_title ? ` · ${bp.exam_title}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {total > limit && (
          <div className="border-t border-slate-200 dark:border-slate-700 px-5 py-3 flex items-center justify-between">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Trang trước</span>
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <span>Trang sau</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <ExamDrawer examId={selectedExamId} onClose={() => setSelectedExamId(null)} />
    </div>
  );
};
