import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileSpreadsheet,
  FileUp,
  Layers,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  mammothHtmlToAzotaText,
  normalizeExternalExam,
  type CognitiveLevel,
  type MoetQuestionType,
  type NormalizedQuestionV2,
  type SupportedImportPlatform,
} from "../core/universal-exam-importer";
import {
  commitUniversalImportEdge,
  previewUniversalImportEdge,
  type PreviewImportQuestionItem,
} from "../adapters/cloudflareEdgeClient";
import { MathRenderer } from "../modules/vinatest/MathRenderer";

export interface UniversalExamImporterModalProps {
  open: boolean;
  onClose: () => void;
  uid: string | null;
  onRequireSignIn?: () => void;
  onImportedSuccess?: (summary: {
    title: string;
    examId: string | null;
    addedCount: number;
    updatedCount: number;
    skippedCount: number;
    questions: NormalizedQuestionV2[];
  }) => void;
}

const PLATFORM_LABELS: Record<SupportedImportPlatform, string> = {
  azota_docx: "Azota DOCX (Gạch chân đáp án)",
  word_markup: "Word / Văn bản chuẩn hóa",
  qti_xml: "QTI XML (1.2 / 2.1)",
  google_forms: "Google Forms JSON",
  csv_table: "Bảng CSV / Excel",
  tks_json_v2: "Toán Khai Sáng JSON v2",
};

const TYPE_SHORT_LABELS: Record<MoetQuestionType, string> = {
  mcq: "Phần I · Trắc nghiệm",
  true_false: "Phần II · Đúng/Sai",
  short_answer: "Phần III · Trả lời ngắn",
  essay: "Phần IV · Tự luận",
};

const SAMPLE_AZOTA_TEXT = `ĐỀ ÔN TẬP CHƯƠNG HÀM SỐ & OXYZ
PHẦN I. Trắc nghiệm nhiều lựa chọn
Câu 1: [NB] Cho hàm số $y = x^3 - 3x + 2$. Số điểm cực trị của hàm số là
A. 0
B. 1
<u>C. 2</u>
D. 3

PHẦN II. Trắc nghiệm đúng sai
Câu 2: [TH] Trong không gian $Oxyz$, cho mặt cầu $(S): (x-1)^2 + (y+2)^2 + z^2 = 9$.
*a) Tâm của mặt cầu là $I(1; -2; 0)$.
b) Bán kính mặt cầu bằng $9$.
*c) Điểm $A(1; 1; 0)$ nằm trên mặt cầu $(S)$.
*d) Khoảng cách từ gốc $O$ đến $I$ bằng $\\sqrt{5}$.

PHẦN III. Trả lời ngắn
Câu 3: [VD] Có bao nhiêu giá trị nguyên của $m \\in [-5; 5]$ để $y = x^3 - 3mx^2 + 3(m^2 - 1)x$ đạt cực đại tại $x = 1$?
Đáp án: 2
Lời giải: $y'(1)=0 \\Leftrightarrow m=0$ hoặc $m=2$. Thử $y''(1)=6-6m<0 \\Rightarrow m=2$.`;

export const UniversalExamImporterModal: React.FC<UniversalExamImporterModalProps> = ({
  open,
  onClose,
  uid,
  onRequireSignIn,
  onImportedSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawContent, setRawContent] = useState("");
  const [platformHint, setPlatformHint] = useState<SupportedImportPlatform | "auto">("auto");
  const [detectedPlatform, setDetectedPlatform] = useState<SupportedImportPlatform>("word_markup");
  const [title, setTitle] = useState("Bộ đề nhập đa nền tảng");
  const [grade, setGrade] = useState("12");
  const [subject, setSubject] = useState("Toán học");
  const [durationMinutes, setDurationMinutes] = useState(90);

  const [questions, setQuestions] = useState<PreviewImportQuestionItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [duplicateStrategy, setDuplicateStrategy] = useState<"skip" | "overwrite">("skip");
  const [bulkChapter, setBulkChapter] = useState("");
  const [bulkLevel, setBulkLevel] = useState<CognitiveLevel | "keep">("keep");

  const [busyMode, setBusyMode] = useState<"idle" | "parsing" | "committing">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const activeQuestion = questions[selectedIdx] || null;

  const stats = useMemo(() => {
    const dup = questions.filter((q) => q.isDuplicate).length;
    return {
      total: questions.length,
      dup,
      fresh: questions.length - dup,
    };
  }, [questions]);

  if (!open) return null;

  const runPreview = async (
    textToParse: string,
    overrideHint?: SupportedImportPlatform | "auto",
    overrideTitle?: string,
  ) => {
    const trimmed = textToParse.trim();
    if (!trimmed) {
      setErrorMsg("Vui lòng dán nội dung đề thi hoặc kéo thả tệp (.docx, .xml, .csv, .json).");
      return;
    }
    setBusyMode("parsing");
    setErrorMsg(null);
    const hint = (overrideHint ?? platformHint) === "auto" ? undefined : ((overrideHint ?? platformHint) as SupportedImportPlatform);
    const useTitle = overrideTitle ?? title;

    try {
      if (uid) {
        const res = await previewUniversalImportEdge({
          content: trimmed,
          platformHint: hint,
          title: useTitle,
          grade,
          subject,
          durationMinutes,
        });
        setDetectedPlatform(res.result.platform);
        setTitle(res.result.title || useTitle);
        setQuestions(res.result.questions);
        setWarnings(res.result.warnings);
        setSelectedIdx(0);
      } else {
        const local = normalizeExternalExam({
          content: trimmed,
          platformHint: hint,
          title: useTitle,
          grade,
          subject,
          durationMinutes,
        });
        setDetectedPlatform(local.platform);
        setTitle(local.title || useTitle);
        setQuestions(
          local.questions.map((q) => ({ ...q, isDuplicate: false, existingQuestionId: null })),
        );
        setWarnings(local.warnings);
        setSelectedIdx(0);
      }
    } catch {
      const local = normalizeExternalExam({
        content: trimmed,
        platformHint: hint,
        title: useTitle,
        grade,
        subject,
        durationMinutes,
      });
      setDetectedPlatform(local.platform);
      setTitle(local.title || useTitle);
      setQuestions(local.questions.map((q) => ({ ...q, isDuplicate: false, existingQuestionId: null })));
      setWarnings(local.warnings);
      setSelectedIdx(0);
    } finally {
      setBusyMode("idle");
    }
  };

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setBusyMode("parsing");
    const baseName = file.name.replace(/\.(docx|xml|qti|csv|tsv|json|txt|md)$/i, "");
    if (baseName) setTitle(baseName);

    try {
      let extracted = "";
      let nextHint: SupportedImportPlatform | "auto" = "auto";

      if (/\.docx$/i.test(file.name)) {
        const arrayBuffer = await file.arrayBuffer();
        const mammothModule = await import("mammoth");
        const mammothApi = mammothModule.default || mammothModule;
        const htmlResult = await mammothApi.convertToHtml({ arrayBuffer });
        extracted = mammothHtmlToAzotaText(htmlResult.value || "");
        nextHint = "azota_docx";
      } else {
        extracted = await file.text();
        if (/\.xml$/i.test(file.name)) nextHint = "qti_xml";
        else if (/\.(csv|tsv)$/i.test(file.name)) nextHint = "csv_table";
      }

      setRawContent(extracted);
      setPlatformHint(nextHint);
      await runPreview(extracted, nextHint, baseName || title);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể đọc định dạng tệp đã chọn.");
      setBusyMode("idle");
    }
  };

  const updateQuestion = (index: number, patch: Partial<PreviewImportQuestionItem>) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q)));
  };

  const applyBulkMetadata = () => {
    if (!bulkChapter.trim() && bulkLevel === "keep") return;
    setQuestions((prev) =>
      prev.map((q) => ({
        ...q,
        chapter: bulkChapter.trim() ? bulkChapter.trim() : q.chapter,
        topic: bulkChapter.trim() ? bulkChapter.trim() : q.topic,
        cognitiveLevel: bulkLevel === "keep" ? q.cognitiveLevel : bulkLevel,
      })),
    );
  };

  const handleCommit = async () => {
    if (!uid) {
      onRequireSignIn?.();
      return;
    }
    if (questions.length === 0) {
      setErrorMsg("Chưa có câu hỏi nào để lưu vào Kho chuẩn.");
      return;
    }
    setBusyMode("committing");
    setErrorMsg(null);
    try {
      const res = await commitUniversalImportEdge({
        title,
        grade,
        subject,
        durationMinutes,
        platform: detectedPlatform,
        questions,
        duplicateStrategy,
        createExamRecord: true,
      });
      onImportedSuccess?.({
        title,
        examId: res.examId,
        addedCount: res.addedCount,
        updatedCount: res.updatedCount,
        skippedCount: res.skippedCount,
        questions,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể ghi dữ liệu vào Kho chuẩn.");
    } finally {
      setBusyMode("idle");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 px-5 py-3.5">
          <div>
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Chuẩn hóa tks.library.v2 · Khử trùng lặp FNV-1a
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
              Trình Nhập Đề Đa Nền Tảng (Azota · Word · QTI · Google Forms · CSV)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Input & Dropzone Row */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFile(dropped);
              }}
              className={`lg:col-span-5 flex flex-col justify-between rounded-xl border-2 border-dashed p-4 transition ${
                isDragging
                  ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30"
                  : "border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <FileUp className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <span>Kéo thả hoặc chọn tệp đề thi</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Hỗ trợ <span className="font-mono font-bold">.docx</span> (giữ gạch chân đáp án Azota),{" "}
                  <span className="font-mono font-bold">.xml</span> (QTI),{" "}
                  <span className="font-mono font-bold">.csv</span>,{" "}
                  <span className="font-mono font-bold">.json</span> (Google Forms / TKS v2),{" "}
                  <span className="font-mono font-bold">.txt</span>.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Chọn tệp từ máy</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawContent(SAMPLE_AZOTA_TEXT);
                      setPlatformHint("azota_docx");
                      void runPreview(SAMPLE_AZOTA_TEXT, "azota_docx", "Đề mẫu Azota 3 Phần");
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    <span>Nạp mẫu Azota</span>
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".docx,.xml,.qti,.csv,.tsv,.json,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFile(f);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Tên bộ đề</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600 dark:text-slate-400">Khối</span>
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {["12", "11", "10", "9", "8", "7", "6"].map((g) => (
                        <option key={g} value={g}>
                          Lớp {g}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600 dark:text-slate-400">Phút</span>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value) || 90)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                  <ClipboardPaste className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Hoặc dán trực tiếp nội dung Word / CSV / QTI / JSON:</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={platformHint}
                    onChange={(e) => setPlatformHint(e.target.value as SupportedImportPlatform | "auto")}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <option value="auto">Tự động nhận diện định dạng</option>
                    <option value="azota_docx">Azota DOCX / Gạch chân</option>
                    <option value="word_markup">Word Markup</option>
                    <option value="qti_xml">QTI XML (LMS)</option>
                    <option value="google_forms">Google Forms JSON</option>
                    <option value="csv_table">CSV / Excel</option>
                    <option value="tks_json_v2">TKS JSON v2</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyMode !== "idle"}
                    onClick={() => void runPreview(rawContent)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-700 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800 dark:hover:bg-blue-600 disabled:opacity-50 cursor-pointer"
                  >
                    {busyMode === "parsing" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Layers className="h-3.5 w-3.5" />
                    )}
                    <span>Phân tích &amp; So trùng lặp</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={7}
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                placeholder="Dán nội dung đề thi từ Word (Câu 1: ... A. ... B. ...), file CSV, QTI XML hoặc Google Forms JSON..."
                className="w-full flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Preview Workspace (2 Columns) */}
          {questions.length > 0 && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4">
              {/* Summary Strip & Bulk Metadata Bar (unboxed text separators, no pill clutter) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                  <span className="font-extrabold text-blue-700 dark:text-blue-400">
                    {PLATFORM_LABELS[detectedPlatform]}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono tabular-nums font-bold">{stats.total} câu đã tách</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
                    {stats.fresh} câu mới
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-bold">
                    {stats.dup} câu trùng nội dung
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Gắn Chương hàng loạt..."
                    value={bulkChapter}
                    onChange={(e) => setBulkChapter(e.target.value)}
                    className="w-40 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                  />
                  <select
                    value={bulkLevel}
                    onChange={(e) => setBulkLevel(e.target.value as CognitiveLevel | "keep")}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  >
                    <option value="keep">Giữ nguyên mức độ</option>
                    <option value="NB">Tất cả: Nhận biết</option>
                    <option value="TH">Tất cả: Thông hiểu</option>
                    <option value="VD">Tất cả: Vận dụng</option>
                    <option value="VDC">Tất cả: Vận dụng cao</option>
                  </select>
                  <button
                    type="button"
                    onClick={applyBulkMetadata}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Áp dụng hàng loạt
                  </button>
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300 px-1">
                  Lưu ý nhận diện: {warnings.slice(0, 3).join(" · ")}
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-12">
                {/* Left Column: Categorized List */}
                <div className="lg:col-span-5 max-h-[380px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 rounded-xl border border-slate-200 dark:border-slate-700">
                  {questions.map((q, idx) => {
                    const isActive = idx === selectedIdx;
                    return (
                      <button
                        key={q.uid}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer ${
                          isActive
                            ? "bg-blue-50 dark:bg-blue-950/50"
                            : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                            Câu {idx + 1} · {TYPE_SHORT_LABELS[q.questionType]} · {q.cognitiveLevel}
                          </span>
                          <span
                            className={
                              q.isDuplicate
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-emerald-700 dark:text-emerald-400"
                            }
                          >
                            {q.isDuplicate ? "Trùng kho" : "Mới"}
                          </span>
                        </div>
                        <div className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {q.stem}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right Column: Live KaTeX Preview & Answer Editor */}
                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-4 space-y-3 max-h-[380px] overflow-y-auto">
                  {activeQuestion ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
                        <span className="font-extrabold text-slate-900 dark:text-slate-100">
                          Xem trước KaTeX &amp; Hiệu chỉnh Câu {selectedIdx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={activeQuestion.cognitiveLevel}
                            onChange={(e) =>
                              updateQuestion(selectedIdx, {
                                cognitiveLevel: e.target.value as CognitiveLevel,
                              })
                            }
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold"
                          >
                            <option value="NB">Nhận biết (NB)</option>
                            <option value="TH">Thông hiểu (TH)</option>
                            <option value="VD">Vận dụng (VD)</option>
                            <option value="VDC">Vận dụng cao (VDC)</option>
                          </select>
                          <input
                            type="text"
                            value={activeQuestion.chapter}
                            onChange={(e) =>
                              updateQuestion(selectedIdx, { chapter: e.target.value, topic: e.target.value })
                            }
                            placeholder="Chương..."
                            className="w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                          />
                        </div>
                      </div>

                      <div className="tks-math-scroll text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                        <MathRenderer text={activeQuestion.stem} />
                      </div>

                      {activeQuestion.questionType === "mcq" && activeQuestion.options && (
                        <div className="grid gap-1.5 sm:grid-cols-2">
                          {activeQuestion.options.map((opt) => {
                            const isAns =
                              activeQuestion.correctAnswer.trim().toUpperCase() === opt.id.toUpperCase();
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  updateQuestion(selectedIdx, {
                                    correctAnswer: opt.id,
                                    options: activeQuestion.options?.map((o) => ({
                                      ...o,
                                      isCorrect: o.id === opt.id,
                                    })),
                                  });
                                }}
                                className={`flex min-h-[44px] items-start gap-2 rounded-lg border p-2 text-left text-xs transition cursor-pointer ${
                                  isAns
                                    ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 font-bold"
                                    : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                                }`}
                              >
                                <span className="font-mono font-extrabold">{opt.id}.</span>
                                <span className="tks-math-scroll min-w-0 flex-1">
                                  <MathRenderer text={opt.text} />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {activeQuestion.questionType === "true_false" && activeQuestion.statements && (
                        <div className="space-y-1.5">
                          {activeQuestion.statements.map((stmt, sIdx) => (
                            <div
                              key={stmt.id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                            >
                              <div className="flex-1">
                                <span className="font-mono font-bold mr-1.5">{stmt.id})</span>
                                <MathRenderer text={stmt.text} />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStmts = activeQuestion.statements!.map((s, i) =>
                                    i === sIdx ? { ...s, isCorrect: !s.isCorrect } : s,
                                  );
                                  updateQuestion(selectedIdx, {
                                    statements: nextStmts,
                                    correctAnswer: nextStmts.map((s) => (s.isCorrect ? "Đ" : "S")).join("-"),
                                  });
                                }}
                                className={`rounded-lg px-2.5 py-1 font-extrabold cursor-pointer ${
                                  stmt.isCorrect
                                    ? "bg-emerald-700 text-white"
                                    : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                                }`}
                              >
                                {stmt.isCorrect ? "ĐÚNG" : "SAI"}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {(activeQuestion.questionType === "short_answer" ||
                        activeQuestion.questionType === "essay") && (
                        <label className="block space-y-1 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            Đáp án chuẩn hóa / Rubric:
                          </span>
                          <input
                            type="text"
                            value={activeQuestion.correctAnswer}
                            onChange={(e) =>
                              updateQuestion(selectedIdx, { correctAnswer: e.target.value })
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-xs font-bold"
                          />
                        </label>
                      )}

                      {activeQuestion.solutionMarkdown && (
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                          <div className="font-bold text-slate-900 dark:text-slate-100">Lời giải đính kèm:</div>
                          <MathRenderer text={activeQuestion.solutionMarkdown} />
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/90 px-5 py-3.5 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-600 dark:text-slate-400">
              Khi gặp câu trùng hash:
            </span>
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input
                type="radio"
                name="dupStrategy"
                checked={duplicateStrategy === "skip"}
                onChange={() => setDuplicateStrategy("skip")}
              />
              <span>Bỏ qua câu trùng</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input
                type="radio"
                name="dupStrategy"
                checked={duplicateStrategy === "overwrite"}
                onChange={() => setDuplicateStrategy("overwrite")}
              />
              <span>Cập nhật đè câu trùng</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={questions.length === 0 || busyMode !== "idle"}
              onClick={() => void handleCommit()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {busyMode === "committing" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                Lưu vào Kho Chuẩn ({duplicateStrategy === "skip" ? stats.fresh : stats.total} câu)
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
