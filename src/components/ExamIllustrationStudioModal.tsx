import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mafs, Coordinates, Plot } from 'mafs';
import 'mafs/core.css';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Box,
  Check,
  Eraser,
  LineChart,
  Lock,
  PenTool,
  Plus,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Table2,
  Trash2,
  WrapText,
  X,
} from 'lucide-react';
import {
  SpatialGeometry3DCanvas,
  type SpatialGeometry3DCanvasHandle,
} from './SpatialGeometry3DCanvas';
import {
  DEFAULT_SPATIAL_GEOMETRY_STATE,
  type SpatialCameraPreset,
  type SpatialGeometrySyncState,
  type SpatialSolidKind,
} from '../types/spatialGeometry';
import type {
  ExamEmbeddedFigure,
  ExamFigureAlign,
} from '../types/examStudioAndCommerce';
import {
  isExamStudioFeatureAllowed,
  type ExamStudioFeaturePolicy,
} from '../types/platformGovernance';
import {
  buildEssayGridSvgDataUrl,
  buildFunction2DGraphSvgDataUrl,
  buildMeetExamQrFigureDataUrl,
  buildVariationTableSvgDataUrl,
  evaluateSafeMathExpression,
  type VariationTableColumn,
} from '../utils/examExportAndPrint';

export type IllustrationToolTab =
  | 'geometry_3d'
  | 'graph_2d'
  | 'variation_sketch'
  | 'meet_qr';

interface ExamIllustrationStudioModalProps {
  isOpen: boolean;
  initialTab?: IllustrationToolTab;
  examTitle: string;
  defaultMeetRoomId?: string;
  teacherTier: 'free' | 'pro';
  featurePolicy?: ExamStudioFeaturePolicy | null;
  onClose: () => void;
  onInsertFigure: (figure: ExamEmbeddedFigure) => void;
  onRequestUpgrade?: () => void;
}

const SOLID_OPTIONS: Array<{ id: SpatialSolidKind; label: string }> = [
  { id: 'pyramid_perp', label: 'Chóp SA ⊥ (ABCD)' },
  { id: 'pyramid_square', label: 'Chóp tứ giác đều' },
  { id: 'tetrahedron', label: 'Tứ diện S.ABC' },
  { id: 'prism_tri', label: 'Lăng trụ tam giác' },
  { id: 'cube', label: 'Hình lập phương' },
  { id: 'cone', label: 'Hình nón tròn xoay' },
  { id: 'cylinder', label: 'Hình trụ tròn xoay' },
  { id: 'sphere', label: 'Mặt cầu tâm O' },
];

const CAMERA_PRESETS: Array<{ id: SpatialCameraPreset; label: string }> = [
  { id: 'textbook_34', label: 'Góc chuẩn SGK 3/4' },
  { id: 'front_elev', label: 'Chính diện' },
  { id: 'top_plan', label: 'Nhìn từ trên' },
];

const GRAPH_PRESETS: Array<{ label: string; expr: string; secondary?: string; xMin: number; xMax: number; yMin: number; yMax: number }> = [
  { label: 'Parabol', expr: 'x^2 - 4*x + 3', xMin: -2, xMax: 6, yMin: -3, yMax: 6 },
  { label: 'Bậc 3', expr: 'x^3 - 3*x + 1', xMin: -3, xMax: 3, yMin: -4, yMax: 5 },
  { label: 'Phân thức', expr: '(2*x - 1)/(x - 1)', xMin: -5, xMax: 7, yMin: -4, yMax: 8 },
  { label: 'Hàm lượng giác', expr: '2*sin(x)', secondary: 'cos(x)', xMin: -6, xMax: 6, yMin: -3, yMax: 3 },
];

const VARIATION_PRESETS: Array<{ label: string; columns: VariationTableColumn[] }> = [
  {
    label: 'Bậc 3 (2 cực trị)',
    columns: [
      { xLabel: '-∞', yPrimeAtPoint: '', yPrimeSignBetween: '+', yValue: '-∞', yLevel: 'low' },
      { xLabel: '0', yPrimeAtPoint: '0', yPrimeSignBetween: '-', yValue: '4', yLevel: 'high' },
      { xLabel: '2', yPrimeAtPoint: '0', yPrimeSignBetween: '+', yValue: '0', yLevel: 'low' },
      { xLabel: '+∞', yPrimeAtPoint: '', yPrimeSignBetween: '', yValue: '+∞', yLevel: 'high' },
    ],
  },
  {
    label: 'Parabol y = ax² + bx + c',
    columns: [
      { xLabel: '-∞', yPrimeAtPoint: '', yPrimeSignBetween: '-', yValue: '+∞', yLevel: 'high' },
      { xLabel: '2', yPrimeAtPoint: '0', yPrimeSignBetween: '+', yValue: '-1', yLevel: 'low' },
      { xLabel: '+∞', yPrimeAtPoint: '', yPrimeSignBetween: '', yValue: '+∞', yLevel: 'high' },
    ],
  },
  {
    label: 'Phân thức (TCĐ x = 1)',
    columns: [
      { xLabel: '-∞', yPrimeAtPoint: '', yPrimeSignBetween: '-', yValue: '2', yLevel: 'high' },
      { xLabel: '1', yPrimeAtPoint: '||', yPrimeSignBetween: '-', yValue: '-∞ | +∞', yLevel: 'mid' },
      { xLabel: '+∞', yPrimeAtPoint: '', yPrimeSignBetween: '', yValue: '2', yLevel: 'low' },
    ],
  },
];

export const ExamIllustrationStudioModal: React.FC<ExamIllustrationStudioModalProps> = ({
  isOpen,
  initialTab = 'geometry_3d',
  examTitle,
  defaultMeetRoomId = 'tks-zpd-room-1',
  teacherTier,
  featurePolicy,
  onClose,
  onInsertFigure,
  onRequestUpgrade,
}) => {
  const [activeTab, setActiveTab] = useState<IllustrationToolTab>(initialTab);
  const [align, setAlign] = useState<ExamFigureAlign>('center');
  const [widthPercent, setWidthPercent] = useState<number>(65);
  const [caption, setCaption] = useState<string>('Hình 1. Minh họa bài toán');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Tab 1: 3D Geometry state
  const canvas3DRef = useRef<SpatialGeometry3DCanvasHandle | null>(null);
  const [geoState, setGeoState] = useState<SpatialGeometrySyncState>(() => ({
    ...DEFAULT_SPATIAL_GEOMETRY_STATE,
    activeTab: 'solids',
    solidKind: 'pyramid_perp',
    xrayMode: true,
    autoDashedHidden: true,
    showAltitude: true,
    showVertexLabels: true,
  }));

  // Tab 2: 2D Graph state
  const [graphExpr, setGraphExpr] = useState<string>('x^2 - 4*x + 3');
  const [graphSecondary, setGraphSecondary] = useState<string>('');
  const [xMin, setXMin] = useState<number>(-2);
  const [xMax, setXMax] = useState<number>(6);
  const [yMin, setYMin] = useState<number>(-3);
  const [yMax, setYMax] = useState<number>(6);

  // Tab 3: Variation Table / Hand Sketch / Essay Grid
  const [subTool3, setSubTool3] = useState<'variation' | 'sketch' | 'essay'>('variation');
  const [varCols, setVarCols] = useState<VariationTableColumn[]>(VARIATION_PRESETS[0].columns);
  const [essayHeading, setEssayHeading] = useState<string>('Phần bài làm tự luận của học sinh');
  const [essayLines, setEssayLines] = useState<number>(7);
  const [essayStyle, setEssayStyle] = useState<'dotted' | 'solid' | 'grid'>('dotted');

  // Hand Sketch Canvas state
  const sketchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [sketchColor, setSketchColor] = useState<string>('#0F2D52');
  const [sketchWidth, setSketchWidth] = useState<number>(2.5);
  const [sketchMode, setSketchMode] = useState<'pen' | 'eraser'>('pen');

  // Tab 4: Meet QR
  const [meetRoomId, setMeetRoomId] = useState<string>(defaultMeetRoomId || 'tks-zpd-room-1');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setStatusNote(null);
    }
  }, [isOpen, initialTab]);

  // Initialize white background on sketch canvas whenever sketch tab becomes active
  useEffect(() => {
    if (!isOpen || activeTab !== 'variation_sketch' || subTool3 !== 'sketch') return;
    const canvas = sketchCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Light subtle grid
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1;
    for (let x = 24; x < canvas.width; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 24; y < canvas.height; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  }, [isOpen, activeTab, subTool3]);

  const canUse3D = isExamStudioFeatureAllowed(featurePolicy, 'geometry3dInsert', teacherTier);
  const canUse2D = isExamStudioFeatureAllowed(featurePolicy, 'graph2dInsert', teacherTier);
  const canUseVarSketch = isExamStudioFeatureAllowed(
    featurePolicy,
    'variationTableAndSketch',
    teacherTier
  );
  const canUseQr = isExamStudioFeatureAllowed(featurePolicy, 'meetExamQrInsert', teacherTier);

  const isCurrentTabAllowed =
    (activeTab === 'geometry_3d' && canUse3D) ||
    (activeTab === 'graph_2d' && canUse2D) ||
    (activeTab === 'variation_sketch' && canUseVarSketch) ||
    (activeTab === 'meet_qr' && canUseQr);

  const variationSvgUrl = useMemo(
    () => buildVariationTableSvgDataUrl({ columns: varCols }),
    [varCols]
  );

  const essaySvgUrl = useMemo(
    () =>
      buildEssayGridSvgDataUrl({
        heading: essayHeading,
        lineCount: essayLines,
        style: essayStyle,
      }),
    [essayHeading, essayLines, essayStyle]
  );

  const meetQrPreview = useMemo(
    () => buildMeetExamQrFigureDataUrl({ roomId: meetRoomId, examTitle }),
    [meetRoomId, examTitle]
  );

  if (!isOpen) return null;

  const getSketchCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sketchCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSketchDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPtRef.current = getSketchCoords(e);
  };

  const handleSketchMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = sketchCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !lastPtRef.current) return;
    const pt = getSketchCoords(e);
    ctx.strokeStyle = sketchMode === 'eraser' ? '#FFFFFF' : sketchColor;
    ctx.lineWidth = sketchMode === 'eraser' ? 16 : sketchWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const handleSketchUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearSketchCanvas = () => {
    const canvas = sketchCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const handleConfirmInsert = () => {
    if (!isCurrentTabAllowed) {
      setStatusNote('Tính năng này hiện đang khóa đối với gói tài khoản của bạn.');
      return;
    }

    const id = `fig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const nowIso = new Date().toISOString();

    if (activeTab === 'geometry_3d') {
      const pngUrl = canvas3DRef.current?.capturePngDataUrl();
      if (!pngUrl) {
        setStatusNote('Không thể chụp khung hình 3D lúc này. Vui lòng thử xoay nhẹ hình rồi bấm lại.');
        return;
      }
      const solidLabel =
        SOLID_OPTIONS.find((s) => s.id === geoState.solidKind)?.label || 'Hình học 3D';
      onInsertFigure({
        id,
        kind: 'geometry_3d',
        dataUrl: pngUrl,
        align,
        widthPercent,
        caption: caption.trim() || `Hình 3D · ${solidLabel}`,
        metaSummary: `${solidLabel} (đáy ${geoState.baseSize}, cao ${geoState.height})`,
        createdAt: nowIso,
      });
      onClose();
      return;
    }

    if (activeTab === 'graph_2d') {
      const svgUrl = buildFunction2DGraphSvgDataUrl({
        expression: graphExpr.trim() || 'x^2',
        secondaryExpression: graphSecondary.trim() || undefined,
        xMin,
        xMax,
        yMin,
        yMax,
        label: `y = ${graphExpr.trim() || 'x^2'}`,
      });
      onInsertFigure({
        id,
        kind: 'graph_2d',
        dataUrl: svgUrl,
        align,
        widthPercent,
        caption: caption.trim() || `Đồ thị hàm số y = ${graphExpr.trim()}`,
        metaSummary: `y = ${graphExpr.trim()} trên [${xMin}; ${xMax}]`,
        createdAt: nowIso,
      });
      onClose();
      return;
    }

    if (activeTab === 'variation_sketch') {
      if (subTool3 === 'variation') {
        onInsertFigure({
          id,
          kind: 'variation_table',
          dataUrl: variationSvgUrl,
          align,
          widthPercent: Math.max(widthPercent, 75),
          caption: caption.trim() || 'Bảng biến thiên của hàm số',
          metaSummary: `${varCols.length} mốc giá trị x`,
          createdAt: nowIso,
        });
        onClose();
        return;
      }
      if (subTool3 === 'essay') {
        onInsertFigure({
          id,
          kind: 'essay_grid',
          dataUrl: essaySvgUrl,
          align: 'center',
          widthPercent: 100,
          caption: caption.trim() || essayHeading,
          metaSummary: `${essayLines} dòng kẻ (${essayStyle})`,
          createdAt: nowIso,
        });
        onClose();
        return;
      }
      const canvas = sketchCanvasRef.current;
      if (!canvas) return;
      const pngUrl = canvas.toDataURL('image/png');
      onInsertFigure({
        id,
        kind: 'hand_sketch',
        dataUrl: pngUrl,
        align,
        widthPercent,
        caption: caption.trim() || 'Hình vẽ tay minh họa',
        metaSummary: 'Bản vẽ tay trực tiếp',
        createdAt: nowIso,
      });
      onClose();
      return;
    }

    if (activeTab === 'meet_qr') {
      onInsertFigure({
        id,
        kind: 'meet_qr',
        dataUrl: meetQrPreview.dataUrl,
        align: align === 'center' ? 'float-right' : align,
        widthPercent: Math.min(45, Math.max(25, widthPercent)),
        caption: caption.trim() || `Quét mã QR vào Phòng thi Meet (${meetRoomId})`,
        metaSummary: meetQrPreview.meetExamUrl,
        createdAt: nowIso,
      });
      onClose();
    }
  };

  const tabs: Array<{
    id: IllustrationToolTab;
    label: string;
    icon: React.ReactNode;
    allowed: boolean;
  }> = [
    { id: 'geometry_3d', label: 'Hình học 3D', icon: <Box className="w-4 h-4" />, allowed: canUse3D },
    { id: 'graph_2d', label: 'Đồ thị 2D (Mafs)', icon: <LineChart className="w-4 h-4" />, allowed: canUse2D },
    {
      id: 'variation_sketch',
      label: 'BBT · Vẽ tay · Tự luận',
      icon: <Table2 className="w-4 h-4" />,
      allowed: canUseVarSketch,
    },
    { id: 'meet_qr', label: 'Mã QR Phòng thi Meet', icon: <QrCode className="w-4 h-4" />, allowed: canUseQr },
  ];

  return (
    <div className="fixed inset-0 z-[95] bg-[#0F2D52]/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl max-h-[94vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-3.5 bg-[#0F2D52] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold tracking-tight truncate">
              Xưởng Minh Họa Toán Học Nâng Cao · Chèn Trực Tiếp Vào Đề Thi
            </h3>
            <p className="text-xs text-slate-200 truncate">
              Xoay hình 3D, vẽ đồ thị 2D, dựng bảng biến thiên hoặc tạo QR Phòng thi Meet — tùy chỉnh vị trí và kích thước chuẩn in A4/A5
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition"
            aria-label="Đóng xưởng minh họa"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Tool Tabs */}
        <div className="px-4 py-2.5 bg-[#F1F5F9] border-b border-slate-200 flex items-center gap-2 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setStatusNote(null);
                  if (tab.id === 'meet_qr') {
                    setAlign('float-right');
                    setWidthPercent(30);
                    setCaption(`Quét QR vào Phòng thi Meet (${meetRoomId})`);
                  } else if (tab.id === 'geometry_3d') {
                    setAlign('center');
                    setWidthPercent(62);
                    setCaption('Hình 1. Hình không gian minh họa');
                  } else if (tab.id === 'graph_2d') {
                    setAlign('center');
                    setWidthPercent(68);
                    setCaption(`Đồ thị hàm số y = ${graphExpr}`);
                  } else {
                    setAlign('center');
                    setWidthPercent(80);
                    setCaption('Bảng biến thiên của hàm số');
                  }
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap border transition ${
                  active
                    ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {!tab.allowed && <Lock className="w-3.5 h-3.5 text-amber-500" />}
              </button>
            );
          })}
        </div>

        {/* Main Workspace */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-white">
          {!isCurrentTabAllowed ? (
            <div className="max-w-lg mx-auto my-8 p-6 rounded-xl border border-amber-200 bg-amber-50/70 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-[#0F2D52]">
                Công cụ này đang giới hạn cho gói Tài khoản Trả phí / AI Pro
              </h4>
              <p className="text-sm text-slate-600">
                Quản trị viên hiện đang cấu hình công cụ này chỉ dành cho tài khoản gói Pro (hoặc Admin có thể bật lại cho tài khoản Thường trong mục Quản trị Nền tảng).
              </p>
              {onRequestUpgrade && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestUpgrade();
                  }}
                  className="px-4 py-2.5 rounded-lg bg-[#C8102E] hover:bg-[#A60D26] text-white text-xs font-semibold whitespace-nowrap transition"
                >
                  Xem quyền lợi & Nâng cấp gói AI Pro
                </button>
              )}
            </div>
          ) : (
            <>
              {/* TAB 1: 3D GEOMETRY */}
              {activeTab === 'geometry_3d' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-4 space-y-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F2D52] mb-1.5">
                        Chọn khối hình không gian
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SOLID_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setGeoState((prev) => ({ ...prev, solidKind: opt.id }))
                            }
                            className={`px-2.5 py-2 rounded-lg text-xs font-medium text-left border transition ${
                              geoState.solidKind === opt.id
                                ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                          <span>Cạnh đáy</span>
                          <span className="font-mono">{geoState.baseSize.toFixed(1)}</span>
                        </label>
                        <input
                          type="range"
                          min={2}
                          max={5.5}
                          step={0.2}
                          value={geoState.baseSize}
                          onChange={(e) =>
                            setGeoState((prev) => ({
                              ...prev,
                              baseSize: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#0F2D52]"
                        />
                      </div>
                      <div>
                        <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                          <span>Chiều cao</span>
                          <span className="font-mono">{geoState.height.toFixed(1)}</span>
                        </label>
                        <input
                          type="range"
                          min={2}
                          max={5.5}
                          step={0.2}
                          value={geoState.height}
                          onChange={(e) =>
                            setGeoState((prev) => ({
                              ...prev,
                              height: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#0F2D52]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={geoState.autoDashedHidden}
                          onChange={(e) =>
                            setGeoState((prev) => ({
                              ...prev,
                              autoDashedHidden: e.target.checked,
                            }))
                          }
                          className="accent-[#0F2D52]"
                        />
                        <span>Tự động nét đứt cạnh khuất chuẩn SGK</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={geoState.showAltitude}
                          onChange={(e) =>
                            setGeoState((prev) => ({
                              ...prev,
                              showAltitude: e.target.checked,
                            }))
                          }
                          className="accent-[#0F2D52]"
                        />
                        <span>Hiển thị đường cao & góc vuông</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={geoState.sectionEnabled}
                          onChange={(e) =>
                            setGeoState((prev) => ({
                              ...prev,
                              sectionEnabled: e.target.checked,
                            }))
                          }
                          className="accent-[#C8102E]"
                        />
                        <span className="font-medium text-[#C8102E]">Bật mặt cắt thiết diện (MNP)</span>
                      </label>
                      {geoState.sectionEnabled && (
                        <div>
                          <label className="flex items-center justify-between text-xs text-slate-600 mb-1">
                            <span>Cao độ mặt cắt</span>
                            <span className="font-mono">
                              {Math.round(geoState.sectionHeightRatio * 100)}%
                            </span>
                          </label>
                          <input
                            type="range"
                            min={0.15}
                            max={0.85}
                            step={0.05}
                            value={geoState.sectionHeightRatio}
                            onChange={(e) =>
                              setGeoState((prev) => ({
                                ...prev,
                                sectionMode: 'horizontal_slice',
                                sectionHeightRatio: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#C8102E]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="pt-1 border-t border-slate-200">
                      <span className="block text-xs font-semibold text-[#0F2D52] mb-1.5">
                        Góc máy chuẩn in đề
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {CAMERA_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => canvas3DRef.current?.flyToPreset(preset.id)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 hover:border-[#0F2D52] text-slate-700 whitespace-nowrap"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-8 flex flex-col">
                    <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                      <SpatialGeometry3DCanvas ref={canvas3DRef} state={geoState} height={380} />
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      Kéo chuột trên khung 3D để xoay đúng góc nhìn mong muốn, sau đó bấm <strong>Chèn vào vị trí con trỏ</strong> ở thanh dưới cùng.
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 2: 2D GRAPH (MAFS) */}
              {activeTab === 'graph_2d' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-4 space-y-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <span className="block text-xs font-semibold text-[#0F2D52] mb-1.5">
                        Mẫu hàm số thường dùng
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {GRAPH_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setGraphExpr(p.expr);
                              setGraphSecondary(p.secondary || '');
                              setXMin(p.xMin);
                              setXMax(p.xMax);
                              setYMin(p.yMin);
                              setYMax(p.yMax);
                              setCaption(`Đồ thị hàm số y = ${p.expr}`);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 hover:border-[#0F2D52] text-slate-700 whitespace-nowrap"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F2D52] mb-1">
                        Hàm số chính y = f(x) (Màu đỏ son)
                      </label>
                      <input
                        type="text"
                        value={graphExpr}
                        onChange={(e) => setGraphExpr(e.target.value)}
                        placeholder="Ví dụ: x^2 - 4*x + 3"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Hàm số phụ y = g(x) (Tùy chọn · Màu xanh)
                      </label>
                      <input
                        type="text"
                        value={graphSecondary}
                        onChange={(e) => setGraphSecondary(e.target.value)}
                        placeholder="Ví dụ: x + 1 (để tìm giao điểm)"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">x tối thiểu</label>
                        <input
                          type="number"
                          value={xMin}
                          onChange={(e) => setXMin(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">x tối đa</label>
                        <input
                          type="number"
                          value={xMax}
                          onChange={(e) => setXMax(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">y tối thiểu</label>
                        <input
                          type="number"
                          value={yMin}
                          onChange={(e) => setYMin(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">y tối đa</label>
                        <input
                          type="number"
                          value={yMax}
                          onChange={(e) => setYMax(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-8 space-y-2">
                    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                      <Mafs
                        height={350}
                        viewBox={{ x: [xMin, xMax], y: [yMin, yMax] }}
                        preserveAspectRatio={false}
                      >
                        <Coordinates.Cartesian />
                        <Plot.OfX
                          y={(x) => evaluateSafeMathExpression(graphExpr, x)}
                          color="#C8102E"
                          weight={2.5}
                        />
                        {graphSecondary.trim() && (
                          <Plot.OfX
                            y={(x) => evaluateSafeMathExpression(graphSecondary, x)}
                            color="#0284C7"
                            weight={2}
                          />
                        )}
                      </Mafs>
                    </div>
                    <p className="text-xs text-slate-500">
                      Khi chèn, hệ thống xuất đồ thị dưới dạng ảnh vector SVG sắc nét tuyệt đối khi in giấy A4/A5 hoặc mở trong Word.
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 3: VARIATION TABLE / HAND SKETCH / ESSAY GRID */}
              {activeTab === 'variation_sketch' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: 'variation' as const, label: 'Bảng biến thiên (x, y′, y)' },
                      { id: 'sketch' as const, label: 'Bảng vẽ tay hình phẳng' },
                      { id: 'essay' as const, label: 'Khung tự luận có dòng kẻ' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSubTool3(s.id);
                          if (s.id === 'variation') setCaption('Bảng biến thiên của hàm số');
                          if (s.id === 'sketch') setCaption('Hình vẽ minh họa bài toán');
                          if (s.id === 'essay') setCaption(essayHeading);
                        }}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap transition ${
                          subTool3 === s.id
                            ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {subTool3 === 'variation' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-5 space-y-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-slate-200">
                        <div className="flex flex-wrap gap-1.5">
                          {VARIATION_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setVarCols(preset.columns)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 hover:border-[#0F2D52] text-slate-700 whitespace-nowrap"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {varCols.map((col, idx) => (
                            <div
                              key={idx}
                              className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border border-slate-200"
                            >
                              <input
                                type="text"
                                value={col.xLabel}
                                onChange={(e) =>
                                  setVarCols((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, xLabel: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="x"
                                className="col-span-2 px-1.5 py-1 rounded border border-slate-300 text-xs font-mono text-center"
                                title="Giá trị x"
                              />
                              <select
                                value={col.yPrimeAtPoint || ''}
                                onChange={(e) =>
                                  setVarCols((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? {
                                            ...c,
                                            yPrimeAtPoint: e.target.value as '' | '0' | '||',
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="col-span-2 px-1 py-1 rounded border border-slate-300 text-xs"
                                title="y' tại điểm"
                              >
                                <option value="">—</option>
                                <option value="0">0</option>
                                <option value="||">||</option>
                              </select>
                              <select
                                value={col.yPrimeSignBetween || ''}
                                onChange={(e) =>
                                  setVarCols((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? {
                                            ...c,
                                            yPrimeSignBetween: e.target.value as '' | '+' | '-',
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="col-span-2 px-1 py-1 rounded border border-slate-300 text-xs"
                                title="Dấu y' khoảng sau"
                              >
                                <option value="">K.sau</option>
                                <option value="+">+</option>
                                <option value="-">−</option>
                              </select>
                              <input
                                type="text"
                                value={col.yValue}
                                onChange={(e) =>
                                  setVarCols((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, yValue: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="y"
                                className="col-span-3 px-1.5 py-1 rounded border border-slate-300 text-xs font-mono text-center"
                                title="Giá trị y"
                              />
                              <select
                                value={col.yLevel}
                                onChange={(e) =>
                                  setVarCols((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? {
                                            ...c,
                                            yLevel: e.target.value as 'high' | 'mid' | 'low',
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="col-span-2 px-1 py-1 rounded border border-slate-300 text-xs"
                                title="Vị trí mũi tên"
                              >
                                <option value="high">Cao</option>
                                <option value="mid">Giữa</option>
                                <option value="low">Thấp</option>
                              </select>
                              <button
                                type="button"
                                disabled={varCols.length <= 2}
                                onClick={() =>
                                  setVarCols((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="col-span-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 flex justify-center"
                                aria-label="Xóa cột"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setVarCols((prev) => [
                              ...prev.slice(0, -1),
                              {
                                xLabel: '1',
                                yPrimeAtPoint: '0',
                                yPrimeSignBetween: '+',
                                yValue: '2',
                                yLevel: 'mid',
                              },
                              prev[prev.length - 1],
                            ])
                          }
                          className="w-full py-2 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-[#0F2D52] hover:bg-white flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Thêm mốc cực trị x
                        </button>
                      </div>

                      <div className="lg:col-span-7 flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 bg-[#F8FAFC]">
                        <img
                          src={variationSvgUrl}
                          alt="Xem trước bảng biến thiên"
                          className="max-w-full h-auto rounded border border-slate-200 bg-white shadow-sm"
                        />
                      </div>
                    </div>
                  )}

                  {subTool3 === 'sketch' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] px-3.5 py-2.5 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSketchMode('pen')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
                              sketchMode === 'pen'
                                ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            <PenTool className="w-3.5 h-3.5" /> Bút vẽ
                          </button>
                          <button
                            type="button"
                            onClick={() => setSketchMode('eraser')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
                              sketchMode === 'eraser'
                                ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            <Eraser className="w-3.5 h-3.5" /> Tẩy
                          </button>
                          <div className="flex items-center gap-1.5 pl-2">
                            {['#0F2D52', '#C8102E', '#059669', '#0F172A'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => {
                                  setSketchMode('pen');
                                  setSketchColor(c);
                                }}
                                style={{ backgroundColor: c }}
                                className={`w-6 h-6 rounded-full border-2 ${
                                  sketchColor === c && sketchMode === 'pen'
                                    ? 'border-amber-400 scale-110'
                                    : 'border-white'
                                }`}
                                aria-label={`Chọn màu ${c}`}
                              />
                            ))}
                          </div>
                          <input
                            type="range"
                            min={1.5}
                            max={6}
                            step={0.5}
                            value={sketchWidth}
                            onChange={(e) => setSketchWidth(Number(e.target.value))}
                            className="w-24 accent-[#0F2D52] ml-2"
                            title="Độ dày nét bút"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={clearSketchCanvas}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Xóa trắng bảng
                        </button>
                      </div>

                      <div className="rounded-xl border border-slate-300 overflow-hidden bg-white">
                        <canvas
                          ref={sketchCanvasRef}
                          width={760}
                          height={320}
                          onPointerDown={handleSketchDown}
                          onPointerMove={handleSketchMove}
                          onPointerUp={handleSketchUp}
                          onPointerLeave={handleSketchUp}
                          className="w-full h-[300px] touch-none cursor-crosshair block"
                        />
                      </div>
                    </div>
                  )}

                  {subTool3 === 'essay' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-4 space-y-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-slate-200">
                        <div>
                          <label className="block text-xs font-semibold text-[#0F2D52] mb-1">
                            Tiêu đề khung tự luận
                          </label>
                          <input
                            type="text"
                            value={essayHeading}
                            onChange={(e) => setEssayHeading(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="flex items-center justify-between text-xs font-semibold text-[#0F2D52] mb-1">
                            <span>Số dòng kẻ trình bày</span>
                            <span className="font-mono">{essayLines} dòng</span>
                          </label>
                          <input
                            type="range"
                            min={4}
                            max={16}
                            value={essayLines}
                            onChange={(e) => setEssayLines(Number(e.target.value))}
                            className="w-full accent-[#0F2D52]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0F2D52] mb-1.5">
                            Kiểu dòng kẻ giấy thi
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { id: 'dotted' as const, label: 'Nét chấm' },
                              { id: 'solid' as const, label: 'Kẻ ngang' },
                              { id: 'grid' as const, label: 'Ô ly toán' },
                            ].map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setEssayStyle(st.id)}
                                className={`px-2 py-2 rounded-lg text-xs font-medium border ${
                                  essayStyle === st.id
                                    ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                                    : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="lg:col-span-8 p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] flex items-center justify-center">
                        <img
                          src={essaySvgUrl}
                          alt="Xem trước khung tự luận"
                          className="max-w-full h-auto rounded border border-slate-200 bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: MEET EXAM QR */}
              {activeTab === 'meet_qr' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-6 space-y-3 bg-[#F8FAFC] p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F2D52] mb-1">
                        Mã Phòng thi Google Meet
                      </label>
                      <input
                        type="text"
                        value={meetRoomId}
                        onChange={(e) => setMeetRoomId(e.target.value)}
                        placeholder="Ví dụ: tks-zpd-room-1"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs space-y-1">
                      <span className="font-semibold text-[#0F2D52] block">
                        Liên kết đích khi học sinh quét mã:
                      </span>
                      <code className="text-[11px] text-slate-600 break-all block font-mono">
                        {meetQrPreview.meetExamUrl}
                      </code>
                    </div>
                    <p className="text-xs text-slate-600">
                      Mẹo in đề đẹp: Đặt vị trí <strong>Bọc phải (Float Right)</strong> và kích thước <strong>28%–32%</strong> để mã QR nằm gọn góc trên bên phải của đề giấy hoặc PDF.
                    </p>
                  </div>

                  <div className="lg:col-span-6 flex flex-col items-center justify-center p-5 rounded-xl border border-slate-200 bg-white">
                    <img
                      src={meetQrPreview.dataUrl}
                      alt="Mã QR Phòng thi Google Meet"
                      className="w-44 h-44 border border-slate-200 rounded-lg p-2 bg-white"
                    />
                    <span className="text-xs font-semibold text-[#0F2D52] mt-2">
                      Phòng thi Meet · {meetRoomId || 'tks-zpd-room-1'}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Common Position, Size & Caption Controls Footer */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-slate-200 shrink-0 space-y-3">
          {statusNote && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {statusNote}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            {/* Alignment */}
            <div className="md:col-span-4">
              <span className="block text-[11px] font-semibold text-[#0F2D52] mb-1">
                Vị trí trên trang đề
              </span>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'left' as const, label: 'Trái', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                  { id: 'center' as const, label: 'Giữa', icon: <AlignCenter className="w-3.5 h-3.5" /> },
                  { id: 'right' as const, label: 'Phải', icon: <AlignRight className="w-3.5 h-3.5" /> },
                  { id: 'float-right' as const, label: 'Bọc chữ', icon: <WrapText className="w-3.5 h-3.5" /> },
                ].map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => setAlign(pos.id)}
                    className={`px-2 py-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 border whitespace-nowrap transition ${
                      align === pos.id
                        ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pos.icon}
                    <span>{pos.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Width Slider */}
            <div className="md:col-span-3">
              <label className="flex items-center justify-between text-[11px] font-semibold text-[#0F2D52] mb-1">
                <span className="flex items-center gap-1">
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Kích thước hình
                </span>
                <span className="font-mono">{widthPercent}%</span>
              </label>
              <input
                type="range"
                min={25}
                max={100}
                step={5}
                value={widthPercent}
                onChange={(e) => setWidthPercent(Number(e.target.value))}
                className="w-full accent-[#C8102E]"
              />
            </div>

            {/* Caption */}
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-[#0F2D52] mb-1">
                Chú thích dưới hình
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Ví dụ: Hình 1. Hình chóp S.ABCD"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
              />
            </div>

            {/* Insert Button */}
            <div className="md:col-span-2 flex justify-end">
              <button
                type="button"
                disabled={!isCurrentTabAllowed}
                onClick={handleConfirmInsert}
                className="w-full px-4 py-2.5 rounded-lg bg-[#C8102E] hover:bg-[#A60D26] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition"
              >
                <Check className="w-4 h-4" />
                <span>Chèn vào đề</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
