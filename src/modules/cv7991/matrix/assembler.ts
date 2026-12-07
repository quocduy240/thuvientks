import {
  MATH_STRAND_META,
  validateCv7991TotalPoints,
} from "../../../shared/constants";
import type {
  AssembledQuestionItem,
  AssembleMatrixRequest,
  AssembleMatrixResult,
  CognitiveLevel,
  CognitiveSummaryRatio,
  MathStrand,
  MatrixGridRow,
  QuestionBlueprint,
} from "../../../shared/types";
import { ensureCv7991SchemaAndSeed, type D1Like } from "../catalog/service";

export class Cv7991ValidationError extends Error {
  public readonly status = 400;
  public readonly totalPoints: number;

  constructor(message: string, totalPoints: number) {
    super(message);
    this.totalPoints = totalPoints;
  }
}

export async function assembleCv7991Matrix(
  db: D1Like,
  req: AssembleMatrixRequest,
): Promise<AssembleMatrixResult> {
  await ensureCv7991SchemaAndSeed(db);

  const check = validateCv7991TotalPoints(req.slots);
  if (!check.valid) {
    throw new Cv7991ValidationError(
      check.message || "Tổng điểm ma trận phải bằng 10,0.",
      check.totalPoints,
    );
  }

  const excludedGlobal = new Set<number>(req.exclude_blueprint_ids || []);
  const usedIds = new Set<number>();
  const pinnedBySlot = new Map<number, number[]>();
  for (const pin of req.pin_slot_selections || []) {
    pinnedBySlot.set(pin.slotIndex, pin.blueprintIds);
  }

  const questions: AssembledQuestionItem[] = [];
  const shortages: AssembleMatrixResult["shortages"] = [];
  let orderCounter = 1;

  for (let slotIndex = 0; slotIndex < req.slots.length; slotIndex++) {
    const slot = req.slots[slotIndex];
    const requestedCount = Math.max(0, Math.floor(Number(slot.question_count) || 0));
    if (requestedCount === 0) continue;

    const slotPicked: Array<QuestionBlueprint & { exam_title?: string }> = [];
    const pinnedIds = pinnedBySlot.get(slotIndex) || [];

    // 1. Honor pinned selections first (used when teacher swaps only one other row)
    for (const pinnedId of pinnedIds) {
      if (slotPicked.length >= requestedCount) break;
      if (usedIds.has(pinnedId) || excludedGlobal.has(pinnedId)) continue;
      const row = await db
        .prepare(
          `SELECT b.id, b.exam_id, b.grade, b.exam_period, b.part_code, b.question_no, b.points,
                  b.strand, b.topic, b.cognitive_level, b.is_real_world, b.yccd_brief, b.pdf_url,
                  e.title AS exam_title
           FROM matrix_question_blueprints b
           LEFT JOIN matrix_exams e ON e.id = b.exam_id
           WHERE b.id = ?`,
        )
        .bind(pinnedId)
        .first<QuestionBlueprint & { exam_title?: string }>();
      if (row) {
        usedIds.add(row.id);
        slotPicked.push(row);
      }
    }

    // 2. Query matching grade + part_code + strand + cognitive_level + optional topic
    const fetchCandidates = async (includeTopic: boolean, includeGrade: boolean) => {
      const clauses: string[] = ["b.part_code = ?", "b.strand = ?", "b.cognitive_level = ?"];
      const binds: unknown[] = [slot.part_code, slot.strand, slot.cognitive_level];
      if (includeGrade && req.grade) {
        clauses.push("b.grade = ?");
        binds.push(req.grade);
      }
      if (includeTopic && slot.topic) {
        clauses.push("b.topic = ?");
        binds.push(slot.topic);
      }
      const { results } = await db
        .prepare(
          `SELECT b.id, b.exam_id, b.grade, b.exam_period, b.part_code, b.question_no, b.points,
                  b.strand, b.topic, b.cognitive_level, b.is_real_world, b.yccd_brief, b.pdf_url,
                  e.title AS exam_title
           FROM matrix_question_blueprints b
           LEFT JOIN matrix_exams e ON e.id = b.exam_id
           WHERE ${clauses.join(" AND ")}
           ORDER BY RANDOM()
           LIMIT 30`,
        )
        .bind(...binds)
        .all<QuestionBlueprint & { exam_title?: string }>();
      return results;
    };

    const addFromPool = (pool: Array<QuestionBlueprint & { exam_title?: string }>) => {
      for (const candidate of pool) {
        if (slotPicked.length >= requestedCount) break;
        if (usedIds.has(candidate.id) || excludedGlobal.has(candidate.id)) continue;
        usedIds.add(candidate.id);
        slotPicked.push(candidate);
      }
    };

    if (slotPicked.length < requestedCount) {
      addFromPool(await fetchCandidates(true, true));
    }
    if (slotPicked.length < requestedCount && slot.topic) {
      // Relax topic within the same strand + grade
      addFromPool(await fetchCandidates(false, true));
    }
    if (slotPicked.length < requestedCount) {
      // Relax grade across the high school bank if grade pool is sparse
      addFromPool(await fetchCandidates(false, false));
    }

    if (slotPicked.length < requestedCount) {
      shortages.push({
        slotIndex,
        requested: requestedCount,
        fulfilled: slotPicked.length,
        strand: slot.strand,
        part_code: slot.part_code,
        cognitive_level: slot.cognitive_level,
      });
    }

    for (const bp of slotPicked) {
      questions.push({
        slotIndex,
        orderIndex: orderCounter++,
        strand: slot.strand,
        topic: bp.topic || slot.topic || "",
        part_code: slot.part_code,
        cognitive_level: slot.cognitive_level,
        points_per_question: Number(slot.points_per_question),
        blueprint: bp,
        source_exam_title: bp.exam_title,
      });
    }
  }

  // Sort assembled questions cleanly by Part I -> II -> III -> IV then slot order
  const partRank: Record<string, number> = {
    PART_1_MCQ: 1,
    PART_2_TF: 2,
    PART_3_SHORT: 3,
    PART_4_ESSAY: 4,
  };
  questions.sort((a, b) => {
    const rDiff = (partRank[a.part_code] || 9) - (partRank[b.part_code] || 9);
    if (rDiff !== 0) return rDiff;
    return a.orderIndex - b.orderIndex;
  });
  questions.forEach((q, idx) => {
    q.orderIndex = idx + 1;
  });

  // Compute 2D Matrix Grid & Cognitive % ratios from slot definitions (total 10.0)
  const strands: MathStrand[] = [
    "So, Dai so va Giai tich",
    "Hinh hoc va Do luong",
    "Thong ke va Xac suat",
  ];
  const ratios: CognitiveSummaryRatio = {
    Biet: { count: 0, points: 0, percent: 0 },
    Hieu: { count: 0, points: 0, percent: 0 },
    "Van dung": { count: 0, points: 0, percent: 0 },
  };

  const matrix_grid: MatrixGridRow[] = strands.map((strand) => {
    const row: MatrixGridRow = {
      strand,
      label: MATH_STRAND_META[strand].label,
      cells: {
        Biet: { questionCount: 0, points: 0, percent: 0 },
        Hieu: { questionCount: 0, points: 0, percent: 0 },
        "Van dung": { questionCount: 0, points: 0, percent: 0 },
      },
      totalQuestions: 0,
      totalPoints: 0,
      totalPercent: 0,
    };
    return row;
  });

  const gridByStrand = new Map<MathStrand, MatrixGridRow>(
    matrix_grid.map((r) => [r.strand, r]),
  );

  let totalQuestionsPlanned = 0;
  for (const s of req.slots) {
    const cnt = Math.max(0, Math.floor(Number(s.question_count) || 0));
    const pts = Math.round(cnt * Number(s.points_per_question) * 1000) / 1000;
    totalQuestionsPlanned += cnt;

    const lvl = s.cognitive_level as CognitiveLevel;
    if (ratios[lvl]) {
      ratios[lvl].count += cnt;
      ratios[lvl].points = Math.round((ratios[lvl].points + pts) * 1000) / 1000;
    }

    const row = gridByStrand.get(s.strand);
    if (row && row.cells[lvl]) {
      row.cells[lvl].questionCount += cnt;
      row.cells[lvl].points = Math.round((row.cells[lvl].points + pts) * 1000) / 1000;
      row.totalQuestions += cnt;
      row.totalPoints = Math.round((row.totalPoints + pts) * 1000) / 1000;
    }
  }

  for (const lvl of ["Biet", "Hieu", "Van dung"] as const) {
    ratios[lvl].percent = Math.round((ratios[lvl].points / 10.0) * 1000) / 10;
  }
  for (const row of matrix_grid) {
    for (const lvl of ["Biet", "Hieu", "Van dung"] as const) {
      row.cells[lvl].percent = Math.round((row.cells[lvl].points / 10.0) * 1000) / 10;
    }
    row.totalPercent = Math.round((row.totalPoints / 10.0) * 1000) / 10;
  }

  // Unique source exam PDFs
  const sourceExamIds = Array.from(new Set(questions.map((q) => q.blueprint.exam_id)));
  const source_pdfs: AssembleMatrixResult["source_pdfs"] = [];
  for (const examId of sourceExamIds) {
    const eRow = await db
      .prepare("SELECT id, title, pdf_urls_json, r2_object_key FROM matrix_exams WHERE id = ?")
      .bind(examId)
      .first<{ id: number; title: string; pdf_urls_json: string; r2_object_key: string | null }>();
    if (eRow) {
      let firstPdf = "";
      try {
        const parsed = JSON.parse(eRow.pdf_urls_json) as string[];
        firstPdf = parsed[0] || "";
      } catch {
        firstPdf = "";
      }
      source_pdfs.push({
        exam_id: eRow.id,
        title: eRow.title,
        pdf_url: firstPdf,
        r2_object_key: eRow.r2_object_key,
      });
    }
  }

  return {
    name: req.name || "Ma trận đề kiểm tra CV 7991",
    grade: req.grade,
    exam_period: req.exam_period,
    duration_minutes: Number(req.duration_minutes) || 90,
    total_points: 10.0,
    total_questions: totalQuestionsPlanned,
    ratios,
    matrix_grid,
    questions,
    shortages,
    source_pdfs,
  };
}
