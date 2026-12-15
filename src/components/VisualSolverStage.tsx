import React, { useMemo, useRef, useState } from "react";
import { Coordinates, Line, Mafs, Plot, Point, Text as MafsText, Theme } from "mafs";
import { Box, Eye, EyeOff, GitBranch, LineChart, RotateCcw } from "lucide-react";
import {
  evaluateSafeMathExpr,
  type Geometry3DSpec,
  type VisualSolverPayload,
} from "../core/visual-solver-schema";
import {
  DEFAULT_SPATIAL_GEOMETRY_STATE,
  type SpatialCameraPreset,
  type SpatialGeometrySyncState,
  type SpatialSolidKind,
  type Vec3Tuple,
} from "../types/spatialGeometry";
import {
  SpatialGeometry3DCanvas,
  type SpatialGeometry3DCanvasHandle,
} from "./SpatialGeometry3DCanvas";

interface VisualSolverStageProps {
  visual: VisualSolverPayload;
}

type VisualStageTab = "3d" | "2d" | "mindmap";

function inferSolidKindFromSpec(spec: Geometry3DSpec): SpatialSolidKind {
  return spec.solidKind || "pyramid_perp";
}

function buildParsedMindmapSteps(mermaidCode: string): Array<{ id: string; label: string }> {
  const lines = mermaidCode
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("graph") && !l.startsWith("flowchart"));

  const seen = new Map<string, string>();
  const nodePattern = /([A-Za-z0-9_]+)\s*(?:\[([^\]]+)\]|\(([^)]+)\))/g;

  for (const line of lines) {
    let match: RegExpExecArray | null;
    nodePattern.lastIndex = 0;
    while ((match = nodePattern.exec(line)) !== null) {
      const id = match[1];
      const label = (match[2] || match[3] || id).trim();
      if (!seen.has(id)) seen.set(id, label);
    }
  }

  if (seen.size === 0) {
    return lines.slice(0, 5).map((line, i) => ({
      id: `B${i + 1}`,
      label: line.replace(/-->/g, " → "),
    }));
  }

  return Array.from(seen.entries())
    .slice(0, 6)
    .map(([id, label]) => ({ id, label }));
}

export const VisualSolverStage: React.FC<VisualSolverStageProps> = ({ visual }) => {
  const has3d = Boolean(visual.geometry3D);
  const has2d = Boolean(visual.function2D);
  const hasMindmap = Boolean(visual.mermaidCode || visual.mermaidImageUrl);

  const initialTab: VisualStageTab = has3d ? "3d" : has2d ? "2d" : "mindmap";
  const [activeTab, setActiveTab] = useState<VisualStageTab>(initialTab);
  const [xrayMode, setXrayMode] = useState<boolean>(true);
  const [showRawMermaid, setShowRawMermaid] = useState<boolean>(false);
  const canvas3dRef = useRef<SpatialGeometry3DCanvasHandle | null>(null);

  const domainX = visual.function2D?.domainX || [-6, 6];
  const domainY = visual.function2D?.domainY || [-6, 6];
  const [probeX, setProbeX] = useState<number>(() =>
    Number((((domainX[0] + domainX[1]) / 2) || 0).toFixed(2)),
  );

  const spatialState: SpatialGeometrySyncState = useMemo(() => {
    const spec = visual.geometry3D;
    if (!spec) return DEFAULT_SPATIAL_GEOMETRY_STATE;
    const vertexMap = new Map<string, Vec3Tuple>();
    const customPoints = spec.vertices.map((v, idx) => {
      const coords: Vec3Tuple = [v.x, v.y, v.z];
      vertexMap.set(v.label, coords);
      return {
        id: `vs-pt-${idx}`,
        label: v.label,
        coords,
        source: "free" as const,
        color: idx === 0 ? "#dc2626" : "#2563eb",
      };
    });
    const customSegments = spec.edges
      .map((edge, idx) => {
        const from = vertexMap.get(edge.from);
        const to = vertexMap.get(edge.to);
        if (!from || !to) return null;
        return {
          id: `vs-edge-${idx}`,
          fromLabel: edge.from,
          toLabel: edge.to,
          from,
          to,
          color: edge.dashed ? "#0284c7" : "#0f172a",
          dashed: Boolean(edge.dashed),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    return {
      ...DEFAULT_SPATIAL_GEOMETRY_STATE,
      activeTab: "solids",
      solidKind: inferSolidKindFromSpec(spec),
      xrayMode,
      showVertexLabels: true,
      angleVisual: "none",
      customPoints,
      customSegments,
      activeProblemTitle: spec.caption,
    };
  }, [visual.geometry3D, xrayMode]);

  const probeY = useMemo(() => {
    if (!visual.function2D?.expression) return null;
    const val = evaluateSafeMathExpr(visual.function2D.expression, probeX);
    return Number.isFinite(val) ? val : null;
  }, [visual.function2D?.expression, probeX]);

  const mindmapSteps = useMemo(
    () => buildParsedMindmapSteps(visual.mermaidCode || ""),
    [visual.mermaidCode],
  );

  if (!has3d && !has2d && !hasMindmap) return null;

  const flyCamera = (preset: SpatialCameraPreset) => {
    canvas3dRef.current?.flyToPreset(preset);
  };

  return (
    <div className="mt-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900/95 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {has3d && (
            <button
              type="button"
              onClick={() => setActiveTab("3d")}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                activeTab === "3d"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>Mô hình 3D</span>
            </button>
          )}
          {has2d && (
            <button
              type="button"
              onClick={() => setActiveTab("2d")}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                activeTab === "2d"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <LineChart className="h-3.5 w-3.5" />
              <span>Đồ thị 2D</span>
            </button>
          )}
          {hasMindmap && (
            <button
              type="button"
              onClick={() => setActiveTab("mindmap")}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                activeTab === "mindmap"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Sơ đồ tư duy giải bài</span>
            </button>
          )}
        </div>

        {activeTab === "3d" && has3d && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setXrayMode((v) => !v)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {xrayMode ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              <span>{xrayMode ? "X-Quang: Bật" : "X-Quang: Tắt"}</span>
            </button>
            <button
              type="button"
              onClick={() => flyCamera("textbook_34")}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Góc SGK</span>
            </button>
            <button
              type="button"
              onClick={() => flyCamera("top_plan")}
              className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Từ trên
            </button>
          </div>
        )}
      </div>

      {activeTab === "3d" && visual.geometry3D && (
        <div className="space-y-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950">
            <SpatialGeometry3DCanvas ref={canvas3dRef} state={spatialState} height={340} />
          </div>
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {visual.geometry3D.caption || "Kéo xoay hình 3D bằng chuột hoặc chạm để quan sát nét khuất."}
          </p>
        </div>
      )}

      {activeTab === "2d" && visual.function2D && (
        <div className="space-y-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
            <Mafs viewBox={{ x: domainX, y: domainY }} height={340} zoom>
              <Coordinates.Cartesian />
              <Plot.OfX
                y={(x) => evaluateSafeMathExpr(visual.function2D!.expression, x)}
                color={Theme.blue}
              />
              {visual.function2D.secondExpression && (
                <Plot.OfX
                  y={(x) => evaluateSafeMathExpr(visual.function2D!.secondExpression!, x)}
                  color={Theme.orange}
                />
              )}
              {(visual.function2D.asymptotesX || []).map((ax, idx) => (
                <Line.Segment
                  key={`asym-${idx}`}
                  point1={[ax, domainY[0]]}
                  point2={[ax, domainY[1]]}
                  style="dashed"
                  color={Theme.red}
                />
              ))}
              {(visual.function2D.keyPoints || []).map((pt, idx) => (
                <React.Fragment key={`kp-${idx}`}>
                  <Point x={pt.x} y={pt.y} color="#10b981" />
                  <MafsText x={pt.x} y={pt.y} attach="ne">
                    {pt.label}
                  </MafsText>
                </React.Fragment>
              ))}
              {probeY !== null && <Point x={probeX} y={probeY} color="#4f46e5" />}
            </Mafs>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-[11px]">
            <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
              <span>Thử điểm x = {probeX.toFixed(2)}</span>
              <input
                type="range"
                min={domainX[0]}
                max={domainX[1]}
                step={0.1}
                value={probeX}
                onChange={(e) => setProbeX(Number(e.target.value))}
                className="w-36 accent-indigo-600"
              />
            </label>
            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
              y = f(x) ≈ {probeY !== null ? probeY.toFixed(3) : "Không xác định"}
            </span>
          </div>
        </div>
      )}

      {activeTab === "mindmap" && hasMindmap && (
        <div className="space-y-2.5">
          {visual.mermaidImageUrl ? (
            <img
              src={visual.mermaidImageUrl}
              alt="Sơ đồ tư duy giải toán"
              className="w-full max-h-[340px] object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-2"
            />
          ) : (
            <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
              {mindmapSteps.map((step, idx) => (
                <div key={step.id} className="flex flex-col items-center">
                  <div className="w-full rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <span className="mr-1.5 font-extrabold text-indigo-600 dark:text-indigo-400">
                      Bước {idx + 1}:
                    </span>
                    {step.label}
                  </div>
                  {idx < mindmapSteps.length - 1 && (
                    <div className="h-3 w-0.5 bg-indigo-300 dark:bg-indigo-700" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          )}

          {visual.mermaidCode && (
            <div>
              <button
                type="button"
                onClick={() => setShowRawMermaid((v) => !v)}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showRawMermaid ? "Ẩn mã sơ đồ Mermaid" : "Xem mã sơ đồ Mermaid"}
              </button>
              {showRawMermaid && (
                <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-100">
                  {visual.mermaidCode}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
