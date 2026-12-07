import type {
  CognitiveLevel,
  GradeLevel,
  MathStrand,
  MatrixSlotInput,
  PartCode,
} from "./types";

export const GRADE_LEVELS: Array<{ value: GradeLevel; label: string }> = [
  { value: "Lop 12", label: "Lớp 12" },
  { value: "Lop 11", label: "Lớp 11" },
  { value: "Lop 10", label: "Lớp 10" },
  { value: "THPT / On thi", label: "THPT / Ôn thi" },
  { value: "THPT Chung", label: "THPT Chung" },
];

export const EXAM_PERIODS: Array<{ value: string; label: string }> = [
  { value: "Giua HK1", label: "Giữa HK1" },
  { value: "Cuoi HK1", label: "Cuối HK1" },
  { value: "Giua HK2", label: "Giữa HK2" },
  { value: "Cuoi HK2", label: "Cuối HK2" },
  { value: "Thi thu / Khao sat", label: "Thi thử / Khảo sát" },
  { value: "HSG", label: "Học sinh giỏi" },
  { value: "DGNL / DGTD", label: "ĐGNL / ĐGTD" },
  { value: "Kiem tra khac", label: "Kiểm tra định kỳ khác" },
];

export const PART_DEFINITIONS: Record<
  PartCode,
  {
    code: PartCode;
    shortLabel: string;
    label: string;
    defaultPoints: number;
  }
> = {
  PART_1_MCQ: {
    code: "PART_1_MCQ",
    shortLabel: "Phần I (TNKQ)",
    label: "Phần I · Trắc nghiệm 4 lựa chọn",
    defaultPoints: 0.25,
  },
  PART_2_TF: {
    code: "PART_2_TF",
    shortLabel: "Phần II (Đ/S)",
    label: "Phần II · Trắc nghiệm Đúng / Sai",
    defaultPoints: 1.0,
  },
  PART_3_SHORT: {
    code: "PART_3_SHORT",
    shortLabel: "Phần III (TLN)",
    label: "Phần III · Trả lời ngắn",
    defaultPoints: 0.5,
  },
  PART_4_ESSAY: {
    code: "PART_4_ESSAY",
    shortLabel: "Phần IV (Tự luận)",
    label: "Phần IV · Tự luận",
    defaultPoints: 1.0,
  },
};

export const COGNITIVE_LEVEL_META: Record<
  CognitiveLevel,
  { code: CognitiveLevel; label: string; recommendedPercent: number }
> = {
  Biet: { code: "Biet", label: "Biết", recommendedPercent: 40 },
  Hieu: { code: "Hieu", label: "Hiểu", recommendedPercent: 30 },
  "Van dung": { code: "Van dung", label: "Vận dụng", recommendedPercent: 30 },
};

export const MATH_STRAND_META: Record<
  MathStrand,
  { code: MathStrand; label: string; topics: string[] }
> = {
  "So, Dai so va Giai tich": {
    code: "So, Dai so va Giai tich",
    label: "Số, Đại số và Giải tích",
    topics: [
      "Ham so & Dao ham",
      "Nguyen ham & Tich phan",
      "Dai so & Phuong trinh",
      "Luong giac",
    ],
  },
  "Hinh hoc va Do luong": {
    code: "Hinh hoc va Do luong",
    label: "Hình học và Đo lường",
    topics: ["Hinh hoc & Toa do"],
  },
  "Thong ke va Xac suat": {
    code: "Thong ke va Xac suat",
    label: "Thống kê và Xác suất",
    topics: ["Xac suat & Thong ke"],
  },
};

export const CV7991_TARGET_TOTAL_POINTS = 10.0;
export const CV7991_POINTS_TOLERANCE = 0.001;

export function calculateSlotsTotalPoints(slots: MatrixSlotInput[]): number {
  const sum = slots.reduce((acc, s) => {
    const count = Number.isFinite(Number(s.question_count)) ? Math.max(0, Number(s.question_count)) : 0;
    const pts = Number.isFinite(Number(s.points_per_question)) ? Math.max(0, Number(s.points_per_question)) : 0;
    return acc + count * pts;
  }, 0);
  return Math.round(sum * 1000) / 1000;
}

export function validateCv7991TotalPoints(slots: MatrixSlotInput[]): {
  valid: boolean;
  totalPoints: number;
  message?: string;
} {
  if (!Array.isArray(slots) || slots.length === 0) {
    return {
      valid: false,
      totalPoints: 0,
      message: "Ma trận phải có ít nhất 1 ô đặc tả với tổng điểm đúng bằng 10,0.",
    };
  }
  const totalPoints = calculateSlotsTotalPoints(slots);
  if (Math.abs(totalPoints - CV7991_TARGET_TOTAL_POINTS) >= CV7991_POINTS_TOLERANCE) {
    return {
      valid: false,
      totalPoints,
      message: `Tổng điểm ma trận theo Công văn 7991/BGDĐT-GDTrH bắt buộc phải bằng 10,0 điểm (hiện tại là ${totalPoints.toFixed(2).replace(".", ",")} điểm).`,
    };
  }
  return { valid: true, totalPoints: 10.0 };
}

export interface Cv7991PresetDefinition {
  id: string;
  label: string;
  description: string;
  grade: GradeLevel;
  exam_period: string;
  duration_minutes: number;
  slots: MatrixSlotInput[];
}

export const CV7991_PRESET_TEMPLATES: Cv7991PresetDefinition[] = [
  {
    id: "thpt_2025_standard",
    label: "Mẫu THPT 2025+ (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn = 10,0đ)",
    description:
      "Cấu trúc 100% trắc nghiệm 3 phần theo đề tham khảo Bộ GD&ĐT (90 phút, 22 câu = 10,0 điểm).",
    grade: "Lop 12",
    exam_period: "Thi thu / Khao sat",
    duration_minutes: 90,
    slots: [
      {
        strand: "So, Dai so va Giai tich",
        topic: "Ham so & Dao ham",
        part_code: "PART_1_MCQ",
        cognitive_level: "Biet",
        question_count: 4,
        points_per_question: 0.25,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Nguyen ham & Tich phan",
        part_code: "PART_1_MCQ",
        cognitive_level: "Hieu",
        question_count: 3,
        points_per_question: 0.25,
      },
      {
        strand: "Hinh hoc va Do luong",
        topic: "Hinh hoc & Toa do",
        part_code: "PART_1_MCQ",
        cognitive_level: "Biet",
        question_count: 3,
        points_per_question: 0.25,
      },
      {
        strand: "Thong ke va Xac suat",
        topic: "Xac suat & Thong ke",
        part_code: "PART_1_MCQ",
        cognitive_level: "Hieu",
        question_count: 2,
        points_per_question: 0.25,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Ham so & Dao ham",
        part_code: "PART_2_TF",
        cognitive_level: "Hieu",
        question_count: 1,
        points_per_question: 1.0,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Nguyen ham & Tich phan",
        part_code: "PART_2_TF",
        cognitive_level: "Van dung",
        question_count: 1,
        points_per_question: 1.0,
      },
      {
        strand: "Hinh hoc va Do luong",
        topic: "Hinh hoc & Toa do",
        part_code: "PART_2_TF",
        cognitive_level: "Hieu",
        question_count: 1,
        points_per_question: 1.0,
      },
      {
        strand: "Thong ke va Xac suat",
        topic: "Xac suat & Thong ke",
        part_code: "PART_2_TF",
        cognitive_level: "Biet",
        question_count: 1,
        points_per_question: 1.0,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Ham so & Dao ham",
        part_code: "PART_3_SHORT",
        cognitive_level: "Van dung",
        question_count: 2,
        points_per_question: 0.5,
      },
      {
        strand: "Hinh hoc va Do luong",
        topic: "Hinh hoc & Toa do",
        part_code: "PART_3_SHORT",
        cognitive_level: "Van dung",
        question_count: 2,
        points_per_question: 0.5,
      },
      {
        strand: "Thong ke va Xac suat",
        topic: "Xac suat & Thong ke",
        part_code: "PART_3_SHORT",
        cognitive_level: "Hieu",
        question_count: 2,
        points_per_question: 0.5,
      },
    ],
  },
  {
    id: "periodic_70_30",
    label: "Mẫu Định kỳ 70/30 (TN + Tự luận = 10,0đ)",
    description:
      "Phù hợp kiểm tra giữa kỳ / cuối kỳ Lớp 10–11 theo CV 7991: 7,0đ Trắc nghiệm + 3,0đ Tự luận.",
    grade: "Lop 11",
    exam_period: "Cuoi HK1",
    duration_minutes: 90,
    slots: [
      {
        strand: "So, Dai so va Giai tich",
        topic: "Luong giac",
        part_code: "PART_1_MCQ",
        cognitive_level: "Biet",
        question_count: 5,
        points_per_question: 0.25,
      },
      {
        strand: "Hinh hoc va Do luong",
        topic: "Hinh hoc & Toa do",
        part_code: "PART_1_MCQ",
        cognitive_level: "Biet",
        question_count: 4,
        points_per_question: 0.25,
      },
      {
        strand: "Thong ke va Xac suat",
        topic: "Xac suat & Thong ke",
        part_code: "PART_1_MCQ",
        cognitive_level: "Hieu",
        question_count: 3,
        points_per_question: 0.25,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Dai so & Phuong trinh",
        part_code: "PART_2_TF",
        cognitive_level: "Hieu",
        question_count: 1,
        points_per_question: 1.0,
      },
      {
        strand: "Hinh hoc va Do luong",
        topic: "Hinh hoc & Toa do",
        part_code: "PART_2_TF",
        cognitive_level: "Hieu",
        question_count: 1,
        points_per_question: 1.0,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Dai so & Phuong trinh",
        part_code: "PART_3_SHORT",
        cognitive_level: "Hieu",
        question_count: 2,
        points_per_question: 0.5,
      },
      {
        strand: "Thong ke va Xac suat",
        topic: "Xac suat & Thong ke",
        part_code: "PART_3_SHORT",
        cognitive_level: "Van dung",
        question_count: 2,
        points_per_question: 0.5,
      },
      {
        strand: "So, Dai so va Giai tich",
        topic: "Dai so & Phuong trinh",
        part_code: "PART_4_ESSAY",
        cognitive_level: "Van dung",
        question_count: 2,
        points_per_question: 1.0,
      },
      {
        strand: "Hinh hoc va Do luong",
        topic: "Hinh hoc & Toa do",
        part_code: "PART_4_ESSAY",
        cognitive_level: "Van dung",
        question_count: 1,
        points_per_question: 1.0,
      },
    ],
  },
];
