import { useState } from "react";
import {
  gradePracticeExamWithAiEdge,
  solveQuestionNowEdge,
  type AiQuestionSolutionRecord,
} from "../../../adapters/cloudflareEdgeClient";
import type { FeatureAccessEvaluation, FeatureKey } from "../../../core/feature-entitlements";
import type { VisualSolverPayload } from "../../../core/visual-solver-schema";
import { buildSocraticRagTutorPrompt } from "../vinatest-importer";
import type {
  ExamAttemptRecord,
  MultipleChoiceQuestion,
  PracticeAiGradeResult,
} from "../vinatest-types";
import type { AiChatMessage, SubmissionDualGradeSnapshot } from "../types/arenaUiTypes";

interface UseArenaAiActionsOptions {
  displayName: string;
  currentSubjectName: string;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
  onAskAiTutor?: (
    prompt: string,
    question: MultipleChoiceQuestion,
    followUp?: {
      message: string;
      history: Array<{ role: "user" | "assistant"; text: string }>;
    },
    onChunk?: (partialText: string) => void,
  ) => Promise<string | { reply: string; visual?: VisualSolverPayload }>;
  getStudentAnswerText: (q: MultipleChoiceQuestion) => string | undefined;
  setHistory: React.Dispatch<React.SetStateAction<ExamAttemptRecord[]>>;
}

export function useArenaAiActions({
  displayName,
  currentSubjectName,
  checkFeature,
  onAskAiTutor,
  getStudentAnswerText,
  setHistory,
}: UseArenaAiActionsOptions) {
  const [practiceAiGrade, setPracticeAiGrade] = useState<PracticeAiGradeResult>({
    status: "idle",
  });
  const [aiSolutionMap, setAiSolutionMap] = useState<
    Record<string, AiQuestionSolutionRecord>
  >({});
  const [solvingNowIds, setSolvingNowIds] = useState<Record<string, boolean>>({});
  const [solveNowErrors, setSolveNowErrors] = useState<Record<string, string>>({});
  const [aiChats, setAiChats] = useState<Record<string, AiChatMessage[]>>({});
  const [aiLoadingIds, setAiLoadingIds] = useState<Record<string, boolean>>({});
  const [aiFollowUpInputs, setAiFollowUpInputs] = useState<Record<string, string>>({});

  async function runAiPracticeGrading(snapshot: SubmissionDualGradeSnapshot) {
    if (checkFeature) {
      const ev = checkFeature("student_ai_dual_grade");
      if (!ev.allowed) {
        setPracticeAiGrade({ status: "error", error: ev.reason });
        return;
      }
    }
    setPracticeAiGrade({ status: "loading" });
    try {
      const aiRes = await gradePracticeExamWithAiEdge({
        examTitle: snapshot.examTitle,
        subjectName: snapshot.subjectName,
        studentName: displayName,
        mode: snapshot.mode,
        teacherScore10: snapshot.teacherScore10,
        totalQuestions: snapshot.totalQuestions,
        totalPointsEarned: snapshot.totalPointsEarned,
        partStats: snapshot.partStats,
        questionsSummary: snapshot.questionsSummary,
      });

      const gradedAt = new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      setPracticeAiGrade({
        status: "ready",
        aiScore10: aiRes.aiScore10,
        agreementSummary: aiRes.agreementSummary,
        praiseMessage: aiRes.praiseMessage,
        encouragementMessage: aiRes.encouragementMessage,
        studyNextStep: aiRes.studyNextStep,
        questionHighlights: aiRes.questionHighlights,
        gradedAt,
      });
      setHistory((prev) =>
        prev.map((item) =>
          item.id === snapshot.attemptId
            ? {
                ...item,
                teacherScore10: snapshot.teacherScore10,
                aiScore10: aiRes.aiScore10,
                aiAgreementSummary: aiRes.agreementSummary,
                aiPraiseMessage: aiRes.praiseMessage,
                aiEncouragementMessage: aiRes.encouragementMessage,
              }
            : item,
        ),
      );
    } catch (err) {
      setPracticeAiGrade({
        status: "error",
        error:
          err instanceof Error
            ? err.message
            : "Không thể chấm điểm & nhận xét đối chiếu bằng AI lúc này.",
      });
    }
  }

  async function handleSolveNowWithAi(q: MultipleChoiceQuestion) {
    if (solvingNowIds[q.id]) return;
    setSolvingNowIds((prev) => ({ ...prev, [q.id]: true }));
    setSolveNowErrors((prev) => ({ ...prev, [q.id]: "" }));
    try {
      const teacherKey =
        q.format === "true_false" && Array.isArray(q.statements)
          ? q.statements.map((st) => `${st.id}:${st.isTrue ? "T" : "F"}`).join(",")
          : q.format === "short_answer"
            ? q.shortAnswerValue || ""
            : q.correctOptionId || "";
      const res = await solveQuestionNowEdge({
        questionId: q.id,
        content: q.content,
        format: q.format || "mcq",
        options: q.options,
        statements: q.statements,
        teacherAnswerKey: teacherKey,
        grade: 12,
        topic: q.topic || q.chapter || "",
      });
      setAiSolutionMap((prev) => ({ ...prev, [q.id]: res.solution }));
    } catch (err) {
      setSolveNowErrors((prev) => ({
        ...prev,
        [q.id]: err instanceof Error ? err.message : "Chưa thể gọi AI giải câu này.",
      }));
    } finally {
      setSolvingNowIds((prev) => ({ ...prev, [q.id]: false }));
    }
  }

  async function handleAskAi(q: MultipleChoiceQuestion, followUpMsg?: string) {
    if (checkFeature) {
      const ev = checkFeature("student_ai_socratic_tutor");
      if (!ev.allowed) {
        setAiChats((prev) => ({
          ...prev,
          [q.id]: [...(prev[q.id] || []), { role: "assistant", text: `⚠️ ${ev.reason}` }],
        }));
        return;
      }
    }
    const studentAns = getStudentAnswerText(q);
    const ragPrompt = buildSocraticRagTutorPrompt(q, studentAns);
    const prevHistory = aiChats[q.id] || [];

    if (followUpMsg) {
      setAiChats((prev) => ({
        ...prev,
        [q.id]: [...(prev[q.id] || []), { role: "user", text: followUpMsg }],
      }));
      setAiFollowUpInputs((prev) => ({ ...prev, [q.id]: "" }));
    }

    if (onAskAiTutor) {
      setAiLoadingIds((prev) => ({ ...prev, [q.id]: true }));
      let hasStreamedBubble = false;
      try {
        const result = await onAskAiTutor(
          ragPrompt,
          q,
          followUpMsg ? { message: followUpMsg, history: prevHistory } : undefined,
          (partialText) => {
            setAiChats((prev) => {
              const list = [...(prev[q.id] || [])];
              if (
                hasStreamedBubble &&
                list.length > 0 &&
                list[list.length - 1].role === "assistant"
              ) {
                list[list.length - 1] = { role: "assistant", text: partialText };
              } else {
                hasStreamedBubble = true;
                list.push({ role: "assistant", text: partialText });
              }
              return { ...prev, [q.id]: list };
            });
          },
        );
        const reply = typeof result === "string" ? result : result.reply;
        const visual = typeof result === "string" ? undefined : result.visual;
        setAiChats((prev) => {
          const list = [...(prev[q.id] || [])];
          if (
            hasStreamedBubble &&
            list.length > 0 &&
            list[list.length - 1].role === "assistant"
          ) {
            list[list.length - 1] = { role: "assistant", text: reply, visual };
          } else {
            list.push({ role: "assistant", text: reply, visual });
          }
          return { ...prev, [q.id]: list };
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không thể kết nối Gia sư AI.";
        setAiChats((prev) => ({
          ...prev,
          [q.id]: [
            ...(prev[q.id] || []),
            { role: "assistant", text: `⚠️ ${msg}` },
          ],
        }));
      } finally {
        setAiLoadingIds((prev) => ({ ...prev, [q.id]: false }));
      }
      return;
    }

    const fallback = `**Nấc 1 (Giả thiết):** Xác định dữ kiện cốt lõi của bài **${q.topic || currentSubjectName}**.\n**Nấc 2 (Gợi mở):** Em hãy liên hệ công thức đặc trưng thuộc dạng toán *${q.questionCategory || "trọng tâm"}*.\n**Nấc 3 (Kiểm tra bẫy):** ${q.structuredExplanation?.commonTrap || "Kiểm tra điều kiện xác định và dấu biểu thức trước khi chọn đáp án."}`;
    setAiChats((prev) => ({
      ...prev,
      [q.id]: [...(prev[q.id] || []), { role: "assistant", text: fallback }],
    }));
  }

  return {
    practiceAiGrade,
    setPracticeAiGrade,
    aiSolutionMap,
    setAiSolutionMap,
    solvingNowIds,
    solveNowErrors,
    aiChats,
    aiLoadingIds,
    aiFollowUpInputs,
    setAiFollowUpInputs,
    runAiPracticeGrading,
    handleSolveNowWithAi,
    handleAskAi,
  };
}
