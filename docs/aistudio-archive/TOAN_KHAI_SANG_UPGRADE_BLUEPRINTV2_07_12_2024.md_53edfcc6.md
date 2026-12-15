# Kế Hoạch Tổng Thể & Đặc Tả Triển Khai Hoàn Chỉnh Dự Án `Toán Khai Sáng` (`https://thuvien.toankhaisang.app`)

> **Mục đích tài liệu:** Bản kế hoạch triển khai tổng thể (Master Implementation Plan) tích hợp trọn vẹn từ kiến trúc hệ thống, chuẩn hóa dữ liệu đa nền tảng, quy trình **Giáo viên soạn đề theo Ma trận chuẩn Bộ GD&ĐT → Giao thi online 1 chạm → Biên soạn giáo án Công văn 5512**, cho đến **giao diện Full Responsive tối ưu Smartphone** trên domain chính thức `https://thuvien.toankhaisang.app`.

---

## Mục Lục

1. [Tổng Quan Kiến Trúc & Chuẩn Hóa Vận Hành Trên `thuvien.toankhaisang.app`](#1-tổng-quan-kiến-trúc--chuẩn-hóa-vận-hành-trên-thuvientoankhaisangapp)
2. [Lộ Trình Thực Hiện 4 Giai Đoạn (Master Plan)](#2-lộ-trình-thực-hiện-4-giai-đoạn-master-plan)
3. [Giai Đoạn 1: Mở Rộng Cơ Sở Dữ Liệu Cloudflare D1 (`schema.sql`)](#3-giai-đoạn-1-mở-rộng-cơ-sở-dữ-liệu-cloudflare-d1-schemasql)
4. [Giai Đoạn 2: Bộ Chuẩn Hóa & Import Đề Đa Nền Tảng (`tks.library.v2`)](#4-giai-đoạn-2-bộ-chuẩn-hóa--import-đề-đa-nền-tảng-tkslibraryv2)
5. [Giai Đoạn 3: Engine Ma Trận Chuẩn BGD, Trộn Mã Đề & Shared Backend Routes](#5-giai-đoạn-3-engine-ma-trận-chuẩn-bgd-trộn-mã-đề--shared-backend-routes)
6. [Giai Đoạn 4: Hệ Thống Giao Diện Full Responsive & Tối Ưu Smartphone](#6-giai-đoạn-4-hệ-thống-giao-diện-full-responsive--tối-ưu-smartphone)
7. [Kế Hoạch Kiểm Thử, Nghiệm Thu & Triển Khai Production](#7-kế-hoạch-kiểm-thử-nghiệm-thu--triển-khai-production)

---

## 1. Tổng Quan Kiến Trúc & Chuẩn Hóa Vận Hành Trên `thuvien.toankhaisang.app`

### 1.1. Kiến trúc hệ thống mục tiêu
- **Domain Production Chính Thức:** `https://thuvien.toankhaisang.app`
- **Edge Runtime & Storage:** Cloudflare Workers (`src/worker.ts`) + Cloudflare D1 (`thuvientks-db`) + Cloudflare KV + Cloudflare R2 (`thuvientks-r2`) + Cron Trigger `*/15 * * * *` (AI tự giải đề chạy ngầm theo độ phổ biến `popularity_score`).
- **Local Dev / Parity Server:** Express (`server.ts`) dùng chung module xử lý nghiệp vụ thuần Web Standard (`src/core/*` và `src/infrastructure/cloudflare/*`) để bảo đảm hành vi đồng nhất 100%.
- **Auth & Realtime Ecosystem:** Firebase Auth (Google Sign-In + Workspace Scopes) & Firestore (tách PII sang subcollection riêng, audit log bất biến).

### 1.2. Cấu hình bắt buộc khi vận hành trên `thuvien.toankhaisang.app`
1. **CORS & Authorized Domains:**
   - Biến môi trường `ALLOWED_ORIGINS`: `https://thuvien.toankhaisang.app,https://toankhaisang.app`.
   - Thêm `thuvien.toankhaisang.app` vào **Authorized Domains** trong Firebase Authentication.
2. **Deep-Link Điều Hướng Ưu Tiên Tại Root (`src/App.tsx`):**
   - `?exam=<accessCode>` → Mở trực tiếp phòng thi online của giáo viên giao (quét QR vào thi ngay).
   - `?report=<reportId>` → Mở báo cáo học tập cho phụ huynh (`ParentReportViewer`).
   - `?embed=vnedu|eureka|live&tenant=<id>` → Mở giao diện nhúng iframe sạch cho LMS/trường học.
   - `?share=<slug>` → Mở trang xem & 1-click remix giáo án / ma trận đề đồng nghiệp chia sẻ.
   - `#exam-studio` → Mở toàn màn hình Xưởng soạn đề chuẩn BGD & Ma trận đề.
3. **Quy chuẩn UX & Bảo mật:**
   - Mọi mutation API bắt buộc qua `requireMutationAuth`; dữ liệu người dùng đưa vào Gemini AI bắt buộc bọc qua `wrapUntrustedBlock` (`src/core/ai-security.ts`).
   - Không dùng `window.alert()`, `window.confirm()`, `window.open()` (xuất Word/PDF dùng Blob download hoặc hidden iframe).
   - Không hiển thị log kỹ thuật/mã lỗi thô lên giao diện người dùng cuối.

---

## 2. Lộ Trình Thực Hiện 4 Giai Đoạn (Master Plan)

| Giai đoạn | Mục tiêu cốt lõi | Tệp tin trọng tâm | Tiêu chí hoàn thành (DoD) |
|---|---|---|---|
| **Giai đoạn 1** | Nâng cấp Schema D1 & Backend API dùng chung | `schema.sql`, `src/infrastructure/cloudflare/matrixAndImportRoutes.ts` | Bảng `exam_matrices`, `external_question_sources` và các cột mở rộng phòng thi/giáo án chạy ổn định trên D1. |
| **Giai đoạn 2** | Chuẩn hóa Import đề đa nền tảng (`tks.library.v2`) | `src/core/universal-exam-importer.ts`, `src/adapters/universalImportClient.ts`, `src/components/UniversalExamImporterModal.tsx` | Import mượt đề từ Azota/Word, QTI XML, Google Forms, CSV, JSON; chống trùng qua `contentHash`. |
| **Giai đoạn 3** | Dựng Ma trận BGD 12-4-6, trộn mã đề & giao thi online 1 chạm | `src/core/moet-matrix-engine.ts`, `src/adapters/matrixExamClient.ts`, `src/components/MoetMatrixExamBuilder.tsx` | Tạo đề từ ma trận, sinh 4 mã đề (101–104), phát hành link `https://thuvien.toankhaisang.app/?exam=...` + QR. |
| **Giai đoạn 4** | Phòng thi CBT tối ưu Smartphone & Giáo án 5512 liên thông học liệu | `src/components/MobileFirstCbtExamRoom.tsx`, `src/components/LessonPlan5512UpgradePanel.tsx` | Thao tác một tay chuẩn mobile (`thumb-zone`), chấm điểm lũy tiến BGD, soạn giáo án 5512 nhúng 2D/3D + xuất Word `.doc`. |

---

## 3. Giai Đoạn 1: Mở Rộng Cơ Sở Dữ Liệu Cloudflare D1 (`schema.sql`)

Cập nhật đồng thời vào `schema.sql` và `cloudflare/d1/schema.sql`, sau đó chạy `npm run db:init`:

```sql
-- =====================================================================
-- 20. MA TRẬN ĐỀ CHUẨN BỘ GD&ĐT (TÁI SỬ DỤNG THEO NĂM HỌC / TỔ CHUYÊN MÔN)
-- =====================================================================
CREATE TABLE IF NOT EXISTS exam_matrices (
  id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  title TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  grade_level INTEGER NOT NULL,
  exam_type TEXT NOT NULL DEFAULT 'thpt_2025_12_4_6', -- '15p' | '45p' | 'midterm' | 'final' | 'thpt_2025_12_4_6'
  total_points REAL NOT NULL DEFAULT 10.0,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  cells_json TEXT NOT NULL,
  is_public_template INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_exam_matrices_owner
  ON exam_matrices(owner_uid, subject_code, grade_level);

-- =====================================================================
-- 21. ÁNH XẠ NGUỒN IMPORT ĐA NỀN TẢNG (AZOTA/WORD, QTI XML, GOOGLE FORMS, CSV)
-- =====================================================================
CREATE TABLE IF NOT EXISTS external_question_sources (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  source_platform TEXT NOT NULL,
  external_question_key TEXT,
  raw_excerpt TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ext_sources_qid ON external_question_sources(question_id);
CREATE INDEX IF NOT EXISTS idx_ext_sources_platform ON external_question_sources(source_platform, external_question_key);

-- =====================================================================
-- 22. MỞ RỘNG tks_exam_assignments CHO PHÒNG THI ONLINE TRỰC TIẾP
-- =====================================================================
ALTER TABLE tks_exam_assignments ADD COLUMN matrix_id TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN access_code TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN time_limit_minutes INTEGER DEFAULT 90;
ALTER TABLE tks_exam_assignments ADD COLUMN shuffle_mode TEXT DEFAULT 'per_student';
ALTER TABLE tks_exam_assignments ADD COLUMN variants_json TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN anti_cheat_json TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN allow_guest_roster INTEGER DEFAULT 0;
ALTER TABLE tks_exam_assignments ADD COLUMN start_at TEXT;
ALTER TABLE tks_exam_assignments ADD COLUMN end_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tks_assignments_access_code
  ON tks_exam_assignments(access_code);

-- =====================================================================
-- 23. MỞ RỘNG lesson_plans (CÔNG VĂN 5512) GẮN HỌC LIỆU 2D/3D & QUICK QUIZ
-- =====================================================================
ALTER TABLE lesson_plans ADD COLUMN textbook_series TEXT DEFAULT 'kntt';
ALTER TABLE lesson_plans ADD COLUMN interactive_embeds_json TEXT;
ALTER TABLE lesson_plans ADD COLUMN quick_quiz_exam_id TEXT;
```

---

## 4. Giai Đoạn 2: Bộ Chuẩn Hóa & Import Đề Đa Nền Tảng (`tks.library.v2`)

### 4.1. Core Importer (`src/core/universal-exam-importer.ts`)
Chuẩn hóa mọi định dạng đầu vào (**Azota / Word**, **QTI 1.2/2.1 XML**, **Google Forms JSON**, **CSV/Excel**, **TKS JSON v2**) về 4 loại câu hỏi chuẩn Bộ GD&ĐT (`mcq_single`, `true_false_group`, `short_answer`, `essay`) kèm mã băm `contentHash` chống trùng lặp:

```ts
// src/core/universal-exam-importer.ts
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
  correctAnswer: string;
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
      // fallback text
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

## 5. Giai Đoạn 3: Engine Ma Trận Chuẩn BGD, Trộn Mã Đề & Shared Backend Routes

### 5.1. Engine Ma Trận & Chấm Điểm Quy Chế BGD (`src/core/moet-matrix-engine.ts`)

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

export function createDefaultThpt2025Matrix(
  subjectCode: string,
  gradeLevel: number,
  chapters: string[]
): MoetMatrixBlueprint {
  const safeChapters = chapters.length > 0 ? chapters : ['Chuyên đề trọng tâm 1', 'Chuyên đề trọng tâm 2'];
  const cells: MatrixCellSpec[] = [];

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

/** Tính điểm 1 câu chuẩn quy chế THPT 2025 Bộ GD&ĐT (lũy tiến Đúng/Sai: 0.1 / 0.25 / 0.5 / 1.0) */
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

### 5.2. Shared Backend Route Handlers (`src/infrastructure/cloudflare/matrixAndImportRoutes.ts`)
Gắn vào cả `src/worker.ts` và `server.ts` cho các endpoint:
- `POST /api/cf/library/preview-import`
- `POST /api/cf/library/commit-import`
- `POST /api/exam-studio/matrix/build-and-publish`

```ts
// src/infrastructure/cloudflare/matrixAndImportRoutes.ts
import {
  normalizeExternalExam,
  type NormalizedExamImportResult,
} from '../../core/universal-exam-importer';
import {
  assembleQuestionsFromMatrix,
  generateShuffledExamVariants,
  type MoetMatrixBlueprint,
} from '../../core/moet-matrix-engine';

export interface D1LikeDatabase {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = Record<string, unknown>>(): Promise<T | null>;
      all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
      run(): Promise<{ success: boolean }>;
    };
  };
}

function generateRoomCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export async function handlePreviewExternalImport(
  db: D1LikeDatabase,
  body: { rawContent: string; fileName?: string; title?: string; subjectCode?: string; gradeLevel?: number }
): Promise<NormalizedExamImportResult & { duplicateHashes: string[] }> {
  const parsed = normalizeExternalExam(body.rawContent || '', {
    fileName: body.fileName,
    title: body.title,
    subjectCode: body.subjectCode,
    gradeLevel: body.gradeLevel,
  });

  const duplicateHashes: string[] = [];
  for (const q of parsed.questions) {
    const existing = await db
      .prepare('SELECT id FROM questions WHERE content_hash = ? LIMIT 1')
      .bind(q.contentHash)
      .first<{ id: string }>();
    if (existing?.id) duplicateHashes.push(q.contentHash);
  }

  return { ...parsed, duplicateHashes };
}

export async function handleCommitExternalImport(
  db: D1LikeDatabase,
  actorUid: string,
  payload: NormalizedExamImportResult & { skipDuplicates?: boolean }
) {
  const batchId = `batch_${crypto.randomUUID()}`;
  const examId = `exam_${crypto.randomUUID()}`;
  const skipDup = payload.skipDuplicates !== false;

  await db
    .prepare(
      `INSERT INTO library_import_batches (id, source_platform, file_name, total_items, imported_by, created_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))`
    )
    .bind(batchId, payload.detectedPlatform, payload.examTitle, payload.questions.length, actorUid)
    .run();

  await db
    .prepare(
      `INSERT INTO exams (id, title, subject_code, grade_level, duration_minutes, total_questions, created_by, created_at)
       VALUES (?, ?, ?, ?, 90, ?, ?, datetime('now'))`
    )
    .bind(examId, payload.examTitle, payload.subjectCode, payload.gradeLevel, payload.questions.length, actorUid)
    .run();

  let insertedCount = 0;
  let reusedCount = 0;

  for (let i = 0; i < payload.questions.length; i++) {
    const q = payload.questions[i];
    const existing = await db
      .prepare('SELECT id FROM questions WHERE content_hash = ? LIMIT 1')
      .bind(q.contentHash)
      .first<{ id: string }>();

    let finalQuestionId = existing?.id || '';
    if (finalQuestionId && skipDup) {
      reusedCount++;
    } else {
      finalQuestionId = `q_${crypto.randomUUID()}`;
      await db
        .prepare(
          `INSERT INTO questions (
            id, subject_code, grade_level, chapter, topic, question_type, cognitive_level,
            stem_md, options_json, sub_items_json, correct_answer, solution_md, points, content_hash, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .bind(
          finalQuestionId,
          q.subjectCode,
          q.gradeLevel,
          q.chapter || null,
          q.topic || null,
          q.questionType,
          q.cognitiveLevel,
          q.stemHtmlOrMd,
          q.options ? JSON.stringify(q.options) : null,
          q.subItems ? JSON.stringify(q.subItems) : null,
          q.correctAnswer,
          q.solutionMd || null,
          q.points,
          q.contentHash,
          actorUid
        )
        .run();

      await db
        .prepare(
          `INSERT INTO external_question_sources (id, question_id, batch_id, source_platform, external_question_key, raw_excerpt)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(
          `ext_${crypto.randomUUID()}`,
          finalQuestionId,
          batchId,
          q.sourcePlatform,
          q.externalKey || null,
          q.stemHtmlOrMd.slice(0, 160)
        )
        .run();

      insertedCount++;
    }

    await db
      .prepare(
        `INSERT INTO exam_question_links (exam_id, question_id, position_index, points)
         VALUES (?, ?, ?, ?)`
      )
      .bind(examId, finalQuestionId, i + 1, q.points)
      .run();
  }

  return { batchId, examId, insertedCount, reusedCount };
}

export async function handleBuildAndPublishMatrixExam(
  db: D1LikeDatabase,
  actorUid: string,
  input: {
    matrix: MoetMatrixBlueprint;
    variantCount?: number;
    classroomId?: string | null;
    allowGuestRoster?: boolean;
    shuffleMode?: 'none' | 'fixed_variants' | 'per_student';
    antiCheat?: { lockTabSwitch?: boolean; revealAnswersAfterClose?: boolean };
    startAt?: string | null;
    endAt?: string | null;
  }
) {
  const matrixId = input.matrix.id || `matrix_${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT OR REPLACE INTO exam_matrices (id, owner_uid, title, subject_code, grade_level, duration_minutes, cells_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    .bind(
      matrixId,
      actorUid,
      input.matrix.title,
      input.matrix.subjectCode,
      input.matrix.gradeLevel,
      input.matrix.durationMinutes || 90,
      JSON.stringify(input.matrix.cells)
    )
    .run();

  const { results: rows } = await db
    .prepare(
      `SELECT id, subject_code, grade_level, chapter, topic, question_type, cognitive_level,
              stem_md, options_json, sub_items_json, correct_answer, solution_md, points, content_hash
       FROM questions
       WHERE subject_code = ? AND grade_level = ?
       LIMIT 400`
    )
    .bind(input.matrix.subjectCode, input.matrix.gradeLevel)
    .all<Record<string, any>>();

  const bankQuestions = rows.map((r) => ({
    id: String(r.id),
    sourcePlatform: 'tks_json_v2' as const,
    subjectCode: String(r.subject_code),
    gradeLevel: Number(r.grade_level),
    chapter: r.chapter || undefined,
    topic: r.topic || undefined,
    questionType: r.question_type,
    cognitiveLevel: r.cognitive_level,
    stemHtmlOrMd: String(r.stem_md),
    options: r.options_json ? JSON.parse(String(r.options_json)) : undefined,
    subItems: r.sub_items_json ? JSON.parse(String(r.sub_items_json)) : undefined,
    correctAnswer: String(r.correct_answer),
    solutionMd: r.solution_md || undefined,
    points: Number(r.points || 0.25),
    contentHash: String(r.content_hash),
    warnings: [],
  }));

  const { selected, missingCells } = assembleQuestionsFromMatrix(input.matrix, bankQuestions);
  const variants = generateShuffledExamVariants(selected, input.variantCount || 4);

  const assignmentId = `asg_${crypto.randomUUID()}`;
  const accessCode = generateRoomCode(6);

  await db
    .prepare(
      `INSERT INTO tks_exam_assignments (
        id, matrix_id, title, teacher_uid, classroom_id, access_code,
        time_limit_minutes, shuffle_mode, variants_json, anti_cheat_json,
        allow_guest_roster, start_at, end_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    .bind(
      assignmentId,
      matrixId,
      input.matrix.title,
      actorUid,
      input.classroomId || null,
      accessCode,
      input.matrix.durationMinutes || 90,
      input.shuffleMode || 'per_student',
      JSON.stringify(variants),
      JSON.stringify(input.antiCheat || { lockTabSwitch: true, revealAnswersAfterClose: true }),
      input.allowGuestRoster ? 1 : 0,
      input.startAt || null,
      input.endAt || null
    )
    .run();

  return {
    assignmentId,
    matrixId,
    accessCode,
    shareUrl: `https://thuvien.toankhaisang.app/?exam=${accessCode}`,
    selectedCount: selected.length,
    missingCells,
    variantsCount: variants.length,
  };
}
```

---

## 6. Giai Đoạn 4: Hệ Thống Giao Diện Full Responsive & Tối Ưu Smartphone

### 6.1. Quy chuẩn Responsive đa thiết bị (`src/index.css`)
- **Mobile (`< 640px`):** 1 cột, nút chạm tối thiểu `44px × 44px`, thanh điều hướng đáy hỗ trợ `env(safe-area-inset-bottom)`, câu hỏi Đúng/Sai 4 ý hiển thị dạng thẻ dọc dễ bấm, công thức KaTeX cuộn ngang mượt mà không làm tràn khung.
- **Tablet (`640px – 1023px`) & Desktop (`≥ 1024px`):** Bố cục 2 cột song song (Ma trận ↔ Phát hành thi; Câu hỏi CBT ↔ Lưới câu hỏi & Đồng hồ).

```css
/* Quy tắc chuẩn hóa hiển thị toán & cảm ứng cho mọi thiết bị */
.tks-math-scroll {
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
}

.tks-interactive-canvas {
  touch-action: none;
  user-select: none;
}

.tks-mobile-bottom-bar {
  padding-bottom: max(0.75rem, env(safe-area-inset-bottom));
}
```

### 6.2. Danh sách 4 Component Frontend Hoàn Chỉnh Đã Thiết Kế
1. **`src/components/UniversalExamImporterModal.tsx` (`+ src/adapters/universalImportClient.ts`):**
   - Kéo-thả hoặc dán nội dung thô từ `.docx` (Word/Azota), `.xml` (QTI Moodle/Canvas), `.csv`, `.json`.
   - Hiển thị thống kê theo 4 phần chuẩn BGD, cảnh báo thiếu đáp án/trùng `contentHash`, cho phép chỉnh sửa trực tiếp từng câu trước khi lưu vào D1.
2. **`src/components/MoetMatrixExamBuilder.tsx` (`+ src/adapters/matrixExamClient.ts`):**
   - Khởi tạo nhanh ma trận chuẩn 12-4-6 (10 điểm) hoặc tùy chỉnh từng hàng ma trận.
   - Bốc đề tự động từ kho, hiển thị các ô còn thiếu, trộn 4 mã đề (`101–104`) và phát hành phòng thi online kèm mã phòng 6 ký tự, link `https://thuvien.toankhaisang.app/?exam=...` và mã QR SVG trực tiếp.
3. **`src/components/MobileFirstCbtExamRoom.tsx`:**
   - Phòng thi CBT 3 phần responsive: Desktop 2 cột (`72% / 28%`), Smartphone 1 cột + thanh điều hướng đáy `thumb-zone` + bottom-sheet lưới câu hỏi.
   - Tự động lưu bản nháp vào `localStorage`, theo dõi rời tab, hỗ trợ bàn phím ký hiệu toán nhanh (`-`, `,`, `.`, `/`, `√`, `π`, `^`) cho câu trả lời ngắn.
4. **`src/components/LessonPlan5512UpgradePanel.tsx`:**
   - Biên soạn kế hoạch bài dạy chuẩn Công văn 5512 theo 3 bộ sách (`KNTT`, `CTST`, `Cánh diều`) với 4 hoạt động chuẩn.
   - Tích hợp nút mở trình chiếu đồ thị 2D (`Mafs`) / hình không gian 3D (`Three.js`), gắn bộ câu hỏi luyện tập cuối tiết và xuất file Word `.doc` chuẩn thể thức hành chính Việt Nam.

---

## 7. Kế Hoạch Kiểm Thử, Nghiệm Thu & Triển Khai Production

### 7.1. Quy trình lệnh triển khai
```bash
# 1. Áp dụng schema D1 mở rộng lên môi trường remote
npm run db:init

# 2. Kiểm tra chặt kiểu TypeScript & bảo mật Firestore Rules
npm run lint
npx eslint firestore.rules

# 3. Build production SPA & triển khai Cloudflare Worker lên thuvien.toankhaisang.app
npm run build
npm run deploy
```

### 7.2. Danh mục nghiệm thu trước khi bàn giao sử dụng rộng rãi
- [ ] **Xác thực & Domain:** Đăng nhập Google trên `https://thuvien.toankhaisang.app` mượt mà, không lỗi CORS hay domain.
- [ ] **Import Đa Nền Tảng:** Nạp thử 1 file Word/Azota có đủ 3 phần (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn), 1 file QTI XML và 1 file CSV; xác nhận chống trùng `contentHash` hoạt động chính xác.
- [ ] **Soạn Đề Ma Trận & Giao Thi Online:** Tạo ma trận 12-4-6, phát hành ra mã phòng 6 ký tự và mở link `https://thuvien.toankhaisang.app/?exam=<code_6_ky_tu>` trên **smartphone** để làm bài thử nghiệm.
- [ ] **Trải Nghiệm Smartphone & Chấm Điểm BGD:** Kiểm tra cuộn ngang công thức dài, bấm chọn thẻ Đúng/Sai 4 ý bằng một tay, nộp bài và xác nhận điểm Phần II tính đúng thang lũy tiến (`0.1 / 0.25 / 0.5 / 1.0`).
- [ ] **Giáo Án 5512:** Soạn giáo án có nhúng học liệu tương tác + bộ câu hỏi củng cố cuối tiết và xuất thành công file Word `.doc`.