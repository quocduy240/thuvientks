import React from "react";
import { CircleDashed, Flame, Snowflake } from "lucide-react";
import type { analyzeMicroSkillWarehouse } from "../vinatest-importer";
import type {
  ExamSubject,
  StreakState,
  StudyGoalConfig,
} from "../vinatest-types";

type MicroSkillList = ReturnType<typeof analyzeMicroSkillWarehouse>;

interface ArenaAnalyticsTabProps {
  studyGoal: StudyGoalConfig;
  onSetStudyGoal: React.Dispatch<React.SetStateAction<StudyGoalConfig>>;
  showGoalEditor: boolean;
  onToggleGoalEditor: () => void;
  daysUntilExam: number;
  streak: StreakState;
  historyLength: number;
  avgMyScore: number;
  subjects: ExamSubject[];
  currentSubject: ExamSubject;
  microSkillStats: MicroSkillList;
  onSelectSubject: (id: string) => void;
  onActivateStreakFreeze: () => void;
  onStartTopicRemediation: () => void;
  onStartMicroSkillSession: (categoryKw: string) => void;
}

export const ArenaAnalyticsTab: React.FC<ArenaAnalyticsTabProps> = ({
  studyGoal,
  onSetStudyGoal,
  showGoalEditor,
  onToggleGoalEditor,
  daysUntilExam,
  streak,
  historyLength,
  avgMyScore,
  subjects,
  currentSubject,
  microSkillStats,
  onSelectSubject,
  onActivateStreakFreeze,
  onStartTopicRemediation,
  onStartMicroSkillSession,
}) => {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-blue-600">Mục tiêu của bạn</span>
            <button
              type="button"
              onClick={onToggleGoalEditor}
              className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
            >
              {showGoalEditor ? "Đóng" : "Chỉnh sửa"}
            </button>
          </div>
          <div className="text-base font-extrabold text-slate-900">{studyGoal.targetExamName}</div>
          <div className="text-xs text-slate-500">Tổ hợp: {studyGoal.targetBlock}</div>
          <div className="pt-1 text-2xl font-extrabold text-emerald-700 font-mono">
            {studyGoal.targetScore} / 10 điểm
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-1.5">
          <div className="text-xs font-bold uppercase text-amber-600">
            Đếm ngược Lịch thi dự kiến
          </div>
          <div className="text-base font-extrabold text-slate-900">
            Ngày thi: {studyGoal.targetExamDate}
          </div>
          <div className="text-xs text-slate-500">Mỗi ngày 1 đề ngắn là đủ để bứt phá</div>
          <div className="pt-1 text-2xl font-extrabold text-amber-600 font-mono">
            Còn lại {daysUntilExam} ngày
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-1.5">
          <div className="text-xs font-bold uppercase text-orange-600">
            Độ chăm chỉ &amp; Streak 3 trạng thái
          </div>
          <div className="text-base font-extrabold text-slate-900">
            Chuỗi hiện tại: {streak.currentStreakDays} ngày liên tiếp
          </div>
          <div className="text-xs text-slate-500">
            Kỷ lục cao nhất: {streak.bestStreakDays} ngày · Thẻ Đóng băng: {streak.freezeTokens}
          </div>
          <div className="pt-1 text-2xl font-extrabold text-blue-700 font-mono">
            Điểm TB: {historyLength > 0 ? `${avgMyScore} / 10` : "Chưa có"}
          </div>
        </div>
      </div>

      {showGoalEditor && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 grid gap-3 sm:grid-cols-4 text-xs">
          <div>
            <label className="mb-1 block font-bold text-slate-700">Tên kỳ thi mục tiêu</label>
            <input
              value={studyGoal.targetExamName}
              onChange={(e) =>
                onSetStudyGoal((prev) => ({ ...prev, targetExamName: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Khối xét tuyển</label>
            <input
              value={studyGoal.targetBlock}
              onChange={(e) =>
                onSetStudyGoal((prev) => ({ ...prev, targetBlock: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Ngày thi dự kiến</label>
            <input
              type="date"
              value={studyGoal.targetExamDate}
              onChange={(e) =>
                onSetStudyGoal((prev) => ({ ...prev, targetExamDate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Điểm mục tiêu</label>
            <input
              type="number"
              step="0.1"
              min={1}
              max={10}
              value={studyGoal.targetScore}
              onChange={(e) =>
                onSetStudyGoal((prev) => ({
                  ...prev,
                  targetScore: Number(e.target.value) || 9.0,
                }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono font-bold"
            />
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Lịch Streak Tuần Này (3 Trạng thái: STREAK · FREEZE · NOT_STREAK)
            </h3>
            <p className="text-xs text-slate-500">
              Hoàn thành 1 bài luyện tập mỗi ngày để đạt STREAK, hoặc dùng FREEZE để bảo toàn chuỗi ngày học.
            </p>
          </div>
          <button
            type="button"
            onClick={onActivateStreakFreeze}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 cursor-pointer"
          >
            <Snowflake className="h-3.5 w-3.5" />
            <span>Kích hoạt FREEZE hôm nay</span>
          </button>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {streak.weeklyDays.map((day) => {
            const isStreak = day.status === "STREAK";
            const isFreeze = day.status === "FREEZE";
            return (
              <div
                key={day.date}
                className={`flex flex-col items-center justify-center rounded-xl border p-2.5 text-center ${
                  isStreak
                    ? "border-orange-300 bg-orange-50 text-orange-900"
                    : isFreeze
                      ? "border-sky-300 bg-sky-50 text-sky-900"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                <span className="text-xs font-extrabold">{day.label}</span>
                <div className="my-1">
                  {isStreak ? (
                    <Flame className="h-4 w-4 text-orange-600" />
                  ) : isFreeze ? (
                    <Snowflake className="h-4 w-4 text-sky-600" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-slate-400" />
                  )}
                </div>
                <span className="text-[10px] font-bold font-mono">{day.status}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Trợ lý Phân tích Điểm Mạnh &amp; Điểm Yếu theo Chương / Bài học ({currentSubject.name})
            </h3>
            <p className="text-xs text-slate-500">
              Các chương có tỷ lệ đúng dưới 70% được đánh dấu để bạn bấm luyện bù ngay.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectSubject(sub.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  currentSubject.id === sub.id
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {sub.name}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 font-extrabold uppercase">
              <tr>
                <th className="p-3 text-left">Chương &amp; Các bài học thành phần</th>
                <th className="p-3 text-right w-28">Đã làm</th>
                <th className="p-3 text-right w-36">Tỷ lệ đúng (%)</th>
                <th className="p-3 text-right w-40">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {currentSubject.topics.map((tp) => {
                const acc = tp.accuracyPct ?? 75;
                const isWeak = acc < 70;
                return (
                  <tr key={tp.id} className={isWeak ? "bg-red-50/30" : "hover:bg-slate-50"}>
                    <td className="p-3">
                      <div className="font-extrabold text-sm text-slate-900">{tp.title}</div>
                      {tp.subTopics && tp.subTopics.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {tp.subTopics.map((st) => (
                            <span key={st} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                              • {st}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-700">
                      {tp.attemptedCount ?? 10} / {tp.questionCount} câu
                    </td>
                    <td className="p-3 text-right">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 font-extrabold ${
                          isWeak
                            ? "bg-red-100 text-red-800"
                            : acc >= 80
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {acc}% {isWeak ? "Cần bù lỗ hổng" : "Vững"}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={onStartTopicRemediation}
                        className={`rounded-lg px-3 py-1.5 font-bold text-white cursor-pointer ${
                          isWeak ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"
                        }`}
                      >
                        {isWeak ? "Luyện bù lỗ hổng" : "Luyện nâng cao"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Kho Dữ Liệu Dạng Toán Vi Mô (Micro-Skill &amp; Bloom Taxonomy) — Môn {currentSubject.name}
            </h3>
            <p className="text-xs text-slate-500">
              Phân loại chi tiết theo Khối lớp, Chương, Bài học và Dạng toán cụ thể để luyện bù chuyên sâu.
            </p>
          </div>
          <span className="rounded-lg bg-indigo-50 px-3 py-1 text-xs font-extrabold text-indigo-800">
            {microSkillStats.length} dạng toán vi mô đã lập chỉ mục
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 font-extrabold uppercase">
              <tr>
                <th className="p-2.5 text-left">Khối</th>
                <th className="p-2.5 text-left">Chương &amp; Bài học SGK</th>
                <th className="p-2.5 text-left">Dạng toán vi mô (questionCategory)</th>
                <th className="p-2.5 text-center">Mức độ Bloom</th>
                <th className="p-2.5 text-right">Cấu trúc câu (P.I / P.II / P.III)</th>
                <th className="p-2.5 text-right">Luyện chuyên sâu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {microSkillStats.slice(0, 25).map((ms, idx) => (
                <tr key={`${ms.questionCategory}-${idx}`} className="hover:bg-slate-50">
                  <td className="p-2.5 font-mono font-bold text-slate-700">{ms.grade}</td>
                  <td className="p-2.5">
                    <div className="font-semibold text-slate-900 capitalize">{ms.chapter}</div>
                    <div className="text-[11px] text-slate-500 capitalize">{ms.topic}</div>
                  </td>
                  <td className="p-2.5 font-bold text-indigo-900 capitalize">{ms.questionCategory}</td>
                  <td className="p-2.5 text-center">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {ms.difficulty}
                    </span>
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-600">
                    {ms.totalQuestions} câu ({ms.mcqCount} MCQ · {ms.trueFalseCount} Đ/S · {ms.shortAnswerCount} TLN)
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onStartMicroSkillSession(ms.questionCategory)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      Luyện dạng này
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
