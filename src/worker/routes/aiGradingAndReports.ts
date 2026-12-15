/**
 * Hono Sub-Router: AI Grading, AI Lesson 5512, AI Admin Reports & Parent Report Dispatch.
 */

import { Hono } from "hono";
import {
  AI_GUARDRAIL_SYSTEM_RULE,
  isSafeHttpOrRelativeUrl,
  isValidEmailAddress,
  sanitizeAdminReportInput,
  sanitizeAiStructuredValue,
  sanitizePromptText,
  sanitizeSingleLineHeaderText,
  validateAiGradeResult,
  validateAiPracticeGradeResult,
  wrapUntrustedBlock,
} from "../../core/ai-security";
import { enforceWorkerFeatureAccess, ROOT_ADMIN_EMAIL } from "../middleware/corsAndAuth";
import type { Env, WorkerHonoVariables } from "../types";
import { buildPracticeGradePrompt } from "../utils/aiPrompts";
import { checkRateLimit, invalidateKvKeys, jsonResponse, safeJsonParse, sha256Hex } from "../utils/edgeUtils";
import { callGeminiGenerateContent } from "../utils/geminiClient";

export function createAiGradingAndReportsRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.post("/api/ai-grade-submission", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const gateBlock = await enforceWorkerFeatureAccess("teacher_ai_grading", c.env, authCtx, cors);
    if (gateBlock) return gateBlock;
    const rateKey = authCtx.firebaseUser?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`ai-grade:${rateKey}`, 20)) {
      return jsonResponse({ error: "Vượt giới hạn tốc độ chấm bài AI trong phút." }, 429, cors);
    }
    if (!c.env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Dịch vụ chấm bài AI tạm thời chưa khả dụng." }, 503, cors);
    }
    const body = (await c.req.json()) as {
      assignmentTitle?: string;
      studentName?: string;
      essayExplanation?: string;
      autoScore10?: number;
      questionsSummary?: Array<{ index: number; content: string; studentAnswer: string; canonicalAnswer: string; canonicalExplanation: string }>;
    };
    if (!Array.isArray(body.questionsSummary) || body.questionsSummary.length === 0) {
      return jsonResponse({ error: "Thiếu dữ liệu bài làm để AI chấm điểm." }, 400, cors);
    }

    const wrongOrOpen = body.questionsSummary.slice(0, 60).filter((item) => {
      const stu = String(item.studentAnswer || "").trim().replace(",", ".").toLowerCase();
      const can = String(item.canonicalAnswer || "").trim().replace(",", ".").toLowerCase();
      return !stu || !can || stu !== can;
    });
    const itemsForAi = wrongOrOpen.length > 0 ? wrongOrOpen.slice(0, 12) : body.questionsSummary.slice(0, 3);
    const summaryText = itemsForAi
      .map(
        (item) =>
          `Câu ${Number(item.index) || 1}: ${sanitizePromptText(item.content, 1000)}\n- Bài làm học sinh: ${wrapUntrustedBlock("student_answer", item.studentAnswer || "Chưa trả lời", 500)}\n- Đáp án chuẩn: ${sanitizePromptText(item.canonicalAnswer, 300)}\n- Lời giải: ${sanitizePromptText(item.canonicalExplanation, 1000)}`,
      )
      .join("\n\n");

    const safeAutoScore = Math.min(10, Math.max(0, Number(body.autoScore10 || 0) || 0));
    const prompt = `Bạn là Trợ lý Chấm bài Học thuật Toán Khai Sáng. Đánh giá bài "${sanitizePromptText(body.assignmentTitle, 200)}" của học sinh "${sanitizePromptText(body.studentName, 120)}".
Điểm trắc nghiệm: ${safeAutoScore}/10 (${wrongOrOpen.length}/${body.questionsSummary.length} câu cần phân tích).
Bài tự luận thêm của học sinh:
${wrapUntrustedBlock("student_essay", body.essayExplanation || "(Không có)", 4000)}
Chi tiết:
${summaryText}

Trả về JSON: { "aiScore10": number, "feedbackMarkdown": string }`;

    try {
      const rawJson = await callGeminiGenerateContent({
        apiKey: c.env.GEMINI_API_KEY,
        model: "gemini-4-hydrogen",
        prompt,
        systemInstruction: `Trợ lý Chấm bài Học thuật. Chấm điểm khách quan đúng đáp án chuẩn.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
        responseMimeType: "application/json",
      });
      return jsonResponse(validateAiGradeResult(safeJsonParse(rawJson, {}), safeAutoScore), 200, cors);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Lỗi AI chấm bài." }, 502, cors);
    }
  });

  app.post("/api/ai-grade-practice", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const gateBlock = await enforceWorkerFeatureAccess("student_ai_dual_grade", c.env, authCtx, cors);
    if (gateBlock) return gateBlock;
    const rateKey = authCtx.firebaseUser?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`ai-practice-grade:${rateKey}`, 20)) {
      return jsonResponse({ error: "Vượt giới hạn tốc độ chấm bài AI trong phút." }, 429, cors);
    }
    if (!c.env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Dịch vụ chấm bài AI tạm thời chưa khả dụng." }, 503, cors);
    }
    const body = (await c.req.json()) as {
      examTitle?: string;
      subjectName?: string;
      studentName?: string;
      mode?: string;
      teacherScore10?: number;
      totalQuestions?: number;
      totalPointsEarned?: number;
      partStats?: { mcqCorrect?: number; mcqTotal?: number; tfPoints?: number; tfTotal?: number; shortCorrect?: number; shortTotal?: number };
      questionsSummary?: Array<{ index: number; format?: string; topic?: string; content: string; studentAnswer: string; teacherKey: string; teacherPoints?: number; explanation?: string }>;
    };
    if (!Array.isArray(body.questionsSummary) || body.questionsSummary.length === 0) {
      return jsonResponse({ error: "Thiếu dữ liệu bài làm để AI chấm điểm." }, 400, cors);
    }
    const safeTeacherScore = Math.min(10, Math.max(0, Number(body.teacherScore10 || 0) || 0));
    const totalQuestions = Math.max(1, Math.min(100, Number(body.totalQuestions || body.questionsSummary.length) || 1));
    const prompt = buildPracticeGradePrompt({
      examTitle: body.examTitle || "",
      subjectName: body.subjectName || "Toán học",
      mode: body.mode || "topic",
      studentName: body.studentName || "Học viên",
      safeTeacherScore,
      totalQuestions,
      totalPointsEarned: Number(body.totalPointsEarned || 0),
      partStats: body.partStats || {},
      summaryItems: body.questionsSummary.slice(0, 30),
    });

    try {
      const rawJson = await callGeminiGenerateContent({
        apiKey: c.env.GEMINI_API_KEY,
        model: "gemini-4-hydrogen",
        prompt,
        systemInstruction: `Giám khảo AI Toán Khai Sáng. Chấm điểm công tâm, so sánh rõ với đáp án chuẩn thầy cô, luôn kèm lời khen ngợi và động viên tích cực.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            aiScore10: { type: "NUMBER" },
            agreementSummary: { type: "STRING" },
            praiseMessage: { type: "STRING" },
            encouragementMessage: { type: "STRING" },
            studyNextStep: { type: "STRING" },
            questionHighlights: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: { index: { type: "NUMBER" }, status: { type: "STRING" }, note: { type: "STRING" } },
                required: ["index", "status", "note"],
              },
            },
          },
          required: ["aiScore10", "agreementSummary", "praiseMessage", "encouragementMessage"],
        },
      });
      return jsonResponse(validateAiPracticeGradeResult(safeJsonParse(rawJson, null), safeTeacherScore), 200, cors);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Lỗi AI chấm điểm bài luyện tập." }, 502, cors);
    }
  });

  app.post("/api/parent-report/dispatch", async (c) => {
    const cors = c.get("cors");
    const rateKey = c.get("authCtx").firebaseUser?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`parent-dispatch:${rateKey}`, 10)) {
      return jsonResponse({ error: "Gửi phiếu liên lạc quá nhanh. Vui lòng đợi 1 phút." }, 429, cors);
    }
    const body = (await c.req.json()) as Record<string, unknown>;
    const studentName = sanitizeSingleLineHeaderText(body.studentName, 120);
    const classroomName = sanitizeSingleLineHeaderText(body.classroomName, 120);
    if (!body.reportId || !studentName) {
      return jsonResponse({ error: "Thiếu thông tin phiếu báo cáo học sinh." }, 400, cors);
    }
    const parentEmail = String(body.parentEmail || "").trim();
    if (parentEmail && !isValidEmailAddress(parentEmail)) {
      return jsonResponse({ error: "Địa chỉ email phụ huynh không hợp lệ." }, 400, cors);
    }
    const safeReportUrl = isSafeHttpOrRelativeUrl(body.reportUrl) ? String(body.reportUrl).trim() : "";
    const avgScore10 = Math.min(10, Math.max(0, Number(body.avgScore10 || 0) || 0));
    const strengths = sanitizePromptText(body.strengths, 1000);
    const weaknesses = sanitizePromptText(body.weaknesses, 1000);
    const teacherComment = sanitizePromptText(body.teacherComment, 3000);
    const subject = sanitizeSingleLineHeaderText(
      `[Toán Khai Sáng] Phiếu đánh giá học tập của em ${studentName}${classroomName ? ` - ${classroomName}` : ""}`,
      180,
    );
    const messageText = `Kính gửi Phụ huynh em ${studentName}${classroomName ? ` (${classroomName})` : ""},\n• Điểm trung bình hiện tại: ${avgScore10}/10\n${strengths ? `• Điểm mạnh: ${strengths}\n` : ""}${weaknesses ? `• Cần rèn thêm: ${weaknesses}\n` : ""}• Nhận xét của Thầy/Cô: ${teacherComment}\n${safeReportUrl ? `• Xem phiếu chi tiết tại: ${safeReportUrl}` : ""}`;

    let emailDispatched = false;
    const resendKey = (c.env.RESEND_API_KEY || "").trim();
    const resendFrom = (c.env.RESEND_FROM_EMAIL || ROOT_ADMIN_EMAIL).trim();
    if (resendKey && parentEmail && isValidEmailAddress(parentEmail)) {
      try {
        const resp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: resendFrom, to: [parentEmail], subject, text: messageText }),
        });
        emailDispatched = resp.ok;
      } catch {
        emailDispatched = false;
      }
    }
    const mailtoUrl = `mailto:${encodeURIComponent(parentEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageText)}`;
    return jsonResponse({ emailDispatched, mailtoUrl, zaloMessage: messageText, messengerMessage: messageText }, 200, cors);
  });

  app.post("/api/ai-admin-report", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const gateBlock = await enforceWorkerFeatureAccess("teacher_ai_admin_report", c.env, authCtx, cors);
    if (gateBlock) return gateBlock;
    const rateKey = authCtx.firebaseUser?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`ai-report:${rateKey}`, 10)) {
      return jsonResponse({ error: "Vượt giới hạn tốc độ tổng hợp báo cáo AI trong phút." }, 429, cors);
    }
    if (!c.env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Dịch vụ tổng hợp báo cáo AI tạm thời chưa khả dụng." }, 503, cors);
    }
    const cleanInput = sanitizeAdminReportInput(await c.req.json());
    const cacheKey = await sha256Hex(`report::${cleanInput.reportType}::${cleanInput.classroomName}::${cleanInput.academicYear}::${cleanInput.semester}::${JSON.stringify(cleanInput.stats)}::${cleanInput.teacherNotes}`);
    const cachedRaw = await c.env.KV.get(`ai:rpt:${cacheKey}`);
    if (cachedRaw) {
      return jsonResponse({ report: sanitizeAiStructuredValue(safeJsonParse<Record<string, unknown>>(cachedRaw, {})) }, 200, cors);
    }
    const prompt = `Tổng hợp báo cáo giáo dục chuẩn Việt Nam dạng JSON dựa trên số liệu sau (không bịa số liệu):
- Loại báo cáo: ${cleanInput.reportType}
- Lớp: ${cleanInput.classroomName} | Năm học: ${cleanInput.academicYear} | Học kỳ: ${cleanInput.semester}
- Giáo viên: ${cleanInput.teacherName}
- Thống kê: Sĩ số ${cleanInput.stats.totalStudents}, đã nộp ${cleanInput.stats.submittedCount}, ĐTB ${cleanInput.stats.avgScore10}/10 (Tốt ${cleanInput.stats.excellentCount}, Khá ${cleanInput.stats.goodCount}, Đạt ${cleanInput.stats.passCount}, Chưa đạt ${cleanInput.stats.failCount})
- Chủ đề yếu: ${cleanInput.stats.weakTopics.join(", ") || "Không có"}
${cleanInput.teacherNotes ? `Ghi chú giáo viên:\n${wrapUntrustedBlock("teacher_notes", cleanInput.teacherNotes, 1200)}` : ""}
Trả về JSON: { "title": "...", "periodLabel": "...", "executiveSummary": "...", "metricsHighlights": ["..."], "weakTopicsAnalysis": "...", "actionPlan": "...", "parentBroadcastMessage": "..." }`;
    try {
      const rawJson = await callGeminiGenerateContent({
        apiKey: c.env.GEMINI_API_KEY,
        model: "gemini-3.1-flash-lite",
        prompt,
        systemInstruction: `Thư ký Tổ Chuyên môn Giáo dục.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
        responseMimeType: "application/json",
      });
      const parsed = sanitizeAiStructuredValue(safeJsonParse<Record<string, unknown>>(rawJson, {}));
      await c.env.KV.put(`ai:rpt:${cacheKey}`, JSON.stringify(parsed), { expirationTtl: 86400 });
      invalidateKvKeys(c.executionCtx, c.env.KV, ["cache:snapshot"]);
      return jsonResponse({ report: parsed }, 200, cors);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Lỗi AI tổng hợp báo cáo." }, 502, cors);
    }
  });

  return app;
}
