import { useEffect, useRef } from "react";
import { queryLibraryQuestionsEdge } from "../../../adapters/cloudflareEdgeClient";
import { canonicalQuestionToMcq } from "../../toankhaisang/toankhaisang-mappers";
import {
  isValidQuestionContent,
  reconcileLibraryWithSeed,
} from "../vinatest-importer";
import type {
  ExamAttemptRecord,
  PersistedUserDatabase,
  StreakState,
  StudyGoalConfig,
  VinaTestDataLibrary,
} from "../vinatest-types";
import { createDefaultStreak } from "../types/arenaUiTypes";

interface UseArenaHydrationAndStreakProps {
  currentUserUid?: string;
  initialDatabase?: Partial<PersistedUserDatabase> | null;
  initialLibrary: VinaTestDataLibrary;
  defaultGoal: StudyGoalConfig;
  library: VinaTestDataLibrary;
  setLibrary: React.Dispatch<React.SetStateAction<VinaTestDataLibrary>>;
  stars: number;
  setStars: React.Dispatch<React.SetStateAction<number>>;
  xp: number;
  setXp: React.Dispatch<React.SetStateAction<number>>;
  history: ExamAttemptRecord[];
  setHistory: React.Dispatch<React.SetStateAction<ExamAttemptRecord[]>>;
  studyGoal: StudyGoalConfig;
  setStudyGoal: React.Dispatch<React.SetStateAction<StudyGoalConfig>>;
  streak: StreakState;
  setStreak: React.Dispatch<React.SetStateAction<StreakState>>;
  setStreakNotice: React.Dispatch<React.SetStateAction<string>>;
  onDatabaseChange?: (db: PersistedUserDatabase) => void;
}

export function useArenaHydrationAndStreak({
  currentUserUid,
  initialDatabase,
  initialLibrary,
  defaultGoal,
  library,
  setLibrary,
  stars,
  setStars,
  xp,
  setXp,
  history,
  setHistory,
  studyGoal,
  setStudyGoal,
  streak,
  setStreak,
  setStreakNotice,
  onDatabaseChange,
}: UseArenaHydrationAndStreakProps) {
  const lastUidRef = useRef<string | undefined>(currentUserUid);

  useEffect(() => {
    if (currentUserUid !== lastUidRef.current) {
      lastUidRef.current = currentUserUid;
      setLibrary(reconcileLibraryWithSeed(initialDatabase?.library, initialLibrary));
      setStars(initialDatabase?.stars ?? 0);
      setXp(initialDatabase?.xp ?? 0);
      setHistory(initialDatabase?.history || []);
      const nextGoal = initialDatabase?.studyGoal || defaultGoal;
      setStudyGoal(nextGoal);
      setStreak(initialDatabase?.streak || createDefaultStreak(nextGoal));
      return;
    }
    const incomingQs = initialDatabase?.library?.questions;
    if (Array.isArray(incomingQs) && incomingQs.length > 0) {
      setLibrary((prev) => {
        const existingIds = new Set(prev.questions.map((q) => q.id));
        const newValid = incomingQs.filter(
          (q) => q && q.id && !existingIds.has(q.id) && isValidQuestionContent(q),
        );
        if (newValid.length === 0) return prev;
        return { ...prev, questions: [...newValid, ...prev.questions] };
      });
    }
  }, [
    currentUserUid,
    initialDatabase,
    initialLibrary,
    defaultGoal,
    setLibrary,
    setStars,
    setXp,
    setHistory,
    setStudyGoal,
    setStreak,
  ]);

  useEffect(() => {
    let active = true;
    queryLibraryQuestionsEdge({ approvalStatus: "approved", limit: 80 })
      .then((res) => {
        if (!active || !res.questions || res.questions.length === 0) return;
        const mapped = res.questions
          .map(canonicalQuestionToMcq)
          .filter(isValidQuestionContent);
        if (mapped.length === 0) return;
        setLibrary((prev) => {
          const seenIds = new Set(prev.questions.map((q) => q.id));
          const seenContents = new Set(prev.questions.map((q) => q.content.trim()));
          const additions = mapped.filter(
            (q) => !seenIds.has(q.id) && !seenContents.has(q.content.trim()),
          );
          if (additions.length === 0) return prev;
          return { ...prev, questions: [...additions, ...prev.questions] };
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [setLibrary]);

  const isFirstMountRef = useRef(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    onDatabaseChange?.({
      library,
      stars,
      xp,
      history,
      studyGoal,
      streak,
      updatedAt: new Date().toISOString(),
    });
  }, [library, stars, xp, history, studyGoal, streak, onDatabaseChange]);

  function activateStreakFreeze() {
    if (streak.todayStatus === "STREAK") {
      setStreakNotice("Hôm nay bạn đã hoàn thành chuỗi Streak (STREAK) rồi!");
      return;
    }
    if (streak.todayStatus === "FREEZE") {
      setStreakNotice("Hôm nay chuỗi ngày học đã được Đóng băng bảo vệ (FREEZE).");
      return;
    }
    if (streak.freezeTokens <= 0 && stars < 10) {
      setStreakNotice("Bạn cần ít nhất 1 thẻ Đóng băng hoặc 10 Sao để kích hoạt FREEZE.");
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (streak.freezeTokens > 0) {
      setStreak((prev) => ({
        ...prev,
        freezeTokens: prev.freezeTokens - 1,
        todayStatus: "FREEZE",
        weeklyDays: prev.weeklyDays.map((d) =>
          d.date === todayIso ? { ...d, status: "FREEZE" } : d,
        ),
      }));
      setStreakNotice("Đã dùng 1 thẻ Đóng băng bảo vệ chuỗi Streak hôm nay (FREEZE).");
    } else {
      setStars((prev) => prev - 10);
      setStreak((prev) => ({
        ...prev,
        todayStatus: "FREEZE",
        weeklyDays: prev.weeklyDays.map((d) =>
          d.date === todayIso ? { ...d, status: "FREEZE" } : d,
        ),
      }));
      setStreakNotice("Đã đổi 10 Sao để kích hoạt Đóng băng bảo vệ Streak hôm nay (FREEZE).");
    }
  }

  function recordTodayStreakActivity() {
    const todayIso = new Date().toISOString().slice(0, 10);
    setStreak((prev) => {
      const alreadyDoneToday = prev.todayStatus === "STREAK";
      const nextDays = alreadyDoneToday ? prev.currentStreakDays : prev.currentStreakDays + 1;
      const nextBest = Math.max(prev.bestStreakDays, nextDays);
      setStudyGoal((g) => ({ ...g, currentStreakDays: nextDays, bestStreakDays: nextBest }));
      return {
        ...prev,
        currentStreakDays: nextDays,
        bestStreakDays: nextBest,
        todayStatus: "STREAK",
        weeklyDays: prev.weeklyDays.map((d) =>
          d.date === todayIso ? { ...d, status: "STREAK" } : d,
        ),
      };
    });
  }

  return { activateStreakFreeze, recordTodayStreakActivity };
}
