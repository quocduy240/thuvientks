import React, { Suspense, useMemo, useState } from "react";
import {
  BookmarkPlus,
  Bot,
  Box,
  Flag,
  HandHelping,
  LineChart,
  ShieldAlert,
  Sparkles,
  Video,
} from "lucide-react";
import type { AiQuestionSolutionRecord } from "../../../adapters/cloudflareEdgeClient";
import {
  DEFAULT_SPATIAL_GEOMETRY_STATE,
  type SpatialSolidKind,
} from "../../../types/spatialGeometry";
import { MathRenderer, QuestionImage } from "../MathRenderer";
import type { MultipleChoiceQuestion, PracticeExecutionMode } from "../vinatest-types";
import type { AiChatMessage } from "../types/arenaUiTypes";
import { AiTutorDrawer } from "./AiTutorDrawer";
import { QuestionFormatInputs } from "./QuestionFormatInputs";

const LazyInteractiveGraphLab = React.lazy(() =>
  import("../../../components/exam/InteractiveGraphLab").then((m) => ({
    default: m.InteractiveGraphLab,
  })),
);

const LazySpatialGeometry3DCanvas = React.lazy(() =>
  import("../../../components/SpatialGeometry3DCanvas").then((m) => ({
    default: m.SpatialGeometry3DCanvas,
  })),
);

function inferSolidKind(text: string): SpatialSolidKind {
  const low = text.toLowerCase();
  if (/hình nón|khối nón/.test(low)) return "cone";
  if (/hình trụ|khối trụ/.test(low)) return "cylinder";
  if (/mặt cầu|khối cầu/.test(low)) return "sphere";
  if (/lăng trụ/.test(low)) return "prism_tri";
  if (/tứ diện/.test(low)) return "tetrahedron";
  if (/lập phương/.test(low)) return "cube";
  if (/chóp đều|s\.abcd/.test(low)) return "pyramid_square";
  return "pyramid_perp";
}

interface QuestionViewportProps {
  q: MultipleChoiceQuestion;
  idx: number;
  subjectName: string;
  isSubmitted: boolean;
  executionMode: PracticeExecutionMode;
  isFlagged: boolean;
  isFocused: boolean;
  isChecked: boolean;
  pickedMcq?: "A" | "B" | "C" | "D";
  pickedTfMap: Record<string, boolean>;
  shortAnswerVal: string;
  chatHistory: AiChatMessage[];
  isAiLoading: boolean;
  followUpValue: string;
  aiSolution?: AiQuestionSolutionRecord;
  isSolvingNow: boolean;
  solveNowError?: string;
  cardRef: (el: HTMLDivElement | null) => void;
  onFocus: () => void;
  onToggleFlag: () => void;
  onReportError: () => void;
  onSelectMcq: (optId: "A" | "B" | "C" | "D") => void;
  onSelectTf: (stmtId: string, val: boolean) => void;
  onChangeShortAnswer: (val: string) => void;
  onToggleCheck: () => void;
  onAskAi: (followUpMsg?: string) => void;
  onSolveNowWithAi: () => void;
  onChangeFollowUp: (val: string) => void;
  onSaveQuestionToVault?: (question: MultipleChoiceQuestion) => void;
  onRequestPeerHelp?: (question: MultipleChoiceQuestion) => void;
}

export const QuestionViewport: React.FC<QuestionViewportProps> = ({
  q,
  idx,
  subjectName,
  isSubmitted,
  executionMode,
  isFlagged,
  isFocused,
  isChecked,
  pickedMcq,
  pickedTfMap,
  shortAnswerVal,
  chatHistory,
  isAiLoading,
  followUpValue,
  aiSolution,
  isSolvingNow,
  solveNowError,
  cardRef,
  onFocus,
  onToggleFlag,
  onReportError,
  onSelectMcq,
  onSelectTf,
  onChangeShortAnswer,
  onToggleCheck,
  onAskAi,
  onSolveNowWithAi,
  onChangeFollowUp,
  onSaveQuestionToVault,
  onRequestPeerHelp,
}) => {
  const fmt = q.format || "mcq";
  const [showVideo, setShowVideo] = useState(false);
  const [showGraphLab, setShowGraphLab] = useState(false);
  const [showSpatial3D, setShowSpatial3D] = useState(false);
  const showExplanationNow =
    isSubmitted || (executionMode === "chill_step" && isChecked);

  const combinedText = `${q.content} ${q.chapter || ""} ${q.topic || ""} ${q.questionCategory || ""}`;
  const supportsGraphLab =
    q.subjectId === "math" &&
    /hàm số|cực trị|đồ thị|tiệm cận|parabol|f\(x\)|y\s*=|x\^3|x\^2|đồng biến|nghịch biến/i.test(
      combinedText,
    );
  const supportsSpatial3D =
    q.subjectId === "math" &&
    /hình chóp|lăng trụ|hình nón|hình trụ|mặt cầu|thiết diện|không gian|oxyz|tứ diện|lập phương/i.test(
      combinedText,
    );
  const spatialPreviewState = useMemo(
    () => ({
      ...DEFAULT_SPATIAL_GEOMETRY_STATE,
      solidKind: inferSolidKind(combinedText),
      sectionEnabled: /thiết diện|mặt cắt|cắt/.test(combinedText.toLowerCase()),
    }),
    [combinedText],
  );

  return (
    <div
      ref={cardRef}
      onClick={onFocus}
      className={`rounded-2xl border p-4 space-y-3 transition ${
        isFlagged
          ? "border-amber-400 bg-amber-50/20"
          : isFocused
            ? "border-blue-500 ring-2 ring-blue-500/20"
            : "border-slate-200 dark:border-slate-700"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 font-extrabold text-blue-800 dark:text-blue-200 font-mono">
            Câu {idx + 1}
          </span>
          <span className="font-bold text-slate-600 dark:text-slate-300">
            {fmt === "true_false"
              ? "Phần II · Đúng/Sai 4 ý (1.0đ)"
              : fmt === "short_answer"
                ? "Phần III · Trả lời ngắn"
                : "Phần I · Trắc nghiệm 4 lựa chọn"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span
            className={`rounded-md px-2 py-0.5 font-bold ${
              q.questionType === "theory"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-purple-100 text-purple-800"
            }`}
          >
            {q.questionType === "theory" ? "Lý thuyết" : "Tính toán"}
          </span>
          <button
            type="button"
            onClick={onToggleFlag}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold cursor-pointer ${
              isFlagged
                ? "bg-amber-200 text-amber-900"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Flag className="h-3 w-3" />
            <span>{isFlagged ? "Đã đánh dấu" : "Đánh dấu xem lại"}</span>
          </button>
          <button
            type="button"
            onClick={onReportError}
            className="inline-flex items-center gap-1 text-slate-400 hover:text-red-600 cursor-pointer"
          >
            <ShieldAlert className="h-3 w-3" />
            <span>{q.reportedError ? "Đã báo lỗi" : "Báo lỗi"}</span>
          </button>
        </div>
      </div>

      <div className="tks-math-prose tks-math-scroll text-sm font-semibold text-[var(--tks-text)] leading-relaxed">
        <MathRenderer text={q.content} />
      </div>

      {(q.chapter || q.topic || q.questionCategory) && (
        <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
          {q.grade && (
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold">
              {q.grade}
            </span>
          )}
          {q.chapter && (
            <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-800">
              Chương: {q.chapter}
            </span>
          )}
          {q.topic && (
            <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-800">
              Bài: {q.topic}
            </span>
          )}
          {q.questionCategory && (
            <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
              Dạng toán: {q.questionCategory}
            </span>
          )}
        </div>
      )}

      <QuestionImage
        src={q.imageUrl}
        alt={`Hình minh họa câu ${idx + 1} - ${q.topic || subjectName}`}
      />

      <QuestionFormatInputs
        q={q}
        isSubmitted={isSubmitted}
        showExplanationNow={showExplanationNow}
        pickedMcq={pickedMcq}
        pickedTfMap={pickedTfMap}
        shortAnswerVal={shortAnswerVal}
        onSelectMcq={onSelectMcq}
        onSelectTf={onSelectTf}
        onChangeShortAnswer={onChangeShortAnswer}
      />

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onSaveQuestionToVault && (
          <button
            type="button"
            onClick={() => onSaveQuestionToVault(q)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 text-xs font-bold text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 focus-visible:outline-2 focus-visible:outline-blue-600 cursor-pointer"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Lưu vào Thư viện</span>
          </button>
        )}
        {onRequestPeerHelp && (
          <button
            type="button"
            onClick={() => onRequestPeerHelp(q)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 focus-visible:outline-2 focus-visible:outline-emerald-600 cursor-pointer"
          >
            <HandHelping className="h-3.5 w-3.5" />
            <span>Nhờ Bạn giỏi / Thầy</span>
          </button>
        )}
        <button
          type="button"
          disabled={isAiLoading}
          onClick={() => onAskAi()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer"
        >
          <Bot className="h-3.5 w-3.5" />
          <span>{isAiLoading ? "Gia sư AI đang phân tích..." : "Hỏi Gia sư AI giải thích sâu hơn"}</span>
        </button>
        {(isSubmitted || executionMode === "chill_step") && (
          <button
            type="button"
            disabled={isSolvingNow}
            onClick={onSolveNowWithAi}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-1.5 text-xs font-extrabold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {isSolvingNow
                ? "Đang giải chi tiết..."
                : aiSolution
                  ? "Cập nhật lời giải AI"
                  : "Giải ngay bằng AI"}
            </span>
          </button>
        )}
        {executionMode === "chill_step" && !isSubmitted && (
          <button
            type="button"
            onClick={onToggleCheck}
            className="min-h-[40px] rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600 cursor-pointer"
          >
            {isChecked ? "Ẩn lời giải câu này" : "Check đáp án & Xem giải thích 4 bước"}
          </button>
        )}
        {supportsGraphLab && (
          <button
            type="button"
            onClick={() => setShowGraphLab((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
              showGraphLab
                ? "border-blue-600 bg-blue-700 text-white"
                : "border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 hover:bg-blue-100"
            }`}
          >
            <LineChart className="h-3.5 w-3.5" />
            <span>{showGraphLab ? "Ẩn Đồ thị tham số" : "Đồ thị tham số động"}</span>
          </button>
        )}
        {supportsSpatial3D && (
          <button
            type="button"
            onClick={() => setShowSpatial3D((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
              showSpatial3D
                ? "border-sky-600 bg-sky-700 text-white"
                : "border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 hover:bg-sky-100"
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            <span>{showSpatial3D ? "Ẩn Mô phỏng 3D" : "Mô phỏng 3D & Mặt cắt"}</span>
          </button>
        )}
        {q.r2VideoKey && (
          <button
            type="button"
            onClick={() => setShowVideo((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-1.5 text-xs font-extrabold text-rose-800 dark:text-rose-200 hover:bg-rose-100 cursor-pointer"
          >
            <Video className="h-3.5 w-3.5" />
            <span>{showVideo ? "Ẩn Video Giải Nhanh 60s" : "Xem Video Giải Nhanh 60s"}</span>
          </button>
        )}
      </div>

      {showGraphLab && (
        <Suspense
          fallback={
            <div className="rounded-xl border border-[var(--tks-border)] p-4 text-xs text-[var(--tks-text-muted)]">
              Đang tải phòng thí nghiệm đồ thị Mafs...
            </div>
          }
        >
          <LazyInteractiveGraphLab
            defaultFamily={
              /tiệm cận|phân thức|\//.test(combinedText.toLowerCase())
                ? "rational"
                : /parabol|bậc hai/.test(combinedText.toLowerCase())
                  ? "quadratic"
                  : "cubic"
            }
            caption={q.topic || q.chapter || "Khảo sát đồ thị hàm số"}
          />
        </Suspense>
      )}

      {showSpatial3D && (
        <Suspense
          fallback={
            <div className="rounded-xl border border-[var(--tks-border)] p-4 text-xs text-[var(--tks-text-muted)]">
              Đang khởi tạo mô hình 3D WebGL...
            </div>
          }
        >
          <LazySpatialGeometry3DCanvas state={spatialPreviewState} height={320} />
        </Suspense>
      )}

      {showVideo && q.r2VideoKey && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-slate-950 p-2 space-y-1.5">
          <div className="flex items-center justify-between px-1 text-[11px] font-bold text-rose-200">
            <span>Video Giải Nhanh 60s (Cloudflare R2 Edge)</span>
            <span className="font-mono text-[10px] text-slate-400">
              {q.r2VideoKey.replace(/^\/+/, "")}
            </span>
          </div>
          <video
            controls
            playsInline
            preload="metadata"
            src={`/api/files/${q.r2VideoKey.replace(/^\/+/, "")}`}
            className="w-full max-h-[340px] rounded-lg bg-black"
          />
        </div>
      )}

      {solveNowError && (
        <div className="text-xs font-semibold text-red-700 dark:text-red-400">{solveNowError}</div>
      )}

      {showExplanationNow && aiSolution && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/25 p-3.5 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-indigo-900 dark:text-indigo-200">
            <span>Kho Lời Giải Chi Tiết AI (On-Demand Cache)</span>
            <span className="font-mono text-[11px]">
              Đáp án AI: {aiSolution.aiAnswerKey} · {aiSolution.modelUsed}
            </span>
          </div>
          <div className="text-slate-800 dark:text-slate-200 leading-relaxed">
            <MathRenderer text={aiSolution.solutionMarkdown} />
          </div>
        </div>
      )}

      {showExplanationNow && (
        <div className="mt-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 text-xs space-y-2.5">
          <div className="border-b border-emerald-200 dark:border-emerald-800 pb-2 font-extrabold text-emerald-950 dark:text-emerald-200">
            Lời giải tư duy 4 bước Toán Khai Sáng
          </div>
          {q.structuredExplanation ? (
            <div className="space-y-2 text-slate-800 dark:text-slate-200 leading-relaxed">
              <div>
                <strong>1. Thông tin đề bài cho:</strong> <MathRenderer text={q.structuredExplanation.givenInfo} />
              </div>
              <div>
                <strong>2. Hiểu câu hỏi &amp; Nhận diện dạng toán:</strong> <MathRenderer text={q.structuredExplanation.conceptHint} />
              </div>
              <div>
                <strong>3. Hướng dẫn cách làm từng bước:</strong>
                <div className="mt-1"><MathRenderer text={q.structuredExplanation.stepByStep} /></div>
              </div>
              {q.structuredExplanation.commonTrap && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-100/70 dark:bg-amber-950/40 p-2.5 text-amber-950 dark:text-amber-200">
                  <strong>4. Bẫy phòng thi cần tránh:</strong> <MathRenderer text={q.structuredExplanation.commonTrap} />
                </div>
              )}
            </div>
          ) : (
            <div className="text-slate-700 dark:text-slate-200 leading-relaxed">
              <MathRenderer
                text={q.explanation}
                fallbackText={`Đáp án chuẩn: ${q.correctOptionId || q.shortAnswerValue || "Xem bảng mệnh đề"}. Bấm "Hỏi Gia sư AI giải thích sâu hơn" để AI hướng dẫn chi tiết từng bước theo dạng toán ${q.questionCategory || q.topic || "này"}.`}
              />
            </div>
          )}
        </div>
      )}

      <AiTutorDrawer
        question={q}
        chatHistory={chatHistory}
        isAiLoading={isAiLoading}
        followUpValue={followUpValue}
        onChangeFollowUp={onChangeFollowUp}
        onSubmitFollowUp={(msg) => onAskAi(msg)}
      />
    </div>
  );
};
