import React, { useState } from "react";
import { AlertTriangle, Check, Copy, Radio, ShieldAlert, Trophy, Users } from "lucide-react";
import type {
  ArenaConnectionState,
  ArenaLivePlayer,
  ArenaLiveProctorAlert,
} from "../../toankhaisang/useArenaWebSocket";

interface ArenaLiveRoomBarProps {
  matchId: string;
  onChangeMatchId: (nextMatchId: string) => void;
  connectionState: ArenaConnectionState;
  roomStatus: "waiting" | "active" | "finished";
  leaderboard: ArenaLivePlayer[];
  proctorAlerts: ArenaLiveProctorAlert[];
  localTabSwitches: number;
  currentUid: string;
}

export const ArenaLiveRoomBar: React.FC<ArenaLiveRoomBarProps> = ({
  matchId,
  onChangeMatchId,
  connectionState,
  roomStatus,
  leaderboard,
  proctorAlerts,
  localTabSwitches,
  currentUid,
}) => {
  const [roomInput, setRoomInput] = useState(matchId);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    if (cleaned) onChangeMatchId(cleaned);
  };

  const handleCopyInvite = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}?match=${encodeURIComponent(matchId)}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      aria-label="Phòng thi đấu trực tiếp 1v1 và Giám sát chống chuyển tab"
      className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-extrabold ${
              connectionState === "live"
                ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200"
                : connectionState === "connecting"
                  ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>
              {connectionState === "live"
                ? `Phòng Live WebSocket (${roomStatus === "finished" ? "Đã kết thúc" : "Đang đấu"})`
                : connectionState === "connecting"
                  ? "Đang kết nối phòng đấu..."
                  : "Chế độ thi cá nhân · Giám sát chống chuyển tab cục bộ"}
            </span>
          </span>

          <span className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-mono font-bold text-slate-800 dark:text-slate-100">
            <Users className="h-3.5 w-3.5 text-indigo-600" />
            <span>{leaderboard.length} thí sinh</span>
          </span>
        </div>

        <form onSubmit={handleJoinRoom} className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value)}
            aria-label="Mã phòng đấu Arena"
            placeholder="Mã phòng..."
            className="min-h-[40px] w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="min-h-[40px] rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
          >
            Vào phòng
          </button>
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-50 cursor-pointer"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedLink ? "Đã chép link" : "Mời bạn 1v1"}</span>
          </button>
        </form>
      </div>

      {leaderboard.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {leaderboard.map((player, idx) => (
            <div
              key={player.uid}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                player.uid === currentUid
                  ? "border-indigo-400 bg-white dark:bg-slate-900 font-bold"
                  : "border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-100 dark:bg-indigo-900 text-[11px] font-extrabold text-indigo-800 dark:text-indigo-200">
                  {idx === 0 ? <Trophy className="h-3 w-3" /> : idx + 1}
                </span>
                <span className="truncate text-slate-900 dark:text-slate-100">
                  {player.displayName}
                  {player.uid === currentUid ? " (Bạn)" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono">
                <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                  {player.score}đ
                </span>
                {player.cheatFlags > 0 && (
                  <span
                    title="Số lần cảnh báo rời tab"
                    className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700"
                  >
                    <ShieldAlert className="h-3 w-3" />
                    {player.cheatFlags}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {(localTabSwitches > 0 || proctorAlerts.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-bold">
            Giám sát phòng thi: ghi nhận {localTabSwitches} lần rời tab/cửa sổ ở máy bạn
            {proctorAlerts.length > 0
              ? ` · Sự kiện gần nhất: ${proctorAlerts[proctorAlerts.length - 1]?.displayName} (${proctorAlerts[proctorAlerts.length - 1]?.eventType})`
              : "."}
          </span>
        </div>
      )}
    </section>
  );
};
