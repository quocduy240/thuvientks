import React from "react";
import { Bot, ClipboardCheck, CloudUpload, FileSpreadsheet, Sparkles } from "lucide-react";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import type { ExamSubmissionDoc } from "../../../vinatest/vinatest-types";

interface GradingAndSubmissionsTabProps {
  uid: string;
  isClassTeacher: boolean;
  rosterCount: number;
  classSubmissions: ExamSubmissionDoc[];
  pendingGradingQueue: ExamSubmissionDoc[];
  batchGradingMode: boolean;
  setBatchGradingMode: React.Dispatch<React.SetStateAction<boolean>>;
  aiGradingId: string | null;
  teacherScoreDraft: Record<string, string>;
  setTeacherScoreDraft: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  teacherFeedbackDraft: Record<string, string>;
  setTeacherFeedbackDraft: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onExportSheets: () => void;
  onOpenGcGradePushback: () => void;
  onRequestAiGrading: (sub: ExamSubmissionDoc) => void;
  onRequestTeacherOfficialGrade: (subId: string) => void;
  onTeacherFinalizeGrade: (sub: ExamSubmissionDoc) => void;
}

export const GradingAndSubmissionsTab: React.FC<GradingAndSubmissionsTabProps> = (p) => (
  <div className="space-y-3">
    {p.isClassTeacher && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-slate-800/70 px-4 py-2.5 text-xs">
        <span className="font-bold text-slate-800 dark:text-slate-200">
          Đồng bộ sổ điểm trường học (Google Classroom &amp; Google Sheets)
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={p.rosterCount === 0 && p.classSubmissions.length === 0}
            onClick={p.onExportSheets}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-extrabold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Xuất Bảng điểm Sheets</span>
          </button>
          <button
            type="button"
            disabled={p.classSubmissions.length === 0}
            onClick={p.onOpenGcGradePushback}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>Trả điểm lên Google Classroom</span>
          </button>
        </div>
      </div>
    )}

    {p.isClassTeacher && p.pendingGradingQueue.length > 0 && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 px-4 py-2.5 text-xs">
        <div className="font-bold text-amber-900 dark:text-amber-200">
          Hàng đợi cần chấm:{" "}
          <span className="font-mono font-extrabold">{p.pendingGradingQueue.length}</span> bài (ưu
          tiên bài học sinh gửi yêu cầu)
        </div>
        <button
          type="button"
          onClick={() => p.setBatchGradingMode((v) => !v)}
          className={`rounded-lg px-3 py-1.5 font-extrabold transition cursor-pointer ${
            p.batchGradingMode
              ? "bg-slate-900 text-white"
              : "bg-amber-600 text-white hover:bg-amber-700"
          }`}
        >
          {p.batchGradingMode ? "Xem toàn bộ danh sách" : "Bật Chấm liên hoàn →"}
        </button>
      </div>
    )}

    {p.classSubmissions.length === 0 ? (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        Chưa có bài nộp nào trong lớp học này.
      </div>
    ) : p.batchGradingMode && p.isClassTeacher && p.pendingGradingQueue.length === 0 ? (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center text-xs font-bold text-emerald-800 space-y-2">
        <div>Thầy/Cô đã chấm xong toàn bộ bài nộp trong hàng đợi!</div>
        <button
          type="button"
          onClick={() => p.setBatchGradingMode(false)}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-white cursor-pointer"
        >
          Quay lại danh sách đầy đủ
        </button>
      </div>
    ) : (
      (p.batchGradingMode && p.isClassTeacher
        ? [p.pendingGradingQueue[0]]
        : p.classSubmissions
      ).map((sub) => (
        <div key={sub.id} className="rounded-xl border border-slate-200 p-4 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-extrabold text-sm text-slate-900">
                {sub.title} — <span className="text-blue-700">{sub.studentName}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                Đúng {sub.correctCount}/{sub.totalQuestions} câu · Điểm máy:{" "}
                <strong className="font-mono text-slate-800">{sub.autoScore10}/10</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {sub.aiGradingStatus === "completed" && (
                <span className="rounded bg-indigo-100 px-2 py-1 font-mono text-[11px] font-bold text-indigo-800">
                  AI: {sub.aiScore10}/10
                </span>
              )}
              {sub.teacherReviewStatus === "requested" && (
                <span className="rounded bg-amber-100 px-2 py-1 text-[11px] font-extrabold text-amber-800">
                  Đang chờ Thầy chấm
                </span>
              )}
              {sub.teacherReviewStatus === "graded" && (
                <span className="rounded bg-emerald-100 px-2.5 py-1 font-mono text-[11px] font-extrabold text-emerald-800">
                  Điểm chính thức Thầy chốt: {sub.teacherScore10}/10
                </span>
              )}
            </div>
          </div>

          {sub.essayExplanation && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700">
              <div className="font-bold text-slate-900 mb-1">Giải thích tự luận của học sinh:</div>
              <div className="whitespace-pre-line">{sub.essayExplanation}</div>
            </div>
          )}

          {sub.aiFeedback && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-slate-800 space-y-1">
              <div className="font-extrabold text-indigo-900 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Nhận xét của AI (theo Kho Đáp án Chuẩn Thầy duyệt):</span>
              </div>
              <div className="leading-relaxed">
                <MathRenderer text={sub.aiFeedback} />
              </div>
            </div>
          )}

          {sub.teacherFeedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-emerald-950">
              <div className="font-extrabold mb-0.5">Đánh giá chính thức của Giáo viên:</div>
              <p>{sub.teacherFeedback}</p>
            </div>
          )}

          {sub.studentId === p.uid && sub.teacherReviewStatus !== "graded" && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={p.aiGradingId === sub.id}
                onClick={() => p.onRequestAiGrading(sub)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3 py-1.5 font-bold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
              >
                <Bot className="h-3.5 w-3.5" />
                <span>
                  {p.aiGradingId === sub.id
                    ? "AI đang chấm..."
                    : "Nhờ AI Chấm theo Đáp án Chuẩn"}
                </span>
              </button>
              {sub.teacherReviewStatus === "none" && (
                <button
                  type="button"
                  onClick={() => p.onRequestTeacherOfficialGrade(sub.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Gửi Thầy chấm chính thức</span>
                </button>
              )}
            </div>
          )}

          {p.isClassTeacher && sub.teacherReviewStatus !== "graded" && (
            <div className="grid gap-2 sm:grid-cols-12 items-center border-t border-slate-100 pt-3">
              <div className="sm:col-span-3">
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={10}
                  value={p.teacherScoreDraft[sub.id] ?? String(sub.aiScore10 ?? sub.autoScore10)}
                  onChange={(e) =>
                    p.setTeacherScoreDraft((prev) => ({ ...prev, [sub.id]: e.target.value }))
                  }
                  placeholder="Điểm /10"
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono font-bold"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  value={p.teacherFeedbackDraft[sub.id] ?? ""}
                  onChange={(e) =>
                    p.setTeacherFeedbackDraft((prev) => ({ ...prev, [sub.id]: e.target.value }))
                  }
                  placeholder="Nhận xét chính thức gửi học sinh..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={() => p.onTeacherFinalizeGrade(sub)}
                  className="w-full rounded-xl bg-emerald-600 py-1.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Chốt điểm
                </button>
              </div>
            </div>
          )}
        </div>
      ))
    )}
  </div>
);
