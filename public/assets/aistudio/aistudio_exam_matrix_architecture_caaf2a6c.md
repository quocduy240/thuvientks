# Google AI Studio Master Blueprint: Hệ thống Ngân hàng Đề thi & Ma trận Chuẩn CV 7991 (`thuvientks`)

> **Hướng dẫn sử dụng:** Dán trực tiếp toàn bộ nội dung tệp này vào **Google AI Studio** (cùng với `aistudio-d1-database-schema.md` và `aistudio-cv7991-taxonomy-and-sample-data.md`) để khởi tạo trọn bộ ứng dụng **Cloudflare Workers + Hono + React 19 + D1 + KV + R2**.

---

## 1. Mục tiêu & Ràng buộc Kỹ thuật Bắt buộc

* **Bài toán:** Xây dựng nền tảng lưu trữ 14.118 đề thi Toán (`matrix_exams`), 4.362+ đặc tả câu hỏi (`matrix_question_blueprints`) và trình lắp ráp ma trận đề kiểm tra định kỳ theo chuẩn [Công văn 7991/BGDĐT-GDTrH](https://thuvienphapluat.vn/cong-van/Giao-duc/Cong-van-7991-BGDDT-GDTrH-2024-thuc-hien-kiem-tra-danh-gia-doi-voi-cap-trung-hoc-co-so-636462.aspx) (Chương trình GDPT 2018).
* **Kiến trúc:** Modular Monolith + Clean Architecture chạy trên **1 Cloudflare Worker duy nhất** (`@cloudflare/vite-plugin` + Hono + React 19 + Tailwind CSS + Lucide Icons).
* **Ràng buộc Runtime:** Tuyệt đối **không** sử dụng API chỉ có trên Node.js (`fs`, `path`, `express`, `crypto` kiểu CommonJS). Sử dụng Web Standard APIs (`crypto.subtle`, `Request`, `Response`) và Cloudflare Bindings (`env.DB`, `env.KV`, `env.BUCKET`, `env.ASSETS`).
* **Bảo mật truy vấn:** Mọi truy vấn D1 phải dùng prepared statements (`env.DB.prepare(...).bind(...)`), không nối chuỗi SQL trực tiếp. Mọi endpoint `/api/admin/*` bắt buộc xác thực header `Authorization: Bearer <ADMIN_TOKEN>` bằng so sánh an toàn với `env.ADMIN_TOKEN`.

---

## 2. Cấu hình Hạ tầng (`wrangler.jsonc`)

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "thuvientks",
  "compatibility_date": "2026-12-01",
  "main": "src/worker.ts",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS"
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "thuvientks-db",
      "database_id": "269cc835-4151-4c2a-8296-22dd1ad038d5"
    }
  ],
  "kv_namespaces": [
    {
      "binding": "KV",
      "id": "cf9e098f05a44897ad7e88a1070052d2"
    }
  ],
  "r2_buckets": [
    {
      "binding": "BUCKET",
      "bucket_name": "thuvientks-r2"
    }
  ]
}
```

---

## 3. Cấu trúc Thư mục Dự án

```text
thuvientks/
├── wrangler.jsonc
├── package.json
├── migrations/
│   ├── 0001_matrix_schema.sql
│   └── 0002_fts5_search.sql
├── src/
│   ├── shared/
│   │   ├── types.ts               # Kiểu dữ liệu dùng chung Frontend & Backend
│   │   ├── constants.ts           # Quy chuẩn CV 7991 (3 mức độ, 4 dạng thức, 3 mạch)
│   │   ├── auth.ts                # Middleware xác thực ADMIN_TOKEN
│   │   ├── security-headers.ts    # CSP, X-Content-Type-Options, X-Frame-Options
│   │   └── response.ts            # Chuẩn hóa JSON { ok, data, error, meta }
│   ├── modules/
│   │   ├── catalog/
│   │   │   ├── routes.ts          # GET /api/exams, GET /api/exams/:id, GET /api/categories
│   │   │   └── service.ts         # Truy vấn D1 + Cache KV (TTL 300s)
│   │   ├── matrix/
│   │   │   ├── routes.ts          # GET /api/blueprints, POST /api/matrix/assemble, templates
│   │   │   ├── assembler.ts       # Thuật toán bốc câu hỏi chuẩn 10,0 điểm & tỷ lệ %
│   │   │   └── exporter.ts        # Sinh bảng Ma trận + Bản đặc tả HTML/CSV để in ấn
│   │   └── admin/
│   │       ├── routes.ts          # POST /api/admin/import, POST /api/admin/r2/upload
│   │       └── importer.ts        # Batch upsert vào D1 (tối đa 100 bản ghi/lần)
│   ├── web/
│   │   ├── components/
│   │   │   ├── AppLayout.tsx      # Thanh điều hướng 3 phân hệ chính
│   │   │   ├── MatrixGrid.tsx     # Bảng ma trận 2 chiều (Mạch kiến thức × Mức độ)
│   │   │   ├── SpecTable.tsx      # Bản đặc tả chi tiết từng câu (Phần I–IV)
│   │   │   └── ExamDrawer.tsx     # Drawer xem nhanh đề gốc & tải PDF/R2
│   │   └── pages/
│   │       ├── BankPage.tsx       # Kho 14.118 đề thi & tìm kiếm FTS5
│   │       ├── BuilderPage.tsx    # Trình thiết kế ma trận CV 7991 & bốc câu hỏi
│   │       └── AdminPage.tsx      # Nhập JSON/CSV hàng loạt & quản lý tệp R2
│   └── worker.ts                  # Hono app gắn middleware & mount toàn bộ routes
└── vite.config.ts
```

---

## 4. Hợp đồng Kiểu Dữ liệu Chuẩn (`src/shared/types.ts`)

```ts
export type GradeLevel = "Lop 10" | "Lop 11" | "Lop 12" | "THPT / On thi" | "THPT Chung";
export type PartCode = "PART_1_MCQ" | "PART_2_TF" | "PART_3_SHORT" | "PART_4_ESSAY";
export type CognitiveLevel = "Biet" | "Hieu" | "Van dung";
export type MathStrand = "So, Dai so va Giai tich" | "Hinh hoc va Do luong" | "Thong ke va Xac suat";

export interface ExamRecord {
  id: number;
  slug: string;
  title: string;
  published_at: string;
  grade: GradeLevel;
  exam_period: string;
  has_answer_key: 0 | 1;
  has_cv7991_structure: 0 | 1;
  parsed_question_count: number;
  part_counts_json: string;
  pdf_urls_json: string;
  r2_object_key: string | null;
  source_url: string;
}

export interface QuestionBlueprint {
  id: number;
  exam_id: number;
  grade: GradeLevel;
  exam_period: string;
  part_code: PartCode;
  question_no: number;
  points: number | null;
  strand: MathStrand;
  topic: string;
  cognitive_level: CognitiveLevel;
  is_real_world: 0 | 1;
  yccd_brief: string;
  pdf_url: string;
}

export interface MatrixSlotInput {
  strand: MathStrand;
  topic?: string;
  part_code: PartCode;
  cognitive_level: CognitiveLevel;
  question_count: number;
  points_per_question: number;
}

export interface AssembleMatrixRequest {
  name: string;
  grade: GradeLevel;
  exam_period: string;
  duration_minutes: number;
  slots: MatrixSlotInput[];
}
```

---

## 5. Hợp đồng API & Logic Xử lý (`Hono Routes`)

1. **`GET /api/health`**: Kiểm tra kết nối `env.DB` (`SELECT 1`) và trả về tổng số bản ghi `matrix_exams` & `matrix_question_blueprints`.
2. **`GET /api/exams`**:
   * Query params: `grade`, `period`, `has_cv7991` (`0|1`), `q` (tìm theo tiêu đề), `page` (mặc định `1`), `limit` (tối đa `50`).
   * Lưu cache vào `env.KV` với key `exams:${grade}:${period}:${has_cv7991}:${page}` (TTL `300` giây) khi không có `q`.
3. **`GET /api/blueprints`**:
   * Query params: `grade`, `part_code`, `strand`, `topic`, `cognitive_level`, `is_real_world`, `q` (truy vấn qua bảng ảo FTS5 `blueprints_fts` khi có `q`), `page`, `limit`.
4. **`POST /api/matrix/assemble`**:
   * Kiểm tra tổng điểm: `sum(slot.question_count * slot.points_per_question)` phải bằng `10.0` (sai số `< 0.001`). Nếu khác `10.0`, trả về HTTP `400` với thông báo chi tiết điểm hiện tại.
   * Với mỗi slot, truy vấn `matrix_question_blueprints` khớp `(grade, part_code, strand, cognitive_level)` và `topic` (nếu có), ưu tiên câu hỏi mới và không trùng `id` trong cùng một đề.
   * Trả về danh sách câu hỏi được chọn, tổng hợp bảng ma trận 2 chiều, tỷ lệ `%` từng mức độ (`Biết / Hiểu / Vận dụng`) và danh sách link PDF nguồn.
5. **`GET /api/matrix/templates` & `POST /api/matrix/templates`**: Lưu và nạp lại các mẫu ma trận do giáo viên tạo (`matrix_templates` + `matrix_template_slots`).
6. **`POST /api/matrix/export`**: Nhận kết quả ma trận đã lắp ráp, trả về file CSV (UTF-8 BOM) hoặc HTML sạch có CSS `@media print` để giáo viên in ngay ra hồ sơ tổ chuyên môn.
7. **`POST /api/admin/import`** (bảo vệ bằng `ADMIN_TOKEN`):
   * Nhận mảng `exams_catalog` hoặc `question_blueprint_items` theo từng batch 100 phần tử từ tệp `toanmath-exam-matrix-bank.json`, thực thi `env.DB.batch([...])` và xóa cache KV liên quan.

---

## 6. Yêu cầu Giao diện & Trải nghiệm Giáo viên (`src/web/`)

* **Trang Kho Đề (`BankPage`):** Thanh tìm kiếm nhanh, bộ lọc Khối lớp (`Lớp 10/11/12`, `Ôn thi THPT`), Kỳ thi, nút bật lọc *"Chỉ hiện đề có đặc tả CV 7991"*. Bấm vào mỗi đề mở `ExamDrawer` xem ngay cấu trúc Phần I–IV và nút tải PDF gốc (hoặc từ R2 nếu đã đồng bộ).
* **Trang Thiết kế Ma trận (`BuilderPage`):**
  * Có sẵn 2 nút nạp nhanh mẫu chuẩn: **Mẫu THPT 2025+ (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn = 10đ)** và **Mẫu Định kỳ 70/30 (TN + Tự luận = 10đ)**.
  * Bảng cấu hình từng ô ma trận tự động tính tổng điểm và thanh chỉ báo tỷ lệ `%` **Biết – Hiểu – Vận dụng** theo [khung Viện ISA / CV 7991](https://isavn.edu.vn/bai-viet/muc-do-nhan-thuc-biet-hieu-van-dung-va-thang-bloom).
  * Nút **"Bốc câu hỏi từ ngân hàng"** gọi `/api/matrix/assemble`, cho phép giáo viên bấm **"Đổi câu khác"** trên từng dòng câu hỏi nếu chưa ưng ý, rồi bấm **"Xuất Ma trận & Đặc tả"**.
* **Trang Quản trị (`AdminPage`):** Nhập `ADMIN_TOKEN`, kéo thả tệp `toanmath-exam-matrix-bank.json` để đồng bộ từng batch lên D1 (hiển thị thanh tiến độ % hoàn thành) và công cụ kiểm tra các đề chưa có bản lưu trên R2.
