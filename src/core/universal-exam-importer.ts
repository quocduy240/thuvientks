/**
 * @tks/core/universal-exam-importer
 * 100% Pure TypeScript (Zero Node/DOM/React dependencies — Cloudflare Workers & Browser safe).
 * Implements schema `tks.library.v2` for Azota DOCX markup, Word markup, QTI 1.2/2.1 XML,
 * Google Forms JSON, CSV/TSV tables, and TKS JSON v2 with FNV-1a deduplication.
 */

export type SupportedImportPlatform =
  | "azota_docx"
  | "word_markup"
  | "qti_xml"
  | "google_forms"
  | "csv_table"
  | "tks_json_v2";

export type MoetQuestionType = "mcq" | "true_false" | "short_answer" | "essay";

export type CognitiveLevel = "NB" | "TH" | "VD" | "VDC";

export interface NormalizedOption {
  id: string;
  text: string;
  isCorrect?: boolean;
}

export interface NormalizedSubStatement {
  id: "a" | "b" | "c" | "d";
  text: string;
  isCorrect: boolean;
}

export interface NormalizedQuestionV2 {
  uid: string;
  orderIndex: number;
  questionType: MoetQuestionType;
  stem: string;
  options?: NormalizedOption[];
  statements?: NormalizedSubStatement[];
  correctAnswer: string;
  solutionMarkdown?: string;
  grade: string;
  subject: string;
  chapter: string;
  topic: string;
  cognitiveLevel: CognitiveLevel;
  points: number;
  sourcePlatform: SupportedImportPlatform;
  contentHash: string;
}

export interface NormalizedExamImportResult {
  schemaVersion: "tks.library.v2";
  platform: SupportedImportPlatform;
  title: string;
  grade: string;
  subject: string;
  durationMinutes: number;
  questions: NormalizedQuestionV2[];
  warnings: string[];
}

export interface NormalizeExternalExamInput {
  content: string;
  platformHint?: SupportedImportPlatform;
  title?: string;
  grade?: string;
  subject?: string;
  durationMinutes?: number;
}

function decodeBasicHtmlEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

/**
 * Converts mammoth.convertToHtml() output into clean plain text while preserving
 * <u>...</u> tags so underlined Azota answer markers (e.g., <u>A.</u> or <u>A</u>)
 * remain intact without exposing arbitrary HTML to the UI.
 */
export function mammothHtmlToAzotaText(html: string): string {
  if (!html || typeof html !== "string") return "";
  let out = html
    .replace(/\r\n/g, "\n")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<(td|th)[^>]*>/gi, " | ")
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, "^{$1}")
    .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, "_{$1}")
    // Normalize underline tags cleanly and strip attributes
    .replace(/<u\b[^>]*>/gi, "[[U_OPEN]]")
    .replace(/<\/u>/gi, "[[U_CLOSE]]")
    // Also preserve bold/underline style spans as underline hints if text-decoration:underline
    .replace(/<span[^>]*text-decoration\s*:\s*underline[^>]*>([\s\S]*?)<\/span>/gi, "[[U_OPEN]]$1[[U_CLOSE]]")
    .replace(/<[^>]+>/g, " ");

  out = decodeBasicHtmlEntities(out);
  out = out
    .replace(/\[\[U_OPEN\]\]/g, "<u>")
    .replace(/\[\[U_CLOSE\]\]/g, "</u>")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ");

  return out.trim();
}

/**
 * Canonicalizes math stems so minor spacing, LaTeX wrapper, or case differences
 * yield the exact same deduplication hash across Azota/Word/QTI/CSV imports.
 */
export function canonicalizeMathText(raw: string): string {
  return String(raw || "")
    .replace(/<\/?u>/gi, "")
    .replace(/\$\$/g, "")
    .replace(/\$/g, "")
    .replace(/\\left\b/g, "")
    .replace(/\\right\b/g, "")
    .replace(/\\displaystyle\b/g, "")
    .replace(/^(câu|bài)\s*\d+\s*[:.)-]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Pure deterministic 64-bit FNV-1a (two independent 32-bit lanes) returning 16 hex chars.
 */
export function computeContentHash(stem: string, questionType: MoetQuestionType = "mcq"): string {
  const canonical = `${questionType}|${canonicalizeMathText(stem)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function detectImportPlatform(rawContent: string): SupportedImportPlatform {
  const trimmed = String(rawContent || "").trim();
  if (!trimmed) return "word_markup";

  if (
    trimmed.startsWith("<") &&
    (/<questestinterop\b/i.test(trimmed) ||
      /<assessmentItem\b/i.test(trimmed) ||
      /<item\b[^>]*ident=/i.test(trimmed))
  ) {
    return "qti_xml";
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed && !Array.isArray(parsed)) {
        if (parsed.schemaVersion === "tks.library.v2") return "tks_json_v2";
        if (parsed.formId || parsed.responderUri || (Array.isArray(parsed.items) && parsed.info)) {
          return "google_forms";
        }
      }
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0]?.stem === "string") {
        return "tks_json_v2";
      }
    } catch {
      // fall through to text heuristics
    }
  }

  const firstLine = trimmed.split(/\r?\n/)[0] || "";
  if (
    (/^(type|loại|questiontype|stem|câu hỏi)\s*[,;\t|]/i.test(firstLine) &&
      trimmed.split(/\r?\n/).length >= 2) ||
    (/^"[^"]+",\s*"[^"]+"/.test(firstLine) && trimmed.split(/\r?\n/).length >= 2)
  ) {
    return "csv_table";
  }

  if (
    /<u>\s*[A-D]\s*\.?\s*<\/u>/i.test(trimmed) ||
    /<u>[^<]*\b[A-D]\./i.test(trimmed) ||
    /\[HẾT\]|BẢNG ĐÁP ÁN|ĐÁP ÁN CHI TIẾT/i.test(trimmed)
  ) {
    return "azota_docx";
  }

  return "word_markup";
}

function inferCognitiveLevel(text: string): CognitiveLevel {
  const upper = text.toUpperCase();
  if (/\[VDC\]|\(VDC\)|VẬN DỤNG CAO/i.test(upper)) return "VDC";
  if (/\[VD\]|\(VD\)|VẬN DỤNG/i.test(upper)) return "VD";
  if (/\[TH\]|\(TH\)|THÔNG HIỂU/i.test(upper)) return "TH";
  if (/\[NB\]|\(NB\)|NHẬN BIẾT/i.test(upper)) return "NB";
  if (/chứng minh|tìm tất cả giá trị|cực trị|tối ưu|tham số\s*m/i.test(text)) return "VD";
  if (/tìm\s*(m|giá trị|tổng|tích)|biết rằng|thỏa mãn/i.test(text)) return "TH";
  return "NB";
}

function defaultPointsForType(questionType: MoetQuestionType): number {
  switch (questionType) {
    case "mcq":
      return 0.25;
    case "true_false":
      return 1.0;
    case "short_answer":
      return 0.5;
    case "essay":
      return 1.0;
  }
}

function stripDifficultyTags(raw: string): string {
  return raw
    .replace(/^\s*\[(NB|TH|VD|VDC)\]\s*/i, "")
    .replace(/^\s*\((NB|TH|VD|VDC)\)\s*/i, "")
    .trim();
}

function parseAnswerKeySection(rawSection: string): {
  mcqAndShort: Map<number, string>;
  trueFalse: Map<number, string>;
} {
  const mcqAndShort = new Map<number, string>();
  const trueFalse = new Map<number, string>();

  // Match patterns like: "1.A 2.B", "Câu 1: A", "1 - 12,5", "Câu 13: Đ-S-Đ-S"
  const clean = rawSection.replace(/<\/?u>/gi, " ").replace(/\r/g, "\n");

  // Line-by-line or token-by-token
  const tfMatches = clean.matchAll(/(?:câu\s*)?(\d+)\s*[:.\-]\s*([ĐDTF]\s*[-–,;|\s]\s*[ĐDTF]\s*[-–,;|\s]\s*[ĐDTF]\s*[-–,;|\s]\s*[ĐDTF])/gi);
  for (const m of tfMatches) {
    const qNum = Number(m[1]);
    const tokens = m[2]
      .toUpperCase()
      .replace(/[T]/g, "Đ")
      .replace(/[F]/g, "S")
      .replace(/[D]/g, "Đ")
      .match(/[ĐS]/g);
    if (tokens && tokens.length === 4) {
      trueFalse.set(qNum, tokens.join("-"));
    }
  }

  const pairMatches = clean.matchAll(/(?:câu\s*)?(\d+)\s*(?:[:.\-]\s*|\s+)([A-D](?![a-zA-Z0-9])|[-+]?\d+(?:[.,]\d+)?)/gi);
  for (const m of pairMatches) {
    const qNum = Number(m[1]);
    if (trueFalse.has(qNum)) continue;
    const val = m[2].trim();
    if (/^[A-D]$/i.test(val)) {
      mcqAndShort.set(qNum, val.toUpperCase());
    } else {
      mcqAndShort.set(qNum, val.replace(",", "."));
    }
  }

  return { mcqAndShort, trueFalse };
}

function normalizeTrueFalseKey(raw: string): string {
  const tokens = String(raw || "")
    .toUpperCase()
    .replace(/TRUE/g, "Đ")
    .replace(/FALSE/g, "S")
    .replace(/[TD]/g, "Đ")
    .replace(/[F]/g, "S")
    .match(/[ĐS]/g);
  if (tokens && tokens.length === 4) return tokens.join("-");
  return "Đ-S-Đ-S";
}

export function parseVietnameseExamText(
  rawText: string,
  meta?: {
    platform?: SupportedImportPlatform;
    title?: string;
    grade?: string;
    subject?: string;
    durationMinutes?: number;
  },
): NormalizedExamImportResult {
  const warnings: string[] = [];
  const platform: SupportedImportPlatform = meta?.platform || detectImportPlatform(rawText);
  const grade = meta?.grade?.trim() || "12";
  const subject = meta?.subject?.trim() || "Toán học";
  const durationMinutes = Number(meta?.durationMinutes) > 0 ? Number(meta?.durationMinutes) : 90;

  let text = String(rawText || "").replace(/\r\n/g, "\n").trim();
  let title = meta?.title?.trim() || "Đề kiểm tra nhập từ tài liệu";

  // Extract trailing answer key section if present
  let answerSection = "";
  const keySplit = text.search(/\n\s*(?:BẢNG ĐÁP ÁN|ĐÁP ÁN(?:\s+CHI TIẾT)?|---+\s*ĐÁP ÁN)\b/i);
  if (keySplit >= 0) {
    answerSection = text.slice(keySplit);
    text = text.slice(0, keySplit).trim();
  }
  const parsedKeyBank = parseAnswerKeySection(answerSection);

  // Extract first line as title if it doesn't start with Câu/PHẦN
  const lines = text.split("\n");
  if (lines.length > 1 && !/^(PHẦN|Câu|Bài)\b/i.test(lines[0].trim()) && lines[0].trim().length <= 140) {
    if (!meta?.title?.trim()) {
      title = lines[0].replace(/<\/?u>/gi, "").trim();
    }
  }

  // Track active PHẦN across the document
  let currentPart: 1 | 2 | 3 | 4 = 1;
  const questionBlocks: Array<{
    part: 1 | 2 | 3 | 4;
    qNumber: number;
    chapterHint: string;
    rawBlock: string;
  }> = [];

  let activeChapter = "Tổng hợp";
  let currentBlock: { part: 1 | 2 | 3 | 4; qNumber: number; chapterHint: string; lines: string[] } | null = null;

  for (const rawLine of lines) {
    const cleanLine = rawLine.replace(/<\/?u>/gi, "").trim();

    if (/^PHẦN\s+(I|1)\b/i.test(cleanLine)) {
      if (currentBlock) {
        questionBlocks.push({ ...currentBlock, rawBlock: currentBlock.lines.join("\n").trim() });
        currentBlock = null;
      }
      currentPart = 1;
      continue;
    }
    if (/^PHẦN\s+(II|2)\b/i.test(cleanLine)) {
      if (currentBlock) {
        questionBlocks.push({ ...currentBlock, rawBlock: currentBlock.lines.join("\n").trim() });
        currentBlock = null;
      }
      currentPart = 2;
      continue;
    }
    if (/^PHẦN\s+(III|3)\b/i.test(cleanLine)) {
      if (currentBlock) {
        questionBlocks.push({ ...currentBlock, rawBlock: currentBlock.lines.join("\n").trim() });
        currentBlock = null;
      }
      currentPart = 3;
      continue;
    }
    if (/^PHẦN\s+(IV|4)\b/i.test(cleanLine)) {
      if (currentBlock) {
        questionBlocks.push({ ...currentBlock, rawBlock: currentBlock.lines.join("\n").trim() });
        currentBlock = null;
      }
      currentPart = 4;
      continue;
    }
    if (/^(?:Chủ đề|Chương)\s*[:.-]/i.test(cleanLine)) {
      activeChapter = cleanLine.replace(/^(?:Chủ đề|Chương)\s*[:.-]\s*/i, "").trim() || activeChapter;
      continue;
    }

    const qMatch = cleanLine.match(/^(?:Câu|Bài)\s*(\d+)\s*[:.)\-]?\s*(.*)$/i);
    if (qMatch) {
      if (currentBlock) {
        questionBlocks.push({ ...currentBlock, rawBlock: currentBlock.lines.join("\n").trim() });
      }
      const qNumber = Number(qMatch[1]) || questionBlocks.length + 1;
      const strippedRaw = rawLine.replace(/^\s*(?:<u>)?\s*(?:Câu|Bài)\s*\d+\s*[:.)\-]?\s*/i, "");
      currentBlock = {
        part: currentPart,
        qNumber,
        chapterHint: activeChapter,
        lines: [strippedRaw],
      };
      continue;
    }

    if (currentBlock) {
      currentBlock.lines.push(rawLine);
    }
  }
  if (currentBlock) {
    questionBlocks.push({ ...currentBlock, rawBlock: currentBlock.lines.join("\n").trim() });
  }

  if (questionBlocks.length === 0) {
    warnings.push("Không nhận diện được tiền tố 'Câu 1:', 'Câu 2:' trong văn bản đầu vào.");
  }

  const questions: NormalizedQuestionV2[] = [];

  questionBlocks.forEach((blk, idx) => {
    let body = blk.rawBlock;
    let solutionMarkdown: string | undefined;

    // Split optional Lời giải / Hướng dẫn
    const solMatch = body.search(/\n\s*(?:Lời giải|Hướng dẫn(?:\s+giải)?|Giải)\s*[:.]/i);
    if (solMatch >= 0) {
      solutionMarkdown = body
        .slice(solMatch)
        .replace(/^\s*(?:Lời giải|Hướng dẫn(?:\s+giải)?|Giải)\s*[:.]\s*/i, "")
        .replace(/<\/?u>/gi, "")
        .trim();
      body = body.slice(0, solMatch).trim();
    }

    // Extract inline answer marker if present
    let inlineAnswer = "";
    const ansInlineMatch = body.match(/\n\s*(?:Đáp án|ĐA|Key)\s*[:.]\s*([^\n]+)/i);
    if (ansInlineMatch) {
      inlineAnswer = ansInlineMatch[1].replace(/<\/?u>/gi, "").trim();
      body = body.slice(0, ansInlineMatch.index).trim();
    }

    const cognitiveLevel = inferCognitiveLevel(body);

    // Check if true/false statements (a), b), c), d))
    const tfStatementRegex = /(?:^|\n|\s)(\*)?(?:<u>)?([a-d])(?:\)|\.|\s*<\/u>\s*[).]?)\s+([\s\S]*?)(?=(?:\n\s*(?:\*)?(?:<u>)?[b-d](?:\)|\.|\s*<\/u>))|$)/gi;
    const hasMcqOptions = /(?:^|\n|\s)(\*)?(?:<u>)?([A-D])(?:\.|<\/u>\s*\.|\))\s+/m.test(body);

    // True/False if PHẦN II or has a) ... d) statements without A. B. C. D.
    const tfMatches = Array.from(body.matchAll(/(?:^|\n)\s*(\*)?(?:<u>)?([a-d])(?:\)|\.|\s*<\/u>[).]?)\s+([^\n]+)/gi));
    if (blk.part === 2 || (!hasMcqOptions && tfMatches.length >= 2)) {
      const firstStmtIdx = tfMatches[0]?.index ?? body.length;
      const stem = stripDifficultyTags(body.slice(0, firstStmtIdx).replace(/<\/?u>/gi, "").trim());
      const letters: Array<"a" | "b" | "c" | "d"> = ["a", "b", "c", "d"];
      const parsedKey =
        parsedKeyBank.trueFalse.get(blk.qNumber) ||
        (inlineAnswer ? normalizeTrueFalseKey(inlineAnswer) : "");
      const keyTokens = parsedKey ? parsedKey.split("-") : [];

      const statements: NormalizedSubStatement[] = letters.map((letter, sIdx) => {
        const found = tfMatches.find((m) => m[2].toLowerCase() === letter);
        const rawStmt = found ? found[3] : `Mệnh đề ${letter})`;
        const isStarredOrUnderlined = Boolean(found && (found[1] === "*" || /<u>/i.test(found[0])));
        const isTrueFromKey = keyTokens[sIdx] === "Đ";
        const isCorrect = keyTokens.length === 4 ? isTrueFromKey : isStarredOrUnderlined;
        return {
          id: letter,
          text: rawStmt.replace(/<\/?u>/gi, "").trim(),
          isCorrect,
        };
      });

      const correctAnswer = statements.map((s) => (s.isCorrect ? "Đ" : "S")).join("-");
      questions.push({
        uid: `imp_${idx + 1}_${computeContentHash(stem, "true_false").slice(0, 8)}`,
        orderIndex: idx + 1,
        questionType: "true_false",
        stem: stem || `Câu ${blk.qNumber}`,
        statements,
        correctAnswer,
        solutionMarkdown,
        grade,
        subject,
        chapter: blk.chapterHint,
        topic: blk.chapterHint,
        cognitiveLevel,
        points: defaultPointsForType("true_false"),
        sourcePlatform: platform,
        contentHash: computeContentHash(stem || `tf_${idx}`, "true_false"),
      });
      return;
    }

    // MCQ if A. B. C. D. present
    if (hasMcqOptions) {
      // Split inline or multiline options A. ... B. ... C. ... D. ...
      const optPattern = /(?:^|\n|\s{2,}|\t)(\*?)(?:<u>)?([A-D])(?:\.|<\/u>\s*\.?|\))\s*(?:<\/u>)?\s*/g;
      const optMatches = Array.from(body.matchAll(optPattern));

      if (optMatches.length >= 2) {
        const stemRaw = body.slice(0, optMatches[0].index ?? 0);
        const stem = stripDifficultyTags(stemRaw.replace(/<\/?u>/gi, "").trim());
        const options: NormalizedOption[] = [];
        let detectedCorrect = "";

        for (let i = 0; i < optMatches.length; i++) {
          const cur = optMatches[i];
          const next = optMatches[i + 1];
          const startPos = (cur.index ?? 0) + cur[0].length;
          const endPos = next?.index ?? body.length;
          const rawOptBody = body.slice(startPos, endPos);
          const optId = cur[2].toUpperCase();
          const hasUnderlineOrStar =
            cur[1] === "*" ||
            /<u>/i.test(cur[0]) ||
            /^\s*<u>/i.test(rawOptBody) ||
            /<u>[^<]{1,40}<\/u>/i.test(rawOptBody);

          if (hasUnderlineOrStar && !detectedCorrect) {
            detectedCorrect = optId;
          }

          options.push({
            id: optId,
            text: rawOptBody.replace(/<\/?u>/gi, "").trim(),
          });
        }

        const keyAnswer =
          parsedKeyBank.mcqAndShort.get(blk.qNumber) ||
          (/^[A-D]$/i.test(inlineAnswer) ? inlineAnswer.toUpperCase() : "") ||
          detectedCorrect ||
          "A";

        if (!detectedCorrect && !parsedKeyBank.mcqAndShort.has(blk.qNumber) && !inlineAnswer) {
          warnings.push(`Câu ${blk.qNumber}: Chưa phát hiện gạch chân/đáp án, tạm đặt mặc định A.`);
        }

        const finalOptions = options.map((opt) => ({
          ...opt,
          isCorrect: opt.id === keyAnswer,
        }));

        questions.push({
          uid: `imp_${idx + 1}_${computeContentHash(stem, "mcq").slice(0, 8)}`,
          orderIndex: idx + 1,
          questionType: "mcq",
          stem: stem || `Câu ${blk.qNumber}`,
          options: finalOptions,
          correctAnswer: keyAnswer,
          solutionMarkdown,
          grade,
          subject,
          chapter: blk.chapterHint,
          topic: blk.chapterHint,
          cognitiveLevel,
          points: defaultPointsForType("mcq"),
          sourcePlatform: platform,
          contentHash: computeContentHash(stem || `mcq_${idx}`, "mcq"),
        });
        return;
      }
    }

    // Short Answer vs Essay
    const stem = stripDifficultyTags(body.replace(/<\/?u>/gi, "").trim());
    const answerFromBank = parsedKeyBank.mcqAndShort.get(blk.qNumber) || inlineAnswer;
    const isShortAnswer = blk.part === 3 || Boolean(answerFromBank && answerFromBank.length <= 24);
    const questionType: MoetQuestionType = isShortAnswer ? "short_answer" : blk.part === 4 ? "essay" : "short_answer";
    const correctAnswer = (answerFromBank || (questionType === "short_answer" ? "0" : "")).replace(",", ".");

    questions.push({
      uid: `imp_${idx + 1}_${computeContentHash(stem, questionType).slice(0, 8)}`,
      orderIndex: idx + 1,
      questionType,
      stem: stem || `Câu ${blk.qNumber}`,
      correctAnswer,
      solutionMarkdown,
      grade,
      subject,
      chapter: blk.chapterHint,
      topic: blk.chapterHint,
      cognitiveLevel,
      points: defaultPointsForType(questionType),
      sourcePlatform: platform,
      contentHash: computeContentHash(stem || `sa_${idx}`, questionType),
    });
  });

  return {
    schemaVersion: "tks.library.v2",
    platform,
    title,
    grade,
    subject,
    durationMinutes,
    questions,
    warnings,
  };
}

function stripXmlTags(raw: string): string {
  return decodeBasicHtmlEntities(
    raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function parseQtiXmlExam(
  xml: string,
  meta?: { title?: string; grade?: string; subject?: string; durationMinutes?: number },
): NormalizedExamImportResult {
  const warnings: string[] = [];
  const grade = meta?.grade?.trim() || "12";
  const subject = meta?.subject?.trim() || "Toán học";
  const durationMinutes = Number(meta?.durationMinutes) > 0 ? Number(meta?.durationMinutes) : 90;
  const titleMatch = xml.match(/<(?:assessment|assessmentTest)[^>]*title="([^"]+)"/i);
  const title = meta?.title?.trim() || titleMatch?.[1] || "Đề kiểm tra QTI XML";

  const questions: NormalizedQuestionV2[] = [];

  // QTI 2.1 <assessmentItem>
  const qti2Items = Array.from(xml.matchAll(/<assessmentItem\b[\s\S]*?<\/assessmentItem>/gi));
  if (qti2Items.length > 0) {
    qti2Items.forEach((match, idx) => {
      const block = match[0];
      const itemTitle = block.match(/title="([^"]+)"/i)?.[1] || "";
      const promptMatch =
        block.match(/<prompt[^>]*>([\s\S]*?)<\/prompt>/i) ||
        block.match(/<itemBody[^>]*>([\s\S]*?)<(?:choiceInteraction|textEntryInteraction)/i);
      const stem = stripXmlTags(promptMatch?.[1] || itemTitle || `Câu ${idx + 1}`);

      const correctValues = Array.from(
        block.matchAll(/<correctResponse[^>]*>[\s\S]*?<value[^>]*>([\s\S]*?)<\/value>[\s\S]*?<\/correctResponse>/gi),
      ).map((m) => stripXmlTags(m[1]));
      const correctIdent = correctValues[0] || "";

      const choices = Array.from(block.matchAll(/<simpleChoice\b[^>]*identifier="([^"]+)"[^>]*>([\s\S]*?)<\/simpleChoice>/gi));
      if (choices.length >= 2) {
        const letters = ["A", "B", "C", "D", "E", "F"];
        let mappedCorrect = "A";
        const options: NormalizedOption[] = choices.slice(0, 6).map((c, cIdx) => {
          const letter = letters[cIdx] || String(cIdx + 1);
          const isMatch = c[1] === correctIdent;
          if (isMatch) mappedCorrect = letter;
          return {
            id: letter,
            text: stripXmlTags(c[2]),
            isCorrect: isMatch,
          };
        });
        questions.push({
          uid: `qti_${idx + 1}_${computeContentHash(stem, "mcq").slice(0, 8)}`,
          orderIndex: idx + 1,
          questionType: "mcq",
          stem,
          options,
          correctAnswer: mappedCorrect,
          grade,
          subject,
          chapter: "Tổng hợp",
          topic: "QTI Import",
          cognitiveLevel: inferCognitiveLevel(stem),
          points: 0.25,
          sourcePlatform: "qti_xml",
          contentHash: computeContentHash(stem, "mcq"),
        });
      } else {
        questions.push({
          uid: `qti_${idx + 1}_${computeContentHash(stem, "short_answer").slice(0, 8)}`,
          orderIndex: idx + 1,
          questionType: "short_answer",
          stem,
          correctAnswer: correctIdent || "0",
          grade,
          subject,
          chapter: "Tổng hợp",
          topic: "QTI Import",
          cognitiveLevel: inferCognitiveLevel(stem),
          points: 0.5,
          sourcePlatform: "qti_xml",
          contentHash: computeContentHash(stem, "short_answer"),
        });
      }
    });
  } else {
    // QTI 1.2 <item>
    const qti1Items = Array.from(xml.matchAll(/<item\b[\s\S]*?<\/item>/gi));
    qti1Items.forEach((match, idx) => {
      const block = match[0];
      const stemRaw = block.match(/<presentation[\s\S]*?<mattext[^>]*>([\s\S]*?)<\/mattext>/i)?.[1] || `Câu ${idx + 1}`;
      const stem = stripXmlTags(stemRaw);
      const correctIdent =
        block.match(/<respcondition[\s\S]*?<varequal[^>]*>([\s\S]*?)<\/varequal>/i)?.[1]?.trim() || "";
      const labels = Array.from(
        block.matchAll(/<response_label[^>]*ident="([^"]+)"[^>]*>[\s\S]*?<mattext[^>]*>([\s\S]*?)<\/mattext>[\s\S]*?<\/response_label>/gi),
      );

      if (labels.length >= 2) {
        const letters = ["A", "B", "C", "D"];
        let mappedCorrect = "A";
        const options: NormalizedOption[] = labels.slice(0, 4).map((l, lIdx) => {
          const letter = letters[lIdx] || "A";
          const isMatch = l[1] === correctIdent;
          if (isMatch) mappedCorrect = letter;
          return {
            id: letter,
            text: stripXmlTags(l[2]),
            isCorrect: isMatch,
          };
        });
        questions.push({
          uid: `qti1_${idx + 1}_${computeContentHash(stem, "mcq").slice(0, 8)}`,
          orderIndex: idx + 1,
          questionType: "mcq",
          stem,
          options,
          correctAnswer: mappedCorrect,
          grade,
          subject,
          chapter: "Tổng hợp",
          topic: "QTI Import",
          cognitiveLevel: inferCognitiveLevel(stem),
          points: 0.25,
          sourcePlatform: "qti_xml",
          contentHash: computeContentHash(stem, "mcq"),
        });
      } else {
        questions.push({
          uid: `qti1_${idx + 1}_${computeContentHash(stem, "short_answer").slice(0, 8)}`,
          orderIndex: idx + 1,
          questionType: "short_answer",
          stem,
          correctAnswer: correctIdent || "0",
          grade,
          subject,
          chapter: "Tổng hợp",
          topic: "QTI Import",
          cognitiveLevel: inferCognitiveLevel(stem),
          points: 0.5,
          sourcePlatform: "qti_xml",
          contentHash: computeContentHash(stem, "short_answer"),
        });
      }
    });
  }

  if (questions.length === 0) {
    warnings.push("Không tìm thấy thẻ <assessmentItem> hoặc <item> hợp lệ trong tệp QTI XML.");
  }

  return {
    schemaVersion: "tks.library.v2",
    platform: "qti_xml",
    title,
    grade,
    subject,
    durationMinutes,
    questions,
    warnings,
  };
}

function parseCsvRows(csvText: string): string[][] {
  const firstLine = csvText.split(/\r?\n/)[0] || "";
  const delimiter = firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function parseCsvExamTable(
  csvText: string,
  meta?: { title?: string; grade?: string; subject?: string; durationMinutes?: number },
): NormalizedExamImportResult {
  const warnings: string[] = [];
  const rows = parseCsvRows(csvText);
  const grade = meta?.grade?.trim() || "12";
  const subject = meta?.subject?.trim() || "Toán học";
  const durationMinutes = Number(meta?.durationMinutes) > 0 ? Number(meta?.durationMinutes) : 90;
  const title = meta?.title?.trim() || "Đề thi nhập từ bảng CSV/Excel";

  if (rows.length < 2) {
    return {
      schemaVersion: "tks.library.v2",
      platform: "csv_table",
      title,
      grade,
      subject,
      durationMinutes,
      questions: [],
      warnings: ["Tệp CSV cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu."],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const findCol = (aliases: string[]) => headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const colType = findCol(["type", "loại", "questiontype", "dạng"]);
  const colStem = findCol(["stem", "câu hỏi", "nội dung", "question", "de_bai"]);
  const colA = findCol(["a", "option_a", "đáp án a"]);
  const colB = findCol(["b", "option_b", "đáp án b"]);
  const colC = findCol(["c", "option_c", "đáp án c"]);
  const colD = findCol(["d", "option_d", "đáp án d"]);
  const colAns = findCol(["answer", "correct", "đáp án", "key"]);
  const colSol = findCol(["solution", "lời giải", "hướng dẫn", "explanation"]);
  const colChap = findCol(["chapter", "chương", "chủ đề"]);
  const colLvl = findCol(["level", "cognitive", "mức độ"]);
  const colPts = findCol(["points", "điểm"]);

  const questions: NormalizedQuestionV2[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const stem = (colStem >= 0 ? row[colStem] : row[1] || row[0] || "").trim();
    if (!stem) continue;

    const rawType = (colType >= 0 ? row[colType] : "").toLowerCase();
    const a = colA >= 0 ? row[colA] || "" : "";
    const b = colB >= 0 ? row[colB] || "" : "";
    const c = colC >= 0 ? row[colC] || "" : "";
    const d = colD >= 0 ? row[colD] || "" : "";
    const rawAns = (colAns >= 0 ? row[colAns] : "A").trim();
    const sol = colSol >= 0 ? row[colSol] : undefined;
    const chapter = (colChap >= 0 ? row[colChap] : "") || "Tổng hợp";
    const lvlRaw = (colLvl >= 0 ? row[colLvl] : "").toUpperCase();
    const cognitiveLevel: CognitiveLevel =
      lvlRaw === "VDC" || lvlRaw === "VD" || lvlRaw === "TH" || lvlRaw === "NB"
        ? (lvlRaw as CognitiveLevel)
        : inferCognitiveLevel(stem);

    let questionType: MoetQuestionType = "mcq";
    if (/true|đúng|sai|tf|p2/i.test(rawType)) questionType = "true_false";
    else if (/short|ngắn|tln|p3/i.test(rawType)) questionType = "short_answer";
    else if (/essay|tự luận|tl|p4/i.test(rawType)) questionType = "essay";
    else if (!a && !b && !/^[A-D]$/i.test(rawAns)) questionType = "short_answer";

    const ptsRaw = colPts >= 0 ? Number(row[colPts]) : NaN;
    const points = Number.isFinite(ptsRaw) && ptsRaw > 0 ? ptsRaw : defaultPointsForType(questionType);

    if (questionType === "mcq") {
      const correctLetter = /^[A-D]$/i.test(rawAns) ? rawAns.toUpperCase() : "A";
      questions.push({
        uid: `csv_${r}_${computeContentHash(stem, "mcq").slice(0, 8)}`,
        orderIndex: questions.length + 1,
        questionType: "mcq",
        stem,
        options: [
          { id: "A", text: a || "Phương án A", isCorrect: correctLetter === "A" },
          { id: "B", text: b || "Phương án B", isCorrect: correctLetter === "B" },
          { id: "C", text: c || "Phương án C", isCorrect: correctLetter === "C" },
          { id: "D", text: d || "Phương án D", isCorrect: correctLetter === "D" },
        ],
        correctAnswer: correctLetter,
        solutionMarkdown: sol,
        grade,
        subject,
        chapter,
        topic: chapter,
        cognitiveLevel,
        points,
        sourcePlatform: "csv_table",
        contentHash: computeContentHash(stem, "mcq"),
      });
    } else if (questionType === "true_false") {
      const key = normalizeTrueFalseKey(rawAns);
      const tokens = key.split("-");
      const statements: NormalizedSubStatement[] = [
        { id: "a", text: a || "Mệnh đề a)", isCorrect: tokens[0] === "Đ" },
        { id: "b", text: b || "Mệnh đề b)", isCorrect: tokens[1] === "Đ" },
        { id: "c", text: c || "Mệnh đề c)", isCorrect: tokens[2] === "Đ" },
        { id: "d", text: d || "Mệnh đề d)", isCorrect: tokens[3] === "Đ" },
      ];
      questions.push({
        uid: `csv_${r}_${computeContentHash(stem, "true_false").slice(0, 8)}`,
        orderIndex: questions.length + 1,
        questionType: "true_false",
        stem,
        statements,
        correctAnswer: key,
        solutionMarkdown: sol,
        grade,
        subject,
        chapter,
        topic: chapter,
        cognitiveLevel,
        points,
        sourcePlatform: "csv_table",
        contentHash: computeContentHash(stem, "true_false"),
      });
    } else {
      questions.push({
        uid: `csv_${r}_${computeContentHash(stem, questionType).slice(0, 8)}`,
        orderIndex: questions.length + 1,
        questionType,
        stem,
        correctAnswer: rawAns.replace(",", "."),
        solutionMarkdown: sol,
        grade,
        subject,
        chapter,
        topic: chapter,
        cognitiveLevel,
        points,
        sourcePlatform: "csv_table",
        contentHash: computeContentHash(stem, questionType),
      });
    }
  }

  return {
    schemaVersion: "tks.library.v2",
    platform: "csv_table",
    title,
    grade,
    subject,
    durationMinutes,
    questions,
    warnings,
  };
}

function parseGoogleFormsJson(
  rawJson: Record<string, unknown>,
  meta?: { title?: string; grade?: string; subject?: string; durationMinutes?: number },
): NormalizedExamImportResult {
  const info = (rawJson.info && typeof rawJson.info === "object" ? rawJson.info : {}) as Record<string, unknown>;
  const title = meta?.title?.trim() || String(info.title || "Google Forms Quiz");
  const grade = meta?.grade?.trim() || "12";
  const subject = meta?.subject?.trim() || "Toán học";
  const durationMinutes = Number(meta?.durationMinutes) > 0 ? Number(meta?.durationMinutes) : 45;
  const items = Array.isArray(rawJson.items) ? rawJson.items : [];
  const questions: NormalizedQuestionV2[] = [];

  items.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== "object") return;
    const item = rawItem as Record<string, unknown>;
    const stem = String(item.title || "").trim();
    if (!stem) return;
    const qItem = (item.questionItem && typeof item.questionItem === "object" ? item.questionItem : {}) as Record<string, unknown>;
    const q = (qItem.question && typeof qItem.question === "object" ? qItem.question : {}) as Record<string, unknown>;
    const grading = (q.grading && typeof q.grading === "object" ? q.grading : {}) as Record<string, unknown>;
    const correctList = Array.isArray((grading.correctAnswers as Record<string, unknown> | undefined)?.answers)
      ? ((grading.correctAnswers as Record<string, unknown>).answers as Array<Record<string, unknown>>).map((a) =>
          String(a.value || "").trim(),
        )
      : [];

    const choiceQ = q.choiceQuestion as Record<string, unknown> | undefined;
    if (choiceQ && Array.isArray(choiceQ.options)) {
      const letters = ["A", "B", "C", "D", "E", "F"];
      let correctLetter = "A";
      const options: NormalizedOption[] = choiceQ.options.slice(0, 6).map((opt, oIdx) => {
        const val = String((opt as Record<string, unknown>)?.value || "").trim();
        const isCorrect = correctList.includes(val);
        const letter = letters[oIdx] || String(oIdx + 1);
        if (isCorrect) correctLetter = letter;
        return { id: letter, text: val, isCorrect };
      });
      questions.push({
        uid: `gf_${idx + 1}_${computeContentHash(stem, "mcq").slice(0, 8)}`,
        orderIndex: questions.length + 1,
        questionType: "mcq",
        stem,
        options,
        correctAnswer: correctLetter,
        grade,
        subject,
        chapter: "Tổng hợp",
        topic: "Google Forms",
        cognitiveLevel: inferCognitiveLevel(stem),
        points: Number(grading.pointValue) > 0 ? Number(grading.pointValue) : 0.25,
        sourcePlatform: "google_forms",
        contentHash: computeContentHash(stem, "mcq"),
      });
    } else {
      questions.push({
        uid: `gf_${idx + 1}_${computeContentHash(stem, "short_answer").slice(0, 8)}`,
        orderIndex: questions.length + 1,
        questionType: "short_answer",
        stem,
        correctAnswer: correctList[0] || "0",
        grade,
        subject,
        chapter: "Tổng hợp",
        topic: "Google Forms",
        cognitiveLevel: inferCognitiveLevel(stem),
        points: Number(grading.pointValue) > 0 ? Number(grading.pointValue) : 0.5,
        sourcePlatform: "google_forms",
        contentHash: computeContentHash(stem, "short_answer"),
      });
    }
  });

  return {
    schemaVersion: "tks.library.v2",
    platform: "google_forms",
    title,
    grade,
    subject,
    durationMinutes,
    questions,
    warnings: questions.length === 0 ? ["Không tìm thấy câu hỏi nào trong JSON Google Forms."] : [],
  };
}

function parseTksJsonV2(
  rawJson: unknown,
  meta?: { title?: string; grade?: string; subject?: string; durationMinutes?: number },
): NormalizedExamImportResult {
  const obj = (Array.isArray(rawJson) ? { questions: rawJson } : rawJson) as Record<string, unknown>;
  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  const grade = meta?.grade?.trim() || String(obj.grade || "12");
  const subject = meta?.subject?.trim() || String(obj.subject || "Toán học");
  const title = meta?.title?.trim() || String(obj.title || "Đề thi TKS JSON v2");
  const durationMinutes = Number(meta?.durationMinutes || obj.durationMinutes) || 90;

  const questions: NormalizedQuestionV2[] = rawQuestions
    .map((item, idx): NormalizedQuestionV2 | null => {
      if (!item || typeof item !== "object") return null;
      const q = item as Record<string, unknown>;
      const stem = String(q.stem || q.content || "").trim();
      if (!stem) return null;
      const qTypeRaw = String(q.questionType || "mcq");
      const questionType: MoetQuestionType =
        qTypeRaw === "true_false" || qTypeRaw === "short_answer" || qTypeRaw === "essay"
          ? qTypeRaw
          : "mcq";
      const lvlRaw = String(q.cognitiveLevel || "NB").toUpperCase();
      const cognitiveLevel: CognitiveLevel =
        lvlRaw === "TH" || lvlRaw === "VD" || lvlRaw === "VDC" ? lvlRaw : "NB";

      return {
        uid: String(q.uid || `tks_${idx + 1}_${computeContentHash(stem, questionType).slice(0, 8)}`),
        orderIndex: Number(q.orderIndex) || idx + 1,
        questionType,
        stem,
        options: Array.isArray(q.options) ? (q.options as NormalizedOption[]) : undefined,
        statements: Array.isArray(q.statements) ? (q.statements as NormalizedSubStatement[]) : undefined,
        correctAnswer: String(q.correctAnswer || (questionType === "mcq" ? "A" : "")),
        solutionMarkdown: q.solutionMarkdown ? String(q.solutionMarkdown) : undefined,
        grade: String(q.grade || grade),
        subject: String(q.subject || subject),
        chapter: String(q.chapter || "Tổng hợp"),
        topic: String(q.topic || q.chapter || "Tổng hợp"),
        cognitiveLevel,
        points: Number(q.points) > 0 ? Number(q.points) : defaultPointsForType(questionType),
        sourcePlatform: "tks_json_v2",
        contentHash: computeContentHash(stem, questionType),
      };
    })
    .filter((q): q is NormalizedQuestionV2 => q !== null);

  return {
    schemaVersion: "tks.library.v2",
    platform: "tks_json_v2",
    title,
    grade,
    subject,
    durationMinutes,
    questions,
    warnings: [],
  };
}

export function normalizeExternalExam(input: NormalizeExternalExamInput): NormalizedExamImportResult {
  const platform = input.platformHint || detectImportPlatform(input.content);
  const meta = {
    platform,
    title: input.title,
    grade: input.grade,
    subject: input.subject,
    durationMinutes: input.durationMinutes,
  };

  if (platform === "qti_xml") {
    return parseQtiXmlExam(input.content, meta);
  }
  if (platform === "csv_table") {
    return parseCsvExamTable(input.content, meta);
  }
  if (platform === "google_forms") {
    try {
      const parsed = JSON.parse(input.content) as Record<string, unknown>;
      return parseGoogleFormsJson(parsed, meta);
    } catch {
      return parseVietnameseExamText(input.content, { ...meta, platform: "word_markup" });
    }
  }
  if (platform === "tks_json_v2") {
    try {
      const parsed = JSON.parse(input.content);
      return parseTksJsonV2(parsed, meta);
    } catch {
      return parseVietnameseExamText(input.content, { ...meta, platform: "word_markup" });
    }
  }

  return parseVietnameseExamText(input.content, meta);
}
