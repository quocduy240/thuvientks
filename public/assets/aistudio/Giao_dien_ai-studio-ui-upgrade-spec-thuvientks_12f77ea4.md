# Đặc Tả Nâng Cấp Giao Diện Học Tập Toán (`thuvientks`) Cho Google AI Studio

> **Mục đích tài liệu:** Tệp đặc tả thiết kế & kỹ thuật (UI/UX Design System + Implementation Spec) dành riêng cho **Google AI Studio** để nâng cấp giao diện `https://thuvien.toankhaisang.app/` (`quocduy240/thuvientks`) theo chuẩn trải nghiệm học Toán hiện đại (trực quan, dịu mắt, tập trung cao, không làm gãy logic Backend/API).

---

## 1. Triết Lý Thiết Kế & Mục Tiêu Nâng Cấp

| Tiêu chí | Hiện trạng (`src/index.css`, `src/App.tsx`) | Mục tiêu nâng cấp |
| :--- | :--- | :--- |
| **Cảm giác thị giác** | Giao diện thiên về Dashboard quản trị (`slate-50`, `blue-700`, nhiều viền dày) | Không gian **Giấy vở ô ly Toán học** dịu mắt, nhẹ nhàng, phân cấp thị giác rõ ràng |
| **Đọc công thức Toán** | KaTeX mặc định, chưa có điều chỉnh cỡ chữ riêng cho công thức | Thêm biến `--tks-math-scale` (`A-` / `A+`), `line-height: 1.9`, khoảng đệm khối `$$...$$` thoáng |
| **Trải nghiệm Phòng thi** | Thanh điều hướng trên cùng luôn chiếm chỗ; đồ thị tĩnh | **Zen Focus Mode** (ẩn header khi giải đề), đồ thị tham số kéo trượt, hình 3D xoay chạm, **Bảng Nháp Tay** |
| **Định hướng học tập** | Danh sách đề dạng lưới dài | **Hero Bento 12 cột** tích hợp thẻ **Nhịp Học Hôm Nay** & nút tắt **Vá lỗ hổng ZPD (15 phút)** |

---

## 2. Hệ Thống Design Tokens & CSS (`src/index.css` & `index.html`)

### 2.1. Bảng màu 3 chế độ đọc (`daylight`, `paper`, `dark`)

Cập nhật khối `:root`, `html.paper`, `html.dark` trong `src/index.css` với đầy đủ biến bề mặt, màu nhấn ngữ nghĩa và lưới ô ly:

```css
:root {
  --tks-bg: #f6f8fc;
  --tks-surface: #ffffff;
  --tks-surface-muted: #eef2f8;
  --tks-border: #e2e8f0;
  --tks-text: #0f172a;
  --tks-text-muted: #475569;
  --tks-accent: #1d4ed8;
  --tks-grid-dot: rgba(29, 78, 216, 0.08);
  --tks-math-scale: 1;
  color-scheme: light;
}

html.paper {
  --tks-bg: #faf6ee;
  --tks-surface: #fffdf8;
  --tks-surface-muted: #f2eadc;
  --tks-border: #e4d9c5;
  --tks-text: #1c1917;
  --tks-text-muted: #57534e;
  --tks-accent: #b45309;
  --tks-grid-dot: rgba(180, 83, 9, 0.11);
  color-scheme: light;
}

html.dark {
  --tks-bg: #0b1120;
  --tks-surface: #131c31;
  --tks-surface-muted: #1e293b;
  --tks-border: #26344d;
  --tks-text: #f1f5f9;
  --tks-text-muted: #94a3b8;
  --tks-accent: #60a5fa;
  --tks-grid-dot: rgba(96, 165, 250, 0.1);
  color-scheme: dark;
}
```

### 2.2. Lớp tiện ích Toán học (`.math-notebook-bg` & `.tks-math-prose`)

Bổ sung vào `src/index.css`:

```css
.math-notebook-bg {
  background-image: radial-gradient(var(--tks-grid-dot) 1.15px, transparent 1.15px);
  background-size: 22px 22px;
}

.tks-math-prose {
  font-size: calc(1rem * var(--tks-math-scale));
  line-height: 1.9;
}

.tks-math-prose .katex-display {
  margin: 1rem 0;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  background-color: var(--tks-surface-muted);
  overflow-x: auto;
}
```

### 2.3. Ràng buộc an toàn KaTeX (`src/components/MathFormula.tsx` & `src/modules/vinatest/MathRenderer.tsx`)

Mọi lệnh `katex.renderToString(...)` bắt buộc truyền tùy chọn: `{ throwOnError: false, strict: false, trust: false }` để ngăn chặn XSS từ nội dung đề thi import bên ngoài.

---

## 3. Kiến Trúc Component Giao Diện Mới (Tách File Nhỏ <350 Dòng)

Để tránh làm phình to `src/App.tsx` (hiện 2.240 dòng) và `VinaTestArenaModule.tsx` (hiện 3.495 dòng), toàn bộ thành phần giao diện mới phải được tạo dưới dạng component độc lập:

| Thành phần mới | Đường dẫn tệp đề xuất | Vai trò & Chức năng chính |
| :--- | :--- | :--- |
| **Hero Bento Trang chủ** | `src/components/home/MathHubHeroBento.tsx` | Bố cục 12 cột: Cột trái (8 cols) tiêu đề + nút "Làm ngay Đề Minh Họa" + nút bật "Giấy ô ly"; Cột phải (4 cols) thẻ **"Nhịp Học Hôm Nay"** với 3 thanh tiến độ chuyên đề & nút **"Vá lỗ hổng ZPD (15 phút)"**. |
| **Bộ chỉnh Cỡ chữ & Zen Mode** | `src/components/exam/ExamFocusToolbar.tsx` | Nút bật/tắt **Chế độ Tập trung (Zen Mode)** ẩn header chính, bộ chỉnh `--tks-math-scale` (`A-` / `A+` từ `85%` đến `125%`), đồng hồ đếm ngược `IBM Plex Mono` và nút **Bảng Nháp Tay**. |
| **Đồ thị Tham số Động** | `src/components/exam/InteractiveGraphLab.tsx` | Tích hợp cùng `mafs` hoặc `<canvas>` cho câu hỏi hàm số: hiển thị thanh trượt tham số $a, b, c$ cập nhật đồ thị & điểm cực trị theo thời gian thực + nút "Đưa về đề gốc". |
| **Bảng Nháp Tay Nhanh** | `src/components/exam/MathScratchpadDrawer.tsx` | Canvas vẽ chuột/cảm ứng (`touch-none`), 3 màu bút (Xanh dương, Đỏ, Xanh lá), nút xóa nháp, nền `.math-notebook-bg`. |
| **Khối Gợi Ý ZPD Sau Nộp Bài** | `src/components/exam/ZpdRemedialCard.tsx` | Hiển thị trong màn hình kết quả khi có câu trả lời sai: đề xuất 3 câu cùng dạng nhưng giảm 1 bậc độ khó theo vùng phát triển gần (ZPD). |

---

## 4. Bộ 3 Prompt Thực Thi Tuần Tự Cho Google AI Studio

> **Khuyến nghị vận hành:** Đính kèm tệp `.md` này vào ngữ cảnh của Google AI Studio và chạy lần lượt từng Prompt dưới đây để tránh quá tải ngữ cảnh.

### Prompt 1 — Nâng Cấp Design System, Nền Giấy Ô Ly & Cỡ Chữ Toán

```text
Dựa trên tệp đặc tả `AI_STUDIO_UI_UPGRADE_SPEC_THUVIENTKS.md`, hãy thực hiện Bước 1 (Design Tokens & KaTeX Safety):
1. Cập nhật `src/index.css` với đầy đủ biến màu cho `:root`, `html.paper`, `html.dark` (bao gồm `--tks-grid-dot` và `--tks-math-scale`), thêm class `.math-notebook-bg` và `.tks-math-prose`.
2. Cập nhật `src/components/ThemeAndPwaControls.tsx` để hỗ trợ chuyển đổi mượt 3 chế độ ("Sáng", "Giấy ô ly", "Tối") và đồng bộ `meta[name="theme-color"]`.
3. Kiểm tra `src/components/MathFormula.tsx` và `src/modules/vinatest/MathRenderer.tsx`, đảm bảo mọi lệnh `katex.renderToString` đều bật `trust: false, strict: false, throwOnError: false` và áp dụng class `.tks-math-prose` cho vùng hiển thị đề bài.
4. Chạy `npm run lint` và `npm run build` để kiểm tra không phát sinh lỗi.
```

### Prompt 2 — Thiết Kế Lại Trang Chủ Hub Theo Bento Grid

```text
Dựa trên tệp đặc tả `AI_STUDIO_UI_UPGRADE_SPEC_THUVIENTKS.md`, hãy thực hiện Bước 2 (Trang chủ Hub Bento):
1. Tạo component `src/components/home/MathHubHeroBento.tsx` (<280 dòng) theo bố cục 12 cột:
   - Cột trái (8 cột): Giới thiệu ngắn gọn, nút CTA "Làm ngay Đề Minh Họa" và nút bật nhanh chế độ "Giấy ô ly chống mỏi mắt".
   - Cột phải (4 cột): Thẻ "Nhịp Học Hôm Nay" hiển thị tiến độ học tập theo chuyên đề (Hàm số, Oxyz, Xác suất) và nút tắt "Vá lỗ hổng ZPD (15 phút)".
2. Tinh gọn thẻ đề thi trong danh sách kho đề (`src/modules/vinatest/ExamCatalogBrowser.tsx` hoặc `src/App.tsx`) với nhãn phân loại màu ngữ nghĩa, icon SVG hình học tối giản và thanh lọc theo chuyên đề/từ khóa.
3. Gắn `MathHubHeroBento` vào `src/App.tsx` (giữ nguyên toàn bộ logic auth, deep-link và lazy-loading hiện có). Chạy `npm run lint` và `npm run build`.
```

### Prompt 3 — Nâng Cấp Phòng Thi Tập Trung & 4 Mô-đun Tương Tác Đột Phá

```text
Dựa trên tệp đặc tả `AI_STUDIO_UI_UPGRADE_SPEC_THUVIENTKS.md`, hãy thực hiện Bước 3 (Phòng thi Tương tác Đột phá):
1. Tạo 4 component độc lập (<350 dòng/file) trong `src/components/exam/`:
   - `ExamFocusToolbar.tsx`: Nút bật/tắt Zen Focus Mode (ẩn header chính của `App.tsx`), nút chỉnh cỡ chữ Toán (`A-` / `A+` cập nhật `--tks-math-scale`) và nút mở Bảng Nháp Tay.
   - `MathScratchpadDrawer.tsx`: Bảng nháp vẽ chuột/cảm ứng nền `.math-notebook-bg` với 3 màu bút và nút xóa nháp.
   - `InteractiveGraphLab.tsx`: Đồ thị hàm số động có thanh trượt tham số `a, b, c` cập nhật điểm cực trị theo thời gian thực + nút reset.
   - `ZpdRemedialCard.tsx`: Thẻ gợi ý 3 bài tập giảm 1 bậc độ khó hiển thị trong màn hình kết quả khi thí sinh có câu làm sai.
2. Tích hợp `ExamFocusToolbar`, `MathScratchpadDrawer`, `InteractiveGraphLab` và `ZpdRemedialCard` vào `src/components/OnlineExamRoomView.tsx` và `src/modules/vinatest/VinaTestArenaModule.tsx` mà không làm thay đổi API `/api/*` hay dữ liệu nộp bài.
3. Bổ sung nút bật/tắt nhanh mặt phẳng cắt trong `src/components/SpatialGeometry3DCanvas.tsx` khi hiển thị câu hỏi Hình học không gian.
4. Chạy `npm run lint` và `npm run build` để xác nhận toàn bộ dự án build sạch.
```

---

## 5. Checklist Kiểm Chứng Sau Khi AI Studio Hoàn Tất

* \[ \] Chuyển qua lại 3 chế độ **Sáng / Giấy ô ly / Tối** không bị vỡ tương phản chữ trên input, modal và công thức KaTeX.
* \[ \] Nút `A-` / `A+` thay đổi kích thước công thức toán mượt mà, không gây tràn ngang màn hình di động (cuộn ngang cục bộ qua `.katex-display`).
* \[ \] **Bảng Nháp Tay** vẽ mượt bằng cả chuột và cảm ứng (`touch-none`), không làm cuộn trang ngoài ý muốn trên điện thoại.
* \[ \] `npm run lint` và `npm run build` đều trả về trạng thái thành công (exit code 0).