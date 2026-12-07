export type GradeLevel =
  | "Lop 10"
  | "Lop 11"
  | "Lop 12"
  | "THPT / On thi"
  | "THPT Chung";

export type PartCode =
  | "PART_1_MCQ"
  | "PART_2_TF"
  | "PART_3_SHORT"
  | "PART_4_ESSAY";

export type CognitiveLevel = "Biet" | "Hieu" | "Van dung";

export type MathStrand =
  | "So, Dai so va Giai tich"
  | "Hinh hoc va Do luong"
  | "Thong ke va Xac suat";

export interface CategoryRecord {
  id: number;
  slug: string;
  name: string;
  parent_id: number;
  post_count: number;
}

export interface ExamRecord {
  id: number;
  slug: string;
  title: string;
  published_at: string;
  grade: GradeLevel;
  exam_period: string;
  has_answer_key: 0 | 1;
  has_cv7991_structure: 0 | 1;
  parsed_question_count: number;
  part_counts_json: string;
  pdf_urls_json: string;
  r2_object_key: string | null;
  source_url: string;
}

export interface QuestionBlueprint {
  id: number;
  exam_id: number;
  grade: GradeLevel;
  exam_period: string;
  part_code: PartCode;
  question_no: number;
  points: number | null;
  strand: MathStrand;
  topic: string;
  cognitive_level: CognitiveLevel;
  is_real_world: 0 | 1;
  yccd_brief: string;
  pdf_url: string;
}

export interface MatrixSlotInput {
  strand: MathStrand;
  topic?: string;
  part_code: PartCode;
  cognitive_level: CognitiveLevel;
  question_count: number;
  points_per_question: number;
}

export interface AssembleMatrixRequest {
  name: string;
  grade: GradeLevel;
  exam_period: string;
  duration_minutes: number;
  slots: MatrixSlotInput[];
  exclude_blueprint_ids?: number[];
  pin_slot_selections?: Array<{
    slotIndex: number;
    blueprintIds: number[];
  }>;
}

export interface AssembledQuestionItem {
  slotIndex: number;
  orderIndex: number;
  strand: MathStrand;
  topic: string;
  part_code: PartCode;
  cognitive_level: CognitiveLevel;
  points_per_question: number;
  blueprint: QuestionBlueprint;
  source_exam_title?: string;
}

export interface MatrixGridRow {
  strand: MathStrand;
  label: string;
  cells: Record<
    CognitiveLevel,
    {
      questionCount: number;
      points: number;
      percent: number;
    }
  >;
  totalQuestions: number;
  totalPoints: number;
  totalPercent: number;
}

export interface CognitiveSummaryRatio {
  Biet: { count: number; points: number; percent: number };
  Hieu: { count: number; points: number; percent: number };
  "Van dung": { count: number; points: number; percent: number };
}

export interface AssembleMatrixResult {
  name: string;
  grade: GradeLevel;
  exam_period: string;
  duration_minutes: number;
  total_points: number;
  total_questions: number;
  ratios: CognitiveSummaryRatio;
  matrix_grid: MatrixGridRow[];
  questions: AssembledQuestionItem[];
  shortages: Array<{
    slotIndex: number;
    requested: number;
    fulfilled: number;
    strand: MathStrand;
    part_code: PartCode;
    cognitive_level: CognitiveLevel;
  }>;
  source_pdfs: Array<{
    exam_id: number;
    title: string;
    pdf_url: string;
    r2_object_key: string | null;
  }>;
}

export interface MatrixTemplateSlotRecord extends MatrixSlotInput {
  id?: number;
  template_id?: number;
  selected_blueprint_ids_json?: string;
}

export interface MatrixTemplateRecord {
  id: number;
  name: string;
  grade: GradeLevel;
  exam_period: string;
  duration_minutes: number;
  total_points: number;
  ratio_json: string;
  created_at: string;
  slots: MatrixTemplateSlotRecord[];
}

export interface Cv7991HealthStats {
  ok: boolean;
  matrix_exams: number;
  matrix_question_blueprints: number;
  categories: number;
  matrix_templates: number;
  r2_synced_exams: number;
}

export interface ImportBatchPayload {
  kind: "categories" | "exams_catalog" | "question_blueprint_items";
  items: Array<Record<string, unknown>>;
}

export interface ApiEnvelope<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  meta?: Record<string, unknown>;
}
