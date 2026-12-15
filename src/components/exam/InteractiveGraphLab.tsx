import React, { useMemo, useState } from "react";
import { Coordinates, Line, Mafs, Plot, Point, Text as MafsText, Theme } from "mafs";
import { LineChart, RotateCcw } from "lucide-react";

type GraphFamily = "cubic" | "quadratic" | "rational";

interface InteractiveGraphLabProps {
  defaultFamily?: GraphFamily;
  initialA?: number;
  initialB?: number;
  initialC?: number;
  caption?: string;
}

export const InteractiveGraphLab: React.FC<InteractiveGraphLabProps> = ({
  defaultFamily = "cubic",
  initialA = 1,
  initialB = 0,
  initialC = -3,
  caption,
}) => {
  const [family, setFamily] = useState<GraphFamily>(defaultFamily);
  const [paramA, setParamA] = useState<number>(initialA);
  const [paramB, setParamB] = useState<number>(initialB);
  const [paramC, setParamC] = useState<number>(initialC);

  const handleReset = () => {
    setFamily(defaultFamily);
    setParamA(initialA);
    setParamB(initialB);
    setParamC(initialC);
  };

  const evaluateY = (x: number): number => {
    if (family === "cubic") {
      return paramA * x * x * x + paramB * x * x + paramC * x;
    }
    if (family === "quadratic") {
      return paramA * x * x + paramB * x + paramC;
    }
    const denom = x + paramC;
    if (Math.abs(denom) < 0.04) return NaN;
    return (paramA * x + paramB) / denom;
  };

  const extrema = useMemo(() => {
    const points: Array<{ x: number; y: number; label: string }> = [];
    if (family === "cubic" && Math.abs(paramA) > 1e-4) {
      const qa = 3 * paramA;
      const qb = 2 * paramB;
      const qc = paramC;
      const disc = qb * qb - 4 * qa * qc;
      if (disc > 1e-4) {
        const sqrtD = Math.sqrt(disc);
        const x1 = (-qb - sqrtD) / (2 * qa);
        const x2 = (-qb + sqrtD) / (2 * qa);
        const y1 = paramA * x1 * x1 * x1 + paramB * x1 * x1 + paramC * x1;
        const y2 = paramA * x2 * x2 * x2 + paramB * x2 * x2 + paramC * x2;
        points.push({ x: x1, y: y1, label: `(${x1.toFixed(1)}, ${y1.toFixed(1)})` });
        points.push({ x: x2, y: y2, label: `(${x2.toFixed(1)}, ${y2.toFixed(1)})` });
      }
    } else if (family === "quadratic" && Math.abs(paramA) > 1e-4) {
      const xv = -paramB / (2 * paramA);
      const yv = paramA * xv * xv + paramB * xv + paramC;
      points.push({ x: xv, y: yv, label: `Đỉnh (${xv.toFixed(1)}, ${yv.toFixed(1)})` });
    }
    return points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.y) <= 12);
  }, [family, paramA, paramB, paramC]);

  const formulaSummary = useMemo(() => {
    if (family === "cubic") {
      return `y = ${paramA}x³ + (${paramB})x² + (${paramC})x`;
    }
    if (family === "quadratic") {
      return `y = ${paramA}x² + (${paramB})x + (${paramC})`;
    }
    return `y = (${paramA}x + (${paramB})) / (x + (${paramC}))`;
  }, [family, paramA, paramB, paramC]);

  return (
    <section
      aria-label="Phòng thí nghiệm đồ thị hàm số tham số động"
      className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-[var(--tks-surface)] p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--tks-text)]">
          <LineChart className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>Đồ thị Tham số Động</span>
          <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            {formulaSummary}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-[var(--tks-border)] bg-[var(--tks-surface-muted)] p-0.5 text-[11px]">
            {(
              [
                { id: "cubic", label: "Bậc 3" },
                { id: "quadratic", label: "Parabol" },
                { id: "rational", label: "Phân thức" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFamily(opt.id)}
                className={`rounded-md px-2.5 py-1 font-bold transition whitespace-nowrap cursor-pointer ${
                  family === opt.id
                    ? "bg-[var(--tks-surface)] text-[var(--tks-text)] shadow-xs"
                    : "text-[var(--tks-text-muted)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--tks-border)] bg-[var(--tks-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--tks-text)] hover:border-blue-500 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Đưa về đề gốc</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--tks-border)] bg-white dark:bg-slate-950">
        <Mafs viewBox={{ x: [-5, 5], y: [-6, 6] }} height={280} zoom>
          <Coordinates.Cartesian />
          <Plot.OfX y={evaluateY} color={Theme.blue} />
          {family === "rational" && (
            <>
              <Line.Segment
                point1={[-paramC, -8]}
                point2={[-paramC, 8]}
                style="dashed"
                color={Theme.red}
              />
              <Line.Segment
                point1={[-8, paramA]}
                point2={[8, paramA]}
                style="dashed"
                color={Theme.orange}
              />
            </>
          )}
          {extrema.map((pt, idx) => (
            <React.Fragment key={`ext-${idx}`}>
              <Point x={pt.x} y={pt.y} color="#059669" />
              <MafsText x={pt.x} y={pt.y} attach="ne">
                {pt.label}
              </MafsText>
            </React.Fragment>
          ))}
        </Mafs>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 rounded-xl bg-[var(--tks-surface-muted)] p-3 text-xs">
        <label className="space-y-1 font-semibold text-[var(--tks-text)]">
          <div className="flex justify-between font-mono tabular-nums">
            <span>Hệ số a</span>
            <span className="font-bold text-blue-700 dark:text-blue-300">{paramA.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={-4}
            max={4}
            step={0.5}
            value={paramA}
            onChange={(e) => setParamA(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </label>
        <label className="space-y-1 font-semibold text-[var(--tks-text)]">
          <div className="flex justify-between font-mono tabular-nums">
            <span>Hệ số b</span>
            <span className="font-bold text-blue-700 dark:text-blue-300">{paramB.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={-6}
            max={6}
            step={0.5}
            value={paramB}
            onChange={(e) => setParamB(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </label>
        <label className="space-y-1 font-semibold text-[var(--tks-text)]">
          <div className="flex justify-between font-mono tabular-nums">
            <span>{family === "rational" ? "Tiệm cận c" : "Hệ số c"}</span>
            <span className="font-bold text-blue-700 dark:text-blue-300">{paramC.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={-6}
            max={6}
            step={0.5}
            value={paramC}
            onChange={(e) => setParamC(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--tks-text-muted)]">
        <span>
          {extrema.length > 0
            ? `Điểm cực trị đang hiện: ${extrema.map((p) => p.label).join(" · ")}`
            : family === "rational"
              ? `Tiệm cận đứng x = ${(-paramC).toFixed(1)} · Tiệm cận ngang y = ${paramA.toFixed(1)}`
              : "Hàm đơn điệu hoặc chưa có cực trị trong vùng hiển thị."}
        </span>
        {caption && <span className="font-medium">{caption}</span>}
      </div>
    </section>
  );
};
