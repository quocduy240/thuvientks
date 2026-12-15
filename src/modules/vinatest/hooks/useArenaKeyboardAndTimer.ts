import { useEffect } from "react";
import type { MultipleChoiceQuestion, PracticeExecutionMode } from "../vinatest-types";

interface UseArenaKeyboardAndTimerProps {
  inExamView: boolean;
  isSubmitted: boolean;
  executionMode: PracticeExecutionMode;
  remainingSeconds: number;
  setRemainingSeconds: React.Dispatch<React.SetStateAction<number>>;
  activeQuestions: MultipleChoiceQuestion[];
  focusedQuestionIdx: number;
  setFocusedQuestionIdx: React.Dispatch<React.SetStateAction<number>>;
  questionCardRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  setFlaggedQuestionIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setUserAnswers: React.Dispatch<
    React.SetStateAction<Record<string, "A" | "B" | "C" | "D">>
  >;
}

export function useArenaKeyboardAndTimer({
  inExamView,
  isSubmitted,
  executionMode,
  remainingSeconds,
  setRemainingSeconds,
  activeQuestions,
  focusedQuestionIdx,
  setFocusedQuestionIdx,
  questionCardRefs,
  setFlaggedQuestionIds,
  setUserAnswers,
}: UseArenaKeyboardAndTimerProps) {
  useEffect(() => {
    if (
      !inExamView ||
      isSubmitted ||
      executionMode === "chill_step" ||
      remainingSeconds <= 0
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [inExamView, isSubmitted, executionMode, remainingSeconds, setRemainingSeconds]);

  useEffect(() => {
    if (!inExamView || isSubmitted || activeQuestions.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const q = activeQuestions[focusedQuestionIdx];
      if (!q) return;

      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const nextIdx = Math.min(activeQuestions.length - 1, focusedQuestionIdx + 1);
        setFocusedQuestionIdx(nextIdx);
        const nextQ = activeQuestions[nextIdx];
        if (nextQ) {
          questionCardRefs.current[nextQ.id]?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const prevIdx = Math.max(0, focusedQuestionIdx - 1);
        setFocusedQuestionIdx(prevIdx);
        const prevQ = activeQuestions[prevIdx];
        if (prevQ) {
          questionCardRefs.current[prevQ.id]?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setFlaggedQuestionIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
        return;
      }
      if ((q.format || "mcq") === "mcq" && ["1", "2", "3", "4"].includes(e.key)) {
        const optionMap: Record<string, "A" | "B" | "C" | "D"> = {
          "1": "A",
          "2": "B",
          "3": "C",
          "4": "D",
        };
        const chosenOpt = optionMap[e.key];
        if (chosenOpt && q.options?.some((o) => o.id === chosenOpt)) {
          e.preventDefault();
          setUserAnswers((prev) => ({ ...prev, [q.id]: chosenOpt }));
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    inExamView,
    isSubmitted,
    activeQuestions,
    focusedQuestionIdx,
    questionCardRefs,
    setFocusedQuestionIdx,
    setFlaggedQuestionIds,
    setUserAnswers,
  ]);
}
