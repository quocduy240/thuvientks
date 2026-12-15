import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenTool, RotateCcw, X } from "lucide-react";

interface MathScratchpadDrawerProps {
  onClose?: () => void;
  title?: string;
}

interface StrokeRecord {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

const PEN_COLORS = [
  { id: "blue", label: "Xanh dương", hex: "#1d4ed8" },
  { id: "red", label: "Đỏ", hex: "#dc2626" },
  { id: "green", label: "Xanh lá", hex: "#059669" },
] as const;

export const MathScratchpadDrawer: React.FC<MathScratchpadDrawerProps> = ({
  onClose,
  title = "Bảng Nháp Tay Toán Học",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StrokeRecord[]>([]);
  const activeStrokeRef = useRef<StrokeRecord | null>(null);
  const drawingRef = useRef(false);

  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [penWidth, setPenWidth] = useState<number>(2.5);
  const [strokeCount, setStrokeCount] = useState<number>(0);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const stroke of strokesRef.current) {
      if (stroke.points.length === 0) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.arc(pt.x, pt.y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fillStyle = stroke.color;
        ctx.fill();
      } else {
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          const prev = stroke.points[i - 1];
          const curr = stroke.points[i];
          const midX = (prev.x + curr.x) / 2;
          const midY = (prev.y + curr.y) / 2;
          ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      redrawCanvas();
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [redrawCanvas]);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getLocalPoint(e);
    const stroke: StrokeRecord = {
      color: penColor,
      width: penWidth,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    strokesRef.current.push(stroke);
    setStrokeCount(strokesRef.current.length);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    e.preventDefault();
    const pt = getLocalPoint(e);
    activeStrokeRef.current.points.push(pt);
    redrawCanvas();
  };

  const handlePointerEnd = () => {
    drawingRef.current = false;
    activeStrokeRef.current = null;
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redrawCanvas();
  };

  const handleClear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redrawCanvas();
  };

  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-[var(--tks-border)] bg-[var(--tks-surface)] p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--tks-text)]">
          <PenTool className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>{title}</span>
          <span className="font-mono text-[11px] font-medium text-[var(--tks-text-muted)] tabular-nums">
            · {strokeCount} nét
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PEN_COLORS.map((c) => {
            const active = penColor === c.hex;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setPenColor(c.hex)}
                aria-label={`Bút màu ${c.label}`}
                aria-pressed={active}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                  active
                    ? "border-slate-900 dark:border-slate-100 bg-slate-100 dark:bg-slate-800 text-[var(--tks-text)]"
                    : "border-[var(--tks-border)] bg-[var(--tks-surface)] text-[var(--tks-text-muted)]"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full shrink-0"
                  style={{ backgroundColor: c.hex }}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">{c.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPenWidth((w) => (w <= 2.5 ? 4.5 : 2.5))}
            className="min-h-[36px] rounded-lg border border-[var(--tks-border)] bg-[var(--tks-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--tks-text)] cursor-pointer whitespace-nowrap"
          >
            {penWidth <= 2.5 ? "Nét mảnh" : "Nét đậm"}
          </button>

          <button
            type="button"
            disabled={strokeCount === 0}
            onClick={handleUndo}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--tks-border)] bg-[var(--tks-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--tks-text)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Hoàn tác</span>
          </button>

          <button
            type="button"
            disabled={strokeCount === 0}
            onClick={handleClear}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Xóa nháp</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng nháp"
              className="min-h-[36px] min-w-[36px] grid place-items-center rounded-lg border border-[var(--tks-border)] text-[var(--tks-text-muted)] hover:text-[var(--tks-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--tks-border)] math-notebook-bg">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="block h-[240px] sm:h-[280px] w-full touch-none select-none cursor-crosshair"
        />
      </div>
    </section>
  );
};
