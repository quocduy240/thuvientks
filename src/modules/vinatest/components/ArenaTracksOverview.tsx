import React from "react";
import { CheckCircle2 } from "lucide-react";
import type {
  ExamSubject,
  ExamTrack,
  PracticeExecutionMode,
  QuestionKind,
  StreakState,
  StudyGoalConfig,
  VinaTestDataLibrary,
} from "../vinatest-types";
import type { ArenaNavTab } from "../types/arenaUiTypes";

interface ArenaTracksOverviewProps {
  library: VinaTestDataLibrary;
  currentTrack: ExamTrack;
  trackSubjects: ExamSubject[];
  currentSubject: ExamSubject;
  statsTab: "community" | "personal";
  onSetStatsTab: (t: "community" | "personal") => void;
  historyLength: number;
  avgMyScore: number;
  studyGoal: StudyGoalConfig;
  streak: StreakState;
  selectedMode: "overview" | "topic" | "mock_exam" | "pvp_battle";
  pvpFilterKind: "all" | QuestionKind;
  onSetPvpFilterKind: (k: "all" | QuestionKind) => void;
  onSelectTrack: (track: ExamTrack) => void;
  onSelectSubject: (subjectId: string) => void;
  onSelectNav: (nav: ArenaNavTab) => void;
  onShowStarRules: () => void;
  onStartSession: (
    mode: "topic" | "mock_exam" | "pvp_battle",
    execMode: PracticeExecutionMode,
    filterKind?: "all" | QuestionKind,
  ) => void;
}

export const ArenaTracksOverview: React.FC<ArenaTracksOverviewProps> = ({
  library,
  currentTrack,
  trackSubjects,
  currentSubject,
  statsTab,
  onSetStatsTab,
  historyLength,
  avgMyScore,
  studyGoal,
  streak,
  selectedMode,
  pvpFilterKind,
  onSetPvpFilterKind,
  onSelectTrack,
  onSelectSubject,
  onSelectNav,
  onShowStarRules,
  onStartSession,
}) => {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase text-slate-700">
              Thống kê Luyện tập môn {currentSubject.name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              <span>Cộng đồng đang luyện thi tích cực</span>
            </span>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => onSetStatsTab("community")}
              className={`rounded-lg px-3 py-1 transition cursor-pointer ${
                statsTab === "community" ? "bg-white text-blue-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              Cộng đồng
            </button>
            <button
              type="button"
              onClick={() => onSetStatsTab("personal")}
              className={`rounded-lg px-3 py-1 transition cursor-pointer ${
                statsTab === "personal" ? "bg-white text-blue-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              Của bạn
            </button>
          </div>
        </div>

        {statsTab === "community" ? (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-lg font-extrabold text-blue-700 font-mono">
                {library.documentRepository.length.toLocaleString("vi-VN")}
              </div>
              <div className="text-[11px] text-slate-500">Đề thi trong Thư viện</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-lg font-extrabold text-indigo-700 font-mono">
                {library.questions.length.toLocaleString("vi-VN")}
              </div>
              <div className="text-[11px] text-slate-500">Câu hỏi chuẩn hóa LaTeX</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-lg font-extrabold text-emerald-700 font-mono">
                {library.subjects.length}
              </div>
              <div className="text-[11px] text-slate-500">Môn học GDPT 2018</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-lg font-extrabold text-amber-700 font-mono">
                {historyLength > 0 ? `${avgMyScore} / 10` : "—"}
              </div>
              <div className="text-[11px] text-slate-500">Điểm TB thực tế</div>
            </div>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
            <div className="rounded-xl bg-blue-50/60 p-3">
              <div className="text-lg font-extrabold text-blue-700 font-mono">
                {avgMyScore} / 10
              </div>
              <div className="text-[11px] text-slate-600">Điểm TB của bạn</div>
            </div>
            <div className="rounded-xl bg-blue-50/60 p-3">
              <div className="text-lg font-extrabold text-indigo-700 font-mono">
                {historyLength}
              </div>
              <div className="text-[11px] text-slate-600">Bài bạn đã hoàn thành</div>
            </div>
            <div className="rounded-xl bg-blue-50/60 p-3">
              <div className="text-lg font-extrabold text-emerald-700 font-mono">
                {studyGoal.targetScore} / 10
              </div>
              <div className="text-[11px] text-slate-600">Mục tiêu đã đặt</div>
            </div>
            <div className="rounded-xl bg-blue-50/60 p-3">
              <div className="text-lg font-extrabold text-orange-600 font-mono">
                {streak.currentStreakDays} ngày
              </div>
              <div className="text-[11px] text-slate-600">
                Trạng thái hôm nay: {streak.todayStatus}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {library.tracks.map((tr) => {
          const active = tr.id === currentTrack.id;
          return (
            <button
              key={tr.id}
              type="button"
              onClick={() => onSelectTrack(tr)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                active
                  ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20"
                  : "border-slate-200 bg-white hover:border-blue-300"
              }`}
            >
              <div>
                <span className="inline-block rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-extrabold text-blue-800">
                  Khối Lớp {tr.gradeLevel}
                </span>
                <h3 className="mt-2 text-base font-extrabold text-slate-900">{tr.title}</h3>
                <p className="mt-1 text-xs text-slate-600 line-clamp-2">{tr.subtitle}</p>
              </div>
              <div className="mt-3 text-xs font-bold text-blue-700">
                {tr.subjects.length} môn trọng tâm →
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase text-slate-500">Chọn môn học:</span>
          {trackSubjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onSelectSubject(sub.id)}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                currentSubject.id === sub.id
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400"
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectNav("catalog")}
            className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
          >
            Mở Kho 2.067 đề thi →
          </button>
          <button
            type="button"
            onClick={() => onSelectNav("analytics")}
            className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
          >
            Xem Bản đồ Điểm Mạnh / Điểm Yếu →
          </button>
        </div>
      </div>

      {selectedMode === "overview" && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <span className="inline-block rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
                Chế độ 1 · Vừa học vừa chill
              </span>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">
                Luyện từng câu &amp; Giải thích 4 bước
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Không áp lực thời gian. Làm từng câu, bấm <strong>Check đáp án</strong> để xem
                lời giải tư duy 4 bước và hỏi Gia sư AI Socratic ngay.
              </p>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                {currentSubject.topics.slice(0, 4).map((tp) => (
                  <li key={tp.id} className="truncate">
                    • {tp.title}{" "}
                    <span className="text-slate-400">({tp.questionCount} câu)</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onStartSession("topic", "chill_step")}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Bắt đầu &quot;Vừa học vừa chill&quot; →
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-blue-200 bg-white p-5 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-blue-100 px-2.5 py-1 text-xs font-extrabold text-blue-800">
                  Chế độ 2 · Học thi nghiêm túc
                </span>
                <button
                  type="button"
                  onClick={onShowStarRules}
                  className="text-xs font-bold text-amber-600 hover:underline cursor-pointer"
                >
                  Quy tắc tính sao
                </button>
              </div>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">
                Phòng Thi Thử THPT (Ma trận 3 Phần)
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Mô phỏng phòng thi máy CBT 90 phút: Có <strong>Máy tính Casio fx-580VN X</strong>,{" "}
                <strong>Bảng Nháp</strong>, đủ 3 phần (MCQ + Đúng/Sai lũy tiến + Trả lời ngắn).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartSession("mock_exam", "serious_timed")}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 cursor-pointer"
            >
              Vào phòng Thi nghiêm túc →
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-amber-300 bg-amber-50/40 p-5 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-amber-200 px-2.5 py-1 text-xs font-extrabold text-amber-900">
                  Chế độ 3 · PvP 5 câu
                </span>
                <button
                  type="button"
                  onClick={onShowStarRules}
                  className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
                >
                  Quy tắc tính sao
                </button>
              </div>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">
                Thi đấu nhận sao (5 câu ngắn)
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Phòng thi nhanh 5 phút / 5 câu. Cho phép tách riêng{" "}
                <strong>Chỉ ôn Lý thuyết</strong> để rèn phản xạ ghi điểm nhanh.
              </p>
              <div className="mt-3 space-y-1.5 text-xs">
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    checked={pvpFilterKind === "theory"}
                    onChange={() => onSetPvpFilterKind("theory")}
                  />
                  <span>Chỉ câu hỏi Lý thuyết (Phản xạ nhanh)</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    checked={pvpFilterKind === "all"}
                    onChange={() => onSetPvpFilterKind("all")}
                  />
                  <span>Tổng hợp Lý thuyết + Bài tập tính toán</span>
                </label>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStartSession("pvp_battle", "pvp_5q", pvpFilterKind)}
              className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Vào phòng Thách đấu 5 câu →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
