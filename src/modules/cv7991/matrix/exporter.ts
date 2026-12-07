import { COGNITIVE_LEVEL_META, PART_DEFINITIONS } from "../../../shared/constants";
import type { AssembleMatrixResult } from "../../../shared/types";

function escapeHtml(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(input: string | number): string {
  const s = String(input ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportMatrixToCsv(result: AssembleMatrixResult): string {
  const rows: string[] = [];
  rows.push(
    [
      "STT",
      "Dạng thức (Phần)",
      "Mạch kiến thức",
      "Chuyên đề",
      "Mức độ nhận thức",
      "Điểm",
      "Yêu cầu cần đạt (Đặc tả CV 7991)",
      "ID Câu / ID Đề nguồn",
      "Link PDF nguồn",
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  for (const item of result.questions) {
    rows.push(
      [
        item.orderIndex,
        PART_DEFINITIONS[item.part_code]?.shortLabel || item.part_code,
        item.strand,
        item.topic,
        COGNITIVE_LEVEL_META[item.cognitive_level]?.label || item.cognitive_level,
        item.points_per_question.toFixed(2),
        item.blueprint.yccd_brief,
        `#${item.blueprint.id} / Đề ${item.blueprint.exam_id}`,
        item.blueprint.pdf_url || "",
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  rows.push("");
  rows.push(["TỔNG HỢP TỶ LỆ MỨC ĐỘ", "Số câu", "Tổng điểm", "Tỷ lệ %"].map(escapeCsvCell).join(","));
  for (const lvl of ["Biet", "Hieu", "Van dung"] as const) {
    const r = result.ratios[lvl];
    rows.push(
      [COGNITIVE_LEVEL_META[lvl].label, r.count, r.points.toFixed(2), `${r.percent}%`]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  // UTF-8 BOM for clean Vietnamese display in Excel
  return `\uFEFF${rows.join("\r\n")}`;
}

export function exportMatrixToPrintableHtml(result: AssembleMatrixResult): string {
  const gridRowsHtml = result.matrix_grid
    .map(
      (row, idx) => `
      <tr>
        <td class="center">${idx + 1}</td>
        <td><strong>${escapeHtml(row.label)}</strong></td>
        <td class="num">${row.cells.Biet.questionCount} câu (${row.cells.Biet.points.toFixed(2)}đ)</td>
        <td class="num">${row.cells.Hieu.questionCount} câu (${row.cells.Hieu.points.toFixed(2)}đ)</td>
        <td class="num">${row.cells["Van dung"].questionCount} câu (${row.cells["Van dung"].points.toFixed(2)}đ)</td>
        <td class="num"><strong>${row.totalQuestions} câu · ${row.totalPoints.toFixed(2)}đ (${row.totalPercent}%)</strong></td>
      </tr>`,
    )
    .join("");

  const specRowsHtml = result.questions
    .map(
      (q) => `
      <tr>
        <td class="center">${q.orderIndex}</td>
        <td>${escapeHtml(PART_DEFINITIONS[q.part_code]?.shortLabel || q.part_code)}</td>
        <td>${escapeHtml(q.strand)}<br><small>${escapeHtml(q.topic)}</small></td>
        <td class="center">${escapeHtml(COGNITIVE_LEVEL_META[q.cognitive_level]?.label || q.cognitive_level)}</td>
        <td class="num">${q.points_per_question.toFixed(2)}</td>
        <td>${escapeHtml(q.blueprint.yccd_brief)}</td>
        <td class="center"><small>#${q.blueprint.id} / ${q.blueprint.exam_id}</small></td>
      </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(result.name)} — Ma trận &amp; Đặc tả CV 7991</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: "Times New Roman", Times, serif; color: #111827; font-size: 12pt; line-height: 1.4; margin: 0; padding: 16px; }
    h1 { font-size: 15pt; text-align: center; margin: 0 0 4px; text-transform: uppercase; }
    .meta { text-align: center; font-size: 10.5pt; color: #374151; margin-bottom: 14px; }
    h2 { font-size: 12.5pt; margin: 18px 0 8px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5pt; }
    th, td { border: 1px solid #374151; padding: 6px 8px; vertical-align: top; }
    th { background: #f3f4f6; text-align: center; font-weight: bold; }
    .center { text-align: center; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    small { color: #4b5563; font-size: 9pt; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>KHUNG MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA (CÔNG VĂN 7991/BGDĐT-GDTrH)</h1>
  <div class="meta">
    <strong>${escapeHtml(result.name)}</strong> · Khối: ${escapeHtml(result.grade)} · Kỳ thi: ${escapeHtml(result.exam_period)} · Thời gian: ${result.duration_minutes} phút · Tổng điểm: ${result.total_points.toFixed(1)}
  </div>

  <h2>I. Bảng Ma Trận 2 Chiều (Mạch Kiến Thức × Mức Độ Nhận Thức)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:42px;">TT</th>
        <th>Mạch kiến thức</th>
        <th>Biết (${result.ratios.Biet.percent}%)</th>
        <th>Hiểu (${result.ratios.Hieu.percent}%)</th>
        <th>Vận dụng (${result.ratios["Van dung"].percent}%)</th>
        <th>Tổng cộng</th>
      </tr>
    </thead>
    <tbody>
      ${gridRowsHtml}
    </tbody>
  </table>

  <h2>II. Bản Đặc Tả Chi Tiết Từng Câu Hỏi (${result.questions.length} câu đã chọn)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:38px;">Câu</th>
        <th style="width:105px;">Dạng thức</th>
        <th style="width:155px;">Mạch / Chuyên đề</th>
        <th style="width:72px;">Mức độ</th>
        <th style="width:52px;">Điểm</th>
        <th>Yêu cầu cần đạt (Đặc tả CV 7991)</th>
        <th style="width:75px;">Nguồn</th>
      </tr>
    </thead>
    <tbody>
      ${specRowsHtml}
    </tbody>
  </table>
</body>
</html>`;
}
