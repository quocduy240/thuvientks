/**
 * Hono Sub-Router: Live Classroom Sessions & Attendance Check-in.
 */

import { Hono } from "hono";
import { sanitizePromptText } from "../../core/ai-security";
import { buildCorsHeaders, isAdminAuthorized } from "../middleware/corsAndAuth";
import type { Env, WorkerHonoVariables } from "../types";
import { invalidateKvKeys, isSafeHttpsExternalUrl, jsonResponse } from "../utils/edgeUtils";

export function createLiveSessionsRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.get("/api/cf/live-sessions", async (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const tenantId = c.req.query("tenantId") || "tks-national";
    const classroomId = c.req.query("classroomId") || "";
    const cacheKey = `cache:live_sessions:${tenantId}:${classroomId || "all"}`;
    const cached = await c.env.KV.get<unknown[]>(cacheKey, "json");
    if (cached) {
      return jsonResponse({ sessions: cached, cached: true }, 200, cors);
    }

    const stmt = classroomId
      ? c.env.DB.prepare(
          "SELECT * FROM live_sessions WHERE tenant_id = ? AND classroom_id = ? ORDER BY scheduled_start DESC LIMIT 50",
        ).bind(tenantId, classroomId)
      : c.env.DB.prepare(
          "SELECT * FROM live_sessions WHERE tenant_id = ? ORDER BY scheduled_start DESC LIMIT 50",
        ).bind(tenantId);
    const rows = await stmt.all<Record<string, unknown>>();
    const sessions = (rows.results || []).map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      classroomId: r.classroom_id,
      classroomName: r.classroom_name,
      title: r.title,
      subjectName: r.subject_name,
      teacherUid: r.teacher_uid,
      teacherName: r.teacher_name,
      provider: r.provider,
      meetingUrl: r.meeting_url,
      meetingCode: r.meeting_code,
      hasPasscode: Boolean(r.passcode_encrypted),
      calendarEventId: r.calendar_event_id,
      isLivestream: Boolean(r.is_livestream),
      scheduledStart: r.scheduled_start,
      scheduledEnd: r.scheduled_end,
      status: r.status,
      attendeeCount: r.attendee_count || 0,
      createdAt: r.created_at,
    }));

    c.executionCtx.waitUntil(
      c.env.KV.put(cacheKey, JSON.stringify(sessions), { expirationTtl: 60 }).catch(() => undefined),
    );
    return jsonResponse({ sessions, cached: false }, 200, cors);
  });

  app.post("/api/cf/live-sessions", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const body = (await c.req.json()) as Record<string, unknown>;
    const meetingUrl = String(body.meetingUrl || "");
    if (!isSafeHttpsExternalUrl(meetingUrl)) {
      return jsonResponse({ error: "Liên kết phòng học phải là HTTPS công khai hợp lệ." }, 400, cors);
    }
    const tenantId = String(body.tenantId || "tks-national");
    const classroomId = String(body.classroomId || "2694109");
    const id = `live-${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    await c.env.DB.prepare(
      `INSERT INTO live_sessions (id, tenant_id, classroom_id, classroom_name, title, subject_name, teacher_uid, teacher_name, provider, meeting_url, meeting_code, passcode_encrypted, calendar_event_id, is_livestream, scheduled_start, scheduled_end, status, attendee_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', 0, ?)`,
    )
      .bind(
        id,
        tenantId,
        classroomId,
        String(body.classroomName || "Lớp học trực tuyến"),
        String(body.title || "Buổi học trực tuyến"),
        String(body.subjectName || "Toán học"),
        user.uid,
        String(body.teacherName || user.name),
        String(body.provider || "google_meet"),
        meetingUrl,
        body.meetingCode ? String(body.meetingCode) : null,
        body.passcode ? String(body.passcode) : null,
        body.calendarEventId ? String(body.calendarEventId) : null,
        body.isLivestream ? 1 : 0,
        String(body.scheduledStart || now),
        String(body.scheduledEnd || now),
        now,
      )
      .run();

    invalidateKvKeys(c.executionCtx, c.env.KV, [
      `cache:live_sessions:${tenantId}:all`,
      `cache:live_sessions:${tenantId}:${classroomId}`,
      "cache:snapshot",
    ]);
    return jsonResponse({ ok: true, session: { id, ...body, teacherUid: user.uid, createdAt: now } }, 201, cors);
  });

  app.delete("/api/cf/live-sessions/*", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const user = authCtx.firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const pathname = new URL(c.req.raw.url).pathname;
    const sessionId = decodeURIComponent(pathname.slice("/api/cf/live-sessions/".length));
    const existing = await c.env.DB.prepare(
      "SELECT tenant_id, classroom_id, teacher_uid FROM live_sessions WHERE id = ?",
    )
      .bind(sessionId)
      .first<{ tenant_id: string; classroom_id: string; teacher_uid: string }>();
    if (!existing) return jsonResponse({ error: "Không tìm thấy phòng học." }, 404, cors);
    if (existing.teacher_uid !== user.uid && !(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Không có quyền xóa phòng học này." }, 403, cors);
    }
    await c.env.DB.prepare("DELETE FROM live_sessions WHERE id = ?").bind(sessionId).run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [
      `cache:live_sessions:${existing.tenant_id}:all`,
      `cache:live_sessions:${existing.tenant_id}:${existing.classroom_id}`,
      "cache:snapshot",
    ]);
    return jsonResponse({ ok: true }, 200, cors);
  });

  app.post("/api/cf/live-sessions/:sessionId/checkin", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập Google để điểm danh." }, 401, cors);
    const sessionId = decodeURIComponent(c.req.param("sessionId"));
    const body = (await c.req.json()) as { studentName?: string };
    const learnerId = user.uid;
    const attId = `att-${sessionId}-${learnerId}`;

    await c.env.DB.prepare(
      "INSERT OR IGNORE INTO live_session_attendance (id, session_id, learner_id, learner_name) VALUES (?, ?, ?, ?)",
    )
      .bind(attId, sessionId, learnerId, sanitizePromptText(body.studentName || user.name, 120) || user.name)
      .run();

    await c.env.DB.prepare(
      "UPDATE live_sessions SET attendee_count = (SELECT COUNT(*) FROM live_session_attendance WHERE session_id = ?) WHERE id = ?",
    )
      .bind(sessionId, sessionId)
      .run();

    const row = await c.env.DB.prepare(
      "SELECT tenant_id, classroom_id, attendee_count FROM live_sessions WHERE id = ?",
    )
      .bind(sessionId)
      .first<{ tenant_id: string; classroom_id: string; attendee_count: number }>();

    if (row) {
      invalidateKvKeys(c.executionCtx, c.env.KV, [
        `cache:live_sessions:${row.tenant_id}:all`,
        `cache:live_sessions:${row.tenant_id}:${row.classroom_id}`,
      ]);
    }
    return jsonResponse({ ok: true, checkedInAt: new Date().toISOString(), attendeeCount: row?.attendee_count || 1 }, 200, cors);
  });

  return app;
}
