export type SpatialSolidKind =
  | 'pyramid_square'
  | 'pyramid_perp'
  | 'tetrahedron'
  | 'prism_tri'
  | 'cube'
  | 'cone'
  | 'cylinder'
  | 'sphere';

export type SpatialStudioTab = 'solids' | 'construct' | 'oxyz' | 'lesson_script' | 'ai_practice';

export type SpatialCameraPreset =
  | 'textbook_34'
  | 'top_plan'
  | 'front_elev'
  | 'along_intersection'
  | 'oxyz_iso';

export type SpatialAngleVisualMode = 'none' | 'line_base' | 'dihedral';

export type Vec3Tuple = [number, number, number];

export interface SpatialCustomPoint {
  id: string;
  label: string;
  coords: Vec3Tuple;
  source: 'vertex' | 'midpoint' | 'edge_ratio' | 'free';
  edgeKey?: string;
  ratio?: number;
  color: string;
}

export interface SpatialCustomSegment {
  id: string;
  fromLabel: string;
  toLabel: string;
  from: Vec3Tuple;
  to: Vec3Tuple;
  color: string;
  dashed?: boolean;
  isAltitude?: boolean;
}

export interface SpatialSectionAnchor {
  edgeIndex: number;
  ratio: number; // 0..1
  label: string;
}

export interface OxyzPlaneConfig {
  enabled: boolean;
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface OxyzSphereConfig {
  enabled: boolean;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
}

export interface OxyzLineConfig {
  enabled: boolean;
  point: Vec3Tuple;
  dir: Vec3Tuple;
}

export interface OxyzSceneConfig {
  vecU: Vec3Tuple;
  vecV: Vec3Tuple;
  showCrossProduct: boolean;
  showParallelogram: boolean;
  plane: OxyzPlaneConfig;
  sphere: OxyzSphereConfig;
  line: OxyzLineConfig;
}

export interface SpatialAiProblemPlan {
  title: string;
  summaryVi: string;
  solidKind: SpatialSolidKind;
  baseSize: number;
  height: number;
  angleVisual: SpatialAngleVisualMode;
  sectionEnabled: boolean;
  sectionAnchors?: [SpatialSectionAnchor, SpatialSectionAnchor, SpatialSectionAnchor];
  hintsZpd: [string, string, string];
  keyFormulaLatex: string;
  source: 'gemini-4-hydrogen' | 'analytical-parser';
}

export interface SpatialGeometrySyncState {
  activeTab: SpatialStudioTab;
  solidKind: SpatialSolidKind;
  baseSize: number; // 1.5 .. 6
  height: number; // 1.5 .. 6
  unfoldProgress: number; // 0 .. 1
  xrayMode: boolean;
  autoDashedHidden: boolean;
  showAltitude: boolean;
  showVertexLabels: boolean;
  angleVisual: SpatialAngleVisualMode;
  sectionEnabled: boolean;
  sectionMode: 'three_points' | 'horizontal_slice';
  sectionHeightRatio: number; // 0.1 .. 0.9
  sectionAnchors: [SpatialSectionAnchor, SpatialSectionAnchor, SpatialSectionAnchor];
  customPoints: SpatialCustomPoint[];
  customSegments: SpatialCustomSegment[];
  oxyz: OxyzSceneConfig;
  cameraPreset: SpatialCameraPreset;
  cameraPosition?: Vec3Tuple;
  cameraTarget?: Vec3Tuple;
  zpdScaffoldLevel: 1 | 2 | 3;
  activeProblemTitle?: string;
  activeScriptId?: string;
  activeScriptStep?: number;
  updatedAt?: string;
}

export interface SpatialChallengeItem {
  id: string;
  grade: string;
  titleVi: string;
  promptVi: string;
  hintVi: string;
  solidKind: SpatialSolidKind;
  baseSize: number;
  height: number;
  taskType: 'pick_vertex' | 'build_section_sides' | 'set_unfold' | 'oxyz_orthogonal';
  targetVertexLabel?: string;
  targetSectionSides?: number;
  successExplanationLatex: string;
}

export const DEFAULT_OXYZ_CONFIG: OxyzSceneConfig = {
  vecU: [2, 1, 0],
  vecV: [0, 2, 1],
  showCrossProduct: true,
  showParallelogram: true,
  plane: {
    enabled: true,
    a: 1,
    b: 1,
    c: 1,
    d: -3,
  },
  sphere: {
    enabled: true,
    cx: 0,
    cy: 0,
    cz: 0,
    radius: 2.6,
  },
  line: {
    enabled: false,
    point: [-1, 0, 1],
    dir: [1, 1, 0.5],
  },
};

export const DEFAULT_SPATIAL_GEOMETRY_STATE: SpatialGeometrySyncState = {
  activeTab: 'solids',
  solidKind: 'pyramid_perp',
  baseSize: 3.6,
  height: 3.8,
  unfoldProgress: 0,
  xrayMode: true,
  autoDashedHidden: true,
  showAltitude: true,
  showVertexLabels: true,
  angleVisual: 'dihedral',
  sectionEnabled: false,
  sectionMode: 'three_points',
  sectionHeightRatio: 0.45,
  sectionAnchors: [
    { edgeIndex: 4, ratio: 0.5, label: 'M' },
    { edgeIndex: 5, ratio: 0.45, label: 'N' },
    { edgeIndex: 6, ratio: 0.65, label: 'P' },
  ],
  customPoints: [],
  customSegments: [],
  oxyz: DEFAULT_OXYZ_CONFIG,
  cameraPreset: 'textbook_34',
  zpdScaffoldLevel: 2,
};

export const SPATIAL_CHALLENGES: SpatialChallengeItem[] = [
  {
    id: 'ch-altitude-foot',
    grade: 'Lớp 11',
    titleVi: 'Xác định chân đường cao hình chóp SA ⊥ (ABCD)',
    promptVi:
      'Cho hình chóp S.ABCD có SA ⊥ (ABCD). Hãy xoay hình và bấm trực tiếp vào ĐỈNH là hình chiếu vuông góc của S lên mặt phẳng đáy (ABCD).',
    hintVi: 'Vì SA vuông góc với toàn bộ mặt phẳng (ABCD) nên hình chiếu của S xuống đáy nằm ngay tại giao điểm của đường thẳng SA với đáy.',
    solidKind: 'pyramid_perp',
    baseSize: 3.6,
    height: 3.8,
    taskType: 'pick_vertex',
    targetVertexLabel: 'A',
    successExplanationLatex: 'SA \\perp (ABCD) \\Rightarrow H \\equiv A,\\; d(S,(ABCD)) = SA',
  },
  {
    id: 'ch-regular-foot',
    grade: 'Lớp 11',
    titleVi: 'Tìm hình chiếu vuông góc của đỉnh S trong chóp đều',
    promptVi:
      'Cho hình chóp tứ giác đều S.ABCD. Hãy xoay góc nhìn X-Quang và bấm chọn đúng điểm là chân đường cao hạ từ S xuống mặt phẳng đáy (ABCD).',
    hintVi: 'Trong hình chóp đều, các cạnh bên bằng nhau nên chân đường cao trùng với tâm đường tròn ngoại tiếp đáy (giao điểm hai đường chéo AC và BD).',
    solidKind: 'pyramid_square',
    baseSize: 3.6,
    height: 4.0,
    taskType: 'pick_vertex',
    targetVertexLabel: 'O',
    successExplanationLatex: 'SO \\perp (ABCD),\\; O = AC \\cap BD',
  },
  {
    id: 'ch-section-quad',
    grade: 'Lớp 11',
    titleVi: 'Dựng thiết diện tứ giác cắt hình chóp S.ABCD',
    promptVi:
      'Bật mặt cắt thiết diện qua 3 điểm (M, N, P) và điều chỉnh vị trí các điểm trên cạnh bên sao cho mặt phẳng (MNP) cắt đủ 4 cạnh bên tạo thành thiết diện TỨ GIÁC.',
    hintVi: 'Đặt M, N, P nằm giữa các cạnh bên (tỉ số 0.25 – 0.75) để mặt phẳng không bị cắt xuống đáy quá sớm.',
    solidKind: 'pyramid_square',
    baseSize: 3.6,
    height: 4.0,
    taskType: 'build_section_sides',
    targetSectionSides: 4,
    successExplanationLatex: '(MNP) \\cap S.ABCD = \\text{Tứ giác } MNPQ',
  },
  {
    id: 'ch-net-unfold',
    grade: 'Lớp 8–11',
    titleVi: 'Khai triển lưới 2D kiểm chứng diện tích toàn phần',
    promptVi:
      'Kéo thanh trượt "Trải phẳng 3D ↔ 2D" đạt tối thiểu 85% để mở bung toàn bộ các mặt bên hình chóp lên mặt phẳng đáy.',
    hintVi: 'Chuyển sang tab Khối 3D & Trải phẳng rồi kéo thanh trượt Trải phẳng về phía bên phải.',
    solidKind: 'pyramid_square',
    baseSize: 3.4,
    height: 3.4,
    taskType: 'set_unfold',
    successExplanationLatex: 'S_{tp} = S_{\\text{đáy}} + S_{xq} = a^2 + 4 \\cdot \\frac{1}{2} a \\cdot d',
  },
];
