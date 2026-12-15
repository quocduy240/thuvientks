import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Compass, Sparkles } from "lucide-react";
import type {
  DifficultyLevel,
  MultipleChoiceQuestion,
} from "../../modules/vinatest/vinatest-types";
import { MathRenderer } from "../../modules/vinatest/MathRenderer";

export interface ZpdWrongSignal {
  questionId: string;
  subjectId: string;
  topic: string;
  difficulty: DifficultyLevel | string;
}

interface ZpdRemedialCardProps {
  wrongSignals: ZpdWrongSignal[];
  candidatePool: MultipleChoiceQuestion[];
  onLaunchRemedialDrill?: (title: string, questions: MultipleChoiceQuestion[]) => void;
}

const STEP_DOWN_MAP: Record<string, DifficultyLevel> = {
  van_dung_cao: "van_dung",
  van_dung: "thong_hieu",
  thong_hieu: "nhan_biet",
  nhan_biet: "nhan_biet",
};

const LEVEL_LABELS: Record<string, string> = {
  nhan_biet: "Nhận biết",
  thong_hieu: "Thông hiểu",
  van_dung: "Vận dụng",
  van_dung_cao: "Vận dụng cao",
};

export const ZpdRemedialCard: React.FC<ZpdRemedialCardProps> = ({
  wrongSignals,
  candidatePool,
  onLaunchRemedialDrill,
}) => {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const suggestions = useMemo(() => {
    if (wrongSignals.length === 0) return [];
    const wrongIds = new Set(wrongSignals.map((w) => w.questionId));
    const targetTopics = Array.from(
      new Set(wrongSignals.map((w) => w.topic.toLowerCase().trim()).filter(Boolean)),
    );
    const targetDifficulties = Array.from(
      new Set(
        wrongSignals.map(
          (w) => STEP_DOWN_MAP[String(w.difficulty || "thong_hieu")] || "thong_hieu",
        ),
      ),
    );
    const subjectId = wrongSignals[0]?.subjectId || "math";

    const scored = candidatePool
      .filter((q) => !wrongIds.has(q.id) && q.content && q.content.length > 15)
      .map((q) => {
        let rank = 0;
        if (q.subjectId === subjectId) rank += 4;
        const hay = `${q.topic || ""} ${q.chapter || ""} ${q.questionCategory || ""}`.toLowerCase();
        if (targetTopics.some((t) => hay.includes(t.slice(0, 12)))) rank += 6;
        if (targetDifficulties.includes(q.difficulty)) rank += 5;
        if (q.difficulty === "nhan_biet" || q.difficulty === "thong_hieu") rank += 2;
        return { q, rank };
      })
      .sort((a, b) => b.rank - a.rank);

    return scored.slice(0, 3).map((item) => item.q);
  }, [wrongSignals, candidatePool]);

  if (wrongSignals.length === 0 || suggestions.length === 0) return null;

  const primaryTopic = wrongSignals[0]?.topic || "Chuyên đề vừa làm sai";
  const loweredTier = STEP_DOWN_MAP[String(wrongSignals[0]?.difficulty || "thong_hieu")] || "nhan_biet";

  return (
    <section
      aria-label="Đề xuất 3 câu luyện bù vùng phát triển gần ZPD"
      className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/25 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 dark:border-amber-800/80 pb-2.5">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
            <Compass className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            <span>Gợi ý ZPD · Giảm 1 bậc độ khó ({LEVEL_LABELS[loweredTier] || "Củng cố"})</span>
          </div>
          <p className="text-xs text-[var(--tks-text-muted)]">
            Ghi nhận {wrongSignals.length} câu cần củng cố quanh chủ đề <strong>{primaryTopic}</strong>. Làm ngay 3 câu nền tảng bên dưới để bắc cầu kiến thức.
          </p>
        </div>

        {onLaunchRemedialDrill && (
          <button
            type="button"
            onClick={() =>
              onLaunchRemedialDrill(`Củng cố ZPD: ${primaryTopic}`, suggestions)
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-amber-800 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Luyện ngay 3 câu này</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {suggestions.map((q, idx) => {
          const isRevealed = Boolean(revealedIds[q.id]);
          const answerText = q.correctOptionId || q.shortAnswerValue || "Xem giải thích";
          return (
            <div
              key={q.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--tks-border)] bg-[var(--tks-surface)] p-3 space-y-2.5 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--tks-text-muted)]">
                  <span className="font-bold text-amber-800 dark:text-amber-300">
                    Bài củng cố #{idx + 1}
                  </span>
                  <span>{LEVEL_LABELS[q.difficulty] || "Thông hiểu"}</span>
                </div>
                <div className="tks-math-prose text-xs text-[var(--tks-text)] line-clamp-4">
                  <MathRenderer text={q.content} />
                </div>
              </div>

              <div className="pt-1 border-t border-[var(--tks-border)] space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setRevealedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                  }
                  className="inline-flex min-h-[34px] items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isRevealed ? "Ẩn đáp án & gợi ý" : "Xem nhanh đáp án & gợi ý"}</span>
                </button>
                {isRevealed && (
                  <div className="rounded-lg bg-[var(--tks-surface-muted)] p-2 text-[11px] text-[var(--tks-text)] space-y-1">
                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      Đáp án: {answerText}
                    </div>
                    {q.explanation && (
                      <div className="line-clamp-3">
                        <MathRenderer text={q.explanation} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
