# Tài Liệu Tổng Hợp Kiến Trúc & Hệ Sinh Thái Dự Án `Toán Khai Sáng` (`thuvientks`)

> **Mục đích tài liệu:** Tài liệu chuẩn hóa để **AI Studio** hoặc kỹ sư mới đọc một lần có thể nắm bắt ngay toàn bộ kiến trúc hệ thống, luồng dữ liệu, cơ sở dữ liệu (Cloudflare D1/KV/R2 & Firebase Firestore), phân quyền RBAC, hệ thống API và các phân hệ giao diện của dự án.

---

## 1. Tổng Quan & Thông Tin Hạ Tầng Cốt Lõi

- **Tên ứng dụng (`metadata.json`):** `Toán Khai Sáng — Đấu Trường & Kho Đề 2025–2026`
- **Mô tả:** Nền tảng giáo dục K-12 & ôn thi THPT Quốc gia / ĐGNL / ĐGTD gồm: Phòng thi CBT 3 phần (12-4-6), Kho 2.067 đề thi chuẩn hóa, Trình soạn thảo đề chuẩn Bộ GD&ĐT (3D WebGL + 2D Mafs + KaTeX), AI tự giải đề chạy ngầm, Lớp học 2 chiều (Eureka LMS + Google Classroom/Meet), Sổ liên lạc K-12 & Mầm non (VnEdu Connect), Thư viện cá nhân ôn giãn cách và Quản trị thành viên.
- **Tên miền chính thức, Gateway & Production CORS:**
  - **Chính thức (Production):** `https://thuvien.toankhaisang.app`
  - **Tên miền phụ / Worker dự phòng:** `https://toankhaisang.app`, `https://www.toankhaisang.app`, `https://thuvientks.toankhaisangadmin.workers.dev`, `https://thuvientoankhaisang.toankhaisangadmin.workers.dev`
  - **Production CORS (`DEFAULT_ALLOWED_ORIGINS` trong `src/worker.ts`):** Luôn cho phép cố định `https://thuvien.toankhaisang.app`, `https://toankhaisang.app`, `https://www.toankhaisang.app` kết hợp `env.ALLOWED_ORIGINS` và các preview domain `.run.app`, `.workers.dev`, `.pages.dev`.
- **Cloudflare Edge Stack (`wrangler.jsonc`):**
  - Worker Name: `thuvientks` (`main: "src/worker.ts"`, `compatibility_date: "2026-12-01"`, `compatibility_flags: ["nodejs_compat"]`)
  - Static Assets: `./dist` (binding `ASSETS`, `not_found_handling: "single-page-application"`)
  - D1 Database: `thuvientks-db` — ID `269cc835-4151-4c2a-8296-22dd1ad038d5` (binding `DB`)
  - KV Namespace: ID `cf9e098f05a44897ad7e88a1070052d2` (binding `KV`)
  - R2 Bucket: `thuvientks-r2` (binding `R2`)
  - Cron Trigger: `"*/15 * * * *"` (mỗi 15 phút kích hoạt batch AI tự giải đề chạy ngầm)
- **Firebase Stack (`firebase-blueprint.json`, `firebase-applet-config.json`, `src/lib/firebase.ts`):**
  - Project ID: `gen-lang-client-0581314937`
  - Firestore Database ID: `ai-studio-tonkhaisngutrngk-4fb58044-d2db-45de-afa2-ff3af1b8da0f`
  - Auth tách luồng: `googleProvider` (`prompt: "select_account"`, đăng nhập Google cơ bản không ép xin quyền Workspace) tách biệt với `workspaceGoogleProvider` (`prompt: "consent"` + `WORKSPACE_SCOPES` cho Calendar/Meet/Drive/Docs/Sheets/Slides/Forms/Classroom chỉ gọi theo nhu cầu qua `connectGoogleWorkspacePopup()`), kèm `formatFirebaseAuthErrorVi` xử lý rõ lỗi `auth/unauthorized-domain`.
  - Firestore: Lưu trữ realtime cho hồ sơ học thuật, lớp học, bài tập, bài nộp, vault cá nhân, phiếu hỏi đáp, báo cáo phụ huynh, cấu hình tính năng và nhật ký kiểm toán quản trị.
- **Tài khoản Root Admin mặc định:**
  - `toankhaisangadmin@gmail.com`
  - `toankhaisang@gmail.com`

---

## 2. Tech Stack & Biến Môi Trường

### 2.1. Thư viện chính (`package.json`)
- **Frontend:** React 19, Vite 8 (`vite-plugin-pwa` hỗ trợ Offline PWA), TypeScript 7 (`tsc --noEmit`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion`.
- **Toán học & Đồ họa:** `katex` (công thức LaTeX), `mafs` (đồ thị hàm số 2D tương tác), `three` + `@types/three` (dựng hình học không gian 3D WebGL & nét khuất), `qrcode` + QR SVG tự sinh.
- **Backend & AI:**
  - Production Edge: Cloudflare Workers thuần Web Standard (`src/worker.ts` — tuyệt đối không import `node:fs`, `node:path`, `node:os`).
  - Local Dev / Cloud Run Parity Server: `server.ts` (Express 4 + `tsx` + Vite middleware trên cổng `3000`, đồng bộ trạng thái vào `data/edge-parity-store.json` & `data/r2-mirror/`).
  - Gemini AI: Server-side proxy qua `@google/genai` (Node) hoặc Gemini REST API (Worker) — khóa `GEMINI_API_KEY` không bao giờ lộ ra client.

### 2.2. Biến môi trường (`.env.example` & Worker Secrets)
| Biến | Phạm vi | Mục đích |
|---|---|---|
| `GEMINI_API_KEY` | Server / Worker Secret | Gọi Gemini cho Gia sư Socratic, Remix câu hỏi, Chấm điểm kép, Soạn giáo án 5512, AI Solver chạy ngầm |
| `ADMIN_TOKEN` | Server / Worker Secret | Token Bearer quản trị Edge (`EdgeAdminWarehouseModal`, `/api/upload`, `/api/items`, D1 seed, R2 mirror) & ký HttpOnly session cookie |
| `GOOGLE_FIREBASE_PROJECT_ID` | Worker `vars` / Env | Project ID (`gen-lang-client-0581314937`) để verify Firebase JWT (`RS256` qua JWKS) tại Worker |
| `ALLOWED_ORIGINS` | Worker `vars` | Danh sách origin bổ sung cho CORS (bên cạnh `DEFAULT_ALLOWED_ORIGINS` mặc định cho `thuvien.toankhaisang.app` & `toankhaisang.app`) |
| `PAYMENT_WEBHOOK_SECRET` | Server / Worker Secret | Xác thực chữ ký HMAC-SHA256 webhook thanh toán VietQR |
| `EMBED_SIGNING_SECRET` | Server / Worker Secret | Ký token nhúng iframe LMS/VnEdu (`?embed=...`) |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Server / Worker Secret | Gửi báo cáo học tập cho phụ huynh qua email |
| `CLOUDFLARE_TURNSTILE_SECRET_KEY`, `VITE_CLOUDFLARE_TURNSTILE_SITE_KEY` | Server + Client | Xác thực Turnstile chống bot khi cần |
| `VITE_CLOUDFLARE_WORKER_URL` | Client Env | URL Worker Edge tùy chọn (mặc định gọi `/api/*` cùng origin) |

---

## 3. Kiến Trúc Thư Mục & Phân Rã Module

```text
/
├── metadata.json                     # Tên app, mô tả & capability SERVER_SIDE_GEMINI_API
├── index.html                        # HTML entry + Google Fonts (Bricolage Grotesque, Plus Jakarta Sans, IBM Plex Mono) + OG meta
├── package.json                      # Scripts dev/build/deploy/db:init/lint
├── vite.config.ts                    # Vite 8 + Tailwind v4 + PWA Workbox + manualChunks
├── wrangler.jsonc                    # Cấu hình Cloudflare Worker `thuvientks` (D1, KV, R2, Cron */15)
├── schema.sql                        # Schema SQL chuẩn Cloudflare D1 (36 bảng thuộc 19 phân hệ)
├── firebase-blueprint.json           # Data schema JSON cho Firestore entities
├── firebase-applet-config.json       # Cấu hình client Firebase Web SDK (projectId + firestoreDatabaseId)
├── firestore.rules                   # Luật bảo mật Firestore RBAC & chống payload độc hại
├── security_spec.md                  # Đặc tả bất biến bảo mật & 12 payload tấn công phải bị chặn
├── server.ts                         # Express parity server cổng 3000 (dev + Cloud Run)
├── scripts/
│   └── cloudflare-migrate.mjs        # Script sinh `cloudflare/d1/generated-seed.sql` & manifest media từ JSON seed
├── cloudflare/d1/
│   ├── schema.sql                    # Bản sao đồng bộ schema D1
│   ├── generated-seed.sql            # Dữ liệu SQL đã chuẩn hóa để nạp D1
│   └── media-mirror-manifest.json    # Danh sách URL media cần mirror sang R2
└── src/
    ├── App.tsx                       # Shell chính, điều hướng tab/role, deep-link (?exam, ?report, ?embed, ?share, #exam-studio)
    ├── worker.ts                     # Cloudflare Worker fetch() + scheduled() cron handler + DEFAULT_ALLOWED_ORIGINS
    ├── index.css                     # Tailwind CSS v4, 3 theme + CSS toán/cảm ứng (.tks-math-scroll, .tks-interactive-canvas, .tks-mobile-bottom-bar, .katex-display)
    ├── lib/firebase.ts               # Khởi tạo Firebase Auth (tách googleProvider & workspaceGoogleProvider), Firestore Cache & formatFirebaseAuthErrorVi
    ├── core/                         # Pure TypeScript domain/rules (0 phụ thuộc React/Node)
    │   ├── ai-security.ts            # Prompt injection guardrails (<untrusted_...>), XSS/exfiltration sanitizer
    │   ├── edu-engines.ts            # Thuật toán chấm điểm, SRS, sinh đề
    │   ├── edu-types.ts              # Kiểu dữ liệu giai đoạn học (preschool..high), visibilityScope
    │   ├── embed-sdk.ts              # SDK giải mã/kiểm tra token nhúng iframe
    │   ├── feature-entitlements.ts   # Catalog 20 tính năng (10 GV + 10 HS) & engine đánh giá Free/Paid/Disabled
    │   ├── library-schema.ts         # Chuẩn dữ liệu thư viện v2 (`tks.library.v2`), taxonomy 13 môn học
    │   ├── library-normalizer.ts     # Chuẩn hóa đề cũ, `contentHash` chống trùng lặp, phân loại độ khó/mục đích
    │   ├── universal-exam-importer.ts# Parser đa nguồn (Azota .docx, Word markup, QTI 1.2/2.1 XML, Google Forms JSON, CSV/Excel, TKS JSON v2) + FNV-1a contentHash
    │   └── moet-matrix-engine.ts     # Engine ma trận đề BGD (thpt_2025, midterm_45, quick_15), trộn 4 mã đề 101-104 & chấm lũy tiến Phần II
    ├── domain/ports/index.ts         # Port interfaces theo Clean Architecture
    ├── application/use-cases/
    │   └── examAndClassroomUseCases.ts # Use-case hydrate offline, flush queue, share & remix tài nguyên
    ├── adapters/
    │   └── cloudflareEdgeClient.ts   # Client typed gọi toàn bộ API `/api/cf/*`, `/api/items`, `/api/upload`, AI Solver
    ├── infrastructure/
    │   ├── cloudflare/
    │   │   ├── CloudflareEdgeAdapter.ts              # Adapter gọi `/api/ai-*` (Tutor, Remix, Grade, Lesson Plan)
    │   │   ├── libraryWorkerRoutes.ts                # Worker handler `/api/cf/library/*`
    │   │   ├── libraryParityExpress.ts               # Express parity `/api/cf/library/*`
    │   │   ├── aiSolutionAndStudioWorkerRoutes.ts    # Worker handler AI Solution Library + Cron + `/api/exam-studio/*`
    │   │   └── aiSolutionAndStudioExpress.ts         # Express parity AI Solution Library + `/api/exam-studio/*`
    │   ├── google-workspace/         # Tích hợp 1P Google Workspace APIs (client Bearer token)
    │   │   ├── shared.ts, calendarMeetService.ts, classroomService.ts,
    │   │   ├── driveDocsService.ts, formsSheetsService.ts, GoogleWorkspaceAdapter.ts
    │   └── storage/
    │       └── indexedDbStore.ts     # Bộ nhớ offline IndexedDB (kho đề & hàng đợi nộp bài offline)
    ├── services/
    │   ├── firestoreEcosystem.ts     # CRUD & realtime listeners Firestore (users, classrooms, submissions, vault, tickets, audit)
    │   ├── googleWorkspace.ts        # Facade thao tác Google Workspace
    │   ├── googleDriveBoardService.ts# Lưu bảng trắng / ảnh minh họa lên Google Drive
    │   └── platformGovernanceService.ts # Đọc/đồng bộ policy tính năng cho Exam Studio
    ├── components/                   # UI Components dùng chung & Exam Studio độc lập
    │   ├── StandaloneExamStudioPage.tsx   # Trang soạn đề chuẩn BGD mở qua `#exam-studio` hoặc `#soan-de`
    │   ├── MathExamAuthoringStudio.tsx    # Trình soạn đề 2 cột: Markdown/LaTeX + Hình 2D/3D + Print/Word/Drive
    │   ├── MoetMatrixExamBuilder.tsx      # Xưởng ma trận đề BGD 3 bước (thiết kế ma trận, trộn 101-104, xuất bản QR & phân tích)
    │   ├── OnlineExamRoomView.tsx         # Phòng thi CBT Online theo `?exam=<accessCode>`, auto-save draft & Smartphone-First UX
    │   ├── UniversalExamImporterModal.tsx # Modal import đề đa nền tảng (xem trước & sửa trước khi commit D1)
    │   ├── ExamIllustrationStudioModal.tsx# Công cụ vẽ/chèn hình học 3D & đồ thị vào đề
    │   ├── SpatialGeometry3DCanvas.tsx    # Canvas WebGL Three.js dựng hình chóp/lăng trụ/nón/trụ/cầu + nét khuất (`.tks-interactive-canvas`)
    │   ├── MathFormula.tsx, MathToolbar.tsx, MoetCalculatorWidget.tsx
    │   ├── MemberRegistrationModal.tsx    # Form đăng ký GV/HS + xác thực danh tính & màn hình chờ duyệt
    │   ├── PersonalizedProgressDashboard.tsx # Dashboard cá nhân hóa theo role & gói Free/Paid
    │   ├── EdgeAdminWarehouseModal.tsx    # Quản trị D1/KV/R2 trực tiếp (Media upload, Items CRUD, D1 Seed, R2 Mirror)
    │   ├── LiveWorkspaceClassroomHub.tsx  # Phòng học trực tuyến Google Meet / Zoom / Livestream + điểm danh
    │   ├── ResourceShareQrModal.tsx, SharedResourceViewerModal.tsx, SocialShareKitModal.tsx
    │   ├── TeacherStudentHandbookModal.tsx, ThemeAndPwaControls.tsx, ErrorBoundary.tsx
    └── modules/
        ├── vinatest/                 # Lõi Phòng thi CBT 3 phần (`VinaTestArenaModule`), Kho 2.067 đề, Máy tính, Bảng viết, Smartphone-First UX
        ├── toankhaisang/             # Giao diện Đấu trường & Trình duyệt đề Toán Khai Sáng
        ├── eureka-lms/               # Hệ thống quản lý lớp học Eureka LMS cho GV & HS
        ├── azota-lms/                # Import & quản trị đề/lớp phong cách Azota
        ├── vnedu-parent/             # Sổ liên lạc K-12 & Mầm non (điểm TT27/TT22, xin phép, y tế, học phí VietQR)
        ├── library/                  # StandardLibraryManager (Kho chuẩn v2 + Import đa nguồn qua UniversalExamImporterModal)
        └── ecosystem/                # TeacherStudioPanel, LessonPlan5512Panel (2D Mafs/3D Three.js + Quiz 5' QR),
                                      # ClassroomEcosystemPanel, PersonalVaultAndPeerHelpPanel,
                                      # AdminGovernancePanel, AdminReportAndDigitalGradebookPanel, ParentReportViewer
```

---

## 4. Các Phân Hệ Chức Năng & Luồng Người Dùng Chính

### 4.1. Điều hướng tổng thể (`src/App.tsx`)
- **Deep-link ưu tiên ở mức root:**
  1. `?exam=<accessCode>` → Mở `OnlineExamRoomView` (Phòng thi CBT Online công khai theo mã đề, có nút quay về Kho 2.067 đề).
  2. `?report=<reportId>` → Mở `ParentReportViewer` (phụ huynh xem báo cáo & bấm phản hồi 1 chạm).
  3. `?embed=vnedu|eureka|live&tenant=<id>` → Mở giao diện nhúng iframe sạch cho LMS/trường học.
  4. `#exam-studio` hoặc `#soan-de` (hỗ trợ `?draftId=...`) → Mở toàn màn hình `StandaloneExamStudioPage` (Trình soạn thảo đề chuẩn Bộ GD&ĐT).
  5. `?share=<slug>` → Mở `SharedResourceViewerModal` để xem & 1-click remix giáo án/ma trận đề đồng nghiệp chia sẻ.
- **3 vai trò trải nghiệm (`personaMode`) + Quản trị viên:**
  - **Học sinh (`student`):** Tổng quan tiến bộ cá nhân, Đấu trường & Kho 2.067 đề, Lớp học 2 chiều, Thư viện cá nhân & Nhờ bạn/Thầy, Sổ liên lạc.
  - **Giáo viên (`teacher`):** Dashboard giảng dạy, Xưởng biên soạn & Giáo án 5512, Trình soạn đề chuẩn BGD (`#exam-studio`), Lớp học 2 chiều & Eureka LMS, Đấu trường thử nghiệm.
  - **Tình nguyện viên (`volunteer`):** Nhận phiếu hỏi đáp (`PeerHelpTicket`) theo môn/chuyên đề sở trường, tích lũy `mentorXp`.
  - **Admin (`isVerifiedAdmin`):** Truy cập tab **Quản trị Hệ thống (`AdminGovernancePanel`)** & **Kho D1/KV/R2 (`EdgeAdminWarehouseModal`)**.

### 4.2. Đăng ký thành viên, Xác thực Google & Phân quyền Free/Paid
1. Người dùng đăng nhập bằng **Google Sign-In** (bắt buộc `email_verified === true` từ Firebase JWT).
2. Tài khoản mới mở `MemberRegistrationModal` chọn vai trò (`student` / `teacher`), nhập trường, khối/môn dạy, SĐT và thông tin xác minh danh tính (mã HS/GV/CCCD hoặc minh chứng công tác).
   - PII nhạy cảm (`email`, `phone`, `verificationDetail`, `nationalOrTeacherCode`, `parentEmail`, `parentZalo`) được tách riêng vào Firestore subcollection `users/{uid}/private/contact`.
3. Trạng thái mặc định khi mới đăng ký: `accessStatus: "pending"`, `planTier: "free"`, `identityStatus: "pending_review"`.
   - Khi chưa được duyệt hoặc bị thu hồi (`pending` / `revoked`), UI hiển thị `PendingOrRevokedGateCard` và backend chặn các tác vụ nâng cao.
4. **Root Admin (`toankhaisang@gmail.com` / `toankhaisangadmin@gmail.com`)** trong `AdminGovernancePanel`:
   - Duyệt (`approved`), thu hồi (`revoked`), xác thực danh tính (`verified` / `rejected`), nâng/hạ gói (`free` / `paid`), cấp/tước quyền Admin.
   - Cấu hình **Ma trận Tính năng Free / Paid / Disabled** (`src/core/feature-entitlements.ts`) độc lập cho **10 tính năng Giáo viên** và **10 tính năng Học sinh**, lưu đồng bộ trên cả Firestore (`systemConfig/featureEntitlements`) và Cloudflare D1/KV (`system_settings` + `config:feature_entitlements_v1`).

### 4.3. Phòng thi CBT, Smartphone-First UX & Chấm điểm Kép
- Học sinh luyện tập hoặc thi thử 90 phút trong `VinaTestArenaModule` hoặc qua link chia sẻ `?exam=<accessCode>` (`OnlineExamRoomView`) theo cấu trúc **3 phần chuẩn BGD 2025**: Phần I (12 câu MCQ), Phần II (4 câu Đúng/Sai 4 ý), Phần III (6 câu Trả lời ngắn), kèm đồng hồ, máy tính khoa học, bảng nháp đa phương tiện và hàng đợi nộp bài offline IndexedDB.
- **Tối ưu Smartphone-First & Bền vững dữ liệu (`OnlineExamRoomView` & `VinaTestArenaModule`):**
  - Tự động lưu nháp bài làm theo thời gian thực vào `localStorage` (`tks_cbt_draft_<accessCode>_<variantCode>`) chống mất bài khi rớt mạng/đóng tab.
  - Phần II Đúng/Sai tự chuyển sang dạng thẻ dọc dễ bấm trên mobile (`md:hidden`, nút chạm tối thiểu `min-h-[44px]`).
  - Phần III Trả lời ngắn tích hợp bàn phím ký hiệu toán nhanh (`-`, `,`, `.`, `/`, `√`, `π`, `^`, `⌫`); công thức KaTeX dài bọc `.tks-math-scroll` tránh tràn màn hình ngang.
  - Thanh điều hướng vùng ngón cái dính đáy màn hình di động (`lg:hidden tks-mobile-bottom-bar` hỗ trợ `env(safe-area-inset-bottom)`) kết hợp ngăn kéo Bottom-Sheet danh sách câu hỏi.
- Khi nộp bài luyện tập / xem kết quả:
  1. **Điểm 1 — Chuẩn hóa Thầy/Cô (`autoScore10`):** Chấm 100% tất định theo đáp án chuẩn (Phần II chấm lũy tiến `0.1 / 0.25 / 0.5 / 1.0`).
  2. **Điểm 2 — Giám khảo AI (`/api/ai-grade-practice`) & "Giải ngay bằng AI":** Đối chiếu bài làm + lời giải chi tiết, chấm thang 10 (`aiScore10`), kèm lời khen/động viên (`validateAiPracticeGradeResult`); ngay sau khi nộp bài có thể bấm **"Giải ngay bằng AI"** (`POST /api/cf/ai-library/solve-now`) cho từng câu chưa có lời giải trong thư viện.
  3. Hiển thị bảng so sánh trực quan 2 bản điểm để học sinh đối chiếu.

### 4.4. AI Chạy Ngầm Tự Giải Đề & Thư Viện Lời Giải Riêng
- Được kích hoạt tự động mỗi 15 phút qua Cloudflare Cron Trigger (`"*/15 * * * *"` → `runAutonomousAiSolverBatch` trong `aiSolutionAndStudioWorkerRoutes.ts`), hoặc Admin kích hoạt tay tại dashboard AI Solver (`POST /api/cf/admin/ai-solver/run-batch`).
- **Chiến lược tiết kiệm Free AI Quota:**
  - Theo dõi ngân sách ngày trong Cloudflare KV (`kv:ai_solver:quota:YYYY-MM-DD`, giới hạn mặc định `dailyFreeQuotaCap = 180` lượt/ngày, `batchSizePerRun = 5`, cooldown khi gặp `429`, ưu tiên model nhẹ `gemini-3.1-flash-lite` và fallback `gemini-4-hydrogen`).
- **Chiến lược 2 Pha ưu tiên độ phổ biến (`popularity_score`):**
  - Mỗi lần học sinh làm đề (`POST /api/cf/library/track-attempt`), bộ đếm `attempt_count` và `popularity_score` được tăng lên.
  - **Pass 1 (Chưa có lời giải):** Ưu tiên giải các câu hỏi chưa có trong `ai_question_solutions` thuộc các đề có `attempt_count` / độ phổ biến cao nhất trước.
  - **Pass 2 (Làm mới thư viện):** Sau khi đã phủ lời giải, quay lại các đề/câu có `popularity_score` cao nhất nhưng `last_solved_at` quá `refreshPopularAfterHours` (mặc định 72h) để bổ sung **phương pháp giải thay thế (`alternative_methods_json`)** và nâng `revision_number`.
- **Liên kết & Lưu trữ tối ưu:**
  - Mỗi lời giải gắn chặt với `question_id`, `exam_id`, `content_hash`, đối chiếu `ai_answer_key` với `teacher_answer_key` (`is_key_aligned`), lưu chỉ mục tìm kiếm nhanh trên **D1** (`ai_question_solutions`) và đẩy payload JSON chi tiết từng phiên bản lên **R2** (`r2_object_key`).

### 4.5. Trình Soạn Đề Chuẩn BGD Độc Lập (`#exam-studio`)
- Tích hợp từ repository `toan-hoc-khai-sang`:
  - `MathExamAuthoringStudio.tsx` & `StandaloneExamStudioPage.tsx`: Soạn đề theo 3 phần (MCQ, Đúng/Sai, Trả lời ngắn, Tự luận), hỗ trợ chèn nhanh công thức KaTeX, sinh đề mẫu bằng AI (`/api/exam-studio/ai-generate-exam`).
  - `SpatialGeometry3DCanvas.tsx` (gắn `.tks-interactive-canvas`) + `spatialGeometryMath.ts` + `depthHiddenLine.ts`: Dựng hình không gian 3D bằng Three.js (chóp đều, chóp S.ABCD, lăng trụ đứng, hình nón, hình trụ, mặt cầu, thiết diện, góc & khoảng cách) tự động tính nét khuất/nét đứt và chụp ảnh PNG nhúng thẳng vào đề.
  - Xuất bản đa kênh (`examExportAndPrint.ts`): In ấn A4 / xuất PDF chuẩn Bộ GD&ĐT qua hidden iframe (không dùng `window.open`), xuất Word `.doc`, lưu template lên D1 (`tks_exam_templates`, `exam_print_templates`), giao bài online (`tks_exam_assignments`) và xuất/đồng bộ Google Docs/Drive.

### 4.6. Import Đa Nền Tảng, Xưởng Ma Trận BGD & Giáo Án 5512 Tương Tác
- **Import đề đa nguồn (`UniversalExamImporterModal.tsx` & `universal-exam-importer.ts`):** Hỗ trợ nạp đề từ Azota `.docx` (qua `mammothHtmlToAzotaText`), văn bản Word markup, QTI 1.2/2.1 XML, Google Forms JSON, CSV/Excel và TKS JSON v2; có bước xem trước & hiệu chỉnh đáp án (`preview-import`) trước khi ghi vào D1 (`commit-import`), tự chống trùng qua FNV-1a `contentHash`.
- **Xưởng Ma trận Đề BGD (`MoetMatrixExamBuilder.tsx` & `moet-matrix-engine.ts`):** Quy trình 3 bước — (1) Thiết lập ma trận chuẩn (`thpt_2025` 12-4-6, `midterm_45`, `quick_15`), (2) Tự động lắp ghép từ kho D1/seed + AI bù câu còn thiếu + trộn 4 mã đề `101–104` giữ nguyên thứ tự Phần I→II→III + xuất Word/PDF, (3) Xuất bản link `?exam=<accessCode>` + QR SVG + theo dõi phân tích ma trận trực tiếp (`matrix-analytics`) và tạo nhanh đề bù lỗ hổng kiến thức từ nhóm câu học sinh làm sai nhiều.
- **Giáo án Công văn 5512 tương tác (`LessonPlan5512Panel.tsx`):** Cho phép nhúng đồ thị 2D `Mafs` (`.tks-interactive-canvas`) và mô hình 3D `SpatialGeometry3DCanvas` trực tiếp vào Hoạt động 2, chèn nhanh quiz từ kho mẫu, khởi chạy Quiz 5 phút tại lớp qua QR (`buildAndPublishMatrixExamEdge` + cập nhật thống kê mỗi 5 giây), xuất Word `.doc` hoặc đẩy sang Google Docs/Slides.

---

## 5. Thiết Kế Cơ Sở Dữ Liệu

### 5.1. Cloudflare D1 (`schema.sql` — 36 bảng thuộc 19 phân hệ)
| Nhóm | Bảng SQL chính | Vai trò |
|---|---|---|
| 1. Multi-tenant | `tenants` | Tổ chức/trường học, domain nhúng allowlist, cấp học kích hoạt |
| 2. Thành viên | `users` | UID, `persona_mode`, `is_admin`, `access_status`, `plan_tier`, `identity_status`, XP/Stars/Streak |
| 3. Học sinh K-12 | `learners` | Hồ sơ học sinh liên cấp (mầm non → THPT), mã HS, điểm TB, chuyên cần |
| 4. Phụ huynh & QR | `parent_links`, `qr_invite_tokens` | Liên kết phụ huynh–học sinh qua QR không cần OTP |
| 5. Lớp & Live | `classrooms`, `live_sessions`, `live_session_attendance` | Lớp học, phòng Meet/Zoom/Livestream, điểm danh |
| 6. Sổ điểm & Nghỉ phép | `subject_grades`, `attendance_logs`, `leave_requests` | Điểm chuẩn TT27 (Tiểu học) & TT22 (THCS/THPT), đơn xin nghỉ |
| 7. Mầm non & Bán trú | `preschool_growth_logs`, `preschool_medicine_tickets` | Biểu đồ tăng trưởng BMI WHO, phiếu gửi thuốc y tế |
| 8. Hộp thư PH | `inbox_messages` | Thông báo OTT/SMS/AI chống trùng qua `idempotency_key` |
| 9. Học phí | `tuition_invoices`, `payment_webhook_logs` | Hóa đơn VietQR & log webhook đã xác thực chữ ký |
| 10. Kho Học liệu v2 | `exams`, `questions`, `exam_question_links`, `library_import_batches`, `media_assets` | Kho đề tách chuẩn N-N câu hỏi, `content_hash` chống trùng, lịch sử import, asset R2 |
| 11. Cache AI | `ai_response_cache` | Cache phản hồi AI trên D1 giảm token trùng lặp |
| 12. Đồng bộ Workspace | `external_class_links` | Map lớp học với Google Classroom theo `teacher_uid` |
| 13. Nộp bài Offline | `offline_submissions` | Hàng đợi đồng bộ kết quả thi offline theo `idempotency_key` |
| 14. Giáo án 5512 | `lesson_plans` | Giáo án Công văn 5512 4 hoạt động & quiz nhanh |
| 15. Chia sẻ Viral | `shared_resources` | Link chia sẻ + remix (`share_slug`, đếm view/remix) |
| 16. Kho Đa phương tiện | `items` | Danh mục học liệu trưng bày/quản trị nhanh (D1 + KV + R2) |
| 17. Cấu hình hệ thống | `system_settings` | Lưu `feature_entitlements` và `ai_solver_config` |
| 18. Thư viện AI Solver | `ai_question_solutions`, `ai_solver_runs` | Kho lời giải AI tự động gắn với đề/câu gốc + lịch sử chạy batch/cron |
| 19. Exam Studio | `tks_exam_templates`, `exam_print_templates`, `exam_matrices`, `external_question_sources`, `tks_exam_assignments`, `tks_exam_submissions` | Đề soạn chuẩn BGD, mẫu tiêu đề in, ma trận BGD, nguồn câu hỏi ngoài, bài giao QR & bài nộp độc lập |

### 5.2. Cloudflare KV & R2
- **KV Keys chính:** `auth:firebase_jwks_v1`, `cache:items:all`, `cache:live_sessions:<tenant>:<cls>`, `cache:share:<slug>`, `kv:library:version`, `cache:library:stats:v2`, `config:feature_entitlements_v1`, `kv:ai_solver:config_v1`, `kv:ai_solver:quota:YYYY-MM-DD`, `kv:ai_solver:cooldown`.
- **R2 Objects:** Ảnh/PDF/Audio upload qua `/api/upload` (phục vụ công khai qua `/api/files/*` và `/api/cf/media/*` với header `Content-Security-Policy: default-src 'none'; sandbox`), bản lưu raw batch import, và JSON chi tiết lời giải AI (`ai-solutions/<questionId>/v<rev>.json`).

### 5.3. Firebase Firestore (`firestore.rules` & `firebase-blueprint.json`)
- `/users/{userId}` (`UserProfile`) & `/users/{userId}/private/{docId}` (`UserPrivateContact` — chỉ chủ sở hữu & Admin được đọc/ghi).
- `/users/{userId}/enrolledClasses/{classroomId}` & `/users/{userId}/personalVault/{itemId}` (Kho câu sai ôn giãn cách).
- `/questionBank/{questionId}` (`CanonicalQuestion` — chỉ tác giả hoặc Admin được sửa/duyệt).
- `/classCodes/{code}`, `/classrooms/{classroomId}` (`roster`, `assignments`, `discussions`/`replies`).
- `/submissions/{submissionId}` (Khóa bất biến bài làm khi `teacherReviewStatus == 'graded'`).
- `/helpTickets/{ticketId}` + `messages/{messageId}` (Phiếu kèm cặp bạn bè/TNV/GV).
- `/parentReports/{reportId}` + `replies/{replyId}` (Báo cáo phụ huynh theo ID chính xác & phản hồi 1 chạm).
- `/systemConfig/{configId}`, `/admins/{adminUid}`, `/adminAuditLogs/{logId}` (Audit log bất biến `update, delete: if false`).

---

## 6. Danh Mục API Endpoints (`src/worker.ts` & `server.ts` Parity)

### 6.1. Public Read & Health
- `GET /api/health` — Kiểm tra trạng thái Gateway.
- `GET /api/files/*`, `GET /api/cf/media/*` — Stream asset từ R2 (Edge Cache + Sandbox CSP).
- `GET /api/items` — Danh sách học liệu từ D1 + KV Cache.
- `GET /api/cf/feature-config` — Đọc ma trận tính năng Free/Paid/Disabled.
- `GET /api/cf/live-sessions` — Danh sách phòng học trực tuyến (KV cached).
- `GET /api/cf/share/:slug` — Đọc tài nguyên chia sẻ công khai.
- `GET /api/cf/library/stats`, `GET /api/cf/library/exams`, `GET /api/cf/library/exams/:id`, `GET /api/cf/library/questions`, `GET /api/cf/library/export` — Tra cứu & xuất kho đề chuẩn v2.
- `GET /api/cf/ai-library/stats`, `GET /api/cf/ai-library/question/:questionId`, `GET /api/cf/ai-library/exam/:examId` — Tra cứu thống kê & lời giải từ Thư viện AI riêng.
- `GET /api/library`, `GET /api/platform/config`, `GET /api/exam-studio/templates`, `GET /api/exam-studio/print-templates`, `GET /api/exam-studio/matrices`, `GET /api/exam-studio/assignments`, `GET /api/exam-studio/room/:accessCode`, `GET /api/exam-studio/agent-state` — API phục vụ Exam Studio độc lập & Phòng thi Online `?exam=`.

### 6.2. Xác thực & Quản trị Edge (Admin)
- `GET /api/auth/session`, `POST /api/auth/verify`, `POST /api/auth/logout` — Kiểm tra/tạo/xóa phiên `tks_admin_session` (HttpOnly) bằng `ADMIN_TOKEN` hoặc Google Admin Verified.
- `GET /api/files`, `POST /api/upload`, `DELETE /api/files/*` — Quản lý file R2 (giới hạn 15MB, chỉ cho phép `.png/.jpg/.jpeg/.webp/.pdf/.mp3/.wav/.m4a`).
- `POST/PUT/DELETE /api/items` — CRUD kho học liệu nhanh D1 (yêu cầu Admin).
- `GET /api/cf/snapshot` — Thống kê D1/R2/AI Cache (Admin).
- `POST /api/cf/admin/seed-d1`, `POST /api/cf/admin/mirror-media` — Nạp seed & mirror media vào R2.
- `PUT /api/cf/admin/feature-config`, `POST /api/cf/admin/member-access` — Cấu hình gói tính năng & duyệt/huỷ quyền/nâng gói thành viên.
- `POST /api/cf/admin/ai-solver/run-batch`, `PUT /api/cf/admin/ai-solver/config` — Kích hoạt & cấu hình AI chạy ngầm.

### 6.3. Thành viên, Lớp học, Thư viện & AI (Authenticated / Feature-Gated)
- `GET /api/cf/member/me`, `POST /api/cf/member/register` — Lấy & hoàn tất hồ sơ thành viên Google Verified.
- `POST /api/cf/library/track-attempt` — Ghi nhận lượt làm đề để xếp hạng độ phổ biến cho AI Solver.
- `POST /api/cf/ai-library/solve-now` — Kích hoạt giải AI ưu tiên theo yêu cầu ngay trên đề/câu hỏi cụ thể.
- `POST /api/cf/library/import`, `POST /api/cf/library/preview-import`, `POST /api/cf/library/commit-import`, `POST/PUT/DELETE /api/cf/library/questions*`, `POST/PUT/DELETE /api/cf/library/exams*` — Nhập đề đa nguồn (xem trước & commit) và quản trị kho chuẩn v2.
- `POST /api/ai-tutor` (hỗ trợ SSE stream), `POST /api/ai-remix-question`, `POST /api/ai-grade-submission`, `POST /api/ai-grade-practice`, `POST /api/ai-lesson-plan`, `POST /api/ai-admin-report` — Các endpoint Gemini proxy có kiểm tra quyền tính năng + cache D1.
- `POST/DELETE /api/cf/live-sessions*`, `POST /api/cf/live-sessions/:id/checkin` — Tạo/xóa phòng học & điểm danh.
- `POST /api/cf/vnedu/qr-invite`, `POST /api/cf/vnedu/link-by-token`, `POST /api/cf/vnedu/tuition/verify`, `POST /api/cf/webhooks/vietqr` — Liên kết phụ huynh & thanh toán học phí HMAC.
- `POST /api/cf/embed/token`, `POST /api/parent-report/dispatch`, `GET/POST /api/cf/workspace/sync-map`, `POST /api/cf/submissions/sync`, `GET/POST/DELETE /api/cf/lesson-plans*`, `POST /api/cf/share*`.
- `POST /api/exam-studio/templates`, `POST/DELETE /api/exam-studio/print-templates*`, `POST /api/exam-studio/ai-generate-exam`, `POST /api/exam-studio/matrix/build-and-publish`, `POST /api/exam-studio/assignments`, `GET /api/exam-studio/assignments/:code/matrix-analytics`, `POST /api/exam-studio/room/:accessCode/submit`, `POST /api/exam-studio/submissions`, `POST /api/exam-studio/agent-request-upgrade`, `POST /api/exam-studio/agent-approve`, `POST /api/library/resources`.

---

## 7. Quy Tắc Bảo Mật & Quy Ước Kỹ Thuật Cho AI Studio

1. **Fail-Closed Auth & Dual Parity:** Mọi route thay đổi dữ liệu (`POST/PUT/DELETE`, `/api/upload`) phải qua `requireMutationAuth` (kiểm tra `ADMIN_TOKEN` / cookie `tks_admin_session` hoặc Firebase JWT `RS256` đã verify). Khi thêm API mới, **bắt buộc đồng bộ cả hai nơi**: `src/worker.ts` (Cloudflare Worker) và `server.ts` (Express parity).
2. **Bảo vệ Worker Runtime:** Các file thuộc Worker (`src/worker.ts`, `src/infrastructure/cloudflare/*WorkerRoutes.ts`, `src/core/*`) tuyệt đối chỉ dùng Web Standard APIs (`fetch`, `crypto.subtle`, `ReadableStream`), không import `node:*`.
3. **An toàn AI & Chống Prompt Injection (`src/core/ai-security.ts`):** Mọi dữ liệu người dùng đưa vào prompt phải bọc bằng `wrapUntrustedBlock(...)` (`<untrusted_...>`) kèm `AI_GUARDRAIL_SYSTEM_RULE`; đầu ra AI phải qua `sanitizeAiMarkdownOutput` / `sanitizeAiStructuredValue` để chặn XSS và rò rỉ ảnh ngoài miền.
4. **Bảo vệ Firestore (`firestore.rules`):** Không cho client tự ghi `isAdmin`, `teacherReviewStatus: 'graded'`, hoặc đọc `users/{uid}/private/*` của người khác; mọi thay đổi rules phải pass `npx eslint firestore.rules`.
5. **Quy chuẩn UI/Browser:** Không sử dụng `window.alert()`, `window.confirm()`, hoặc `window.open()` (kể cả khi in ấn — dùng hidden iframe trong `examExportAndPrint.ts`). Không hiển thị telemetry/log hệ thống kỹ thuật thô lên giao diện người dùng cuối.

---

## 8. Lệnh Phát Triển, Kiểm Thử & Triển Khai

```bash
# 1. Cài đặt dependencies
npm install

# 2. Chạy server dev Full-Stack (Express + Vite middleware tại cổng 3000)
npm run dev

# 3. Kiểm tra kiểu TypeScript & luật bảo mật Firestore
npm run lint
npx eslint firestore.rules

# 4. Build SPA production (ra thư mục ./dist)
npm run build

# 5. Sinh SQL seed chuẩn hóa v2 từ các file JSON seed (tùy chọn)
node scripts/cloudflare-migrate.mjs

# 6. Khởi tạo/cập nhật bảng trên Cloudflare D1 Remote & triển khai Worker
npm run db:init
npm run deploy
```
