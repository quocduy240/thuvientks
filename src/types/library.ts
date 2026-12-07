export type LibraryResourceType = 'exam' | 'document' | 'video' | 'resource';

export type LibraryScope = 'center_shared' | 'personal';

export type LibraryOwnerRole = 'teacher' | 'student' | 'admin';

export type LibraryZpdZone = 'actual' | 'zpd' | 'scaffold' | 'all';

export type LibraryViewMode = 'grid' | 'list' | 'shelf';

export type ReaderPaperTheme = 'light' | 'sepia' | 'contrast';

export interface LibraryFolder {
  id: string;
  name: string;
  color: string;
  iconName: string;
  scope: LibraryScope;
  ownerUid: string;
  ownerEmail: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryResourceItem {
  id: string;
  title: string;
  type: LibraryResourceType;
  scope: LibraryScope;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  ownerRole: LibraryOwnerRole;
  grade: string;
  subjectTopic: string;
  zpdZone: LibraryZpdZone;
  folderId: string;
  tags: string[];
  accentColor: string;
  summary: string;
  contentMarkdown: string;
  latexSnippets: string[];
  videoUrl: string;
  externalUrl: string;
  attachmentName: string;
  attachmentMime: string;
  /** Optional runtime/server attachment data URL (excluded from Firestore 1MB docs). */
  attachmentDataUrl?: string;
  isPinned: boolean;
  isFavorite: boolean;
  personalNote: string;
  downloadsCount: number;
  viewsCount: number;
  clonedFromId: string;
  /** Admin-controlled permission: allow students/parents to share this resource on social media. */
  allowPublicShare?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LibrarySnapshot {
  resources: LibraryResourceItem[];
  folders: LibraryFolder[];
  updatedAt: string;
}

export const LIBRARY_ACCENT_SWATCHES = [
  { id: 'navy', hex: '#0F2D52', label: 'Xanh Khai Sáng' },
  { id: 'crimson', hex: '#C8102E', label: 'Đỏ Đề thi' },
  { id: 'emerald', hex: '#047857', label: 'Xanh Tư duy' },
  { id: 'amber', hex: '#B45309', label: 'Vàng Hổ phách' },
  { id: 'indigo', hex: '#3730A3', label: 'Chàm Hình học' },
  { id: 'teal', hex: '#0F766E', label: 'Ngọc Video' },
] as const;

export const LIBRARY_TYPE_META: Record<
  LibraryResourceType,
  {
    labelVi: string;
    labelEn: string;
    shortVi: string;
    defaultAccent: string;
  }
> = {
  exam: {
    labelVi: 'Đề thi & Phiếu bài tập',
    labelEn: 'Exams & Worksheets',
    shortVi: 'Đề thi',
    defaultAccent: '#C8102E',
  },
  document: {
    labelVi: 'Tài liệu & Giáo án',
    labelEn: 'Study Docs & Notes',
    shortVi: 'Tài liệu',
    defaultAccent: '#0F2D52',
  },
  video: {
    labelVi: 'Video bài giảng',
    labelEn: 'Video Lectures',
    shortVi: 'Video',
    defaultAccent: '#0F766E',
  },
  resource: {
    labelVi: 'Tài nguyên & Công thức',
    labelEn: 'Formulas & Resources',
    shortVi: 'Tài nguyên',
    defaultAccent: '#3730A3',
  },
};

export const LIBRARY_GRADE_OPTIONS = [
  'Liên cấp (Lớp 4–12)',
  'Lớp 4',
  'Lớp 5',
  'Lớp 6',
  'Lớp 7',
  'Lớp 8',
  'Lớp 9',
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
] as const;

export function createInitialLibrarySnapshot(): LibrarySnapshot {
  const now = new Date().toISOString();

  const folders: LibraryFolder[] = [
    {
      id: 'fld-center-exams',
      name: 'Kho Đề Chuẩn ZPD (Lớp 5–12)',
      color: '#C8102E',
      iconName: 'FileCheck2',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      description: 'Bộ đề kiểm tra năng lực đầu vào, đề giữa kỳ & phiếu bài phân tầng 3 vùng ZPD.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fld-center-docs',
      name: 'Chuyên đề Bản chất Toán học',
      color: '#0F2D52',
      iconName: 'BookOpen',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      description: 'Giáo trình tư duy khai sáng không học vẹt, sơ đồ mạch kiến thức xuyên cấp.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fld-center-videos',
      name: 'Kho Video Bài Giảng Khai Sáng',
      color: '#0F766E',
      iconName: 'PlayCircle',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      description: 'Video ngắn 8–15 phút tháo gỡ trực quan các nút thắt Đại số & Hình học.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fld-center-resources',
      name: 'Sổ tay Công thức & Bảng CAD',
      color: '#3730A3',
      iconName: 'Compass',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      description: 'Bảng tóm tắt LaTeX, lưới trục tọa độ in A4 và mẫu hình vẽ trực quan.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fld-teacher-khoi',
      name: 'Giáo án Giảng dạy Thầy Khôi',
      color: '#0F2D52',
      iconName: 'FolderKanban',
      scope: 'personal',
      ownerUid: 'demo-teacher-khoi',
      ownerEmail: 'thaykhoi.tks@gmail.com',
      description: 'Kế hoạch bài giảng đa cấp ZPD tuần này và bộ câu hỏi gợi mở Socratic.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fld-student-quan',
      name: 'Sổ Tay Ôn Thi Lớp 8 — Minh Quân',
      color: '#047857',
      iconName: 'Bookmark',
      scope: 'personal',
      ownerUid: 'demo-student-quan',
      ownerEmail: 'minhquan.lop8@gmail.com',
      description: 'Tài liệu đã lưu từ thư viện trung tâm kèm ghi chú riêng trước kỳ kiểm tra.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const resources: LibraryResourceItem[] = [
    {
      id: 'lib-center-exam-01',
      title: 'Đề Chẩn Đoán ZPD Đa Cấp: Phương Trình & Hàm Số (Có Đáp Án + Giàn Giáo)',
      type: 'exam',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      ownerName: 'Ban Chuyên môn TKS',
      ownerRole: 'admin',
      grade: 'Lớp 8',
      subjectTopic: 'Phương trình bậc nhất & Hàm số tuyến tính',
      zpdZone: 'zpd',
      folderId: 'fld-center-exams',
      tags: ['Đề thi ZPD', 'In A4 đẹp', 'Có đáp án', 'Lớp 8'],
      accentColor: '#C8102E',
      summary:
        'Phiếu đề 45 phút chia rõ 3 vùng Vygotsky: Vùng Hiện tại (tự làm 4 điểm), Vùng ZPD (có 3 nấc gợi mở 4 điểm) và Vùng Bứt phá (2 điểm tư duy mô hình hóa).',
      contentMarkdown: `## PHẦN I · VÙNG HIỆN TẠI (Khởi động chắc gốc — 4,0 điểm)
Câu 1. Giải phương trình bậc nhất một ẩn và nêu ý nghĩa hình học của nghiệm trên trục số:
- a) 3x - 9 = 0
- b) 2(x + 4) - 5 = 11

Câu 2. Cho hàm số y = 2x - 4. Tìm tọa độ giao điểm của đồ thị với trục Ox và trục Oy.

## PHẦN II · VÙNG PHÁT TRIỂN GẦN ZPD (Tư duy có giàn giáo — 4,0 điểm)
Câu 3. Một bể nước đang có 120 lít nước. Người ta mở vòi chảy thêm đều đặn 15 lít mỗi phút.
- a) Lập công thức biểu diễn lượng nước V (lít) theo thời gian t (phút).
- b) Hỏi sau bao lâu bể đạt 345 lít?
- Gợi mở Nấc 1: Lượng nước tăng thêm sau t phút là bao nhiêu?
- Gợi mở Nấc 2: Liên hệ hệ số góc a = 15 với tốc độ chảy mỗi phút.

## PHẦN III · VÙNG BỨT PHÁ (Kết nối liên cấp — 2,0 điểm)
Câu 4. Tìm tham số m để hai đường thẳng (d1): y = (m - 1)x + 3 và (d2): y = 2x - 1 cắt nhau tại một điểm có hoành độ dương.

## HƯỚNG DẪN CHẤM & TỰ KIỂM CHỨNG
- Câu 1: x = 3 và x = 4.
- Câu 2: Giao Ox tại A(2; 0), giao Oy tại B(0; -4).
- Câu 3: V(t) = 15t + 120; t = 15 phút.
- Câu 4: Điều kiện cắt nhau m != 3; hoành độ giao điểm x = -4/(m - 3) > 0 => m < 3.`,
      latexSnippets: [
        '3x - 9 = 0 \\iff x = 3',
        'V(t) = 15t + 120 = 345 \\implies t = 15',
        'x_0 = \\frac{-4}{m - 3} > 0 \\iff m < 3',
      ],
      videoUrl: '',
      externalUrl: '',
      attachmentName: 'De_Chan_Doan_ZPD_Lop8_TKS.html',
      attachmentMime: 'text/html',
      isPinned: true,
      isFavorite: true,
      personalNote: 'Bản chuẩn trung tâm — sẵn sàng in A4 phát đầu buổi hoặc gửi học sinh làm trực tuyến.',
      downloadsCount: 148,
      viewsCount: 412,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-center-exam-02',
      title: 'Bộ Đề Luyện Thi Vào 10 Chuyên Đề: Hệ Thức Vi-ét & Đường Tròn Nội Tiếp',
      type: 'exam',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      ownerName: 'ThS. Nguyễn Minh Khôi',
      ownerRole: 'teacher',
      grade: 'Lớp 9',
      subjectTopic: 'Phương trình bậc hai & Hình học đường tròn',
      zpdZone: 'zpd',
      folderId: 'fld-center-exams',
      tags: ['Thi vào 10', 'Vi-ét', 'Hình học 9', 'Chuẩn Sở GD'],
      accentColor: '#C8102E',
      summary:
        'Tuyển chọn 5 bài toán cốt lõi thường xuất hiện trong đề tuyển sinh lớp 10, trình bày kèm sơ đồ phân tích ngược từ kết luận.',
      contentMarkdown: `## BÀI 1 · HỆ THỨC VI-ÉT KHÔNG ĐỐI XỨNG (2,5 điểm)
Cho phương trình bậc hai x^2 - 2(m + 1)x + m^2 + 2 = 0.
1. Tìm m để phương trình có hai nghiệm phân biệt x1, x2.
2. Tìm giá trị của m sao cho x1^2 + x2^2 = 20.

## BÀI 2 · TỨ GIÁC NỘI TIẾP & ĐỒNG DẠNG (3,5 điểm)
Cho tam giác ABC nhọn nội tiếp đường tròn (O), hai đường cao BD và CE cắt nhau tại H.
1. Chứng minh tứ giác BEDC nội tiếp và xác định tâm đường tròn ngoại tiếp tứ giác đó.
2. Chứng minh AE . AB = AD . AC.
3. Kẻ đường kính AK của (O). Chứng minh tứ giác BHCK là hình bình hành.

## BÍ QUYẾT KHAI SÁNG KHI VẼ HÌNH
- Vẽ đường tròn (O) trước rồi lấy tam giác ABC lệch tâm để dễ nhìn trực tâm H.
- Luôn đánh dấu ký hiệu góc vuông và các cặp góc nội tiếp cùng chắn một cung.`,
      latexSnippets: [
        '\\Delta\' = (m+1)^2 - (m^2 + 2) = 2m - 1 > 0 \\iff m > \\frac{1}{2}',
        'x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1 x_2 = 20',
        '\\triangle AED \\sim \\triangle ACB \\implies AE \\cdot AB = AD \\cdot AC',
      ],
      videoUrl: '',
      externalUrl: '',
      attachmentName: 'Bo_De_Vao_10_Viet_DuongTron_TKS.html',
      attachmentMime: 'text/html',
      isPinned: true,
      isFavorite: false,
      personalNote: 'Nhắc học sinh vẽ đường kính AK nét đứt màu xanh trên bảng AutoCAD.',
      downloadsCount: 231,
      viewsCount: 620,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-center-doc-01',
      title: 'Cẩm Nang Bản Chất Phân Số — Tỉ Số — Tỉ Lệ Thức Xuyên Cấp (Lớp 5 → Lớp 8)',
      type: 'document',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      ownerName: 'ThS. Nguyễn Minh Khôi',
      ownerRole: 'teacher',
      grade: 'Liên cấp (Lớp 4–12)',
      subjectTopic: 'Cầu nối Tri thức Xuyên cấp · Số học & Đại số',
      zpdZone: 'all',
      folderId: 'fld-center-docs',
      tags: ['Xuyên cấp', 'Bản chất', 'Vygotsky ZPD', 'Tài liệu gốc'],
      accentColor: '#0F2D52',
      summary:
        'Tài liệu cốt lõi giải thích tại sao quy đồng phân số Lớp 5, tỉ lệ thức Lớp 7 và hàm số tuyến tính Lớp 8 cùng xuất phát từ một bản chất duy nhất: sự bảo toàn tỉ lệ.',
      contentMarkdown: `## 1. TẠI SAO HỌC SINH HAY NHẦM KHI CHUYỂN CẤP?
Nhiều em học thuộc "nhân chéo chia ngang" nhưng không nhìn thấy hình ảnh trực quan của tỉ số trên thanh đoạn thẳng. Khi lên lớp 8 gặp phân thức đại số, các em lập tức bị tắc nghẽn.

## 2. SƠ ĐỒ BẢN CHẤT 3 TẦNG
- Tầng Tiểu học (Lớp 5): Phân số a/b biểu diễn a phần bằng nhau trên tổng b phần đơn vị.
- Tầng THCS nền tảng (Lớp 7): Tỉ lệ thức a/b = c/d giữ nguyên độ dốc (hệ số tỉ lệ k).
- Tầng Hàm số (Lớp 8–9): Độ dốc k chính là hệ số góc a trong đồ thị y = ax!

## 3. BÀI TẬP THỰC HÀNH CẦU NỐI
Hãy cùng vẽ 3 hình chữ nhật đồng dạng có tỉ số rộng/dài = 2/3, sau đó đặt góc trái dưới của cả 3 hình tại gốc tọa độ O(0;0). Em nhận thấy đỉnh đối diện của 3 hình nằm trên đường nào?`,
      latexSnippets: [
        '\\frac{a}{b} = \\frac{c}{d} = k \\iff \\frac{y}{x} = k \\iff y = kx',
        '\\frac{2}{3} = \\frac{4}{6} = \\frac{6}{9} \\implies \\text{Cùng thuộc đường thẳng } y = \\frac{2}{3}x',
      ],
      videoUrl: '',
      externalUrl: '',
      attachmentName: 'Cam_Nang_Ban_Chat_Phan_So_Xuyen_Cap.html',
      attachmentMime: 'text/html',
      isPinned: false,
      isFavorite: true,
      personalNote: 'Dùng cho buổi dạy gộp liên cấp (Bảng Liên Thông) rất hiệu quả.',
      downloadsCount: 184,
      viewsCount: 530,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-center-video-01',
      title: 'Video Bài Giảng Trực Quan: Bản Chất Đạo Hàm & Tiếp Tuyến Đồ Thị (12 phút)',
      type: 'video',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      ownerName: 'ThS. Nguyễn Minh Khôi',
      ownerRole: 'teacher',
      grade: 'Lớp 11',
      subjectTopic: 'Giải tích 11 · Đạo hàm & Tốc độ biến thiên',
      zpdZone: 'zpd',
      folderId: 'fld-center-videos',
      tags: ['Video bài giảng', 'Đạo hàm', 'Trực quan', 'Lớp 11'],
      accentColor: '#0F766E',
      summary:
        'Hiểu sâu bản chất đạo hàm qua hình ảnh cát tuyến tiến dần về tiếp tuyến và vận tốc tức thời — không học vẹt bảng công thức.',
      contentMarkdown: `## MỤC LỤC TIMELINE BÀI GIẢNG
- 00:00 – 03:10: Câu chuyện đồng hồ tốc độ xe máy và vận tốc trung bình vs vận tốc tức thời.
- 03:10 – 07:45: Khi khoảng thời gian Δt thu nhỏ dần về 0, cát tuyến PQ xoay thành tiếp tuyến tại P.
- 07:45 – 10:30: Tự chứng minh công thức đạo hàm của f(x) = x^2 bằng hình vuông mở rộng cạnh Δx.
- 10:30 – 12:00: Bài tập tự kiểm chứng 3 phút trên bảng đồ thị Mafs.

## CÂU HỎI TỰ CHIÊM NGHIỆM SAU KHI XEM
Nếu một hàm số đồng biến trên khoảng (a; b), hệ số góc tiếp tuyến f'(x) mang dấu gì? Hãy tự phác họa minh họa vào sổ tay cá nhân của em.`,
      latexSnippets: [
        'f\'(x_0) = \\lim_{\\Delta x \\to 0} \\frac{f(x_0 + \\Delta x) - f(x_0)}{\\Delta x}',
        'y - f(x_0) = f\'(x_0)(x - x_0)',
      ],
      videoUrl: 'https://www.youtube.com/watch?v=9vKqVkMQHKk',
      externalUrl: '',
      attachmentName: '',
      attachmentMime: '',
      isPinned: true,
      isFavorite: true,
      personalNote: 'Video trực quan kinh điển giúp học sinh Lớp 11 hết sợ phần Giải tích.',
      downloadsCount: 96,
      viewsCount: 745,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-center-video-02',
      title: 'Video Bài Giảng: Hình Học Không Gian & Phương Pháp Dựng Thiết Diện Dễ Hiểu',
      type: 'video',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      ownerName: 'Cô Phạm Thu Hà',
      ownerRole: 'teacher',
      grade: 'Lớp 11',
      subjectTopic: 'Hình học không gian · Giao tuyến & Thiết diện',
      zpdZone: 'scaffold',
      folderId: 'fld-center-videos',
      tags: ['Video bài giảng', 'Hình không gian', 'Thiết diện', 'Giàn giáo'],
      accentColor: '#0F766E',
      summary:
        '3 quy tắc vàng xác định giao tuyến hai mặt phẳng và mở rộng mặt phẳng cắt hình chóp từng bước rõ ràng.',
      contentMarkdown: `## 3 QUY TẮC VÀNG TRONG VIDEO
1. Quy tắc Điểm Chung Thứ Nhất: Tìm điểm có sẵn nằm trên cả hai mặt phẳng.
2. Quy tắc Kéo Dài Đồng Phẳng: Chỉ kéo dài hai đường thẳng nằm TRONG CÙNG MỘT MẶT PHẲNG đáy hoặc mặt bên để tìm giao điểm mới.
3. Quy tắc Song Song: Nếu mặt phẳng cắt chứa đường thẳng d song song mặt bên, giao tuyến cũng song song với d.

## BÀI TẬP ÁP DỤNG
Cho hình chóp S.ABCD có đáy ABCD là hình thang (AB // CD). Lấy M là trung điểm SA, N là trung điểm SB. Tìm thiết diện của (MNC) với hình chóp.`,
      latexSnippets: [
        '(P) \\cap (Q) = AB, \\quad d \\subset (P),\\; d \\parallel (Q) \\implies d \\parallel AB',
      ],
      videoUrl: 'https://www.youtube.com/watch?v=WUvTyaaNkzM',
      externalUrl: '',
      attachmentName: '',
      attachmentMime: '',
      isPinned: false,
      isFavorite: false,
      personalNote: 'Xem trước khi vào buổi chuyên đề Hình không gian tối Thứ 6.',
      downloadsCount: 72,
      viewsCount: 389,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-center-res-01',
      title: 'Sổ Tay 7 Hằng Đẳng Thức & Biến Đổi Đại Số Chuẩn In A4 (Dán Bàn Học)',
      type: 'resource',
      scope: 'center_shared',
      ownerUid: 'tks-center-admin',
      ownerEmail: 'toankhaisang@gmail.com',
      ownerName: 'Ban Chuyên môn TKS',
      ownerRole: 'admin',
      grade: 'Lớp 8',
      subjectTopic: 'Đại số · Hằng đẳng thức đáng nhớ',
      zpdZone: 'actual',
      folderId: 'fld-center-resources',
      tags: ['Công thức A4', 'In dán tường', 'LaTeX chuẩn', 'Lớp 8-9'],
      accentColor: '#3730A3',
      summary:
        'Bảng tra cứu 1 trang A4 siêu sắc nét gồm 7 hằng đẳng thức, quy tắc tách hạng tử và bẫy dấu thường gặp khi làm bài kiểm tra.',
      contentMarkdown: `## NHÓM 1 · BÌNH PHƯƠNG & HIỆU HAI BÌNH PHƯƠNG
- Bình phương của một tổng: (a + b)^2 = a^2 + 2ab + b^2
- Bình phương của một hiệu: (a - b)^2 = a^2 - 2ab + b^2
- Hiệu hai bình phương: a^2 - b^2 = (a - b)(a + b)

## NHÓM 2 · LẬP PHƯƠNG
- Lập phương của một tổng: (a + b)^3 = a^3 + 3a^2b + 3ab^2 + b^3
- Lập phương của một hiệu: (a - b)^3 = a^3 - 3a^2b + 3ab^2 - b^3
- Tổng hai lập phương: a^3 + b^3 = (a + b)(a^2 - ab + b^2)
- Hiệu hai lập phương: a^3 - b^3 = (a - b)(a^2 + ab + b^2)

## LƯU Ý TRÁNH MẤT ĐIỂM OAN
- Luôn đặt dấu ngoặc khi biểu thức a hoặc b có hệ số: (2x)^2 = 4x^2, KHÔNG phải 2x^2.
- Nhớ biểu thức "bình phương thiếu" (a^2 - ab + b^2) luôn dương khi a, b không đồng thời bằng 0.`,
      latexSnippets: [
        '(a \\pm b)^2 = a^2 \\pm 2ab + b^2',
        'a^2 - b^2 = (a - b)(a + b)',
        'a^3 \\pm b^3 = (a \\pm b)(a^2 \\mp ab + b^2)',
      ],
      videoUrl: '',
      externalUrl: '',
      attachmentName: 'Bang_7_Hang_Dang_Thuc_In_A4.html',
      attachmentMime: 'text/html',
      isPinned: false,
      isFavorite: true,
      personalNote: 'Bấm nút "In A4 ngay" để in 1 tờ dán trước bàn học.',
      downloadsCount: 315,
      viewsCount: 910,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-teacher-personal-01',
      title: 'Kịch Bản Gợi Mở Socratic Buổi Tối Thứ 5 — Nhóm Đa Cấp Lớp 5–8–9–11',
      type: 'document',
      scope: 'personal',
      ownerUid: 'demo-teacher-khoi',
      ownerEmail: 'thaykhoi.tks@gmail.com',
      ownerName: 'ThS. Nguyễn Minh Khôi',
      ownerRole: 'teacher',
      grade: 'Liên cấp (Lớp 4–12)',
      subjectTopic: 'Giáo án Cá nhân · Điều phối 4 Bảng ZPD',
      zpdZone: 'zpd',
      folderId: 'fld-teacher-khoi',
      tags: ['Giáo án riêng', 'Socratic', 'Lớp tối T5'],
      accentColor: '#0F2D52',
      summary:
        'Ghi chú cá nhân của Thầy Khôi về nhịp chuyển bảng giữa 4 nhóm học sinh và các câu hỏi động viên khi các em gặp nút thắt.',
      contentMarkdown: `## NHỊP BUỔI HỌC 90 PHÚT
- 00–15p: Cả 4 bảng khởi động trên Vùng Hiện Tại để tạo sự tự tin ban đầu.
- 15–45p: Bảng 1 (Lớp 5) & Bảng 2 (Lớp 8) giải bài phân số/phương trình; thầy ghé Bảng 3 (Lớp 9) tháo gỡ bài Vi-ét.
- 45–65p: Gom Minh Quân (Lớp 8) & Gia Hân (Lớp 5) sang Bảng Liên Thông để nối trực quan tỉ số và đồ thị y = ax.
- 65–90p: Tự giải 1 bài tương tự trên bảng, chụp ảnh bài làm xuất Báo cáo Phụ huynh.

## CÂU KHÍCH LỆ RIÊNG CHO TỪNG EM
- Gia Hân (Lớp 5): Khen con vẽ sơ đồ đoạn thẳng rất gọn.
- Minh Quân (Lớp 8): Gợi ý con kiểm tra lại dấu âm khi chuyển vế, không vội vàng.`,
      latexSnippets: ['2x - 6 = 0 \\implies x = 3'],
      videoUrl: '',
      externalUrl: '',
      attachmentName: '',
      attachmentMime: '',
      isPinned: true,
      isFavorite: true,
      personalNote: 'Tài liệu riêng tư của Thầy Khôi — chỉ mình thầy thấy trong Tủ sách Cá nhân.',
      downloadsCount: 12,
      viewsCount: 28,
      clonedFromId: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lib-student-personal-01',
      title: 'Bản Ghi Chú Ôn Tập Cá Nhân: Đề ZPD Phương Trình & Lỗi Sai Cần Tránh',
      type: 'exam',
      scope: 'personal',
      ownerUid: 'demo-student-quan',
      ownerEmail: 'minhquan.lop8@gmail.com',
      ownerName: 'Trần Minh Quân',
      ownerRole: 'student',
      grade: 'Lớp 8',
      subjectTopic: 'Ôn thi giữa kỳ · Đại số 8',
      zpdZone: 'zpd',
      folderId: 'fld-student-quan',
      tags: ['Tự ôn tập', 'Đã lưu từ TKS', 'Cần hỏi Thầy'],
      accentColor: '#047857',
      summary:
        'Bản sao cá nhân em lưu từ Thư viện Chung TKS để tự đánh dấu những câu hay nhầm dấu và chuẩn bị câu hỏi gửi Thầy Khôi.',
      contentMarkdown: `## NHỮNG LỖI EM HAY MẮC PHẢI
1. Khi bỏ dấu ngoặc đằng trước có dấu trừ, hay quên đổi dấu số hạng thứ hai: -(x - 4) = -x + 4.
2. Khi tìm giao điểm với trục Ox thì cho y = 0 (không phải x = 0!).

## CÂU HỎI CẦN HỎI THẦY BUỔI TỚI
- Ở Câu 4, nếu đề yêu cầu giao điểm nằm ở góc phần tư thứ nhất thì cần thêm điều kiện tung độ y0 > 0 đúng không ạ?`,
      latexSnippets: ['-(x - 4) = -x + 4', 'y_0 = 2x_0 - 1 > 0'],
      videoUrl: '',
      externalUrl: '',
      attachmentName: '',
      attachmentMime: '',
      isPinned: true,
      isFavorite: true,
      personalNote: 'Nhớ in bản này ra kẹp vào vở Toán tối nay trước giờ học 10 phút!',
      downloadsCount: 4,
      viewsCount: 15,
      clonedFromId: 'lib-center-exam-01',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    resources,
    folders,
    updatedAt: now,
  };
}
