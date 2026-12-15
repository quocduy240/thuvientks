# Kế Hoạch Nâng Cấp Đột Phá Dự Án `thuvientks` Cho Google AI Studio (Phase 6–10)

> **Phạm vi tài liệu:** Kế hoạch triển khai chi tiết **5 tính năng đột phá** cho nền tảng **Toán Khai Sáng** (`quocduy240/thuvientks`), thiết kế sẵn cấu trúc Database, `wrangler.jsonc`, JSON Schema và bộ **Prompt thực thi từng bước cho Google AI Studio**. **Điều kiện tiên quyết:** Đã hoàn tất (hoặc đang chạy song song) quá trình tách module ở Pha 1–5 (`AI_STUDIO_UPGRADE_PLAN_THUVIENTKS.md`) để giữ mỗi file dưới 400 dòng.

---

## 1. Tổng Quan Kiến Trúc Đột Phá Trên Cloudflare Edge

| Phân hệ đột phá | Công nghệ cốt lõi | Kết nối với mã nguồn hiện tại (`thuvientks`) | Binding Cloudflare mới |
| :--- | :--- | :--- | :--- |
| **A. Live Visual Solver** | Gemini Structured Output + Three.js / Mafs + Mermaid RPC | `SpatialGeometry3DCanvas.tsx`, `aiGateway.ts`, `mermaid.duyvo.win` | Service Binding `MERMAID_SERVICE` |
| **B. ZPD Error Radar** | Cloudflare Vectorize + D1 FTS5 + SRS | `zpdWhiteboard.ts`, `PersonalVaultAndPeerHelpPanel.tsx`, `moet-matrix-engine.ts` | Vectorize `QUESTION_INDEX` |
| **C. Live Arena & Anti-Cheat** | Cloudflare Durable Objects + WebSocket Hibernation | `ToanKhaiSangArenaModule.tsx`, `OnlineExamRoomView.tsx`, `ClassroomEcosystemPanel.tsx` | Durable Object `ARENA_ROOM` |
| **D. Auto-Viral Micro-Video** | Cloudflare Queues + R2 + QR Deep-link | `track-attempt` D1, `qrSvgGenerator.ts`, hệ thống Video Automation | Queue `VIDEO_RENDER_QUEUE` |
| **E. Zero-Touch B2B SaaS** | Custom Hostnames + VietQR HMAC + Entitlements | `feature-entitlements.ts`, `/api/cf/webhooks/vietqr`, `schema.sql` (`tenant_id`) | KV `TENANT_HOST_MAP` |

---

## 2. Chuẩn Bị Hạ Tầng: `wrangler.jsonc` & D1 Migration (`0003_breakthrough_features.sql`)

### 2.1. Bổ sung Bindings vào `wrangler.jsonc`

*(Chỉ bật các binding tương ứng khi triển khai từng Module để tránh lỗi deploy nếu chưa tạo resource trên Cloudflare Dashboard).*

```jsonc
{
  "services": [
    {
      "binding": "MERMAID_SERVICE",
      "service": "mermaidliveeditor",
      "entrypoint": "MermaidService"
    }
  ],
  "vectorize": [
    {
      "binding": "QUESTION_INDEX",
      "index_name": "thuvientks-questions-v1"
    }
  ],
  "durable_objects": {
    "bindings": [
      {
        "name": "ARENA_ROOM",
        "class_name": "ArenaRoomDurableObject"
      }
    ]
  },
  "migrations": [
    {
      "tag": "v1_arena_do",
      "new_sqlite_classes": ["ArenaRoomDurableObject"]
    }
  ],
  "queues": {
    "producers": [
      {
        "binding": "VIDEO_RENDER_QUEUE",
        "queue": "thuvientks-microvideo-jobs"
      }
    ]
  }
}
```

### 2.2. Migration D1 (`migrations/0003_breakthrough_features.sql`)

```sql
-- 1. Lưu JSON đồ họa 3D/2D & URL sơ đồ Mermaid từ R2 cho từng câu hỏi
CREATE TABLE IF NOT EXISTS question_visual_specs (
  question_id TEXT PRIMARY KEY,
  visual_type TEXT NOT NULL CHECK (visual_type IN ('3d_geometry', '2d_function', 'mermaid_flow', 'none')),
  scene_spec_json TEXT NOT NULL,
  mermaid_r2_key TEXT DEFAULT '',
  model_version TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 2. Theo dõi lỗ hổng kiến thức ZPD theo học sinh & chủ đề CV 7991
CREATE TABLE IF NOT EXISTS student_zpd_mastery (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  topic_code TEXT NOT NULL,
  cognitive_level TEXT NOT NULL CHECK (cognitive_level IN ('nb', 'th', 'vd', 'vdc')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  mastery_score REAL NOT NULL DEFAULT 0.5,
  next_review_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_zpd_user_topic ON student_zpd_mastery(user_id, subject_code, topic_code);

-- 3. Nhật ký phiên thi đấu Arena & cảnh báo chuyển tab
CREATE TABLE IF NOT EXISTS arena_match_logs (
  match_id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  host_uid TEXT NOT NULL,
  participant_count INTEGER NOT NULL DEFAULT 0,
  leaderboard_json TEXT NOT NULL DEFAULT '[]',
  anti_cheat_flags_json TEXT NOT NULL DEFAULT '[]',
  started_at TEXT NOT NULL,
  ended_at TEXT
);

-- 4. Hàng đợi sản xuất Micro-Video 60s cho câu hỏi có tỷ lệ sai cao
CREATE TABLE IF NOT EXISTS microvideo_jobs (
  job_id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  wrong_rate REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'rendering', 'ready', 'failed')),
  r2_video_key TEXT DEFAULT '',
  qr_target_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 5. Cấu hình Multi-Tenant Custom Domain (B2B SaaS)
CREATE TABLE IF NOT EXISTS tenant_domains (
  hostname TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  logo_r2_key TEXT DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT '#1d4ed8',
  plan_tier TEXT NOT NULL DEFAULT 'paid' CHECK (plan_tier IN ('free', 'paid')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
```

---

## 3. Chi Tiết Triển Khai & Prompt Cho Google AI Studio

### Module A: Live Visual Solver (Gemini Structured Output + Three.js/Mafs + Mermaid RPC)

* **Nguyên lý:** Thay vì bắt học sinh đọc tường chữ LaTeX, `/api/ai-tutor` yêu cầu Gemini trả về JSON theo `responseSchema` gồm `stepsMarkdown`, `visualType`, `geometry3D` (tọa độ đỉnh, cạnh nét đứt/liền, mặt phẳng cắt), `function2D` (biểu thức $f(x)$, tiệm cận, điểm cực trị) và `mermaidSyntax` (sơ đồ tư duy lộ trình giải).
* **Schema JSON đầu ra bắt buộc:**
  * `stepsMarkdown: string`
  * `visualType: "3d_geometry" | "2d_function" | "mermaid_flow" | "none"`
  * `geometry3D?: { vertices: Array<{label: string, x: number, y: number, z: number}>, edges: Array<{from: string, to: string, dashed?: boolean}>, highlightPlane?: string[] }`
  * `function2D?: { expression: string, domain: [number, number], keyPoints: Array<{label: string, x: number, y: number}> }`
  * `mermaidCode?: string`
* **Prompt dán vào AI Studio:**

```text
Triển khai Module A (Live Visual Solver) cho thuvientks theo kiến trúc Cloudflare-native:
1. Tạo `src/core/visual-solver-schema.ts` định nghĩa TypeScript types và JSON Schema (cho Gemini `responseSchema`) gồm: `stepsMarkdown`, `visualType`, `geometry3D`, `function2D`, `mermaidCode`, kèm hàm validator kiểm tra tọa độ 3D không bị suy biến (`NaN` hoặc trùng điểm).
2. Cập nhật endpoint `/api/ai-tutor` (trong `src/worker/routes/aiGateway.ts` hoặc `src/worker.ts`):
   - Kiểm tra bảng `question_visual_specs` trong D1 trước; nếu đã có cache thì trả về ngay.
   - Gọi Gemini REST API với `generationConfig.responseMimeType = "application/json"` và `responseSchema`.
   - Nếu `mermaidCode` hợp lệ và `env.MERMAID_SERVICE` tồn tại, gọi RPC `env.MERMAID_SERVICE.renderDiagram(...)` để lưu PNG/SVG lên `env.R2` (`diagrams/tutor/<questionId>.png`) và trả về đường dẫn cùng-origin `/api/files/diagrams/tutor/<questionId>.png`.
3. Tạo component `src/components/VisualSolverStage.tsx` (<350 dòng) nhận `VisualSolverResult`:
   - Nếu `visualType === "3d_geometry"`, truyền `geometry3D` sang `SpatialGeometry3DCanvas.tsx` để render hình 3D WebGL xoay được.
   - Nếu `visualType === "2d_function"`, render đồ thị tương tác bằng `mafs`.
   - Hiển thị sơ đồ tư duy Mermaid (nếu có) ở tab "Sơ đồ tư duy giải bài".
4. Chạy `npm run lint` và `npm run build` để kiểm chứng.
```

---

### Module B: ZPD Error Radar (Cloudflare Vectorize + Đề Chữa Hổng 15 Phút)

* **Nguyên lý:** Mỗi khi học sinh làm sai 1 câu trong `VinaTestArenaModule`, hệ thống cập nhật `student_zpd_mastery` trong D1 và gọi **Cloudflare Vectorize** tìm 3 câu tương đồng về cấu trúc nhưng có `cognitive_level` thấp hơn 1 bậc (`vd -> th` hoặc `th -> nb`) để học sinh tự phá vỡ điểm mù.
* **Prompt dán vào AI Studio:**

```text
Triển khai Module B (ZPD Error Radar) dùng Cloudflare Vectorize & D1:
1. Tạo `src/worker/routes/zpdRadar.ts` (<350 dòng) với 3 endpoint:
   - `POST /api/cf/zpd/record-attempt`: Cập nhật bảng `student_zpd_mastery` trong D1 (tính `mastery_score` theo Exponential Moving Average) sau mỗi lượt nộp bài.
   - `GET /api/cf/zpd/remedial-questions?questionId=...`: Nếu `env.QUESTION_INDEX` (Vectorize) sẵn sàng, truy vấn top 3 câu có vector gần nhất nhưng lọc `cognitive_level` thấp hơn 1 bậc; nếu chưa có Vectorize hoặc ở môi trường local, fallback sang truy vấn D1 theo cùng `subject_code` và `topic_code`.
   - `POST /api/cf/zpd/generate-15m-drill`: Tự động bốc 10 câu từ các `topic_code` có `mastery_score < 0.6` của học sinh để tạo thành 1 đề ôn tập cá nhân hóa 15 phút.
2. Tạo widget `src/modules/ecosystem/ZpdWeaknessRadarCard.tsx` (<300 dòng) nhúng vào `PersonalizedProgressDashboard.tsx` và `ExamResultSummary.tsx`, hiển thị top 3 lỗ hổng kiến thức và nút "Làm ngay đề chữa hổng 15 phút".
3. Chạy `npm run lint` và `npm run build`.
```

---

### Module C: Arena Live 1v1 & Anti-Cheat Room (Cloudflare Durable Objects)

* **Nguyên lý:** Nâng cấp `ToanKhaiSangArenaModule.tsx` thành phòng thi đấu thời gian thực dùng **Durable Object + WebSocket Hibernation**, đồng bộ bảng xếp hạng dưới 50ms và ghi nhận sự kiện rời tab (`visibilitychange`) gửi về màn hình giám sát của giáo viên.
* **Prompt dán vào AI Studio:**

```text
Triển khai Module C (Live Arena & Anti-Cheat Room) trên Cloudflare Durable Objects:
1. Tạo `src/worker/durable-objects/ArenaRoomDurableObject.ts` (<350 dòng) dùng WebSocket Hibernation API (`this.ctx.acceptWebSocket(ws)`, `webSocketMessage`, `webSocketClose`):
   - Quản lý state phòng thi theo `matchId`: danh sách thí sinh, điểm số hiện tại, chỉ số câu hỏi đang mở, đếm ngược và mảng `antiCheatFlags` (`tab_switch`, `window_blur`).
   - Broadcast `LEADERBOARD_UPDATE` và `PROCTOR_ALERT` tới host (giáo viên) theo thời gian thực.
   - Khi kết thúc trận (`END_MATCH`), ghi tổng kết 1 lần xuống bảng `arena_match_logs` trong D1.
2. Export `ArenaRoomDurableObject` từ `src/worker.ts` và thêm route `GET /api/cf/arena/:matchId/ws` chuyển tiếp Upgrade WebSocket vào DO stub (`env.ARENA_ROOM.idFromName(matchId)`).
3. Tạo hook `src/modules/toankhaisang/useArenaWebSocket.ts` kết nối WebSocket (tự động reconnect với exponential backoff) và lắng nghe `document.visibilitychange` trong chế độ thi nghiêm túc.
4. Chạy `npm run lint` và `npm run build`.
```

---

### Module D: Auto-Viral Micro-Video Queue Producer (Phễu Traffic 0 Đồng)

* **Nguyên lý:** Không render video nặng trực tiếp trên Cloudflare Worker. Worker chỉ đóng vai trò **nhạc trưởng**: lọc câu sai nhiều nhất từ D1, đóng gói kịch bản JSON + link QR deep-link (`?exam=...`) và đẩy vào `VIDEO_RENDER_QUEUE` để hệ thống render bên ngoài (Remotion / VPS) lấy về xuất MP4 và đẩy ngược lại R2.
* **Prompt dán vào AI Studio:**

```text
Triển khai Module D (Micro-Video Queue Producer) cho kho đề thuvientks:
1. Tạo `src/worker/routes/microVideoJobs.ts` (<250 dòng):
   - `POST /api/cf/admin/enqueue-top-wrong-videos`: Yêu cầu quyền Admin; truy vấn D1 tìm top 5 câu hỏi có tỷ lệ sai cao nhất trong 7 ngày qua chưa có bản ghi trong `microvideo_jobs`.
   - Với mỗi câu hỏi, sinh `qr_target_url` trỏ về `https://thuvien.toankhaisang.app/?exam=<examCode>&q=<questionId>`, lưu bản ghi `queued` vào `microvideo_jobs` và gửi payload `{ jobId, questionId, latexContent, solutionSteps, qrTargetUrl }` vào `env.VIDEO_RENDER_QUEUE.send(...)` (nếu Queue binding tồn tại).
   - `POST /api/cf/webhooks/microvideo-ready`: Xác thực `ADMIN_TOKEN`, cập nhật `status = 'ready'` và `r2_video_key` sau khi worker render bên ngoài tải MP4 lên R2.
2. Cập nhật `src/components/QuestionViewport.tsx` (hoặc thẻ lời giải): nếu câu hỏi có `r2_video_key`, hiển thị nút "Xem Video Giải Nhanh 60s" phát trực tiếp từ `/api/files/<r2_video_key>`.
3. Chạy `npm run lint` và `npm run build`.
```

---

### Module E: Zero-Touch B2B SaaS & VietQR Auto-Unlock

* **Nguyên lý:** Cho phép nhân bản `thuvientks` cho các trung tâm dạy thêm / trường học đối tác qua Custom Hostnames dựa trên `Host` header, đồng thời tự động nâng hạng `paid` qua webhook VietQR.
* **Prompt dán vào AI Studio:**

```text
Triển khai Module E (Multi-Tenant B2B SaaS & VietQR Auto-Unlock):
1. Tạo `src/worker/middleware/tenantResolver.ts` (<180 dòng):
   - Đọc `Host` header từ request, tra cứu trong `env.KV` (`tenant_host:<hostname>`) với fallback truy vấn bảng `tenant_domains` trong D1 (rồi cache lại vào KV 1 giờ).
   - Gắn `tenantId`, `brandName`, `primaryColor` vào Hono context `c.set("tenant", ...)` và tạo endpoint công khai `GET /api/cf/tenant-theme` để Frontend tự đổi logo & màu chủ đạo khi tải trang.
2. Đảm bảo mọi truy vấn trong `libraryWorkerRoutes.ts` luôn lọc theo `(visibility_scope = 'federated_global' OR tenant_id = ?)` để cô lập tuyệt đối dữ liệu `tenant_only` giữa các trung tâm.
3. Trong handler `/api/cf/webhooks/vietqr`, sau khi verify chữ ký HMAC-SHA256 hợp lệ, tự động cập nhật `plan_tier = 'paid'` và `access_status = 'approved'` trong bảng `users` của D1 theo nội dung chuyển khoản chứa mã thành viên, đồng thời xóa cache KV của user đó để kích hoạt tính năng Pro ngay lập tức.
4. Viết unit test kiểm tra không rò rỉ dữ liệu chéo giữa `tenant_A` và `tenant_B`, chạy `npm run lint` và `npm run build`.
```

---

## 4. Thứ Tự Triển Khai Khuyến Nghị & Kiểm Chứng

| Thứ tự | Hạng mục | Lý do ưu tiên | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| **1** | **Pha 1–3** (Kế hoạch tái cấu trúc) | Giảm kích thước file <400 dòng để AI Studio không lỗi context | `dist/` sạch `assets/aistudio`, `src/worker.ts` chạy qua Hono, `npm run lint` pass |
| **2** | **Module A** (Live Visual Solver) | Tạo khác biệt UX rõ rệt nhất cho học sinh ngay lập tức | Câu hỏi Hình học/Hàm số hiển thị được 3D/2D từ JSON Gemini + fallback an toàn khi JSON lỗi |
| **3** | **Module E** (B2B SaaS + VietQR) | Mở khóa doanh thu tự động & dùng ngay cho trung tâm đối tác | Truy cập qua hostname khác tự đổi theme; webhook VietQR nâng `plan_tier = 'paid'` trong <3s |
| **4** | **Module B** (ZPD Vectorize Radar) | Tăng tỷ lệ giữ chân học sinh quay lại mỗi ngày | Trả về đúng 3 câu giảm độ khó khi làm sai và tạo được đề chữa hổng 15 phút |
| **5** | **Module C & D** (Arena DO & Video) | Tăng tương tác lớp học và phễu viral traffic | Phòng thi WebSocket đồng bộ mượt; nút phát video R2 hiển thị khi job `ready` |