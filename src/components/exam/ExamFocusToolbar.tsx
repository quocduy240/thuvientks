import React from "react";
import { BookOpen, Clock, Eye, EyeOff, NotebookPen } from "lucide-react";
import { useMathScale } from "../ThemeAndPwaControls";

interface ExamFocusToolbarProps {
  isZenMode: boolean;
  onToggleZenMode: () => void;
  isScratchpadOpen: boolean;
  onToggleScratchpad: () => void;
  remainingSeconds?: number;
  showTimer?: boolean;
  isPaperTheme?: boolean;
  onTogglePaperTheme?: () => void;
  statusNote?: string;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export const ExamFocusToolbar: React.FC<ExamFocusToolbarProps> = ({
  isZenMode,
  onToggleZenMode,
  isScratchpadOpen,
  onToggleScratchpad,
  remainingSeconds = 0,
  showTimer = false,
  isPaperTheme = false,
  onTogglePaperTheme,
  statusNote,
}) => {
  const { mathScale, decreaseMathScale, increaseMathScale, resetMathScale } = useMathScale();
  const scalePct = Math.round(mathScale * 100);

  return (
    <div
      role="toolbar"
      aria-label="Thanh công cụ tập trung làm bài Toán"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--tks-border)] bg-[var(--tks-surface-muted)] px-3 py-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleZenMode}
          aria-pressed={isZenMode}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
            isZenMode
              ? "border-blue-600 bg-blue-700 text-white"
              : "border-[var(--tks-border)] bg-[var(--tks-surface)] text-[var(--tks-text)] hover:border-blue-500"
          }`}
        >
          {isZenMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{isZenMode ? "Thoát Tập trung (Zen)" : "Chế độ Tập trung"}</span>
        </button>

        {onTogglePaperTheme && (
          <button
            type="button"
            onClick={onTogglePaperTheme}
            aria-pressed={isPaperTheme}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
              isPaperTheme
                ? "border-amber-600 bg-amber-100/80 text-amber-950"
                : "border-[var(--tks-border)] bg-[var(--tks-surface)] text-[var(--tks-text)] hover:border-amber-500"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
            <span>Giấy ô ly</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleScratchpad}
          aria-pressed={isScratchpadOpen}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
            isScratchpadOpen
              ? "border-indigo-600 bg-indigo-700 text-white"
              : "border-[var(--tks-border)] bg-[var(--tks-surface)] text-[var(--tks-text)] hover:border-indigo-500"
          }`}
        >
          <NotebookPen className="h-3.5 w-3.5" />
          <span>Bảng Nháp Tay</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {statusNote && (
          <span className="hidden md:inline text-[11px] font-medium text-[var(--tks-text-muted)]">
            {statusNote}
          </span>
        )}

        <div
          className="inline-flex items-center rounded-lg border border-[var(--tks-border)] bg-[var(--tks-surface)] p-0.5"
          role="group"
          aria-label="Điều chỉnh kích thước công thức Toán"
        >
          <button
            type="button"
            onClick={decreaseMathScale}
            disabled={mathScale <= 0.85}
            title="Thu nhỏ công thức Toán"
            className="min-h-[34px] min-w-[34px] rounded-md px-2 font-mono font-extrabold text-[var(--tks-text)] hover:bg-[var(--tks-surface-muted)] disabled:opacity-40 cursor-pointer"
          >
            A-
          </button>
          <button
            type="button"
            onClick={resetMathScale}
            title="Đặt lại cỡ chữ công thức 100%"
            className="min-h-[34px] px-2 font-mono text-[11px] font-bold tabular-nums text-[var(--tks-text-muted)] hover:text-[var(--tks-text)] cursor-pointer"
          >
            {scalePct}%
          </button>
          <button
            type="button"
            onClick={increaseMathScale}
            disabled={mathScale >= 1.25}
            title="Phóng to công thức Toán"
            className="min-h-[34px] min-w-[34px] rounded-md px-2 font-mono font-extrabold text-[var(--tks-text)] hover:bg-[var(--tks-surface-muted)] disabled:opacity-40 cursor-pointer"
          >
            A+
          </button>
        </div>

        {showTimer && (
          <div
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 font-mono text-xs font-extrabold tabular-nums whitespace-nowrap ${
              remainingSeconds <= 180
                ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                : "border-[var(--tks-border)] bg-[var(--tks-surface)] text-[var(--tks-text)]"
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            <span>{formatClock(remainingSeconds)}</span>
          </div>
        )}
      </div>
    </div>
  );
};
