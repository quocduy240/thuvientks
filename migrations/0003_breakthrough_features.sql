CREATE TABLE IF NOT EXISTS question_visual_specs (
  question_id TEXT PRIMARY KEY,
  visual_type TEXT NOT NULL CHECK (visual_type IN ('3d_geometry', '2d_function', 'mermaid_flow', 'none')),
  geometry_3d_json TEXT,
  function_2d_json TEXT,
  mermaid_code TEXT,
  mermaid_r2_key TEXT,
  steps_markdown TEXT,
  model_used TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS student_zpd_mastery (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  topic_code TEXT NOT NULL,
  cognitive_level TEXT NOT NULL CHECK (cognitive_level IN ('nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao')),
  mastery_score REAL NOT NULL DEFAULT 0.5,
  attempts_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  last_attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_uid, subject_code, topic_code, cognitive_level)
);
CREATE INDEX IF NOT EXISTS idx_zpd_user_topic ON student_zpd_mastery(user_uid, mastery_score ASC);

CREATE TABLE IF NOT EXISTS arena_match_logs (
  match_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'tks-national',
  question_ids_json TEXT NOT NULL,
  players_json TEXT NOT NULL,
  cheat_flags_json TEXT NOT NULL DEFAULT '[]',
  winner_uid TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS microvideo_jobs (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  exam_code TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'rendering', 'ready', 'failed')),
  r2_video_key TEXT,
  qr_target_url TEXT NOT NULL,
  wrong_rate REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  rendered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_microvideo_question ON microvideo_jobs(question_id, status);

CREATE TABLE IF NOT EXISTS tenant_domains (
  hostname TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  logo_r2_key TEXT,
  primary_color TEXT NOT NULL DEFAULT '#1d4ed8',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
