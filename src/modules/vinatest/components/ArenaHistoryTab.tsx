import React from "react";
import { Award } from "lucide-react";
import type { ExamAttemptRecord } from "../vinatest-types";

interface ArenaHistoryTabProps {
  history: ExamAttemptRecord[];
}

export const ArenaHistoryTab: React.FC<ArenaHistoryTabProps> = ({ history }) => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
      <h3 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
        <Award className="h-4 w-4 text-amber-600" />
        <span>Lịch sử làm bài &amp; Nhận Sao</span>
      </h3>
      {history.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500">
          Bạn chưa có lượt làm bài nào. Hãy chọn một lộ trình hoặc vào phòng Thách đấu 5 câu để nhận Sao và tích lũy XP!
        </p>
      ) : (
        <div className="space-y-2">
          {history.map((h) => (
            <div
              key={h.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-slate-900 dark:text-slate-100">{h.title}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Thời gian: {h.completedAt} · Đạt {h.correctCount}/{h.totalQuestions} điểm câu
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                  <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 font-extrabold text-emerald-800 dark:text-emerald-200">
                    Thầy/Cô: {(h.teacherScore10 ?? h.score10).toFixed(1)}/10
                  </span>
                  {typeof h.aiScore10 === "number" && (
                    <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 font-extrabold text-indigo-800 dark:text-indigo-200">
                      AI: {h.aiScore10.toFixed(1)}/10
                    </span>
                  )}
                  <span className="rounded-lg bg-amber-100 dark:bg-amber-950/60 px-3 py-1 font-extrabold text-amber-900 dark:text-amber-200">
                    +{h.starsEarned} sao
                  </span>
                  {h.xpEarned && (
                    <span className="rounded-lg bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 font-bold text-blue-800 dark:text-blue-200">
                      +{h.xpEarned} XP
                    </span>
                  )}
                </div>
              </div>
              {(h.aiPraiseMessage || h.aiEncouragementMessage) && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-2.5 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                  {h.aiPraiseMessage && (
                    <div>
                      <strong className="text-emerald-700 dark:text-emerald-300">Lời khen AI: </strong>
                      {h.aiPraiseMessage}
                    </div>
                  )}
                  {h.aiEncouragementMessage && (
                    <div>
                      <strong className="text-amber-700 dark:text-amber-300">Động viên: </strong>
                      {h.aiEncouragementMessage}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
