-- 1. Danh mục chuyên đề từ toanmath.com (99 bản ghi)
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  parent_id INTEGER NOT NULL DEFAULT 0,
  post_count INTEGER NOT NULL DEFAULT 0
);

-- 2. Danh mục 14.118 đề thi & tài liệu
CREATE TABLE IF NOT EXISTS matrix_exams (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  published_at TEXT NOT NULL,
  grade TEXT NOT NULL,              -- 'Lop 10' | 'Lop 11' | 'Lop 12' | 'THPT / On thi' | 'THPT Chung'
  exam_period TEXT NOT NULL,        -- 'Giua HK1' | 'Cuoi HK1' | 'Giua HK2' | 'Cuoi HK2' | 'Thi thu / Khao sat' | 'HSG' | 'DGNL / DGTD' | 'Kiem tra khac'
  has_answer_key INTEGER NOT NULL DEFAULT 0,
  has_cv7991_structure INTEGER NOT NULL DEFAULT 0,
  parsed_question_count INTEGER NOT NULL DEFAULT 0,
  part_counts_json TEXT NOT NULL DEFAULT '{}',
  pdf_urls_json TEXT NOT NULL DEFAULT '[]',
  r2_object_key TEXT DEFAULT NULL,  -- Khóa file nếu đã đồng bộ lên R2
  source_url TEXT NOT NULL
);

-- 3. Ngân hàng đặc tả từng câu hỏi tái sử dụng (4.362+ bản ghi)
CREATE TABLE IF NOT EXISTS matrix_question_blueprints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id INTEGER NOT NULL,
  grade TEXT NOT NULL,
  exam_period TEXT NOT NULL,
  part_code TEXT NOT NULL,          -- 'PART_1_MCQ' | 'PART_2_TF' | 'PART_3_SHORT' | 'PART_4_ESSAY'
  question_no INTEGER NOT NULL,
  points REAL,
  strand TEXT NOT NULL,             -- 'So, Dai so va Giai tich' | 'Hinh hoc va Do luong' | 'Thong ke va Xac suat'
  topic TEXT NOT NULL,
  cognitive_level TEXT NOT NULL,    -- 'Biet' | 'Hieu' | 'Van dung'
  is_real_world INTEGER NOT NULL DEFAULT 0,
  yccd_brief TEXT NOT NULL,
  pdf_url TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (exam_id) REFERENCES matrix_exams(id)
);

-- 4. Mẫu ma trận đề do giáo viên tạo & tái sử dụng
CREATE TABLE IF NOT EXISTS matrix_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  exam_period TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  total_points REAL NOT NULL DEFAULT 10.0,
  ratio_json TEXT NOT NULL DEFAULT '{"Biet":40,"Hieu":30,"Van dung":30}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Các ô chi tiết trong mỗi mẫu ma trận (mapping tới ngân hàng đặc tả)
CREATE TABLE IF NOT EXISTS matrix_template_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template_id INTEGER NOT NULL,
  strand TEXT NOT NULL,
  topic TEXT NOT NULL,
  part_code TEXT NOT NULL,
  cognitive_level TEXT NOT NULL,
  question_count INTEGER NOT NULL DEFAULT 1,
  points_per_question REAL NOT NULL DEFAULT 0.25,
  selected_blueprint_ids_json TEXT NOT NULL DEFAULT '[]',
  FOREIGN KEY (template_id) REFERENCES matrix_templates(id) ON DELETE CASCADE
);

-- Chỉ mục tối ưu tốc độ lọc ma trận dưới 15ms trên Edge
CREATE INDEX IF NOT EXISTS idx_me_filter ON matrix_exams(grade, exam_period, has_cv7991_structure);
CREATE INDEX IF NOT EXISTS idx_me_date ON matrix_exams(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_mqb_filter ON matrix_question_blueprints(grade, part_code, strand, cognitive_level);
CREATE INDEX IF NOT EXISTS idx_mqb_exam ON matrix_question_blueprints(exam_id);
