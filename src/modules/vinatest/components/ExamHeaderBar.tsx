import React from "react";
import {
  Calculator,
  FileDown,
  FileText,
  NotebookPen,
} from "lucide-react";
import {
  downloadExamAsWordFile,
  openExamPrintablePdfWindow,
} from "../vinatest-importer";
import type {
  ExamSubject,
  ExamTrack,
  MultipleChoiceQuestion,
  PracticeExecutionMode,
} from "../vinatest-types";
import { formatTimer } from "../types/arenaUiTypes";

interface ExamHeaderBarProps {
  currentTrack: ExamTrack;
  currentSubject: ExamSubject;
  executionMode: PracticeExecutionMode;
  selectedMode: "overview" | "topic" | "mock_exam" | "pvp_battle";
  sessionTitle: string;
  remainingSeconds: number;
  activeQuestions: MultipleChoiceQuestion[];
  showCalculator: boolean;
  showWhiteboard: boolean;
  onToggleCalculator: () => void;
  onToggleWhiteboard: () => void;
  onExitExam: () => void;
}

export const ExamHeaderBar: React.FC<ExamHeaderBarProps> = ({
  currentTrack,
  currentSubject,
  executionMode,
  selectedMode,
  sessionTitle,
  remainingSeconds,
  activeQuestions,
  showCalculator,
  showWhiteboard,
  onToggleCalculator,
  onToggleWhiteboard,
  onExitExam,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold uppercase text-blue-700 dark:text-blue-400">
            {currentTrack.title} · Môn {currentSubject.name}
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold font-mono tabular-nums ${
              executionMode === "chill_step"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                : executionMode === "serious_timed"
                  ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200"
                  : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
            }`}
          >
            {executionMode === "chill_step"
              ? "Vừa học vừa chill (Check từng câu)"
              : executionMode === "serious_timed"
                ? `Học thi nghiêm túc · ${formatTimer(remainingSeconds)}`
                : `Thách đấu 5 câu · ${formatTimer(remainingSeconds)}`}
          </span>
        </div>
        <h3 className="mt-1 text-base md:text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {sessionTitle ||
            (selectedMode === "pvp_battle"
              ? `Phòng Thách đấu nhận sao (${activeQuestions.length} câu)`
              : selectedMode === "mock_exam"
                ? `Đề Thi thử THPT chuẩn Ma trận 3 Phần (${activeQuestions.length} câu)`
                : `Luyện tập theo chuyên đề (${activeQuestions.length} câu)`)}
        </h3>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            downloadExamAsWordFile(sessionTitle || `Đề ${currentSubject.name}`, activeQuestions, true)
          }
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Tải Word</span>
        </button>
        <button
          type="button"
          onClick={() =>
            openExamPrintablePdfWindow(sessionTitle || `Đề ${currentSubject.name}`, activeQuestions, true)
          }
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span>In PDF</span>
        </button>
        <button
          type="button"
          onClick={onToggleCalculator}
          className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
            showCalculator
              ? "border-blue-600 bg-blue-50 text-blue-800"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400"
          }`}
        >
          <Calculator className="h-3.5 w-3.5" />
          <span>Máy tính Khoa học</span>
        </button>
        <button
          type="button"
          onClick={onToggleWhiteboard}
          className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
            showWhiteboard
              ? "border-indigo-600 bg-indigo-50 text-indigo-900"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400"
          }`}
        >
          <NotebookPen className="h-3.5 w-3.5" />
          <span>Bảng Vẽ &amp; Nháp</span>
        </button>
        <button
          type="button"
          onClick={onExitExam}
          className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          ← Thoát phòng thi
        </button>
      </div>
    </div>
  );
};
