import type { VisualSolverPayload } from "../../../core/visual-solver-schema";
import type {
  MultipleChoiceQuestion,
  StreakDayRecord,
  StreakState,
  StudyGoalConfig,
} from "../vinatest-types";

export type ArenaNavTab =
  | "tracks"
  | "catalog"
  | "pvp"
  | "analytics"
  | "matrix"
  | "history";

export interface AiChatMessage {
  role: "user" | "assistant";
  text: string;
  visual?: VisualSolverPayload;
}

export interface SubmissionDualGradeSnapshot {
  attemptId: string;
  examTitle: string;
  subjectName: string;
  mode: string;
  teacherScore10: number;
  totalQuestions: number;
  totalPointsEarned: number;
  starsEarned: number;
  xpEarned: number;
  partStats: {
    mcqCorrect: number;
    mcqTotal: number;
    tfPoints: number;
    tfTotal: number;
    shortCorrect: number;
    shortTotal: number;
  };
  questionsSummary: Array<{
    index: number;
    format: "mcq" | "true_false" | "short_answer";
    topic: string;
    content: string;
    studentAnswer: string;
    teacherKey: string;
    teacherPoints: number;
    explanation: string;
  }>;
}

export function buildDefaultWeeklyDays(): StreakDayRecord[] {
  const labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const now = new Date();
  const dayIdx = (now.getDay() + 6) % 7;
  return labels.map((label, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (dayIdx - idx));
    const iso = d.toISOString().slice(0, 10);
    return { date: iso, label, status: "NOT_STREAK" };
  });
}

export function createDefaultStreak(goal: StudyGoalConfig): StreakState {
  return {
    currentStreakDays: goal.currentStreakDays || 0,
    bestStreakDays: goal.bestStreakDays || 0,
    freezeTokens: 0,
    todayStatus: "NOT_STREAK",
    weeklyDays: buildDefaultWeeklyDays(),
  };
}

/**
 * Điểm lũy tiến chuẩn Bộ GD&ĐT (2025-2026) cho Câu hỏi Đúng/Sai 4 mệnh đề (Phần II):
 * 1 ý đúng = 0.1đ | 2 ý đúng = 0.25đ | 3 ý đúng = 0.5đ | 4 ý đúng = 1.0đ
 */
export function calcTrueFalseProgressivePoints(correctStatements: number): number {
  if (correctStatements >= 4) return 1.0;
  if (correctStatements === 3) return 0.5;
  if (correctStatements === 2) return 0.25;
  if (correctStatements === 1) return 0.1;
  return 0;
}

export function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mm = String(Math.floor(safe / 60)).padStart(2, "0");
  const ss = String(safe % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function getTeacherCanonicalAnswerText(q: MultipleChoiceQuestion): string {
  const fmt = q.format || "mcq";
  if (fmt === "short_answer") return q.shortAnswerValue || "(Chưa có đáp số chuẩn)";
  if (fmt === "true_false" && q.statements) {
    return q.statements
      .map((st) => `${st.id}) ${st.isTrue ? "Đúng" : "Sai"}`)
      .join(", ");
  }
  return q.correctOptionId || "(Chưa có đáp án)";
}
