import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchAiQuestionSolutionEdge,
  recordZpdAttemptEdge,
  trackLibraryAttemptEdge,
  type AiQuestionSolutionRecord,
} from "../../../adapters/cloudflareEdgeClient";
import type { FeatureAccessEvaluation, FeatureKey } from "../../../core/feature-entitlements";
import type { VisualSolverPayload } from "../../../core/visual-solver-schema";
import {
  idbDelete,
  idbPut,
  STORE_USER_ATTEMPTS,
} from "../../../infrastructure/storage/indexedDbStore";
import {
  analyzeMicroSkillWarehouse,
  isValidQuestionContent,
  reconcileLibraryWithSeed,
} from "../vinatest-importer";
import seedDataRaw from "../vinatest-seed-data.json";
import type {
  ExamAttemptRecord,
  MultipleChoiceQuestion,
  PersistedUserDatabase,
  PracticeExecutionMode,
  QuestionKind,
  StreakState,
  StudyGoalConfig,
  VinaTestDataLibrary,
} from "../vinatest-types";
import { buildExamSubmissionArtifacts } from "../types/arenaSubmissionHelper";
import {
  createDefaultStreak,
  type ArenaNavTab,
  type SubmissionDualGradeSnapshot,
} from "../types/arenaUiTypes";
import { useArenaAiActions } from "./useArenaAiActions";
import { useArenaHydrationAndStreak } from "./useArenaHydrationAndStreak";
import { useArenaKeyboardAndTimer } from "./useArenaKeyboardAndTimer";
import { useArenaMatrixImport } from "./useArenaMatrixImport";

const initialLibrary = seedDataRaw as unknown as VinaTestDataLibrary;

export interface UseExamSessionProps {
  currentUser?: {
    uid?: string;
    displayName?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  } | null;
  currentUserName?: string;
  initialDatabase?: Partial<PersistedUserDatabase> | null;
  onDatabaseChange?: (db: PersistedUserDatabase) => void;
  onAskAiTutor?: (
    prompt: string,
    question: MultipleChoiceQuestion,
    followUp?: {
      message: string;
      history: Array<{ role: "user" | "assistant"; text: string }>;
    },
    onChunk?: (partialText: string) => void,
  ) => Promise<string | { reply: string; visual?: VisualSolverPayload }>;
  externalCustomExam?: {
    title: string;
    questions: MultipleChoiceQuestion[];
    nonce: number;
  } | null;
  onExamStateChange?: (inExam: boolean) => void;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
}

export function useExamSession(props: UseExamSessionProps) {
  const {
    currentUser,
    currentUserName,
    initialDatabase,
    onDatabaseChange,
    onAskAiTutor,
    externalCustomExam,
    onExamStateChange,
    checkFeature,
  } = props;

  const defaultGoal: StudyGoalConfig = {
    targetExamName:
      initialLibrary.defaultStudyGoal?.targetExamName ||
      "Kỳ thi Tốt nghiệp THPT & ĐGNL 2027",
    targetExamDate:
      initialLibrary.defaultStudyGoal?.targetExamDate || "2027-06-11",
    targetBlock:
      initialLibrary.defaultStudyGoal?.targetBlock || "A00 (Toán - Lý - Hóa)",
    targetScore: initialLibrary.defaultStudyGoal?.targetScore || 9.0,
    currentStreakDays: 0,
    bestStreakDays: 0,
  };

  const [library, setLibrary] = useState<VinaTestDataLibrary>(() =>
    reconcileLibraryWithSeed(initialDatabase?.library, initialLibrary),
  );
  const [stars, setStars] = useState<number>(() => initialDatabase?.stars ?? 0);
  const [xp, setXp] = useState<number>(() => initialDatabase?.xp ?? 0);
  const [history, setHistory] = useState<ExamAttemptRecord[]>(
    () => initialDatabase?.history || [],
  );
  const [studyGoal, setStudyGoal] = useState<StudyGoalConfig>(
    () => initialDatabase?.studyGoal || defaultGoal,
  );
  const [streak, setStreak] = useState<StreakState>(
    () => initialDatabase?.streak || createDefaultStreak(defaultGoal),
  );

  const [activeNav, setActiveNav] = useState<ArenaNavTab>("tracks");
  const [statsTab, setStatsTab] = useState<"community" | "personal">("personal");
  const [selectedTrackId, setSelectedTrackId] = useState<string>("track-y-khoa");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("math");
  const [selectedMode, setSelectedMode] = useState<
    "overview" | "topic" | "mock_exam" | "pvp_battle"
  >("overview");
  const [sessionTitle, setSessionTitle] = useState<string>("");
  const [executionMode, setExecutionMode] =
    useState<PracticeExecutionMode>("chill_step");

  const [pvpFilterKind, setPvpFilterKind] =
    useState<"all" | QuestionKind>("theory");
  const [activeQuestions, setActiveQuestions] = useState<MultipleChoiceQuestion[]>([]);
  const [focusedQuestionIdx, setFocusedQuestionIdx] = useState<number>(0);
  const questionCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [userAnswers, setUserAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [tfAnswers, setTfAnswers] = useState<Record<string, Record<string, boolean>>>({});
  const [shortAnswers, setShortAnswers] = useState<Record<string, string>>({});
  const [checkedQuestionIds, setCheckedQuestionIds] = useState<Record<string, boolean>>({});
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<Record<string, boolean>>({});
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [submissionReport, setSubmissionReport] =
    useState<SubmissionDualGradeSnapshot | null>(null);

  const [showCalculator, setShowCalculator] = useState<boolean>(false);
  const [showWhiteboard, setShowWhiteboard] = useState<boolean>(false);
  const [showStarRulesModal, setShowStarRulesModal] = useState<boolean>(false);
  const [showGoalEditor, setShowGoalEditor] = useState<boolean>(false);
  const [streakNotice, setStreakNotice] = useState<string>("");
  const [sessionNotice, setSessionNotice] = useState<string>("");

  const { activateStreakFreeze, recordTodayStreakActivity } = useArenaHydrationAndStreak({
    currentUserUid: currentUser?.uid,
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
  });

  const inExamView =
    (activeNav === "tracks" && selectedMode !== "overview") || activeNav === "pvp";
  useEffect(() => {
    onExamStateChange?.(inExamView);
    return () => onExamStateChange?.(false);
  }, [inExamView, onExamStateChange]);

  useEffect(() => {
    if (!inExamView || isSubmitted || activeQuestions.length === 0) return;
    const draftKey = `active_draft_${currentUser?.uid || "guest"}`;
    void idbPut(STORE_USER_ATTEMPTS, draftKey, {
      sessionTitle,
      selectedSubjectId,
      userAnswers,
      tfAnswers,
      shortAnswers,
      flaggedQuestionIds,
      updatedAt: new Date().toISOString(),
    });
  }, [
    inExamView,
    isSubmitted,
    activeQuestions.length,
    currentUser?.uid,
    sessionTitle,
    selectedSubjectId,
    userAnswers,
    tfAnswers,
    shortAnswers,
    flaggedQuestionIds,
  ]);

  useArenaKeyboardAndTimer({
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
  });

  const referralCode = currentUser?.uid?.slice(0, 10).toUpperCase() || "TKS-KHAISANG";
  const displayName = currentUserName || currentUser?.displayName || "Học viên Khai Sáng";
  const daysUntilExam = useMemo(() => {
    const diff = new Date(studyGoal.targetExamDate).getTime() - Date.now();
    return Math.max(1, Math.ceil(diff / (86400 * 1000)));
  }, [studyGoal.targetExamDate]);
  const currentTrack = useMemo(
    () => library.tracks.find((t) => t.id === selectedTrackId) || library.tracks[0],
    [library.tracks, selectedTrackId],
  );
  const trackSubjects = useMemo(
    () => library.subjects.filter((s) => currentTrack?.subjects.includes(s.id)),
    [library.subjects, currentTrack],
  );
  const currentSubject = useMemo(
    () =>
      library.subjects.find((s) => s.id === selectedSubjectId) ||
      trackSubjects[0] ||
      library.subjects[0],
    [library.subjects, trackSubjects, selectedSubjectId],
  );
  const microSkillStats = useMemo(
    () => analyzeMicroSkillWarehouse(library.questions, currentSubject.id),
    [library.questions, currentSubject.id],
  );

  function getStudentAnswerText(q: MultipleChoiceQuestion): string | undefined {
    const fmt = q.format || "mcq";
    if (fmt === "short_answer") return shortAnswers[q.id] || undefined;
    if (fmt === "true_false") {
      const map = tfAnswers[q.id];
      if (!map || Object.keys(map).length === 0) return undefined;
      return Object.entries(map).map(([k, v]) => `${k}) ${v ? "Đúng" : "Sai"}`).join(", ");
    }
    return userAnswers[q.id];
  }

  const aiActions = useArenaAiActions({
    displayName,
    currentSubjectName: currentSubject.name,
    checkFeature,
    onAskAiTutor,
    getStudentAnswerText,
    setHistory,
  });

  function launchQuestionsSession(
    qs: MultipleChoiceQuestion[],
    title: string,
    mode: "topic" | "mock_exam" | "pvp_battle" = "mock_exam",
    execMode: PracticeExecutionMode = "chill_step",
    customSeconds?: number,
  ) {
    setActiveQuestions(qs);
    setFocusedQuestionIdx(0);
    setUserAnswers({});
    setTfAnswers({});
    setShortAnswers({});
    setCheckedQuestionIds({});
    setFlaggedQuestionIds({});
    setIsSubmitted(false);
    setSubmissionReport(null);
    aiActions.setPracticeAiGrade({ status: "idle" });
    setExecutionMode(execMode);
    setSelectedMode(mode);
    setSessionTitle(title);
    setRemainingSeconds(
      typeof customSeconds === "number" && customSeconds > 0
        ? customSeconds
        : execMode === "serious_timed"
          ? 5400
          : execMode === "pvp_5q"
            ? 300
            : 0,
    );
  }

  const matrixImport = useArenaMatrixImport({
    library,
    setLibrary,
    currentSubject,
    currentTrack,
    currentUserUid: currentUser?.uid,
    displayName,
    checkFeature,
    setSessionNotice,
    onLaunchCustomExam: (qs, title) => launchQuestionsSession(qs, title, "mock_exam", "chill_step"),
    setActiveNav,
  });

  function startSession(
    mode: "topic" | "mock_exam" | "pvp_battle",
    execMode: PracticeExecutionMode = "chill_step",
    filterKind: "all" | QuestionKind = "all",
    customSubjectId?: string,
    customTitle?: string,
    prefetchedPool?: MultipleChoiceQuestion[],
  ) {
    if (checkFeature) {
      if (mode === "pvp_battle") {
        const ev = checkFeature("student_pvp_battle");
        if (!ev.allowed) { setSessionNotice(ev.reason); return; }
      }
      if (mode === "mock_exam" && execMode === "serious_timed") {
        const ev = checkFeature("student_mock_exam_timed");
        if (!ev.allowed) { setSessionNotice(ev.reason); return; }
      }
    }
    const targetSubId = customSubjectId || currentSubject.id;
    setSessionNotice("");

    if (customSubjectId) {
      setSelectedSubjectId(customSubjectId);
      if (!currentTrack?.subjects.includes(customSubjectId)) {
        const preferred =
          customSubjectId === "biology"
            ? ["track-y-khoa", "track-lop-12"]
            : customSubjectId === "dgnl"
              ? ["track-quan-doi-cong-an", "track-lop-12"]
              : ["track-lop-12", "track-y-khoa", "track-quan-doi-cong-an", "track-lop-9"];
        const matchingTrack =
          preferred.map((tid) => library.tracks.find((t) => t.id === tid && t.subjects.includes(customSubjectId))).find(Boolean) ||
          library.tracks.find((t) => t.subjects.includes(customSubjectId));
        if (matchingTrack) setSelectedTrackId(matchingTrack.id);
      }
    }

    let pool =
      prefetchedPool && prefetchedPool.length > 0
        ? prefetchedPool.filter(isValidQuestionContent)
        : library.questions.filter((q) => q.subjectId === targetSubId && isValidQuestionContent(q));
    if (pool.length === 0) {
      pool = initialLibrary.questions.filter((q) => q.subjectId === targetSubId && isValidQuestionContent(q));
    }
    if (pool.length === 0) {
      const targetSubName = library.subjects.find((s) => s.id === targetSubId)?.name || targetSubId;
      setSessionNotice(`Chưa có câu hỏi luyện tập trực tuyến cho môn ${targetSubName} trong bộ nhớ hiện tại. Vui lòng nạp thêm câu hỏi hoặc chọn môn khác.`);
      return;
    }
    if (mode === "pvp_battle" && filterKind !== "all") {
      const byKind = pool.filter((q) => q.questionType === filterKind);
      if (byKind.length > 0) pool = byKind;
    }
    const count = mode === "pvp_battle" ? Math.min(5, pool.length) : Math.min(22, pool.length);
    launchQuestionsSession(pool.slice(0, count), customTitle || "", mode, execMode);
  }

  useEffect(() => {
    if (!externalCustomExam || externalCustomExam.questions.length === 0) return;
    launchQuestionsSession(externalCustomExam.questions, externalCustomExam.title, "topic", "chill_step");
    setActiveNav("tracks");
  }, [externalCustomExam?.nonce]);

  function submitSession() {
    if (activeQuestions.length === 0 || isSubmitted) return;
    const { snapshot, attemptRecord, earnedStars, earnedXp } = buildExamSubmissionArtifacts({
      activeQuestions,
      userAnswers,
      tfAnswers,
      shortAnswers,
      selectedMode,
      executionMode,
      sessionTitle,
      subjectId: currentSubject.id,
      subjectName: currentSubject.name,
      remainingSeconds,
      starRules: library.starRules,
      getStudentAnswerText,
    });

    setStars((prev) => prev + earnedStars);
    setXp((prev) => prev + earnedXp);
    setIsSubmitted(true);
    recordTodayStreakActivity();
    void idbDelete(STORE_USER_ATTEMPTS, `active_draft_${currentUser?.uid || "guest"}`);
    setSubmissionReport(snapshot);
    setHistory((prev) => [attemptRecord, ...prev]);

    const activeQIds = activeQuestions.map((q) => q.id).filter(Boolean);
    void trackLibraryAttemptEdge({ questionIds: activeQIds });
    void recordZpdAttemptEdge({
      clientSessionId: currentUser?.uid,
      attempts: snapshot.questionsSummary.map((qSum) => {
        const srcQ = activeQuestions[qSum.index - 1];
        return {
          questionId: srcQ?.id,
          subjectCode: srcQ?.subjectId || currentSubject.id,
          topicCode: qSum.topic || srcQ?.topic || srcQ?.chapter || "Tổng hợp",
          cognitiveLevel: srcQ?.difficulty || "thong_hieu",
          isCorrect: qSum.teacherPoints > 0,
        };
      }),
    });
    Promise.all(activeQIds.slice(0, 12).map(async (qid) => { const sol = await fetchAiQuestionSolutionEdge(qid); return sol ? ([qid, sol] as const) : null; }))
      .then((entries) => {
        const nextMap: Record<string, AiQuestionSolutionRecord> = {};
        for (const item of entries) if (item) nextMap[item[0]] = item[1];
        if (Object.keys(nextMap).length > 0) aiActions.setAiSolutionMap((prev) => ({ ...prev, ...nextMap }));
      })
      .catch(() => {});

    void aiActions.runAiPracticeGrading(snapshot);
  }

  function handleReportQuestionError(questionId: string) {
    setLibrary((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === questionId ? { ...q, reportedError: true } : q)),
    }));
  }

  const avgMyScore = history.length > 0 ? Number((history.reduce((s, h) => s + h.score10, 0) / history.length).toFixed(1)) : 0;
  const isQuestionAnswered = (q: MultipleChoiceQuestion): boolean => {
    const fmt = q.format || "mcq";
    if (fmt === "short_answer") return Boolean((shortAnswers[q.id] || "").trim());
    if (fmt === "true_false") return Boolean(tfAnswers[q.id] && Object.keys(tfAnswers[q.id]).length > 0);
    return Boolean(userAnswers[q.id]);
  };
  const scrollToQuestion = (idx: number) => {
    setFocusedQuestionIdx(idx);
    const targetQ = activeQuestions[idx];
    if (targetQ) questionCardRefs.current[targetQ.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return {
    library, stars, xp, history, studyGoal, setStudyGoal, streak,
    activeNav, setActiveNav, statsTab, setStatsTab, selectedTrackId, setSelectedTrackId,
    selectedSubjectId, setSelectedSubjectId, selectedMode, setSelectedMode,
    sessionTitle, executionMode, pvpFilterKind, setPvpFilterKind,
    activeQuestions, focusedQuestionIdx, setFocusedQuestionIdx, questionCardRefs,
    userAnswers, setUserAnswers, tfAnswers, setTfAnswers, shortAnswers, setShortAnswers,
    checkedQuestionIds, setCheckedQuestionIds, flaggedQuestionIds, setFlaggedQuestionIds,
    isSubmitted, remainingSeconds, submissionReport,
    showCalculator, setShowCalculator, showWhiteboard, setShowWhiteboard,
    showStarRulesModal, setShowStarRulesModal, showGoalEditor, setShowGoalEditor,
    streakNotice, setStreakNotice, sessionNotice, setSessionNotice,
    inExamView, referralCode, displayName, daysUntilExam,
    currentTrack, trackSubjects, currentSubject, microSkillStats, avgMyScore,
    activateStreakFreeze, launchQuestionsSession, startSession, submitSession, handleReportQuestionError,
    isQuestionAnswered, scrollToQuestion,
    ...matrixImport,
    ...aiActions,
  };
}
