import { buildQrSvgDataUrl } from './qrSvgGenerator';
import type {
  ExamEmbeddedFigure,
  ExamFigureAlign,
  ExamStudioDraftPayload,
  PrintTemplateProfile,
} from '../types/examStudioAndCommerce';

/**
 * Pure TypeScript Exam Pagination, Print Personalization, Word (.doc), SVG Illustration,
 * and Draft Sync Engine — Zero LLM dependencies, strict HTML escaping & safe image validation.
 */

export function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strictly validates that an image URL is a safe local raster/SVG data URL generated
 * by our internal illustration tools or uploaded image file (blocks javascript:, http XSS, etc.).
 */
export function isSafeDataImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length > 4_000_000) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  if (/^data:image\/svg\+xml;charset=utf-8,/i.test(trimmed)) {
    const decoded = safeDecodeUri(trimmed.slice('data:image/svg+xml;charset=utf-8,'.length));
    // Reject any script tags or event handlers inside SVG payload
    if (/<script\b|on[a-z]+\s*=|javascript:/i.test(decoded)) {
      return false;
    }
    return decoded.trim().startsWith('<svg');
  }
  return false;
}

function safeDecodeUri(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export interface ParsedFigureMarker {
  raw: string;
  id: string;
  align: ExamFigureAlign;
  widthPercent: number;
  caption: string;
}

const VALID_ALIGNS: ExamFigureAlign[] = ['left', 'center', 'right', 'float-right'];

export function sanitizeFigureAlign(raw?: string): ExamFigureAlign {
  if (raw && (VALID_ALIGNS as string[]).includes(raw)) {
    return raw as ExamFigureAlign;
  }
  return 'center';
}

export function clampFigureWidth(raw: number): number {
  if (!Number.isFinite(raw)) return 65;
  return Math.max(25, Math.min(100, Math.round(raw)));
}

export function serializeFigureMarker(params: {
  id: string;
  align: ExamFigureAlign;
  widthPercent: number;
  caption: string;
}): string {
  const safeId = params.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeCaption = params.caption.replace(/[|\]]/g, ' ').trim();
  const w = clampFigureWidth(params.widthPercent);
  const a = sanitizeFigureAlign(params.align);
  return `[[HINH:${safeId}|align=${a}|width=${w}|caption=${safeCaption}]]`;
}

export const FIGURE_MARKER_LINE_REGEX = /^\[\[HINH:([a-zA-Z0-9_-]+)([^\]]*)\]\]$/;

export function parseFigureMarkerLine(line: string): ParsedFigureMarker | null {
  const trimmed = line.trim();
  const match = trimmed.match(FIGURE_MARKER_LINE_REGEX);
  if (!match) return null;
  const id = match[1];
  const rest = match[2] || '';
  let align: ExamFigureAlign = 'center';
  let widthPercent = 65;
  let caption = '';

  const parts = rest.split('|').filter(Boolean);
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim().toLowerCase();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 'align') align = sanitizeFigureAlign(val);
    if (key === 'width') widthPercent = clampFigureWidth(Number(val));
    if (key === 'caption') caption = val;
  }

  return { raw: trimmed, id, align, widthPercent, caption };
}

export function updateFigureMarkerInMarkdown(
  markdown: string,
  figureId: string,
  updates: { align: ExamFigureAlign; widthPercent: number; caption: string }
): string {
  const lines = markdown.split('\n');
  let replaced = false;
  const next = lines.map((line) => {
    const parsed = parseFigureMarkerLine(line);
    if (parsed && parsed.id === figureId) {
      replaced = true;
      return serializeFigureMarker({
        id: figureId,
        align: updates.align,
        widthPercent: updates.widthPercent,
        caption: updates.caption,
      });
    }
    return line;
  });
  return replaced ? next.join('\n') : markdown;
}

export function removeFigureMarkerInMarkdown(markdown: string, figureId: string): string {
  const lines = markdown.split('\n');
  const filtered = lines.filter((line) => {
    const parsed = parseFigureMarkerLine(line);
    return !(parsed && parsed.id === figureId);
  });
  return filtered.join('\n');
}

export type ExamDocumentBlock =
  | { kind: 'heading'; text: string; weightUnits: number }
  | { kind: 'bullet'; text: string; weightUnits: number }
  | { kind: 'paragraph'; text: string; weightUnits: number }
  | { kind: 'figure'; marker: ParsedFigureMarker; figure?: ExamEmbeddedFigure; weightUnits: number }
  | { kind: 'pagebreak'; weightUnits: number };

export function parseExamDocumentBlocks(
  markdown: string,
  embeddedFigures: ExamEmbeddedFigure[]
): ExamDocumentBlock[] {
  const figureMap = new Map<string, ExamEmbeddedFigure>();
  for (const fig of embeddedFigures) {
    figureMap.set(fig.id, fig);
  }

  const lines = (markdown || '').split('\n');
  const blocks: ExamDocumentBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed === '---PAGEBREAK---' || trimmed === '[[NGAT_TRANG]]') {
      blocks.push({ kind: 'pagebreak', weightUnits: 0 });
      continue;
    }

    const marker = parseFigureMarkerLine(trimmed);
    if (marker) {
      const fig = figureMap.get(marker.id);
      const estWeight = Math.max(8, Math.round((marker.widthPercent / 100) * 18));
      blocks.push({ kind: 'figure', marker, figure: fig, weightUnits: estWeight });
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push({ kind: 'heading', text: trimmed.slice(3).trim(), weightUnits: 2.6 });
      continue;
    }
    if (trimmed.startsWith('# ')) {
      blocks.push({ kind: 'heading', text: trimmed.slice(2).trim(), weightUnits: 3.0 });
      continue;
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      const text = trimmed.slice(2).trim();
      const linesEst = Math.max(1, Math.ceil(text.length / 78));
      blocks.push({ kind: 'bullet', text, weightUnits: linesEst * 1.25 });
      continue;
    }

    const linesEst = Math.max(1, Math.ceil(trimmed.length / 82));
    blocks.push({ kind: 'paragraph', text: trimmed, weightUnits: linesEst * 1.35 });
  }

  return blocks;
}

export interface PaginatedExamPage {
  pageNumber: number;
  pageType: 'exam_content' | 'omr_sheet' | 'answer_key';
  titleLabel: string;
  blocks: ExamDocumentBlock[];
  answerLines?: string[];
  omrQuestionCount?: number;
}

export function extractAnswerKeyLines(markdown: string): string[] {
  const lines = (markdown || '').split('\n');
  const startIdx = lines.findIndex((l) =>
    /^##\s*(ĐÁP ÁN|HƯỚNG DẪN CHẤM|THANG ĐIỂM|BẢNG ĐÁP ÁN)/i.test(l.trim())
  );
  if (startIdx === -1) return [];
  return lines
    .slice(startIdx + 1)
    .map((l) => l.trim())
    .filter(Boolean);
}

export function stripAnswerKeySectionFromExamBody(markdown: string): string {
  const lines = (markdown || '').split('\n');
  const startIdx = lines.findIndex((l) =>
    /^##\s*(ĐÁP ÁN|HƯỚNG DẪN CHẤM|THANG ĐIỂM|BẢNG ĐÁP ÁN)/i.test(l.trim())
  );
  if (startIdx === -1) return markdown;
  return lines.slice(0, startIdx).join('\n').trim();
}

export function paginateExamContent(params: {
  markdown: string;
  embeddedFigures: ExamEmbeddedFigure[];
  printTemplate: PrintTemplateProfile;
  allowProAnswerAndOmr: boolean;
}): PaginatedExamPage[] {
  const { printTemplate, allowProAnswerAndOmr } = params;
  const separateAnswerKey = allowProAnswerAndOmr && printTemplate.includeAnswerKeyPage;
  const includeOmr = allowProAnswerAndOmr && printTemplate.includeOmrBubbleSheet;

  const answerLines = separateAnswerKey ? extractAnswerKeyLines(params.markdown) : [];
  const mainMarkdown =
    separateAnswerKey && answerLines.length > 0
      ? stripAnswerKeySectionFromExamBody(params.markdown)
      : params.markdown;

  const blocks = parseExamDocumentBlocks(mainMarkdown, params.embeddedFigures);

  // Calibrate approximate vertical capacity in "line units" per paper size/orientation/columns/font
  const basePaperUnits =
    printTemplate.paperSize === 'A5'
      ? printTemplate.orientation === 'landscape'
        ? 22
        : 28
      : printTemplate.orientation === 'landscape'
        ? 30
        : 44;

  const fontScale = 13 / Math.max(10, Math.min(16, printTemplate.fontSizePt || 13));
  const columnMultiplier = printTemplate.columns === 2 ? 1.55 : 1;
  const fullPageCapacity = Math.max(16, Math.round(basePaperUnits * fontScale * columnMultiplier));
  const firstPageHeaderCost =
    (printTemplate.showStudentInfoLines ? 6 : 3) + (printTemplate.showScoreBox ? 3 : 0);
  const firstPageCapacity = Math.max(12, fullPageCapacity - firstPageHeaderCost);

  const pages: PaginatedExamPage[] = [];
  let currentBlocks: ExamDocumentBlock[] = [];
  let currentWeight = 0;

  const flushPage = () => {
    pages.push({
      pageNumber: pages.length + 1,
      pageType: 'exam_content',
      titleLabel: `Trang ${pages.length + 1} · Đề thi`,
      blocks: currentBlocks,
    });
    currentBlocks = [];
    currentWeight = 0;
  };

  for (const block of blocks) {
    if (block.kind === 'pagebreak') {
      if (currentBlocks.length > 0) flushPage();
      continue;
    }
    const cap = pages.length === 0 ? firstPageCapacity : fullPageCapacity;
    if (currentBlocks.length > 0 && currentWeight + block.weightUnits > cap) {
      flushPage();
    }
    currentBlocks.push(block);
    currentWeight += block.weightUnits;
  }

  if (currentBlocks.length > 0 || pages.length === 0) {
    flushPage();
  }

  if (includeOmr) {
    const mcMatches = params.markdown.match(/(?:^|\n)\s*(?:Câu|Question)\s+\d+/gi);
    const detectedCount = mcMatches ? Math.max(12, Math.min(40, mcMatches.length)) : 20;
    pages.push({
      pageNumber: pages.length + 1,
      pageType: 'omr_sheet',
      titleLabel: `Trang ${pages.length + 1} · Phiếu tô trắc nghiệm`,
      blocks: [],
      omrQuestionCount: detectedCount,
    });
  }

  if (separateAnswerKey) {
    pages.push({
      pageNumber: pages.length + 1,
      pageType: 'answer_key',
      titleLabel: `Trang ${pages.length + 1} · Đáp án & Thang điểm`,
      blocks: [],
      answerLines:
        answerLines.length > 0
          ? answerLines
          : ['(Chưa có mục ## ĐÁP ÁN hoặc ## HƯỚNG DẪN CHẤM trong nội dung đề. Thầy có thể thêm mục này ở cuối đề để tự tách trang.)'],
    });
  }

  return pages;
}

/**
 * Parses a human-entered page range string like "1-2, 4" into a Set of 1-indexed page numbers.
 * Returns null if empty/all (meaning print all pages).
 */
export function parsePrintPageRange(rangeInput: string, totalPages: number): Set<number> | null {
  const trimmed = rangeInput.trim();
  if (!trimmed || /^all$/i.test(trimmed)) return null;
  const result = new Set<number>();
  const tokens = trimmed.split(/[,;\s]+/).filter(Boolean);
  for (const token of tokens) {
    const dashMatch = token.match(/^(\d+)-(\d+)$/);
    if (dashMatch) {
      const start = Math.max(1, Number(dashMatch[1]));
      const end = Math.min(totalPages, Number(dashMatch[2]));
      for (let p = start; p <= end; p++) result.add(p);
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= totalPages) result.add(p);
    }
  }
  return result.size > 0 ? result : null;
}

/**
 * Builds a complete, safe, self-contained HTML document suitable for:
 * - MS Word (.doc) download (`application/msword`)
 * - Google Drive multipart upload (auto-converted to editable Google Doc)
 * - Clean paginated print window/iframe
 */
export function buildExamPrintAndWordHtml(params: {
  title: string;
  grade: string;
  durationMinutes: number;
  markdown: string;
  embeddedFigures: ExamEmbeddedFigure[];
  printTemplate: PrintTemplateProfile;
  allowProTemplateFeatures: boolean;
  allowProAnswerAndOmr: boolean;
  selectedPages?: Set<number> | null;
}): string {
  const { printTemplate, allowProTemplateFeatures, allowProAnswerAndOmr } = params;
  const pages = paginateExamContent({
    markdown: params.markdown,
    embeddedFigures: params.embeddedFigures,
    printTemplate,
    allowProAnswerAndOmr,
  });

  const filteredPages = params.selectedPages
    ? pages.filter((p) => params.selectedPages!.has(p.pageNumber))
    : pages;

  const fontStack =
    printTemplate.fontFamily === 'sans'
      ? '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif'
      : '"Times New Roman", "Source Serif 4", Georgia, serif';

  const safeLogo =
    allowProTemplateFeatures && isSafeDataImageUrl(printTemplate.logoDataUrl)
      ? printTemplate.logoDataUrl!
      : '';
  const safeWatermark =
    allowProTemplateFeatures && printTemplate.watermarkText?.trim()
      ? escapeHtml(printTemplate.watermarkText.trim().slice(0, 60))
      : '';

  const pageSizeCss = `${printTemplate.paperSize} ${printTemplate.orientation}`;
  const m = printTemplate.marginsMm;

  const renderBlockHtml = (block: ExamDocumentBlock): string => {
    if (block.kind === 'heading') {
      return `<h3 class="exam-sec-heading">${escapeHtml(block.text)}</h3>`;
    }
    if (block.kind === 'bullet') {
      return `<p class="exam-bullet">• ${escapeHtml(block.text)}</p>`;
    }
    if (block.kind === 'paragraph') {
      return `<p class="exam-para">${escapeHtml(block.text)}</p>`;
    }
    if (block.kind === 'figure') {
      const fig = block.figure;
      if (!fig || !isSafeDataImageUrl(fig.dataUrl)) {
        return `<p class="exam-fig-missing">[Hình minh họa ${escapeHtml(block.marker.id)}]</p>`;
      }
      const w = clampFigureWidth(block.marker.widthPercent);
      const align = sanitizeFigureAlign(block.marker.align);
      const wrapStyle =
        align === 'float-right'
          ? `float:right;width:${w}%;margin:6px 0 8px 14px;text-align:center;`
          : align === 'left'
            ? `width:${w}%;margin:10px auto 10px 0;text-align:left;`
            : align === 'right'
              ? `width:${w}%;margin:10px 0 10px auto;text-align:right;`
              : `width:${w}%;margin:10px auto;text-align:center;`;
      const caption = block.marker.caption || fig.caption;
      return `
        <div class="exam-figure" style="${wrapStyle}">
          <img src="${fig.dataUrl}" alt="${escapeHtml(caption || 'Minh họa toán học')}" style="max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;" />
          ${caption ? `<div class="exam-fig-caption">${escapeHtml(caption)}</div>` : ''}
        </div>
      `;
    }
    return '';
  };

  const renderOmrHtml = (count: number): string => {
    const rows: string[] = [];
    const half = Math.ceil(count / 2);
    for (let i = 1; i <= half; i++) {
      const rightIdx = i + half;
      rows.push(`
        <tr>
          <td class="omr-num">Câu ${i}</td>
          <td class="omr-bubbles">Ⓐ &nbsp; Ⓑ &nbsp; Ⓒ &nbsp; Ⓓ</td>
          <td class="omr-gap"></td>
          <td class="omr-num">${rightIdx <= count ? `Câu ${rightIdx}` : ''}</td>
          <td class="omr-bubbles">${rightIdx <= count ? 'Ⓐ &nbsp; Ⓑ &nbsp; Ⓒ &nbsp; Ⓓ' : ''}</td>
        </tr>
      `);
    }
    return `
      <div class="omr-box">
        <h2 style="text-align:center;margin:0 0 8px;font-size:15pt;">PHIẾU TRẢ LỜI TRẮC NGHIỆM (CHUẨN BGD&amp;ĐT)</h2>
        <p style="text-align:center;margin:0 0 12px;font-size:10.5pt;">Họ và tên: ........................................................ &nbsp;&nbsp; Lớp: ${escapeHtml(params.grade)} &nbsp;&nbsp; SBD: ................ &nbsp;&nbsp; ${escapeHtml(printTemplate.examCodeLabel)}</p>
        <p style="font-size:10pt;font-style:italic;margin:0 0 10px;">Hướng dẫn: Dùng bút chì tô kín ô tròn đáp án đúng nhất cho từng câu.</p>
        <table class="omr-table">
          <thead>
            <tr>
              <th>Câu</th><th>Phương án</th><th></th><th>Câu</th><th>Phương án</th>
            </tr>
          </thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>
    `;
  };

  const pagesHtml = filteredPages
    .map((page, idx) => {
      const isFirstExamPage = page.pageType === 'exam_content' && page.pageNumber === 1;
      const pageBreakStyle = idx < filteredPages.length - 1 ? 'page-break-after:always;break-after:page;' : '';

      const headerHtml = isFirstExamPage
        ? `
          <table class="moet-header-table">
            <tr>
              <td style="width:48%;text-align:center;vertical-align:top;">
                ${safeLogo ? `<img src="${safeLogo}" alt="Logo" style="height:44px;width:auto;margin-bottom:4px;" /><br/>` : ''}
                <div style="font-weight:700;font-size:11pt;text-transform:uppercase;">${escapeHtml(printTemplate.departmentHeader)}</div>
                <div style="font-weight:700;font-size:11.5pt;text-transform:uppercase;text-decoration:underline;">${escapeHtml(printTemplate.schoolHeader)}</div>
              </td>
              <td style="width:52%;text-align:center;vertical-align:top;">
                <div style="font-weight:700;font-size:12pt;text-transform:uppercase;">${escapeHtml(printTemplate.examTitleBanner || params.title)}</div>
                <div style="font-weight:700;font-size:11pt;margin-top:2px;">MÔN: TOÁN · ${escapeHtml(params.grade.toUpperCase())}</div>
                <div style="font-style:italic;font-size:10.5pt;margin-top:2px;">${escapeHtml(printTemplate.durationLabel || `Thời gian làm bài: ${params.durationMinutes} phút`)}</div>
                <div style="display:inline-block;margin-top:5px;padding:2px 10px;border:1px solid #0f2d52;font-weight:700;font-size:10.5pt;">${escapeHtml(printTemplate.examCodeLabel)}</div>
              </td>
            </tr>
          </table>
          ${
            printTemplate.showStudentInfoLines
              ? `<div class="student-info-row">Họ và tên học sinh: ....................................................................... &nbsp; Lớp: ................. &nbsp; SBD: .......................</div>`
              : ''
          }
          ${
            printTemplate.showScoreBox
              ? `
                <table class="score-box-table">
                  <tr>
                    <td style="width:24%;text-align:center;font-weight:700;">Điểm số</td>
                    <td style="width:76%;font-weight:700;">Lời phê của Thầy / Cô giáo</td>
                  </tr>
                  <tr>
                    <td style="height:46px;"></td>
                    <td style="height:46px;"></td>
                  </tr>
                </table>
              `
              : ''
          }
          <h1 class="exam-doc-title">${escapeHtml(params.title)}</h1>
        `
        : '';

      let bodyHtml = '';
      if (page.pageType === 'omr_sheet') {
        bodyHtml = renderOmrHtml(page.omrQuestionCount || 20);
      } else if (page.pageType === 'answer_key') {
        bodyHtml = `
          <div class="answer-key-section">
            <h2 style="text-align:center;margin:0 0 12px;font-size:14pt;text-transform:uppercase;">ĐÁP ÁN &amp; HƯỚNG DẪN CHẤM — ${escapeHtml(params.title)}</h2>
            ${(page.answerLines || []).map((line) => `<p class="exam-para">${escapeHtml(line)}</p>`).join('')}
          </div>
        `;
      } else {
        const colClass = printTemplate.columns === 2 ? 'exam-body-two-col' : 'exam-body-one-col';
        bodyHtml = `<div class="${colClass}">${page.blocks.map(renderBlockHtml).join('')}<div style="clear:both;"></div></div>`;
      }

      const footerHtml = `
        <div class="exam-page-footer">
          <span>${escapeHtml(printTemplate.footerNote)}</span>
          ${printTemplate.showPageNumbers ? `<span style="float:right;font-weight:700;">Trang ${page.pageNumber} / ${pages.length}</span>` : ''}
        </div>
      `;

      return `
        <section class="exam-print-page" style="${pageBreakStyle}">
          ${safeWatermark ? `<div class="exam-watermark">${safeWatermark}</div>` : ''}
          ${headerHtml}
          ${bodyHtml}
          ${footerHtml}
        </section>
      `;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    @page {
      size: ${pageSizeCss};
      margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;
    }
    body {
      font-family: ${fontStack};
      font-size: ${Math.max(10, Math.min(16, printTemplate.fontSizePt || 13))}pt;
      line-height: 1.5;
      color: #0f172a;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .exam-print-page {
      position: relative;
      box-sizing: border-box;
      padding: 2mm 0;
    }
    .exam-watermark {
      position: fixed;
      top: 42%;
      left: 16%;
      font-size: 38pt;
      font-weight: 700;
      color: rgba(15, 45, 82, 0.08);
      transform: rotate(-28deg);
      pointer-events: none;
      z-index: 0;
      white-space: nowrap;
    }
    .moet-header-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
    }
    .student-info-row {
      margin: 6px 0 8px;
      font-size: 11pt;
    }
    .score-box-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      font-size: 10.5pt;
    }
    .score-box-table td {
      border: 1px solid #334155;
      padding: 4px 8px;
    }
    .exam-doc-title {
      text-align: center;
      font-size: 14pt;
      font-weight: 700;
      margin: 8px 0 10px;
      color: #0f2d52;
    }
    .exam-body-two-col {
      column-count: 2;
      column-gap: 18px;
    }
    .exam-sec-heading {
      font-size: 11.5pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #0f2d52;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 2px;
      margin: 12px 0 6px;
      break-after: avoid;
    }
    .exam-para {
      margin: 4px 0;
      text-align: justify;
    }
    .exam-bullet {
      margin: 3px 0 3px 14px;
    }
    .exam-figure {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .exam-fig-caption {
      font-size: 10pt;
      font-style: italic;
      color: #475569;
      margin-top: 4px;
    }
    .exam-page-footer {
      margin-top: 14px;
      padding-top: 6px;
      border-top: 1px solid #cbd5e1;
      font-size: 9.5pt;
      color: #475569;
    }
    .omr-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11pt;
    }
    .omr-table th, .omr-table td {
      border: 1px solid #334155;
      padding: 5px 8px;
      text-align: center;
    }
    .omr-gap {
      border: none !important;
      width: 16px;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
${pagesHtml}
</body>
</html>`;
}

export function downloadExamAsWordDoc(filenameBase: string, htmlContent: string): void {
  const safeName =
    filenameBase
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'De_Thi_Toan_Khai_Sang';

  const blob = new Blob(['\ufeff', htmlContent], {
    type: 'application/msword;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Triggers native browser printing of the exact personalized paginated exam HTML
 * via a hidden same-origin iframe (avoids window.open / popup blockers inside iframes).
 */
export function printExamViaHiddenIframe(htmlContent: string): boolean {
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return false;
    }
    doc.open();
    doc.write(htmlContent);
    doc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1200);
      }
    }, 280);

    return true;
  } catch {
    return false;
  }
}

/**
 * Pure SVG generator for a clean Vietnamese textbook Variation Table (Bảng biến thiên: x, y', y).
 */
export interface VariationTableColumn {
  xLabel: string;
  yPrimeSignBetween?: '+' | '-' | '||' | '';
  yPrimeAtPoint?: '0' | '||' | '';
  yValue: string;
  yLevel: 'high' | 'mid' | 'low';
}

export function buildVariationTableSvgDataUrl(params: {
  title?: string;
  columns: VariationTableColumn[];
}): string {
  const cols = params.columns.length >= 2 ? params.columns : [
    { xLabel: '-∞', yPrimeAtPoint: '', yPrimeSignBetween: '+', yValue: '-∞', yLevel: 'low' as const },
    { xLabel: '0', yPrimeAtPoint: '0', yPrimeSignBetween: '-', yValue: '4', yLevel: 'high' as const },
    { xLabel: '2', yPrimeAtPoint: '0', yPrimeSignBetween: '+', yValue: '0', yLevel: 'low' as const },
    { xLabel: '+∞', yPrimeAtPoint: '', yPrimeSignBetween: '', yValue: '+∞', yLevel: 'high' as const },
  ];

  const leftColW = 72;
  const colSpanW = 132;
  const width = leftColW + (cols.length - 1) * colSpanW + 84;
  const height = 212;
  const yRow1 = 44;
  const yRow2 = 88;
  const yBottom = 200;

  const getX = (idx: number) => leftColW + 42 + idx * colSpanW;
  const getYPos = (level: 'high' | 'mid' | 'low') =>
    level === 'high' ? 114 : level === 'low' ? 182 : 148;

  const elements: string[] = [];

  // Outer border & row lines
  elements.push(`<rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="#FFFFFF" stroke="#0F2D52" stroke-width="2" rx="4"/>`);
  elements.push(`<line x1="1" y1="${yRow1}" x2="${width - 1}" y2="${yRow1}" stroke="#0F2D52" stroke-width="1.5"/>`);
  elements.push(`<line x1="1" y1="${yRow2}" x2="${width - 1}" y2="${yRow2}" stroke="#0F2D52" stroke-width="1.5"/>`);
  elements.push(`<line x1="${leftColW}" y1="1" x2="${leftColW}" y2="${height - 1}" stroke="#0F2D52" stroke-width="1.5"/>`);

  // Left labels
  elements.push(`<text x="36" y="28" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="18" font-weight="700" fill="#0F2D52">x</text>`);
  elements.push(`<text x="36" y="72" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="18" font-weight="700" fill="#0F2D52">y'</text>`);
  elements.push(`<text x="36" y="150" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="18" font-weight="700" fill="#0F2D52">y</text>`);

  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    const cx = getX(i);
    const cy = getYPos(c.yLevel);

    // x label
    elements.push(`<text x="${cx}" y="28" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="600" fill="#0F172A">${escapeHtml(c.xLabel)}</text>`);

    // y' at point
    if (c.yPrimeAtPoint === '||') {
      elements.push(`<line x1="${cx - 3}" y1="${yRow1}" x2="${cx - 3}" y2="${yBottom}" stroke="#C8102E" stroke-width="1.4"/>`);
      elements.push(`<line x1="${cx + 3}" y1="${yRow1}" x2="${cx + 3}" y2="${yBottom}" stroke="#C8102E" stroke-width="1.4"/>`);
    } else if (c.yPrimeAtPoint) {
      elements.push(`<text x="${cx}" y="72" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="700" fill="#0F2D52">${escapeHtml(c.yPrimeAtPoint)}</text>`);
    }

    // y value
    elements.push(`<text x="${cx}" y="${cy}" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="700" fill="#0F172A">${escapeHtml(c.yValue)}</text>`);

    // Sign & arrow to next column
    if (i < cols.length - 1) {
      const next = cols[i + 1];
      const nx = getX(i + 1);
      const ny = getYPos(next.yLevel);
      const midX = (cx + nx) / 2;

      if (c.yPrimeSignBetween) {
        const signColor = c.yPrimeSignBetween === '+' ? '#059669' : '#C8102E';
        elements.push(`<text x="${midX}" y="72" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="${signColor}">${escapeHtml(c.yPrimeSignBetween)}</text>`);
      }

      // Draw arrow between (cx, cy) and (nx, ny) with padding
      const x1 = cx + 22;
      const x2 = nx - 22;
      const y1 = cy - 4;
      const y2 = ny - 4;
      elements.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0F2D52" stroke-width="1.8" marker-end="url(#tksArrow)"/>`);
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs><marker id="tksArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#0F2D52"/></marker></defs>${elements.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Pure SVG generator for a clean lined Essay Answer Box (Khung tự luận có dòng kẻ).
 */
export function buildEssayGridSvgDataUrl(params: {
  heading: string;
  lineCount: number;
  style: 'dotted' | 'solid' | 'grid';
}): string {
  const lines = Math.max(3, Math.min(18, Math.round(params.lineCount || 6)));
  const width = 680;
  const headerH = 34;
  const rowH = 28;
  const height = headerH + lines * rowH + 16;

  const parts: string[] = [];
  parts.push(`<rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="#FFFFFF" stroke="#0F2D52" stroke-width="1.5" rx="6"/>`);
  parts.push(`<rect x="1" y="1" width="${width - 2}" height="${headerH}" fill="#F1F5F9" stroke="#0F2D52" stroke-width="1" rx="6"/>`);
  parts.push(`<text x="16" y="23" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#0F2D52">${escapeHtml(params.heading || 'Phần trình bày lời giải tự luận')}</text>`);

  if (params.style === 'grid') {
    for (let x = 24; x < width - 16; x += 24) {
      parts.push(`<line x1="${x}" y1="${headerH + 4}" x2="${x}" y2="${height - 8}" stroke="#E2E8F0" stroke-width="1"/>`);
    }
  }

  for (let i = 1; i <= lines; i++) {
    const y = headerH + i * rowH;
    const dash = params.style === 'dotted' ? ' stroke-dasharray="3,4"' : '';
    const strokeColor = params.style === 'grid' ? '#E2E8F0' : '#94A3B8';
    parts.push(`<line x1="16" y1="${y}" x2="${width - 16}" y2="${y}" stroke="${strokeColor}" stroke-width="1.1"${dash}/>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Pure SVG generator for a Google Meet Exam Room QR badge card ready to embed into paper/PDF exams.
 */
export function buildMeetExamQrFigureDataUrl(params: {
  roomId: string;
  examTitle: string;
  originUrl?: string;
}): { dataUrl: string; meetExamUrl: string } {
  const safeRoom = params.roomId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'tks-zpd-room-1';
  const baseOrigin =
    params.originUrl ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://thuvien.toankhaisang.app');
  const meetExamUrl = `${baseOrigin}/?embed=google-meet&view=exam&room=${encodeURIComponent(safeRoom)}`;
  const qrDataUrl = buildQrSvgDataUrl(meetExamUrl, '#0F2D52', '#FFFFFF');
  return { dataUrl: qrDataUrl, meetExamUrl };
}

/**
 * Pure SVG generator for a 2D Function Graph (supports safe math expressions like x^2 - 4*x + 3,
 * sin(x), cos(x), (2*x - 1)/(x - 1), sqrt(x), abs(x), etc.) — crisp vector output for Word/PDF/Print!
 */
export function evaluateSafeMathExpression(expr: string, x: number): number {
  const cleaned = expr
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, '')
    .replace(/(\d)([a-z(])/g, '$1*$2')
    .replace(/(\))([a-z0-9(])/g, '$1*$2')
    .replace(/\^/g, '**');

  // Strict allowlist: digits, operators, x, parentheses, and safe Math identifiers only
  const stripped = cleaned.replace(/\b(sin|cos|tan|sqrt|abs|log|ln|exp|pi|e|x)\b/g, '');
  if (/[^0-9+\-*/().]/.test(stripped)) {
    return NaN;
  }

  const jsExpr = cleaned
    .replace(/\bpi\b/g, 'Math.PI')
    .replace(/\bln\b/g, 'Math.log')
    .replace(/\blog\b/g, 'Math.log10')
    .replace(/\b(sin|cos|tan|sqrt|abs|exp)\b/g, 'Math.$1')
    .replace(/\be\b/g, 'Math.E');

  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('x', `"use strict"; return (${jsExpr});`) as (v: number) => number;
    const val = fn(x);
    return typeof val === 'number' && Number.isFinite(val) ? val : NaN;
  } catch {
    return NaN;
  }
}

export function buildFunction2DGraphSvgDataUrl(params: {
  expression: string;
  secondaryExpression?: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  label?: string;
}): string {
  const width = 560;
  const height = 380;
  const pad = 38;
  const xMin = Number.isFinite(params.xMin) ? params.xMin : -6;
  const xMax = Number.isFinite(params.xMax) && params.xMax > xMin ? params.xMax : xMin + 12;
  const yMin = Number.isFinite(params.yMin) ? params.yMin : -5;
  const yMax = Number.isFinite(params.yMax) && params.yMax > yMin ? params.yMax : yMin + 10;

  const toSvgX = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * (width - pad * 2);
  const toSvgY = (y: number) => height - pad - ((y - yMin) / (yMax - yMin)) * (height - pad * 2);

  const parts: string[] = [];
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" rx="8"/>`);

  // Grid lines
  for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx++) {
    const sx = toSvgX(gx);
    parts.push(`<line x1="${sx.toFixed(1)}" y1="${pad}" x2="${sx.toFixed(1)}" y2="${height - pad}" stroke="#E2E8F0" stroke-width="1"/>`);
  }
  for (let gy = Math.ceil(yMin); gy <= Math.floor(yMax); gy++) {
    const sy = toSvgY(gy);
    parts.push(`<line x1="${pad}" y1="${sy.toFixed(1)}" x2="${width - pad}" y2="${sy.toFixed(1)}" stroke="#E2E8F0" stroke-width="1"/>`);
  }

  // Coordinate Axes
  const zeroX = Math.max(pad, Math.min(width - pad, toSvgX(0)));
  const zeroY = Math.max(pad, Math.min(height - pad, toSvgY(0)));
  parts.push(`<line x1="${pad - 6}" y1="${zeroY.toFixed(1)}" x2="${width - pad + 10}" y2="${zeroY.toFixed(1)}" stroke="#0F2D52" stroke-width="1.8" marker-end="url(#axisArrow)"/>`);
  parts.push(`<line x1="${zeroX.toFixed(1)}" y1="${height - pad + 6}" x2="${zeroX.toFixed(1)}" y2="${pad - 10}" stroke="#0F2D52" stroke-width="1.8" marker-end="url(#axisArrow)"/>`);
  parts.push(`<text x="${width - pad + 14}" y="${(zeroY + 4).toFixed(1)}" font-family="Georgia,serif" font-style="italic" font-size="14" font-weight="700" fill="#0F2D52">x</text>`);
  parts.push(`<text x="${(zeroX + 8).toFixed(1)}" y="${pad - 12}" font-family="Georgia,serif" font-style="italic" font-size="14" font-weight="700" fill="#0F2D52">y</text>`);
  parts.push(`<text x="${(zeroX - 12).toFixed(1)}" y="${(zeroY + 15).toFixed(1)}" font-family="Georgia,serif" font-size="12" fill="#0F2D52">O</text>`);

  // Tick numbers
  const xStep = xMax - xMin > 16 ? 2 : 1;
  for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx += xStep) {
    if (gx === 0) continue;
    const sx = toSvgX(gx);
    parts.push(`<line x1="${sx.toFixed(1)}" y1="${(zeroY - 3).toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(zeroY + 3).toFixed(1)}" stroke="#0F2D52" stroke-width="1.2"/>`);
    parts.push(`<text x="${sx.toFixed(1)}" y="${(zeroY + 15).toFixed(1)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" fill="#475569">${gx}</text>`);
  }
  const yStep = yMax - yMin > 14 ? 2 : 1;
  for (let gy = Math.ceil(yMin); gy <= Math.floor(yMax); gy += yStep) {
    if (gy === 0) continue;
    const sy = toSvgY(gy);
    parts.push(`<line x1="${(zeroX - 3).toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(zeroX + 3).toFixed(1)}" y2="${sy.toFixed(1)}" stroke="#0F2D52" stroke-width="1.2"/>`);
    parts.push(`<text x="${(zeroX - 8).toFixed(1)}" y="${(sy + 3).toFixed(1)}" text-anchor="end" font-family="Arial,sans-serif" font-size="10" fill="#475569">${gy}</text>`);
  }

  const plotCurve = (expr: string, color: string) => {
    const samples = 420;
    const segments: string[] = [];
    let currentPts: string[] = [];
    let prevY: number | null = null;
    for (let i = 0; i <= samples; i++) {
      const x = xMin + ((xMax - xMin) * i) / samples;
      const y = evaluateSafeMathExpression(expr, x);
      const outOfBounds = !Number.isFinite(y) || y < yMin - (yMax - yMin) * 0.6 || y > yMax + (yMax - yMin) * 0.6;
      const jump = prevY !== null && Math.abs(y - prevY) > (yMax - yMin) * 0.7;
      if (outOfBounds || jump) {
        if (currentPts.length >= 2) {
          segments.push(`<polyline fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" points="${currentPts.join(' ')}"/>`);
        }
        currentPts = [];
        prevY = null;
      } else {
        currentPts.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
        prevY = y;
      }
    }
    if (currentPts.length >= 2) {
      segments.push(`<polyline fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" points="${currentPts.join(' ')}"/>`);
    }
    return segments.join('');
  };

  parts.push(`<g clip-path="url(#graphClip)">`);
  parts.push(plotCurve(params.expression, '#C8102E'));
  if (params.secondaryExpression?.trim()) {
    parts.push(plotCurve(params.secondaryExpression.trim(), '#0284C7'));
  }
  parts.push(`</g>`);

  const labelText = params.label?.trim() || `y = ${params.expression}`;
  parts.push(`<rect x="${pad + 8}" y="${pad + 6}" width="${Math.min(260, labelText.length * 8 + 26)}" height="24" rx="4" fill="rgba(255,255,255,0.92)" stroke="#CBD5E1"/>`);
  parts.push(`<text x="${pad + 18}" y="${pad + 22}" font-family="Georgia,serif" font-size="12.5" font-weight="700" fill="#C8102E">${escapeHtml(labelText)}</text>`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs><marker id="axisArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#0F2D52"/></marker><clipPath id="graphClip"><rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${height - pad * 2}"/></clipPath></defs>${parts.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// =============================================================================
// Draft Auto-Sync between ResourceLibraryHub modal and Standalone #exam-studio tab
// =============================================================================

const DRAFT_STORAGE_PREFIX = 'tks_exam_studio_draft_v1:';
const DRAFT_BROADCAST_CHANNEL = 'tks_exam_studio_draft_sync_v1';

export function saveExamStudioDraft(draft: ExamStudioDraftPayload): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${DRAFT_STORAGE_PREFIX}${draft.draftId}`;
    window.localStorage.setItem(key, JSON.stringify(draft));
    window.localStorage.setItem(`${DRAFT_STORAGE_PREFIX}latest_id`, draft.draftId);
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(DRAFT_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'draft_updated', draft });
      ch.close();
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadExamStudioDraft(draftId?: string | null): ExamStudioDraftPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const targetId =
      draftId?.trim() || window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}latest_id`) || '';
    if (!targetId) return null;
    const raw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${targetId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ExamStudioDraftPayload;
  } catch {
    return null;
  }
}

export function subscribeExamStudioDraftSync(
  draftId: string,
  onUpdate: (draft: ExamStudioDraftPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(DRAFT_BROADCAST_CHANNEL);
    channel.onmessage = (evt: MessageEvent) => {
      const data = evt.data as { type?: string; draft?: ExamStudioDraftPayload } | null;
      if (data?.type === 'draft_updated' && data.draft?.draftId === draftId) {
        onUpdate(data.draft);
      }
    };
  }
  const onStorage = (evt: StorageEvent) => {
    if (evt.key === `${DRAFT_STORAGE_PREFIX}${draftId}` && evt.newValue) {
      try {
        onUpdate(JSON.parse(evt.newValue) as ExamStudioDraftPayload);
      } catch {
        // Ignore parse errors
      }
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('storage', onStorage);
    if (channel) channel.close();
  };
}
