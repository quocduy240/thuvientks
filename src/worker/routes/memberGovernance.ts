/**
 * Hono Sub-Router: Member Registration, Identity Governance & Feature Entitlement Matrix.
 */

import { Hono } from "hono";
import { sanitizePromptText } from "../../core/ai-security";
import { normalizeFeatureEntitlementConfig } from "../../core/feature-entitlements";
import {
  buildCorsHeaders,
  ensureMemberGovernanceSchema,
  FEATURE_CONFIG_KV_KEY,
  isAdminAuthorized,
  isRootAdminEmail,
  loadFeatureConfigWorker,
  verifyTurnstileIfConfigured,
} from "../middleware/corsAndAuth";
import type { Env, WorkerHonoVariables } from "../types";
import { invalidateKvKeys, jsonResponse } from "../utils/edgeUtils";

export function createMemberGovernanceRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.get("/api/cf/feature-config", async (c) => {
    const cors = c.get("cors") || buildCorsHeaders(c.req.raw, c.env);
    const config = await loadFeatureConfigWorker(c.env);
    return jsonResponse({ ok: true, config }, 200, cors, {
      "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
    });
  });

  app.put("/api/cf/admin/feature-config", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const user = authCtx.firebaseUser;
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới có quyền cấu hình gói tính năng." }, 403, cors);
    }
    await ensureMemberGovernanceSchema(c.env.DB);
    const rawBody = await c.req.json().catch(() => ({}));
    const prev = await loadFeatureConfigWorker(c.env);
    const normalized = normalizeFeatureEntitlementConfig(rawBody);
    normalized.version = (prev.version || 1) + 1;
    normalized.updatedAt = new Date().toISOString();
    normalized.updatedBy = user?.email || user?.name || "Admin";

    await c.env.DB.prepare(
      `INSERT INTO system_settings (setting_key, value_json, updated_by, updated_at)
       VALUES ('feature_entitlements', ?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
    )
      .bind(JSON.stringify(normalized), normalized.updatedBy, normalized.updatedAt)
      .run();

    invalidateKvKeys(c.executionCtx, c.env.KV, [FEATURE_CONFIG_KV_KEY]);
    return jsonResponse({ ok: true, config: normalized }, 200, cors);
  });

  app.get("/api/cf/member/me", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    await ensureMemberGovernanceSchema(c.env.DB);
    const row = await c.env.DB.prepare(
      "SELECT uid, email, display_name, persona_mode, is_admin, account_status, access_status, plan_tier, identity_status, registered_role, school_name, grade_or_subject, registration_completed FROM users WHERE uid = ?",
    )
      .bind(user.uid)
      .first<Record<string, unknown>>();
    return jsonResponse({ ok: true, member: row || null }, 200, cors);
  });

  app.post("/api/cf/member/register", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập Google." }, 401, cors);
    if (!user.emailVerified) {
      return jsonResponse({ error: "Tài khoản Google chưa xác minh email (emailVerified)." }, 403, cors);
    }
    const body = (await c.req.json().catch(() => ({}))) as {
      displayName?: string;
      role?: string;
      schoolName?: string;
      gradeOrSubject?: string;
      phone?: string;
      nationalOrTeacherCode?: string;
      verificationDetail?: string;
      turnstileToken?: string;
    };
    const turnstileOk = await verifyTurnstileIfConfigured(
      body.turnstileToken,
      c.req.header("CF-Connecting-IP") || null,
      c.env,
    );
    if (!turnstileOk) {
      return jsonResponse({ error: "Xác thực chống bot Turnstile chưa đạt. Vui lòng thử lại." }, 403, cors);
    }

    await ensureMemberGovernanceSchema(c.env.DB);
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO tenants (id, slug, name, org_type, active_stages)
       VALUES ('tks-national', 'toankhaisang-hub', 'Hệ sinh thái Toán Khai Sáng Toàn quốc', 'national_hub', '["preschool","primary","middle","high"]')`,
    ).run();

    const existing = await c.env.DB.prepare(
      "SELECT access_status, plan_tier, identity_status FROM users WHERE uid = ?",
    )
      .bind(user.uid)
      .first<{ access_status?: string; plan_tier?: string; identity_status?: string }>();

    if (existing?.access_status === "revoked") {
      return jsonResponse({ error: "Tài khoản này đã bị Quản trị viên thu hồi quyền truy cập." }, 403, cors);
    }

    const role = body.role === "teacher" ? "teacher" : "student";
    const rootAdmin = isRootAdminEmail(user.email);
    const nextAccess = rootAdmin ? "approved" : existing?.access_status === "approved" ? "approved" : "pending";
    const nextPlan = rootAdmin ? "paid" : existing?.plan_tier === "paid" ? "paid" : "free";
    const nextIdentity = rootAdmin ? "verified" : existing?.identity_status === "verified" ? "verified" : "pending_review";
    const now = new Date().toISOString();

    await c.env.DB.prepare(
      `INSERT INTO users (
        uid, tenant_id, email, display_name, persona_mode, is_admin, account_status,
        access_status, plan_tier, identity_status, registered_role, school_name,
        grade_or_subject, phone, verification_detail, email_verified, registration_completed, updated_at
      ) VALUES (?, 'tks-national', ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
      ON CONFLICT(uid) DO UPDATE SET
        email = excluded.email, display_name = excluded.display_name, persona_mode = excluded.persona_mode,
        registered_role = excluded.registered_role, school_name = excluded.school_name,
        grade_or_subject = excluded.grade_or_subject, phone = excluded.phone,
        verification_detail = excluded.verification_detail, email_verified = 1, registration_completed = 1,
        access_status = CASE WHEN users.access_status = 'approved' THEN 'approved' ELSE excluded.access_status END,
        identity_status = CASE WHEN users.identity_status = 'verified' THEN 'verified' ELSE excluded.identity_status END,
        updated_at = excluded.updated_at`,
    )
      .bind(
        user.uid,
        user.email,
        sanitizePromptText(body.displayName || user.name, 120) || user.name,
        role,
        rootAdmin ? 1 : 0,
        nextAccess,
        nextPlan,
        nextIdentity,
        role,
        sanitizePromptText(body.schoolName, 160),
        sanitizePromptText(body.gradeOrSubject, 120),
        sanitizePromptText(body.phone, 40),
        sanitizePromptText(
          `${body.nationalOrTeacherCode ? `[Mã ${body.nationalOrTeacherCode}] ` : ""}${body.verificationDetail || ""}`,
          500,
        ),
        now,
      )
      .run();

    return jsonResponse({ ok: true, accessStatus: nextAccess, planTier: nextPlan, identityStatus: nextIdentity }, 200, cors);
  });

  app.post("/api/cf/admin/member-access", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const user = authCtx.firebaseUser;
    if (!(await isAdminAuthorized(c.env, authCtx))) {
      return jsonResponse({ error: "Chỉ Quản trị viên mới có quyền cấp/huỷ truy cập." }, 403, cors);
    }
    await ensureMemberGovernanceSchema(c.env.DB);
    const body = (await c.req.json().catch(() => ({}))) as {
      targetUid?: string;
      targetName?: string;
      targetEmail?: string;
      accessStatus?: "pending" | "approved" | "revoked";
      planTier?: "free" | "paid";
      identityStatus?: "unverified" | "pending_review" | "verified" | "rejected";
      personaMode?: "student" | "teacher" | "volunteer";
    };
    const targetUid = String(body.targetUid || "").trim();
    if (!targetUid) return jsonResponse({ error: "Thiếu targetUid." }, 400, cors);

    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO tenants (id, slug, name, org_type, active_stages)
       VALUES ('tks-national', 'toankhaisang-hub', 'Hệ sinh thái Toán Khai Sáng Toàn quốc', 'national_hub', '["preschool","primary","middle","high"]')`,
    ).run();

    const now = new Date().toISOString();
    const approver = user?.email || user?.name || "Admin";
    const existing = await c.env.DB.prepare("SELECT uid FROM users WHERE uid = ?")
      .bind(targetUid)
      .first<{ uid: string }>();

    if (!existing) {
      await c.env.DB.prepare(
        `INSERT INTO users (uid, tenant_id, email, display_name, persona_mode, access_status, plan_tier, identity_status, approved_by, approved_at, updated_at)
         VALUES (?, 'tks-national', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          targetUid,
          String(body.targetEmail || `${targetUid}@toankhaisang.app`).slice(0, 200),
          String(body.targetName || "Thành viên Khai Sáng").slice(0, 120),
          body.personaMode || "student",
          body.accessStatus || "approved",
          body.planTier || "free",
          body.identityStatus || "verified",
          approver,
          body.accessStatus === "approved" ? now : null,
          now,
        )
        .run();
    } else {
      const sets: string[] = ["updated_at = ?"];
      const vals: unknown[] = [now];
      if (body.accessStatus) {
        sets.push("access_status = ?");
        vals.push(body.accessStatus);
        if (body.accessStatus === "approved") {
          sets.push("approved_by = ?", "approved_at = ?");
          vals.push(approver, now);
        }
      }
      if (body.planTier) {
        sets.push("plan_tier = ?");
        vals.push(body.planTier);
      }
      if (body.identityStatus) {
        sets.push("identity_status = ?");
        vals.push(body.identityStatus);
      }
      if (body.personaMode) {
        sets.push("persona_mode = ?");
        vals.push(body.personaMode);
      }
      vals.push(targetUid);
      await c.env.DB.prepare(`UPDATE users SET ${sets.join(", ")} WHERE uid = ?`).bind(...vals).run();
    }
    return jsonResponse({ ok: true }, 200, cors);
  });

  return app;
}
