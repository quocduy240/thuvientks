/**
 * @tks/core/moet-matrix-engine
 * 100% Pure TypeScript (Zero Node/DOM/React dependencies — Cloudflare Workers & Browser safe).
 * Implements MOET GDPT 2018 Exam Matrix Specification, 1-Click Assembly, Seeded Variant Shuffling,
 * Exact 2025 Scoring Ladder (Part I / II / III / IV), and Per-Cell Submission Analytics.
 */

import type {
  CognitiveLevel,
  MoetQuestionType,
  NormalizedOption,
  NormalizedQuestionV2,
  NormalizedSubStatement,
} from "./universal-exam-importer";

export type MoetPartNumber = 1 | 2 | 3 | 4;

export interface MatrixCellSpec {
  id: string;
  part: MoetPartNumber;
  chapter: string;
  topic: string;
  cognitiveLevel: CognitiveLevel;
  questionType: MoetQuestionType;
  quantity: number;
  pointsPerQuestion: number;
}

export interface MoetMatrixBlueprint {
  id: string;
  title: string;
  grade: string;
  subject: string;
  durationMinutes: number;
  totalPoints: number;
  cells: MatrixCellSpec[];
}

export interface MatrixCellMatchSummary {
  cellId: string;
  required: number;
  matched: number;
  questionIds: string[];
}

export interface MatrixMissingCell {
  cell: MatrixCellSpec;
  missingCount: number;
}

export interface MatrixAssemblyResult {
  selectedQuestions: NormalizedQuestionV2[];
  cellMatches: MatrixCellMatchSummary[];
  missingCells: MatrixMissingCell[];
  totalMatchedPoints: number;
}

export interface VariantQuestionItem extends NormalizedQuestionV2 {
  originalQuestionId: string;
  matrixCellId?: string;
  optionOrder?: string[];
  statementOrder?: string[];
}

export interface GeneratedExamVariant {
  variantCode: string;
  questions: VariantQuestionItem[];
  answerKey: Record<string, string>;
}

export interface MoetQuestionGradeDetail {
  questionId: string;
  questionType: MoetQuestionType;
  earnedPoints: number;
  maxPoints: number;
  isFullCredit: boolean;
  studentAnswer: string;
  correctAnswer: string;
  detail: string;
}

export function createDefaultThpt2025Matrix(grade = "12", subject = "Toán học"): MoetMatrixBlueprint {
  const cells: MatrixCellSpec[] = [
    {
      id: "c_p1_nb",
      part: 1,
      chapter: "Khảo sát hàm số & Giải tích",
      topic: "Tính đơn điệu, cực trị, nguyên hàm",
      cognitiveLevel: "NB",
      questionType: "mcq",
      quantity: 6,
      pointsPerQuestion: 0.25,
    },
    {
      id: "c_p1_th",
      part: 1,
      chapter: "Hình học Oxyz & Xác suất",
      topic: "Tọa độ vectơ, mặt phẳng, thống kê",
      cognitiveLevel: "TH",
      questionType: "mcq",
      quantity: 6,
      pointsPerQuestion: 0.25,
    },
    {
      id: "c_p2_hamso",
      part: 2,
      chapter: "Ứng dụng đạo hàm",
      topic: "Bài toán thực tế hàm số",
      cognitiveLevel: "TH",
      questionType: "true_false",
      quantity: 2,
      pointsPerQuestion: 1.0,
    },
    {
      id: "c_p2_oxyz_xs",
      part: 2,
      chapter: "Oxyz & Xác suất có điều kiện",
      topic: "Đường thẳng, mặt cầu & xác suất",
      cognitiveLevel: "VD",
      questionType: "true_false",
      quantity: 2,
      pointsPerQuestion: 1.0,
    },
    {
      id: "c_p3_vd",
      part: 3,
      chapter: "Tích phân & Thể tích khối đa diện",
      topic: "Ứng dụng hình học tích phân",
      cognitiveLevel: "VD",
      questionType: "short_answer",
      quantity: 4,
      pointsPerQuestion: 0.5,
    },
    {
      id: "c_p3_vdc",
      part: 3,
      chapter: "Tối ưu & Oxyz nâng cao",
      topic: "Cực trị hình học & bài toán thực tế",
      cognitiveLevel: "VDC",
      questionType: "short_answer",
      quantity: 2,
      pointsPerQuestion: 0.5,
    },
  ];

  return {
    id: `mtx_thpt2025_${grade}`,
    title: `Ma trận chuẩn THPT 2025 (${subject} ${grade})`,
    grade,
    subject,
    durationMinutes: 90,
    totalPoints: 10.0,
    cells,
  };
}

export function createPresetMatrix(
  preset: "thpt_2025" | "midterm_45" | "quick_15",
  grade = "12",
  subject = "Toán học",
): MoetMatrixBlueprint {
  if (preset === "thpt_2025") {
    return createDefaultThpt2025Matrix(grade, subject);
  }
  if (preset === "midterm_45") {
    return {
      id: `mtx_midterm45_${grade}`,
      title: `Kiểm tra giữa kỳ 45 phút (${subject} ${grade})`,
      grade,
      subject,
      durationMinutes: 45,
      totalPoints: 10.0,
      cells: [
        {
          id: "m45_p1_nb",
          part: 1,
          chapter: "Chủ đề trọng tâm 1",
          topic: "Nhận biết khái niệm & công thức",
          cognitiveLevel: "NB",
          questionType: "mcq",
          quantity: 6,
          pointsPerQuestion: 0.25,
        },
        {
          id: "m45_p1_th",
          part: 1,
          chapter: "Chủ đề trọng tâm 2",
          topic: "Thông hiểu biến đổi cơ bản",
          cognitiveLevel: "TH",
          questionType: "mcq",
          quantity: 6,
          pointsPerQuestion: 0.25,
        },
        {
          id: "m45_p2_ds",
          part: 2,
          chapter: "Tổng hợp kiến thức",
          topic: "Đánh giá mệnh đề Đúng/Sai",
          cognitiveLevel: "VD",
          questionType: "true_false",
          quantity: 3,
          pointsPerQuestion: 1.0,
        },
        {
          id: "m45_p3_tln",
          part: 3,
          chapter: "Vận dụng thực tế",
          topic: "Tính toán kết quả số ngắn",
          cognitiveLevel: "VD",
          questionType: "short_answer",
          quantity: 4,
          pointsPerQuestion: 0.5,
        },
        {
          id: "m45_p4_tl",
          part: 4,
          chapter: "Tự luận trình bày",
          topic: "Chứng minh hoặc tối ưu hóa",
          cognitiveLevel: "VDC",
          questionType: "essay",
          quantity: 2,
          pointsPerQuestion: 1.0,
        },
      ],
    };
  }

  return {
    id: `mtx_quick15_${grade}`,
    title: `Kiểm tra nhanh 15 phút (${subject} ${grade})`,
    grade,
    subject,
    durationMinutes: 15,
    totalPoints: 10.0,
    cells: [
      {
        id: "q15_p1",
        part: 1,
        chapter: "Kiến thức tiết học",
        topic: "Câu hỏi nhanh trắc nghiệm",
        cognitiveLevel: "NB",
        questionType: "mcq",
        quantity: 10,
        pointsPerQuestion: 0.5,
      },
      {
        id: "q15_p2",
        part: 2,
        chapter: "Củng cố bản chất",
        topic: "Xét tính đúng sai",
        cognitiveLevel: "TH",
        questionType: "true_false",
        quantity: 2,
        pointsPerQuestion: 1.0,
      },
      {
        id: "q15_p3",
        part: 3,
        chapter: "Vận dụng nhanh",
        topic: "Trả lời ngắn",
        cognitiveLevel: "VD",
        questionType: "short_answer",
        quantity: 3,
        pointsPerQuestion: 1.0,
      },
    ],
  };
}

export function calculateMatrixTotalPoints(cells: MatrixCellSpec[]): number {
  const sum = cells.reduce(
    (acc, cell) => acc + Math.max(0, Number(cell.quantity) || 0) * Math.max(0, Number(cell.pointsPerQuestion) || 0),
    0,
  );
  return Number(sum.toFixed(2));
}

function normalizeStr(raw: string): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function scorePoolMatch(q: NormalizedQuestionV2, cell: MatrixCellSpec): number {
  if (q.questionType !== cell.questionType) return -1;
  let score = 10;

  if (q.cognitiveLevel === cell.cognitiveLevel) score += 25;
  else {
    // Prefer adjacent cognitive level
    const order: CognitiveLevel[] = ["NB", "TH", "VD", "VDC"];
    const dist = Math.abs(order.indexOf(q.cognitiveLevel) - order.indexOf(cell.cognitiveLevel));
    score += Math.max(0, 12 - dist * 4);
  }

  const cellChap = normalizeStr(cell.chapter);
  const qChap = normalizeStr(`${q.chapter} ${q.topic} ${q.stem.slice(0, 120)}`);
  if (cellChap && cellChap !== "tong hop") {
    const words = cellChap.split(/[\s,&/]+/).filter((w) => w.length >= 3);
    const hits = words.filter((w) => qChap.includes(w)).length;
    score += hits * 8;
  }

  return score;
}

export function assembleQuestionsFromMatrix(
  matrix: MoetMatrixBlueprint,
  pool: NormalizedQuestionV2[],
): MatrixAssemblyResult {
  const usedIds = new Set<string>();
  const selectedQuestions: NormalizedQuestionV2[] = [];
  const cellMatches: MatrixCellMatchSummary[] = [];
  const missingCells: MatrixMissingCell[] = [];

  const sortedCells = [...matrix.cells].sort((a, b) => a.part - b.part);

  for (const cell of sortedCells) {
    const reqQty = Math.max(0, Math.round(cell.quantity));
    if (reqQty === 0) continue;

    const candidates = pool
      .filter((q) => !usedIds.has(q.uid) && q.questionType === cell.questionType)
      .map((q) => ({ q, score: scorePoolMatch(q, cell) }))
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score);

    const chosen: NormalizedQuestionV2[] = [];
    for (const item of candidates) {
      if (chosen.length >= reqQty) break;
      usedIds.add(item.q.uid);
      const assignedQuestion: NormalizedQuestionV2 = {
        ...item.q,
        points: cell.pointsPerQuestion,
        chapter: item.q.chapter || cell.chapter,
        cognitiveLevel: item.q.cognitiveLevel || cell.cognitiveLevel,
      };
      chosen.push(assignedQuestion);
      selectedQuestions.push(assignedQuestion);
    }

    cellMatches.push({
      cellId: cell.id,
      required: reqQty,
      matched: chosen.length,
      questionIds: chosen.map((q) => q.uid),
    });

    if (chosen.length < reqQty) {
      missingCells.push({
        cell,
        missingCount: reqQty - chosen.length,
      });
    }
  }

  const ordered = sortQuestionsByMoetParts(selectedQuestions).map((q, idx) => ({
    ...q,
    orderIndex: idx + 1,
  }));

  const totalMatchedPoints = Number(
    ordered.reduce((acc, q) => acc + (Number(q.points) || 0), 0).toFixed(2),
  );

  return {
    selectedQuestions: ordered,
    cellMatches,
    missingCells,
    totalMatchedPoints,
  };
}

export function sortQuestionsByMoetParts<T extends { questionType: MoetQuestionType; orderIndex?: number }>(
  questions: T[],
): T[] {
  const rank = (t: MoetQuestionType): number => {
    if (t === "mcq") return 1;
    if (t === "true_false") return 2;
    if (t === "short_answer") return 3;
    return 4;
  };
  return [...questions].sort((a, b) => {
    const diff = rank(a.questionType) - rank(b.questionType);
    if (diff !== 0) return diff;
    return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
  });
}

function createSeededRng(seedStr: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function generateShuffledExamVariants(
  questions: NormalizedQuestionV2[],
  variantCodes: string[] = ["101", "102", "103", "104"],
  shuffleMode: "full" | "keep_parts" | "none" = "full",
  seedPrefix = "tks-moet",
): GeneratedExamVariant[] {
  const baseSorted = sortQuestionsByMoetParts(questions);

  return variantCodes.map((code, vIdx) => {
    const rng = createSeededRng(`${seedPrefix}:${code}:${vIdx}`);

    const part1 = baseSorted.filter((q) => q.questionType === "mcq");
    const part2 = baseSorted.filter((q) => q.questionType === "true_false");
    const part3 = baseSorted.filter((q) => q.questionType === "short_answer");
    const part4 = baseSorted.filter((q) => q.questionType === "essay");

    const orderedQuestions =
      shuffleMode === "none"
        ? baseSorted
        : [
            ...shuffleWithRng(part1, rng),
            ...shuffleWithRng(part2, rng),
            ...shuffleWithRng(part3, rng),
            ...shuffleWithRng(part4, rng),
          ];

    const answerKey: Record<string, string> = {};

    const variantQuestions: VariantQuestionItem[] = orderedQuestions.map((q, qIdx) => {
      const letters = ["A", "B", "C", "D"];
      const stmtIds: Array<"a" | "b" | "c" | "d"> = ["a", "b", "c", "d"];

      if (q.questionType === "mcq" && Array.isArray(q.options) && q.options.length > 0) {
        const shouldShuffleOptions = shuffleMode === "full";
        const tagged = q.options.map((opt) => ({
          ...opt,
          wasCorrect:
            opt.isCorrect === true ||
            opt.id.toUpperCase() === String(q.correctAnswer || "").trim().toUpperCase(),
        }));
        const arranged = shouldShuffleOptions ? shuffleWithRng(tagged, rng) : tagged;
        let newCorrect = "A";
        const newOptions: NormalizedOption[] = arranged.map((opt, oIdx) => {
          const newId = letters[oIdx] || opt.id;
          if (opt.wasCorrect) newCorrect = newId;
          return {
            id: newId,
            text: opt.text,
            isCorrect: opt.wasCorrect,
          };
        });
        answerKey[q.uid] = newCorrect;
        return {
          ...q,
          originalQuestionId: q.uid,
          orderIndex: qIdx + 1,
          options: newOptions,
          correctAnswer: newCorrect,
          optionOrder: arranged.map((o) => o.id),
        };
      }

      if (q.questionType === "true_false" && Array.isArray(q.statements) && q.statements.length > 0) {
        const shouldShuffleStmts = shuffleMode === "full";
        const arranged = shouldShuffleStmts ? shuffleWithRng(q.statements, rng) : q.statements;
        const newStatements: NormalizedSubStatement[] = arranged.map((s, sIdx) => ({
          id: stmtIds[sIdx] || s.id,
          text: s.text,
          isCorrect: s.isCorrect,
        }));
        const newKey = newStatements.map((s) => (s.isCorrect ? "Đ" : "S")).join("-");
        answerKey[q.uid] = newKey;
        return {
          ...q,
          originalQuestionId: q.uid,
          orderIndex: qIdx + 1,
          statements: newStatements,
          correctAnswer: newKey,
          statementOrder: arranged.map((s) => s.id),
        };
      }

      answerKey[q.uid] = q.correctAnswer;
      return {
        ...q,
        originalQuestionId: q.uid,
        orderIndex: qIdx + 1,
      };
    });

    return {
      variantCode: code,
      questions: variantQuestions,
      answerKey,
    };
  });
}

function parseTrueFalseVector(raw: unknown): Array<"Đ" | "S" | ""> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    return (["a", "b", "c", "d"] as const).map((k) => {
      const v = String(obj[k] ?? "").trim().toUpperCase();
      if (v === "Đ" || v === "D" || v === "T" || v === "TRUE" || v === "1") return "Đ";
      if (v === "S" || v === "F" || v === "FALSE" || v === "0") return "S";
      return "";
    });
  }
  const str = String(raw ?? "").trim().toUpperCase();
  if (!str) return ["", "", "", ""];

  // Try JSON object string
  if (str.startsWith("{")) {
    try {
      return parseTrueFalseVector(JSON.parse(str));
    } catch {
      // continue
    }
  }

  const tokens = str
    .replace(/TRUE/g, "Đ")
    .replace(/FALSE/g, "S")
    .split(/[-–,;\s|/]+/)
    .filter(Boolean);

  if (tokens.length === 4) {
    return tokens.map((t) => {
      if (t === "Đ" || t === "D" || t === "T") return "Đ";
      if (t === "S" || t === "F") return "S";
      return "";
    });
  }

  const chars = str.replace(/[^ĐDTFS]/g, "").split("");
  return [0, 1, 2, 3].map((i) => {
    const c = chars[i] || "";
    if (c === "Đ" || c === "D" || c === "T") return "Đ";
    if (c === "S" || c === "F") return "S";
    return "";
  });
}

function normalizeNumericOrText(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .toLowerCase();
}

/**
 * Exact MOET 2025 grading formula:
 * - Part I (MCQ): 100% if exact letter match, else 0.
 * - Part II (True/False 4 statements):
 *   1 correct -> 0.1 * maxPoints (0.10 for 1.0đ)
 *   2 correct -> 0.25 * maxPoints (0.25 for 1.0đ)
 *   3 correct -> 0.5 * maxPoints (0.50 for 1.0đ)
 *   4 correct -> 1.0 * maxPoints (1.00 for 1.0đ)
 * - Part III (Short Answer): comma/dot normalized numeric tolerance 1e-4 or exact string.
 * - Part IV (Essay): 0 auto-score (requires teacher manual review).
 */
export function scoreMoetQuestion(
  question: Pick<NormalizedQuestionV2, "questionType" | "correctAnswer" | "points">,
  studentAnswer: unknown,
): { earnedPoints: number; maxPoints: number; isFullCredit: boolean; detail: string } {
  const fallbackPts =
    question.questionType === "true_false"
      ? 1.0
      : question.questionType === "short_answer"
        ? 0.5
        : question.questionType === "essay"
          ? 1.0
          : 0.25;
  const maxPoints = Number(question.points) > 0 ? Number(question.points) : fallbackPts;

  if (question.questionType === "mcq") {
    const ans = String(studentAnswer ?? "").trim().toUpperCase();
    const key = String(question.correctAnswer ?? "").trim().toUpperCase();
    const ok = Boolean(ans && key && ans === key);
    return {
      earnedPoints: ok ? maxPoints : 0,
      maxPoints,
      isFullCredit: ok,
      detail: ok ? "Đúng trắc nghiệm" : ans ? `Chọn ${ans} (Đáp án ${key})` : `Bỏ trống (Đáp án ${key})`,
    };
  }

  if (question.questionType === "true_false") {
    const stuVec = parseTrueFalseVector(studentAnswer);
    const keyVec = parseTrueFalseVector(question.correctAnswer);
    let correctSubCount = 0;
    for (let i = 0; i < 4; i++) {
      if (stuVec[i] && keyVec[i] && stuVec[i] === keyVec[i]) {
        correctSubCount++;
      }
    }
    const ladder: Record<number, number> = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };
    const ratio = ladder[correctSubCount] ?? 0;
    const earned = Number((maxPoints * ratio).toFixed(4));
    return {
      earnedPoints: earned,
      maxPoints,
      isFullCredit: correctSubCount === 4,
      detail: `Đúng ${correctSubCount}/4 ý (+${earned}đ)`,
    };
  }

  if (question.questionType === "short_answer") {
    const stuNorm = normalizeNumericOrText(studentAnswer);
    const keyNorm = normalizeNumericOrText(question.correctAnswer);
    if (!stuNorm) {
      return {
        earnedPoints: 0,
        maxPoints,
        isFullCredit: false,
        detail: `Bỏ trống (Đáp án ${question.correctAnswer})`,
      };
    }
    const stuNum = Number(stuNorm);
    const keyNum = Number(keyNorm);
    const isNumericMatch =
      Number.isFinite(stuNum) && Number.isFinite(keyNum) && Math.abs(stuNum - keyNum) <= 1e-4;
    const ok = isNumericMatch || stuNorm === keyNorm;
    return {
      earnedPoints: ok ? maxPoints : 0,
      maxPoints,
      isFullCredit: ok,
      detail: ok ? "Chính xác" : `Trả lời ${String(studentAnswer)} (Đáp án ${question.correctAnswer})`,
    };
  }

  return {
    earnedPoints: 0,
    maxPoints,
    isFullCredit: false,
    detail: "Tự luận — chờ giáo viên chấm điểm",
  };
}

export function gradeMoetSubmission(
  questions: Array<Pick<NormalizedQuestionV2, "uid" | "questionType" | "correctAnswer" | "points">>,
  answers: Record<string, unknown>,
): {
  score10: number;
  totalEarned: number;
  totalPossible: number;
  details: MoetQuestionGradeDetail[];
} {
  let totalEarned = 0;
  let totalPossible = 0;
  const details: MoetQuestionGradeDetail[] = [];

  for (const q of questions) {
    const stuVal = answers[q.uid];
    const graded = scoreMoetQuestion(q, stuVal);
    totalEarned += graded.earnedPoints;
    totalPossible += graded.maxPoints;
    details.push({
      questionId: q.uid,
      questionType: q.questionType,
      earnedPoints: graded.earnedPoints,
      maxPoints: graded.maxPoints,
      isFullCredit: graded.isFullCredit,
      studentAnswer:
        typeof stuVal === "object" && stuVal !== null ? JSON.stringify(stuVal) : String(stuVal ?? ""),
      correctAnswer: q.correctAnswer,
      detail: graded.detail,
    });
  }

  const score10 = totalPossible > 0 ? Number(((totalEarned / totalPossible) * 10).toFixed(2)) : 0;
  return {
    score10,
    totalEarned: Number(totalEarned.toFixed(2)),
    totalPossible: Number(totalPossible.toFixed(2)),
    details,
  };
}
