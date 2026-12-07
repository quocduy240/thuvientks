CREATE VIRTUAL TABLE IF NOT EXISTS blueprints_fts USING fts5(
  yccd_brief,
  topic,
  content='matrix_question_blueprints',
  content_rowid='id',
  tokenize='unicode61'
);

-- Đồng bộ dữ liệu hiện có vào chỉ mục FTS5 sau khi seed
INSERT INTO blueprints_fts(rowid, yccd_brief, topic)
SELECT id, yccd_brief, topic FROM matrix_question_blueprints;
