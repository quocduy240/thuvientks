export interface MoetExamSectionSpec {
  id: string;
  title: string;
  format: 'multiple_choice' | 'true_false' | 'short_answer' | 'essay' | 'zpd_scaffold';
  questionCount: number;
  points: number;
  weightPercent: number;
  contextualGuidance: string;
}

export interface MoetExamTemplate {
  id: string;
  code: string;
  title: string;
  circularRef: string;
  updatedYear: string;
  gradeScope: string;
  durationMinutes: number;
  summary: string;
  isOfficialLatest: boolean;
  cognitiveMatrix: {
    nhanBiet: number; // %
    thongHieu: number; // %
    vanDung: number; // %
    vanDungCao: number; // %
  };
  sections: MoetExamSectionSpec[];
  scaffoldMarkdown: string;
  sampleLatexSnippets: string[];
  updatedAt: string;
}

export type AiAgentTierId = 'free_basic' | 'teacher_pro_monthly' | 'teacher_pro_annual' | 'center_department_annual';

export interface AiAgentPlanSpec {
  id: AiAgentTierId;
  name: string;
  billingCycle: 'free' | 'monthly' | 'annual';
  retailPriceVnd: number;
  wholesaleApiCostVnd: number;
  monthlyQuota: number;
  seatsIncluded: number;
  targetAudience: string;
  highlights: string[];
  recommended?: boolean;
}

export interface TeacherAgentLicense {
  teacherEmail: string;
  teacherName: string;
  planId: AiAgentTierId;
  status: 'active' | 'pending_approval' | 'expired';
  quotaMonthly: number;
  quotaUsedThisMonth: number;
  personaPrompt: string;
  preferredCircularCode: string;
  requestedPlanId?: AiAgentTierId;
  requestedNote?: string;
  activatedAt: string;
  expiresAt: string;
  updatedAt: string;
}

export interface OnlineExamQuestionItem {
  id: string;
  label: string;
  promptText: string;
  latex?: string;
  maxPoints: number;
  questionType: 'multiple_choice' | 'true_false' | 'short_answer' | 'essay';
  expectedAnswer: string;
  topicTag: string;
}

export type ExamFigureAlign = 'left' | 'center' | 'right' | 'float-right';

export type ExamFigureKind =
  | 'geometry_3d'
  | 'graph_2d'
  | 'variation_table'
  | 'hand_sketch'
  | 'essay_grid'
  | 'meet_qr';

export interface ExamEmbeddedFigure {
  id: string;
  kind: ExamFigureKind;
  /** Safe data:image/png, data:image/jpeg, or data:image/svg+xml URL */
  dataUrl: string;
  align: ExamFigureAlign;
  /** 25 to 100 percentage of printable column width */
  widthPercent: number;
  caption: string;
  metaSummary?: string;
  createdAt: string;
}

export type PrintPaperSize = 'A4' | 'A5';
export type PrintOrientation = 'portrait' | 'landscape';

export interface PrintTemplateProfile {
  id: string;
  name: string;
  ownerEmail: string;
  paperSize: PrintPaperSize;
  orientation: PrintOrientation;
  marginsMm: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  columns: 1 | 2;
  fontFamily: 'serif' | 'sans';
  fontSizePt: number;
  departmentHeader: string;
  schoolHeader: string;
  examTitleBanner: string;
  examCodeLabel: string;
  durationLabel: string;
  showStudentInfoLines: boolean;
  showScoreBox: boolean;
  showPageNumbers: boolean;
  footerNote: string;
  /** Pro features */
  logoDataUrl?: string;
  watermarkText?: string;
  includeAnswerKeyPage: boolean;
  includeOmrBubbleSheet: boolean;
  isDefault?: boolean;
  updatedAt: string;
}

export function createDefaultPrintTemplateProfile(ownerEmail = ''): PrintTemplateProfile {
  return {
    id: 'tpl-default-moet-a4',
    name: 'Mẫu chuẩn Bộ GD&ĐT (A4 · 1 cột)',
    ownerEmail,
    paperSize: 'A4',
    orientation: 'portrait',
    marginsMm: { top: 18, bottom: 18, left: 20, right: 16 },
    columns: 1,
    fontFamily: 'serif',
    fontSizePt: 13,
    departmentHeader: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
    schoolHeader: 'TRUNG TÂM TOÁN HỌC KHAI SÁNG',
    examTitleBanner: 'ĐỀ KIỂM TRA CHẤT LƯỢNG MÔN TOÁN',
    examCodeLabel: 'Mã đề: 101',
    durationLabel: 'Thời gian làm bài: 90 phút (không kể thời gian phát đề)',
    showStudentInfoLines: true,
    showScoreBox: true,
    showPageNumbers: true,
    footerNote: 'Toán Học Khai Sáng · thuvien.toankhaisang.app — Học bản chất, vững tư duy',
    logoDataUrl: '',
    watermarkText: '',
    includeAnswerKeyPage: false,
    includeOmrBubbleSheet: false,
    isDefault: true,
    updatedAt: new Date().toISOString(),
  };
}

export interface ExamStudioDraftPayload {
  draftId: string;
  title: string;
  grade: string;
  folderId: string;
  groupName: string;
  accessLevel: 'free' | 'member';
  durationMinutes: number;
  summary: string;
  contentMarkdown: string;
  latexFormula: string;
  sourceDocUrl: string;
  selectedTemplateId: string;
  embeddedFigures: ExamEmbeddedFigure[];
  printTemplate: PrintTemplateProfile;
  publishAsOnlineExam: boolean;
  meetRoomId: string;
  updatedAt: string;
}

export interface OnlineExamAssignment {
  id: string;
  resourceId: string;
  title: string;
  grade: string;
  groupName: string;
  teacherEmail: string;
  teacherName: string;
  durationMinutes: number;
  dueDateLabel: string;
  gradingMode: 'ai_then_teacher_approve' | 'teacher_manual';
  questions: OnlineExamQuestionItem[];
  embeddedFigures?: ExamEmbeddedFigure[];
  printTemplate?: PrintTemplateProfile;
  createdAt: string;
}

export interface GradedQuestionDetail {
  questionId: string;
  studentAnswer: string;
  isCorrect: boolean;
  awardedPoints: number;
  maxPoints: number;
  aiExplanation: string;
  knowledgeGapTag: string;
}

export interface StudentExamSubmission {
  id: string;
  assignmentId: string;
  studentName: string;
  studentEmail: string;
  grade: string;
  submittedAt: string;
  answers: Record<string, string>;
  status: 'submitted' | 'ai_graded' | 'teacher_approved';
  aiSuggestedScore: number;
  finalApprovedScore: number;
  maxScore: number;
  details: GradedQuestionDetail[];
  aiSummaryReport: string;
  remedialPlan: string[];
  teacherNote: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface CalculatorStoreSku {
  id: string;
  modelCode: string;
  name: string;
  brand: string;
  moetCircularRef: string;
  retailPriceVnd: number;
  wholesaleCostVnd: number;
  stockQty: number;
  warrantyMonths: number;
  highlights: string[];
  gradeRecommendation: string;
  externalAffiliateUrl?: string;
  inStock: boolean;
}

export type CalculatorOrderStatus =
  | 'pending_confirm'
  | 'packing'
  | 'shipping_cod'
  | 'delivered'
  | 'cancelled';

export interface CalculatorOrderItem {
  skuId: string;
  skuName: string;
  quantity: number;
  unitRetailVnd: number;
  unitWholesaleVnd: number;
}

export interface CalculatorOrderRecord {
  id: string;
  orderCode: string;
  buyerName: string;
  buyerRole: 'student' | 'teacher' | 'parent';
  buyerEmail: string;
  buyerPhone: string;
  shippingMethod: 'home_delivery' | 'center_pickup';
  shippingAddress: string;
  paymentMethod: 'cod' | 'bank_transfer_qr';
  items: CalculatorOrderItem[];
  subtotalVnd: number;
  discountCode: string;
  discountPercent: number;
  discountVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  estimatedGrossProfitVnd: number;
  affiliateCode: string;
  affiliateOwnerName: string;
  affiliateCommissionVnd: number;
  affiliatePaid: boolean;
  status: CalculatorOrderStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiscountVoucherRule {
  code: string;
  label: string;
  percentOff: number;
  eligibleRole: 'all' | 'teacher' | 'student_honor';
  minQty: number;
  active: boolean;
}

export interface AffiliatePartnerRecord {
  code: string;
  ownerName: string;
  ownerEmail: string;
  ownerRole: 'teacher' | 'student';
  commissionRatePercent: number;
  clicksCount: number;
  ordersCount: number;
  totalRevenueVnd: number;
  totalCommissionVnd: number;
  paidCommissionVnd: number;
  createdAt: string;
}

export const DEFAULT_AI_AGENT_PLANS: AiAgentPlanSpec[] = [
  {
    id: 'free_basic',
    name: 'AI Soạn Đề Cơ Bản (Miễn phí)',
    billingCycle: 'free',
    retailPriceVnd: 0,
    wholesaleApiCostVnd: 6000,
    monthlyQuota: 5,
    seatsIncluded: 1,
    targetAudience: 'Giáo viên trải nghiệm soạn đề chuẩn Bộ GD&ĐT',
    highlights: [
      '5 lượt sinh đề & gợi ý câu hỏi toán mỗi tháng',
      'Dùng toàn bộ khung biểu mẫu đề chuẩn Bộ GD&ĐT mới nhất',
      'Kiểm tra nhanh cú pháp công thức LaTeX & xuất phiếu A4',
    ],
  },
  {
    id: 'teacher_pro_monthly',
    name: 'AI Agent Chuyên Gia Soạn Đề (Gói Tháng)',
    billingCycle: 'monthly',
    retailPriceVnd: 149000,
    wholesaleApiCostVnd: 28000,
    monthlyQuota: 80,
    seatsIncluded: 1,
    targetAudience: 'Giáo viên đứng lớp dạy thêm, ôn thi vào 10 & THPT QG',
    highlights: [
      '80 lượt/tháng sinh trọn bộ đề, ma trận đặc tả & thang điểm chi tiết',
      'Huấn luyện AI Agent theo phong cách ra đề cá nhân của từng thầy cô',
      'Tự trộn 4 mã đề, sinh câu hỏi tương tự theo vùng ZPD & AI chấm bài online',
    ],
    recommended: true,
  },
  {
    id: 'teacher_pro_annual',
    name: 'AI Agent Chuyên Gia Soạn Đề (Trọn Gói Năm)',
    billingCycle: 'annual',
    retailPriceVnd: 1390000,
    wholesaleApiCostVnd: 320000,
    monthlyQuota: 100,
    seatsIncluded: 1,
    targetAudience: 'Giáo viên sử dụng xuyên suốt năm học (Tiết kiệm 22%)',
    highlights: [
      '100 lượt/tháng suốt 12 tháng · Ưu tiên mô hình giải Toán chuyên sâu',
      'Lưu không giới hạn bộ đề cá nhân & giáo trình theo lớp dạy',
      'Tặng mã giảm 10% khi mua máy tính cầm tay cho lớp & kích hoạt Affiliate 8%',
    ],
  },
  {
    id: 'center_department_annual',
    name: 'Gói Tổ Bộ Môn / Trung Tâm (Giá Sỉ 10 Giáo Viên)',
    billingCycle: 'annual',
    retailPriceVnd: 4900000,
    wholesaleApiCostVnd: 1150000,
    monthlyQuota: 450,
    seatsIncluded: 10,
    targetAudience: 'Trường học, tổ Toán & trung tâm bồi dưỡng (chỉ 40.800đ/GV/tháng)',
    highlights: [
      '450 lượt/tháng dùng chung cho tối đa 10 tài khoản giáo viên',
      'SuperAdmin phân bổ quota từng thầy cô & duyệt chuẩn đề toàn trung tâm',
      'Báo cáo tiến độ chấm bài AI và lỗ hổng kiến thức theo từng lớp học',
    ],
  },
];

export const DEFAULT_DISCOUNT_VOUCHERS: DiscountVoucherRule[] = [
  {
    code: 'GV-TKS10',
    label: 'Ưu đãi 10% dành riêng Giáo viên đứng lớp',
    percentOff: 10,
    eligibleRole: 'teacher',
    minQty: 1,
    active: true,
  },
  {
    code: 'HS-GIOI12',
    label: 'Thưởng giảm 12% cho Học sinh học tốt / Vượt ZPD',
    percentOff: 12,
    eligibleRole: 'student_honor',
    minQty: 1,
    active: true,
  },
  {
    code: 'COMBO-LOP15',
    label: 'Ưu đãi nhóm lớp 15% khi đặt từ 3 máy trở lên',
    percentOff: 15,
    eligibleRole: 'all',
    minQty: 3,
    active: true,
  },
];

export const DEFAULT_MOET_EXAM_TEMPLATES: MoetExamTemplate[] = [
  {
    id: 'moet-thpt-2025-2026',
    code: 'MOET-THPT-2025',
    title: 'Đề Thi Tốt Nghiệp THPT Toán (Chuẩn GDPT 2018 · Cập nhật 2025–2026)',
    circularRef: 'Quyết định 764/QĐ-BGDĐT · Cấu trúc 3 phần mới',
    updatedYear: '2025–2026',
    gradeScope: 'Lớp 12',
    durationMinutes: 90,
    summary:
      'Cấu trúc chính thức của Bộ GD&ĐT gồm 3 phần (12 câu TN 4 lựa chọn · 4 câu Đúng/Sai · 6 câu Trả lời ngắn), tổng 10 điểm, nhấn mạnh mô hình hóa thực tiễn.',
    isOfficialLatest: true,
    cognitiveMatrix: {
      nhanBiet: 30,
      thongHieu: 40,
      vanDung: 20,
      vanDungCao: 10,
    },
    sections: [
      {
        id: 'sec-1',
        title: 'PHẦN I · Câu trắc nghiệm nhiều phương án lựa chọn (12 câu)',
        format: 'multiple_choice',
        questionCount: 12,
        points: 3.0,
        weightPercent: 30,
        contextualGuidance:
          'Mỗi câu 0,25 điểm. Tập trung mức Nhận biết – Thông hiểu: Khảo sát hàm số, Nguyên hàm–Tích phân, Xác suất, Hình Oxyz cơ bản.',
      },
      {
        id: 'sec-2',
        title: 'PHẦN II · Câu trắc nghiệm Đúng / Sai (4 câu · 16 ý)',
        format: 'true_false',
        questionCount: 4,
        points: 4.0,
        weightPercent: 40,
        contextualGuidance:
          'Mỗi câu gồm 4 mệnh đề a, b, c, d phân hóa từ dễ đến khó (đúng 1 ý: 0,1đ; 2 ý: 0,25đ; 3 ý: 0,5đ; 4 ý: 1,0đ). Bắt buộc gắn 1–2 bối cảnh thực tế.',
      },
      {
        id: 'sec-3',
        title: 'PHẦN III · Câu trắc nghiệm Trả lời ngắn (6 câu)',
        format: 'short_answer',
        questionCount: 6,
        points: 3.0,
        weightPercent: 30,
        contextualGuidance:
          'Mỗi câu 0,5 điểm, điền tối đa 4 ký tự số/dấu âm/dấu phẩy. Đánh giá năng lực Vận dụng & Mô hình hóa tối ưu, xác suất có điều kiện, thể tích/khoảng cách.',
      },
    ],
    scaffoldMarkdown: `## MA TRẬN & THÔNG TIN ĐỀ THI (CHUẨN BGDĐT 2025–2026)
- Môn: Toán học · Thời gian làm bài: 90 phút (không kể thời gian phát đề)
- Tỷ trọng năng lực: Nhận biết 30% · Thông hiểu 40% · Vận dụng 20% · Vận dụng cao 10%

## PHẦN I · TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (3,0 điểm — 12 câu)
Câu 1. Cho hàm số y = f(x) có bảng biến thiên trên đoạn [-2; 3]. Hàm số đồng biến trên khoảng nào dưới đây?
- A. (-2; 0)
- B. (0; 2)
- C. (2; 3)
- D. (-2; 3)

Câu 2. Trong không gian Oxyz, cho mặt phẳng (P): 2x - y + 3z - 5 = 0. Vectơ nào sau đây là một vectơ pháp tuyến của (P)?
- A. n = (2; -1; 3)
- B. n = (2; 1; 3)
- C. n = (2; -1; -5)
- D. n = (-1; 3; -5)

## PHẦN II · TRẮC NGHIỆM ĐÚNG / SAI (4,0 điểm — 4 câu, mỗi câu 4 ý a, b, c, d)
Câu 13. Một vật chuyển động thẳng với vận tốc v(t) = -t^2 + 6t (m/s) trong khoảng thời gian từ t = 0 đến t = 6 giây.
- a) Vận tốc của vật tại thời điểm t = 2 giây là 8 m/s. [Đúng / Sai]
- b) Gia tốc của vật tại thời điểm t = 3 giây bằng 0 m/s^2. [Đúng / Sai]
- c) Quãng đường vật đi được trong 3 giây đầu tiên là 18 mét. [Đúng / Sai]
- d) Vận tốc lớn nhất vật đạt được trong quá trình chuyển động là 10 m/s. [Đúng / Sai]

## PHẦN III · TRẢ LỜI NGẮN (3,0 điểm — 6 câu, mỗi câu 0,5 điểm)
Câu 17. Một xưởng sản xuất muốn làm hộp không nắp từ tấm bìa hình vuông cạnh 24 cm bằng cách cắt bốn góc bốn hình vuông cạnh x (cm). Tìm x để thể tích hộp lớn nhất.
- Đáp số điền phiếu: 4

## HƯỚNG DẪN CHẤM & PHÂN TÍCH LỖI SAI
- Câu 1: B | Câu 2: A | Câu 13: a-Đ, b-Đ, c-Đ, d-S (v_max = 9 m/s) | Câu 17: V(x) = x(24 - 2x)^2 đạt cực đại tại x = 4 cm.`,
    sampleLatexSnippets: [
      'v(t) = -t^2 + 6t \\implies s = \\int_0^3 (-t^2 + 6t)\\,dt = 18',
      'V(x) = x(24 - 2x)^2, \\quad V\'(x) = 0 \\iff x = 4\\text{ cm}',
    ],
    updatedAt: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'moet-vao10-2025-2026',
    code: 'MOET-VAO10-2025',
    title: 'Đề Tuyển Sinh Vào Lớp 10 THPT (Chuẩn CT GDPT 2018 · 120 phút)',
    circularRef: 'Thông tư 30/2024/TT-BGDĐT · Đề minh họa Sở GD&ĐT 2025–2026',
    updatedYear: '2025–2026',
    gradeScope: 'Lớp 9',
    durationMinutes: 120,
    summary:
      'Gồm 5 bài tự luận chuẩn cấu trúc thi vào 10 mới: tích hợp Xác suất – Thống kê, Biểu thức căn & Vi-ét, Toán thực tế liên môn, Hình học phẳng & Không gian thực tiễn.',
    isOfficialLatest: true,
    cognitiveMatrix: {
      nhanBiet: 20,
      thongHieu: 40,
      vanDung: 30,
      vanDungCao: 10,
    },
    sections: [
      {
        id: 'v10-1',
        title: 'Bài I · Thống kê – Xác suất & Rút gọn biểu thức chứa căn',
        format: 'essay',
        questionCount: 2,
        points: 2.5,
        weightPercent: 25,
        contextualGuidance:
          'Bổ sung câu đọc bảng tần số ghép nhóm hoặc tính xác suất biến cố theo chương trình GDPT 2018 mới.',
      },
      {
        id: 'v10-2',
        title: 'Bài II · Giải bài toán bằng cách lập PT/Hệ PT & Định lý Vi-ét',
        format: 'essay',
        questionCount: 2,
        points: 2.5,
        weightPercent: 25,
        contextualGuidance:
          'Ưu tiên bài toán lãi suất, chuyển động, năng suất và ứng dụng Vi-ét tính giá trị biểu thức không cần giải nghiệm.',
      },
      {
        id: 'v10-3',
        title: 'Bài III · Hình học thực tế (Trụ/Nón/Cầu) & Hình học đường tròn',
        format: 'essay',
        questionCount: 2,
        points: 4.0,
        weightPercent: 40,
        contextualGuidance:
          'Gồm 1 bài tính diện tích/thể tích vật thể thực tế (1,0đ) và 1 bài đường tròn 3 ý phân hóa (3,0đ).',
      },
      {
        id: 'v10-4',
        title: 'Bài IV · Vận dụng cao (Tối ưu thực tế / Bất đẳng thức)',
        format: 'essay',
        questionCount: 1,
        points: 1.0,
        weightPercent: 10,
        contextualGuidance:
          'Bài toán tối ưu hóa chi phí hoặc hình học cực trị giúp phân loại học sinh giỏi.',
      },
    ],
    scaffoldMarkdown: `## ĐỀ THI TUYỂN SINH VÀO LỚP 10 THPT (CHUẨN GDPT 2018 — 120 PHÚT)
- Tổng điểm: 10,0 điểm · Ma trận: Nhận biết 20% · Thông hiểu 40% · Vận dụng 30% · Vận dụng cao 10%

## BÀI I · THỐNG KÊ – XÁC SUẤT & BIỂU THỨC ĐẠI SỐ (2,5 điểm)
1. Một hộp chứa 5 thẻ ghi số từ 1 đến 5. Rút ngẫu nhiên 1 thẻ. Tính xác suất để số ghi trên thẻ là số nguyên tố.
2. Cho biểu thức A = (sqrt(x) + 2)/(sqrt(x) - 1) với x >= 0, x != 1. Tính giá trị A khi x = 9 và tìm x nguyên để A nhận giá trị nguyên.

## BÀI II · TOÁN THỰC TẾ & HỆ THỨC VI-ÉT (2,5 điểm)
1. Hai đội công nhân cùng làm chung một công việc thì hoàn thành trong 12 ngày. Nếu đội I làm 4 ngày và đội II làm 6 ngày thì xong 2/5 công việc. Hỏi mỗi đội làm riêng mất bao lâu?
2. Cho phương trình x^2 - 5x + 3 = 0 có hai nghiệm x1, x2. Không giải phương trình, tính P = x1^2 + x2^2 - x1.x2.

## BÀI III · HÌNH HỌC THỰC TẾ & ĐƯỜNG TRÒN (4,0 điểm)
1. Một lon nước hình trụ có bán kính đáy R = 3 cm và chiều cao h = 12 cm. Tính thể tích lon nước (lấy pi ≈ 3,14).
2. Cho tam giác ABC nhọn (AB < AC) nội tiếp đường tròn (O), các đường cao BD và CE cắt nhau tại H.
- a) Chứng minh tứ giác BEDC nội tiếp.
- b) Chứng minh AE.AB = AD.AC.
- c) Kẻ đường kính AK của (O). Chứng minh tứ giác BHCK là hình bình hành.

## BÀI IV · TỐI ƯU HÓA THỰC TẾ (1,0 điểm)
Một bác nông dân có 40 mét lưới rào muốn quây một mảnh vườn hình chữ nhật sát một bức tường gạch sẵn có (không cần rào cạnh sát tường). Tìm kích thước mảnh vườn để diện tích lớn nhất.

## ĐÁP ÁN TÓM TẮT
- Bài I: P = 3/5; A(9) = 5/2.
- Bài II: P = 5^2 - 3.3 = 16.
- Bài IV: S(x) = x(40 - 2x) đạt cực đại 200 m^2 khi rộng 10m, dài 20m.`,
    sampleLatexSnippets: [
      'P = x_1^2 + x_2^2 - x_1 x_2 = (x_1 + x_2)^2 - 3x_1 x_2 = 16',
      'S(x) = x(40 - 2x) = -2(x - 10)^2 + 200 \\le 200',
    ],
    updatedAt: '2026-01-20T00:00:00.000Z',
  },
  {
    id: 'moet-thcs-cv7991',
    code: 'MOET-CV7991-THCS',
    title: 'Đề Kiểm Tra Định Kỳ THCS (Chuẩn Công Văn 7991/BGDĐT · Lớp 6–8)',
    circularRef: 'Công văn 7991/BGDĐT-GDTrH · Ma trận & Bản đặc tả 4 mức độ',
    updatedYear: '2025–2026',
    gradeScope: 'Lớp 6–8',
    durationMinutes: 90,
    summary:
      'Cấu trúc chuẩn 7991 gồm Trắc nghiệm nhiều lựa chọn + Đúng/Sai + Tự luận, đảm bảo tỷ lệ 40% Nhận biết · 30% Thông hiểu · 20% Vận dụng · 10% Vận dụng cao.',
    isOfficialLatest: true,
    cognitiveMatrix: {
      nhanBiet: 40,
      thongHieu: 30,
      vanDung: 20,
      vanDungCao: 10,
    },
    sections: [
      {
        id: 'cv-1',
        title: 'Phần I · Trắc nghiệm khách quan (3,0 điểm)',
        format: 'multiple_choice',
        questionCount: 12,
        points: 3.0,
        weightPercent: 30,
        contextualGuidance: 'Kiểm tra nhận diện công thức, tính chất cơ bản Đại số & Hình học.',
      },
      {
        id: 'cv-2',
        title: 'Phần II · Tự luận nền tảng & Thông hiểu (4,0 điểm)',
        format: 'essay',
        questionCount: 3,
        points: 4.0,
        weightPercent: 40,
        contextualGuidance: 'Biến đổi đa thức/phương trình, vẽ đồ thị hàm số và bài tập tam giác đồng dạng.',
      },
      {
        id: 'cv-3',
        title: 'Phần III · Vận dụng thực tế & Nâng cao ZPD (3,0 điểm)',
        format: 'zpd_scaffold',
        questionCount: 2,
        points: 3.0,
        weightPercent: 30,
        contextualGuidance: 'Gắn 1 bài toán thực tiễn đời sống và 1 câu mở rộng tư duy.',
      },
    ],
    scaffoldMarkdown: `## ĐỀ KIỂM TRA ĐỊNH KỲ TOÁN THCS (CHUẨN CV 7991/BGDĐT — 90 PHÚT)
- Ma trận: Nhận biết 40% · Thông hiểu 30% · Vận dụng 20% · Vận dụng cao 10%

## PHẦN I · TRẮC NGHIỆM KHÁCH QUAN (3,0 điểm)
Câu 1. Phương trình 2x - 6 = 0 có nghiệm là:
- A. x = -3  |  B. x = 3  |  C. x = 6  |  D. x = 1/3

## PHẦN II · TỰ LUẬN THÔNG HIỂU (4,0 điểm)
Bài 1 (2,0 điểm). Giải các phương trình sau:
- a) 3(x - 2) + 4 = 13
- b) (x + 1)/2 - (x - 2)/3 = 2

Bài 2 (2,0 điểm). Cho hàm số bậc nhất y = 2x - 4. Vẽ đồ thị hàm số và tính diện tích tam giác tạo bởi đồ thị với hai trục tọa độ Ox, Oy.

## PHẦN III · VẬN DỤNG THỰC TẾ & TƯ DUY ZPD (3,0 điểm)
Bài 3 (2,0 điểm). Một cửa hàng giảm giá 15% cho toàn bộ máy tính học sinh. Bạn An mua một chiếc máy tính sau giảm giá hết 544.000 đồng. Hỏi giá niêm yết ban đầu là bao nhiêu?
Bài 4 (1,0 điểm). Tìm giá trị nhỏ nhất của biểu thức M = x^2 - 6x + 14.

## THANG ĐIỂM CHẤM
- Câu 1: B | Bài 1a: x = 5 | Bài 2: S = 4 (đvdt) | Bài 3: 640.000đ | Bài 4: M_min = 5 khi x = 3.`,
    sampleLatexSnippets: [
      'M = (x - 3)^2 + 5 \\ge 5 \\implies M_{\\min} = 5 \\text{ khi } x = 3',
    ],
    updatedAt: '2026-01-12T00:00:00.000Z',
  },
  {
    id: 'moet-zpd-3zone',
    code: 'TKS-ZPD-45P',
    title: 'Phiếu Đánh Giá Phân Tầng 3 Vùng ZPD Khai Sáng (Lớp 4–12 · 45 phút)',
    circularRef: 'Chuẩn Sư phạm Vygotsky ZPD · Toán Học Khai Sáng',
    updatedYear: '2026',
    gradeScope: 'Liên cấp (Lớp 4–12)',
    durationMinutes: 45,
    summary:
      'Thiết kế riêng cho lớp học đa trình độ: tách 3 vùng Hiện tại (4đ) · ZPD có Giàn giáo gợi mở (4đ) · Bứt phá (2đ) giúp chẩn đoán đúng lỗ hổng kiến thức.',
    isOfficialLatest: true,
    cognitiveMatrix: {
      nhanBiet: 30,
      thongHieu: 30,
      vanDung: 30,
      vanDungCao: 10,
    },
    sections: [
      {
        id: 'zpd-1',
        title: 'Vùng 1 · Vùng Hiện Tại (Tự làm độc lập — 4,0 điểm)',
        format: 'essay',
        questionCount: 2,
        points: 4.0,
        weightPercent: 40,
        contextualGuidance: 'Tạo đà tự tin cho học sinh, đo chắc nền tảng gốc.',
      },
      {
        id: 'zpd-2',
        title: 'Vùng 2 · Vùng Phát Triển Gần ZPD (Kèm 2 nấc gợi mở — 4,0 điểm)',
        format: 'zpd_scaffold',
        questionCount: 2,
        points: 4.0,
        weightPercent: 40,
        contextualGuidance: 'Viết kèm Gợi mở Nấc 1 (định hướng) và Gợi mở Nấc 2 (cầu nối công thức).',
      },
      {
        id: 'zpd-3',
        title: 'Vùng 3 · Vùng Bứt Phá & Liên Hệ Xuyên Cấp (2,0 điểm)',
        format: 'essay',
        questionCount: 1,
        points: 2.0,
        weightPercent: 20,
        contextualGuidance: 'Nối bài toán sang khái niệm lớp trên hoặc bối cảnh thực tiễn.',
      },
    ],
    scaffoldMarkdown: `## PHIẾU ĐÁNH GIÁ 3 VÙNG ZPD TOÁN HỌC KHAI SÁNG (45 PHÚT)

## VÙNG 1 · VÙNG HIỆN TẠI (4,0 điểm — Tự làm không cần gợi ý)
Câu 1. [Nhập bài tập nền tảng kiểm tra kiến thức gốc...]

## VÙNG 2 · VÙNG PHÁT TRIỂN GẦN ZPD (4,0 điểm — Có giàn giáo sư phạm)
Câu 2. [Nhập bài toán cốt lõi của chuyên đề...]
- Gợi mở Nấc 1: [Đặt câu hỏi định hướng bản chất...]
- Gợi mở Nấc 2: [Gợi ý công thức / hình vẽ cầu nối...]

## VÙNG 3 · VÙNG BỨT PHÁ (2,0 điểm — Mô hình hóa & Liên kết)
Câu 3. [Nhập bài toán mở rộng tư duy...]`,
    sampleLatexSnippets: ['a = \\frac{\\Delta y}{\\Delta x}'],
    updatedAt: '2026-02-01T00:00:00.000Z',
  },
];

export const DEFAULT_CALCULATOR_STORE_SKUS: CalculatorStoreSku[] = [
  {
    id: 'sku-casio-580vnx',
    modelCode: 'FX-580VNX',
    name: 'Casio fx-580VN X ClassWiz Chính Hãng (Tem Bitex)',
    brand: 'Casio (Bitex)',
    moetCircularRef: 'Được Bộ GD&ĐT cho phép mang vào phòng thi THPT & Vào 10',
    retailPriceVnd: 695000,
    wholesaleCostVnd: 540000,
    stockQty: 42,
    warrantyMonths: 84,
    highlights: [
      '521 tính năng chuyên sâu · Màn hình LCD độ phân giải cao 4×',
      'Giải hệ PT 4 ẩn, BPT bậc 4, phân phối xác suất chuẩn GDPT 2018',
      'Bảo hành chính hãng Bitex 7 năm · Tặng vỏ bảo vệ & sổ tay phím tắt TKS',
    ],
    gradeRecommendation: 'Khuyên dùng: Lớp 6 – Lớp 12',
    inStock: true,
  },
  {
    id: 'sku-casio-880btg',
    modelCode: 'FX-880BTG',
    name: 'Casio fx-880BTG Thế Hệ Mới (ClassWiz II · Mã QR)',
    brand: 'Casio (Bitex)',
    moetCircularRef: 'Chuẩn Bộ GD&ĐT · Hỗ trợ xuất đồ thị mã QR học tập',
    retailPriceVnd: 745000,
    wholesaleCostVnd: 585000,
    stockQty: 28,
    warrantyMonths: 84,
    highlights: [
      'Phím bấm tròn êm ái, giao diện tiếng Việt siêu trực quan cho CT mới',
      'Tích hợp Bảng tính Spreadsheet & Hộp Toán học (Tung xúc xắc/Đồng xu)',
      'Bảo hành chính hãng 7 năm · Quét QR hiển thị đồ thị tức thì',
    ],
    gradeRecommendation: 'Khuyên dùng: Lớp 8 – Lớp 12 (CT GDPT 2018)',
    inStock: true,
  },
  {
    id: 'sku-vinacal-680ex',
    modelCode: 'VNC-680EX',
    name: 'Vinacal 680EX Plus (Tính Giới Hạn Lim & Ma Trận Nhanh)',
    brand: 'Vinacal',
    moetCircularRef: 'Được Bộ GD&ĐT cho phép mang vào phòng thi Quốc Gia',
    retailPriceVnd: 540000,
    wholesaleCostVnd: 410000,
    stockQty: 35,
    warrantyMonths: 24,
    highlights: [
      'Tính trực tiếp giới hạn Lim, tìm đỉnh Parabol & cực trị nhanh',
      '525 tính năng · Thiết kế gọn nhẹ, pin bền bỉ, giá cực tốt cho học sinh',
      'Bảo hành 2 năm 1 đổi 1 tại trung tâm Toán Học Khai Sáng',
    ],
    gradeRecommendation: 'Khuyên dùng: Lớp 8 – Lớp 12 · Tiết kiệm',
    inStock: true,
  },
  {
    id: 'sku-flexio-fx799vn',
    modelCode: 'FLX-799VN',
    name: 'Thiên Long Flexio Fx799VN (Chuyên Hình Học Không Gian Oxyz)',
    brand: 'Thiên Long Flexio',
    moetCircularRef: 'Chuẩn Bộ GD&ĐT · Hợp tác phát triển cho học sinh Việt Nam',
    retailPriceVnd: 590000,
    wholesaleCostVnd: 445000,
    stockQty: 31,
    warrantyMonths: 24,
    highlights: [
      'Tính năng Hình học Oxyz độc quyền: khoảng cách, góc, phương trình mặt phẳng',
      'Tốc độ xử lý cực nhanh · Màn hình sắc nét chống lóa mắt',
      'Bảo hành chính hãng Thiên Long 2 năm · Tặng bộ đề bấm máy TKS',
    ],
    gradeRecommendation: 'Khuyên dùng: Lớp 9 – Lớp 12 Ôn thi ĐH',
    inStock: true,
  },
];
