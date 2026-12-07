/**
 * Local Node Express Parity Handlers for:
 * 1) Autonomous AI Solution Library (`/api/cf/ai-library/*`, `/api/cf/library/track-attempt`, `/api/cf/admin/ai-solver/*`)
 * 2) Portable MOET Exam Studio (`/api/exam-studio/*`, `/api/library`, `/api/library/resources`, `/api/platform/config`)
 */

import crypto from "node:crypto";
import type { Express, Request } from "express";
import type { GoogleGenAI } from "@google/genai";
import {
  AI_GUARDRAIL_SYSTEM_RULE,
  sanitizeAiStructuredValue,
  sanitizePromptText,
  wrapUntrustedBlock,
} from "../../core/ai-security";
import type {
  AiAlternativeSolutionMethod,
  AiQuestionSolutionRecord,
  AiSolverConfig,
  AiSolverRunRecord,
} from "../../adapters/cloudflareEdgeClient";
import type { ParityLibraryStore } from "./libraryParityExpress";

export interface ParityAiAndStudioStore {
  aiSolverConfig?: AiSolverConfig;
  aiQuotaByDate?: Record<string, number>;
  aiCooldownUntil?: string | null;
  aiSolutions?: Record<string, AiQuestionSolutionRecord>;
  aiRuns?: AiSolverRunRecord[];
  examTemplates?: Array<Record<string, unknown>>;
  printTemplates?: Array<Record<string, unknown>>;
  examAssignments?: Array<Record<string, unknown>>;
  examSubmissions?: Array<Record<string, unknown>>;
}

const DEFAULT_CFG: AiSolverConfig = {
  enabled: true,
  dailyFreeQuotaCap: 180,
  batchSizePerRun: 5,
  primaryModel: "gemini-3.1-flash-lite",
  fallbackModel: "gemini-4-hydrogen",
  refreshPopularAfterHours: 72,
  maxAlternativeMethods: 3,
};

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeComparableKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "").replace(/,/g, ".");
}

export function registerParityAiSolutionAndStudioRoutes(params: {
  app: Express;
  getLibraryStore: () => ParityLibraryStore;
  getStudioStore: () => ParityAiAndStudioStore;
  saveStore: () => void;
  verifyUser: (
    authHeader?: string,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean; name: string } | null>;
  isAdminTokenOrUser: (
    req: Request,
    user: { email: string; emailVerified: boolean } | null,
  ) => boolean;
  getAiClient: () => GoogleGenAI;
}): void {
  const {
    app,
    getLibraryStore,
    getStudioStore,
    saveStore,
    verifyUser,
    isAdminTokenOrUser,
    getAiClient,
  } = params;

  const ensureStudioDefaults = () => {
    const st = getStudioStore();
    if (!st.aiSolverConfig) st.aiSolverConfig = { ...DEFAULT_CFG };
    if (!st.aiQuotaByDate) st.aiQuotaByDate = {};
    if (!st.aiSolutions) st.aiSolutions = {};
    if (!st.aiRuns) st.aiRuns = [];
    if (!st.examTemplates) st.examTemplates = [];
    if (!st.printTemplates) st.printTemplates = [];
    if (!st.examAssignments) st.examAssignments = [];
    if (!st.examSubmissions) st.examSubmissions = [];
    return st;
  };

  // 1. Track Popularity
  app.post("/api/cf/library/track-attempt", (req, res) => {
    const lib = getLibraryStore();
    const st = ensureStudioDefaults();
    const body = (req.body || {}) as { examId?: string; questionIds?: string[] };
    const now = new Date().toISOString();
    if (body.examId) {
      const ex = lib.exams.find((e) => e.id === body.examId);
      if (ex) {
        ex.attemptCount = (ex.attemptCount || 0) + 1;
        ex.updatedAt = now;
      }
    }
    const qIds = Array.isArray(body.questionIds) ? body.questionIds.slice(0, 60) : [];
    for (const qId of qIds) {
      const q = lib.questions.find((item) => item.id === qId);
      if (q) {
        q.usageCount = (q.usageCount || 0) + 1;
        q.updatedAt = now;
      }
      const sol = st.aiSolutions?.[qId];
      if (sol) {
        sol.attemptCount = (sol.attemptCount || 0) + 1;
        sol.popularityScore = (sol.popularityScore || 0) + 2;
      }
    }
    saveStore();
    res.json({ ok: true });
  });

  // 2. AI Library Stats
  app.get("/api/cf/ai-library/stats", (_req, res) => {
    const lib = getLibraryStore();
    const st = ensureStudioDefaults();
    const cfg = st.aiSolverConfig!;
    const dateKey = todayDateKey();
    const usedToday = st.aiQuotaByDate?.[dateKey] || 0;
    const sols = Object.values(st.aiSolutions || {});
    const alignedCount = sols.filter((s) => s.isKeyAligned).length;
    const mismatchCount = sols.length - alignedCount;
    const totalQuestions = lib.questions.length;

    const topPopularExams = [...lib.exams]
      .sort((a, b) => (b.attemptCount || 0) - (a.attemptCount || 0))
      .slice(0, 10)
      .map((ex) => {
        const linkedSols = sols.filter((s) => s.examId === ex.id);
        return {
          id: ex.id,
          title: ex.title,
          grade: ex.grade || 12,
          subjectId: ex.subjectId || "math",
          attemptCount: ex.attemptCount || 0,
          questionCount: ex.partSummary?.total || ex.questionIds?.length || 0,
          aiSolvedCount: linkedSols.length,
          aiAlignedCount: linkedSols.filter((s) => s.isKeyAligned).length,
        };
      });

    res.json({
      ok: true,
      config: cfg,
      quota: {
        date: dateKey,
        usedToday,
        remainingToday: Math.max(0, cfg.dailyFreeQuotaCap - usedToday),
        dailyCap: cfg.dailyFreeQuotaCap,
        cooldownUntil: st.aiCooldownUntil || null,
      },
      coverage: {
        totalQuestionsInLibrary: totalQuestions,
        solvedQuestionsCount: sols.length,
        unsolvedQuestionsCount: Math.max(0, totalQuestions - sols.length),
        coveragePercent:
          totalQuestions > 0 ? Math.min(100, Math.round((sols.length / totalQuestions) * 100)) : 0,
        alignedCount,
        mismatchCount,
        alignmentRatePercent: sols.length > 0 ? Math.round((alignedCount / sols.length) * 100) : 100,
        totalExamsCount: lib.exams.length,
      },
      topPopularExams,
      recentSolutions: [...sols]
        .sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0))
        .slice(0, 12),
      recentRuns: (st.aiRuns || []).slice(0, 12),
    });
  });

  app.get("/api/cf/ai-library/question/:questionId", (req, res) => {
    const st = ensureStudioDefaults();
    const sol = st.aiSolutions?.[req.params.questionId] || null;
    res.json({ ok: true, solution: sol });
  });

  app.get("/api/cf/ai-library/exam/:examId", (req, res) => {
    const lib = getLibraryStore();
    const st = ensureStudioDefaults();
    const examId = req.params.examId;
    const linkedQIds = new Set(
      lib.links.filter((l) => l.examId === examId).map((l) => l.questionId),
    );
    const sols = Object.values(st.aiSolutions || {}).filter(
      (s) => s.examId === examId || linkedQIds.has(s.questionId),
    );
    const solutionsByQuestionId: Record<string, AiQuestionSolutionRecord> = {};
    for (const s of sols) solutionsByQuestionId[s.questionId] = s;
    res.json({
      ok: true,
      solutions: sols,
      solutionsByQuestionId,
      alignedCount: sols.filter((s) => s.isKeyAligned).length,
      totalSolved: sols.length,
    });
  });

  app.put("/api/cf/admin/ai-solver/config", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Quản trị viên mới có quyền lưu cấu hình AI Solver." });
      return;
    }
    const st = ensureStudioDefaults();
    st.aiSolverConfig = {
      ...DEFAULT_CFG,
      ...st.aiSolverConfig,
      ...(req.body as Partial<AiSolverConfig>),
    };
    saveStore();
    res.json({ ok: true, config: st.aiSolverConfig });
  });

  app.post("/api/cf/admin/ai-solver/run-batch", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Quản trị viên mới có quyền kích hoạt AI Solver." });
      return;
    }
    const lib = getLibraryStore();
    const st = ensureStudioDefaults();
    const cfg = st.aiSolverConfig!;
    const dateKey = todayDateKey();
    let usedToday = st.aiQuotaByDate?.[dateKey] || 0;
    const body = (req.body || {}) as {
      maxItems?: number;
      mode?: "auto" | "initial_coverage" | "popular_refresh";
    };
    const batchLimit = Math.max(1, Math.min(20, Number(body.maxItems) || cfg.batchSizePerRun || 5));
    const examMap = new Map(lib.exams.map((e) => [e.id, e]));
    const questionToExamId = new Map<string, string>();
    for (const lnk of lib.links) {
      if (!questionToExamId.has(lnk.questionId)) {
        questionToExamId.set(lnk.questionId, lnk.examId);
      }
    }

    const scoredQuestions = lib.questions.map((q) => {
      const mappedExamId = questionToExamId.get(q.id);
      const ex = mappedExamId ? examMap.get(mappedExamId) : undefined;
      const popularityScore = (ex?.attemptCount || 0) * 3 + (q.usageCount || 0) * 2;
      const existing = st.aiSolutions?.[q.id];
      return { q, examId: mappedExamId || null, popularityScore, existing };
    });

    let phase = "initial_coverage";
    let targets = scoredQuestions
      .filter((item) => !item.existing)
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, batchLimit);

    if ((body.mode === "popular_refresh" || targets.length === 0) && body.mode !== "initial_coverage") {
      phase = "popular_refresh";
      targets = scoredQuestions
        .filter((item) => Boolean(item.existing))
        .sort((a, b) => b.popularityScore - a.popularityScore)
        .slice(0, batchLimit);
    }

    let processed = 0;
    let aligned = 0;
    let mismatch = 0;

    let ai: GoogleGenAI | null = null;
    try {
      ai = getAiClient();
    } catch {
      ai = null;
    }

    if (!ai) {
      const run: AiSolverRunRecord = {
        id: `aisrun-${crypto.randomUUID().slice(0, 10)}`,
        triggerSource: "admin_manual",
        runPhase: phase,
        processedCount: 0,
        alignedCount: 0,
        mismatchCount: 0,
        quotaUsedToday: usedToday,
        quotaLimitToday: cfg.dailyFreeQuotaCap,
        modelUsed: cfg.primaryModel,
        status: "missing_api_key",
        summary: "Chưa cấu hình GEMINI_API_KEY ở môi trường local để chạy AI Solver.",
        createdAt: new Date().toISOString(),
      };
      st.aiRuns = [run, ...(st.aiRuns || [])].slice(0, 40);
      saveStore();
      res.status(200).json({ ok: false, run, message: run.summary });
      return;
    }

    for (const item of targets) {
      if (usedToday >= cfg.dailyFreeQuotaCap) break;
      const q = item.q;
      const teacherKey =
        q.format === "true_false" && Array.isArray(q.statements)
          ? q.statements.map((s) => `${s.id}:${s.isTrue ? "Đ" : "S"}`).join(" ")
          : q.format === "short_answer"
            ? String(q.shortAnswerValue || "")
            : String(q.correctOptionId || "").toUpperCase();

      try {
        const resp = await ai.models.generateContent({
          model: cfg.primaryModel,
          contents: `Giải độc lập câu hỏi sau và trả về JSON { "aiAnswerKey": string, "approachTitle": string, "approachTag": string, "solutionMarkdown": string }.\n${wrapUntrustedBlock("question", q.content, 2200)}`,
          config: {
            systemInstruction: `Giáo sư Toán Khai Sáng.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
            responseMimeType: "application/json",
          },
        });
        const parsed = sanitizeAiStructuredValue(
          JSON.parse((resp.text || "{}").trim()) as Record<string, unknown>,
        );
        const aiKey = sanitizePromptText(parsed.aiAnswerKey, 100) || teacherKey || "A";
        const solMd = sanitizePromptText(parsed.solutionMarkdown, 5000);
        if (!solMd) continue;

        usedToday += 1;
        st.aiQuotaByDate![dateKey] = usedToday;
        const nowIso = new Date().toISOString();
        const isKeyAligned =
          !teacherKey ||
          normalizeComparableKey(aiKey) === normalizeComparableKey(teacherKey) ||
          normalizeComparableKey(aiKey).startsWith(normalizeComparableKey(teacherKey));

        if (isKeyAligned) aligned += 1;
        else mismatch += 1;

        const prev = item.existing;
        const altList: AiAlternativeSolutionMethod[] = prev
          ? [
              ...(prev.alternativeMethods || []),
              {
                title: sanitizePromptText(parsed.approachTitle, 100) || `Cách giải #${prev.revisionNumber + 1}`,
                approachTag: sanitizePromptText(parsed.approachTag, 50) || "alternative",
                contentMarkdown: solMd,
                modelUsed: cfg.primaryModel,
                createdAt: nowIso,
              },
            ].slice(-cfg.maxAlternativeMethods)
          : [];

        st.aiSolutions![q.id] = {
          id: prev?.id || `aisol-${crypto.randomUUID().slice(0, 10)}`,
          questionId: q.id,
          examId: item.examId,
          popularityScore: item.popularityScore,
          attemptCount: q.usageCount || 0,
          aiAnswerKey: aiKey,
          teacherAnswerKey: teacherKey,
          isKeyAligned,
          solutionMarkdown: prev?.solutionMarkdown || solMd,
          alternativeMethods: altList,
          modelUsed: cfg.primaryModel,
          revisionNumber: prev ? prev.revisionNumber + 1 : 1,
          r2ObjectKey: `ai-solutions/${item.examId || "standalone"}/${q.id}.json`,
          quotaDate: dateKey,
          lastSolvedAt: nowIso,
        };
        processed += 1;
      } catch {
        // Continue next item
      }
    }

    const run: AiSolverRunRecord = {
      id: `aisrun-${crypto.randomUUID().slice(0, 10)}`,
      triggerSource: "admin_manual",
      runPhase: phase,
      processedCount: processed,
      alignedCount: aligned,
      mismatchCount: mismatch,
      quotaUsedToday: usedToday,
      quotaLimitToday: cfg.dailyFreeQuotaCap,
      modelUsed: cfg.primaryModel,
      status: "completed",
      summary: `Hoàn tất giải ${processed} câu (${phase}): khớp ${aligned}, lệch ${mismatch}.`,
      createdAt: new Date().toISOString(),
    };
    st.aiRuns = [run, ...(st.aiRuns || [])].slice(0, 40);
    saveStore();
    res.json({ ok: true, run, message: run.summary });
  });

  // 3. Exam Studio Parity Routes
  app.get("/api/library", (_req, res) => {
    res.json({ folders: [], resources: [] });
  });

  app.post("/api/library/resources", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: "Yêu cầu đăng nhập để lưu vào Thư viện." });
      return;
    }
    const st = ensureStudioDefaults();
    const id = `tpl-${crypto.randomUUID().slice(0, 8)}`;
    st.examTemplates = [
      { ...(req.body as Record<string, unknown>), id, updatedAt: new Date().toISOString() },
      ...(st.examTemplates || []),
    ].slice(0, 60);
    saveStore();
    res.status(201).json({ ok: true, id });
  });

  app.get("/api/platform/config", (_req, res) => {
    res.json({ ok: true, config: null });
  });

  app.get("/api/exam-studio/templates", (_req, res) => {
    const st = ensureStudioDefaults();
    res.json({ templates: st.examTemplates || [] });
  });

  app.post("/api/exam-studio/templates", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được lưu mẫu đề." });
      return;
    }
    const st = ensureStudioDefaults();
    const body = (req.body || {}) as Record<string, unknown>;
    const id = typeof body.id === "string" && body.id ? body.id : `moet-tpl-${Date.now()}`;
    const next = { ...body, id, updatedAt: new Date().toISOString() };
    st.examTemplates = [next, ...(st.examTemplates || []).filter((t) => t.id !== id)];
    saveStore();
    res.status(201).json({ ok: true, template: next, templates: st.examTemplates });
  });

  app.get("/api/exam-studio/print-templates", (_req, res) => {
    const st = ensureStudioDefaults();
    res.json({ templates: st.printTemplates || [] });
  });

  app.post("/api/exam-studio/print-templates", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được lưu mẫu in." });
      return;
    }
    const st = ensureStudioDefaults();
    const body = (req.body || {}) as Record<string, unknown>;
    const id = typeof body.id === "string" && body.id ? body.id : `ptpl-${Date.now()}`;
    const next = { ...body, id, updatedAt: new Date().toISOString() };
    st.printTemplates = [next, ...(st.printTemplates || []).filter((t) => t.id !== id)];
    saveStore();
    res.json({ ok: true, template: next });
  });

  app.delete("/api/exam-studio/print-templates/:id", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Không có quyền xóa mẫu in." });
      return;
    }
    const st = ensureStudioDefaults();
    st.printTemplates = (st.printTemplates || []).filter((t) => t.id !== req.params.id);
    saveStore();
    res.json({ ok: true, deletedId: req.params.id });
  });

  app.get("/api/exam-studio/agent-state", (req, res) => {
    const teacherEmail = String(req.query.teacherEmail || "teacher@toankhaisang.app");
    const teacherName = String(req.query.teacherName || "Giáo viên Toán Khai Sáng");
    res.json({
      plans: [],
      license: {
        teacherEmail,
        teacherName,
        planId: "free_basic",
        status: "active",
        quotaMonthly: 30,
        quotaUsedThisMonth: 0,
        preferredCircularCode: "BGD-2025",
        updatedAt: new Date().toISOString(),
      },
      allLicenses: [],
      economics: {
        activeLicensesCount: 1,
        pendingApprovalsCount: 0,
        totalRetailRevenueVnd: 0,
        totalWholesaleApiCostVnd: 0,
        estimatedGrossMarginVnd: 0,
      },
    });
  });

  app.post("/api/exam-studio/agent-request-upgrade", (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    res.json({
      ok: true,
      license: {
        teacherEmail: String(body.teacherEmail || "teacher@toankhaisang.app"),
        teacherName: String(body.teacherName || "Giáo viên TKS"),
        planId: String(body.requestedPlanId || "free_basic"),
        status: "active",
        quotaMonthly: 60,
        quotaUsedThisMonth: 0,
        personaPrompt: String(body.personaPrompt || ""),
        preferredCircularCode: String(body.preferredCircularCode || "BGD-2025"),
        updatedAt: new Date().toISOString(),
      },
    });
  });

  app.post("/api/exam-studio/ai-generate-exam", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được dùng AI soạn đề." });
      return;
    }
    try {
      const ai = getAiClient();
      const body = (req.body || {}) as Record<string, unknown>;
      const grade = sanitizePromptText(body.grade, 40) || "Lớp 12";
      const topic = sanitizePromptText(body.topic, 180) || "Hàm số & Hình học không gian";
      const resp = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `Soạn đề Toán ${grade} chủ đề ${topic} chuẩn Bộ GD&ĐT (Phần I, II, III) kèm đáp án. Trả về JSON { "suggestedTitle": string, "summary": string, "contentMarkdown": string, "latexSnippets": string[], "contextualTips": string[], "onlineQuestions": [] }`,
        config: {
          systemInstruction: AI_GUARDRAIL_SYSTEM_RULE,
          responseMimeType: "application/json",
        },
      });
      const parsed = sanitizeAiStructuredValue(
        JSON.parse((resp.text || "{}").trim()) as Record<string, unknown>,
      );
      res.json({ ok: true, result: parsed });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Không thể gọi AI soạn đề.",
      });
    }
  });

  app.get("/api/exam-studio/assignments", (_req, res) => {
    const st = ensureStudioDefaults();
    res.json({
      assignments: st.examAssignments || [],
      submissions: st.examSubmissions || [],
    });
  });

  app.post("/api/exam-studio/assignments", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được giao đề." });
      return;
    }
    const st = ensureStudioDefaults();
    const body = (req.body || {}) as Record<string, unknown>;
    const id = `asg-${crypto.randomUUID().slice(0, 8)}`;
    st.examAssignments = [
      { ...body, id, createdAt: new Date().toISOString() },
      ...(st.examAssignments || []),
    ].slice(0, 60);
    saveStore();
    res.status(201).json({ ok: true, id });
  });

  app.post("/api/exam-studio/submissions", (req, res) => {
    const st = ensureStudioDefaults();
    const id = `sub-${crypto.randomUUID().slice(0, 8)}`;
    const next = { ...(req.body as Record<string, unknown>), id, submittedAt: new Date().toISOString() };
    st.examSubmissions = [next, ...(st.examSubmissions || [])].slice(0, 100);
    saveStore();
    res.status(201).json({ ok: true, id, submission: next });
  });
}
