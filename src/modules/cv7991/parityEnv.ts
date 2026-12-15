import fs from "node:fs";
import path from "node:path";
import type {
  D1Like,
  D1PreparedLike,
  KvLike,
  R2Like,
} from "./catalog/service";
import type { Cv7991WorkerBindings } from "./cv7991HonoApp";
import type {
  CategoryRecord,
  ExamRecord,
  MatrixTemplateRecord,
  MatrixTemplateSlotRecord,
  QuestionBlueprint,
} from "../../shared/types";

export interface Cv7991ParityStoreData {
  categories: CategoryRecord[];
  matrixExams: ExamRecord[];
  matrixBlueprints: QuestionBlueprint[];
  matrixTemplates: MatrixTemplateRecord[];
  nextBlueprintId: number;
  nextTemplateId: number;
}

export function createDefaultCv7991ParityStore(): Cv7991ParityStoreData {
  return {
    categories: [],
    matrixExams: [],
    matrixBlueprints: [],
    matrixTemplates: [],
    nextBlueprintId: 1,
    nextTemplateId: 1,
  };
}

/**
 * Lightweight SQL parity engine for Express (`server.ts`) so the exact same Hono app
 * (`createCv7991HonoApp`) executes identically locally without external native SQLite bindings.
 */
export function createParityCv7991Bindings(opts: {
  getStore: () => Cv7991ParityStoreData;
  persistStore: () => void;
  r2MirrorDir: string;
  adminToken?: string;
}): Cv7991WorkerBindings {
  const kvMap = new Map<string, { value: string; expiresAt: number | null }>();

  const kv: KvLike = {
    async get(key: string, type?: "text" | "json"): Promise<any> {
      const entry = kvMap.get(key);
      if (!entry) return null;
      if (entry.expiresAt && entry.expiresAt <= Date.now()) {
        kvMap.delete(key);
        return null;
      }
      if (type === "json") {
        try {
          return JSON.parse(entry.value);
        } catch {
          return null;
        }
      }
      return entry.value;
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      const expiresAt = options?.expirationTtl ? Date.now() + options.expirationTtl * 1000 : null;
      kvMap.set(key, { value, expiresAt });
    },
    async delete(key: string) {
      kvMap.delete(key);
    },
  };

  const r2: R2Like = {
    async get(key: string) {
      const safeRel = key.replace(/^\/+/, "");
      const absPath = path.resolve(opts.r2MirrorDir, safeRel);
      const baseWithSep = opts.r2MirrorDir.endsWith(path.sep)
        ? opts.r2MirrorDir
        : `${opts.r2MirrorDir}${path.sep}`;
      if (!absPath.startsWith(baseWithSep) || !fs.existsSync(absPath)) {
        return null;
      }
      const buf = fs.readFileSync(absPath);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(buf));
          controller.close();
        },
      });
      return {
        key,
        size: buf.byteLength,
        httpMetadata: { contentType: key.endsWith(".pdf") ? "application/pdf" : "application/octet-stream" },
        body: stream,
      };
    },
    async put(key: string, value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string) {
      const safeRel = key.replace(/^\/+/, "");
      const absPath = path.resolve(opts.r2MirrorDir, safeRel);
      const baseWithSep = opts.r2MirrorDir.endsWith(path.sep)
        ? opts.r2MirrorDir
        : `${opts.r2MirrorDir}${path.sep}`;
      if (!absPath.startsWith(baseWithSep)) {
        throw new Error("Invalid R2 key path");
      }
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      if (typeof value === "string") {
        fs.writeFileSync(absPath, value, "utf-8");
      } else if (value instanceof ArrayBuffer) {
        fs.writeFileSync(absPath, Buffer.from(value));
      } else if (ArrayBuffer.isView(value)) {
        fs.writeFileSync(absPath, Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      } else {
        const reader = value.getReader();
        const chunks: Uint8Array[] = [];
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          if (chunk) chunks.push(chunk);
        }
        fs.writeFileSync(absPath, Buffer.concat(chunks));
      }
      return { key };
    },
  };

  let inBatch = false;
  let batchDirty = false;
  const markDirty = () => {
    if (inBatch) {
      batchDirty = true;
    } else {
      opts.persistStore();
    }
  };

  const executeSql = (sqlRaw: string, binds: unknown[]) => {
    const sql = sqlRaw.replace(/\s+/g, " ").trim();
    const store = opts.getStore();

    if (sql.startsWith("CREATE TABLE") || sql.startsWith("CREATE INDEX")) {
      return { results: [], success: true, meta: {} };
    }
    if (sql === "SELECT 1 AS ok") {
      return { results: [{ ok: 1 }], success: true, meta: {} };
    }
    if (sql.includes("blueprints_fts")) {
      throw new Error("FTS5 disabled in JSON parity fallback");
    }

    // COUNT queries
    if (sql === "SELECT COUNT(*) AS cnt FROM matrix_exams") {
      return { results: [{ cnt: store.matrixExams.length }], success: true, meta: {} };
    }
    if (sql === "SELECT COUNT(*) AS cnt FROM matrix_question_blueprints") {
      return { results: [{ cnt: store.matrixBlueprints.length }], success: true, meta: {} };
    }
    if (sql === "SELECT COUNT(*) AS cnt FROM categories") {
      return { results: [{ cnt: store.categories.length }], success: true, meta: {} };
    }
    if (sql === "SELECT COUNT(*) AS cnt FROM matrix_templates") {
      return { results: [{ cnt: store.matrixTemplates.length }], success: true, meta: {} };
    }
    if (sql.startsWith("SELECT COUNT(*) AS cnt FROM matrix_exams WHERE r2_object_key IS NOT NULL")) {
      const cnt = store.matrixExams.filter((e) => Boolean(e.r2_object_key)).length;
      return { results: [{ cnt }], success: true, meta: {} };
    }
    if (sql.startsWith("SELECT COUNT(*) AS cnt FROM matrix_exams WHERE r2_object_key IS NULL")) {
      const cnt = store.matrixExams.filter((e) => !e.r2_object_key).length;
      return { results: [{ cnt }], success: true, meta: {} };
    }

    // Categories
    if (sql.startsWith("INSERT OR IGNORE INTO categories")) {
      const [id, slug, name, parent_id, post_count] = binds as [number, string, string, number, number];
      if (!store.categories.some((c) => c.id === id || c.slug === slug)) {
        store.categories.push({ id, slug, name, parent_id, post_count });
        markDirty();
      }
      return { results: [], success: true, meta: {} };
    }
    if (sql.startsWith("INSERT INTO categories")) {
      const [id, slug, name, parent_id, post_count] = binds as [number, string, string, number, number];
      const existing = store.categories.find((c) => c.id === id || c.slug === slug);
      if (existing) {
        Object.assign(existing, { slug, name, parent_id, post_count });
      } else {
        store.categories.push({ id, slug, name, parent_id, post_count });
      }
      markDirty();
      return { results: [], success: true, meta: {} };
    }
    if (sql.startsWith("SELECT id, slug, name, parent_id, post_count FROM categories")) {
      const items = [...store.categories].sort((a, b) => b.post_count - a.post_count || a.id - b.id);
      return { results: items, success: true, meta: {} };
    }

    // Matrix Exams inserts/updates
    if (sql.startsWith("INSERT OR IGNORE INTO matrix_exams") || sql.startsWith("INSERT INTO matrix_exams")) {
      const [
        id,
        slug,
        title,
        published_at,
        grade,
        exam_period,
        has_answer_key,
        has_cv7991_structure,
        parsed_question_count,
        part_counts_json,
        pdf_urls_json,
        r2_object_key,
        source_url,
      ] = binds as [
        number,
        string,
        string,
        string,
        ExamRecord["grade"],
        string,
        0 | 1,
        0 | 1,
        number,
        string,
        string,
        string | null,
        string,
      ];
      const isInsertIgnore = sql.startsWith("INSERT OR IGNORE");
      const existing = store.matrixExams.find((e) => e.id === id || (isInsertIgnore && e.slug === slug));
      if (!existing) {
        const slugOwner = store.matrixExams.find((e) => e.slug === slug);
        const safeSlug = slugOwner ? `${slug}-${id}` : slug;
        store.matrixExams.push({
          id,
          slug: safeSlug,
          title,
          published_at,
          grade,
          exam_period,
          has_answer_key,
          has_cv7991_structure,
          parsed_question_count,
          part_counts_json,
          pdf_urls_json,
          r2_object_key,
          source_url,
        });
        markDirty();
      } else if (sql.includes("ON CONFLICT(id) DO UPDATE")) {
        const slugOwner = store.matrixExams.find((e) => e.slug === slug && e.id !== id);
        const safeSlug = slugOwner ? `${slug}-${id}` : slug;
        Object.assign(existing, {
          slug: safeSlug,
          title,
          published_at,
          grade,
          exam_period,
          has_answer_key,
          has_cv7991_structure,
          parsed_question_count,
          part_counts_json,
          pdf_urls_json,
          r2_object_key: existing.r2_object_key || r2_object_key,
          source_url,
        });
        markDirty();
      }
      return { results: [], success: true, meta: {} };
    }

    if (sql.startsWith("UPDATE matrix_exams SET r2_object_key = ? WHERE id = ?")) {
      const [key, id] = binds as [string, number];
      const found = store.matrixExams.find((e) => e.id === id);
      if (found) {
        found.r2_object_key = key;
        markDirty();
      }
      return { results: [], success: true, meta: {} };
    }

    if (sql === "SELECT id, slug FROM matrix_exams WHERE id = ?") {
      const [id] = binds as [number];
      const found = store.matrixExams.find((e) => e.id === id);
      return { results: found ? [{ id: found.id, slug: found.slug }] : [], success: true, meta: {} };
    }

    if (sql === "SELECT id, title, pdf_urls_json, r2_object_key FROM matrix_exams WHERE id = ?") {
      const [id] = binds as [number];
      const found = store.matrixExams.find((e) => e.id === id);
      return { results: found ? [found] : [], success: true, meta: {} };
    }

    if (sql.includes("FROM matrix_exams WHERE id = ?")) {
      const [id] = binds as [number];
      const found = store.matrixExams.find((e) => e.id === id);
      return { results: found ? [found] : [], success: true, meta: {} };
    }

    if (sql.includes("FROM matrix_exams WHERE r2_object_key IS NULL")) {
      const limit = Number(binds[0]) || 40;
      const items = store.matrixExams
        .filter((e) => !e.r2_object_key)
        .sort(
          (a, b) =>
            b.has_cv7991_structure - a.has_cv7991_structure ||
            b.published_at.localeCompare(a.published_at) ||
            b.id - a.id,
        )
        .slice(0, limit);
      return { results: items, success: true, meta: {} };
    }

    // Filtered matrix_exams list / count
    if (sql.includes("FROM matrix_exams")) {
      const isCount = sql.startsWith("SELECT COUNT(*)");
      const filterBinds = isCount ? binds : binds.slice(0, -2);
      const limit = isCount ? 999999 : Number(binds[binds.length - 2]) || 20;
      const offset = isCount ? 0 : Number(binds[binds.length - 1]) || 0;

      let idx = 0;
      let filtered = [...store.matrixExams];
      if (sql.includes("grade = ?")) {
        const g = String(filterBinds[idx++]);
        filtered = filtered.filter((e) => e.grade === g);
      }
      if (sql.includes("exam_period = ?")) {
        const p = String(filterBinds[idx++]);
        filtered = filtered.filter((e) => e.exam_period === p);
      }
      if (sql.includes("has_cv7991_structure = 1")) {
        filtered = filtered.filter((e) => e.has_cv7991_structure === 1);
      } else if (sql.includes("has_cv7991_structure = 0")) {
        filtered = filtered.filter((e) => e.has_cv7991_structure === 0);
      }
      if (sql.includes("(title LIKE ? OR slug LIKE ?)")) {
        const q = String(filterBinds[idx++]).replace(/^%|%$/g, "").toLowerCase();
        idx++;
        filtered = filtered.filter(
          (e) => e.title.toLowerCase().includes(q) || e.slug.toLowerCase().includes(q),
        );
      }

      if (isCount) {
        return { results: [{ cnt: filtered.length }], success: true, meta: {} };
      }

      filtered.sort((a, b) => b.published_at.localeCompare(a.published_at) || b.id - a.id);
      return { results: filtered.slice(offset, offset + limit), success: true, meta: {} };
    }

    // Question Blueprints inserts
    if (
      sql.startsWith("INSERT INTO matrix_question_blueprints ( id,") ||
      sql.startsWith("INSERT OR IGNORE INTO matrix_question_blueprints ( id,")
    ) {
      const [
        id,
        exam_id,
        grade,
        exam_period,
        part_code,
        question_no,
        points,
        strand,
        topic,
        cognitive_level,
        is_real_world,
        yccd_brief,
        pdf_url,
      ] = binds as [
        number,
        number,
        QuestionBlueprint["grade"],
        string,
        QuestionBlueprint["part_code"],
        number,
        number | null,
        QuestionBlueprint["strand"],
        string,
        QuestionBlueprint["cognitive_level"],
        0 | 1,
        string,
        string,
      ];
      const existing = store.matrixBlueprints.find((b) => b.id === id);
      if (existing) {
        if (sql.includes("ON CONFLICT(id) DO UPDATE")) {
          Object.assign(existing, {
            exam_id,
            grade,
            exam_period,
            part_code,
            question_no,
            points,
            strand,
            topic,
            cognitive_level,
            is_real_world,
            yccd_brief,
            pdf_url,
          });
          markDirty();
        }
      } else {
        store.matrixBlueprints.push({
          id,
          exam_id,
          grade,
          exam_period,
          part_code,
          question_no,
          points,
          strand,
          topic,
          cognitive_level,
          is_real_world,
          yccd_brief,
          pdf_url,
        });
        if (id >= store.nextBlueprintId) store.nextBlueprintId = id + 1;
        markDirty();
      }
      return { results: [], success: true, meta: { last_row_id: id } };
    }

    if (
      sql.startsWith("INSERT INTO matrix_question_blueprints (") ||
      sql.startsWith("INSERT OR IGNORE INTO matrix_question_blueprints (")
    ) {
      const [
        exam_id,
        grade,
        exam_period,
        part_code,
        question_no,
        points,
        strand,
        topic,
        cognitive_level,
        is_real_world,
        yccd_brief,
        pdf_url,
      ] = binds as [
        number,
        QuestionBlueprint["grade"],
        string,
        QuestionBlueprint["part_code"],
        number,
        number | null,
        QuestionBlueprint["strand"],
        string,
        QuestionBlueprint["cognitive_level"],
        0 | 1,
        string,
        string,
      ];
      const id = store.nextBlueprintId++;
      store.matrixBlueprints.push({
        id,
        exam_id,
        grade,
        exam_period,
        part_code,
        question_no,
        points,
        strand,
        topic,
        cognitive_level,
        is_real_world,
        yccd_brief,
        pdf_url,
      });
      markDirty();
      return { results: [], success: true, meta: { last_row_id: id } };
    }

    if (sql.includes("FROM matrix_question_blueprints WHERE exam_id = ?")) {
      const [examId] = binds as [number];
      const items = store.matrixBlueprints
        .filter((b) => b.exam_id === examId)
        .sort((a, b) => a.part_code.localeCompare(b.part_code) || a.question_no - b.question_no);
      return { results: items, success: true, meta: {} };
    }

    if (sql.includes("FROM matrix_question_blueprints b") && sql.includes("WHERE b.id = ?")) {
      const [id] = binds as [number];
      const bp = store.matrixBlueprints.find((b) => b.id === id);
      if (!bp) return { results: [], success: true, meta: {} };
      const exam = store.matrixExams.find((e) => e.id === bp.exam_id);
      return { results: [{ ...bp, exam_title: exam?.title }], success: true, meta: {} };
    }

    if (sql.includes("FROM matrix_question_blueprints b")) {
      const isCount = sql.startsWith("SELECT COUNT(*)");
      const hasLimitParam = !isCount && !sql.includes("LIMIT 30");
      const filterBinds = hasLimitParam ? binds.slice(0, -2) : binds;
      const limit = isCount ? 999999 : hasLimitParam ? Number(binds[binds.length - 2]) || 20 : 30;
      const offset = isCount ? 0 : hasLimitParam ? Number(binds[binds.length - 1]) || 0 : 0;

      let idx = 0;
      let filtered = [...store.matrixBlueprints];
      if (sql.includes("b.part_code = ?")) {
        const v = String(filterBinds[idx++]);
        filtered = filtered.filter((b) => b.part_code === v);
      }
      if (sql.includes("b.strand = ?")) {
        const v = String(filterBinds[idx++]);
        filtered = filtered.filter((b) => b.strand === v);
      }
      if (sql.includes("b.cognitive_level = ?")) {
        const v = String(filterBinds[idx++]);
        filtered = filtered.filter((b) => b.cognitive_level === v);
      }
      if (sql.includes("b.grade = ?")) {
        const v = String(filterBinds[idx++]);
        filtered = filtered.filter((b) => b.grade === v);
      }
      if (sql.includes("b.topic = ?")) {
        const v = String(filterBinds[idx++]);
        filtered = filtered.filter((b) => b.topic === v);
      }
      if (sql.includes("b.is_real_world = ?")) {
        const v = Number(filterBinds[idx++]);
        filtered = filtered.filter((b) => b.is_real_world === v);
      }
      if (sql.includes("(b.yccd_brief LIKE ? OR b.topic LIKE ?)")) {
        const q = String(filterBinds[idx++]).replace(/^%|%$/g, "").toLowerCase();
        idx++;
        filtered = filtered.filter(
          (b) => b.yccd_brief.toLowerCase().includes(q) || b.topic.toLowerCase().includes(q),
        );
      }

      if (isCount) {
        return { results: [{ cnt: filtered.length }], success: true, meta: {} };
      }

      const examMap = new Map(store.matrixExams.map((e) => [e.id, e.title]));
      if (sql.includes("ORDER BY RANDOM()")) {
        filtered.sort(() => Math.random() - 0.5);
      } else {
        filtered.sort((a, b) => b.id - a.id);
      }
      const mapped = filtered.slice(offset, offset + limit).map((b) => ({
        ...b,
        exam_title: examMap.get(b.exam_id),
      }));
      return { results: mapped, success: true, meta: {} };
    }

    // Matrix Templates
    if (sql.startsWith("INSERT INTO matrix_templates")) {
      const [name, grade, exam_period, duration_minutes, total_points, ratio_json] = binds as [
        string,
        MatrixTemplateRecord["grade"],
        string,
        number,
        number,
        string,
      ];
      const id = store.nextTemplateId++;
      store.matrixTemplates.push({
        id,
        name,
        grade,
        exam_period,
        duration_minutes,
        total_points,
        ratio_json,
        created_at: new Date().toISOString(),
        slots: [],
      });
      markDirty();
      return { results: [], success: true, meta: { last_row_id: id } };
    }
    if (sql.startsWith("INSERT INTO matrix_template_slots")) {
      const [
        template_id,
        strand,
        topic,
        part_code,
        cognitive_level,
        question_count,
        points_per_question,
        selected_blueprint_ids_json,
      ] = binds as [
        number,
        MatrixTemplateSlotRecord["strand"],
        string,
        MatrixTemplateSlotRecord["part_code"],
        MatrixTemplateSlotRecord["cognitive_level"],
        number,
        number,
        string,
      ];
      const tpl = store.matrixTemplates.find((t) => t.id === template_id);
      if (tpl) {
        tpl.slots.push({
          id: tpl.slots.length + 1,
          template_id,
          strand,
          topic,
          part_code,
          cognitive_level,
          question_count,
          points_per_question,
          selected_blueprint_ids_json,
        });
        markDirty();
      }
      return { results: [], success: true, meta: {} };
    }
    if (sql.includes("FROM matrix_templates")) {
      const rows = [...store.matrixTemplates]
        .sort((a, b) => b.id - a.id)
        .slice(0, 40)
        .map(({ slots: _slots, ...rest }) => rest);
      return { results: rows, success: true, meta: {} };
    }
    if (sql.includes("FROM matrix_template_slots")) {
      const [templateId] = binds as [number];
      const tpl = store.matrixTemplates.find((t) => t.id === templateId);
      return { results: tpl ? tpl.slots : [], success: true, meta: {} };
    }

    return { results: [], success: true, meta: {} };
  };

  const makePrepared = (query: string, bound: unknown[] = []): D1PreparedLike => ({
    bind(...values: unknown[]) {
      return makePrepared(query, values);
    },
    async first<T = unknown>() {
      const res = executeSql(query, bound);
      return (res.results[0] as T) ?? null;
    },
    async run<T = unknown>() {
      return executeSql(query, bound) as { results: T[]; success: boolean; meta: Record<string, unknown> };
    },
    async all<T = unknown>() {
      return executeSql(query, bound) as { results: T[]; success: boolean; meta: Record<string, unknown> };
    },
  });

  const db: D1Like = {
    prepare(query: string) {
      return makePrepared(query);
    },
    async batch<T = unknown>(statements: D1PreparedLike[]) {
      const out: Array<{ results: T[]; success: boolean; meta: Record<string, unknown> }> = [];
      inBatch = true;
      batchDirty = false;
      try {
        for (const s of statements) {
          out.push(await s.run<T>());
        }
      } finally {
        inBatch = false;
        if (batchDirty) {
          batchDirty = false;
          opts.persistStore();
        }
      }
      return out;
    },
  };

  return {
    DB: db,
    KV: kv,
    R2: r2,
    BUCKET: r2,
    ADMIN_TOKEN: opts.adminToken,
  };
}
