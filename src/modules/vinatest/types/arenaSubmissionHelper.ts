import type {
  ExamAttemptRecord,
  MultipleChoiceQuestion,
  PracticeExecutionMode,
  StarRulesConfig,
} from "../vinatest-types";
import {
  calcTrueFalseProgressivePoints,
  getTeacherCanonicalAnswerText,
  type SubmissionDualGradeSnapshot,
} from "../types/arenaUiTypes";

export function scoreArenaQuestion(
  q: MultipleChoiceQuestion,
  userAnswers: Record<string, "A" | "B" | "C" | "D">,
  tfAnswers: Record<string, Record<string, boolean>>,
  shortAnswers: Record<string, string>,
): number {
  const fmt = q.format || "mcq";
  if (fmt === "true_false" && q.statements) {
    const pickedMap = tfAnswers[q.id] || {};
    let correctStmts = 0;
    for (const st of q.statements) {
      if (pickedMap[st.id] === st.isTrue) correctStmts++;
    }
    return calcTrueFalseProgressivePoints(correctStmts);
  }
  if (fmt === "short_answer") {
    const userVal = (shortAnswers[q.id] || "").trim().replace(",", ".");
    const targetVal = (q.shortAnswerValue || "").trim().replace(",", ".");
    return userVal !== "" && userVal === targetVal ? 1.0 : 0;
  }
  return userAnswers[q.id] === q.correctOptionId ? 1.0 : 0;
}

export function buildExamSubmissionArtifacts(params: {
  activeQuestions: MultipleChoiceQuestion[];
  userAnswers: Record<string, "A" | "B" | "C" | "D">;
  tfAnswers: Record<string, Record<string, boolean>>;
  shortAnswers: Record<string, string>;
  selectedMode: "overview" | "topic" | "mock_exam" | "pvp_battle";
  executionMode: PracticeExecutionMode;
  sessionTitle: string;
  subjectId: string;
  subjectName: string;
  remainingSeconds: number;
  starRules: StarRulesConfig;
  getStudentAnswerText: (q: MultipleChoiceQuestion) => string | undefined;
}): {
  snapshot: SubmissionDualGradeSnapshot;
  attemptRecord: ExamAttemptRecord;
  earnedStars: number;
  earnedXp: number;
} {
  const {
    activeQuestions,
    userAnswers,
    tfAnswers,
    shortAnswers,
    selectedMode,
    executionMode,
    sessionTitle,
    subjectId,
    subjectName,
    remainingSeconds,
    starRules,
    getStudentAnswerText,
  } = params;

  let totalPointsEarned = 0;
  let mcqCorrect = 0, mcqTotal = 0, tfPoints = 0, tfTotal = 0, shortCorrect = 0, shortTotal = 0;

  const questionsSummary = activeQuestions.map((q, idx) => {
    const pts = scoreArenaQuestion(q, userAnswers, tfAnswers, shortAnswers);
    totalPointsEarned += pts;
    const fmt = (q.format || "mcq") as "mcq" | "true_false" | "short_answer";
    if (fmt === "true_false") {
      tfTotal += 1;
      tfPoints += pts;
    } else if (fmt === "short_answer") {
      shortTotal += 1;
      if (pts >= 1) shortCorrect += 1;
    } else {
      mcqTotal += 1;
      if (pts >= 1) mcqCorrect += 1;
    }
    return {
      index: idx + 1,
      format: fmt,
      topic: q.questionCategory || q.topic || q.chapter || subjectName,
      content: q.content,
      studentAnswer: getStudentAnswerText(q) || "Chưa trả lời",
      teacherKey: getTeacherCanonicalAnswerText(q),
      teacherPoints: pts,
      explanation: q.structuredExplanation?.stepByStep || q.explanation || "",
    };
  });

  const score10 = Number(((totalPointsEarned / activeQuestions.length) * 10).toFixed(1));
  let earnedStars = 0;
  if (selectedMode === "pvp_battle") {
    earnedStars = score10 >= 8 ? starRules.pvpBattleRewards.winnerStars : 1;
  } else if (selectedMode === "mock_exam") {
    const tier = starRules.mockExamRewards.find(
      (r) => score10 >= r.minScore && score10 <= r.maxScore,
    );
    earnedStars = tier ? tier.stars : 0;
  } else {
    earnedStars = score10 >= 7 ? 2 : 1;
  }

  const earnedXp = Math.max(15, Math.round(score10 * 12));
  const attemptId = `att-${Date.now()}`;
  const resolvedTitle =
    sessionTitle ||
    (selectedMode === "pvp_battle"
      ? `Thách đấu 5 câu (${subjectName})`
      : selectedMode === "mock_exam"
        ? `Thi thử THPT 2026 (${subjectName})`
        : `Luyện chuyên đề (${subjectName})`);

  const snapshot: SubmissionDualGradeSnapshot = {
    attemptId,
    examTitle: resolvedTitle,
    subjectName,
    mode: selectedMode === "overview" ? "topic" : selectedMode,
    teacherScore10: score10,
    totalQuestions: activeQuestions.length,
    totalPointsEarned: Math.round(totalPointsEarned * 100) / 100,
    starsEarned: earnedStars,
    xpEarned: earnedXp,
    partStats: {
      mcqCorrect,
      mcqTotal,
      tfPoints: Math.round(tfPoints * 100) / 100,
      tfTotal,
      shortCorrect,
      shortTotal,
    },
    questionsSummary,
  };

  const attemptRecord: ExamAttemptRecord = {
    id: attemptId,
    mode: selectedMode === "overview" ? "topic" : selectedMode,
    executionMode,
    title: resolvedTitle,
    subjectId,
    totalQuestions: activeQuestions.length,
    correctCount: Math.round(totalPointsEarned * 10) / 10,
    score10,
    teacherScore10: score10,
    starsEarned: earnedStars,
    xpEarned: earnedXp,
    durationSeconds:
      executionMode === "serious_timed"
        ? Math.max(30, 5400 - remainingSeconds)
        : executionMode === "pvp_5q"
          ? Math.max(15, 300 - remainingSeconds)
          : 180,
    completedAt: new Date().toLocaleString("vi-VN"),
  };

  return { snapshot, attemptRecord, earnedStars, earnedXp };
}
