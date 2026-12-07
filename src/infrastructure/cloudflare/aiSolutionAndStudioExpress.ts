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
import {
  computeContentHash,
  normalizeExternalExam,
  type CognitiveLevel,
  type MoetQuestionType,
  type NormalizedQuestionV2,
  type SupportedImportPlatform,
} from "../../core/universal-exam-importer";
import {
  assembleQuestionsFromMatrix,
  generateShuffledExamVariants,
  gradeMoetSubmission,
  type GeneratedExamVariant,
  type MoetMatrixBlueprint,
} from "../../core/moet-matrix-engine";
import { slugifyVietnamese } from "../../core/library-normalizer";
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
  examMatrices?: Array<Record<string, unknown>>;
  externalQuestionSources?: Array<Record<string, unknown>>;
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
    if (!st.examMatrices) st.examMatrices = [];
    if (!st.externalQuestionSources) st.externalQuestionSources = [];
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

  // 4. On-Demand Priority AI Solver (/api/cf/ai-library/solve-now)
  app.post("/api/cf/ai-library/solve-now", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    const st = ensureStudioDefaults();
    const lib = getLibraryStore();
    const body = (req.body || {}) as {
      questionId?: string;
      examId?: string;
      assignmentAccessCode?: string;
      content?: string;
      format?: string;
      options?: Array<{ id?: string; text?: string }>;
      statements?: Array<{ id?: string; text?: string }>;
      teacherAnswerKey?: string;
      grade?: number;
      topic?: string;
      forceRefresh?: boolean;
    };

    const qId = String(body.questionId || "").trim();
    if (!user && !isAdminTokenOrUser(req, user)) {
      const code = String(body.assignmentAccessCode || "").trim().toUpperCase();
      const validRoom = (st.examAssignments || []).some(
        (a) => String(a.accessCode || "").toUpperCase() === code,
      );
      if (!code || !validRoom) {
        res.status(401).json({ error: "Yêu cầu đăng nhập hoặc mã phòng thi hợp lệ." });
        return;
      }
    }

    if (qId && !body.forceRefresh && st.aiSolutions?.[qId]) {
      res.json({ ok: true, solution: st.aiSolutions[qId], cached: true });
      return;
    }

    const qInLib = qId ? lib.questions.find((q) => q.id === qId) : undefined;
    const stem = String(body.content || qInLib?.content || "").trim();
    if (!stem) {
      res.status(404).json({ error: "Không tìm thấy nội dung câu hỏi để giải." });
      return;
    }

    const cfg = st.aiSolverConfig!;
    const dateKey = todayDateKey();
    const usedToday = st.aiQuotaByDate?.[dateKey] || 0;
    if (usedToday >= cfg.dailyFreeQuotaCap) {
      res.status(429).json({ error: "Đã đạt giới hạn Free Quota AI Solver hôm nay." });
      return;
    }

    try {
      const ai = getAiClient();
      const opts = body.options || qInLib?.options || [];
      const stmts = body.statements || qInLib?.statements || [];
      const optBlock =
        opts.length > 0
          ? `Lựa chọn:\n${opts.map((o) => `- ${o.id}: ${o.text}`).join("\n")}`
          : stmts.length > 0
            ? `Mệnh đề Đ/S:\n${stmts.map((s) => `- ${s.id}: ${s.text}`).join("\n")}`
            : "";

      const resp = await ai.models.generateContent({
        model: cfg.primaryModel,
        contents: `Giải độc lập câu hỏi sau và trả về JSON { "aiAnswerKey": string, "solutionMarkdown": string }.\n${wrapUntrustedBlock("question", stem, 2200)}\n${optBlock}`,
        config: {
          systemInstruction: `Giáo sư Toán Khai Sáng.\n${AI_GUARDRAIL_SYSTEM_RULE}`,
          responseMimeType: "application/json",
        },
      });

      const parsed = sanitizeAiStructuredValue(
        JSON.parse((resp.text || "{}").trim()) as Record<string, unknown>,
      );
      const aiKey = sanitizePromptText(parsed.aiAnswerKey, 100) || body.teacherAnswerKey || "A";
      const solMd = sanitizePromptText(parsed.solutionMarkdown, 5000) || "Đang cập nhật lời giải.";

      st.aiQuotaByDate![dateKey] = usedToday + 1;
      const resolvedQId = qId || `ondemand_${computeContentHash(stem, "mcq")}`;
      const teacherKey = String(body.teacherAnswerKey || qInLib?.correctOptionId || "").trim();
      const isAligned =
        !teacherKey ||
        normalizeComparableKey(aiKey) === normalizeComparableKey(teacherKey) ||
        normalizeComparableKey(aiKey).startsWith(normalizeComparableKey(teacherKey));

      const record: AiQuestionSolutionRecord = {
        id: `aisol-${crypto.randomUUID().slice(0, 10)}`,
        questionId: resolvedQId,
        examId: body.examId || null,
        popularityScore: 10,
        attemptCount: 1,
        aiAnswerKey: aiKey,
        teacherAnswerKey: teacherKey,
        isKeyAligned: isAligned,
        solutionMarkdown: solMd,
        alternativeMethods: [],
        modelUsed: cfg.primaryModel,
        revisionNumber: 1,
        r2ObjectKey: `ai-solutions/ondemand/${resolvedQId}.json`,
        quotaDate: dateKey,
        lastSolvedAt: new Date().toISOString(),
      };
      st.aiSolutions![resolvedQId] = record;
      saveStore();
      res.json({
        ok: true,
        solution: record,
        cached: false,
        quotaRemaining: Math.max(0, cfg.dailyFreeQuotaCap - (usedToday + 1)),
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : "Lỗi AI Solver." });
    }
  });

  // 5. Universal Importer Parity (/api/cf/library/preview-import & commit-import)
  app.post("/api/cf/library/preview-import", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(401).json({ error: "Yêu cầu đăng nhập." });
      return;
    }
    const lib = getLibraryStore();
    const body = (req.body || {}) as {
      content?: string;
      platformHint?: SupportedImportPlatform;
      title?: string;
      grade?: string;
      subject?: string;
      durationMinutes?: number;
    };
    const parsed = normalizeExternalExam({
      content: String(body.content || ""),
      platformHint: body.platformHint,
      title: body.title,
      grade: body.grade,
      subject: body.subject,
      durationMinutes: body.durationMinutes,
    });
    const byHash = new Map(lib.questions.map((q) => [q.contentHash, q.id]));
    const items = parsed.questions.map((q) => ({
      ...q,
      isDuplicate: byHash.has(q.contentHash),
      existingQuestionId: byHash.get(q.contentHash) || null,
    }));
    res.json({
      ok: true,
      result: { ...parsed, questions: items },
      duplicateCount: items.filter((i) => i.isDuplicate).length,
      newCount: items.filter((i) => !i.isDuplicate).length,
    });
  });

  app.post("/api/cf/library/commit-import", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(401).json({ error: "Yêu cầu đăng nhập." });
      return;
    }
    const lib = getLibraryStore();
    const st = ensureStudioDefaults();
    const body = (req.body || {}) as {
      title?: string;
      grade?: string;
      subject?: string;
      durationMinutes?: number;
      platform?: SupportedImportPlatform;
      questions?: NormalizedQuestionV2[];
      duplicateStrategy?: "skip" | "overwrite";
      createExamRecord?: boolean;
    };
    const incoming = Array.isArray(body.questions) ? body.questions : [];
    const strategy = body.duplicateStrategy === "overwrite" ? "overwrite" : "skip";
    const batchId = `uimp-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const gradeNum = Number(String(body.grade || "12").replace(/\D/g, "")) || 12;
    const examId = body.createExamRecord !== false ? `ex-imp-${crypto.randomUUID().slice(0, 8)}` : null;

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const questionIds: string[] = [];

    if (examId) {
      lib.exams.unshift({
        id: examId,
        slug: slugifyVietnamese(body.title || batchId),
        schemaVersion: "tks.library.v2",
        contentHash: computeContentHash(body.title || batchId, "mcq"),
        tenantId: "tks-national",
        visibilityScope: "federated_global",
        approvalStatus: "approved",
        authorUid: user?.uid || "admin",
        authorName: user?.name || "Giáo viên TKS",
        title: String(body.title || "Đề thi nhập đa nền tảng"),
        description: "",
        stage: gradeNum >= 10 ? "high" : gradeNum >= 6 ? "middle" : "primary",
        grade: gradeNum,
        subjectId: "math",
        curriculum: "GDPT_2018",
        purposeCode: "OTHER",
        purposeLabel: "Đề nhập đa nền tảng",
        sourceType: "legacy_import",
        originSource:
          body.platform === "azota_docx"
            ? "azota"
            : body.platform === "word_markup"
              ? "word_text"
              : "tks_v2",
        durationMinutes: Number(body.durationMinutes || 90),
        questionIds: [],
        partSummary: {
          mcq: incoming.filter((q) => q.questionType === "mcq").length,
          trueFalse: incoming.filter((q) => q.questionType === "true_false").length,
          shortAnswer: incoming.filter((q) => q.questionType === "short_answer").length,
          essay: incoming.filter((q) => q.questionType === "essay").length,
          total: incoming.length,
        },
        tags: [],
        attemptCount: 0,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
    }

    for (let idx = 0; idx < incoming.length; idx++) {
      const q = incoming[idx];
      const hash = q.contentHash || computeContentHash(q.stem, q.questionType);
      const existing = lib.questions.find((ex) => ex.contentHash === hash);
      const diff =
        q.cognitiveLevel === "NB"
          ? "nhan_biet"
          : q.cognitiveLevel === "VD"
            ? "van_dung"
            : q.cognitiveLevel === "VDC"
              ? "van_dung_cao"
              : "thong_hieu";

      let finalId = existing?.id || `q-${crypto.randomUUID().slice(0, 10)}`;
      if (existing && strategy === "skip") {
        skippedCount++;
      } else if (existing && strategy === "overwrite") {
        updatedCount++;
        existing.content = q.stem;
        existing.explanation = q.solutionMarkdown || existing.explanation;
        existing.taxonomy.chapterTitle = q.chapter || existing.taxonomy.chapterTitle;
        existing.difficulty = diff;
        existing.updatedAt = now;
      } else {
        addedCount++;
        lib.questions.unshift({
          id: finalId,
          schemaVersion: "tks.library.v2",
          contentHash: hash,
          legacyId: q.uid,
          tenantId: "tks-national",
          visibilityScope: "federated_global",
          approvalStatus: "approved",
          authorUid: user?.uid || "admin",
          authorName: user?.name || "Giáo viên TKS",
          curriculum: "GDPT_2018",
          taxonomy: {
            stage: gradeNum >= 10 ? "high" : gradeNum >= 6 ? "middle" : "primary",
            grade: gradeNum,
            subjectId: "math",
            chapterTitle: q.chapter || "Tổng hợp",
            topicTitle: q.topic || q.chapter || "Tổng hợp",
            microSkill: "",
            tags: [],
          },
          format: q.questionType,
          questionType: "calculation",
          difficulty: diff,
          content: q.stem,
          options: q.options?.map((o) => ({ id: o.id as "A" | "B" | "C" | "D", text: o.text })),
          correctOptionId:
            q.questionType === "mcq"
              ? ((q.correctAnswer?.trim().toUpperCase().slice(0, 1) || "A") as "A" | "B" | "C" | "D")
              : undefined,
          statements: q.statements?.map((s) => ({
            id: s.id,
            text: s.text,
            isTrue: s.isCorrect,
          })),
          shortAnswerValue: q.questionType === "short_answer" ? q.correctAnswer : undefined,
          explanation: q.solutionMarkdown || "",
          mediaUrls: [],
          originSource:
            body.platform === "azota_docx"
              ? "azota"
              : body.platform === "word_markup"
                ? "word_text"
                : "tks_v2",
          usageCount: 0,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });
        st.externalQuestionSources!.push({
          id: `eqs-${crypto.randomUUID().slice(0, 10)}`,
          questionId: finalId,
          platform: q.sourcePlatform || body.platform || "word_markup",
          sourceHash: hash,
          importedAt: now,
        });
      }
      questionIds.push(finalId);
      if (examId) {
        lib.links.push({
          examId,
          questionId: finalId,
          sortOrder: idx + 1,
          partGroup: q.questionType === "mcq" ? 1 : q.questionType === "true_false" ? 2 : q.questionType === "short_answer" ? 3 : 4,
          points: q.points || 0.25,
        });
        const exObj = lib.exams.find((e) => e.id === examId);
        if (exObj && Array.isArray(exObj.questionIds)) exObj.questionIds.push(finalId);
      }
    }

    saveStore();
    res.status(201).json({ ok: true, batchId, examId, addedCount, updatedCount, skippedCount, questionIds });
  });

  // 6. MOET Matrix Builder, Online Room & Analytics Parity
  app.get("/api/exam-studio/matrices", (_req, res) => {
    const st = ensureStudioDefaults();
    res.json({ ok: true, matrices: st.examMatrices || [] });
  });

  app.post("/api/exam-studio/matrix/build-and-publish", async (req, res) => {
    const user = await verifyUser(req.headers.authorization);
    if (!user && !isAdminTokenOrUser(req, user)) {
      res.status(403).json({ error: "Chỉ Giáo viên hoặc Quản trị viên mới được thao tác ma trận." });
      return;
    }
    const lib = getLibraryStore();
    const st = ensureStudioDefaults();
    const body = (req.body || {}) as {
      action?: "assemble_only" | "publish";
      matrix?: MoetMatrixBlueprint;
      selectedQuestions?: NormalizedQuestionV2[];
      extraPool?: NormalizedQuestionV2[];
      autoGenerateMissingWithAi?: boolean;
      variantCodes?: string[];
      shuffleMode?: "full" | "keep_parts" | "none";
      allowGuestRoster?: boolean;
      antiCheat?: { blockCopy?: boolean; trackTabSwitch?: boolean };
    };
    const matrix: MoetMatrixBlueprint = body.matrix || {
      id: `mtx-${crypto.randomUUID().slice(0, 8)}`,
      title: "Đề kiểm tra Ma trận GDPT 2018",
      grade: "12",
      subject: "Toán học",
      durationMinutes: 90,
      totalPoints: 10.0,
      cells: [],
    };
    const matrixId = matrix.id || `mtx-${crypto.randomUUID().slice(0, 8)}`;

    let selectedQuestions: NormalizedQuestionV2[] = Array.isArray(body.selectedQuestions)
      ? body.selectedQuestions
      : [];
    let missingCells: ReturnType<typeof assembleQuestionsFromMatrix>["missingCells"] = [];
    let aiGeneratedCount = 0;

    if (selectedQuestions.length === 0 && matrix.cells.length > 0) {
      const libPool: NormalizedQuestionV2[] = lib.questions.map((q, idx) => ({
        uid: q.id,
        orderIndex: idx + 1,
        questionType: (q.format as MoetQuestionType) || "mcq",
        stem: q.content,
        options: q.options?.map((o) => ({
          id: o.id,
          text: o.text,
          isCorrect: o.id === q.correctOptionId,
        })),
        statements: q.statements?.map((s) => ({
          id: s.id as "a" | "b" | "c" | "d",
          text: s.text,
          isCorrect: Boolean(s.isTrue),
        })),
        correctAnswer:
          q.format === "true_false"
            ? (q.statements || []).map((s) => (s.isTrue ? "Đ" : "S")).join("-")
            : q.format === "short_answer"
              ? String(q.shortAnswerValue || "")
              : String(q.correctOptionId || "A"),
        solutionMarkdown: q.explanation,
        grade: String(q.taxonomy.grade || matrix.grade),
        subject: matrix.subject,
        chapter: q.taxonomy.chapterTitle || "Tổng hợp",
        topic: q.taxonomy.topicTitle || "Tổng hợp",
        cognitiveLevel:
          q.difficulty === "nhan_biet"
            ? "NB"
            : q.difficulty === "van_dung"
              ? "VD"
              : q.difficulty === "van_dung_cao"
                ? "VDC"
                : "TH",
        points: q.format === "mcq" ? 0.25 : q.format === "true_false" ? 1.0 : q.format === "short_answer" ? 0.5 : 1.0,
        sourcePlatform: "tks_json_v2",
        contentHash: q.contentHash,
      }));
      const assembled = assembleQuestionsFromMatrix(matrix, [...(body.extraPool || []), ...libPool]);
      selectedQuestions = assembled.selectedQuestions;
      missingCells = assembled.missingCells;

      if (body.autoGenerateMissingWithAi && missingCells.length > 0) {
        try {
          const ai = getAiClient();
          const specsText = missingCells
            .slice(0, 6)
            .map(
              (m, i) =>
                `${i + 1}. Số lượng ${m.missingCount} câu | Dạng: ${m.cell.questionType} | Mức độ: ${m.cell.cognitiveLevel} | Điểm: ${m.cell.pointsPerQuestion} | ${wrapUntrustedBlock("topic", m.cell.chapter, 120)}`,
            )
            .join("\n");
          const resp = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: `Sinh câu hỏi cho ma trận Toán:\n${specsText}\nTrả về JSON { "questions": [{ "questionType": string, "cognitiveLevel": string, "chapter": string, "stem": string, "options": [{"id":"A","text":string}], "statements": [{"id":"a","text":string,"isCorrect":boolean}], "correctAnswer": string, "solutionMarkdown": string, "points": number }] }`,
            config: {
              systemInstruction: AI_GUARDRAIL_SYSTEM_RULE,
              responseMimeType: "application/json",
            },
          });
          const parsedAi = sanitizeAiStructuredValue(JSON.parse((resp.text || "{}").trim()) as { questions?: Array<Record<string, unknown>> });
          for (const rawQ of parsedAi.questions || []) {
            const stem = String(rawQ.stem || "").trim();
            if (!stem) continue;
            const qType = (String(rawQ.questionType || "mcq") as MoetQuestionType) || "mcq";
            selectedQuestions.push({
              uid: `q-ai-${crypto.randomUUID().slice(0, 8)}`,
              orderIndex: selectedQuestions.length + 1,
              questionType: qType,
              stem,
              options: Array.isArray(rawQ.options) ? (rawQ.options as Array<{ id: string; text: string }>) : undefined,
              statements: Array.isArray(rawQ.statements) ? (rawQ.statements as Array<{ id: "a"|"b"|"c"|"d"; text: string; isCorrect: boolean }>) : undefined,
              correctAnswer: String(rawQ.correctAnswer || "A"),
              solutionMarkdown: String(rawQ.solutionMarkdown || ""),
              grade: matrix.grade,
              subject: matrix.subject,
              chapter: String(rawQ.chapter || "Tổng hợp"),
              topic: String(rawQ.chapter || "AI Fill"),
              cognitiveLevel: (String(rawQ.cognitiveLevel || "TH") as CognitiveLevel) || "TH",
              points: Number(rawQ.points) > 0 ? Number(rawQ.points) : 0.25,
              sourcePlatform: "tks_json_v2",
              contentHash: computeContentHash(stem, qType),
            });
            aiGeneratedCount++;
          }
          if (aiGeneratedCount > 0) missingCells = [];
        } catch {
          // Keep missingCells if Gemini offline
        }
      }
    }

    if (body.action === "assemble_only") {
      res.json({
        ok: true,
        matrixId,
        selectedQuestions,
        missingCells,
        aiGeneratedCount,
        totalMatchedPoints: Number(selectedQuestions.reduce((a, b) => a + (b.points || 0), 0).toFixed(2)),
      });
      return;
    }

    const now = new Date().toISOString();
    st.examMatrices = [
      { ...matrix, id: matrixId, aiFilledCount: aiGeneratedCount, updatedAt: now },
      ...(st.examMatrices || []).filter((m) => m.id !== matrixId),
    ];

    const variantCodes = body.variantCodes?.length ? body.variantCodes : ["101", "102", "103", "104"];
    const variants = generateShuffledExamVariants(selectedQuestions, variantCodes, body.shuffleMode || "full", matrixId);
    const assignmentId = `asg-${crypto.randomUUID().slice(0, 8)}`;
    const accessCode = crypto.randomBytes(3).toString("hex").toUpperCase();

    st.examAssignments = [
      {
        id: assignmentId,
        accessCode,
        matrixId,
        title: matrix.title,
        teacherName: user?.name || "Giáo viên TKS",
        durationMinutes: matrix.durationMinutes,
        allowGuestRoster: body.allowGuestRoster !== false,
        antiCheat: body.antiCheat || { blockCopy: true, trackTabSwitch: true },
        variants,
        createdAt: now,
      },
      ...(st.examAssignments || []),
    ];
    saveStore();

    res.status(201).json({
      ok: true,
      assignmentId,
      accessCode,
      shareUrl: `https://thuvien.toankhaisang.app/?exam=${accessCode}`,
      matrixId,
      variants,
      aiGeneratedCount,
    });
  });

  app.get("/api/exam-studio/room/:accessCode", (req, res) => {
    const st = ensureStudioDefaults();
    const code = String(req.params.accessCode || "").trim().toUpperCase();
    const asg = (st.examAssignments || []).find(
      (a) => String(a.accessCode || "").toUpperCase() === code || String(a.id || "").toUpperCase() === code,
    );
    if (!asg) {
      res.status(404).json({ error: "Không tìm thấy phòng thi với mã này." });
      return;
    }
    const variants = (Array.isArray(asg.variants) ? asg.variants : []) as GeneratedExamVariant[];
    const reqVar = typeof req.query.variant === "string" ? req.query.variant : "";
    const chosen = (reqVar ? variants.find((v) => v.variantCode === reqVar) : null) || variants[0] || null;
    res.json({
      ok: true,
      room: {
        id: String(asg.id),
        accessCode: String(asg.accessCode || code),
        title: String(asg.title),
        teacherName: String(asg.teacherName || "Giáo viên TKS"),
        durationMinutes: Number(asg.durationMinutes || 90),
        allowGuestRoster: asg.allowGuestRoster !== false,
        antiCheat: asg.antiCheat || { blockCopy: true, trackTabSwitch: true },
        availableVariantCodes: variants.map((v) => v.variantCode),
        variant: chosen
          ? {
              variantCode: chosen.variantCode,
              questions: chosen.questions.map((q) => ({
                uid: q.uid,
                originalQuestionId: q.originalQuestionId,
                orderIndex: q.orderIndex,
                questionType: q.questionType,
                stem: q.stem,
                options: q.options?.map((o) => ({ id: o.id, text: o.text })),
                statements: q.statements?.map((s) => ({ id: s.id, text: s.text })),
                chapter: q.chapter,
                topic: q.topic,
                cognitiveLevel: q.cognitiveLevel,
                points: q.points,
              })),
            }
          : null,
      },
    });
  });

  app.post("/api/exam-studio/room/:accessCode/submit", (req, res) => {
    const st = ensureStudioDefaults();
    const code = String(req.params.accessCode || "").trim().toUpperCase();
    const asg = (st.examAssignments || []).find(
      (a) => String(a.accessCode || "").toUpperCase() === code || String(a.id || "").toUpperCase() === code,
    );
    if (!asg) {
      res.status(404).json({ error: "Phòng thi không tồn tại." });
      return;
    }
    const body = (req.body || {}) as {
      studentName?: string;
      studentClass?: string;
      variantCode?: string;
      answers?: Record<string, unknown>;
      tabSwitchCount?: number;
      timeSpentSeconds?: number;
      idempotencyKey?: string;
    };
    const variants = (Array.isArray(asg.variants) ? asg.variants : []) as GeneratedExamVariant[];
    const chosen = variants.find((v) => v.variantCode === body.variantCode) || variants[0] || null;
    const graded = chosen
      ? gradeMoetSubmission(chosen.questions, body.answers || {})
      : { score10: 0, totalEarned: 0, totalPossible: 10, details: [] };
    const subId = body.idempotencyKey || `sub-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    st.examSubmissions = [
      {
        id: subId,
        assignmentId: asg.id,
        studentName: sanitizePromptText(body.studentName || "Học sinh", 100),
        studentClass: sanitizePromptText(body.studentClass || "", 40),
        variantCode: chosen?.variantCode || "101",
        score10: graded.score10,
        tabSwitchCount: Number(body.tabSwitchCount || 0),
        timeSpentSeconds: Number(body.timeSpentSeconds || 0),
        details: graded.details,
        submittedAt: now,
      },
      ...(st.examSubmissions || []).filter((s) => s.id !== subId),
    ];
    saveStore();
    res.status(201).json({ ok: true, submissionId: subId, submittedAt: now, ...graded });
  });

  app.get("/api/exam-studio/assignments/:code/matrix-analytics", (req, res) => {
    const st = ensureStudioDefaults();
    const code = String(req.params.code || "").trim().toUpperCase();
    const asg = (st.examAssignments || []).find(
      (a) => String(a.accessCode || "").toUpperCase() === code || String(a.id || "").toUpperCase() === code,
    );
    if (!asg) {
      res.status(404).json({ error: "Không tìm thấy bài thi." });
      return;
    }
    const variants = (Array.isArray(asg.variants) ? asg.variants : []) as GeneratedExamVariant[];
    const baseQuestions = variants[0]?.questions || [];
    const subs = (st.examSubmissions || []).filter((s) => s.assignmentId === asg.id);
    const mtx = (st.examMatrices || []).find((m) => m.id === asg.matrixId);

    const qPerf = baseQuestions.map((q) => {
      let attempts = 0;
      let earnedSum = 0;
      let maxSum = 0;
      for (const s of subs) {
        const det = Array.isArray(s.details)
          ? (s.details as Array<{ questionId: string; earnedPoints: number; maxPoints: number }>).find(
              (d) => d.questionId === q.uid || d.questionId === q.originalQuestionId,
            )
          : undefined;
        if (det) {
          attempts++;
          earnedSum += Number(det.earnedPoints || 0);
          maxSum += Number(det.maxPoints || 0);
        }
      }
      const accuracyPercent = maxSum > 0 ? Math.round((earnedSum / maxSum) * 100) : 0;
      return {
        questionId: q.originalQuestionId || q.uid,
        chapter: q.chapter,
        cognitiveLevel: q.cognitiveLevel,
        questionType: q.questionType,
        stemPreview: q.stem.slice(0, 120),
        attempts,
        accuracyPercent,
        weakFlag: attempts > 0 && accuracyPercent < 60,
      };
    });

    res.json({
      ok: true,
      assignment: { id: asg.id, accessCode: asg.accessCode, title: asg.title, createdAt: asg.createdAt },
      matrixCells: Array.isArray(mtx?.cells) ? mtx.cells : [],
      summary: {
        submissionCount: subs.length,
        avgScore10: subs.length
          ? Number((subs.reduce((a, b) => a + Number(b.score10 || 0), 0) / subs.length).toFixed(2))
          : 0,
        highestScore10: subs.length ? Math.max(...subs.map((s) => Number(s.score10 || 0))) : 0,
        tabSwitchAlertCount: subs.filter((s) => Number(s.tabSwitchCount || 0) > 0).length,
      },
      questionPerformance: qPerf,
      weakQuestions: baseQuestions.filter((q) =>
        qPerf.find((p) => p.questionId === (q.originalQuestionId || q.uid))?.weakFlag,
      ),
      submissions: subs,
    });
  });
}
