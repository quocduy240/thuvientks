import React, { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Compass, Flame, Loader2, Sparkles, Users } from "lucide-react";
import { generateZpd15mDrillEdge } from "../../adapters/cloudflareEdgeClient";
import type {
  ExamAttemptRecord,
  MultipleChoiceQuestion,
  PersonalVaultItemDoc,
} from "../../modules/vinatest/vinatest-types";
import type { ThemeMode } from "../ThemeAndPwaControls";

interface MathHubHeroBentoProps {
  uid: string | null;
  displayName: string;
  theme: ThemeMode;
  summaryStars: number;
  summaryXp: number;
  summaryStreak: number;
  summaryGoalScore: number;
  dailyGoalTarget: number;
  todayQuestionsDone: number;
  dailyProgressPct: number;
  enrolledClassCount: number;
  history: ExamAttemptRecord[];
  vaultItems: PersonalVaultItemDoc[];
  localQuestionPool: MultipleChoiceQuestion[];
  onTogglePaperMode: () => void;
  onLaunchDemoExam: () => void;
  onStartZpd15mDrill?: (title: string, questions: MultipleChoiceQuestion[]) => void;
  onOpenCatalog: () => void;
  onOpenClassrooms: () => void;
}

interface TopicProgressMetric {
  id: string;
  label: string;
  pct: number;
  statusLabel: string;
  barClass: string;
}

function computeTopicProgress(
  history: ExamAttemptRecord[],
  vaultItems: PersonalVaultItemDoc[],
): TopicProgressMetric[] {
  const topics = [
    {
      id: "ham-so",
      label: "Hàm số & Đạo hàm",
      keywords: ["hàm số", "đạo hàm", "cực trị", "tiệm cận", "đồng biến", "tích phân"],
      barClass: "bg-blue-600 dark:bg-blue-400",
    },
    {
      id: "oxyz",
      label: "Hình học Oxyz",
      keywords: ["oxyz", "không gian", "mặt phẳng", "mặt cầu", "hình chóp", "lăng trụ", "vec"],
      barClass: "bg-indigo-600 dark:bg-indigo-400",
    },
    {
      id: "xac-suat",
      label: "Xác suất & Tổ hợp",
      keywords: ["xác suất", "tổ hợp", "chỉnh hợp", "hoán vị", "biến cố", "thống kê"],
      barClass: "bg-emerald-600 dark:bg-emerald-400",
    },
  ];

  return topics.map((t) => {
    const matchedHistory = history.filter((h) => {
      const hay = `${h.mode || ""} ${h.subjectId || ""}`.toLowerCase();
      return t.keywords.some((kw) => hay.includes(kw));
    });
    const matchedVault = vaultItems.filter((v) => {
      const hay = `${v.title || ""} ${v.note || ""}`.toLowerCase();
      return t.keywords.some((kw) => hay.includes(kw));
    });

    const masteredVault = matchedVault.filter((v) => v.mastered).length;
    const baseScore =
      matchedHistory.length > 0
        ? Math.round(
            (matchedHistory.reduce((acc, item) => acc + (item.teacherScore10 ?? item.score10 ?? 6), 0) /
              matchedHistory.length) *
              10,
          )
        : history.length > 0
          ? Math.min(82, Math.round(40 + history.length * 6))
          : 0;

    const vaultBoost = matchedVault.length > 0 ? Math.round((masteredVault / matchedVault.length) * 20) : 0;
    const pct = Math.max(0, Math.min(100, baseScore + vaultBoost));

    return {
      id: t.id,
      label: t.label,
      pct,
      statusLabel: pct === 0 ? "Chưa luyện" : pct >= 75 ? "Đạt chuẩn" : "Cần củng cố",
      barClass: t.barClass,
    };
  });
}

export const MathHubHeroBento: React.FC<MathHubHeroBentoProps> = ({
  uid,
  displayName,
  theme,
  summaryStars,
  summaryXp,
  summaryStreak,
  summaryGoalScore,
  dailyGoalTarget,
  todayQuestionsDone,
  dailyProgressPct,
  enrolledClassCount,
  history,
  vaultItems,
  localQuestionPool,
  onTogglePaperMode,
  onLaunchDemoExam,
  onStartZpd15mDrill,
  onOpenCatalog,
  onOpenClassrooms,
}) => {
  const [zpdLoading, setZpdLoading] = useState(false);
  const [zpdError, setZpdError] = useState<string | null>(null);

  const topicMetrics = useMemo(
    () => computeTopicProgress(history, vaultItems),
    [history, vaultItems],
  );

  const isPaperActive = theme === "paper";

  const handleLaunchZpd15m = async () => {
    setZpdLoading(true);
    setZpdError(null);
    try {
      const res = await generateZpd15mDrillEdge({
        uid: uid || undefined,
        subjectCode: "math",
        targetCount: 8,
      });
      if (res.questions && res.questions.length > 0 && onStartZpd15mDrill) {
        onStartZpd15mDrill("Vá lỗ hổng ZPD · Đề rèn 15 phút", res.questions);
        return;
      }
    } catch {
      // Fallback to local curated 15m set below
    } finally {
      setZpdLoading(false);
    }

    const fallbackPool = localQuestionPool
      .filter((q) => q.content && q.content.length > 15 && (q.difficulty === "nhan_biet" || q.difficulty === "thong_hieu"))
      .slice(0, 8);
    const chosen =
      fallbackPool.length >= 4
        ? fallbackPool
        : localQuestionPool.filter((q) => q.content && q.content.length > 15).slice(0, 8);

    if (chosen.length > 0 && onStartZpd15mDrill) {
      onStartZpd15mDrill("Vá lỗ hổng ZPD · Đề rèn 15 phút", chosen);
      return;
    }

    setZpdError("Chưa đủ câu hỏi ZPD ngoại tuyến — chuyển sang Đề Minh Họa.");
    onLaunchDemoExam();
  };

  return (
    <section
      aria-label="Không gian khởi động học Toán"
      className="grid gap-5 lg:grid-cols-12 items-stretch"
    >
      {/* Left 8 Columns: Math Notebook Hero */}
      <div className="lg:col-span-8 math-notebook-bg rounded-2xl border border-[var(--tks-border)] p-6 md:p-7 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--tks-text-muted)]">
            <span className="font-bold text-[var(--tks-accent)]">Kho Đề Minh Họa &amp; Luyện Thi Toán</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Mục tiêu {summaryGoalScore}/10</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Chuỗi {summaryStreak} ngày</span>
          </div>

          <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--tks-text)] leading-tight text-balance">
            Chào {displayName}, giữ nhịp giải Toán 15 phút mỗi ngày
          </h1>

          <p className="max-w-2xl text-sm text-[var(--tks-text-muted)] leading-relaxed">
            Làm đề trên nền giấy vở dịu mắt, xoay trực quan hình học 3D, kéo tham số đồ thị hàm số và vá ngay các dạng toán hay nhầm theo vùng phát triển gần (ZPD).
          </p>

          <div className="max-w-xl space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[var(--tks-text)]">Tiến độ mục tiêu hôm nay</span>
              <span className="font-mono tabular-nums text-[var(--tks-accent)]">
                {todayQuestionsDone}/{dailyGoalTarget} câu ({dailyProgressPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-700 dark:bg-blue-400 transition-all"
                style={{ width: `${Math.max(6, dailyProgressPct)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onLaunchDemoExam}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 transition whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <span>Làm ngay Đề Minh Họa</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePaperMode}
            aria-pressed={isPaperActive}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
              isPaperActive
                ? "border-amber-600 bg-amber-100/80 text-amber-950"
                : "border-[var(--tks-border)] bg-[var(--tks-surface)] text-[var(--tks-text)] hover:border-amber-500"
            }`}
          >
            <BookOpen className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            <span>{isPaperActive ? "Đang bật: Giấy ô ly dịu mắt" : "Bật Giấy ô ly chống mỏi mắt"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCatalog}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--tks-border)] bg-[var(--tks-surface)] px-4 py-2.5 text-xs font-bold text-[var(--tks-text)] hover:border-blue-500 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>Kho 2.067 Đề</span>
          </button>

          <button
            type="button"
            onClick={onOpenClassrooms}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--tks-border)] bg-[var(--tks-surface)] px-4 py-2.5 text-xs font-bold text-[var(--tks-text)] hover:border-emerald-500 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Lớp học ({enrolledClassCount})</span>
          </button>
        </div>
      </div>

      {/* Right 4 Columns: Today's Study Rhythm + 15-min ZPD Button */}
      <div className="lg:col-span-4 rounded-2xl border border-[var(--tks-border)] bg-[var(--tks-surface)] p-5 md:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--tks-border)] pb-2.5">
            <h2 className="text-base font-extrabold text-[var(--tks-text)]">Nhịp Học Hôm Nay</h2>
            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              <Flame className="h-3.5 w-3.5" />
              <span>{summaryStreak}d</span>
            </span>
          </div>

          <div className="space-y-3">
            {topicMetrics.map((metric) => (
              <div key={metric.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--tks-text)] truncate">{metric.label}</span>
                  <span className="font-mono text-[11px] font-semibold text-[var(--tks-text-muted)] tabular-nums shrink-0">
                    {metric.pct}% · {metric.statusLabel}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${metric.barClass}`}
                    style={{ width: `${Math.max(metric.pct, 4)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between border-t border-[var(--tks-border)] pt-3 text-xs text-[var(--tks-text-muted)] font-mono tabular-nums">
            <span>
              <strong className="text-amber-600 dark:text-amber-400">{summaryStars}</strong> Sao
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-indigo-700 dark:text-indigo-300">{summaryXp}</strong> XP
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-emerald-700 dark:text-emerald-400">{history.length}</strong> Đề đã làm
            </span>
          </div>

          {zpdError && (
            <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">{zpdError}</div>
          )}

          <button
            type="button"
            disabled={zpdLoading}
            onClick={() => void handleLaunchZpd15m()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-800 disabled:opacity-60 transition whitespace-nowrap cursor-pointer"
          >
            {zpdLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{zpdLoading ? "Đang tạo đề ZPD 15 phút..." : "Vá lỗ hổng ZPD (15 phút)"}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
