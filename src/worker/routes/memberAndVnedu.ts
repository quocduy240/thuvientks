/**
 * Hono Router: Member Governance (mounted), VnEdu Parent Portal, VietQR Webhook & Embed Token.
 */

import { Hono } from "hono";
import { sanitizePromptText } from "../../core/ai-security";
import { isAdminAuthorized } from "../middleware/corsAndAuth";
import type { D1PreparedStatement, Env, WorkerHonoVariables } from "../types";
import {
  checkRateLimit,
  invalidateKvKeys,
  jsonResponse,
  safeJsonParse,
  signHmacSha256Hex,
  verifyHmacSha256Hex,
} from "../utils/edgeUtils";
import { createMemberGovernanceRouter } from "./memberGovernance";

export function createMemberAndVneduRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.route("/", createMemberGovernanceRouter());

  app.post("/api/cf/webhooks/vietqr", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const rawBody = await c.req.text();
    const signature = c.req.header("X-Webhook-Signature") || "";
    const secret = c.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) {
      return jsonResponse({ error: "Cổng đối soát thanh toán tự động chưa được kích hoạt." }, 503, cors);
    }
    const validSig = await verifyHmacSha256Hex(secret, rawBody, signature);
    if (!validSig && !authCtx.isAdminToken) {
      return jsonResponse({ error: "Chữ ký webhook thanh toán không hợp lệ." }, 403, cors);
    }
    const payload = safeJsonParse<{
      invoiceId?: string;
      transactionRef?: string;
      amountVnd?: number;
      transferContent?: string;
      description?: string;
      memberUid?: string;
      memberEmail?: string;
    }>(rawBody, {});

    const transactionRef = sanitizePromptText(payload.transactionRef, 120);
    const invoiceId = sanitizePromptText(payload.invoiceId, 120);
    const transferText = sanitizePromptText(payload.transferContent || payload.description, 300);

    if (!transactionRef || (!invoiceId && !transferText && !payload.memberUid && !payload.memberEmail)) {
      return jsonResponse({ error: "Thiếu transactionRef hoặc định danh hóa đơn / học viên." }, 400, cors);
    }

    const amountVnd = Number(payload.amountVnd || 0);
    const paidAt = new Date().toISOString();
    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        "INSERT OR IGNORE INTO payment_webhook_logs (id, invoice_id, transaction_ref, amount_vnd, signature_verified, raw_payload) VALUES (?, ?, ?, ?, 1, ?)",
      ).bind(
        `wh-${crypto.randomUUID().slice(0, 10)}`,
        invoiceId || "AUTO-PRO-UNLOCK",
        transactionRef,
        amountVnd,
        rawBody,
      ),
    ];

    if (invoiceId) {
      statements.push(
        c.env.DB.prepare(
          "UPDATE tuition_invoices SET status = 'paid', payment_method = 'VietQR Napas 247', transaction_ref = ?, paid_at = ? WHERE id = ? AND total_amount_vnd <= ?",
        ).bind(transactionRef, paidAt, invoiceId, amountVnd),
      );
    }

    const emailMatch = transferText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/i);
    const uidPrefixMatch = transferText.match(/TKS[-_ ]?PRO[-_ ]([A-Za-z0-9_-]{4,64})/i);
    const targetEmail = sanitizePromptText(payload.memberEmail || (emailMatch ? emailMatch[0] : ""), 180).toLowerCase();
    const targetUid = sanitizePromptText(payload.memberUid || (uidPrefixMatch ? uidPrefixMatch[1] : ""), 120);

    let unlockedUid: string | null = null;
    if (targetUid || targetEmail) {
      const userRow = await c.env.DB.prepare(
        "SELECT uid FROM users WHERE uid = ? OR LOWER(email) = ? LIMIT 1",
      )
        .bind(targetUid || "__none__", targetEmail || "__none__")
        .first<{ uid: string }>()
        .catch(() => null);

      if (userRow?.uid) {
        unlockedUid = userRow.uid;
        statements.push(
          c.env.DB.prepare(
            "UPDATE users SET plan_tier = 'paid', access_status = 'approved', updated_at = ? WHERE uid = ?",
          ).bind(paidAt, userRow.uid),
        );
      }
    }

    await c.env.DB.batch(statements);

    const keysToInvalidate = ["cache:snapshot"];
    if (invoiceId) keysToInvalidate.push(`cache:invoice:${invoiceId}`);
    if (unlockedUid) keysToInvalidate.push(`user:${unlockedUid}`);
    invalidateKvKeys(c.executionCtx, c.env.KV, keysToInvalidate);

    return jsonResponse(
      {
        ok: true,
        settledAt: paidAt,
        unlockedUid,
        planTier: unlockedUid ? "paid" : undefined,
      },
      200,
      cors,
    );
  });

  app.post("/api/cf/vnedu/qr-invite", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    if (!checkRateLimit(`qr-invite:${user.uid}`, 20)) {
      return jsonResponse({ error: "Vượt giới hạn tạo mã mời trong phút." }, 429, cors);
    }
    const body = (await c.req.json()) as Record<string, unknown>;
    const studentCode = sanitizePromptText(body.studentCode, 40).toUpperCase();
    if (!studentCode) return jsonResponse({ error: "Thiếu mã học sinh." }, 400, cors);
    const tenantId = sanitizePromptText(body.tenantId || "tks-national", 64) || "tks-national";
    const classCodeHash = sanitizePromptText(body.classCodeHash || "ryo9xp", 64).toLowerCase() || "ryo9xp";
    const studentName = sanitizePromptText(body.studentName || `Học sinh ${studentCode}`, 120) || `Học sinh ${studentCode}`;
    const token = `TKS-QR-${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO qr_invite_tokens (token, tenant_id, student_code, class_code_hash, student_name, created_by_uid, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(token, tenantId, studentCode, classCodeHash, studentName, user.uid, expiresAt)
      .run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:qr_invite:${token}`]);
    return jsonResponse({ ok: true, invite: { token, tenantId, studentCode, classCodeHash, studentName, expiresAt } }, 201, cors);
  });

  app.post("/api/cf/vnedu/link-by-token", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    if (!checkRateLimit(`qr-link:${user.uid}`, 15)) {
      return jsonResponse({ error: "Thử mã mời quá nhiều lần. Vui lòng đợi 1 phút." }, 429, cors);
    }
    const body = (await c.req.json()) as { token?: string };
    const token = sanitizePromptText(body.token, 64).toUpperCase();
    if (!token) return jsonResponse({ error: "Thiếu mã mời QR." }, 400, cors);

    const invite = await c.env.DB.prepare("SELECT * FROM qr_invite_tokens WHERE token = ?")
      .bind(token)
      .first<Record<string, unknown>>();
    if (!invite || new Date(String(invite.expires_at)).getTime() < Date.now()) {
      return jsonResponse({ error: "Mã mời QR không hợp lệ hoặc đã hết hạn." }, 404, cors);
    }
    if (invite.used_by_uid && String(invite.used_by_uid) !== user.uid) {
      return jsonResponse({ error: "Mã mời QR này đã được liên kết bởi một tài khoản phụ huynh khác." }, 409, cors);
    }
    await c.env.DB.prepare(
      "UPDATE qr_invite_tokens SET used_by_uid = ?, used_at = ? WHERE token = ? AND (used_by_uid IS NULL OR used_by_uid = ?)",
    )
      .bind(user.uid, new Date().toISOString(), token, user.uid)
      .run();
    invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:qr_invite:${token}`]);
    return jsonResponse(
      {
        ok: true,
        studentCode: invite.student_code,
        classCodeHash: invite.class_code_hash,
        studentName: invite.student_name,
        tenantId: invite.tenant_id,
      },
      200,
      cors,
    );
  });

  app.post("/api/cf/vnedu/tuition/verify", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    if (!authCtx.firebaseUser) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const body = (await c.req.json()) as { invoiceId?: string; amountVnd?: number; transactionRef?: string };
    const invoiceId = String(body.invoiceId || "").trim();
    const amountVnd = Number(body.amountVnd || 0);
    if (!invoiceId || amountVnd <= 0) {
      return jsonResponse({ error: "Thiếu thông tin hóa đơn đối soát." }, 400, cors);
    }
    const existing = await c.env.DB.prepare(
      "SELECT status, transaction_ref, paid_at FROM tuition_invoices WHERE id = ?",
    )
      .bind(invoiceId)
      .first<{ status: string; transaction_ref: string | null; paid_at: string | null }>();

    if (existing?.status === "paid") {
      return jsonResponse(
        { ok: true, status: "paid", transactionRef: existing.transaction_ref || "", settledAt: existing.paid_at || new Date().toISOString() },
        200,
        cors,
      );
    }
    if (await isAdminAuthorized(c.env, authCtx)) {
      const txRef = String(body.transactionRef || `ADMIN-VERIFIED-${Date.now().toString().slice(-6)}`);
      const paidAt = new Date().toISOString();
      await c.env.DB.prepare(
        "UPDATE tuition_invoices SET status = 'paid', payment_method = 'Admin Verified', transaction_ref = ?, paid_at = ? WHERE id = ?",
      )
        .bind(txRef, paidAt, invoiceId)
        .run();
      invalidateKvKeys(c.executionCtx, c.env.KV, [`cache:invoice:${invoiceId}`, "cache:snapshot"]);
      return jsonResponse({ ok: true, status: "paid", transactionRef: txRef, settledAt: paidAt }, 200, cors);
    }
    return jsonResponse({ error: "Giao dịch đang chờ webhook ngân hàng VietQR đối soát tự động." }, 202, cors);
  });

  app.post("/api/cf/embed/token", async (c) => {
    const cors = c.get("cors");
    const user = c.get("authCtx").firebaseUser;
    if (!user) return jsonResponse({ error: "Yêu cầu đăng nhập." }, 401, cors);
    const secret = (c.env.EMBED_SIGNING_SECRET || "").trim();
    if (!secret) {
      return jsonResponse({ error: "Tính năng tạo mã nhúng hiện chưa sẵn sàng." }, 503, cors);
    }
    const body = (await c.req.json()) as { tenantId?: string; module?: string; targetOrigin?: string };
    const safeTenant = sanitizePromptText(body.tenantId || "tks-national", 64).replace(/\|/g, "") || "tks-national";
    const safeModule =
      body.module === "eureka_exam" || body.module === "azota_exam" || body.module === "live_classroom"
        ? body.module
        : "vnedu_parent";
    const safeOrigin = sanitizePromptText(body.targetOrigin || "", 200).replace(/\|/g, "");
    const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
    const payloadStr = `${safeTenant}|${safeModule}|${safeOrigin}|${expiresAt}`;
    const sig = await signHmacSha256Hex(secret, payloadStr);
    return jsonResponse(
      {
        ok: true,
        config: {
          tenantId: body.tenantId || "tks-national",
          module: body.module || "vnedu_parent",
          targetOrigin: body.targetOrigin || "",
          embedToken: `${btoa(payloadStr)}.${sig.slice(0, 32)}`,
          expiresAt,
        },
      },
      200,
      cors,
    );
  });

  return app;
}
