import React from "react";
import { Bot, Send } from "lucide-react";
import { VisualSolverStage } from "../../../components/VisualSolverStage";
import { MathRenderer } from "../MathRenderer";
import type { MultipleChoiceQuestion } from "../vinatest-types";
import type { AiChatMessage } from "../types/arenaUiTypes";

interface AiTutorDrawerProps {
  question: MultipleChoiceQuestion;
  chatHistory: AiChatMessage[];
  isAiLoading: boolean;
  followUpValue: string;
  onChangeFollowUp: (val: string) => void;
  onSubmitFollowUp: (msg: string) => void;
}

export const AiTutorDrawer: React.FC<AiTutorDrawerProps> = ({
  chatHistory,
  isAiLoading,
  followUpValue,
  onChangeFollowUp,
  onSubmitFollowUp,
}) => {
  if (chatHistory.length === 0 && !isAiLoading) return null;

  return (
    <div
      aria-live="polite"
      className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5 text-xs space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 font-extrabold text-indigo-950 dark:text-indigo-200">
        <span className="inline-flex items-center gap-1.5">
          <Bot className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>Gia sư AI Socratic &amp; Giải Trực Quan 3D/2D</span>
        </span>
        {isAiLoading && (
          <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
            Đang dựng mô hình &amp; gợi mở...
          </span>
        )}
      </div>
      <div className="space-y-2">
        {chatHistory.map((msg, mIdx) => (
          <div
            key={mIdx}
            className={`rounded-lg p-2.5 leading-relaxed ${
              msg.role === "user"
                ? "bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-slate-100 font-semibold"
                : "bg-indigo-100/70 dark:bg-slate-800/90 text-indigo-950 dark:text-slate-100"
            }`}
          >
            <span className="font-bold mr-1">
              {msg.role === "user" ? "Bạn:" : "Gia sư AI:"}
            </span>
            <MathRenderer text={msg.text} />
            {msg.role === "assistant" && msg.visual && (
              <VisualSolverStage visual={msg.visual} />
            )}
          </div>
        ))}
        {isAiLoading &&
          !(
            chatHistory.length > 0 &&
            chatHistory[chatHistory.length - 1]?.role === "assistant"
          ) && (
            <div className="rounded-lg bg-indigo-100/70 dark:bg-slate-800/80 p-2.5 text-indigo-800 dark:text-indigo-200 font-semibold animate-pulse">
              Gia sư AI đang phân tích dữ kiện bài toán...
            </div>
          )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const msg = followUpValue.trim();
          if (!msg || isAiLoading) return;
          onSubmitFollowUp(msg);
        }}
        className="flex gap-2 pt-1"
      >
        <input
          value={followUpValue}
          onChange={(e) => onChangeFollowUp(e.target.value)}
          placeholder="Hỏi tiếp Gia sư AI (VD: Em chưa hiểu bước 2, hoặc Cho em xem kết quả cuối)..."
          className="flex-1 rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isAiLoading}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Send className="h-3 w-3" />
          <span>Hỏi tiếp</span>
        </button>
      </form>
    </div>
  );
};
