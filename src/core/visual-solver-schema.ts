/**
 * @tks/core — Live Visual Solver Schema, Validation & Safe 2D Math Evaluator
 * Pure TypeScript (Zero DOM / Zero Node dependencies; shared between Worker & Frontend).
 */

import type { SpatialSolidKind } from "../types/spatialGeometry";

export type VisualSolverType = "3d_geometry" | "2d_function" | "mermaid_flow" | "none";

export interface Geometry3DVertex {
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface Geometry3DEdge {
  from: string;
  to: string;
  dashed?: boolean;
  color?: string;
}

export interface Geometry3DHighlightPlane {
  labels: string[];
  color?: string;
}

export interface Geometry3DSpec {
  solidKind?: SpatialSolidKind;
  baseSize?: number;
  height?: number;
  angleVisual?: "none" | "line_base" | "dihedral";
  vertices: Geometry3DVertex[];
  edges: Geometry3DEdge[];
  highlightPlane?: Geometry3DHighlightPlane;
  caption?: string;
}

export interface Function2DKeyPoint {
  x: number;
  y: number;
  label: string;
}

export interface Function2DSpec {
  expression: string;
  secondExpression?: string;
  domainX: [number, number];
  domainY: [number, number];
  keyPoints?: Function2DKeyPoint[];
  asymptotesX?: number[];
  caption?: string;
}

export interface VisualSolverPayload {
  visualType: VisualSolverType;
  stepsMarkdown: string;
  geometry3D?: Geometry3DSpec;
  function2D?: Function2DSpec;
  mermaidCode?: string;
  mermaidImageUrl?: string | null;
}

export const VISUAL_SOLVER_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    stepsMarkdown: {
      type: "STRING",
      description: "Lời giải chi tiết theo phương pháp Socratic 3 nấc dùng Markdown và LaTeX ($...$).",
    },
    visualType: {
      type: "STRING",
      enum: ["3d_geometry", "2d_function", "mermaid_flow", "none"],
    },
    geometry3D: {
      type: "OBJECT",
      properties: {
        solidKind: {
          type: "STRING",
          enum: [
            "pyramid_square",
            "pyramid_perp",
            "tetrahedron",
            "prism_tri",
            "cube",
            "cone",
            "cylinder",
            "sphere",
          ],
        },
        baseSize: { type: "NUMBER" },
        height: { type: "NUMBER" },
        angleVisual: { type: "STRING", enum: ["none", "line_base", "dihedral"] },
        caption: { type: "STRING" },
        vertices: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              label: { type: "STRING" },
              x: { type: "NUMBER" },
              y: { type: "NUMBER" },
              z: { type: "NUMBER" },
            },
            required: ["label", "x", "y", "z"],
          },
        },
        edges: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              from: { type: "STRING" },
              to: { type: "STRING" },
              dashed: { type: "BOOLEAN" },
            },
            required: ["from", "to"],
          },
        },
        highlightPlane: {
          type: "OBJECT",
          properties: {
            labels: { type: "ARRAY", items: { type: "STRING" } },
            color: { type: "STRING" },
          },
        },
      },
    },
    function2D: {
      type: "OBJECT",
      properties: {
        expression: {
          type: "STRING",
          description: "Biểu thức hàm số theo biến x, ví dụ: x^3 - 3*x + 2 hoặc (2*x - 1)/(x + 1)",
        },
        secondExpression: { type: "STRING" },
        domainX: { type: "ARRAY", items: { type: "NUMBER" } },
        domainY: { type: "ARRAY", items: { type: "NUMBER" } },
        asymptotesX: { type: "ARRAY", items: { type: "NUMBER" } },
        caption: { type: "STRING" },
        keyPoints: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              x: { type: "NUMBER" },
              y: { type: "NUMBER" },
              label: { type: "STRING" },
            },
            required: ["x", "y", "label"],
          },
        },
      },
    },
    mermaidCode: {
      type: "STRING",
      description: "Sơ đồ tư duy giải bài theo cú pháp Mermaid flowchart TD ngắn gọn, không chứa thẻ HTML.",
    },
  },
  required: ["stepsMarkdown", "visualType"],
};

const VALID_SOLIDS = new Set<SpatialSolidKind>([
  "pyramid_square",
  "pyramid_perp",
  "tetrahedron",
  "prism_tri",
  "cube",
  "cone",
  "cylinder",
  "sphere",
]);

function clampCoord(val: unknown, min = -20, max = 20): number | null {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.max(min, Math.min(max, Number(num.toFixed(4))));
}

/**
 * Safe recursive-descent math expression evaluator (supports +, -, *, /, ^, parentheses,
 * x, pi, e, sin, cos, tan, abs, sqrt, ln, log, exp). Zero eval / Zero new Function.
 */
export function evaluateSafeMathExpr(rawExpr: string, xVal: number): number {
  const expr = String(rawExpr || "").trim();
  if (!expr || expr.length > 160) return Number.NaN;

  let pos = 0;
  const skipWs = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos++;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    while (true) {
      skipWs();
      const ch = expr[pos];
      if (ch === "+" || ch === "-") {
        pos++;
        const right = parseTerm();
        left = ch === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (true) {
      skipWs();
      const ch = expr[pos];
      if (ch === "*" || ch === "/") {
        pos++;
        const right = parsePower();
        left = ch === "*" ? left * right : right === 0 ? Number.NaN : left / right;
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    skipWs();
    if (expr[pos] === "^") {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    skipWs();
    if (expr[pos] === "+") {
      pos++;
      return parseUnary();
    }
    if (expr[pos] === "-") {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    skipWs();
    if (expr[pos] === "(") {
      pos++;
      const val = parseExpr();
      skipWs();
      if (expr[pos] === ")") pos++;
      return val;
    }

    const numMatch = expr.slice(pos).match(/^(?:\d+\.?\d*|\.\d+)/);
    if (numMatch) {
      pos += numMatch[0].length;
      const num = Number(numMatch[0]);
      skipWs();
      if (expr[pos] === "x" || expr[pos] === "X") {
        pos++;
        return num * xVal;
      }
      return num;
    }

    const idMatch = expr.slice(pos).match(/^[a-zA-Z]+/);
    if (idMatch) {
      const ident = idMatch[0].toLowerCase();
      pos += idMatch[0].length;
      if (ident === "x") return xVal;
      if (ident === "pi") return Math.PI;
      if (ident === "e") return Math.E;

      skipWs();
      if (expr[pos] === "(") {
        pos++;
        const arg = parseExpr();
        skipWs();
        if (expr[pos] === ")") pos++;
        if (ident === "sin") return Math.sin(arg);
        if (ident === "cos") return Math.cos(arg);
        if (ident === "tan") return Math.tan(arg);
        if (ident === "abs") return Math.abs(arg);
        if (ident === "sqrt") return arg < 0 ? Number.NaN : Math.sqrt(arg);
        if (ident === "ln") return arg <= 0 ? Number.NaN : Math.log(arg);
        if (ident === "log") return arg <= 0 ? Number.NaN : Math.log10(arg);
        if (ident === "exp") return Math.exp(arg);
      }
    }

    return Number.NaN;
  };

  const result = parseExpr();
  skipWs();
  if (pos < expr.length) return Number.NaN;
  return result;
}

export function sanitizeMermaidCode(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/\bclick\s+\S+.*$/gim, "")
    .replace(/javascript:/gi, "")
    .trim()
    .slice(0, 2400);
  if (!cleaned) return undefined;
  if (!/^(flowchart|graph|mindmap|sequenceDiagram)\b/i.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

export function validateGeometry3DSpec(raw: unknown): Geometry3DSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const rawVerts = Array.isArray(r.vertices) ? r.vertices : [];
  const vertices: Geometry3DVertex[] = [];
  const seenLabels = new Set<string>();

  for (const item of rawVerts.slice(0, 24)) {
    if (!item || typeof item !== "object") continue;
    const v = item as Record<string, unknown>;
    const label = String(v.label || "").trim().slice(0, 8);
    const x = clampCoord(v.x);
    const y = clampCoord(v.y);
    const z = clampCoord(v.z);
    if (!label || x === null || y === null || z === null || seenLabels.has(label)) continue;
    seenLabels.add(label);
    vertices.push({ label, x, y, z });
  }

  const solidKind =
    typeof r.solidKind === "string" && VALID_SOLIDS.has(r.solidKind as SpatialSolidKind)
      ? (r.solidKind as SpatialSolidKind)
      : undefined;

  if (vertices.length < 3 && !solidKind) return undefined;

  const vertMap = new Map(vertices.map((v) => [v.label, v]));
  const rawEdges = Array.isArray(r.edges) ? r.edges : [];
  const edges: Geometry3DEdge[] = [];
  for (const item of rawEdges.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    const from = String(e.from || "").trim();
    const to = String(e.to || "").trim();
    if (!from || !to || from === to) continue;
    const vA = vertMap.get(from);
    const vB = vertMap.get(to);
    if (!vA || !vB) continue;
    const dist = Math.hypot(vA.x - vB.x, vA.y - vB.y, vA.z - vB.z);
    if (dist < 1e-4) continue;
    edges.push({
      from,
      to,
      dashed: Boolean(e.dashed),
      color: typeof e.color === "string" && /^#[0-9a-fA-F]{6}$/.test(e.color) ? e.color : undefined,
    });
  }

  let highlightPlane: Geometry3DHighlightPlane | undefined;
  if (r.highlightPlane && typeof r.highlightPlane === "object") {
    const hp = r.highlightPlane as Record<string, unknown>;
    const labels = (Array.isArray(hp.labels) ? hp.labels : [])
      .map((l) => String(l || "").trim())
      .filter((l) => vertMap.has(l));
    if (labels.length >= 3) {
      highlightPlane = {
        labels: labels.slice(0, 6),
        color: typeof hp.color === "string" && /^#[0-9a-fA-F]{6}$/.test(hp.color) ? hp.color : "#f59e0b",
      };
    }
  }

  const baseSize = clampCoord(r.baseSize, 1.5, 6) ?? 3.6;
  const height = clampCoord(r.height, 1.5, 6) ?? 3.8;
  const angleVisual =
    r.angleVisual === "line_base" || r.angleVisual === "dihedral" ? r.angleVisual : "none";

  return {
    solidKind: solidKind || "pyramid_perp",
    baseSize,
    height,
    angleVisual,
    vertices,
    edges,
    highlightPlane,
    caption: typeof r.caption === "string" ? r.caption.trim().slice(0, 200) : undefined,
  };
}

export function validateFunction2DSpec(raw: unknown): Function2DSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const expr = String(r.expression || "").trim().slice(0, 160);
  if (!expr) return undefined;

  const rawDx = Array.isArray(r.domainX) ? r.domainX : [-6, 6];
  const rawDy = Array.isArray(r.domainY) ? r.domainY : [-6, 6];
  const xMin = clampCoord(rawDx[0], -100, 100) ?? -6;
  const xMax = clampCoord(rawDx[1], -100, 100) ?? 6;
  const yMin = clampCoord(rawDy[0], -100, 100) ?? -6;
  const yMax = clampCoord(rawDy[1], -100, 100) ?? 6;

  const domainX: [number, number] = xMin < xMax ? [xMin, xMax] : [-6, 6];
  const domainY: [number, number] = yMin < yMax ? [yMin, yMax] : [-6, 6];

  let finiteSamples = 0;
  for (let i = 0; i <= 8; i++) {
    const sampleX = domainX[0] + ((domainX[1] - domainX[0]) * i) / 8;
    const val = evaluateSafeMathExpr(expr, sampleX);
    if (Number.isFinite(val)) finiteSamples++;
  }
  if (finiteSamples < 2) return undefined;

  const secondRaw = typeof r.secondExpression === "string" ? r.secondExpression.trim().slice(0, 160) : "";
  let secondExpression: string | undefined;
  if (secondRaw) {
    const sVal = evaluateSafeMathExpr(secondRaw, (domainX[0] + domainX[1]) / 2);
    if (Number.isFinite(sVal)) secondExpression = secondRaw;
  }

  const keyPoints: Function2DKeyPoint[] = [];
  for (const kp of (Array.isArray(r.keyPoints) ? r.keyPoints : []).slice(0, 8)) {
    if (!kp || typeof kp !== "object") continue;
    const item = kp as Record<string, unknown>;
    const x = clampCoord(item.x, -100, 100);
    const y = clampCoord(item.y, -100, 100);
    const label = String(item.label || "").trim().slice(0, 28);
    if (x !== null && y !== null && label) {
      keyPoints.push({ x, y, label });
    }
  }

  const asymptotesX = (Array.isArray(r.asymptotesX) ? r.asymptotesX : [])
    .map((v) => clampCoord(v, -100, 100))
    .filter((v): v is number => v !== null)
    .slice(0, 4);

  return {
    expression: expr,
    secondExpression,
    domainX,
    domainY,
    keyPoints,
    asymptotesX,
    caption: typeof r.caption === "string" ? r.caption.trim().slice(0, 200) : undefined,
  };
}

export function validateAndNormalizeVisualSpec(raw: unknown, fallbackMarkdown = ""): VisualSolverPayload {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const stepsMarkdown =
    typeof obj.stepsMarkdown === "string" && obj.stepsMarkdown.trim()
      ? obj.stepsMarkdown.trim()
      : fallbackMarkdown;

  const geometry3D = validateGeometry3DSpec(obj.geometry3D);
  const function2D = validateFunction2DSpec(obj.function2D);
  const mermaidCode = sanitizeMermaidCode(obj.mermaidCode);
  const requestedType = String(obj.visualType || "none") as VisualSolverType;

  let visualType: VisualSolverType = "none";
  if (requestedType === "3d_geometry" && geometry3D) {
    visualType = "3d_geometry";
  } else if (requestedType === "2d_function" && function2D) {
    visualType = "2d_function";
  } else if (requestedType === "mermaid_flow" && mermaidCode) {
    visualType = "mermaid_flow";
  } else if (geometry3D) {
    visualType = "3d_geometry";
  } else if (function2D) {
    visualType = "2d_function";
  } else if (mermaidCode) {
    visualType = "mermaid_flow";
  }

  return {
    visualType,
    stepsMarkdown,
    ...(geometry3D ? { geometry3D } : {}),
    ...(function2D ? { function2D } : {}),
    ...(mermaidCode ? { mermaidCode } : {}),
  };
}
