import { auth } from "../lib/firebase";
import type {
  ApiEnvelope,
  AssembleMatrixRequest,
  AssembleMatrixResult,
  CategoryRecord,
  Cv7991HealthStats,
  ExamRecord,
  ImportBatchPayload,
  MatrixTemplateRecord,
  QuestionBlueprint,
} from "../shared/types";

async function parseJsonEnvelope<T>(res: Response): Promise<ApiEnvelope<T>> {
  const payload = (await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))) as ApiEnvelope<T>;
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || `Yêu cầu thất bại (HTTP ${res.status})`);
  }
  return payload;
}

async function getOptionalFirebaseAuthHeader(): Promise<Record<string, string>> {
  try {
    const user = auth.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export async function fetchCv7991Health(): Promise<Cv7991HealthStats> {
  const res = await fetch("/api/cv7991/health");
  const env = await parseJsonEnvelope<Cv7991HealthStats>(res);
  return env.data!;
}

export async function fetchCategories(): Promise<CategoryRecord[]> {
  const res = await fetch("/api/categories");
  const env = await parseJsonEnvelope<{ items: CategoryRecord[] }>(res);
  return env.data?.items || [];
}

export async function fetchExams(params: {
  grade?: string;
  period?: string;
  has_cv7991?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: ExamRecord[];
  total: number;
  page: number;
  limit: number;
  source?: string;
}> {
  const sp = new URLSearchParams();
  if (params.grade) sp.set("grade", params.grade);
  if (params.period) sp.set("period", params.period);
  if (params.has_cv7991) sp.set("has_cv7991", params.has_cv7991);
  if (params.q) sp.set("q", params.q);
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));

  const res = await fetch(`/api/exams?${sp.toString()}`);
  const env = await parseJsonEnvelope<{ items: ExamRecord[] }>(res);
  return {
    items: env.data?.items || [],
    total: Number(env.meta?.total || 0),
    page: Number(env.meta?.page || 1),
    limit: Number(env.meta?.limit || 20),
    source: typeof env.meta?.source === "string" ? env.meta.source : undefined,
  };
}

export async function fetchExamDetail(
  examId: number,
): Promise<{ exam: ExamRecord; blueprints: QuestionBlueprint[] }> {
  const res = await fetch(`/api/exams/${examId}`);
  const env = await parseJsonEnvelope<{ exam: ExamRecord; blueprints: QuestionBlueprint[] }>(res);
  return env.data!;
}

export async function fetchBlueprints(params: {
  grade?: string;
  part_code?: string;
  strand?: string;
  topic?: string;
  cognitive_level?: string;
  is_real_world?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: Array<QuestionBlueprint & { exam_title?: string }>;
  total: number;
  page: number;
  limit: number;
  fts_used?: boolean;
}> {
  const sp = new URLSearchParams();
  if (params.grade) sp.set("grade", params.grade);
  if (params.part_code) sp.set("part_code", params.part_code);
  if (params.strand) sp.set("strand", params.strand);
  if (params.topic) sp.set("topic", params.topic);
  if (params.cognitive_level) sp.set("cognitive_level", params.cognitive_level);
  if (params.is_real_world) sp.set("is_real_world", params.is_real_world);
  if (params.q) sp.set("q", params.q);
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));

  const res = await fetch(`/api/blueprints?${sp.toString()}`);
  const env = await parseJsonEnvelope<{
    items: Array<QuestionBlueprint & { exam_title?: string }>;
  }>(res);
  return {
    items: env.data?.items || [],
    total: Number(env.meta?.total || 0),
    page: Number(env.meta?.page || 1),
    limit: Number(env.meta?.limit || 20),
    fts_used: Boolean(env.meta?.fts_used),
  };
}

export async function assembleMatrix(
  req: AssembleMatrixRequest,
): Promise<AssembleMatrixResult> {
  const res = await fetch("/api/matrix/assemble", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const env = await parseJsonEnvelope<AssembleMatrixResult>(res);
  return env.data!;
}

export async function fetchMatrixTemplates(): Promise<MatrixTemplateRecord[]> {
  const res = await fetch("/api/matrix/templates");
  const env = await parseJsonEnvelope<{ items: MatrixTemplateRecord[] }>(res);
  return env.data?.items || [];
}

export async function saveMatrixTemplateApi(payload: {
  name: string;
  grade: string;
  exam_period: string;
  duration_minutes: number;
  total_points: number;
  ratio_json: string;
  slots: Array<{
    strand: string;
    topic?: string;
    part_code: string;
    cognitive_level: string;
    question_count: number;
    points_per_question: number;
    selected_blueprint_ids?: number[];
  }>;
}): Promise<{ id: number }> {
  const authHeaders = await getOptionalFirebaseAuthHeader();
  const res = await fetch("/api/matrix/templates", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
    },
    body: JSON.stringify(payload),
  });
  const env = await parseJsonEnvelope<{ id: number }>(res);
  return env.data!;
}

export async function exportMatrixDocument(
  format: "csv" | "html",
  matrix: AssembleMatrixResult,
): Promise<string> {
  const res = await fetch("/api/matrix/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ format, matrix }),
  });
  if (!res.ok) {
    const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errJson?.error || `Xuất file thất bại (HTTP ${res.status})`);
  }
  return res.text();
}

export async function adminImportBatch(
  adminToken: string,
  payload: ImportBatchPayload,
): Promise<{
  imported: number;
  skipped: number;
  totalReceived: number;
  kind: ImportBatchPayload["kind"];
}> {
  const res = await fetch("/api/admin/import", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken.trim()}`,
    },
    body: JSON.stringify(payload),
  });
  const env = await parseJsonEnvelope<{
    imported: number;
    skipped: number;
    totalReceived: number;
    kind: ImportBatchPayload["kind"];
  }>(res);
  return env.data!;
}

export async function adminSyncBundledCatalog(adminToken: string): Promise<{
  categoriesSeeded: number;
  examsSeeded: number;
  blueprintsSeeded: number;
}> {
  const res = await fetch("/api/admin/sync-bundled", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken.trim()}`,
    },
  });
  const env = await parseJsonEnvelope<{
    categoriesSeeded: number;
    examsSeeded: number;
    blueprintsSeeded: number;
  }>(res);
  return env.data!;
}

export async function adminListMissingR2(
  adminToken: string,
  limit = 40,
): Promise<{ items: ExamRecord[]; totalMissing: number }> {
  const res = await fetch(`/api/admin/r2/missing?limit=${limit}`, {
    headers: {
      Authorization: `Bearer ${adminToken.trim()}`,
    },
  });
  const env = await parseJsonEnvelope<{ items: ExamRecord[]; totalMissing: number }>(res);
  return env.data!;
}

export async function adminUploadExamPdfToR2(
  adminToken: string,
  opts: { examId: number; file?: File; sourcePdfUrl?: string },
): Promise<{ examId: number; r2_object_key: string; sizeBytes: number }> {
  if (opts.file) {
    const fd = new FormData();
    fd.append("examId", String(opts.examId));
    fd.append("file", opts.file);
    const res = await fetch("/api/admin/r2/upload", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken.trim()}`,
      },
      body: fd,
    });
    const env = await parseJsonEnvelope<{
      examId: number;
      r2_object_key: string;
      sizeBytes: number;
    }>(res);
    return env.data!;
  }

  const res = await fetch("/api/admin/r2/upload", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken.trim()}`,
    },
    body: JSON.stringify({ examId: opts.examId, sourcePdfUrl: opts.sourcePdfUrl }),
  });
  const env = await parseJsonEnvelope<{
    examId: number;
    r2_object_key: string;
    sizeBytes: number;
  }>(res);
  return env.data!;
}
