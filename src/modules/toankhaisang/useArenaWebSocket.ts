import { useCallback, useEffect, useRef, useState } from "react";

export interface ArenaLivePlayer {
  uid: string;
  displayName: string;
  score: number;
  answeredCount: number;
  streak: number;
  cheatFlags: number;
  connected: boolean;
}

export interface ArenaLiveProctorAlert {
  uid: string;
  displayName: string;
  eventType: string;
  at: string;
}

export type ArenaConnectionState = "idle" | "connecting" | "live" | "offline_fallback";

interface UseArenaWebSocketOptions {
  enabled: boolean;
  matchId: string;
  uid: string;
  displayName: string;
  onEnded?: (leaderboard: ArenaLivePlayer[]) => void;
}

function buildArenaWebSocketUrl(matchId: string, uid: string, displayName: string): string {
  const configuredWorker = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_CLOUDFLARE_WORKER_URL || ""
  ).replace(/\/+$/, "");

  const path = `/api/cf/arena/${encodeURIComponent(matchId)}/ws?uid=${encodeURIComponent(
    uid,
  )}&name=${encodeURIComponent(displayName)}`;

  if (configuredWorker && /^https?:\/\//i.test(configuredWorker)) {
    return `${configuredWorker.replace(/^http/i, "ws")}${path}`;
  }

  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}${path}`;
}

export function useArenaWebSocket({
  enabled,
  matchId,
  uid,
  displayName,
  onEnded,
}: UseArenaWebSocketOptions) {
  const [connectionState, setConnectionState] = useState<ArenaConnectionState>("idle");
  const [roomStatus, setRoomStatus] = useState<"waiting" | "active" | "finished">("waiting");
  const [leaderboard, setLeaderboard] = useState<ArenaLivePlayer[]>([]);
  const [proctorAlerts, setProctorAlerts] = useState<ArenaLiveProctorAlert[]>([]);
  const [localTabSwitches, setLocalTabSwitches] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const closedIntentionallyRef = useRef<boolean>(false);
  const openedOnceRef = useRef<boolean>(false);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const sock = wsRef.current;
    if (sock && sock.readyState === WebSocket.OPEN) {
      sock.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!enabled) {
      closedIntentionallyRef.current = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnectionState("idle");
      return;
    }

    closedIntentionallyRef.current = false;
    openedOnceRef.current = false;
    reconnectAttemptRef.current = 0;

    const connect = () => {
      if (closedIntentionallyRef.current) return;
      setConnectionState("connecting");

      let sock: WebSocket;
      try {
        const wsUrl = buildArenaWebSocketUrl(matchId, uid || "guest", displayName || "Học viên");
        sock = new WebSocket(wsUrl);
      } catch {
        setConnectionState("offline_fallback");
        return;
      }

      wsRef.current = sock;

      sock.onopen = () => {
        openedOnceRef.current = true;
        reconnectAttemptRef.current = 0;
        setConnectionState("live");
        sock.send(
          JSON.stringify({
            type: "JOIN",
            uid,
            displayName,
          }),
        );
      };

      sock.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data || "{}")) as {
            type?: string;
            status?: "waiting" | "active" | "finished";
            leaderboard?: ArenaLivePlayer[];
            alerts?: ArenaLiveProctorAlert[];
            alert?: ArenaLiveProctorAlert;
          };

          if (msg.type === "ROOM_STATE") {
            if (msg.status) setRoomStatus(msg.status);
            if (Array.isArray(msg.leaderboard)) setLeaderboard(msg.leaderboard);
            if (Array.isArray(msg.alerts)) setProctorAlerts(msg.alerts);
          } else if (msg.type === "LEADERBOARD_UPDATE") {
            if (msg.status) setRoomStatus(msg.status);
            if (Array.isArray(msg.leaderboard)) setLeaderboard(msg.leaderboard);
          } else if (msg.type === "PROCTOR_ALERT") {
            if (msg.alert) {
              setProctorAlerts((prev) => [...prev.slice(-19), msg.alert!]);
            }
            if (Array.isArray(msg.leaderboard)) setLeaderboard(msg.leaderboard);
          } else if (msg.type === "MATCH_FINISHED") {
            setRoomStatus("finished");
            if (Array.isArray(msg.leaderboard)) {
              setLeaderboard(msg.leaderboard);
              onEndedRef.current?.(msg.leaderboard);
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      sock.onerror = () => {
        // Error handler delegates fallback/reconnect to onclose
      };

      sock.onclose = () => {
        if (closedIntentionallyRef.current) return;
        const attempt = reconnectAttemptRef.current;
        if (!openedOnceRef.current && attempt >= 1) {
          setConnectionState("offline_fallback");
          return;
        }
        if (attempt >= 3) {
          setConnectionState("offline_fallback");
          return;
        }
        const delayMs = Math.min(15000, 1000 * 2 ** attempt);
        reconnectAttemptRef.current = attempt + 1;
        setConnectionState("connecting");
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      closedIntentionallyRef.current = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled, matchId, uid, displayName]);

  useEffect(() => {
    if (!enabled) return;

    const recordAntiCheat = (eventType: "tab_switch" | "window_blur") => {
      setLocalTabSwitches((n) => n + 1);
      sendRaw({
        type: "ANTI_CHEAT_EVENT",
        uid,
        displayName,
        eventType,
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        recordAntiCheat("tab_switch");
      }
    };

    const handleBlur = () => {
      recordAntiCheat("window_blur");
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
    };
  }, [enabled, uid, displayName, sendRaw]);

  const sendAnswerSubmit = useCallback(
    (isCorrect: boolean, points = 10) => {
      sendRaw({
        type: "SUBMIT_ANSWER",
        uid,
        displayName,
        isCorrect,
        points,
      });
    },
    [uid, displayName, sendRaw],
  );

  const sendEndMatch = useCallback(() => {
    sendRaw({
      type: "END_MATCH",
      uid,
      displayName,
    });
  }, [uid, displayName, sendRaw]);

  return {
    connectionState,
    roomStatus,
    leaderboard,
    proctorAlerts,
    localTabSwitches,
    sendAnswerSubmit,
    sendEndMatch,
  };
}
