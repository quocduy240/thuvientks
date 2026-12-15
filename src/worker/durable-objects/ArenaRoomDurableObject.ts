/**
 * Cloudflare Durable Object: Live Arena 1v1 & Classroom Proctor Room
 * Uses WebSocket Hibernation API with zero Node dependencies.
 */

import type { D1Database } from "../types";

declare const WebSocketPair: {
  new (): { 0: WebSocket; 1: WebSocket };
};

interface DurableObjectStorageShim {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T = unknown>(key: string, value: T): Promise<void>;
}

interface DurableObjectStateShim {
  storage: DurableObjectStorageShim;
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}

interface HibernatingWebSocket extends WebSocket {
  serializeAttachment(attachment: unknown): void;
  deserializeAttachment(): unknown;
}

interface ArenaPlayerState {
  uid: string;
  displayName: string;
  score: number;
  answeredCount: number;
  streak: number;
  cheatFlags: number;
  connected: boolean;
}

interface ArenaProctorAlert {
  uid: string;
  displayName: string;
  eventType: string;
  at: string;
}

interface ArenaRoomState {
  matchId: string;
  tenantId: string;
  mode: "pvp_1v1" | "class_live";
  status: "waiting" | "active" | "finished";
  startedAt: string;
  endedAt?: string;
  players: Record<string, ArenaPlayerState>;
  alerts: ArenaProctorAlert[];
}

interface ArenaDurableObjectEnv {
  DB?: D1Database;
}

export class ArenaRoomDurableObject {
  private ctx: DurableObjectStateShim;
  private env: ArenaDurableObjectEnv;
  private room: ArenaRoomState | null = null;

  constructor(ctx: DurableObjectStateShim, env: ArenaDurableObjectEnv) {
    this.ctx = ctx;
    this.env = env;
  }

  private async ensureRoom(matchIdHint = "arena-room", tenantIdHint = "tks-national"): Promise<ArenaRoomState> {
    if (this.room) return this.room;
    const stored = await this.ctx.storage.get<ArenaRoomState>("room");
    if (stored) {
      this.room = stored;
      return stored;
    }
    const fresh: ArenaRoomState = {
      matchId: matchIdHint,
      tenantId: tenantIdHint,
      mode: "pvp_1v1",
      status: "waiting",
      startedAt: new Date().toISOString(),
      players: {},
      alerts: [],
    };
    this.room = fresh;
    await this.ctx.storage.put("room", fresh);
    return fresh;
  }

  private broadcast(payload: Record<string, unknown>) {
    const serialized = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      try {
        sock.send(serialized);
      } catch {
        // Ignore closed socket during broadcast
      }
    }
  }

  private buildLeaderboard(room: ArenaRoomState): ArenaPlayerState[] {
    return Object.values(room.players).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.streak - a.streak;
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }

    const url = new URL(request.url);
    const matchId = url.pathname.split("/").filter(Boolean).slice(-2, -1)[0] || url.searchParams.get("matchId") || "arena-room";
    const tenantId = url.searchParams.get("tenantId") || "tks-national";
    const uid = (url.searchParams.get("uid") || `guest-${crypto.randomUUID().slice(0, 8)}`).slice(0, 64);
    const displayName = (url.searchParams.get("name") || "Học viên").slice(0, 64);

    const room = await this.ensureRoom(matchId, tenantId);
    if (!room.players[uid]) {
      room.players[uid] = {
        uid,
        displayName,
        score: 0,
        answeredCount: 0,
        streak: 0,
        cheatFlags: 0,
        connected: true,
      };
    } else {
      room.players[uid].connected = true;
      if (displayName) room.players[uid].displayName = displayName;
    }
    if (room.status === "waiting" && Object.keys(room.players).length >= 1) {
      room.status = "active";
    }
    await this.ctx.storage.put("room", room);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server, [uid]);
    (server as unknown as HibernatingWebSocket).serializeAttachment({ uid, displayName });

    try {
      server.send(
        JSON.stringify({
          type: "ROOM_STATE",
          matchId: room.matchId,
          status: room.status,
          leaderboard: this.buildLeaderboard(room),
          alerts: room.alerts.slice(-10),
        }),
      );
    } catch {
      // Ignore send error
    }

    this.broadcast({
      type: "LEADERBOARD_UPDATE",
      matchId: room.matchId,
      status: room.status,
      leaderboard: this.buildLeaderboard(room),
    });

    return new Response(null, { status: 101, webSocket: client } as ResponseInit & { webSocket: WebSocket });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const raw = typeof message === "string" ? message : new TextDecoder().decode(message);
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const attachment = (ws as unknown as HibernatingWebSocket).deserializeAttachment() as
      | { uid?: string; displayName?: string }
      | null;
    const room = await this.ensureRoom();
    const uid = String(parsed.uid || attachment?.uid || "guest").slice(0, 64);
    const displayName = String(parsed.displayName || attachment?.displayName || "Học viên").slice(0, 64);

    if (!room.players[uid]) {
      room.players[uid] = {
        uid,
        displayName,
        score: 0,
        answeredCount: 0,
        streak: 0,
        cheatFlags: 0,
        connected: true,
      };
    }

    const msgType = String(parsed.type || "");
    if (msgType === "JOIN") {
      room.players[uid].connected = true;
      room.players[uid].displayName = displayName;
      room.status = "active";
      await this.ctx.storage.put("room", room);
      this.broadcast({
        type: "LEADERBOARD_UPDATE",
        matchId: room.matchId,
        status: room.status,
        leaderboard: this.buildLeaderboard(room),
      });
      return;
    }

    if (msgType === "SUBMIT_ANSWER") {
      const player = room.players[uid];
      const isCorrect = Boolean(parsed.isCorrect);
      const points = Number(parsed.points ?? (isCorrect ? 10 : 0));
      player.answeredCount += 1;
      if (isCorrect) {
        player.streak += 1;
        player.score += Math.max(0, points) + (player.streak >= 3 ? 2 : 0);
      } else {
        player.streak = 0;
      }
      await this.ctx.storage.put("room", room);
      this.broadcast({
        type: "LEADERBOARD_UPDATE",
        matchId: room.matchId,
        status: room.status,
        leaderboard: this.buildLeaderboard(room),
      });
      return;
    }

    if (msgType === "ANTI_CHEAT_EVENT") {
      const eventType = String(parsed.eventType || "tab_switch").slice(0, 48);
      room.players[uid].cheatFlags += 1;
      const alert: ArenaProctorAlert = {
        uid,
        displayName: room.players[uid].displayName,
        eventType,
        at: new Date().toISOString(),
      };
      room.alerts = [...room.alerts.slice(-19), alert];
      await this.ctx.storage.put("room", room);
      this.broadcast({
        type: "PROCTOR_ALERT",
        alert,
        leaderboard: this.buildLeaderboard(room),
      });
      return;
    }

    if (msgType === "END_MATCH") {
      room.status = "finished";
      room.endedAt = new Date().toISOString();
      await this.ctx.storage.put("room", room);
      const leaderboard = this.buildLeaderboard(room);
      const winnerUid = leaderboard[0]?.uid || null;

      if (this.env.DB) {
        try {
          await this.env.DB.prepare(
            "INSERT OR REPLACE INTO arena_match_logs (match_id, tenant_id, mode, player_uids_json, winner_uid, cheat_flags_json, final_scores_json, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          )
            .bind(
              room.matchId,
              room.tenantId,
              room.mode,
              JSON.stringify(leaderboard.map((p) => p.uid)),
              winnerUid,
              JSON.stringify(room.alerts),
              JSON.stringify(leaderboard.map((p) => ({ uid: p.uid, name: p.displayName, score: p.score, cheatFlags: p.cheatFlags }))),
              room.startedAt,
              room.endedAt,
            )
            .run();
        } catch {
          // Non-fatal if D1 migration not yet applied
        }
      }

      this.broadcast({
        type: "MATCH_FINISHED",
        matchId: room.matchId,
        winnerUid,
        leaderboard,
      });
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const attachment = (ws as unknown as HibernatingWebSocket).deserializeAttachment() as
      | { uid?: string }
      | null;
    if (attachment?.uid && this.room?.players[attachment.uid]) {
      this.room.players[attachment.uid].connected = false;
      await this.ctx.storage.put("room", this.room);
      this.broadcast({
        type: "LEADERBOARD_UPDATE",
        matchId: this.room.matchId,
        status: this.room.status,
        leaderboard: this.buildLeaderboard(this.room),
      });
    }
  }

  async webSocketError(): Promise<void> {
    // WebSocket closed unexpectedly; client reconnect handles recovery
  }
}
