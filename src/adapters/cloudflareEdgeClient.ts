/**
 * @tks/adapters — Cloudflare Edge & Local Dev Parity Client
 * Abstracts backend persistence so Core/UI modules communicate identically
 * with either Cloudflare Workers (VITE_CLOUDFLARE_WORKER_URL) or local /api/cf/* parity routes.
 */

import { auth } from "../lib/firebase";
import type {
  CloudflareEdgeSnapshot,
  EmbedWidgetConfig,
  LiveClassroomSession,
  LiveSessionProvider,
  QrInviteTokenPayload,
} from "../core/edu-types";
import type { GoogleClassroomSyncMap } from "../domain/ports";
import {
  enqueueOfflineOutboxItem,
  flushOfflineOutbox,
} from "../infrastructure/storage/indexedDbStore";
import type {
  CanonicalExamRecord,
  CanonicalQuestionRecord,
  LegacyImportDefaults,
  LegacyImportFormat,
  LegacyImportPreviewResult,
  LibraryCatalogSummary,
  LibraryQueryFilters,
  LibraryStatsSummary,
} from "../core/library-schema";
import type {
  FeatureEntitlementConfig,
  IdentityVerificationStatus,
  MemberAccessStatus,
  MemberPlanTier,
} from "../core/feature-entitlements";

const WORKER_BASE = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_CLOUDFLARE_WORKER_URL || ""
).replace(/\/+$/, "");

function apiUrl(path: string): string {
  if (WORKER_BASE) return `${WORKER_BASE}${path}`;
  return path;
}

export async function getEdgeAuthHeaders(includeContentType = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }
  const user = auth.currentUser;
  if (user) {
    try {
      const idToken = await user.getIdToken();
      headers["Authorization"] = `Bearer ${idToken}`;
    } catch {
      // Unauthenticated preview fallback
    }
  }
  return headers;
}

const authHeaders = getEdgeAuthHeaders;

export async function fetchEdgeSnapshot(): Promise<CloudflareEdgeSnapshot> {
  try {
    const res = await fetch(apiUrl("/api/cf/snapshot"), {
      headers: await authHeaders(false),
    });
    if (!res.ok) {
      throw new Error("Không thể đọc trạng thái hạ tầng Cloudflare.");
    }
    return (await res.json()) as CloudflareEdgeSnapshot;
  } catch {
    return {
      mode: "edge_parity_local",
      d1TablesReady: 15,
      tenantsCount: 2,
      learnersCount: 0,
      examsCount: 0,
      questionsCount: 0,
      mediaMirroredCount: 0,
      mediaExternalPendingCount: 0,
      liveSessionsCount: 0,
      aiCache: {
        totalEntries: 0,
        totalHits: 0,
        estimatedTokensSaved: 0,
        lastUpdatedAt: new Date().toISOString(),
      },
    };
  }
}

export async function triggerAdminSeedD1(mediaUrls?: string[]): Promise<{
  ok: boolean;
  examsSeeded: number;
  questionsSeeded: number;
  learnersSeeded: number;
  mediaRegistered?: number;
  message: string;
}> {
  const res = await fetch(apiUrl("/api/cf/admin/seed-d1"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ force: false, mediaUrls: mediaUrls || [] }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Lỗi đồng bộ dữ liệu thư viện.");
  return data;
}

export async function triggerAdminMirrorMediaR2(): Promise<{
  ok: boolean;
  scannedUrls: number;
  mirroredCount: number;
  skippedCount: number;
  failedCount: number;
  remainingPending?: number;
  sampleAssets: Array<{ sourceUrl: string; r2Url: string; objectKey: string }>;
  message: string;
}> {
  const res = await fetch(apiUrl("/api/cf/admin/mirror-media"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ limit: 30 }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Lỗi đồng bộ tệp media về kho lưu trữ.");
  return data;
}

export async function fetchLiveSessions(params?: {
  tenantId?: string;
  classroomId?: string;
}): Promise<LiveClassroomSession[]> {
  try {
    const q = new URLSearchParams();
    if (params?.tenantId) q.set("tenantId", params.tenantId);
    if (params?.classroomId) q.set("classroomId", params.classroomId);
    const qs = q.toString();
    const res = await fetch(apiUrl(`/api/cf/live-sessions${qs ? `?${qs}` : ""}`), {
      headers: await authHeaders(false),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { sessions?: LiveClassroomSession[] };
    return data.sessions || [];
  } catch {
    return [];
  }
}

export async function saveLiveClassroomSession(input: {
  tenantId: string;
  classroomId: string;
  classroomName: string;
  title: string;
  subjectName: string;
  teacherUid: string;
  teacherName: string;
  provider: LiveSessionProvider;
  meetingUrl: string;
  meetingCode?: string;
  passcode?: string;
  calendarEventId?: string;
  isLivestream: boolean;
  scheduledStart: string;
  scheduledEnd: string;
}): Promise<LiveClassroomSession> {
  const res = await fetch(apiUrl("/api/cf/live-sessions"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Không thể lưu phòng học trực tuyến.");
  return data.session as LiveClassroomSession;
}

export async function deleteLiveClassroomSession(sessionId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/cf/live-sessions/${encodeURIComponent(sessionId)}`), {
    method: "DELETE",
    headers: await authHeaders(false),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Không thể xóa phòng học.");
  }
}

export async function checkinLiveSessionAttendance(
  sessionId: string,
  payload: { studentId: string; studentName: string; studentCode?: string },
): Promise<{ ok: boolean; checkedInAt: string; attendeeCount: number }> {
  const res = await fetch(
    apiUrl(`/api/cf/live-sessions/${encodeURIComponent(sessionId)}/checkin`),
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(payload),
    },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Không thể điểm danh lớp trực tuyến.");
  return data;
}

export async function createQrInviteToken(input: {
  tenantId: string;
  studentCode: string;
  classCodeHash: string;
  studentName: string;
}): Promise<QrInviteTokenPayload> {
  const res = await fetch(apiUrl("/api/cf/vnedu/qr-invite"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Không thể tạo mã mời QR.");
  return data.invite as QrInviteTokenPayload;
}

export async function verifyAndLinkByQrToken(token: string): Promise<{
  ok: boolean;
  studentCode: string;
  classCodeHash: string;
  studentName: string;
  tenantId: string;
}> {
  const res = await fetch(apiUrl("/api/cf/vnedu/link-by-token"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Mã mời không hợp lệ hoặc đã hết hạn.");
  return data;
}

export async function verifyTuitionInvoiceSettlement(input: {
  invoiceId: string;
  studentCode: string;
  amountVnd: number;
  transactionRef?: string;
}): Promise<{ ok: boolean; status: "paid"; transactionRef: string; settledAt: string }> {
  const res = await fetch(apiUrl("/api/cf/vnedu/tuition/verify"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Chưa xác thực được giao dịch học phí.");
  return data;
}

export async function generateSignedEmbedConfig(input: {
  tenantId: string;
  module: EmbedWidgetConfig["module"];
  targetOrigin: string;
}): Promise<EmbedWidgetConfig> {
  const res = await fetch(apiUrl("/api/cf/embed/token"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Không thể tạo token nhúng.");
  return data.config as EmbedWidgetConfig;
}

export async function fetchWorkspaceSyncMapEdge(): Promise<GoogleClassroomSyncMap | null> {
  if (!auth.currentUser) return null;
  try {
    const res = await fetch(apiUrl("/api/cf/workspace/sync-map"), {
      headers: await authHeaders(false),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { syncMap?: GoogleClassroomSyncMap };
    return data.syncMap || null;
  } catch {
    return null;
  }
}

export async function saveWorkspaceSyncMapEdge(syncMap: GoogleClassroomSyncMap): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    const res = await fetch(apiUrl("/api/cf/workspace/sync-map"), {
      method: "PUT",
      headers: await authHeaders(),
      body: JSON.stringify({ syncMap }),
    });
    return res.ok;
  } catch {
    await enqueueOfflineOutboxItem({
      id: `sync-map-${Date.now()}`,
      idempotencyKey: `sync-map-${auth.currentUser.uid}`,
      kind: "workspace_sync_map",
      endpoint: "/api/cf/workspace/sync-map",
      payload: { syncMap },
    });
    return false;
  }
}

export async function syncOfflineExamSubmissionEdge(input: {
  idempotencyKey: string;
  examId: string;
  examTitle: string;
  score10: number;
  totalQuestions: number;
  completedAt: string;
  answers: Record<string, string>;
}): Promise<{ ok: boolean; syncedAt: string }> {
  if (!auth.currentUser || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    await enqueueOfflineOutboxItem({
      id: input.idempotencyKey,
      idempotencyKey: input.idempotencyKey,
      kind: "exam_submission",
      endpoint: "/api/cf/submissions/sync",
      payload: input,
    });
    return { ok: false, syncedAt: "" };
  }
  try {
    const res = await fetch(apiUrl("/api/cf/submissions/sync"), {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw new Error("Sync deferred");
    }
    const data = (await res.json()) as { ok: boolean; syncedAt: string };
    return data;
  } catch {
    await enqueueOfflineOutboxItem({
      id: input.idempotencyKey,
      idempotencyKey: input.idempotencyKey,
      kind: "exam_submission",
      endpoint: "/api/cf/submissions/sync",
      payload: input,
    });
    return { ok: false, syncedAt: "" };
  }
}

export async function flushEdgeOutboxQueue(): Promise<{ flushed: number; remaining: number }> {
  if (!auth.currentUser) return { flushed: 0, remaining: 0 };
  return flushOfflineOutbox(async (item) => {
    const method = item.kind === "workspace_sync_map" ? "PUT" : "POST";
    const res = await fetch(apiUrl(item.endpoint), {
      method,
      headers: await authHeaders(),
      body: JSON.stringify(item.payload),
    });
    return res.ok;
  });
}

export async function generateAiLessonPlan5512Edge(input: {
  subjectName: string;
  gradeLevel: string;
  textbookSeries: string;
  lessonTitle: string;
  durationPeriods: number;
  teacherNote?: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/ai-lesson-plan"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as { lessonPlan?: Record<string, unknown>; error?: string };
  if (!res.ok || !data.lessonPlan) {
    throw new Error(data.error || "Không thể soạn giáo án CV 5512 bằng AI.");
  }
  return data.lessonPlan;
}

export async function fetchMyLessonPlansEdge(): Promise<Array<Record<string, unknown>>> {
  if (!auth.currentUser) return [];
  try {
    const res = await fetch(apiUrl("/api/cf/lesson-plans"), {
      headers: await authHeaders(false),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { lessonPlans?: Array<Record<string, unknown>> };
    return Array.isArray(data.lessonPlans) ? data.lessonPlans : [];
  } catch {
    return [];
  }
}

export async function saveLessonPlanEdge(
  plan: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/cf/lesson-plans"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(plan),
  });
  const data = (await res.json()) as { lessonPlan?: Record<string, unknown>; error?: string };
  if (!res.ok || !data.lessonPlan) {
    throw new Error(data.error || "Không thể lưu giáo án lên Cloud.");
  }
  return data.lessonPlan;
}

export async function deleteLessonPlanEdge(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/cf/lesson-plans/${encodeURIComponent(id)}`), {
    method: "DELETE",
    headers: await authHeaders(false),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Không thể xóa giáo án.");
  }
}

export async function generateAiAdminReportEdge(
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/ai-admin-report"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as { report?: Record<string, unknown>; error?: string };
  if (!res.ok || !data.report) {
    throw new Error(data.error || "Không thể tạo báo cáo tự động.");
  }
  return data.report;
}

export async function publishSharedResourceEdge(
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/cf/share"), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as { resource?: Record<string, unknown>; error?: string };
  if (!res.ok || !data.resource) {
    throw new Error(data.error || "Không thể tạo liên kết chia sẻ.");
  }
  return data.resource;
}

export async function fetchSharedResourceBySlugEdge(
  slug: string,
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(apiUrl(`/api/cf/share/${encodeURIComponent(slug)}`));
    if (!res.ok) return null;
    const data = (await res.json()) as { resource?: Record<string, unknown> };
    return data.resource || null;
  } catch {
    return null;
  }
}

export async function remixSharedResourceEdge(
  slug: string,
): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl(`/api/cf/share/${encodeURIComponent(slug)}/remix`), {
    method: "POST",
    headers: await authHeaders(),
  });
  const data = (await res.json()) as { resource?: Record<string, unknown>; error?: string };
  if (!res.ok || !data.resource) {
    throw new Error(data.error || "Không thể nhân bản tài nguyên chia sẻ.");
  }
  return data.resource;
}

export async function uploadFileToR2Edge(
  file: File,
  adminToken: string,
  tenantId = "tks-national",
): Promise<{ ok: boolean; objectKey: string; url: string; contentType: string; sizeBytes: number }> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("tenantId", tenantId);
  const res = await fetch(apiUrl("/api/upload"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
    body: formData,
  });
  const data = (await res.json()) as {
    ok?: boolean;
    objectKey?: string;
    url?: string;
    contentType?: string;
    sizeBytes?: number;
    error?: string;
  };
  if (!res.ok || !data.url || !data.objectKey) {
    throw new Error(data.error || "Không thể tải tệp lên kho lưu trữ.");
  }
  return {
    ok: true,
    objectKey: data.objectKey,
    url: data.url,
    contentType: data.contentType || file.type || "application/octet-stream",
    sizeBytes: data.sizeBytes ?? file.size,
  };
}

// =============================================================================
// STANDARDIZED CANONICAL LIBRARY CLIENT (/api/cf/library/*)
// =============================================================================

export async function fetchLibraryStatsEdge(): Promise<LibraryStatsSummary | null> {
  try {
    const res = await fetch(apiUrl("/api/cf/library/stats"), {
      credentials: "same-origin",
      headers: await authHeaders(false),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { stats?: LibraryStatsSummary };
    return data.stats || null;
  } catch {
    return null;
  }
}

export async function queryLibraryExamsEdge(
  filters: LibraryQueryFilters & { mine?: boolean } = {},
): Promise<{ total: number; exams: CanonicalExamRecord[]; summary?: LibraryCatalogSummary }> {
  const q = new URLSearchParams();
  if (filters.q) q.set("q", filters.q);
  if (filters.grade !== undefined && filters.grade !== "all") q.set("grade", String(filters.grade));
  if (filters.subjectId && filters.subjectId !== "all") q.set("subjectId", filters.subjectId);
  if (filters.purposeCode && filters.purposeCode !== "all") q.set("purposeCode", filters.purposeCode);
  if (filters.approvalStatus && filters.approvalStatus !== "all") q.set("approvalStatus", filters.approvalStatus);
  if (filters.system && filters.system !== "all") q.set("system", filters.system);
  if (filters.year !== undefined && filters.year !== "all") q.set("year", String(filters.year));
  if (filters.sort && filters.sort !== "default") q.set("sort", filters.sort);
  if (filters.includeSummary) q.set("includeSummary", "1");
  if (filters.mine) q.set("mine", "1");
  if (filters.page) q.set("page", String(filters.page));
  if (filters.limit) q.set("limit", String(filters.limit));

  const res = await fetch(apiUrl(`/api/cf/library/exams?${q.toString()}`), {
    credentials: "same-origin",
    headers: await authHeaders(false),
  });
  const data = (await res.json()) as {
    total?: number;
    exams?: CanonicalExamRecord[];
    summary?: LibraryCatalogSummary;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "Không thể tải danh sách đề thi chuẩn.");
  return { total: data.total || 0, exams: data.exams || [], summary: data.summary };
}

export async function fetchLibraryExamDetailEdge(
  examId: string,
): Promise<{ exam: CanonicalExamRecord; questions: CanonicalQuestionRecord[] }> {
  const res = await fetch(apiUrl(`/api/cf/library/exams/${encodeURIComponent(examId)}`), {
    credentials: "same-origin",
    headers: await authHeaders(false),
  });
  const data = (await res.json()) as {
    exam?: CanonicalExamRecord;
    questions?: CanonicalQuestionRecord[];
    error?: string;
  };
  if (!res.ok || !data.exam) throw new Error(data.error || "Không thể tải chi tiết đề thi.");
  return { exam: data.exam, questions: data.questions || [] };
}

export async function queryLibraryQuestionsEdge(
  filters: LibraryQueryFilters & { mine?: boolean } = {},
): Promise<{ total: number; questions: CanonicalQuestionRecord[] }> {
  const q = new URLSearchParams();
  if (filters.q) q.set("q", filters.q);
  if (filters.grade !== undefined && filters.grade !== "all") q.set("grade", String(filters.grade));
  if (filters.subjectId && filters.subjectId !== "all") q.set("subjectId", filters.subjectId);
  if (filters.format && filters.format !== "all") q.set("format", filters.format);
  if (filters.difficulty && filters.difficulty !== "all") q.set("difficulty", filters.difficulty);
  if (filters.approvalStatus && filters.approvalStatus !== "all") q.set("approvalStatus", filters.approvalStatus);
  if (filters.mine) q.set("mine", "1");
  if (filters.page) q.set("page", String(filters.page));
  if (filters.limit) q.set("limit", String(filters.limit));

  const res = await fetch(apiUrl(`/api/cf/library/questions?${q.toString()}`), {
    credentials: "same-origin",
    headers: await authHeaders(false),
  });
  const data = (await res.json()) as {
    total?: number;
    questions?: CanonicalQuestionRecord[];
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "Không thể tải ngân hàng câu hỏi chuẩn.");
  return { total: data.total || 0, questions: data.questions || [] };
}

export async function previewOrCommitLibraryImportEdge(input: {
  format: LegacyImportFormat;
  rawPayload: unknown;
  defaults?: LegacyImportDefaults;
  mode: "preview" | "commit";
  archiveToR2?: boolean;
}): Promise<{
  ok: boolean;
  mode: "preview" | "commit";
  detectedFormat: Exclude<LegacyImportFormat, "auto">;
  diagnostics?: LegacyImportPreviewResult["diagnostics"] & {
    alreadyInDatabase?: number;
    netNewQuestions?: number;
  };
  package?: LegacyImportPreviewResult["package"];
  batchId?: string;
  examsAdded?: number;
  examsSkipped?: number;
  questionsAdded?: number;
  questionsSkipped?: number;
  r2ArchiveKey?: string;
}> {
  const res = await fetch(apiUrl("/api/cf/library/import"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Lỗi chuẩn hóa & nạp dữ liệu thư viện.");
  return data;
}

export async function saveCanonicalQuestionEdge(
  question: Partial<CanonicalQuestionRecord>,
): Promise<{ ok: boolean; id: string }> {
  const isUpdate = Boolean(question.id && !question.parentQuestionId);
  const endpoint = isUpdate
    ? apiUrl(`/api/cf/library/questions/${encodeURIComponent(question.id!)}`)
    : apiUrl("/api/cf/library/questions");
  const res = await fetch(endpoint, {
    method: isUpdate ? "PUT" : "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(question),
  });
  const data = (await res.json()) as { ok?: boolean; id?: string; error?: string };
  if (!res.ok || !data.id) throw new Error(data.error || "Không thể lưu câu hỏi chuẩn hóa.");
  return { ok: true, id: data.id };
}

export async function deleteCanonicalQuestionEdge(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/cf/library/questions/${encodeURIComponent(id)}`), {
    method: "DELETE",
    credentials: "same-origin",
    headers: await authHeaders(false),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Không thể xóa câu hỏi.");
  }
}

export async function updateCanonicalExamEdge(
  examId: string,
  updates: Partial<CanonicalExamRecord>,
): Promise<{ ok: boolean; id: string }> {
  const res = await fetch(apiUrl(`/api/cf/library/exams/${encodeURIComponent(examId)}`), {
    method: "PUT",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(updates),
  });
  const data = (await res.json()) as { ok?: boolean; id?: string; error?: string };
  if (!res.ok || !data.id) throw new Error(data.error || "Không thể cập nhật đề thi.");
  return { ok: true, id: data.id };
}

export async function deleteCanonicalExamEdge(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/cf/library/exams/${encodeURIComponent(id)}`), {
    method: "DELETE",
    credentials: "same-origin",
    headers: await authHeaders(false),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Không thể xóa đề thi.");
  }
}

export function getLibraryExportDownloadUrl(filters?: { subjectId?: string; grade?: number | "all" }): string {
  const q = new URLSearchParams();
  if (filters?.subjectId && filters.subjectId !== "all") q.set("subjectId", filters.subjectId);
  if (filters?.grade !== undefined && filters.grade !== "all") q.set("grade", String(filters.grade));
  const qs = q.toString();
  return apiUrl(`/api/cf/library/export${qs ? `?${qs}` : ""}`);
}

export interface PracticeAiGradePayload {
  examTitle: string;
  subjectName: string;
  studentName: string;
  mode: string;
  teacherScore10: number;
  totalQuestions: number;
  totalPointsEarned: number;
  partStats: {
    mcqCorrect: number;
    mcqTotal: number;
    tfPoints: number;
    tfTotal: number;
    shortCorrect: number;
    shortTotal: number;
  };
  questionsSummary: Array<{
    index: number;
    format: "mcq" | "true_false" | "short_answer";
    topic: string;
    content: string;
    studentAnswer: string;
    teacherKey: string;
    teacherPoints: number;
    explanation: string;
  }>;
}

export interface PracticeAiGradeApiResponse {
  aiScore10: number;
  agreementSummary: string;
  praiseMessage: string;
  encouragementMessage: string;
  studyNextStep?: string;
  questionHighlights?: Array<{
    index: number;
    status: "aligned" | "partial_credit" | "needs_review";
    note: string;
  }>;
}

export async function gradePracticeExamWithAiEdge(
  payload: PracticeAiGradePayload,
): Promise<PracticeAiGradeApiResponse> {
  const res = await fetch(apiUrl("/api/ai-grade-practice"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<PracticeAiGradeApiResponse> & {
    error?: string;
  };
  if (!res.ok || typeof data.aiScore10 !== "number") {
    throw new Error(
      res.status === 401
        ? "Hãy đăng nhập tài khoản Google để kích hoạt chấm điểm & nhận xét động viên từ AI."
        : data.error || "Không thể chấm điểm đối chiếu với AI lúc này.",
    );
  }
  return {
    aiScore10: data.aiScore10,
    agreementSummary: data.agreementSummary || "",
    praiseMessage: data.praiseMessage || "",
    encouragementMessage: data.encouragementMessage || "",
    studyNextStep: data.studyNextStep || "",
    questionHighlights: Array.isArray(data.questionHighlights) ? data.questionHighlights : [],
  };
}

export async function fetchFeatureEntitlementConfigEdge(): Promise<FeatureEntitlementConfig | null> {
  try {
    const res = await fetch(apiUrl("/api/cf/feature-config"), {
      credentials: "same-origin",
      headers: await authHeaders(false),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { config?: FeatureEntitlementConfig };
    return data.config || null;
  } catch {
    return null;
  }
}

export async function saveFeatureEntitlementConfigEdge(
  config: FeatureEntitlementConfig,
): Promise<FeatureEntitlementConfig | null> {
  try {
    const res = await fetch(apiUrl("/api/cf/admin/feature-config"), {
      method: "PUT",
      credentials: "same-origin",
      headers: await authHeaders(),
      body: JSON.stringify(config),
    });
    const data = (await res.json().catch(() => ({}))) as {
      config?: FeatureEntitlementConfig;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Không thể đồng bộ cấu hình lên Cloudflare Edge.");
    }
    return data.config || config;
  } catch {
    return null;
  }
}

export async function registerMemberProfileEdge(input: {
  displayName: string;
  role: "student" | "teacher";
  schoolName: string;
  gradeOrSubject: string;
  phone: string;
  nationalOrTeacherCode: string;
  verificationDetail: string;
  turnstileToken?: string;
}): Promise<{ ok: boolean; accessStatus?: MemberAccessStatus; planTier?: MemberPlanTier }> {
  const res = await fetch(apiUrl("/api/cf/member/register"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    accessStatus?: MemberAccessStatus;
    planTier?: MemberPlanTier;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Không thể đồng bộ hồ sơ đăng ký lên máy chủ Edge.");
  }
  return {
    ok: true,
    accessStatus: data.accessStatus,
    planTier: data.planTier,
  };
}

export async function adminReviewMemberAccessEdge(input: {
  targetUid: string;
  targetName?: string;
  targetEmail?: string;
  accessStatus?: MemberAccessStatus;
  planTier?: MemberPlanTier;
  identityStatus?: IdentityVerificationStatus;
  personaMode?: "student" | "teacher" | "volunteer";
}): Promise<boolean> {
  try {
    const res = await fetch(apiUrl("/api/cf/admin/member-access"), {
      method: "POST",
      credentials: "same-origin",
      headers: await authHeaders(),
      body: JSON.stringify(input),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface AiAlternativeSolutionMethod {
  title: string;
  approachTag: string;
  contentMarkdown: string;
  modelUsed: string;
  createdAt: string;
}

export interface AiQuestionSolutionRecord {
  id: string;
  questionId: string;
  examId?: string | null;
  popularityScore: number;
  attemptCount: number;
  aiAnswerKey: string;
  teacherAnswerKey: string;
  isKeyAligned: boolean;
  solutionMarkdown: string;
  alternativeMethods: AiAlternativeSolutionMethod[];
  modelUsed: string;
  revisionNumber: number;
  r2ObjectKey?: string | null;
  quotaDate: string;
  lastSolvedAt: string;
}

export interface AiSolverConfig {
  enabled: boolean;
  dailyFreeQuotaCap: number;
  batchSizePerRun: number;
  primaryModel: string;
  fallbackModel: string;
  refreshPopularAfterHours: number;
  maxAlternativeMethods: number;
}

export interface AiSolverRunRecord {
  id: string;
  triggerSource: string;
  runPhase: string;
  processedCount: number;
  alignedCount: number;
  mismatchCount: number;
  quotaUsedToday: number;
  quotaLimitToday: number;
  modelUsed: string;
  status: string;
  summary: string;
  createdAt: string;
}

export interface AiLibraryStatsResponse {
  ok: boolean;
  config: AiSolverConfig;
  quota: {
    date: string;
    usedToday: number;
    remainingToday: number;
    dailyCap: number;
    cooldownUntil?: string | null;
  };
  coverage: {
    totalQuestionsInLibrary: number;
    solvedQuestionsCount: number;
    unsolvedQuestionsCount: number;
    coveragePercent: number;
    alignedCount: number;
    mismatchCount: number;
    alignmentRatePercent: number;
    totalExamsCount: number;
  };
  topPopularExams: Array<{
    id: string;
    title: string;
    grade: number;
    subjectId: string;
    attemptCount: number;
    questionCount: number;
    aiSolvedCount: number;
    aiAlignedCount: number;
  }>;
  recentSolutions: AiQuestionSolutionRecord[];
  recentRuns: AiSolverRunRecord[];
}

export async function fetchAiLibraryStatsEdge(): Promise<AiLibraryStatsResponse | null> {
  try {
    const res = await fetch(apiUrl("/api/cf/ai-library/stats"), {
      credentials: "same-origin",
      headers: await authHeaders(false),
    });
    if (!res.ok) return null;
    return (await res.json()) as AiLibraryStatsResponse;
  } catch {
    return null;
  }
}

export async function fetchAiQuestionSolutionEdge(
  questionId: string,
): Promise<AiQuestionSolutionRecord | null> {
  if (!questionId) return null;
  try {
    const res = await fetch(
      apiUrl(`/api/cf/ai-library/question/${encodeURIComponent(questionId)}`),
      { credentials: "same-origin" },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { solution?: AiQuestionSolutionRecord | null };
    return data.solution || null;
  } catch {
    return null;
  }
}

export async function fetchAiExamSolutionsEdge(examId: string): Promise<{
  solutions: AiQuestionSolutionRecord[];
  solutionsByQuestionId: Record<string, AiQuestionSolutionRecord>;
  alignedCount: number;
  totalSolved: number;
} | null> {
  if (!examId) return null;
  try {
    const res = await fetch(apiUrl(`/api/cf/ai-library/exam/${encodeURIComponent(examId)}`), {
      credentials: "same-origin",
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      solutions: AiQuestionSolutionRecord[];
      solutionsByQuestionId: Record<string, AiQuestionSolutionRecord>;
      alignedCount: number;
      totalSolved: number;
    };
  } catch {
    return null;
  }
}

export async function trackLibraryAttemptEdge(input: {
  examId?: string;
  questionIds?: string[];
}): Promise<void> {
  try {
    await fetch(apiUrl("/api/cf/library/track-attempt"), {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function triggerAiSolverBatchEdge(input?: {
  maxItems?: number;
  mode?: "auto" | "initial_coverage" | "popular_refresh";
}): Promise<{
  ok: boolean;
  run?: AiSolverRunRecord;
  message?: string;
  error?: string;
}> {
  const res = await fetch(apiUrl("/api/cf/admin/ai-solver/run-batch"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input || {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    run?: AiSolverRunRecord;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Không thể kích hoạt AI Solver chạy lô ưu tiên.");
  }
  return { ok: true, run: data.run, message: data.message };
}

export async function saveAiSolverConfigEdge(
  config: Partial<AiSolverConfig>,
): Promise<AiSolverConfig> {
  const res = await fetch(apiUrl("/api/cf/admin/ai-solver/config"), {
    method: "PUT",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(config),
  });
  const data = (await res.json().catch(() => ({}))) as {
    config?: AiSolverConfig;
    error?: string;
  };
  if (!res.ok || !data.config) {
    throw new Error(data.error || "Không thể lưu cấu hình AI Solver.");
  }
  return data.config;
}

// =============================================================================
// UNIVERSAL IMPORTER, ON-DEMAND AI SOLVE-NOW, MOET MATRIX & ONLINE EXAM ROOM
// =============================================================================

import type {
  NormalizedExamImportResult,
  NormalizedQuestionV2,
  SupportedImportPlatform,
} from "../core/universal-exam-importer";
import type {
  GeneratedExamVariant,
  MatrixCellSpec,
  MoetMatrixBlueprint,
  MoetQuestionGradeDetail,
} from "../core/moet-matrix-engine";

export interface PreviewImportQuestionItem extends NormalizedQuestionV2 {
  isDuplicate: boolean;
  existingQuestionId?: string | null;
}

export async function solveQuestionNowEdge(input: {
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
}): Promise<{ solution: AiQuestionSolutionRecord; cached: boolean; quotaRemaining?: number }> {
  const res = await fetch(apiUrl("/api/cf/ai-library/solve-now"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(false),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    solution?: AiQuestionSolutionRecord;
    cached?: boolean;
    quotaRemaining?: number;
    error?: string;
  };
  if (!res.ok || !data.solution) {
    throw new Error(data.error || "Không thể gọi AI giải câu hỏi ngay lúc này.");
  }
  return {
    solution: data.solution,
    cached: Boolean(data.cached),
    quotaRemaining: data.quotaRemaining,
  };
}

export async function previewUniversalImportEdge(input: {
  content: string;
  platformHint?: SupportedImportPlatform;
  title?: string;
  grade?: string;
  subject?: string;
  durationMinutes?: number;
}): Promise<{
  result: Omit<NormalizedExamImportResult, "questions"> & { questions: PreviewImportQuestionItem[] };
  duplicateCount: number;
  newCount: number;
}> {
  const res = await fetch(apiUrl("/api/cf/library/preview-import"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    result?: Omit<NormalizedExamImportResult, "questions"> & {
      questions: PreviewImportQuestionItem[];
    };
    duplicateCount?: number;
    newCount?: number;
    error?: string;
  };
  if (!res.ok || !data.result) {
    throw new Error(data.error || "Không thể phân tích đề thi đầu vào.");
  }
  return {
    result: data.result,
    duplicateCount: data.duplicateCount ?? 0,
    newCount: data.newCount ?? 0,
  };
}

export async function commitUniversalImportEdge(input: {
  title: string;
  grade: string;
  subject: string;
  durationMinutes: number;
  platform: SupportedImportPlatform;
  questions: NormalizedQuestionV2[];
  duplicateStrategy: "skip" | "overwrite";
  createExamRecord?: boolean;
}): Promise<{
  ok: boolean;
  batchId: string;
  examId: string | null;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  questionIds: string[];
}> {
  const res = await fetch(apiUrl("/api/cf/library/commit-import"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    batchId?: string;
    examId?: string | null;
    addedCount?: number;
    updatedCount?: number;
    skippedCount?: number;
    questionIds?: string[];
    error?: string;
  };
  if (!res.ok || !data.batchId) {
    throw new Error(data.error || "Không thể lưu bộ câu hỏi vào Kho chuẩn.");
  }
  return {
    ok: true,
    batchId: data.batchId,
    examId: data.examId ?? null,
    addedCount: data.addedCount ?? 0,
    updatedCount: data.updatedCount ?? 0,
    skippedCount: data.skippedCount ?? 0,
    questionIds: Array.isArray(data.questionIds) ? data.questionIds : [],
  };
}

export async function listExamMatricesEdge(): Promise<
  Array<MoetMatrixBlueprint & { updatedAt: string; aiFilledCount: number }>
> {
  try {
    const res = await fetch(apiUrl("/api/exam-studio/matrices"), {
      credentials: "same-origin",
      headers: await authHeaders(false),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      matrices?: Array<MoetMatrixBlueprint & { updatedAt: string; aiFilledCount: number }>;
    };
    return Array.isArray(data.matrices) ? data.matrices : [];
  } catch {
    return [];
  }
}

export async function buildAndPublishMatrixExamEdge(input: {
  action: "assemble_only" | "publish";
  matrix: MoetMatrixBlueprint;
  selectedQuestions?: NormalizedQuestionV2[];
  extraPool?: NormalizedQuestionV2[];
  autoGenerateMissingWithAi?: boolean;
  variantCodes?: string[];
  shuffleMode?: "full" | "keep_parts" | "none";
  allowGuestRoster?: boolean;
  antiCheat?: { blockCopy?: boolean; trackTabSwitch?: boolean };
}): Promise<{
  ok: boolean;
  matrixId: string;
  selectedQuestions?: NormalizedQuestionV2[];
  missingCells?: Array<{ cell: MatrixCellSpec; missingCount: number }>;
  totalMatchedPoints?: number;
  aiGeneratedCount?: number;
  assignmentId?: string;
  accessCode?: string;
  shareUrl?: string;
  variants?: GeneratedExamVariant[];
}> {
  const res = await fetch(apiUrl("/api/exam-studio/matrix/build-and-publish"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    matrixId?: string;
    selectedQuestions?: NormalizedQuestionV2[];
    missingCells?: Array<{ cell: MatrixCellSpec; missingCount: number }>;
    totalMatchedPoints?: number;
    aiGeneratedCount?: number;
    assignmentId?: string;
    accessCode?: string;
    shareUrl?: string;
    variants?: GeneratedExamVariant[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Không thể lắp ráp hoặc xuất bản đề từ ma trận.");
  }
  return {
    ok: true,
    matrixId: data.matrixId || input.matrix.id,
    selectedQuestions: data.selectedQuestions,
    missingCells: data.missingCells,
    totalMatchedPoints: data.totalMatchedPoints,
    aiGeneratedCount: data.aiGeneratedCount,
    assignmentId: data.assignmentId,
    accessCode: data.accessCode,
    shareUrl: data.shareUrl,
    variants: data.variants,
  };
}

export interface PublicOnlineExamRoom {
  id: string;
  accessCode: string;
  title: string;
  teacherName: string;
  durationMinutes: number;
  allowGuestRoster: boolean;
  antiCheat: { blockCopy?: boolean; trackTabSwitch?: boolean };
  availableVariantCodes: string[];
  variant: {
    variantCode: string;
    questions: Array<{
      uid: string;
      originalQuestionId: string;
      orderIndex: number;
      questionType: "mcq" | "true_false" | "short_answer" | "essay";
      stem: string;
      options?: Array<{ id: string; text: string }>;
      statements?: Array<{ id: "a" | "b" | "c" | "d"; text: string }>;
      chapter: string;
      topic: string;
      cognitiveLevel: string;
      points: number;
    }>;
  } | null;
  rawMarkdown?: string;
}

export async function fetchOnlineExamRoomEdge(
  accessCode: string,
  variantCode?: string,
): Promise<PublicOnlineExamRoom | null> {
  try {
    const q = variantCode ? `?variant=${encodeURIComponent(variantCode)}` : "";
    const res = await fetch(
      apiUrl(`/api/exam-studio/room/${encodeURIComponent(accessCode)}${q}`),
      { credentials: "same-origin" },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { room?: PublicOnlineExamRoom };
    return data.room || null;
  } catch {
    return null;
  }
}

export async function submitOnlineExamRoomEdge(
  accessCode: string,
  input: {
    studentName: string;
    studentClass: string;
    variantCode: string;
    answers: Record<string, unknown>;
    tabSwitchCount: number;
    timeSpentSeconds: number;
    idempotencyKey?: string;
  },
): Promise<{
  ok: boolean;
  submissionId: string;
  submittedAt: string;
  score10: number;
  totalEarned: number;
  totalPossible: number;
  details: MoetQuestionGradeDetail[];
}> {
  const res = await fetch(
    apiUrl(`/api/exam-studio/room/${encodeURIComponent(accessCode)}/submit`),
    {
      method: "POST",
      credentials: "same-origin",
      headers: await authHeaders(false),
      body: JSON.stringify(input),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    submissionId?: string;
    submittedAt?: string;
    score10?: number;
    totalEarned?: number;
    totalPossible?: number;
    details?: MoetQuestionGradeDetail[];
    error?: string;
  };
  if (!res.ok || !data.submissionId) {
    throw new Error(data.error || "Không thể nộp bài thi trực tuyến.");
  }
  return {
    ok: true,
    submissionId: data.submissionId,
    submittedAt: data.submittedAt || new Date().toISOString(),
    score10: data.score10 ?? 0,
    totalEarned: data.totalEarned ?? 0,
    totalPossible: data.totalPossible ?? 10,
    details: Array.isArray(data.details) ? data.details : [],
  };
}

export interface MatrixAnalyticsResponse {
  ok: boolean;
  assignment: { id: string; accessCode: string; title: string; createdAt: string };
  matrixCells: MatrixCellSpec[];
  summary: {
    submissionCount: number;
    avgScore10: number;
    highestScore10: number;
    tabSwitchAlertCount: number;
  };
  questionPerformance: Array<{
    questionId: string;
    chapter: string;
    cognitiveLevel: string;
    questionType: string;
    stemPreview: string;
    attempts: number;
    accuracyPercent: number;
    weakFlag: boolean;
  }>;
  weakQuestions: NormalizedQuestionV2[];
  submissions: Array<{
    id: string;
    studentName: string;
    studentClass: string;
    score10: number;
    variantCode: string;
    tabSwitchCount: number;
    timeSpentSeconds: number;
    submittedAt: string;
  }>;
}

export async function fetchMatrixAnalyticsEdge(
  accessCodeOrId: string,
): Promise<MatrixAnalyticsResponse | null> {
  try {
    const res = await fetch(
      apiUrl(`/api/exam-studio/assignments/${encodeURIComponent(accessCodeOrId)}/matrix-analytics`),
      {
        credentials: "same-origin",
        headers: await authHeaders(false),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as MatrixAnalyticsResponse;
  } catch {
    return null;
  }
}

export interface ZpdWeaknessEntry {
  subjectCode: string;
  topicCode: string;
  cognitiveLevel: string;
  masteryScore: number;
  attemptsCount: number;
  wrongCount: number;
  lastAttemptedAt: string;
}

export async function recordZpdAttemptEdge(input: {
  clientSessionId?: string;
  attempts: Array<{
    questionId?: string;
    subjectCode?: string;
    topicCode?: string;
    cognitiveLevel?: string;
    isCorrect: boolean;
  }>;
}): Promise<void> {
  if (!input.attempts || input.attempts.length === 0) return;
  try {
    await fetch(apiUrl("/api/cf/zpd/record-attempt"), {
      method: "POST",
      credentials: "same-origin",
      headers: await authHeaders(),
      body: JSON.stringify(input),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function fetchZpdWeaknessesEdge(
  clientSessionId?: string,
): Promise<{ targetMastery: number; weaknesses: ZpdWeaknessEntry[] } | null> {
  try {
    const q = clientSessionId ? `?clientSessionId=${encodeURIComponent(clientSessionId)}` : "";
    const res = await fetch(apiUrl(`/api/cf/zpd/weaknesses${q}`), {
      credentials: "same-origin",
      headers: await authHeaders(false),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      targetMastery?: number;
      weaknesses?: ZpdWeaknessEntry[];
    };
    return {
      targetMastery: Number(data.targetMastery || 0.75),
      weaknesses: Array.isArray(data.weaknesses) ? data.weaknesses : [],
    };
  } catch {
    return null;
  }
}

export async function generateZpd15mDrillEdge(input?: {
  uid?: string;
  clientSessionId?: string;
  weakTopics?: string[];
  subjectCode?: string;
  targetCount?: number;
}): Promise<{
  title: string;
  durationMinutes: number;
  weakTopics: string[];
  questions: import("../modules/vinatest/vinatest-types").MultipleChoiceQuestion[];
}> {
  const res = await fetch(apiUrl("/api/cf/zpd/generate-15m-drill"), {
    method: "POST",
    credentials: "same-origin",
    headers: await authHeaders(),
    body: JSON.stringify(input || {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    title?: string;
    durationMinutes?: number;
    weakTopics?: string[];
    questions?: import("../modules/vinatest/vinatest-types").MultipleChoiceQuestion[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Không thể khởi tạo đề chữa hổng 15 phút.");
  }
  return {
    title: data.title || "Đề Chữa Hổng Kiến Thức 15 Phút (Vùng ZPD)",
    durationMinutes: data.durationMinutes || 15,
    weakTopics: Array.isArray(data.weakTopics) ? data.weakTopics : [],
    questions: Array.isArray(data.questions) ? data.questions : [],
  };
}

