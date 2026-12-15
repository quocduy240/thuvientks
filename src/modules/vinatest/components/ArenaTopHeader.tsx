import React from "react";
import {
  BarChart3,
  BookOpen,
  Clock,
  FileText,
  Flame,
  History,
  Snowflake,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
  Wand2,
  X,
} from "lucide-react";
import type { StarRulesConfig, StreakState } from "../vinatest-types";
import type { ArenaNavTab } from "../types/arenaUiTypes";

interface ArenaTopHeaderProps {
  displayName: string;
  stars: number;
  xp: number;
  streak: StreakState;
  daysUntilExam: number;
  referralCode: string;
  tracksCount: number;
  historyCount: number;
  activeNav: ArenaNavTab;
  streakNotice: string;
  sessionNotice: string;
  showStarRulesModal: boolean;
  starRules: StarRulesConfig;
  onSetShowStarRulesModal: (open: boolean) => void;
  onActivateStreakFreeze: () => void;
  onOpenTeacherStudio?: () => void;
  onOpenClassrooms?: () => void;
  onClearStreakNotice: () => void;
  onClearSessionNotice: () => void;
  onSelectNav: (nav: ArenaNavTab) => void;
  onStartPvp: () => void;
}

export const ArenaTopHeader: React.FC<ArenaTopHeaderProps> = ({
  displayName,
  stars,
  xp,
  streak,
  daysUntilExam,
  referralCode,
  tracksCount,
  historyCount,
  activeNav,
  streakNotice,
  sessionNotice,
  showStarRulesModal,
  starRules,
  onSetShowStarRulesModal,
  onActivateStreakFreeze,
  onOpenTeacherStudio,
  onOpenClassrooms,
  onClearStreakNotice,
  onClearSessionNotice,
  onSelectNav,
  onStartPvp,
}) => {
  return (
    <>
      <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-700 text-lg font-extrabold text-white">
              {displayName
                .split(" ")
                .slice(-2)
                .map((w) => w[0])
                .join("")
                .toUpperCase() || "KS"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base md:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {displayName}
                </h2>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => onSetShowStarRulesModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:text-amber-200 hover:bg-amber-200 cursor-pointer font-mono tabular-nums"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />
                  <span>{stars} sao</span>
                </button>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{xp} XP</span>
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-extrabold font-mono tabular-nums ${
                    streak.todayStatus === "STREAK"
                      ? "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200"
                      : streak.todayStatus === "FREEZE"
                        ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {streak.todayStatus === "FREEZE" ? (
                    <Snowflake className="h-3.5 w-3.5" />
                  ) : (
                    <Flame className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {streak.currentStreakDays} ngày ({streak.todayStatus})
                  </span>
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Còn {daysUntilExam} ngày tới kỳ thi</span>
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold">Mã GT: {referralCode}</span>
                <button
                  type="button"
                  onClick={() => onSetShowStarRulesModal(true)}
                  className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Quy tắc sao &amp; Giới thiệu
                </button>
                <button
                  type="button"
                  onClick={onActivateStreakFreeze}
                  className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <Snowflake className="h-3.5 w-3.5" />
                  <span>Đóng băng Streak ({streak.freezeTokens} thẻ)</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenTeacherStudio && (
              <button
                type="button"
                onClick={onOpenTeacherStudio}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Xưởng Đề GV</span>
              </button>
            )}
            {onOpenClassrooms && (
              <button
                type="button"
                onClick={onOpenClassrooms}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-blue-400 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5 text-blue-600" />
                <span>Lớp Học Cloud</span>
              </button>
            )}
          </div>
        </div>

        {streakNotice && (
          <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/50 px-3 py-2 text-xs font-semibold text-sky-900 dark:text-sky-100">
            <span>{streakNotice}</span>
            <button type="button" onClick={onClearStreakNotice} className="text-sky-700 dark:text-sky-300 hover:underline cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {sessionNotice && (
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-100">
            <span>{sessionNotice}</span>
            <button type="button" onClick={onClearSessionNotice} className="text-amber-700 dark:text-amber-300 hover:underline cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-slate-200 dark:border-slate-700 pt-3 text-xs font-bold">
          <button
            type="button"
            onClick={() => onSelectNav("tracks")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition cursor-pointer ${
              activeNav === "tracks"
                ? "bg-blue-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            <span>Lộ trình &amp; Phòng thi ({tracksCount})</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectNav("catalog")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition cursor-pointer ${
              activeNav === "catalog"
                ? "bg-blue-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Kho 2.067 Đề Thi</span>
          </button>
          <button
            type="button"
            onClick={onStartPvp}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition cursor-pointer bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-amber-100"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Thách đấu 5 câu</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectNav("analytics")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition cursor-pointer ${
              activeNav === "analytics"
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Vi kỹ năng &amp; Điểm yếu</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectNav("matrix")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition cursor-pointer ${
              activeNav === "matrix"
                ? "bg-indigo-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Rút đề Ma trận &amp; In Word/PDF</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectNav("history")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition cursor-pointer ${
              activeNav === "history"
                ? "bg-blue-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Lịch sử thi ({historyCount})</span>
          </button>
        </div>
      </div>

      {showStarRulesModal && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-xs space-y-3">
          <div className="flex items-center justify-between border-b border-amber-200 pb-2">
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-950">
              <Star className="h-4 w-4 text-amber-600 fill-amber-500" />
              <span>Quy tắc tính Sao &amp; Quyền lợi Mã giới thiệu ({referralCode})</span>
            </h3>
            <button
              type="button"
              onClick={() => onSetShowStarRulesModal(false)}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-amber-900 cursor-pointer"
            >
              Đóng
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-white p-3.5 border border-amber-200">
              <div className="font-bold text-amber-900 mb-1.5">
                1. Thưởng Sao khi Thi thử đề THPT &amp; Thách đấu:
              </div>
              <ul className="space-y-1 text-slate-700">
                {starRules.mockExamRewards.map((r) => (
                  <li key={r.badge}>
                    • Điểm từ <strong>{r.minScore} – {r.maxScore}</strong> ({r.badge}): Nhận{" "}
                    <strong>+{r.stars} sao</strong>
                  </li>
                ))}
                <li>
                  • Thắng phòng <strong>Thách đấu nhận sao (5 câu)</strong>: Nhận{" "}
                  <strong>+{starRules.pvpBattleRewards.winnerStars} sao</strong>
                </li>
              </ul>
            </div>
            <div className="rounded-xl bg-white p-3.5 border border-amber-200">
              <div className="font-bold text-amber-900 mb-1.5">
                2. Giới thiệu bạn bè &amp; Đóng băng Streak:
              </div>
              <p className="text-slate-700 leading-relaxed">
                Khi bạn bè nhập Mã giới thiệu <strong>{referralCode}</strong>, cả hai nhận ngay{" "}
                <strong>+{starRules.referralRewardStars} sao</strong>. Bạn có thể dùng{" "}
                <strong>10 sao</strong> hoặc thẻ <strong>Đóng băng (FREEZE)</strong> để bảo toàn
                chuỗi ngày học nếu nghỉ 1 ngày.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
