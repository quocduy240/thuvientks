/**
 * Hono Router: Edge AI Gateway (Socratic Tutor, Question Remix, Lesson 5512) + mounts Grading & Reports.
 */

import { Hono } from "hono";
import {
  AI_GUARDRAIL_SYSTEM_RULE,
  sanitizeAiMarkdownOutput,
  sanitizeAiStructuredValue,
  sanitizePromptText,
  wrapUntrustedBlock,
} from "../../core/ai-security";
import {
  VISUAL_SOLVER_RESPONSE_SCHEMA,
  validateAndNormalizeVisualSpec,
  type VisualSolverPayload,
} from "../../core/visual-solver-schema";
import { enforceWorkerFeatureAccess } from "../middleware/corsAndAuth";
import type { Env, WorkerHonoVariables } from "../types";
import { buildRemixPrompt, SOCRATIC_TUTOR_SYSTEM_PROMPT } from "../utils/aiPrompts";
import {
  checkRateLimit,
  fnv1aHashHex,
  invalidateKvKeys,
  jsonResponse,
  safeJsonParse,
  sha256Hex,
} from "../utils/edgeUtils";
import { callGeminiGenerateContent, callGeminiStreamResponse } from "../utils/geminiClient";
import { createAiGradingAndReportsRouter } from "./aiGradingAndReports";

export function createAiGatewayRouter() {
  const app = new Hono<{ Bindings: Env; Variables: WorkerHonoVariables }>();

  app.route("/", createAiGradingAndReportsRouter());

  app.post("/api/ai-tutor", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const user = authCtx.firebaseUser;
    const gateBlock = await enforceWorkerFeatureAccess("student_ai_socratic_tutor", c.env, authCtx, cors);
    if (gateBlock) return gateBlock;
    const rateKey = user?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`ai-tutor:${rateKey}`, 25)) {
      return jsonResponse({ error: "Vượt giới hạn tốc độ hỏi Gia sư AI trong phút." }, 429, cors);
    }
    if (!c.env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Dịch vụ Gia sư AI tạm thời chưa khả dụng." }, 503, cors);
    }
    const body = (await c.req.json()) as {
      prompt?: string;
      question?: { id?: string; content?: string; visibilityScope?: string; visibility_scope?: string };
      followUpMessage?: string;
      conversationHistory?: Array<{ role?: string; text?: string }>;
      studentAttempt?: string;
      studentAnswer?: string;
      stream?: boolean;
      includeVisual?: boolean;
    };
    const basePrompt = sanitizePromptText(body.prompt, 4000);
    const followUp = sanitizePromptText(body.followUpMessage, 1500);
    if (!basePrompt && !followUp) {
      return jsonResponse({ error: "Thiếu nội dung câu hỏi hoặc prompt Gia sư AI." }, 400, cors);
    }

    const wantsVisual = Boolean(body.includeVisual) && !followUp;
    const wantsStream =
      !wantsVisual &&
      (Boolean(body.stream) || (c.req.header("Accept") || "").includes("text/event-stream"));
    const safeQuestionId = sanitizePromptText(body.question?.id, 120);
    const visScope = String(
      body.question?.visibilityScope || body.question?.visibility_scope || "federated_global",
    );
    const isPrivateScope = visScope === "private" || visScope === "classroom_only";
    const hasStudentAttemptContext =
      Boolean(followUp) ||
      (Array.isArray(body.conversationHistory) && body.conversationHistory.length > 0) ||
      Boolean(sanitizePromptText(body.studentAttempt || body.studentAnswer, 200)) ||
      /bài làm của|câu trả lời của (em|học sinh)|đáp án em chọn/i.test(basePrompt);
    const isPublicCacheable = Boolean(safeQuestionId) && !isPrivateScope && !hasStudentAttemptContext;
    const tutorKvKey = `ai_tutor:${wantsVisual ? "vis:" : ""}${fnv1aHashHex(`${safeQuestionId}:${basePrompt}`)}`;
    const dbCacheKey = await sha256Hex(`${wantsVisual ? "vis::" : ""}${safeQuestionId}::${basePrompt}`);

    if (wantsVisual && isPublicCacheable && safeQuestionId) {
      const visualSpecRow = await c.env.DB.prepare(
        "SELECT visual_type, geometry_3d_json, function_2d_json, mermaid_code, mermaid_r2_key, steps_markdown FROM question_visual_specs WHERE question_id = ?",
      )
        .bind(safeQuestionId)
        .first<{
          visual_type: string;
          geometry_3d_json: string | null;
          function_2d_json: string | null;
          mermaid_code: string | null;
          mermaid_r2_key: string | null;
          steps_markdown: string | null;
        }>()
        .catch(() => null);

      if (visualSpecRow && visualSpecRow.steps_markdown) {
        const cachedVisual = validateAndNormalizeVisualSpec({
          visualType: visualSpecRow.visual_type,
          geometry3D: safeJsonParse(visualSpecRow.geometry_3d_json, undefined),
          function2D: safeJsonParse(visualSpecRow.function_2d_json, undefined),
          mermaidCode: visualSpecRow.mermaid_code || "",
          stepsMarkdown: visualSpecRow.steps_markdown,
          mermaidImageUrl: visualSpecRow.mermaid_r2_key
            ? `/api/files/${visualSpecRow.mermaid_r2_key}`
            : undefined,
        });
        return jsonResponse(
          {
            reply: sanitizeAiMarkdownOutput(cachedVisual.stepsMarkdown),
            cached: true,
            visual: cachedVisual,
          },
          200,
          cors,
        );
      }
    }

    if (isPublicCacheable) {
      const kvCached = await c.env.KV.get(tutorKvKey);
      if (kvCached) {
        if (wantsVisual) {
          const parsedCached = safeJsonParse<{ reply?: string; visual?: VisualSolverPayload }>(
            kvCached,
            {},
          );
          if (parsedCached.reply && parsedCached.visual) {
            return jsonResponse(
              {
                reply: sanitizeAiMarkdownOutput(parsedCached.reply),
                cached: true,
                visual: parsedCached.visual,
              },
              200,
              cors,
            );
          }
        } else {
          c.executionCtx.waitUntil(
            Promise.all([
              c.env.DB.prepare(
                "UPDATE ai_response_cache SET hit_count = hit_count + 1, estimated_tokens_saved = estimated_tokens_saved + 650, last_hit_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE cache_key = ?",
              )
                .bind(dbCacheKey)
                .run(),
              c.env.KV.delete("cache:snapshot"),
            ]).catch(() => undefined),
          );
          return jsonResponse({ reply: sanitizeAiMarkdownOutput(kvCached), cached: true }, 200, cors);
        }
      }
    }

    const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
    if (basePrompt) {
      const visualPromptSuffix = wantsVisual
        ? "\n\nYÊU CẦU ĐẶC BIỆT (LIVE VISUAL SOLVER): Trả về JSON đúng schema gồm: visualType ('3d_geometry' nếu bài toán hình không gian 3D, '2d_function' nếu khảo sát/đồ thị hàm số 2D, 'mermaid_diagram' nếu cần sơ đồ tư duy giải bài, hoặc 'none'), geometry3D (nếu 3D, tọa độ 3D y là trục đứng), function2D (nếu 2D, biểu thức JS hợp lệ như 'x^3 - 3*x + 1'), mermaidCode (sơ đồ tư duy 3-5 bước ngắn gọn bằng Mermaid graph TD), và stepsMarkdown (3 nấc Socratic giải thích rõ ràng)."
        : "";
      contents.push({
        role: "user",
        parts: [{ text: `${wrapUntrustedBlock("student_prompt", basePrompt, 4000)}${visualPromptSuffix}` }],
      });
    }
    if (Array.isArray(body.conversationHistory)) {
      for (const turn of body.conversationHistory.slice(-10)) {
        const text = sanitizePromptText(turn?.text, 1500);
        if (!text) continue;
        const isModel = turn.role === "assistant";
        contents.push({
          role: isModel ? "model" : "user",
          parts: [{ text: isModel ? text : wrapUntrustedBlock("student_followup", text, 1500) }],
        });
      }
    }
    if (followUp) {
      contents.push({
        role: "user",
        parts: [{ text: `Câu hỏi tiếp theo của học sinh:\n${wrapUntrustedBlock("student_followup", followUp, 1500)}` }],
      });
    }

    const useLite = Boolean(followUp && followUp.length < 180);
    const modelName = useLite ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen";

    const persistInitialCache = (replyText: string) => {
      const cleanReply = sanitizeAiMarkdownOutput(replyText);
      if (!isPublicCacheable || !cleanReply) return;
      c.executionCtx.waitUntil(
        Promise.all([
          c.env.KV.put(tutorKvKey, cleanReply, { expirationTtl: 604800 }),
          c.env.DB.prepare(
            "INSERT OR IGNORE INTO ai_response_cache (cache_key, question_id, mode, model_used, response_text, hit_count, estimated_tokens_saved) VALUES (?, ?, 'socratic_3step', ?, ?, 1, 0)",
          )
            .bind(dbCacheKey, safeQuestionId || null, modelName, cleanReply)
            .run(),
          c.env.KV.delete("cache:snapshot"),
        ]).catch(() => undefined),
      );
    };

    try {
      if (wantsVisual) {
        const rawVisualJson = await callGeminiGenerateContent({
          apiKey: c.env.GEMINI_API_KEY,
          model: modelName,
          prompt: basePrompt,
          systemInstruction: `${SOCRATIC_TUTOR_SYSTEM_PROMPT}\nLuôn xuất JSON chuẩn schema VisualSolverPayload bằng tiếng Việt sư phạm, biểu thức hàm số viết rõ dạng x^3 - 3*x + 1.`,
          contents,
          responseMimeType: "application/json",
          responseSchema: VISUAL_SOLVER_RESPONSE_SCHEMA,
        });
        const parsedRaw = sanitizeAiStructuredValue(safeJsonParse<Record<string, unknown>>(rawVisualJson, {}));
        const normalizedVisual = validateAndNormalizeVisualSpec(parsedRaw);
        let mermaidR2Key: string | null = null;

        if (normalizedVisual.mermaidCode && c.env.MERMAID_SERVICE) {
          try {
            const rendered = await c.env.MERMAID_SERVICE.renderDiagram({
              mermaidCode: normalizedVisual.mermaidCode,
              format: "png",
              theme: "neutral",
            });
            const renderedByteLength =
              rendered?.bytes instanceof Uint8Array
                ? rendered.bytes.byteLength
                : rendered?.bytes instanceof ArrayBuffer
                  ? rendered.bytes.byteLength
                  : 0;
            if (rendered && rendered.bytes && renderedByteLength > 0 && c.env.R2) {
              mermaidR2Key = `diagrams/tutor/${(safeQuestionId || dbCacheKey.slice(0, 16)).replace(/[^a-zA-Z0-9_-]/g, "_")}.png`;
              await c.env.R2.put(mermaidR2Key, rendered.bytes, {
                httpMetadata: { contentType: rendered.contentType || "image/png" },
              });
              normalizedVisual.mermaidImageUrl = `/api/files/${mermaidR2Key}`;
            }
          } catch {
            // Optional Mermaid worker binding fallback to client SVG diagram
          }
        }

        const cleanSteps = sanitizeAiMarkdownOutput(normalizedVisual.stepsMarkdown);
        normalizedVisual.stepsMarkdown = cleanSteps;

        if (isPublicCacheable && safeQuestionId) {
          c.executionCtx.waitUntil(
            Promise.all([
              c.env.KV.put(
                tutorKvKey,
                JSON.stringify({ reply: cleanSteps, visual: normalizedVisual }),
                { expirationTtl: 604800 },
              ),
              c.env.DB.prepare(
                "INSERT INTO question_visual_specs (question_id, visual_type, geometry_3d_json, function_2d_json, mermaid_code, mermaid_r2_key, steps_markdown, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ON CONFLICT(question_id) DO UPDATE SET visual_type = excluded.visual_type, geometry_3d_json = excluded.geometry_3d_json, function_2d_json = excluded.function_2d_json, mermaid_code = excluded.mermaid_code, mermaid_r2_key = excluded.mermaid_r2_key, steps_markdown = excluded.steps_markdown, updated_at = excluded.updated_at",
              )
                .bind(
                  safeQuestionId,
                  normalizedVisual.visualType,
                  normalizedVisual.geometry3D ? JSON.stringify(normalizedVisual.geometry3D) : null,
                  normalizedVisual.function2D ? JSON.stringify(normalizedVisual.function2D) : null,
                  normalizedVisual.mermaidCode || null,
                  mermaidR2Key,
                  cleanSteps,
                )
                .run(),
              c.env.KV.delete("cache:snapshot"),
            ]).catch(() => undefined),
          );
        }

        return jsonResponse(
          {
            reply: cleanSteps,
            cached: false,
            model: modelName,
            visual: normalizedVisual,
          },
          200,
          cors,
        );
      }

      if (wantsStream) {
        return await callGeminiStreamResponse({
          apiKey: c.env.GEMINI_API_KEY,
          model: modelName,
          systemInstruction: SOCRATIC_TUTOR_SYSTEM_PROMPT,
          contents,
          cors,
          onComplete: persistInitialCache,
        });
      }
      const reply = sanitizeAiMarkdownOutput(
        await callGeminiGenerateContent({
          apiKey: c.env.GEMINI_API_KEY,
          model: modelName,
          prompt: followUp || basePrompt,
          systemInstruction: SOCRATIC_TUTOR_SYSTEM_PROMPT,
          contents,
        }),
      );
      persistInitialCache(reply);
      return jsonResponse({ reply }, 200, cors);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Lỗi gọi trợ lý AI." }, 502, cors);
    }
  });

  app.post("/api/ai-remix-question", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const gateBlock = await enforceWorkerFeatureAccess("teacher_ai_remix", c.env, authCtx, cors);
    if (gateBlock) return gateBlock;
    const rateKey = authCtx.firebaseUser?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`ai-remix:${rateKey}`, 15)) {
      return jsonResponse({ error: "Vượt giới hạn tốc độ biên soạn AI trong phút." }, 429, cors);
    }
    if (!c.env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Dịch vụ biên soạn AI tạm thời chưa khả dụng." }, 503, cors);
    }
    const body = (await c.req.json()) as {
      sourceQuestion?: { subjectId?: string; grade?: string; format?: string; difficulty?: string; content?: string; explanation?: string };
      remixMode?: string;
      targetFormat?: string;
      targetDifficulty?: string;
      secondTopic?: string;
      teacherNote?: string;
    };
    const sourceContent = sanitizePromptText(body.sourceQuestion?.content, 4000);
    if (!sourceContent) return jsonResponse({ error: "Thiếu nội dung câu hỏi gốc để tái tạo." }, 400, cors);

    const prompt = buildRemixPrompt({
      sourceContent,
      sourceExplanation: body.sourceQuestion?.explanation || "",
      subjectId: sanitizePromptText(body.sourceQuestion?.subjectId || "math", 32),
      grade: sanitizePromptText(body.sourceQuestion?.grade || "GRADE_12", 32),
      remixMode: body.remixMode,
      targetFormat: sanitizePromptText(body.targetFormat || body.sourceQuestion?.format || "mcq", 32),
      targetDifficulty: sanitizePromptText(body.targetDifficulty || body.sourceQuestion?.difficulty || "van_dung", 32),
      secondTopic: sanitizePromptText(body.secondTopic, 160),
      teacherNote: sanitizePromptText(body.teacherNote, 1000),
    });
    try {
      const rawJson = await callGeminiGenerateContent({
        apiKey: c.env.GEMINI_API_KEY,
        model: "gemini-4-hydrogen",
        prompt,
        systemInstruction: `Chuyên gia Khảo thí Toán Khai Sáng.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
        responseMimeType: "application/json",
      });
      return jsonResponse({ remixedQuestion: sanitizeAiStructuredValue(safeJsonParse<Record<string, unknown>>(rawJson, {})) }, 200, cors);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Lỗi AI tái tạo câu hỏi." }, 502, cors);
    }
  });

  app.post("/api/ai-lesson-plan", async (c) => {
    const cors = c.get("cors");
    const authCtx = c.get("authCtx");
    const gateBlock = await enforceWorkerFeatureAccess("teacher_ai_lesson_5512", c.env, authCtx, cors);
    if (gateBlock) return gateBlock;
    const rateKey = authCtx.firebaseUser?.uid || c.req.header("CF-Connecting-IP") || "anon";
    if (!checkRateLimit(`ai-lesson:${rateKey}`, 10)) {
      return jsonResponse({ error: "Vượt giới hạn tốc độ soạn giáo án AI trong phút." }, 429, cors);
    }
    if (!c.env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Dịch vụ soạn giáo án AI tạm thời chưa khả dụng." }, 503, cors);
    }
    const body = (await c.req.json()) as { subjectName?: string; gradeLevel?: string; textbookSeries?: string; lessonTitle?: string; durationPeriods?: number; teacherNote?: string };
    const lessonTitle = sanitizePromptText(body.lessonTitle, 200);
    if (!lessonTitle) return jsonResponse({ error: "Thiếu tên bài học để soạn giáo án CV 5512." }, 400, cors);
    const subjectName = sanitizePromptText(body.subjectName || "Toán học", 80) || "Toán học";
    const gradeLevel = sanitizePromptText(body.gradeLevel || "Lớp 12", 40) || "Lớp 12";
    const textbookSeries = sanitizePromptText(body.textbookSeries || "Kết nối tri thức với cuộc sống", 120) || "Kết nối tri thức với cuộc sống";
    const durationPeriods = Math.max(1, Math.min(6, Number(body.durationPeriods || 2) || 2));
    const teacherNote = sanitizePromptText(body.teacherNote, 1000);

    const cacheKey = await sha256Hex(`cv5512::${subjectName.toLowerCase()}::${gradeLevel.toLowerCase()}::${textbookSeries.toLowerCase()}::${lessonTitle.toLowerCase()}::${durationPeriods}::${teacherNote.toLowerCase()}`);
    const cachedRaw = await c.env.KV.get(`ai:lp:${cacheKey}`);
    if (cachedRaw) {
      const parsed = sanitizeAiStructuredValue(safeJsonParse<Record<string, unknown>>(cachedRaw, {}));
      return jsonResponse({ lessonPlan: { ...parsed, subjectName, gradeLevel, textbookSeries, lessonTitle, durationPeriods } }, 200, cors);
    }

    const prompt = `Soạn Kế hoạch bài dạy chuẩn Công văn 5512/BGDĐT dạng JSON cho môn ${subjectName}, ${gradeLevel}, bộ sách ${textbookSeries}, bài "${lessonTitle}", thời lượng ${durationPeriods} tiết.
${teacherNote ? `Lưu ý thêm từ giáo viên:\n${wrapUntrustedBlock("teacher_note", teacherNote, 1000)}` : ""}
Trả về JSON đúng các trường:
{
  "objectives": { "knowledge": "...", "competencies": "...", "qualities": "..." },
  "equipment": "...",
  "activities": {
    "khoiDong": { "title": "...", "durationMin": 10, "goal": "...", "content": "...", "expectedProduct": "...", "organization": "..." },
    "hinhThanhKienThuc": { "title": "...", "durationMin": 30, "goal": "...", "content": "...", "expectedProduct": "...", "organization": "..." },
    "luyenTap": { "title": "...", "durationMin": 30, "goal": "...", "content": "...", "expectedProduct": "...", "organization": "..." },
    "vanDung": { "title": "...", "durationMin": 20, "goal": "...", "content": "...", "expectedProduct": "...", "organization": "..." }
  },
  "homework": "...",
  "quickQuizSeeds": [{ "content": "...", "options": [{ "id": "A", "text": "..." }, { "id": "B", "text": "..." }, { "id": "C", "text": "..." }, { "id": "D", "text": "..." }], "correctOptionId": "A", "explanation": "..." }]
}`;
    try {
      const rawJson = await callGeminiGenerateContent({
        apiKey: c.env.GEMINI_API_KEY,
        model: "gemini-4-hydrogen",
        prompt,
        systemInstruction: `Chuyên gia Sư phạm CV 5512.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
        responseMimeType: "application/json",
      });
      const parsed = sanitizeAiStructuredValue(safeJsonParse<Record<string, unknown>>(rawJson, {}));
      const serializedClean = JSON.stringify(parsed);
      await c.env.KV.put(`ai:lp:${cacheKey}`, serializedClean, { expirationTtl: 604800 });
      await c.env.DB.prepare(
        "INSERT OR IGNORE INTO ai_response_cache (cache_key, question_id, mode, model_used, response_text, hit_count, estimated_tokens_saved) VALUES (?, NULL, 'cv5512_lesson', 'gemini-4-hydrogen', ?, 1, 0)",
      )
        .bind(cacheKey, serializedClean)
        .run();
      invalidateKvKeys(c.executionCtx, c.env.KV, ["cache:snapshot"]);
      return jsonResponse({ lessonPlan: { ...parsed, subjectName, gradeLevel, textbookSeries, lessonTitle, durationPeriods } }, 200, cors);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Lỗi AI soạn giáo án CV 5512." }, 502, cors);
    }
  });

  return app;
}
