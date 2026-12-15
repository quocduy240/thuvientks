# Kế Hoạch Nâng Cấp Dự Án `thuvientks` Dành Cho Google AI Studio

> **Mục tiêu tài liệu:** Bản kế hoạch thực thi từng pha (Phase-by-Phase Execution Plan) được thiết kế tối ưu để đưa trực tiếp vào **Google AI Studio**, giúp tái cấu trúc dự án **Toán Khai Sáng** (`quocduy240/thuvientks`) thành kiến trúc Modular Monolith gọn nhẹ, chuẩn Cloudflare Workers (`wrangler.jsonc`), không bị tràn ngữ cảnh (context overflow) và không phát sinh lỗi hồi quy.

---

## 1. Bối Cảnh & Chẩn Đoán Hiện Trạng Mã Nguồn

| Hạng mục | Hiện trạng đo được | Vấn đề khi chỉnh sửa trên AI Studio |
| :--- | :--- | :--- |
| **Backend Gateway** | `src/worker.ts` (3.324 dòng) + `server.ts` (2.840 dòng) | Lặp logic routing giữa Worker & Express; vượt ngưỡng token tối ưu của AI Studio, dễ lệch contract khi thêm API mới. |
| **Frontend God Files** | `VinaTestArenaModule.tsx` (3.495 dòng), `ClassroomEcosystemPanel.tsx` (3.306 dòng), `AdminGovernancePanel.tsx` (3.304 dòng), `TeacherStudioPanel.tsx` (2.827 dòng), `App.tsx` (2.240 dòng), `VnEduParentConnectPortal.tsx` (2.166 dòng) | Sửa 1 tính năng nhỏ phải nạp cả file >2.000 dòng, dễ bị AI Studio cắt cụt code hoặc làm gãy state liên quan. |
| **Tài nguyên thừa trong `public/`** | `public/assets/aistudio/` (1,4 MB, 21 file `.md`, `.tsx`, `.ts`, `.json`, `.mjs`) | Không được `src/` hay `index.html` tham chiếu nhưng Vite vẫn copy vào `dist/` và phục vụ công khai + cache PWA. |
| **Dữ liệu tĩnh phình bundle** | `src/App.tsx` import tĩnh `vinatest-seed-data.json` (203 KB); các file seed khác gồm `exam-catalog-2067.json` (1,2 MB), `azota-seed-data.json` (715 KB); `vite.config.ts` đặt `maximumFileSizeToCacheInBytes = 10 MB` | Tăng thời gian tải lần đầu trên di động và phình dung lượng PWA Workbox precache. |
| **Lệch Schema D1** | `schema.sql` (root) và `cloudflare/d1/schema.sql` khác nhau ở các cột mới của bảng `users` (`access_status`, `plan_tier`, `identity_status`...) và `exams` (`slug`, `content_hash`, `approval_status`) | Nguy cơ chạy nhầm file khi `wrangler d1 execute` gây lỗi cột trên Production. |
| **Render KaTeX & Cron AI** | `MathFormula.tsx` & `MathRenderer.tsx` dùng `dangerouslySetInnerHTML`; Cron `*/15 * * * *` gọi thẳng `runAutonomousAiSolverBatch` | Cần khóa `trust: false` cho KaTeX chống XSS từ đề import ngoài; cần lock/backoff để Cron không chạy trùng hoặc dính HTTP 429. |

---

## 2. Quy Tắc Bất Biến Cho AI Studio (Guardrails)

Khi giao bất kỳ pha nào bên dưới cho Google AI Studio, luôn đính kèm 5 ràng buộc sau:

1. **Thuần Web Standard trên Cloudflare Workers:** Tuyệt đối không import `node:fs`, `node:path`, `node:os`, `express` trong `src/worker.ts` hoặc `src/worker/**`. Chỉ dùng Web Standard APIs (`Request`, `Response`, `crypto.subtle`, `fetch`), D1, KV, R2 và `hono`.
2. **Giữ nguyên 100% API Contract:** Không tự ý đổi URL endpoint (`/api/cf/*`, `/api/ai-*`, `/api/cv7991/*`, `/api/items`, `/api/upload`) hay cấu trúc JSON response để Frontend hiện tại không bị gãy.
3. **Giới hạn kích thước tệp mới:** Mỗi file router hoặc component tách mới giữ dưới **350–400 dòng**.
4. **Không tự sinh dữ liệu giả:** Giữ nguyên cấu trúc dữ liệu thật trong `schema.sql`, `vinatest-seed-data.json` và `exam-catalog-2067.json`.
5. **Kiểm chứng bắt buộc sau mỗi pha:** Chạy `npm run lint` (`tsc --noEmit`) và `npm run build` (`vite build`) đạt 0 lỗi trước khi chuyển sang pha tiếp theo.

---

## 3. Lộ Trình Nâng Cấp 5 Pha & Prompt Thực Thi Cho AI Studio

### Pha 1: Dọn Dẹp Tài Nguyên Thừa, Hợp Nhất D1 Schema & Tối Ưu Bundle

* **Mục tiêu:** Cắt bỏ 1,4 MB file chết khỏi `dist/`, khóa 1 nguồn schema D1 duy nhất, giảm dung lượng tải ban đầu của PWA.
* **Tệp tác động:** `public/assets/aistudio/`, `cloudflare/d1/schema.sql`, `schema.sql`, `src/App.tsx`, `vite.config.ts`.
* **Prompt dán vào AI Studio:**

```text
Thực hiện Pha 1 (Dọn dẹp tài nguyên & Tối ưu Bundle) cho dự án thuvientks:
1. Di chuyển toàn bộ thư mục `public/assets/aistudio` sang `docs/aistudio-archive` (nằm ngoài `public/`) để Vite không đóng gói vào `dist/`.
2. Xóa `cloudflare/d1/schema.sql`, giữ `schema.sql` ở thư mục gốc làm nguồn chân lý duy nhất cho D1. Cập nhật mọi tham chiếu trong `scripts/cloudflare-migrate.mjs` hoặc README nếu có trỏ tới `cloudflare/d1/schema.sql`.
3. Trong `src/App.tsx`, xóa static import `import seedDataRaw from "./modules/vinatest/vinatest-seed-data.json"`. Thay bằng tải dữ liệu bất đồng bộ từ `/api/cf/snapshot` và chỉ fallback sang `await import("./modules/vinatest/vinatest-seed-data.json")` khi API không phản hồi hoặc offline.
4. Trong `vite.config.ts`, giảm `workbox.maximumFileSizeToCacheInBytes` xuống `2 * 1024 * 1024` (2 MB).
5. Chạy `npm run lint` và `npm run build`, đảm bảo build sạch và thư mục `dist/` không còn `assets/aistudio`.
```

---

### Pha 2: Tái Cấu Trúc `src/worker.ts` Sang Hono Modular Routers

* **Mục tiêu:** Thay thế 3.324 dòng điều hướng `if (pathname === ...)` thủ công trong `src/worker.ts` bằng các Hono router nhỏ gọn (tận dụng `hono ^4.13.23` đã cài sẵn trong `package.json`).
* **Cấu trúc đích:**
  * `src/worker/middleware/corsAndAuth.ts` (CORS `DEFAULT_ALLOWED_ORIGINS`, verify `ADMIN_TOKEN` cookie, verify Firebase JWT `RS256`).
  * `src/worker/routes/healthAndAssets.ts` (`/api/health`, `/api/files`, `/api/items`).
  * `src/worker/routes/uploadAndR2.ts` (`/api/upload`, `/api/cf/admin/mirror-media`, `/api/cf/admin/seed-d1`).
  * `src/worker/routes/memberAndVnedu.ts` (`/api/cf/member/*`, `/api/cf/admin/member-access`, `/api/cf/vnedu/*`, `/api/cf/webhooks/vietqr`, `/api/cf/embed/token`).
  * `src/worker/routes/aiGateway.ts` (`/api/ai-tutor`, `/api/ai-remix-question`, `/api/ai-grade-*`, `/api/ai-lesson-plan`, `/api/ai-admin-report`, `/api/parent-report/dispatch`).
  * `src/worker.ts` (<250 dòng): Chỉ mount các Hono routers trên cùng với `createCv7991HonoApp()`, `handleWorkerLibraryRoutes`, `handleAiSolutionAndStudioWorkerRoutes`, phục vụ `env.ASSETS` và xử lý `scheduled()`.
* **Prompt dán vào AI Studio:**

```text
Thực hiện Pha 2 (Chia nhỏ `src/worker.ts` sang Hono Modular Routers):
1. Tạo `src/worker/middleware/corsAndAuth.ts` chứa `buildCorsHeaders`, `jsonResponse`, xác thực `ADMIN_TOKEN` / HttpOnly cookie và xác thực Firebase JWT (`RS256` qua JWKS) trích xuất từ `src/worker.ts`.
2. Tách các nhóm route trong `src/worker.ts` thành 4 Hono router thuần Web Standard (<350 dòng/file) đặt trong `src/worker/routes/`: `healthAndAssets.ts`, `uploadAndR2.ts`, `memberAndVnedu.ts`, `aiGateway.ts`.
3. Rút gọn `src/worker.ts` xuống còn entry point mount các Hono routers kể trên, giữ nguyên mount `createCv7991HonoApp()`, `handleWorkerLibraryRoutes`, `handleAiSolutionAndStudioWorkerRoutes`, fallback `env.ASSETS` cho SPA và hàm `scheduled()`.
4. Tuyệt đối không dùng API của Node.js (`fs`, `path`, `os`, `express`) trong `src/worker/**` và giữ nguyên 100% URL path, HTTP status và JSON payload. Chạy `npm run lint` xác nhận không có lỗi TypeScript.
```

---

### Pha 3: Băm Nhỏ 2 "God Components" Lớn Nhất (`VinaTestArenaModule.tsx` & `App.tsx`)

* **Mục tiêu:** Đưa `VinaTestArenaModule.tsx` (3.495 dòng) và `App.tsx` (2.240 dòng) về mô hình Container + Custom Hooks + Presentational Components (<400 dòng/file).
* **Prompt dán vào AI Studio (chia làm 2 lượt chạy nối tiếp):**

```text
Thực hiện Pha 3A (Tách `src/modules/vinatest/VinaTestArenaModule.tsx`):
1. Tạo hook `src/modules/vinatest/hooks/useExamSession.ts` đóng gói state làm bài 3 phần (12-4-6), đồng hồ đếm ngược, auto-save vào IndexedDB (`indexedDbStore.ts`) và logic nộp/chấm điểm.
2. Tách giao diện trong `VinaTestArenaModule.tsx` thành các component thuần UI (<350 dòng/file) trong `src/modules/vinatest/components/`: `ExamHeaderBar.tsx`, `QuestionViewport.tsx`, `AnswerSheetSidebar.tsx`, `ExamResultSummary.tsx`, `AiTutorDrawer.tsx`.
3. `VinaTestArenaModule.tsx` chỉ còn giữ vai trò container nối `useExamSession` với các component con. Giữ nguyên toàn bộ props, CSS classes và hành vi người dùng. Chạy `npm run lint` và `npm run build`.
```

```text
Thực hiện Pha 3B (Làm mỏng `src/App.tsx`):
1. Tách cấu hình tab điều hướng và metadata các phân hệ ra `src/app/navigationConfig.ts`.
2. Tạo `src/app/useDeepLinkAndAuth.ts` quản lý deep-link (`?exam=`, `?report=`, `?embed=`, `?share=`, `#exam-studio`) và listener `onAuthStateChanged` + đồng bộ profile Firestore/Cloudflare.
3. Tạo `src/app/ModalRegistry.tsx` gom các modal dùng chung (`TeacherStudentHandbookModal`, `SharedResourceViewerModal`, `EdgeAdminWarehouseModal`, `MemberRegistrationModal`, `SocialShareKitModal`).
4. Rút gọn `src/App.tsx` xuống dưới 450 dòng, giữ nguyên `lazyWithRetry` cho toàn bộ các module lớn. Chạy `npm run lint` và `npm run build`.
```

---

### Pha 4: Tách `Ecosystem` & `VnEdu` Panels (Áp Dụng Mẫu Tương Tự)

* **Mục tiêu:** Xử lý 4 file >2.100 dòng còn lại theo cùng chuẩn `hooks/ + components/`:
  1. `src/modules/ecosystem/ClassroomEcosystemPanel.tsx` (3.306 dòng)
  2. `src/modules/ecosystem/AdminGovernancePanel.tsx` (3.304 dòng)
  3. `src/modules/ecosystem/TeacherStudioPanel.tsx` (2.827 dòng)
  4. `src/modules/vnedu-parent/VnEduParentConnectPortal.tsx` (2.166 dòng)
* **Prompt mẫu dán vào AI Studio (thay `<TênFile>` cho từng lượt):**

```text
Thực hiện Pha 4 (Tách module `<TênFile>`):
Đọc tệp `<ĐườngDẫnTệp>`, tách toàn bộ state/fetch/Firestore listeners sang custom hook trong `hooks/` và chia phần giao diện JSX thành 3–4 sub-components độc lập theo từng tab/chức năng trong `components/` (mỗi file <400 dòng). Tệp gốc chỉ làm wrapper điều phối và giữ nguyên toàn bộ props xuất ra ngoài. Kiểm tra bằng `npm run lint` và `npm run build`.
```

---

### Pha 5: Gia Cố Bảo Mật KaTeX, KV Cache AI & Idempotency Cho Cron

* **Mục tiêu:** Bịt lỗ hổng XSS khi import đề từ ngoài, giảm chi phí Gemini API bằng KV cache và chống chạy đè Cron.
* **Prompt dán vào AI Studio:**

```text
Thực hiện Pha 5 (Gia cố Bảo mật & Tối ưu AI Edge):
1. Trong `src/components/MathFormula.tsx` và `src/modules/vinatest/MathRenderer.tsx`, kiểm tra tất cả lệnh gọi `katex.renderToString`, bắt buộc truyền `{ throwOnError: false, strict: false, trust: false }` và đảm bảo chuỗi đầu vào không chứa thẻ HTML thô trước khi render qua `dangerouslySetInnerHTML`.
2. Trong `src/worker/routes/aiGateway.ts` (endpoint `/api/ai-tutor`), thêm lớp cache KV theo khóa `ai_tutor:<fnv1a_hash(questionId + prompt)>` với TTL 7 ngày (`expirationTtl: 604800`) cho các câu hỏi thuộc ngân hàng đề công khai, bỏ qua cache khi có ngữ cảnh bài làm riêng của học sinh.
3. Trong `src/infrastructure/cloudflare/aiSolutionAndStudioWorkerRoutes.ts`, bổ sung khóa phân tán nhẹ (KV lock key `cron:ai_solver:lock` với TTL 600 giây) trong `runAutonomousAiSolverBatch` để tránh 2 lượt Cron `*/15 * * * *` xử lý trùng cùng một câu hỏi, đồng thời giới hạn tối đa 5 câu/batch và dừng sớm nếu gặp HTTP 429 từ Gemini API.
4. Chạy `npm run lint` và `npm run build` để xác nhận toàn bộ hệ thống sẵn sàng deploy qua `npm run deploy`.
```

---

## 4. Danh Mục Kiểm Tra Trước Khi Deploy Production (`wrangler deploy`)

* \[ \] `npm run lint` (`tsc --noEmit`) trả về 0 lỗi.
* \[ \] `npm run build` (`vite build`) thành công; kiểm tra thư mục `dist/` không chứa `assets/aistudio/`.
* \[ \] Đối chiếu `schema.sql` với D1 thực tế (`thuvientks-db`) trước khi chạy `npm run db:init` hoặc migration mới.
* \[ \] Kiểm thử local bằng `npx wrangler dev --local` cho các luồng: `/api/health`, `/api/cf/snapshot`, `/api/cv7991/health`, `/api/ai-tutor` và đăng nhập Firebase + Admin cookie.
* \[ \] Đẩy code lên nhánh `dev`/feature trên GitHub để kiểm tra Cloudflare Preview URL trước khi gộp vào `main`.