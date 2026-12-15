import React from "react";
import {
  Award,
  Bot,
  CheckCircle2,
  HandHelping,
  RefreshCw,
  Scale,
  Sparkles,
} from "lucide-react";
import type { AiQuestionSolutionRecord } from "../../../adapters/cloudflareEdgeClient";
import {
  ZpdRemedialCard,
  type ZpdWrongSignal,
} from "../../../components/exam/ZpdRemedialCard";
import { ZpdWeaknessRadarCard } from "../../ecosystem/ZpdWeaknessRadarCard";
import { MathRenderer } from "../MathRenderer";
import type { MultipleChoiceQuestion, PracticeAiGradeResult } from "../vinatest-types";
import {
  getTeacherCanonicalAnswerText,
  type SubmissionDualGradeSnapshot,
} from "../types/arenaUiTypes";

interface ExamResultSummaryProps {
  uid?: string | null;
  submissionReport: SubmissionDualGradeSnapshot;
  practiceAiGrade: PracticeAiGradeResult;
  activeQuestions: MultipleChoiceQuestion[];
  localPool?: MultipleChoiceQuestion[];
  aiSolutionMap: Record<string, AiQuestionSolutionRecord>;
  onRetryAiGrading: (snapshot: SubmissionDualGradeSnapshot) => void;
  onLaunch15mDrill?: (title: string, questions: MultipleChoiceQuestion[]) => void;
}

export const ExamResultSummary: React.FC<ExamResultSummaryProps> = ({
  uid,
  submissionReport,
  practiceAiGrade,
  activeQuestions,
  localPool,
  aiSolutionMap,
  onRetryAiGrading,
  onLaunch15mDrill,
}) => {
  const localWeakTopics = Array.from(
    new Set(
      submissionReport.questionsSummary
        .filter((s) => s.teacherPoints <= 0)
        .map((s) => s.topic)
        .filter(Boolean),
    ),
  );
  const wrongSignals: ZpdWrongSignal[] = submissionReport.questionsSummary
    .filter((s) => s.teacherPoints <= 0)
    .map((s) => {
      const matched = activeQuestions[s.index - 1];
      return {
        questionId: matched?.id || `q-${s.index}`,
        subjectId: matched?.subjectId || "math",
        topic: s.topic || matched?.topic || matched?.chapter || "Toán",
        difficulty: matched?.difficulty || "thong_hieu",
      };
    });
  const candidatePool =
    localPool && localPool.length > 0 ? localPool : activeQuestions;
  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-gradient-to-br from-slate-50 via-white to-blue-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/30 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-400">
            <Scale className="h-4 w-4" />
            <span>Kết quả nộp bài · Đối chiếu chấm điểm 2 chiều</span>
          </div>
          <h4 className="text-base md:text-lg font-extrabold text-slate-900 dark:text-slate-100">
            {submissionReport.examTitle}
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
          <span className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 font-extrabold text-amber-900 dark:text-amber-200">
            +{submissionReport.starsEarned} Sao
          </span>
          <span className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 font-extrabold text-indigo-900 dark:text-indigo-200">
            +{submissionReport.xpEarned} XP
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>1. Chấm theo Đáp án Chuẩn Thầy/Cô</span>
            </span>
            <span className="text-[11px] font-bold font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {submissionReport.totalPointsEarned}/{submissionReport.totalQuestions} điểm câu
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {submissionReport.teacherScore10.toFixed(1)}
            </span>
            <span className="text-sm font-bold text-slate-500 dark:text-slate-400">/ 10 điểm</span>
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
            <div>
              <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400">Phần I (MCQ)</div>
              <div className="font-extrabold">
                {submissionReport.partStats.mcqCorrect}/{submissionReport.partStats.mcqTotal} câu
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400">Phần II (Đ/S)</div>
              <div className="font-extrabold">
                {submissionReport.partStats.tfPoints}/{submissionReport.partStats.tfTotal} đ
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400">Phần III (TLN)</div>
              <div className="font-extrabold">
                {submissionReport.partStats.shortCorrect}/{submissionReport.partStats.shortTotal} câu
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-indigo-800 dark:text-indigo-300">
              <Bot className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>2. Chấm điểm &amp; Đối chiếu theo AI</span>
            </span>
            {practiceAiGrade.status === "ready" &&
              typeof practiceAiGrade.aiScore10 === "number" && (
                <span className="text-[11px] font-extrabold font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                  {Math.abs(practiceAiGrade.aiScore10 - submissionReport.teacherScore10) < 0.05
                    ? "Khớp 100% đáp án Thầy/Cô"
                    : `Chênh lệch ${
                        practiceAiGrade.aiScore10 - submissionReport.teacherScore10 > 0 ? "+" : ""
                      }${(practiceAiGrade.aiScore10 - submissionReport.teacherScore10).toFixed(1)}đ`}
                </span>
              )}
          </div>

          {practiceAiGrade.status === "loading" && (
            <div className="space-y-2 py-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 animate-pulse">
                <Sparkles className="h-4 w-4" />
                <span>AI đang đọc bài làm, đối chiếu với đáp án chuẩn và soạn lời động viên...</span>
              </div>
              <div className="h-3 w-3/4 rounded bg-indigo-100 dark:bg-indigo-950/60 animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-indigo-100 dark:bg-indigo-950/60 animate-pulse" />
            </div>
          )}

          {practiceAiGrade.status === "error" && (
            <div className="space-y-2.5 text-xs">
              <p className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-2.5 font-semibold text-red-800 dark:text-red-200">
                {practiceAiGrade.error}
              </p>
              <button
                type="button"
                onClick={() => onRetryAiGrading(submissionReport)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Chấm lại bằng AI</span>
              </button>
            </div>
          )}

          {practiceAiGrade.status === "ready" &&
            typeof practiceAiGrade.aiScore10 === "number" && (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                    {practiceAiGrade.aiScore10.toFixed(1)}
                  </span>
                  <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
                    / 10 điểm
                  </span>
                </div>
                <p className="border-t border-slate-100 dark:border-slate-800 pt-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <MathRenderer text={practiceAiGrade.agreementSummary || ""} />
                </p>
              </>
            )}
        </div>
      </div>

      {practiceAiGrade.status === "ready" && (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-emerald-800 dark:text-emerald-300">
                <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Lời khen ngợi dành cho bạn</span>
              </div>
              <div className="text-xs md:text-sm text-emerald-950 dark:text-emerald-100 leading-relaxed">
                <MathRenderer text={practiceAiGrade.praiseMessage || ""} />
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-amber-900 dark:text-amber-300">
                <HandHelping className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Động viên &amp; Lộ trình bứt phá</span>
              </div>
              <div className="text-xs md:text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
                <MathRenderer text={practiceAiGrade.encouragementMessage || ""} />
              </div>
              {practiceAiGrade.studyNextStep && (
                <div className="mt-2 border-t border-amber-200/80 dark:border-amber-800 pt-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <strong>Bước tiếp theo:</strong>{" "}
                  <MathRenderer text={practiceAiGrade.studyNextStep} />
                </div>
              )}
            </div>
          </div>

          {practiceAiGrade.questionHighlights &&
            practiceAiGrade.questionHighlights.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/90 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  Đối chiếu nhanh các câu đáng chú ý:
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {practiceAiGrade.questionHighlights.map((hl, hIdx) => (
                    <div
                      key={`${hl.index}-${hIdx}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 font-extrabold">
                        <span className="font-mono text-blue-700 dark:text-blue-300">
                          Câu {hl.index}
                        </span>
                        <span
                          className={
                            hl.status === "aligned"
                              ? "text-emerald-700 dark:text-emerald-300"
                              : hl.status === "partial_credit"
                                ? "text-amber-700 dark:text-amber-300"
                                : "text-red-700 dark:text-red-300"
                          }
                        >
                          {hl.status === "aligned"
                            ? "Làm chắc"
                            : hl.status === "partial_credit"
                              ? "Đạt điểm thành phần"
                              : "Cần ôn lại"}
                        </span>
                      </div>
                      <div className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                        <MathRenderer text={hl.note} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>
      )}

      {activeQuestions.some((q) => aiSolutionMap[q.id]) && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
            <div className="text-xs font-extrabold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
              Kho Bài Giải AI Riêng &amp; Đối Chiếu Đáp Án Chuẩn Thầy/Cô
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-500">
              {activeQuestions.filter((q) => aiSolutionMap[q.id]).length}/{activeQuestions.length} câu đã có lời giải AI
            </span>
          </div>
          <div className="space-y-2.5">
            {activeQuestions.map((q, idx) => {
              const aiSol = aiSolutionMap[q.id];
              if (!aiSol) return null;
              return (
                <details
                  key={`aisol-${q.id}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-3 text-xs"
                >
                  <summary className="flex flex-wrap items-center justify-between gap-2 font-bold cursor-pointer">
                    <span>
                      Câu {idx + 1} · Đáp án AI: <span className="font-mono text-indigo-700 dark:text-indigo-300">{aiSol.aiAnswerKey}</span> vs Thầy/Cô: <span className="font-mono text-emerald-700 dark:text-emerald-300">{aiSol.teacherAnswerKey || getTeacherCanonicalAnswerText(q)}</span>
                    </span>
                    <span className={`font-mono text-[11px] ${aiSol.isKeyAligned ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
                      {aiSol.isKeyAligned ? "Khớp đáp án · " : "Cần lưu ý · "}v{aiSol.revisionNumber} ({aiSol.modelUsed})
                    </span>
                  </summary>
                  <div className="mt-2.5 space-y-2 border-t border-slate-200 dark:border-slate-700 pt-2.5 text-slate-800 dark:text-slate-200 leading-relaxed">
                    <MathRenderer text={aiSol.solutionMarkdown} />
                    {aiSol.alternativeMethods.length > 0 && (
                      <div className="space-y-1.5 border-t border-dashed border-slate-300 dark:border-slate-600 pt-2">
                        <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                          Cách giải bổ sung ({aiSol.alternativeMethods.length}):
                        </div>
                        {aiSol.alternativeMethods.map((alt, aIdx) => (
                          <div key={aIdx} className="rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-200 dark:border-slate-700">
                            <div className="font-bold text-slate-900 dark:text-slate-100 mb-1">
                              {alt.title} ({alt.approachTag})
                            </div>
                            <MathRenderer text={alt.contentMarkdown} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      )}

      <ZpdRemedialCard
        wrongSignals={wrongSignals}
        candidatePool={candidatePool}
        onLaunchRemedialDrill={onLaunch15mDrill}
      />

      <ZpdWeaknessRadarCard
        uid={uid}
        localWeakTopics={localWeakTopics}
        localQuestionPool={activeQuestions}
        onStart15mDrill={onLaunch15mDrill}
      />
    </section>
  );
};
