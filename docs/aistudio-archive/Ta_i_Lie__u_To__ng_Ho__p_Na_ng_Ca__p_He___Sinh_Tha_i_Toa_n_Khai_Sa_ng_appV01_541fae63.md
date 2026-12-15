# Tài Liệu Đặc Tả & Triển Khai Nâng Cấp Toàn Diện Dự Án `Toán Khai Sáng` (`thuvien.toankhaisang.app`)

> **Mục đích tài liệu:** Bản thiết kế kỹ thuật hợp nhất (Single Source of Truth) dành cho **AI Studio** và đội ngũ kỹ sư, tích hợp trọn vẹn các nâng cấp trọng tâm cho môi trường production chính thức `https://thuvien.toankhaisang.app`:
> 1. **Chuẩn hóa vận hành & bảo mật trên tên miền chính thức `thuvien.toankhaisang.app`.**
> 2. **Bộ chuẩn hóa & Import dữ liệu đề đa nền tảng (`tks.library.v2` Universal Importer)** từ Azota/Word, QTI XML (Moodle/Canvas), Google Forms, CSV/Excel và JSON.
> 3. **Quy trình khép kín cho Giáo viên:** Thiết kế Ma trận đề chuẩn Bộ GD&ĐT (12-4-6) → Tự động bốc đề từ kho + AI sinh bù ô thiếu → Trộn mã đề → Giao bài thi online 1 chạm & Phân tích kết quả theo từng ô ma trận.
> 4. **Biên soạn Giáo án Công văn 5512 liên thông học liệu:** Nhúng đồ thị 2D (`Mafs`), hình không gian 3D (`Three.js`) và bộ câu hỏi luyện tập nhanh (Quick Quiz QR) cuối tiết.

---

## Mục Lục
1. [Chuẩn Hóa Vận Hành Trên Tên Miền Chính Thức `thuvien.toankhaisang.app`](#1-chuẩn-hóa-vận-hành-trên-tên-miền-chính-thức-thuvientoankhaisangapp)
2. [Mở Rộng Cơ Sở Dữ Liệu Cloudflare D1 (`schema.sql`)](#2-mở-rộng-cơ-sở-dữ-liệu-cloudflare-d1-schemasql)
3. [Engine Chuẩn Hóa & Import Đề Đa Nền Tảng (`src/core/universal-exam-importer.ts`)](#3-engine-chuẩn-hóa--import-đề-đa-nền-tảng-srccoreuniversal-exam-importerts)
4. [Engine Ma Trận Đề Chuẩn BGD & Trộn Mã Đề (`src/core/moet-matrix-engine.ts`)](#4-engine-ma-trận-đề-chuẩn-bgd--trộn-mã-đề-srccoremoet-matrix-enginets)
5. [Đặc Tả API Backend Đồng Bộ Worker & Express (`src/worker.ts` & `server.ts`)](#5-đặc-tả-api-backend-đồng-bộ-worker--express-srcworkerts--serverts)
6. [Thiết Kế Giao Diện & Component Frontend Trọng Tâm](#6-thiết-kế-giao-diện--component-frontend-trọng-tâm)
7. [Nâng Cấp Biên Soạn Giáo Án 5512 Liên Thông Học Liệu](#7-nâng-cấp-biên-soạn-giáo-án-5512-liên-thông-học-liệu)
8. [Checklist Triển Khai & Kiểm Thử Production](#8-checklist-triển-khai--kiểm-thử-production)

---

## 1. Chuẩn Hóa Vận Hành Trên Tên Miền Chính Thức `thuvien.toankhaisang.app`

Khi chuyển đổi hoàn toàn sang domain chính thức `https://thuvien.toankhaisang.app`, cần khóa chặt các cấu hình hạ tầng và luồng truy cập sau:

### 1.1. Đồng bộ biến môi trường & Routing (`wrangler.jsonc`)
- **`ALLOWED_ORIGINS`:** Cập nhật bao gồm `https://thuvien.toankhaisang.app,https://toankhaisang.app` (chặn các origin lạ gọi mutation API).
- **Firebase Authorized Domains:** Thêm `thuvien.toankhaisang.app` vào danh sách Authorized Domains trên Firebase Console (`gen-lang-client-0581314937`) để Google Sign-In và Workspace OAuth hoạt động không bị lỗi `auth/unauthorized-domain`.
- **Deep-Link Chuẩn Hóa Trên Root (`src/App.tsx`):**
  - `https://thuvien.toankhaisang.app/?exam=<accessCode>` → Mở trực tiếp phòng thi online của giáo viên giao (ưu tiên cao nhất cho học sinh quét QR).
  - `https://thuvien.toankhaisang.app/?report=<reportId>` → Mở `ParentReportViewer` cho phụ huynh.
  - `https://thuvien.toankhaisang.app/?embed=vnedu|eureka|live&tenant=<id>` → Mở chế độ nhúng iframe sạch.
  - `https://thuvien.toankhaisang.app/?share=<slug>` → Mở `SharedResourceViewerModal` (xem & remix giáo án/ma trận đề).
  - `https://thuvien.toankhaisang.app/#exam-studio` → Mở toàn màn hình trình soạn đề & ma trận chuẩn BGD.

### 1.2. Tối ưu AI Solver & Phản hồi tức thì cho người dùng
- Duy trì Cron Trigger `*/15 * * * *` chạy ngầm giải đề theo độ phổ biến (`popularity_score`).
- Bổ sung cơ chế **Ưu tiên giải nhanh (On-Demand Priority Queue)** khi học sinh hoặc giáo viên bấm *"Giải ngay câu này"* trên một câu chưa có trong `ai_question_solutions`, sử dụng chung ngân sách `dailyFreeQuotaCap` trên KV (`kv:ai_solver:quota:YYYY-MM-DD`) và lưu kết quả vĩnh viễn vào D1 + R2 để các lượt sau dùng lại ngay lập tức.

---

## 2. Mở Rộng Cơ Sở Dữ Liệu Cloudflare D1 (`schema.sql`)

Bổ sung các bảng và cột sau vào `schema.sql` và `cloudflare/d1/schema.sql` để hỗ trợ lưu trữ ma trận đề, ánh xạ nguồn import đa nền tảng, cấu hình phòng thi online và giáo án 5512 nâng cao:

```sql
-- ============================================================================
-- 20. MA TRẬN ĐỀ CHUẨN BỘ GD&ĐT (TÁI SỬ DỤNG THEO NĂM HỌC / TỔ CHUYÊN MÔN)
-- ============================================================================
CREATE TABLE IF NOT EXISTS exam_matrices (
  id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  title TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  grade_level INTEGER NOT NULL,
  exam_type TEXT NOT NULL DEFAULT 'thpt_2025_12_4_6', -- '15p' | '45p' | 'midterm' | 'final' | 'thpt_2025_12_4_6'
  total_points REAL NOT NULL DEFAULT 10.0,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  cells_json TEXT NOT NULL, -- JSON mảng MatrixCellSpec[]: chương x mức độ nhận thức x loại câu hỏi
  is_public_template INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_exam_matrices_owner
  ON exam_matrices(owner_uid, subject_code, grade_level);

-- ============================================================================
-- 21. ÁNH XẠ NGUỒN IMPORT ĐA NỀN TẢNG (AZOTA, WORD, QTI XML, GOOGLE FORMS, CSV)
-- ============================================================================
CREATE TABLE IF NOT EXISTS external_question_sources (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  source_platform TEXT NOT NULL, -- 'azota_docx' | 'word_markup' | 'qti_xml' | 'google_forms' | 'csv_table' | 'tks_json_v2'
  external_question_key TEXT,
  raw_excerpt TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ext_q_sources_q
  ON external_question_sources(question_id);
CREATE INDEX IF NOT EXISTS idx_ext_q_sources_platform
  ON external_question_sources(source_platform, external_question_key);

-- ============================================================================
-- 22. MỞ RỘNG BẢNG GIAO BÀI THI ONLINE (tks_exam_assignments)
-- ============================================================================
ALTER TABLE tks_exam_assignments ADD COLUMN matrix_id TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN access_code TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN time_limit_minutes INTEGER DEFAULT 90;
ALTER TABLE tks_exam_assignments ADD COLUMN shuffle_mode TEXT DEFAULT 'per_student'; -- 'none' | 'fixed_variants' | 'per_student'
ALTER TABLE tks_exam_assignments ADD COLUMN variants_json TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN anti_cheat_json TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN allow_guest_roster INTEGER DEFAULT 0;
ALTER TABLE tks_exam_assignments ADD COLUMN start_at TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN end_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tks_assignments_code
  ON tks_exam_assignments(access_code);

-- ============================================================================
-- 23. MỞ RỘNG BẢNG GIÁO ÁN 5512 (lesson_plans)
-- ============================================================================
ALTER TABLE lesson_plans ADD COLUMN textbook_series TEXT DEFAULT 'kntt'; -- 'kntt' | 'ctst' | 'cd'
ALTER TABLE lesson_plans ADD COLUMN interactive_embeds_json TEXT; -- Danh sách đồ thị Mafs / 3D Three.js
ALTER TABLE lesson_plans ADD COLUMN quick_quiz_exam_id TEXT; -- Bộ câu hỏi luyện tập nhanh cuối tiết
```

---

## 3. Engine Chuẩn Hóa & Import Đề Đa Nền Tảng (`src/core/universal-exam-importer.ts`)

Module thuần TypeScript (0 phụ thuộc `node:fs` / `node:path`), chạy đồng nhất trên cả trình duyệt (xem trước tức thì khi giáo viên kéo thả file) và Cloudflare Worker (`/api/cf/library/preview-import` & `/api/cf/library/commit-import`).

### 3.1. Chuẩn dữ liệu đầu ra thống nhất (`tks.library.v2`)
Mọi định dạng đầu vào từ bên ngoài đều được ánh xạ về 4 loại câu hỏi chuẩn Bộ GD&ĐT:
- `mcq_single`: Phần I — Trắc nghiệm nhiều lựa chọn (`A`, `B`, `C`, `D`).
- `true_false_group`: Phần II — Trắc nghiệm Đúng/Sai 4 ý (`a)`, `b)`, `c)`, `d)` → chuẩn hóa đáp án dạng `Đ-S-Đ-S`).
- `short_answer`: Phần III — Trả lời ngắn (giá trị số hoặc biểu thức rút gọn).
- `essay`: Phần IV — Tự luận (kèm rubric/hướng dẫn chấm).

### 3.2. Mã nguồn `src/core/universal-exam-importer.ts`

```ts
// src/core/universal-exam-importer.ts
// Pure TypeScript — Tương thích 100% Cloudflare Worker Edge & Browser SPA

export type SupportedImportPlatform =
  | 'azota_docx'
  | 'word_markup'
  | 'qti_xml'
  | 'google_forms'
  | 'csv_table'
  | 'tks_json_v2';

export type MoetQuestionType =
  | 'mcq_single'        // Phần I: Trắc nghiệm 4 lựa chọn A/B/C/D
  | 'true_false_group'  // Phần II: Đúng/Sai 4 ý a), b), c), d)
  | 'short_answer'      // Phần III: Trả lời ngắn
  | 'essay';            // Phần IV: Tự luận

export type CognitiveLevel = 'nhan_biet' | 'thong_hieu' | 'van_dung' | 'van_dung_cao';

export interface NormalizedQuestionV2 {
  externalKey?: string;
  sourcePlatform: SupportedImportPlatform;
  subjectCode: string;
  gradeLevel: number;
  chapter?: string;
  topic?: string;
  questionType: MoetQuestionType;
  cognitiveLevel: CognitiveLevel;
  stemHtmlOrMd: string;
  options?: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }>;
  subItems?: Array<{ key: 'a' | 'b' | 'c' | 'd'; text: string; isTrue: boolean }>;
  correctAnswer: string; // 'A' | 'Đ-S-Đ-S' | '12.5' | rubric tự luận
  solutionMd?: string;
  points: number;
  contentHash: string;
  warnings: string[];
}

export interface NormalizedExamImportResult {
  schemaVersion: 'tks.library.v2';
  detectedPlatform: SupportedImportPlatform;
  examTitle: string;
  subjectCode: string;
  gradeLevel: number;
  questions: NormalizedQuestionV2[];
  stats: {
    totalParsed: number;
    mcqCount: number;
    trueFalseCount: number;
    shortAnswerCount: number;
    essayCount: number;
    warningCount: number;
  };
}

/** Chuẩn hóa ký hiệu toán LaTeX & khoảng trắng trước khi băm chống trùng lặp */
export function canonicalizeMathText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\\\[/g, '$$')
    .replace(/\\\]/g, '$$')
    .replace(/\\\(/g, '$')
    .replace(/\\\)/g, '$')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** FNV-1a 64-bit hex hash đồng bộ trên mọi runtime (Worker + Browser) */
export function computeContentHash(stem: string, answer: string): string {
  const normalized = `${canonicalizeMathText(stem).toLowerCase()}::${answer.trim().toUpperCase()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `tks_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Tự động nhận diện nền tảng nguồn từ nội dung hoặc tên file */
export function detectImportPlatform(rawContent: string, fileName = ''): SupportedImportPlatform {
  const lowerName = fileName.toLowerCase();
  const trimmed = rawContent.trim();

  if (
    lowerName.endsWith('.xml') ||
    trimmed.startsWith('<?xml') ||
    trimmed.includes('<questestinterop') ||
    trimmed.includes('<assessmentItem')
  ) {
    return 'qti_xml';
  }
  if (lowerName.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.info?.title || Array.isArray(parsed?.items)) return 'google_forms';
      return 'tks_json_v2';
    } catch {
      // fallback sang text parser
    }
  }
  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
    return 'csv_table';
  }
  if (/<u>|<ins>|\*([A-D])\./i.test(trimmed) || /Lời giải|Hướng dẫn giải/i.test(trimmed)) {
    return 'azota_docx';
  }
  return 'word_markup';
}

/**
 * Parser 1: Chuẩn Azota / Word giáo viên Việt Nam
 * Hỗ trợ:
 * - Câu 1. ... A. ... *B. ... (hoặc <u>B.</u>) C. ... D. ...
 * - Câu 13. (Đúng/Sai) a) ... [Đ] b) ... [S] c) ... [Đ] d) ... [S]
 * - Câu 17. (Trả lời ngắn) ... Đáp án: 2026
 * - Bảng đáp án cuối đề: 1.B 2.A 3.C ...
 */
export function parseVietnameseExamText(
  rawText: string,
  meta: { title?: string; subjectCode?: string; gradeLevel?: number } = {}
): NormalizedExamImportResult {
  const text = canonicalizeMathText(rawText);
  const subjectCode = meta.subjectCode || 'TOAN';
  const gradeLevel = meta.gradeLevel || 12;

  const answerKeyMap = new Map<number, string>();
  const keySectionMatch = text.match(/(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN\s+TRẮC\s+NGHIỆM)([\s\S]*)$/i);
  const bodyText = keySectionMatch ? text.slice(0, keySectionMatch.index).trim() : text;

  if (keySectionMatch?.[1]) {
    const pairRegex = /(\d{1,3})\s*[.:-]\s*([A-D]|(?:[ĐS]-){3}[ĐS]|-?\d+(?:[.,]\d+)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(keySectionMatch[1])) !== null) {
      answerKeyMap.set(Number(m[1]), m[2].replace(',', '.').toUpperCase());
    }
  }

  const blocks = bodyText
    .split(/(?=(?:^|\n)\s*(?:Câu|Bài)\s+\d+\s*[.:])/gi)
    .map((b) => b.trim())
    .filter((b) => /^(?:Câu|Bài)\s+\d+\s*[.:]/i.test(b));

  const questions: NormalizedQuestionV2[] = [];

  for (const block of blocks) {
    const warnings: string[] = [];
    const headerMatch = block.match(/^(?:Câu|Bài)\s+(\d+)\s*[.:]\s*([\s\S]*)$/i);
    if (!headerMatch) continue;

    const qNum = Number(headerMatch[1]);
    let content = headerMatch[2].trim();

    let solutionMd = '';
    const solMatch = content.match(/\n\s*(?:Lời giải|Hướng dẫn giải|HDG)\s*[.:]\s*([\s\S]*)$/i);
    if (solMatch) {
      solutionMd = solMatch[1].trim();
      content = content.slice(0, solMatch.index).trim();
    }

    let inlineAnswer = answerKeyMap.get(qNum) || '';
    const inlineAnsMatch = content.match(/\n\s*(?:Đáp án|ĐA)\s*[.:]\s*([^\n]+)/i);
    if (inlineAnsMatch) {
      inlineAnswer = inlineAnsMatch[1].trim().replace(',', '.');
      content = content.slice(0, inlineAnsMatch.index).trim();
    }

    // Dạng Phần II: Đúng / Sai 4 ý a) b) c) d)
    const hasSubItems =
      /(?:^|\n)\s*a\)\s+[\s\S]*?(?:^|\n)\s*b\)\s+[\s\S]*?(?:^|\n)\s*c\)\s+[\s\S]*?(?:^|\n)\s*d\)\s+/i.test(content);

    if (hasSubItems) {
      const firstSubIdx = content.search(/(?:^|\n)\s*a\)\s+/i);
      const stem = content.slice(0, firstSubIdx).trim();
      const subPart = content.slice(firstSubIdx).trim();
      const parts = subPart
        .split(/(?=(?:^|\n)\s*[a-d]\)\s+)/i)
        .map((s) => s.trim())
        .filter(Boolean);

      const flags = inlineAnswer.toUpperCase().replace(/[^ĐS]/g, '').split('');
      const subItems: Array<{ key: 'a' | 'b' | 'c' | 'd'; text: string; isTrue: boolean }> = [];

      (['a', 'b', 'c', 'd'] as const).forEach((k, idx) => {
        const rawLine = parts[idx] || '';
        const cleanedLine = rawLine.replace(/^[a-d]\)\s*/i, '').trim();
        const explicitTrue = /\[(Đ|T|TRUE)\]|\*$/i.test(cleanedLine) || /<u>/i.test(cleanedLine);
        const explicitFalse = /\[(S|F|FALSE)\]/i.test(cleanedLine);
        const isTrue = explicitTrue ? true : explicitFalse ? false : flags[idx] === 'Đ';
        subItems.push({
          key: k,
          text: cleanedLine.replace(/\[(Đ|S|T|F|TRUE|FALSE)\]/gi, '').replace(/<\/?u>/gi, '').trim(),
          isTrue,
        });
      });

      const normalizedAns = subItems.map((s) => (s.isTrue ? 'Đ' : 'S')).join('-');
      if (!inlineAnswer && !/\[(Đ|S)\]|<u>/i.test(subPart)) {
        warnings.push(`Câu ${qNum} (Đúng/Sai): Chưa phát hiện đánh dấu Đ/S, mặc định S-S-S-S.`);
      }

      questions.push({
        externalKey: `Q_${qNum}`,
        sourcePlatform: 'azota_docx',
        subjectCode,
        gradeLevel,
        questionType: 'true_false_group',
        cognitiveLevel: qNum <= 14 ? 'thong_hieu' : 'van_dung',
        stemHtmlOrMd: stem,
        subItems,
        correctAnswer: normalizedAns,
        solutionMd: solutionMd || undefined,
        points: 1.0,
        contentHash: computeContentHash(stem, normalizedAns),
        warnings,
      });
      continue;
    }

    // Dạng Phần I: Trắc nghiệm 4 lựa chọn A. B. C. D.
    const optionSplit = content.split(/(?=(?:^|\n|\s{2,})\*?<u>\s*[A-D]\.|(?:^|\n|\s{2,})\*?[A-D]\.\s+)/);
    if (optionSplit.length >= 5) {
      const stem = optionSplit[0].trim();
      const options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }> = [];
      let detectedCorrect = inlineAnswer.toUpperCase();

      for (const optRaw of optionSplit.slice(1, 5)) {
        const isMarked = /^\s*\*|<u>/i.test(optRaw);
        const cleaned = optRaw.replace(/<\/?u>/gi, '').replace(/^\s*\*/, '').trim();
        const mOpt = cleaned.match(/^([A-D])\.\s*([\s\S]*)$/);
        if (mOpt) {
          const key = mOpt[1] as 'A' | 'B' | 'C' | 'D';
          if (isMarked) detectedCorrect = key;
          options.push({ key, text: mOpt[2].trim() });
        }
      }

      if (!['A', 'B', 'C', 'D'].includes(detectedCorrect)) {
        detectedCorrect = 'A';
        warnings.push(`Câu ${qNum}: Chưa xác định được đáp án đúng (thiếu gạch chân/dấu * hoặc bảng đáp án).`);
      }

      questions.push({
        externalKey: `Q_${qNum}`,
        sourcePlatform: 'azota_docx',
        subjectCode,
        gradeLevel,
        questionType: 'mcq_single',
        cognitiveLevel: qNum <= 8 ? 'nhan_biet' : 'thong_hieu',
        stemHtmlOrMd: stem,
        options,
        correctAnswer: detectedCorrect,
        solutionMd: solutionMd || undefined,
        points: 0.25,
        contentHash: computeContentHash(stem, detectedCorrect),
        warnings,
      });
      continue;
    }

    // Phần III (Trả lời ngắn) hoặc Phần IV (Tự luận)
    const isShortAnswer = inlineAnswer.length > 0 && inlineAnswer.length <= 20;
    const qType: MoetQuestionType = isShortAnswer ? 'short_answer' : 'essay';
    if (!inlineAnswer) {
      warnings.push(`Câu ${qNum}: Phân loại Tự luận do không có đáp án ngắn.`);
    }

    questions.push({
      externalKey: `Q_${qNum}`,
      sourcePlatform: 'azota_docx',
      subjectCode,
      gradeLevel,
      questionType: qType,
      cognitiveLevel: 'van_dung',
      stemHtmlOrMd: content,
      correctAnswer: inlineAnswer || solutionMd || 'Tự luận theo thang điểm GV',
      solutionMd: solutionMd || undefined,
      points: isShortAnswer ? 0.5 : 1.0,
      contentHash: computeContentHash(content, inlineAnswer || 'essay'),
      warnings,
    });
  }

  return buildImportSummary('azota_docx', meta.title || 'Đề nhập từ Word/Azota', subjectCode, gradeLevel, questions);
}

/** Parser 2: QTI 1.2 / 2.1 XML (Moodle, Canvas, Sakai) */
export function parseQtiXmlExam(
  xmlText: string,
  meta: { title?: string; subjectCode?: string; gradeLevel?: number } = {}
): NormalizedExamImportResult {
  const subjectCode = meta.subjectCode || 'TOAN';
  const gradeLevel = meta.gradeLevel || 12;
  const itemMatches = xmlText.match(/<(?:item|assessmentItem)\b[\s\S]*?<\/(?:item|assessmentItem)>/gi) || [];
  const questions: NormalizedQuestionV2[] = [];

  itemMatches.forEach((itemXml, index) => {
    const idMatch = itemXml.match(/(?:ident|identifier)=["']([^"']+)["']/i);
    const matTexts = Array.from(itemXml.matchAll(/<mattext[^>]*>([\s\S]*?)<\/mattext>/gi)).map((m) =>
      m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').trim()
    );
    const stem = matTexts[0] || `Câu hỏi QTI #${index + 1}`;
    const choiceLabels = Array.from(
      itemXml.matchAll(/<response_label[^>]*ident=["']([^"']+)["'][^>]*>([\s\S]*?)<\/response_label>/gi)
    );
    const correctIdentMatch = itemXml.match(/<varequal[^>]*>([^<]+)<\/varequal>/i);
    const correctIdent = correctIdentMatch?.[1]?.trim() || '';

    if (choiceLabels.length >= 2) {
      const keys = ['A', 'B', 'C', 'D'] as const;
      let correctKey = 'A';
      const options = choiceLabels.slice(0, 4).map((cl, idx) => {
        const ident = cl[1];
        const optTextMatch = cl[2].match(/<mattext[^>]*>([\s\S]*?)<\/mattext>/i);
        const optText = (optTextMatch?.[1] || cl[2]).replace(/<[^>]+>/g, ' ').trim();
        if (ident === correctIdent) correctKey = keys[idx];
        return { key: keys[idx], text: optText };
      });

      questions.push({
        externalKey: idMatch?.[1] || `QTI_${index + 1}`,
        sourcePlatform: 'qti_xml',
        subjectCode,
        gradeLevel,
        questionType: 'mcq_single',
        cognitiveLevel: 'thong_hieu',
        stemHtmlOrMd: stem,
        options,
        correctAnswer: correctKey,
        points: 0.25,
        contentHash: computeContentHash(stem, correctKey),
        warnings: [],
      });
    } else {
      questions.push({
        externalKey: idMatch?.[1] || `QTI_${index + 1}`,
        sourcePlatform: 'qti_xml',
        subjectCode,
        gradeLevel,
        questionType: correctIdent ? 'short_answer' : 'essay',
        cognitiveLevel: 'van_dung',
        stemHtmlOrMd: stem,
        correctAnswer: correctIdent || 'Tự luận QTI',
        points: 0.5,
        contentHash: computeContentHash(stem, correctIdent || 'qti_essay'),
        warnings: [],
      });
    }
  });

  return buildImportSummary('qti_xml', meta.title || 'Đề nhập từ QTI XML (Moodle/Canvas)', subjectCode, gradeLevel, questions);
}

/** Parser 3: CSV / Google Sheets xuất ra */
export function parseCsvExamTable(
  csvText: string,
  meta: { title?: string; subjectCode?: string; gradeLevel?: number } = {}
): NormalizedExamImportResult {
  const subjectCode = meta.subjectCode || 'TOAN';
  const gradeLevel = meta.gradeLevel || 12;
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return buildImportSummary('csv_table', meta.title || 'Đề CSV trống', subjectCode, gradeLevel, []);
  }

  const parseRow = (line: string): string[] => {
    const cols: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  };

  const headers = parseRow(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => headers.findIndex((h) => h.includes(name));
  const iType = idx('type');
  const iChap = idx('chapter');
  const iLvl = idx('level');
  const iStem = idx('stem') >= 0 ? idx('stem') : idx('question');
  const iA = headers.indexOf('a');
  const iB = headers.indexOf('b');
  const iC = headers.indexOf('c');
  const iD = headers.indexOf('d');
  const iAns = idx('answer');
  const iSol = idx('solution');

  const questions: NormalizedQuestionV2[] = [];

  lines.slice(1).forEach((line, rowIdx) => {
    const r = parseRow(line);
    const stem = r[iStem >= 0 ? iStem : 0] || '';
    if (!stem) return;

    const rawType = (r[iType] || 'mcq_single').toLowerCase();
    const qType: MoetQuestionType =
      rawType.includes('true') || rawType.includes('dung')
        ? 'true_false_group'
        : rawType.includes('short') || rawType.includes('ngan')
          ? 'short_answer'
          : rawType.includes('essay') || rawType.includes('luan')
            ? 'essay'
            : 'mcq_single';

    const rawLvl = (r[iLvl] || 'thong_hieu').toLowerCase();
    const level: CognitiveLevel =
      rawLvl.includes('nhan')
        ? 'nhan_biet'
        : rawLvl.includes('cao')
          ? 'van_dung_cao'
          : rawLvl.includes('van')
            ? 'van_dung'
            : 'thong_hieu';

    const ans = (r[iAns] || 'A').trim();
    const options =
      qType === 'mcq_single'
        ? [
            { key: 'A' as const, text: r[iA] || '' },
            { key: 'B' as const, text: r[iB] || '' },
            { key: 'C' as const, text: r[iC] || '' },
            { key: 'D' as const, text: r[iD] || '' },
          ]
        : undefined;

    questions.push({
      externalKey: `CSV_${rowIdx + 1}`,
      sourcePlatform: 'csv_table',
      subjectCode,
      gradeLevel,
      chapter: r[iChap] || undefined,
      questionType: qType,
      cognitiveLevel: level,
      stemHtmlOrMd: stem,
      options,
      correctAnswer: ans,
      solutionMd: r[iSol] || undefined,
      points: qType === 'true_false_group' ? 1.0 : qType === 'short_answer' ? 0.5 : 0.25,
      contentHash: computeContentHash(stem, ans),
      warnings: [],
    });
  });

  return buildImportSummary('csv_table', meta.title || 'Đề nhập từ CSV/Excel', subjectCode, gradeLevel, questions);
}

/** Cổng điều phối trung tâm: tự nhận diện nền tảng và chuẩn hóa về tks.library.v2 */
export function normalizeExternalExam(
  rawContent: string,
  options: { fileName?: string; title?: string; subjectCode?: string; gradeLevel?: number } = {}
): NormalizedExamImportResult {
  const platform = detectImportPlatform(rawContent, options.fileName);

  if (platform === 'qti_xml') return parseQtiXmlExam(rawContent, options);
  if (platform === 'csv_table') return parseCsvExamTable(rawContent, options);

  if (platform === 'google_forms') {
    const gf = JSON.parse(rawContent);
    const title = options.title || gf?.info?.title || 'Đề nhập từ Google Forms';
    const questions: NormalizedQuestionV2[] = (gf.items || [])
      .filter((it: any) => it?.questionItem?.question)
      .map((it: any, idx: number) => {
        const q = it.questionItem.question;
        const stem = it.title || `Câu ${idx + 1}`;
        const choices = q?.choiceQuestion?.options || [];
        const correctVal = q?.grading?.correctAnswers?.answers?.[0]?.value || '';
        const keys = ['A', 'B', 'C', 'D'] as const;
        let correctKey = 'A';
        const opts = choices.slice(0, 4).map((c: any, cIdx: number) => {
          if (c.value === correctVal) correctKey = keys[cIdx];
          return { key: keys[cIdx], text: String(c.value || '') };
        });

        return {
          externalKey: it.itemId || `GF_${idx + 1}`,
          sourcePlatform: 'google_forms',
          subjectCode: options.subjectCode || 'TOAN',
          gradeLevel: options.gradeLevel || 12,
          questionType: opts.length >= 2 ? 'mcq_single' : 'short_answer',
          cognitiveLevel: 'thong_hieu',
          stemHtmlOrMd: stem,
          options: opts.length >= 2 ? opts : undefined,
          correctAnswer: opts.length >= 2 ? correctKey : correctVal || 'Tự luận',
          points: opts.length >= 2 ? 0.25 : 0.5,
          contentHash: computeContentHash(stem, opts.length >= 2 ? correctKey : correctVal),
          warnings: [],
        };
      });
    return buildImportSummary('google_forms', title, options.subjectCode || 'TOAN', options.gradeLevel || 12, questions);
  }

  if (platform === 'tks_json_v2') {
    const data = JSON.parse(rawContent);
    const rawList = Array.isArray(data) ? data : data.questions || [];
    const questions: NormalizedQuestionV2[] = rawList.map((q: any, idx: number) => {
      const stem = String(q.stemHtmlOrMd || q.stem || q.content || '');
      const ans = String(q.correctAnswer || q.answer || 'A');
      return {
        externalKey: q.id || `JSON_${idx + 1}`,
        sourcePlatform: 'tks_json_v2',
        subjectCode: q.subjectCode || options.subjectCode || 'TOAN',
        gradeLevel: Number(q.gradeLevel || options.gradeLevel || 12),
        chapter: q.chapter,
        topic: q.topic,
        questionType: q.questionType || 'mcq_single',
        cognitiveLevel: q.cognitiveLevel || 'thong_hieu',
        stemHtmlOrMd: stem,
        options: q.options,
        subItems: q.subItems,
        correctAnswer: ans,
        solutionMd: q.solutionMd || q.solution,
        points: Number(q.points || 0.25),
        contentHash: q.contentHash || computeContentHash(stem, ans),
        warnings: [],
      };
    });
    return buildImportSummary(
      'tks_json_v2',
      options.title || data.title || 'Đề chuẩn TKS JSON v2',
      options.subjectCode || 'TOAN',
      options.gradeLevel || 12,
      questions
    );
  }

  return parseVietnameseExamText(rawContent, options);
}

function buildImportSummary(
  detectedPlatform: SupportedImportPlatform,
  examTitle: string,
  subjectCode: string,
  gradeLevel: number,
  questions: NormalizedQuestionV2[]
): NormalizedExamImportResult {
  return {
    schemaVersion: 'tks.library.v2',
    detectedPlatform,
    examTitle,
    subjectCode,
    gradeLevel,
    questions,
    stats: {
      totalParsed: questions.length,
      mcqCount: questions.filter((q) => q.questionType === 'mcq_single').length,
      trueFalseCount: questions.filter((q) => q.questionType === 'true_false_group').length,
      shortAnswerCount: questions.filter((q) => q.questionType === 'short_answer').length,
      essayCount: questions.filter((q) => q.questionType === 'essay').length,
      warningCount: questions.reduce((acc, q) => acc + q.warnings.length, 0),
    },
  };
}
```

---

## 4. Engine Ma Trận Đề Chuẩn BGD & Trộn Mã Đề (`src/core/moet-matrix-engine.ts`)

Module thuần TypeScript xử lý toàn bộ vòng đời tạo đề từ ma trận: khởi tạo khung ma trận chuẩn 2025–2026 (`12-4-6`), bốc đề tự động từ kho, liệt kê các ô thiếu để AI sinh bù, trộn mã đề độc lập (`101`, `102`, `103`, `104`) và chấm điểm chuẩn quy chế Bộ GD&ĐT (bao gồm thang điểm lũy tiến Phần II: 1 ý đúng = `0.1đ`, 2 ý = `0.25đ`, 3 ý = `0.5đ`, 4 ý = `1.0đ`).

```ts
// src/core/moet-matrix-engine.ts
import type { CognitiveLevel, MoetQuestionType, NormalizedQuestionV2 } from './universal-exam-importer';

export interface MatrixCellSpec {
  cellId: string;
  chapter: string;
  topic?: string;
  questionType: MoetQuestionType;
  cognitiveLevel: CognitiveLevel;
  requiredCount: number;
  pointsPerQuestion: number;
}

export interface MoetMatrixBlueprint {
  id: string;
  title: string;
  subjectCode: string;
  gradeLevel: number;
  durationMinutes: number;
  cells: MatrixCellSpec[];
}

export interface GeneratedExamVariant {
  variantCode: string; // '101', '102', '103', '104'
  questionOrder: Array<{
    questionIndex: number;
    sourceQuestionId: string;
    cellId: string;
    questionType: MoetQuestionType;
    optionPermutation?: Record<'A' | 'B' | 'C' | 'D', 'A' | 'B' | 'C' | 'D'>;
    mappedCorrectAnswer: string;
  }>;
}

/** Khởi tạo khung ma trận chuẩn THPT 2025-2026 (12 MCQ = 3đ, 4 Đ/S = 4đ, 6 TLN = 3đ) */
export function createDefaultThpt2025Matrix(
  subjectCode: string,
  gradeLevel: number,
  chapters: string[]
): MoetMatrixBlueprint {
  const safeChapters = chapters.length > 0 ? chapters : ['Chuyên đề trọng tâm 1', 'Chuyên đề trọng tâm 2'];
  const cells: MatrixCellSpec[] = [];

  // Phần I: 12 câu MCQ (6 Nhận biết + 6 Thông hiểu), 0.25đ/câu = 3.0đ
  for (let i = 0; i < 12; i++) {
    const chapter = safeChapters[i % safeChapters.length];
    const level: CognitiveLevel = i < 6 ? 'nhan_biet' : 'thong_hieu';
    const existing = cells.find(
      (c) => c.chapter === chapter && c.questionType === 'mcq_single' && c.cognitiveLevel === level
    );
    if (existing) existing.requiredCount += 1;
    else {
      cells.push({
        cellId: `cell_p1_${cells.length + 1}`,
        chapter,
        questionType: 'mcq_single',
        cognitiveLevel: level,
        requiredCount: 1,
        pointsPerQuestion: 0.25,
      });
    }
  }

  // Phần II: 4 câu Đúng/Sai (2 Thông hiểu + 2 Vận dụng), 1.0đ/câu = 4.0đ
  for (let i = 0; i < 4; i++) {
    const chapter = safeChapters[i % safeChapters.length];
    const level: CognitiveLevel = i < 2 ? 'thong_hieu' : 'van_dung';
    cells.push({
      cellId: `cell_p2_${i + 1}`,
      chapter,
      questionType: 'true_false_group',
      cognitiveLevel: level,
      requiredCount: 1,
      pointsPerQuestion: 1.0,
    });
  }

  // Phần III: 6 câu Trả lời ngắn (3 Vận dụng + 3 Vận dụng cao), 0.5đ/câu = 3.0đ
  for (let i = 0; i < 6; i++) {
    const chapter = safeChapters[i % safeChapters.length];
    const level: CognitiveLevel = i < 3 ? 'van_dung' : 'van_dung_cao';
    cells.push({
      cellId: `cell_p3_${i + 1}`,
      chapter,
      questionType: 'short_answer',
      cognitiveLevel: level,
      requiredCount: 1,
      pointsPerQuestion: 0.5,
    });
  }

  return {
    id: `matrix_${Date.now()}`,
    title: `Ma trận chuẩn BGD 2025–2026 (${subjectCode} - Lớp ${gradeLevel})`,
    subjectCode,
    gradeLevel,
    durationMinutes: 90,
    cells,
  };
}

/** Bốc câu hỏi từ kho chuẩn khớp từng ô ma trận & trả về các ô còn thiếu */
export function assembleQuestionsFromMatrix(
  matrix: MoetMatrixBlueprint,
  bankQuestions: Array<NormalizedQuestionV2 & { id: string }>,
  excludeHashes: Set<string> = new Set()
): {
  selected: Array<{ cellId: string; question: NormalizedQuestionV2 & { id: string } }>;
  missingCells: Array<{ cell: MatrixCellSpec; missingCount: number }>;
} {
  const usedIds = new Set<string>();
  const usedHashes = new Set<string>(excludeHashes);
  const selected: Array<{ cellId: string; question: NormalizedQuestionV2 & { id: string } }> = [];
  const missingCells: Array<{ cell: MatrixCellSpec; missingCount: number }> = [];

  for (const cell of matrix.cells) {
    const candidates = bankQuestions.filter((q) => {
      if (usedIds.has(q.id) || usedHashes.has(q.contentHash)) return false;
      if (q.subjectCode !== matrix.subjectCode || q.gradeLevel !== matrix.gradeLevel) return false;
      if (q.questionType !== cell.questionType) return false;
      if (q.cognitiveLevel !== cell.cognitiveLevel) return false;
      if (cell.chapter && q.chapter && !q.chapter.toLowerCase().includes(cell.chapter.toLowerCase())) return false;
      return true;
    });

    const picked = candidates.slice(0, cell.requiredCount);
    for (const item of picked) {
      usedIds.add(item.id);
      usedHashes.add(item.contentHash);
      selected.push({ cellId: cell.cellId, question: item });
    }

    if (picked.length < cell.requiredCount) {
      missingCells.push({ cell, missingCount: cell.requiredCount - picked.length });
    }
  }

  return { selected, missingCells };
}

/** Sinh N mã đề bảo toàn thứ tự Phần I -> Phần II -> Phần III */
export function generateShuffledExamVariants(
  selectedItems: Array<{ cellId: string; question: NormalizedQuestionV2 & { id: string } }>,
  variantCount = 4
): GeneratedExamVariant[] {
  const sectionOrder: MoetQuestionType[] = ['mcq_single', 'true_false_group', 'short_answer', 'essay'];
  const variants: GeneratedExamVariant[] = [];

  for (let v = 0; v < variantCount; v++) {
    const variantCode = String(101 + v);
    let randState = (v + 1) * 7919;
    const nextRand = () => {
      randState = (randState * 1664525 + 1013904223) % 4294967296;
      return randState / 4294967296;
    };

    const orderedQuestions: GeneratedExamVariant['questionOrder'] = [];
    let runningIndex = 1;

    for (const qType of sectionOrder) {
      const group = [...selectedItems.filter((it) => it.question.questionType === qType)];
      for (let i = group.length - 1; i > 0; i--) {
        const j = Math.floor(nextRand() * (i + 1));
        [group[i], group[j]] = [group[j], group[i]];
      }

      for (const item of group) {
        if (qType === 'mcq_single') {
          const keys = ['A', 'B', 'C', 'D'] as const;
          const shuffledKeys = [...keys];
          for (let i = 3; i > 0; i--) {
            const j = Math.floor(nextRand() * (i + 1));
            [shuffledKeys[i], shuffledKeys[j]] = [shuffledKeys[j], shuffledKeys[i]];
          }
          const perm = {
            A: shuffledKeys[0],
            B: shuffledKeys[1],
            C: shuffledKeys[2],
            D: shuffledKeys[3],
          };
          const origAns = (item.question.correctAnswer.toUpperCase() as 'A' | 'B' | 'C' | 'D') || 'A';
          const newAns =
            (Object.keys(perm) as Array<'A' | 'B' | 'C' | 'D'>).find((k) => perm[k] === origAns) || 'A';

          orderedQuestions.push({
            questionIndex: runningIndex++,
            sourceQuestionId: item.question.id,
            cellId: item.cellId,
            questionType: qType,
            optionPermutation: perm,
            mappedCorrectAnswer: newAns,
          });
        } else {
          orderedQuestions.push({
            questionIndex: runningIndex++,
            sourceQuestionId: item.question.id,
            cellId: item.cellId,
            questionType: qType,
            mappedCorrectAnswer: item.question.correctAnswer,
          });
        }
      }
    }

    variants.push({ variantCode, questionOrder: orderedQuestions });
  }

  return variants;
}

/** Tính điểm 1 câu chuẩn quy chế thi THPT 2025 Bộ GD&ĐT */
export function scoreMoetQuestion(
  questionType: MoetQuestionType,
  correctAnswer: string,
  studentAnswer: string,
  maxPoints: number
): number {
  const cleanStudent = (studentAnswer || '').trim().toUpperCase();
  const cleanCorrect = (correctAnswer || '').trim().toUpperCase();
  if (!cleanStudent) return 0;

  if (questionType === 'mcq_single') {
    return cleanStudent === cleanCorrect ? maxPoints : 0;
  }

  if (questionType === 'true_false_group') {
    const sFlags = cleanStudent.replace(/[^ĐS]/g, '').split('');
    const cFlags = cleanCorrect.replace(/[^ĐS]/g, '').split('');
    let matched = 0;
    for (let i = 0; i < 4; i++) {
      if (sFlags[i] && sFlags[i] === cFlags[i]) matched++;
    }
    const ladder = [0, 0.1, 0.25, 0.5, 1.0];
    return Number(((ladder[matched] ?? 0) * maxPoints).toFixed(2));
  }

  if (questionType === 'short_answer') {
    const normS = cleanStudent.replace(',', '.').replace(/\s+/g, '');
    const normC = cleanCorrect.replace(',', '.').replace(/\s+/g, '');
    return normS === normC ? maxPoints : 0;
  }

  return 0;
}
```

---

## 5. Đặc Tả API Backend Đồng Bộ Worker & Express (`src/worker.ts` & `server.ts`)

Mọi route mutation dưới đây đều phải đi qua `requireMutationAuth` và tuân thủ `wrapUntrustedBlock` trong `src/core/ai-security.ts` khi gọi Gemini:

| Method & Endpoint | Quyền truy cập | Payload / Tham số | Chức năng xử lý |
|---|---|---|---|
| `POST /api/cf/library/preview-import` | Teacher / Admin | `{ rawContent, fileName, title, subjectCode, gradeLevel }` | Gọi `normalizeExternalExam()`, đối chiếu `contentHash` trong D1 để gắn nhãn câu mới vs câu đã tồn tại, trả về danh sách câu chuẩn hóa + cảnh báo. |
| `POST /api/cf/library/commit-import` | Teacher / Admin | `{ importResult, duplicatePolicy: 'skip' \| 'overwrite' }` | Ghi transaction vào `library_import_batches`, `questions`, `exams`, `exam_question_links`, và `external_question_sources`. |
| `GET /api/exam-studio/matrices` | Teacher / Admin | `?subjectCode=...&gradeLevel=...` | Lấy danh sách ma trận của giáo viên và ma trận mẫu công khai. |
| `POST /api/exam-studio/matrix/build-and-publish` | Teacher / Admin | `{ matrix, autoFillFromBank, aiGenerateMissing, variantCount, publishOnlineConfig }` | Lưu ma trận vào `exam_matrices`, bốc đề từ D1, gọi Gemini sinh câu bù `missingCells`, chạy `generateShuffledExamVariants()`, lưu `tks_exam_templates` và tạo phòng thi `tks_exam_assignments` kèm `access_code` 6 ký tự. |
| `GET /api/exam-studio/room/:accessCode` | Public / Authenticated | `:accessCode` | Trả về đề thi online đã trộn theo `variantCode` (ẩn hoàn toàn `mappedCorrectAnswer` cho đến khi nộp bài). |
| `POST /api/exam-studio/room/:accessCode/submit` | Student / Guest Roster | `{ studentInfo, variantCode, answers, tabSwitchCount, offlineIdempotencyKey }` | Chấm tự động bằng `scoreMoetQuestion()`, lưu vào `tks_exam_submissions`, đồng thời cập nhật `attempt_count` để kích hoạt AI Solver chạy ngầm giải chi tiết các câu khó của đề. |
| `GET /api/exam-studio/assignments/:code/matrix-analytics` | Teacher / Admin | `:code` | Tổng hợp điểm phổ điểm lớp + tỷ lệ đúng theo từng ô `cellId` của ma trận đề. |

---

## 6. Thiết Kế Giao Diện & Component Frontend Trọng Tâm

### 6.1. `UniversalExamImporterModal.tsx` (Trình Nhập Đề Đa Nền Tảng)
- **Khu vực thả file & dán nội dung:**
  - Hỗ trợ kéo-thả `.docx` (dùng `mammoth` trên client chuyển sang HTML nhẹ giữ nguyên thẻ `<u>` gạch chân đáp án của Azota/Word), `.xml` (Moodle/Canvas QTI), `.csv`, `.json` hoặc dán trực tiếp từ clipboard.
  - Badge tự động hiển thị nền tảng nhận diện được (`Azota / Word`, `QTI XML`, `Google Forms`, `CSV`, `JSON v2`).
- **Bảng xem trước 2 cột & Sửa lỗi nhanh:**
  - Cột trái: Danh sách câu hỏi đã bóc tách, gắn nhãn màu theo phần (`Phần I: MCQ`, `Phần II: Đúng/Sai`, `Phần III: Trả lời ngắn`, `Phần IV: Tự luận`) và trạng thái trùng lặp (`Mới` / `Đã có trong kho`).
  - Cột phải: Khung preview công thức `KaTeX` trực quan, cho phép giáo viên bấm chọn lại đáp án đúng, gán *Chương/Chuyên đề* và *Mức độ nhận thức* hàng loạt trước khi bấm **"Lưu vào Kho Chuẩn"**.

### 6.2. `MoetMatrixExamBuilder.tsx` (Xưởng Dựng Ma Trận & Giao Thi Online)
- **Bước 1 — Thiết kế Ma trận:** Chọn nhanh mẫu *Đề chuẩn THPT 2025 (12-4-6)*, *Kiểm tra 45 phút*, hoặc *15 phút*. Thanh trạng thái tự động kiểm tra tổng điểm phải bằng `10.0` và hiển thị biểu đồ tỷ lệ `Nhận biết / Thông hiểu / Vận dụng`.
- **Bước 2 — Lấp đầy câu hỏi:**
  - Nút **"1-Click Bốc từ Kho + AI Sinh Bù"**: Bốc các câu sẵn có từ kho 2.067 đề + đề giáo viên vừa import; những ô còn thiếu được AI sinh mới bám sát chuyên đề.
  - Cho phép đổi từng câu (Swap từ kho) hoặc bấm **Remix** để biến đổi số liệu.
- **Bước 3 — Xuất bản & Giao thi online trực tiếp trên `thuvien.toankhaisang.app`:**
  - Tạo đồng thời **4 mã đề (101, 102, 103, 104)** để in PDF/Word phát trên lớp và **1 phòng thi online** (`https://thuvien.toankhaisang.app/?exam=ABC123` + mã QR lớn chiếu lên màn hình).
  - Bảng theo dõi phòng thi realtime: Hiển thị số học sinh đang làm, số lần rời tab, điểm trung bình và nút **"Tạo đề ôn tập bổ trợ từ các câu lớp sai nhiều nhất"**.

---

## 7. Nâng Cấp Biên Soạn Giáo Án 5512 Liên Thông Học Liệu

Nâng cấp `LessonPlan5512Panel.tsx` để giáo án không chỉ là văn bản tĩnh mà là **bài giảng tương tác trực tiếp trên lớp**:

1. **Chuẩn hóa cấu trúc Công văn 5512 theo 3 bộ sách (`KNTT`, `CTST`, `Cánh Diều`):**
   - Sinh đầy đủ 4 hoạt động: *1. Mở đầu/Khởi động → 2. Hình thành kiến thức mới → 3. Luyện tập → 4. Vận dụng*, chia rõ cột *Hoạt động của GV & HS* và *Sản phẩm dự kiến*.
2. **Nhúng học liệu trực quan vào Hoạt động 2 (Hình thành kiến thức):**
   - Tích hợp nút **"Chèn đồ thị 2D (Mafs)"** và **"Chèn hình không gian 3D (Three.js)"** ngay trong trình soạn giáo án để giáo viên trình chiếu xoay 3D trực tiếp khi giảng bài.
3. **Gắn bộ câu hỏi luyện tập cuối tiết (Hoạt động 3 & 4):**
   - Giáo viên chọn 5–10 câu hỏi từ kho chuẩn (hoặc từ đề vừa import) gắn vào trường `quick_quiz_exam_id` của giáo án.
   - Khi dạy xong lý thuyết, giáo viên bật chế độ **"Trình chiếu Quiz củng cố 5 phút"** → Hệ thống hiển thị mã QR dẫn tới `https://thuvien.toankhaisang.app/?exam=<quickQuizCode>` để học sinh làm bài ngay trên điện thoại và thống kê kết quả tức thì.
4. **Xuất file Word `.doc` / Google Docs & Chia sẻ tổ chuyên môn:**
   - Xuất đúng chuẩn thể thức giáo án hành chính Việt Nam hoặc tạo link chia sẻ (`?share=<slug>`) để đồng nghiệp trong tổ bộ môn nhân bản.

---

## 8. Checklist Triển Khai & Kiểm Thử Production

```bash
# Bước 1: Áp dụng schema mở rộng lên Cloudflare D1 Remote
npx wrangler d1 execute thuvientks-db --remote --file=./schema.sql

# Bước 2: Kiểm tra TypeScript & ESLint Firestore Rules
npm run lint
npx eslint firestore.rules

# Bước 3: Build SPA & Triển khai lên Cloudflare Workers (thuvien.toankhaisang.app)
npm run build
npm run deploy
```

### Danh mục nghiệm thu trước khi mở cho toàn trường/giáo viên:
- [ ] Đăng nhập Google trên `https://thuvien.toankhaisang.app` thành công, không lỗi CORS hoặc Firebase domain.
- [ ] Import thử 1 file đề Word/Azota có đủ 3 phần (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn), 1 file QTI XML và 1 file CSV: kiểm tra hiển thị LaTeX `KaTeX` và chống trùng lặp `contentHash`.
- [ ] Tạo 1 ma trận đề 12-4-6, bốc đề + sinh bù AI, xuất bản ra mã phòng thi 6 ký tự và mở thử link `https://thuvien.toankhaisang.app/?exam=<code_6_ky_tu>` trên điện thoại ở chế độ ẩn danh.
- [ ] Nộp bài thi thử nghiệm, kiểm tra điểm Phần II tính đúng thang lũy tiến (`0.1 / 0.25 / 0.5 / 1.0`) và hiển thị phân tích lỗ hổng theo từng hàng ma trận.
- [ ] Tạo 1 giáo án 5512 có nhúng hình 3D và bộ Quiz cuối tiết, xuất thành công ra file Word `.doc`.