# Hướng dẫn Đóng gói & Tích hợp Module: Trình Soạn Thảo Đề Thi Chuẩn Bộ GD&ĐT (`#exam-studio`)

> **Nguồn trích xuất:** `toankhaisang.app` — Route chuẩn: `/#exam-studio?draftId=tks-active-draft`
> **Mục đích:** Tài liệu đặc tả & đóng gói độc lập giúp tích hợp trọn bộ **Trình Soạn Thảo Đề Thi Chuẩn Bộ GD&ĐT & Học Liệu Mới** vào bất kỳ dự án React + TypeScript + Vite nào trên Google AI Studio Build (hỗ trợ cả **Express** lẫn **Cloudflare Workers + Hono + D1** hoặc chế độ **Frontend-Only / LocalStorage**).

---

## 1. Tổng quan Tính năng của Module

Module `#exam-studio` là không gian soạn đề thi & học liệu toán học kiểu Google Docs (hỗ trợ 2 chế độ: **Modal nhúng** trong Thư viện và **Tab trình duyệt toàn màn hình** tự đồng bộ nháp 2 chiều):

1. **Soạn thảo chuẩn Bộ GD&ĐT (GDPT 2018):**
   - 4 bộ khung đề chuẩn cài sẵn (`DEFAULT_MOET_EXAM_TEMPLATES`): Tốt nghiệp THPT 2025–2026 (QĐ 764 — 3 phần: 12 TN / 4 Đúng-Sai / 6 Trả lời ngắn), Tuyển sinh vào 10 (TT 30/2024), Kiểm tra định kỳ THCS (CV 7991), và Phiếu đánh giá 3 vùng ZPD (Trợ lực — Hạ trợ lực).
   - 3 chế độ hiển thị khung soạn: `split` (Soạn + Xem trước song song), `write` (Tập trung viết), `preview` (Xem trang in).
   - Thanh công cụ chèn nhanh 12 nhóm ký hiệu KaTeX (`\frac`, `\sqrt`, `\int`, `\lim`, hệ PT, vectơ, góc...) và hiển thị công thức toán thời gian thực.
2. **Đồng bộ Bản nháp đa Tab (`#exam-studio?draftId=tks-active-draft`):**
   - Tự lưu nháp vào `localStorage` theo khóa `tks_exam_studio_draft_v1:<draftId>` và đồng bộ tức thời giữa tab chính và tab soạn đề toàn màn hình qua `BroadcastChannel('tks_exam_studio_draft_sync_v1')` + sự kiện `storage`.
3. **4 Công cụ Minh họa Nâng cao (chỉnh vị trí & kích thước 25%–100%):**
   - **Hình học Không gian 3D (`geometry_3d`):** Three.js WebGL (Chóp, Tứ diện, Lăng trụ, Lập phương, Nón, Trụ, Cầu, nét đứt tự động, góc chuẩn SGK 3/4) chụp ảnh sắc nét chèn vào đề.
   - **Đồ thị Hàm số 2D (`graph_2d`):** Tương tác bằng `mafs` + bộ sinh SVG thuần (`buildFunction2DGraphSvgDataUrl`) sắc nét khi in/xuất Word.
   - **Bảng biến thiên · Vẽ tay · Khung tự luận (`variation_sketch`):** Bộ sinh SVG Bảng biến thiên $x, y', y$, canvas vẽ tay hình phẳng, và khung dòng kẻ/ô ly tự luận.
   - **Mã QR Phòng thi trực tuyến (`meet_qr`):** Bộ sinh SVG QR thuần (`buildQrSvgDataUrl`) gắn góc đề giấy/PDF để học sinh quét vào phòng thi.
   - Cú pháp nhúng độc lập trong Markdown:
     `[[HINH:<id>|align=left|center|right|float-right|width=65|caption=Hình 1. Minh họa]]`
4. **Phân trang, Cá nhân hóa Trang in & Lưu Mẫu In (Free vs Pro):**
   - Phân trang tự động theo khổ giấy (`A4` / `A5`), hướng giấy (`portrait` / `landscape`), số cột (`1` / `2`), cỡ chữ (`10–16pt`), lề `mm`, quốc hiệu/tiêu đề Sở–Trường–Mã đề, ô điểm/lời phê, đánh số trang, ngắt trang thủ công (`---PAGEBREAK---` hoặc `[[NGAT_TRANG]]`).
   - Chọn dải trang cần in (ví dụ `1-2, 4` hoặc toàn bộ), in trực tiếp qua **hidden same-origin `<iframe>`** (chạy an toàn trong iframe AI Studio, không dùng `window.open`).
   - Gói Pro: Logo trường, Watermark chìm, tự tách **Trang Phiếu tô trắc nghiệm (OMR)** và **Trang Đáp án & Thang điểm**, lưu không giới hạn mẫu in.
5. **Xuất file & Chia sẻ đa nền tảng:**
   - Xuất trực tiếp **MS Word (`.doc`)** có nhúng toàn bộ hình minh họa SVG/PNG (`downloadExamAsWordDoc`).
   - Tải lên **Google Drive** (tự chuyển thành Google Docs chỉnh sửa được) & mở **Google Picker** chọn học liệu.
   - Chia sẻ đa nền tảng (Zalo, Facebook, Liên kết, QR) & Lưu vào Thư viện / Phát hành đề vào Phòng thi Online.
6. **Tích hợp tùy chọn:** Máy tính khoa học chuẩn Bộ GD&ĐT (Casio/Vinacal/Flexio) & AI Agent sinh/trộn mã đề theo hạn mức gói (đi qua công tắc phân quyền Admin).

---

## 2. Bản đồ Tệp nguồn cần Trích xuất (Copy Checklist)

### 2.1. Nhóm Lõi Bắt buộc (9 tệp — đủ chạy toàn bộ `#exam-studio`)

| STT | Tệp nguồn trong dự án gốc | Vai trò |
| :---: | :--- | :--- |
| 1 | `src/components/StandaloneExamStudioPage.tsx` | Vỏ trang toàn màn hình đọc `draftId` từ hash `#exam-studio?draftId=...`, tải thư mục & gắn `MathExamAuthoringStudio` |
| 2 | `src/components/MathExamAuthoringStudio.tsx` | Thành phần chính của Trình soạn đề (Editor, Live Preview, Thanh công cụ KaTeX, Mẫu in, Xuất `.doc`/PDF, AI Agent, Giao bài) |
| 3 | `src/components/ExamIllustrationStudioModal.tsx` | Hộp thoại 4 công cụ vẽ minh họa & căn chỉnh vị trí/kích thước hình |
| 4 | `src/utils/examExportAndPrint.ts` | Động cơ **100% TypeScript thuần** (0 LLM, 0 Node): phân trang, build HTML in/Word, in qua iframe ẩn, sinh SVG Bảng biến thiên / Đồ thị 2D / Khung tự luận / QR, đồng bộ nháp `BroadcastChannel` |
| 5 | `src/utils/qrSvgGenerator.ts` | Bộ sinh mã QR dạng SVG thuần không cần thư viện ngoài |
| 6 | `src/types/examStudioAndCommerce.ts` | Toàn bộ kiểu dữ liệu đề thi, `PrintTemplateProfile`, `ExamEmbeddedFigure`, `ExamStudioDraftPayload`, 4 mẫu đề Bộ GD&ĐT & gói AI Agent |
| 7 | `src/types/platformGovernance.ts` | Khai báo 9 công tắc tính năng `ExamStudioFeatureKey`, `ExamStudioFeaturePolicy`, hàm `isExamStudioFeatureAllowed()` |
| 8 | `src/types/library.ts` | Kiểu dữ liệu Thư viện (`LibraryFolder`, `LibraryResourceType`, `LIBRARY_GRADE_OPTIONS`, `LIBRARY_TYPE_META`) |
| 9 | `src/components/MathFormula.tsx` | Component bọc `katex.renderToString()` an toàn (chặn XSS, hỗ trợ inline & block) |

### 2.2. Nhóm Phụ trợ Tùy chọn (Bật/Tắt theo nhu cầu dự án đích)

| Tệp nguồn | Chức năng bổ sung | Nếu dự án đích chưa cần |
| :--- | :--- | :--- |
| `src/components/SpatialGeometry3DCanvas.tsx` + `src/types/spatialGeometry.ts` | Tab vẽ Hình học 3D (Three.js) | Có thể thay tab 1 bằng placeholder hoặc tắt cờ `geometry3dInsert` |
| `src/components/MoetCalculatorWidget.tsx` | Máy tính cầm tay giả lập trên thanh công cụ | Ẩn nút mở Máy tính trong `MathExamAuthoringStudio.tsx` |
| `src/components/SocialShareKitModal.tsx` | Modal chia sẻ Zalo/Facebook/Link/QR | Dùng `navigator.clipboard.writeText()` hoặc tắt cờ `multiPlatformShare` |
| `src/services/googleDriveBoardService.ts` | Kết nối OAuth Google Drive & Google Picker | Chỉ bật khi dự án đích đã cấu hình Firebase Google Auth + Drive Scopes |
| `src/services/platformGovernanceService.ts` | Tải cấu hình 9 cờ tính năng từ `/api/platform/config` | Có thể fallback trực tiếp về `createDefaultExamStudioFeaturePolicy()` |
| `src/components/OnlineExamGradingModal.tsx` + `src/components/GoogleMeetExamStage.tsx` | Cho học sinh làm đề online & chấm duyệt điểm | Chỉ cần khi dự án đích có luồng phát hành & nộp bài thi |

---

## 3. Thư viện NPM & CSS cần Cài đặt ở Dự án Đích

Chạy **1 lệnh duy nhất** cài đặt gói runtime (bỏ `three` / `@types/three` nếu không dùng tab 3D, bỏ `firebase` nếu dùng Auth riêng):

```bash
npm install lucide-react katex mafs three @types/three
```

Import CSS toàn cục (trong `src/main.tsx` hoặc `src/index.css`):

```ts
import 'katex/dist/katex.min.css';
import 'mafs/core.css';
```

> **Lưu ý Tailwind CSS v4:** Đảm bảo tệp CSS gốc có `@import "tailwindcss";`. Toàn bộ giao diện module dùng Tailwind utility classes chuẩn, không cần tệp CSS tùy biến ngoài.

---

## 4. Hợp đồng Dữ liệu Cốt lõi & Cú pháp Marker

### 4.1. Cú pháp nhúng hình minh họa & ngắt trang trong Markdown

| Cú pháp (đặt trên 1 dòng riêng) | Ý nghĩa |
| :--- | :--- |
| `[[HINH:fig-123\|align=center\|width=65\|caption=Hình 1. Khối chóp S.ABCD]]` | Chèn hình minh họa có `id = fig-123`, căn `left \| center \| right \| float-right`, rộng `25..100%` cột in |
| `---PAGEBREAK---` hoặc `[[NGAT_TRANG]]` | Ép ngắt sang trang in mới ngay tại vị trí con trỏ |
| `## ĐÁP ÁN` hoặc `## HƯỚNG DẪN CHẤM` | Khi bật `includeAnswerKeyPage` (Pro), toàn bộ nội dung từ tiêu đề này trở xuống tự động tách sang trang Đáp án riêng ở cuối đề |

### 4.2. Cấu trúc Bản nháp Đồng bộ (`ExamStudioDraftPayload`)

```ts
export interface ExamStudioDraftPayload {
  draftId: string;                     // Mặc định: 'tks-active-draft'
  title: string;
  grade: string;                       // VD: 'Lớp 12'
  folderId: string;
  groupName: string;
  accessLevel: 'free' | 'member';
  durationMinutes: number;
  summary: string;
  contentMarkdown: string;             // Nội dung đề + marker [[HINH:...]]
  latexFormula: string;                // Công thức trích xuất nhanh
  sourceDocUrl: string;                // Link Google Docs sau khi xuất Drive
  selectedTemplateId: string;          // ID khung đề Bộ GD&ĐT
  embeddedFigures: ExamEmbeddedFigure[];
  printTemplate: PrintTemplateProfile;
  publishAsOnlineExam: boolean;
  meetRoomId: string;
  updatedAt: string;
}
```

### 4.3. Cấu trúc Mẫu Trang In (`PrintTemplateProfile`)

```ts
export interface PrintTemplateProfile {
  id: string;
  name: string;
  ownerEmail: string;
  paperSize: 'A4' | 'A5';
  orientation: 'portrait' | 'landscape';
  marginsMm: { top: number; bottom: number; left: number; right: number };
  columns: 1 | 2;
  fontFamily: 'serif' | 'sans';
  fontSizePt: number;                  // 10..16
  departmentHeader: string;            // VD: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO'
  schoolHeader: string;                // VD: 'TRƯỜNG THPT ...'
  examTitleBanner: string;
  examCodeLabel: string;               // VD: 'Mã đề: 101'
  durationLabel: string;
  showStudentInfoLines: boolean;
  showScoreBox: boolean;
  showPageNumbers: boolean;
  footerNote: string;
  // Tính năng Pro:
  logoDataUrl?: string;                // data:image/png|jpeg|svg+xml (được kiểm định an toàn)
  watermarkText?: string;
  includeAnswerKeyPage: boolean;
  includeOmrBubbleSheet: boolean;
  isDefault?: boolean;
  updatedAt: string;
}
```

---

## 5. Gắn Route Toàn màn hình `#exam-studio?draftId=...` vào `App.tsx`

### 5.1. Nhận diện Hash Route & Render Lazy

```tsx
import React, { Suspense, lazy, useEffect, useState } from 'react';

const StandaloneExamStudioPage = lazy(() =>
  import('./components/StandaloneExamStudioPage').then((m) => ({
    default: m.StandaloneExamStudioPage,
  }))
);

function isExamStudioHash(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hash || '';
  return h.startsWith('#exam-studio') || h.startsWith('#soan-de');
}

// Trong component App chính:
const [isExamStudio, setIsExamStudio] = useState<boolean>(isExamStudioHash);

useEffect(() => {
  const onHashChange = () => setIsExamStudio(isExamStudioHash());
  window.addEventListener('hashchange', onHashChange);
  return () => window.removeEventListener('hashchange', onHashChange);
}, []);

if (isExamStudio) {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Đang mở Trình soạn đề thi...</div>}>
      <StandaloneExamStudioPage
        authUser={currentUser}
        isVerifiedAdmin={isAdmin}
        onBackToLibrary={() => {
          window.location.hash = '';
          setIsExamStudio(false);
        }}
      />
    </Suspense>
  );
}
```

### 5.2. Mở Trình soạn đề ở Tab mới từ bất kỳ trang nào

Dùng thẻ `<a target="_blank" rel="noopener noreferrer">` (tránh `window.open` bị chặn trong iframe):

```tsx
<a
  href="/#exam-studio?draftId=tks-active-draft"
  target="_blank"
  rel="noopener noreferrer"
  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2D52] text-white text-sm font-semibold"
>
  Mở Trình Soạn Đề Thi (Tab mới)
</a>
```

---

## 6. Cơ sở Dữ liệu SQLite / Cloudflare D1 (Schema Độc lập)

Chạy tệp migration sau trên Cloudflare D1 (`wrangler d1 execute <DB> --file=exam_studio.sql`) hoặc SQLite/Postgres tương đương:

```sql
-- 1. Khung đề thi chuẩn Bộ GD&ĐT
CREATE TABLE IF NOT EXISTS tks_exam_templates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  grade TEXT NOT NULL DEFAULT '',
  subject_topic TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 45,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Mẫu trang in cá nhân hóa (A4/A5, 1/2 cột, Logo, Watermark, OMR)
CREATE TABLE IF NOT EXISTS exam_print_templates (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  name TEXT NOT NULL,
  paper_size TEXT NOT NULL DEFAULT 'A4' CHECK (paper_size IN ('A4', 'A5')),
  orientation TEXT NOT NULL DEFAULT 'portrait' CHECK (orientation IN ('portrait', 'landscape')),
  columns_count INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exam_print_templates_owner
  ON exam_print_templates (owner_email, updated_at DESC);

-- 3. Bài thi đã phát hành tới lớp / Phòng thi Online
CREATE TABLE IF NOT EXISTS tks_exam_assignments (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  class_name TEXT NOT NULL DEFAULT '',
  due_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 4. Bài làm học sinh nộp & kết quả chấm/duyệt
CREATE TABLE IF NOT EXISTS tks_exam_submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  score REAL NOT NULL DEFAULT 0,
  max_score REAL NOT NULL DEFAULT 10,
  approval_status TEXT NOT NULL DEFAULT 'pending',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tks_exam_submissions_assignment
  ON tks_exam_submissions (assignment_id, created_at DESC);
```

---

## 7. Đặc tả API Backend (13 Endpoints — Hono Edge / Express)

> **Chế độ dự phòng không cần Backend (Frontend-Only):** Nếu dự án đích chưa có Backend, `MathExamAuthoringStudio` vẫn hoạt động đầy đủ các tính năng **soạn đề, KaTeX, 4 khung Bộ GD&ĐT mặc định, chèn 4 loại hình minh họa, phân trang, in PDF qua iframe, tải Word `.doc` và tự lưu nháp `localStorage`**. Bổ sung các endpoint dưới đây khi cần lưu đồng bộ đa thiết bị, mẫu in cá nhân hóa và AI Agent:

| Method | Endpoint | Phân quyền | Chức năng |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/exam-studio/templates` | Public / Auth | Trả danh sách khung đề chuẩn (`{ templates: MoetExamTemplate[] }`) |
| `POST` | `/api/exam-studio/templates` | Staff / Admin | Lưu thêm khung đề mẫu mới của trường/giáo viên |
| `GET` | `/api/exam-studio/print-templates` | Auth | Lấy mẫu trang in mặc định + mẫu cá nhân của `owner_email` |
| `POST` | `/api/exam-studio/print-templates` | Staff / Admin | Tạo/cập nhật mẫu trang in (giới hạn `freeMaxSavedPrintTemplates = 1` cho gói Thường, không giới hạn cho Pro/Admin) |
| `DELETE` | `/api/exam-studio/print-templates/:id` | Staff / Admin | Xóa mẫu trang in cá nhân (chặn xóa mẫu mặc định `is_default = 1`) |
| `GET` | `/api/exam-studio/assignments` | Public / Auth | Danh sách đề đã giao làm bài trực tuyến |
| `POST` | `/api/exam-studio/assignments` | Staff / Admin | Phát hành đề đang soạn thành bài thi trực tuyến / Phòng thi Meet |
| `POST` | `/api/exam-studio/submissions` | Auth (Student) | Học sinh nộp bài làm (`assignmentId`, `answers`, chấm tự động câu khách quan) |
| `PUT` | `/api/exam-studio/submissions/:id/approve` | Staff / Admin | Giáo viên duyệt điểm & lời phê cuối cùng |
| `GET` | `/api/exam-studio/agent-state` | Auth | Lấy gói cước AI hiện tại (`TeacherAgentLicense`) và danh sách gói `AiAgentPlanSpec[]` |
| `POST` | `/api/exam-studio/ai-generate-exam` | Staff / Admin | Gọi Gemini (server-side `GEMINI_API_KEY`) sinh đề / trộn 4 mã đề theo ma trận Bộ GD&ĐT (tự trừ quota tháng) |
| `POST` | `/api/exam-studio/agent-request-upgrade` | Staff | Giáo viên gửi yêu cầu nâng cấp lên gói Pro |
| `POST` | `/api/exam-studio/agent-approve` | Admin | Admin duyệt kích hoạt gói Pro & cấp hạn mức mới |
| `GET/POST` | `/api/library`, `/api/library/resources` | Public / Staff | Tải danh mục thư mục & lưu đề đang soạn vào Thư viện Học liệu |

---

## 8. Hệ thống 9 Công tắc Phân quyền Tính năng (Miễn phí vs Pro)

Admin có thể bật/tắt độc lập từng công cụ cho tài khoản Thường (`free`) và Trả phí (`pro`) qua `ExamStudioFeaturePolicy` (lưu trong `/api/platform/config`):

| Key (`ExamStudioFeatureKey`) | Mô tả | Mặc định Free | Mặc định Pro |
| :--- | :--- | :---: | :---: |
| `openInNewTab` | Mở toàn màn hình ở Tab mới (`#exam-studio`) | Bật | Bật |
| `geometry3dInsert` | Chèn Hình học 3D tương tác (Three.js) | Tắt | Bật |
| `graph2dInsert` | Chèn Đồ thị 2D chuẩn SGK (`mafs` + SVG) | Bật | Bật |
| `variationTableAndSketch` | Bảng biến thiên · Vẽ tay · Khung tự luận | Bật | Bật |
| `meetExamQrInsert` | Chèn Mã QR Phòng thi trực tuyến | Bật | Bật |
| `advancedPrintTemplates` | Logo trường, Watermark chìm & lưu không giới hạn mẫu in (Free tối đa 1 mẫu) | Tắt | Bật |
| `answerKeyAndOmrExport` | Tách trang Phiếu tô trắc nghiệm (OMR) & Trang Đáp án | Tắt | Bật |
| `wordAndDriveExport` | Tải `.doc` & đẩy thẳng thành Google Docs trên Drive | Bật | Bật |
| `multiPlatformShare` | Chia sẻ đa nền tảng (Zalo, Facebook, Link, QR) | Bật | Bật |

---

## 9. Ràng buộc Bảo mật & Kỹ thuật Bắt buộc khi Tích hợp

1. **Chống XSS tuyệt đối trong HTML In / Word `.doc`:**
   - Mọi chuỗi người dùng nhập đều đi qua `escapeHtml()`.
   - Mọi hình ảnh/logo nhúng đều đi qua `isSafeDataImageUrl()`: chỉ chấp nhận `data:image/png|jpeg|webp;base64,...` hoặc `data:image/svg+xml;charset=utf-8,...` không chứa `<script>`, `on*=`, `javascript:` và dung lượng `< 4MB`.
2. **An toàn cho môi trường iframe AI Studio:**
   - Tính năng in sử dụng `printExamViaHiddenIframe()` (tạo `<iframe>` ẩn cùng nguồn rồi gọi `iframe.contentWindow.print()`), không dùng `window.open()` hay `window.alert()`.
   - Mọi thao tác chuyển tab mở mới dùng `<a href="/#exam-studio?draftId=..." target="_blank" rel="noopener noreferrer">`.
3. **Bảo mật AI & OAuth:**
   - Tuyệt đối không đặt `GEMINI_API_KEY` ở Frontend; mọi lời gọi sinh đề AI phải đi qua route server `/api/exam-studio/ai-generate-exam` (đã xác thực quyền Staff/Admin và kiểm tra quota).
   - Access token Google Drive chỉ giữ trong bộ nhớ RAM (`cachedDriveAccessToken` trong `googleDriveBoardService.ts`), tuyệt đối không lưu vào `localStorage`/`sessionStorage`.
4. **Hiệu năng & Tách biệt Lõi Thuần:**
   - Toàn bộ `src/utils/examExportAndPrint.ts` và `src/utils/qrSvgGenerator.ts` viết bằng TypeScript thuần chuẩn Web Standard (0 LLM SDK, 0 Node.js built-ins), biên dịch sạch trên cả trình duyệt và Cloudflare Workers.
5. **Tùy biến Thương hiệu cho Dự án Đích:**
   - Khi chuyển sang dự án mới, chỉ cần đổi các hằng số mặc định trong `createDefaultPrintTemplateProfile()` (`schoolHeader`, `footerNote`), `DEFAULT_MOET_EXAM_TEMPLATES`, và URL gốc trong `buildMeetExamQrFigureDataUrl()`.

---

## 10. Prompt Mẫu Tích Hợp Nhanh trên Google AI Studio Build

> **Cách dùng:** Mở dự án đích của bạn trên Google AI Studio Build, đính kèm tệp `EXAM_STUDIO_PORTABLE_GUIDE.md` này (và nếu muốn giữ y nguyên giao diện gốc, đính kèm thêm các tệp trong mục 2.1), sau đó dán prompt sau:

```text
Đọc kỹ tệp hướng dẫn đính kèm `EXAM_STUDIO_PORTABLE_GUIDE.md` và tích hợp hoàn chỉnh module
"Trình Soạn Thảo Đề Thi Chuẩn Bộ GD&ĐT & Học Liệu Mới" vào dự án hiện tại của tôi mà KHÔNG làm hỏng các tính năng đang có:

1. Cài đặt các gói cần thiết (`lucide-react`, `katex`, `mafs`, `three`, `@types/three`) và import CSS cho KaTeX + Mafs.
2. Tạo đầy đủ các tầng theo đặc tả trong tài liệu:
   - Types: `src/types/examStudioAndCommerce.ts`, `src/types/platformGovernance.ts` (9 cờ tính năng Free vs Pro), `src/types/library.ts`.
   - Core thuần: `src/utils/qrSvgGenerator.ts` và `src/utils/examExportAndPrint.ts` (phân trang A4/A5 1-2 cột, in qua iframe ẩn, xuất Word `.doc`, sinh SVG đồ thị 2D / bảng biến thiên / khung tự luận / QR, đồng bộ nháp `BroadcastChannel` + `localStorage`).
   - UI Components: `src/components/MathFormula.tsx`, `src/components/ExamIllustrationStudioModal.tsx` (4 công cụ minh họa có chỉnh căn lề & kích thước 25-100%), `src/components/MathExamAuthoringStudio.tsx`, và `src/components/StandaloneExamStudioPage.tsx`.
3. Gắn hash route toàn màn hình `/#exam-studio?draftId=tks-active-draft` vào `src/App.tsx` (lazy load) và thêm nút mở trình soạn đề ở tab mới vào giao diện hiện tại.
4. Nếu dự án có Backend (Express hoặc Cloudflare Hono/D1), thêm các bảng SQL (mục 6) và các tuyến `/api/exam-studio/*` (mục 7) có xác thực quyền phía server; nếu chưa có Backend, đảm bảo toàn bộ luồng soạn đề, xem trước, lưu nháp, lưu mẫu in cục bộ, in PDF và xuất `.doc` chạy mượt ở chế độ Frontend-Only.
5. Tuân thủ nghiêm bảo mật (escapeHtml, kiểm định data:image an toàn, không dùng window.open/window.alert, không lộ API key ra client) và giữ nguyên tên thương hiệu của dự án hiện tại thay cho thông tin mẫu.
```
