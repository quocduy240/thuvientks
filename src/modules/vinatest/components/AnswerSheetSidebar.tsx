import React from "react";
import { Keyboard } from "lucide-react";
import type { MultipleChoiceQuestion } from "../vinatest-types";

interface AnswerSheetSidebarProps {
  activeQuestions: MultipleChoiceQuestion[];
  focusedQuestionIdx: number;
  flaggedQuestionIds: Record<string, boolean>;
  isSubmitted: boolean;
  isQuestionAnswered: (q: MultipleChoiceQuestion) => boolean;
  onScrollToQuestion: (idx: number) => void;
  onSubmitSession: () => void;
  onRestartSession: () => void;
}

export const AnswerSheetSidebar: React.FC<AnswerSheetSidebarProps> = ({
  activeQuestions,
  focusedQuestionIdx,
  flaggedQuestionIds,
  isSubmitted,
  isQuestionAnswered,
  onScrollToQuestion,
  onSubmitSession,
  onRestartSession,
}) => {
  return (
    <aside className="lg:col-span-3 lg:sticky lg:top-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
        <span className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-100">
          Bảng câu hỏi
        </span>
        <span className="text-xs font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
          {activeQuestions.filter((item) => isQuestionAnswered(item)).length}/
          {activeQuestions.length} đã làm
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {activeQuestions.map((item, idx) => {
          const answered = isQuestionAnswered(item);
          const flagged = Boolean(flaggedQuestionIds[item.id]);
          const isFocused = focusedQuestionIdx === idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onScrollToQuestion(idx)}
              className={`relative min-h-[38px] rounded-lg border text-xs font-extrabold font-mono tabular-nums transition cursor-pointer ${
                answered
                  ? "border-emerald-500 bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100"
                  : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-400"
              } ${isFocused ? "ring-2 ring-blue-600" : ""}`}
            >
              {idx + 1}
              {flagged && (
                <span
                  title="Đã đánh dấu xem lại"
                  className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 border border-white"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" /> Đã làm
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Xem lại
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-blue-600" /> Đang chọn
        </span>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
        <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
          <Keyboard className="h-3.5 w-3.5 text-blue-600" />
          <span>Phím tắt làm bài nhanh</span>
        </div>
        <div>• Phím 1–4: Chọn nhanh A–D</div>
        <div>• Mũi tên ← / →: Chuyển câu</div>
        <div>• Phím M: Đánh dấu xem lại</div>
      </div>

      {!isSubmitted ? (
        <button
          type="button"
          onClick={onSubmitSession}
          className="w-full min-h-[44px] rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
        >
          Nộp bài &amp; Chấm điểm
        </button>
      ) : (
        <button
          type="button"
          onClick={onRestartSession}
          className="w-full min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
        >
          Làm đề mới
        </button>
      )}
    </aside>
  );
};
