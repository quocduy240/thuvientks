import * as THREE from 'three';
import type {
  OxyzSceneConfig,
  SpatialSolidKind,
  Vec3Tuple,
} from '../types/spatialGeometry';
import type { WhiteboardNote, WhiteboardStroke } from '../types/zpdWhiteboard';

export interface NamedVertex {
  label: string;
  pos: Vec3Tuple;
  isAux?: boolean;
}

export interface PolyEdge {
  index: number;
  a: number; // vertex index
  b: number; // vertex index
  labelA: string;
  labelB: string;
  adjacentFaces: number[];
}

export interface PolyFace {
  index: number;
  vertexIndices: number[]; // CCW when viewed from outside
  normal: Vec3Tuple;
  center: Vec3Tuple;
  isBase?: boolean;
}

export interface PolyhedronModel {
  kind: SpatialSolidKind;
  nameVi: string;
  gradeTag: string;
  isCurved: boolean;
  vertices: NamedVertex[];
  edges: PolyEdge[];
  faces: PolyFace[];
  altitude?: { fromLabel: string; toLabel: string; from: Vec3Tuple; to: Vec3Tuple };
  lineBaseAngle?: {
    vertex: Vec3Tuple;
    p1: Vec3Tuple;
    p2: Vec3Tuple;
    labelVi: string;
    angleDeg: number;
    formulaLatex: string;
  };
  dihedralAngle?: {
    edgeMid: Vec3Tuple;
    onBase: Vec3Tuple;
    onFace: Vec3Tuple;
    labelVi: string;
    angleDeg: number;
    formulaLatex: string;
  };
  metrics: {
    volume: number;
    lateralArea: number;
    totalArea: number;
    volumeLatex: string;
    areaLatex: string;
  };
}

export interface CrossSectionResult {
  points: Vec3Tuple[];
  polygonNameVi: string;
  area: number;
  perimeter: number;
  planeEquationVi: string;
  normal: Vec3Tuple;
  d: number;
}

export interface OxyzMetrics {
  dot: number;
  cross: Vec3Tuple;
  magU: number;
  magV: number;
  magCross: number;
  angleDeg: number;
  planeNormalMag: number;
  distCenterToPlane: number;
  spherePlaneStatusVi: string;
  intersectionCircleRadius: number | null;
  intersectionCenter: Vec3Tuple | null;
}

function sub3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale3(a: Vec3Tuple, s: number): Vec3Tuple {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function dot3(a: Vec3Tuple, b: Vec3Tuple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function len3(a: Vec3Tuple): number {
  return Math.hypot(a[0], a[1], a[2]);
}

function normalize3(a: Vec3Tuple): Vec3Tuple {
  const l = len3(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
}

function angleBetweenDeg(a: Vec3Tuple, b: Vec3Tuple): number {
  const la = len3(a);
  const lb = len3(b);
  if (la < 1e-8 || lb < 1e-8) return 0;
  const cos = Math.max(-1, Math.min(1, dot3(a, b) / (la * lb)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function buildFacesAndEdges(
  vertices: NamedVertex[],
  rawFaces: Array<{ indices: number[]; isBase?: boolean }>
): { faces: PolyFace[]; edges: PolyEdge[] } {
  // Compute centroid of solid vertices (excluding auxiliary points)
  const mainCount = vertices.filter((v) => !v.isAux).length || vertices.length;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < mainCount; i++) {
    cx += vertices[i].pos[0];
    cy += vertices[i].pos[1];
    cz += vertices[i].pos[2];
  }
  const centroid: Vec3Tuple = [cx / mainCount, cy / mainCount, cz / mainCount];

  const faces: PolyFace[] = rawFaces.map((rf, idx) => {
    const pts = rf.indices.map((i) => vertices[i].pos);
    let fx = 0;
    let fy = 0;
    let fz = 0;
    for (const p of pts) {
      fx += p[0];
      fy += p[1];
      fz += p[2];
    }
    const center: Vec3Tuple = [fx / pts.length, fy / pts.length, fz / pts.length];
    let n = normalize3(cross3(sub3(pts[1], pts[0]), sub3(pts[2], pts[0])));
    const toOut = sub3(center, centroid);
    let ordered = [...rf.indices];
    if (dot3(n, toOut) < 0) {
      n = scale3(n, -1);
      ordered = ordered.reverse();
    }
    return {
      index: idx,
      vertexIndices: ordered,
      normal: n,
      center,
      isBase: rf.isBase,
    };
  });

  const edgeMap = new Map<string, PolyEdge>();
  const edges: PolyEdge[] = [];

  for (const face of faces) {
    const ids = face.vertexIndices;
    for (let i = 0; i < ids.length; i++) {
      const a = ids[i];
      const b = ids[(i + 1) % ids.length];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      const existing = edgeMap.get(key);
      if (existing) {
        if (!existing.adjacentFaces.includes(face.index)) {
          existing.adjacentFaces.push(face.index);
        }
      } else {
        const edge: PolyEdge = {
          index: edges.length,
          a,
          b,
          labelA: vertices[a].label,
          labelB: vertices[b].label,
          adjacentFaces: [face.index],
        };
        edgeMap.set(key, edge);
        edges.push(edge);
      }
    }
  }

  return { faces, edges };
}

export function buildPolyhedronModel(
  kind: SpatialSolidKind,
  baseSize: number,
  height: number
): PolyhedronModel {
  const a = Math.max(1.2, Math.min(6, baseSize));
  const h = Math.max(1.2, Math.min(6, height));
  const half = a / 2;

  if (kind === 'pyramid_square') {
    const vertices: NamedVertex[] = [
      { label: 'A', pos: [-half, 0, half] },
      { label: 'B', pos: [half, 0, half] },
      { label: 'C', pos: [half, 0, -half] },
      { label: 'D', pos: [-half, 0, -half] },
      { label: 'S', pos: [0, h, 0] },
      { label: 'O', pos: [0, 0, 0], isAux: true },
    ];
    const { faces, edges } = buildFacesAndEdges(vertices, [
      { indices: [0, 3, 2, 1], isBase: true },
      { indices: [0, 1, 4] },
      { indices: [1, 2, 4] },
      { indices: [2, 3, 4] },
      { indices: [3, 0, 4] },
    ]);
    const slant = Math.hypot(h, half);
    const vol = (a * a * h) / 3;
    const lat = 2 * a * slant;
    const tot = a * a + lat;
    const dihedralDeg = (Math.atan2(h, half) * 180) / Math.PI;
    const lineBaseDeg = (Math.atan2(h, (a * Math.SQRT2) / 2) * 180) / Math.PI;
    return {
      kind,
      nameVi: 'Hình chóp tứ giác đều S.ABCD',
      gradeTag: 'Lớp 8 & Lớp 11',
      isCurved: false,
      vertices,
      edges,
      faces,
      altitude: { fromLabel: 'S', toLabel: 'O', from: [0, h, 0], to: [0, 0, 0] },
      lineBaseAngle: {
        vertex: [half, 0, half],
        p1: [0, 0, 0],
        p2: [0, h, 0],
        labelVi: 'Góc (SB, (ABCD)) = ∠SBO',
        angleDeg: lineBaseDeg,
        formulaLatex: `\\tan \\widehat{SBO} = \\frac{SO}{BO} = \\frac{${h.toFixed(1)}}{${((a * Math.SQRT2) / 2).toFixed(2)}} \\Rightarrow \\approx ${lineBaseDeg.toFixed(1)}^\\circ`,
      },
      dihedralAngle: {
        edgeMid: [0, 0, half],
        onBase: [0, 0, 0],
        onFace: [0, h, 0],
        labelVi: 'Góc nhị diện [S, AB, O]',
        angleDeg: dihedralDeg,
        formulaLatex: `\\tan \\varphi = \\frac{SO}{OI} = \\frac{${h.toFixed(1)}}{${half.toFixed(2)}} \\Rightarrow \\varphi \\approx ${dihedralDeg.toFixed(1)}^\\circ`,
      },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = \\frac{1}{3} a^2 h = \\frac{1}{3} \\cdot ${a.toFixed(1)}^2 \\cdot ${h.toFixed(1)} \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} = 2 a d \\approx ${lat.toFixed(2)},\\quad S_{tp} \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  if (kind === 'pyramid_perp') {
    const vertices: NamedVertex[] = [
      { label: 'A', pos: [-half, 0, -half] },
      { label: 'B', pos: [-half, 0, half] },
      { label: 'C', pos: [half, 0, half] },
      { label: 'D', pos: [half, 0, -half] },
      { label: 'S', pos: [-half, h, -half] },
    ];
    const { faces, edges } = buildFacesAndEdges(vertices, [
      { indices: [0, 3, 2, 1], isBase: true },
      { indices: [0, 1, 4] },
      { indices: [1, 2, 4] },
      { indices: [2, 3, 4] },
      { indices: [3, 0, 4] },
    ]);
    const vol = (a * a * h) / 3;
    const sb = Math.hypot(a, h);
    const lat = a * h + a * sb;
    const tot = a * a + lat;
    const lineBaseDeg = (Math.atan2(h, a * Math.SQRT2) * 180) / Math.PI;
    const dihedralDeg = (Math.atan2(h, a) * 180) / Math.PI;
    return {
      kind,
      nameVi: 'Hình chóp S.ABCD có SA ⊥ (ABCD)',
      gradeTag: 'Trọng tâm Lớp 11–12',
      isCurved: false,
      vertices,
      edges,
      faces,
      altitude: { fromLabel: 'S', toLabel: 'A', from: [-half, h, -half], to: [-half, 0, -half] },
      lineBaseAngle: {
        vertex: [half, 0, half],
        p1: [-half, 0, -half],
        p2: [-half, h, -half],
        labelVi: 'Góc (SC, (ABCD)) = ∠SCA',
        angleDeg: lineBaseDeg,
        formulaLatex: `\\tan \\widehat{SCA} = \\frac{SA}{AC} = \\frac{${h.toFixed(1)}}{${(a * Math.SQRT2).toFixed(2)}} \\Rightarrow \\approx ${lineBaseDeg.toFixed(1)}^\\circ`,
      },
      dihedralAngle: {
        edgeMid: [-half, 0, half],
        onBase: [-half, 0, -half],
        onFace: [-half, h, -half],
        labelVi: 'Góc nhị diện [S, BC, A] = ∠SBA',
        angleDeg: dihedralDeg,
        formulaLatex: `BC \\perp (SAB) \\Rightarrow \\widehat{[S,BC,A]} = \\widehat{SBA} \\approx ${dihedralDeg.toFixed(1)}^\\circ`,
      },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = \\frac{1}{3} SA \\cdot S_{ABCD} = \\frac{1}{3} \\cdot ${h.toFixed(1)} \\cdot ${a.toFixed(1)}^2 \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} = a(h + \\sqrt{a^2+h^2}) \\approx ${lat.toFixed(2)},\\quad S_{tp} \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  if (kind === 'tetrahedron') {
    const r = a / Math.sqrt(3);
    const pA: Vec3Tuple = [-a / 2, 0, r / 2];
    const pB: Vec3Tuple = [a / 2, 0, r / 2];
    const pC: Vec3Tuple = [0, 0, -r];
    const pS: Vec3Tuple = [0, h, 0];
    const vertices: NamedVertex[] = [
      { label: 'A', pos: pA },
      { label: 'B', pos: pB },
      { label: 'C', pos: pC },
      { label: 'S', pos: pS },
      { label: 'G', pos: [0, 0, 0], isAux: true },
    ];
    const { faces, edges } = buildFacesAndEdges(vertices, [
      { indices: [0, 2, 1], isBase: true },
      { indices: [0, 1, 3] },
      { indices: [1, 2, 3] },
      { indices: [2, 0, 3] },
    ]);
    const baseArea = (Math.sqrt(3) / 4) * a * a;
    const apothem = r / 2;
    const slant = Math.hypot(h, apothem);
    const vol = (baseArea * h) / 3;
    const lat = 1.5 * a * slant;
    const tot = baseArea + lat;
    const dihedralDeg = (Math.atan2(h, apothem) * 180) / Math.PI;
    const lineBaseDeg = (Math.atan2(h, r) * 180) / Math.PI;
    return {
      kind,
      nameVi: 'Tứ diện đều / Chóp tam giác S.ABC',
      gradeTag: 'Lớp 11',
      isCurved: false,
      vertices,
      edges,
      faces,
      altitude: { fromLabel: 'S', toLabel: 'G', from: pS, to: [0, 0, 0] },
      lineBaseAngle: {
        vertex: pB,
        p1: [0, 0, 0],
        p2: pS,
        labelVi: 'Góc (SB, (ABC)) = ∠SBG',
        angleDeg: lineBaseDeg,
        formulaLatex: `\\tan \\widehat{SBG} = \\frac{SG}{BG} \\approx ${(h / r).toFixed(2)} \\Rightarrow \\approx ${lineBaseDeg.toFixed(1)}^\\circ`,
      },
      dihedralAngle: {
        edgeMid: [0, 0, r / 2],
        onBase: [0, 0, 0],
        onFace: pS,
        labelVi: 'Góc nhị diện [S, AB, G]',
        angleDeg: dihedralDeg,
        formulaLatex: `\\tan \\varphi = \\frac{SG}{GM} \\Rightarrow \\varphi \\approx ${dihedralDeg.toFixed(1)}^\\circ`,
      },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = \\frac{1}{3} S_{ABC} \\cdot h \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} \\approx ${lat.toFixed(2)},\\quad S_{tp} \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  if (kind === 'prism_tri') {
    const r = a / Math.sqrt(3);
    const vertices: NamedVertex[] = [
      { label: 'A', pos: [-a / 2, 0, r / 2] },
      { label: 'B', pos: [a / 2, 0, r / 2] },
      { label: 'C', pos: [0, 0, -r] },
      { label: "A'", pos: [-a / 2, h, r / 2] },
      { label: "B'", pos: [a / 2, h, r / 2] },
      { label: "C'", pos: [0, h, -r] },
    ];
    const { faces, edges } = buildFacesAndEdges(vertices, [
      { indices: [0, 2, 1], isBase: true },
      { indices: [3, 4, 5] },
      { indices: [0, 1, 4, 3] },
      { indices: [1, 2, 5, 4] },
      { indices: [2, 0, 3, 5] },
    ]);
    const baseArea = (Math.sqrt(3) / 4) * a * a;
    const vol = baseArea * h;
    const lat = 3 * a * h;
    const tot = lat + 2 * baseArea;
    const lineBaseDeg = (Math.atan2(h, a) * 180) / Math.PI;
    return {
      kind,
      nameVi: "Lăng trụ đứng tam giác ABC.A'B'C'",
      gradeTag: 'Lớp 11',
      isCurved: false,
      vertices,
      edges,
      faces,
      altitude: { fromLabel: "A'", toLabel: 'A', from: [-a / 2, h, r / 2], to: [-a / 2, 0, r / 2] },
      lineBaseAngle: {
        vertex: [a / 2, 0, r / 2],
        p1: [-a / 2, 0, r / 2],
        p2: [-a / 2, h, r / 2],
        labelVi: "Góc (A'B, (ABC)) = ∠A'BA",
        angleDeg: lineBaseDeg,
        formulaLatex: `\\tan \\widehat{A'BA} = \\frac{AA'}{AB} = \\frac{${h.toFixed(1)}}{${a.toFixed(1)}} \\Rightarrow \\approx ${lineBaseDeg.toFixed(1)}^\\circ`,
      },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = S_{ABC} \\cdot h = \\frac{a^2\\sqrt{3}}{4} h \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} = 3ah \\approx ${lat.toFixed(2)},\\quad S_{tp} \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  if (kind === 'cube') {
    const vertices: NamedVertex[] = [
      { label: 'A', pos: [-half, 0, half] },
      { label: 'B', pos: [half, 0, half] },
      { label: 'C', pos: [half, 0, -half] },
      { label: 'D', pos: [-half, 0, -half] },
      { label: "A'", pos: [-half, h, half] },
      { label: "B'", pos: [half, h, half] },
      { label: "C'", pos: [half, h, -half] },
      { label: "D'", pos: [-half, h, -half] },
    ];
    const { faces, edges } = buildFacesAndEdges(vertices, [
      { indices: [0, 3, 2, 1], isBase: true },
      { indices: [4, 5, 6, 7] },
      { indices: [0, 1, 5, 4] },
      { indices: [1, 2, 6, 5] },
      { indices: [2, 3, 7, 6] },
      { indices: [3, 0, 4, 7] },
    ]);
    const vol = a * a * h;
    const lat = 4 * a * h;
    const tot = lat + 2 * a * a;
    const lineBaseDeg = (Math.atan2(h, a * Math.SQRT2) * 180) / Math.PI;
    return {
      kind,
      nameVi: "Hình hộp đứng / Lập phương ABCD.A'B'C'D'",
      gradeTag: 'Lớp 7–12',
      isCurved: false,
      vertices,
      edges,
      faces,
      altitude: { fromLabel: "A'", toLabel: 'A', from: [-half, h, half], to: [-half, 0, half] },
      lineBaseAngle: {
        vertex: [half, 0, -half],
        p1: [-half, 0, half],
        p2: [-half, h, half],
        labelVi: "Góc đường chéo (A'C, (ABCD)) = ∠A'CA",
        angleDeg: lineBaseDeg,
        formulaLatex: `\\tan \\widehat{A'CA} = \\frac{AA'}{AC} = \\frac{${h.toFixed(1)}}{${(a * Math.SQRT2).toFixed(2)}} \\Rightarrow \\approx ${lineBaseDeg.toFixed(1)}^\\circ`,
      },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = a^2 h = ${a.toFixed(1)}^2 \\cdot ${h.toFixed(1)} \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} = 4ah \\approx ${lat.toFixed(2)},\\quad S_{tp} = 4ah + 2a^2 \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  // Curved solids: cone, cylinder, sphere
  const radius = a / 2;
  if (kind === 'cone') {
    const l = Math.hypot(radius, h);
    const vol = (Math.PI * radius * radius * h) / 3;
    const lat = Math.PI * radius * l;
    const tot = lat + Math.PI * radius * radius;
    const angleDeg = (Math.atan2(h, radius) * 180) / Math.PI;
    return {
      kind,
      nameVi: 'Hình nón tròn xoay (Đỉnh S, tâm đáy O)',
      gradeTag: 'Lớp 9 & Lớp 12',
      isCurved: true,
      vertices: [
        { label: 'S', pos: [0, h, 0] },
        { label: 'O', pos: [0, 0, 0], isAux: true },
        { label: 'A', pos: [radius, 0, 0] },
        { label: 'B', pos: [-radius, 0, 0] },
      ],
      edges: [],
      faces: [],
      altitude: { fromLabel: 'S', toLabel: 'O', from: [0, h, 0], to: [0, 0, 0] },
      lineBaseAngle: {
        vertex: [radius, 0, 0],
        p1: [0, 0, 0],
        p2: [0, h, 0],
        labelVi: 'Góc đường sinh & đáy = ∠SAO',
        angleDeg,
        formulaLatex: `l = \\sqrt{r^2 + h^2} \\approx ${l.toFixed(2)},\\; \\widehat{SAO} \\approx ${angleDeg.toFixed(1)}^\\circ`,
      },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = \\frac{1}{3}\\pi r^2 h \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} = \\pi r l \\approx ${lat.toFixed(2)},\\quad S_{tp} = \\pi r(l+r) \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  if (kind === 'cylinder') {
    const vol = Math.PI * radius * radius * h;
    const lat = 2 * Math.PI * radius * h;
    const tot = lat + 2 * Math.PI * radius * radius;
    return {
      kind,
      nameVi: "Hình trụ tròn xoay (Trục OO')",
      gradeTag: 'Lớp 9 & Lớp 12',
      isCurved: true,
      vertices: [
        { label: 'O', pos: [0, 0, 0], isAux: true },
        { label: "O'", pos: [0, h, 0], isAux: true },
        { label: 'A', pos: [radius, 0, 0] },
        { label: "A'", pos: [radius, h, 0] },
      ],
      edges: [],
      faces: [],
      altitude: { fromLabel: "O'", toLabel: 'O', from: [0, h, 0], to: [0, 0, 0] },
      metrics: {
        volume: vol,
        lateralArea: lat,
        totalArea: tot,
        volumeLatex: `V = \\pi r^2 h \\approx ${vol.toFixed(2)}`,
        areaLatex: `S_{xq} = 2\\pi r h \\approx ${lat.toFixed(2)},\\quad S_{tp} = 2\\pi r(h+r) \\approx ${tot.toFixed(2)}`,
      },
    };
  }

  // sphere
  const sphereR = Math.max(1.2, a * 0.52);
  const vol = (4 / 3) * Math.PI * sphereR ** 3;
  const area = 4 * Math.PI * sphereR ** 2;
  return {
    kind: 'sphere',
    nameVi: 'Mặt cầu tâm I, bán kính R & thiết diện tròn',
    gradeTag: 'Lớp 9 & Lớp 12',
    isCurved: true,
    vertices: [
      { label: 'I', pos: [0, sphereR, 0], isAux: true },
      { label: 'N', pos: [0, sphereR * 2, 0] },
      { label: 'S', pos: [0, 0, 0] },
    ],
    edges: [],
    faces: [],
    altitude: { fromLabel: 'N', toLabel: 'S', from: [0, sphereR * 2, 0], to: [0, 0, 0] },
    metrics: {
      volume: vol,
      lateralArea: area,
      totalArea: area,
      volumeLatex: `V = \\frac{4}{3}\\pi R^3 \\approx ${vol.toFixed(2)}`,
      areaLatex: `S = 4\\pi R^2 \\approx ${area.toFixed(2)}\\;(R = ${sphereR.toFixed(2)})`,
    },
  };
}

/**
 * Classifies each polyhedron edge as visible (solid) or occluded (dashed)
 * from the active camera position using outward-facing face normals.
 */
export function classifyEdgeVisibility(
  model: PolyhedronModel,
  cameraPos: Vec3Tuple
): Map<number, boolean> {
  const faceVisible = new Map<number, boolean>();
  for (const face of model.faces) {
    const viewVec = sub3(cameraPos, face.center);
    faceVisible.set(face.index, dot3(face.normal, viewVec) > 0.001);
  }
  const edgeVisible = new Map<number, boolean>();
  for (const edge of model.edges) {
    const isVis = edge.adjacentFaces.some((fi) => faceVisible.get(fi) === true);
    edgeVisible.set(edge.index, isVis);
  }
  return edgeVisible;
}

/**
 * Computes exact intersection polygon of a plane (normal · X + d = 0) with a polyhedron.
 */
export function computePolyhedronCrossSection(
  model: PolyhedronModel,
  planeNormal: Vec3Tuple,
  planeD: number
): CrossSectionResult | null {
  if (model.isCurved || model.edges.length === 0) return null;
  const n = normalize3(planeNormal);
  const rawPts: Vec3Tuple[] = [];

  for (const edge of model.edges) {
    const p1 = model.vertices[edge.a].pos;
    const p2 = model.vertices[edge.b].pos;
    const d1 = dot3(n, p1) + planeD;
    const d2 = dot3(n, p2) + planeD;
    if (Math.abs(d1) < 1e-5) {
      rawPts.push(p1);
    }
    if (Math.abs(d2) < 1e-5) {
      rawPts.push(p2);
    }
    if ((d1 > 1e-5 && d2 < -1e-5) || (d1 < -1e-5 && d2 > 1e-5)) {
      const t = d1 / (d1 - d2);
      rawPts.push([
        p1[0] + t * (p2[0] - p1[0]),
        p1[1] + t * (p2[1] - p1[1]),
        p1[2] + t * (p2[2] - p1[2]),
      ]);
    }
  }

  // Deduplicate close vertices
  const unique: Vec3Tuple[] = [];
  for (const p of rawPts) {
    if (!unique.some((u) => len3(sub3(u, p)) < 0.02)) {
      unique.push(p);
    }
  }
  if (unique.length < 3) return null;

  // Sort cyclically around centroid in plane basis (uAxis, vAxis)
  const centroid: Vec3Tuple = [
    unique.reduce((s, p) => s + p[0], 0) / unique.length,
    unique.reduce((s, p) => s + p[1], 0) / unique.length,
    unique.reduce((s, p) => s + p[2], 0) / unique.length,
  ];
  const ref: Vec3Tuple = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const uAxis = normalize3(cross3(ref, n));
  const vAxis = normalize3(cross3(n, uAxis));

  const sorted = [...unique].sort((pA, pB) => {
    const rA = sub3(pA, centroid);
    const rB = sub3(pB, centroid);
    const angA = Math.atan2(dot3(rA, vAxis), dot3(rA, uAxis));
    const angB = Math.atan2(dot3(rB, vAxis), dot3(rB, uAxis));
    return angA - angB;
  });

  // Compute area & perimeter
  let area = 0;
  let perimeter = 0;
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const nxt = sorted[(i + 1) % sorted.length];
    perimeter += len3(sub3(nxt, cur));
    if (i >= 1 && i < sorted.length - 1) {
      const e1 = sub3(sorted[i], sorted[0]);
      const e2 = sub3(sorted[i + 1], sorted[0]);
      area += 0.5 * len3(cross3(e1, e2));
    }
  }

  const names: Record<number, string> = {
    3: 'Tam giác',
    4: 'Tứ giác',
    5: 'Ngũ giác',
    6: 'Lục giác',
  };
  const polygonNameVi = names[sorted.length] || `Đa giác ${sorted.length} cạnh`;
  const eq = `${n[0].toFixed(2)}x + ${n[1].toFixed(2)}y + ${n[2].toFixed(2)}z + ${planeD.toFixed(2)} = 0`;

  return {
    points: sorted,
    polygonNameVi,
    area,
    perimeter,
    planeEquationVi: eq,
    normal: n,
    d: planeD,
  };
}

export function planeFromThreePoints(
  p1: Vec3Tuple,
  p2: Vec3Tuple,
  p3: Vec3Tuple
): { normal: Vec3Tuple; d: number } | null {
  const c = cross3(sub3(p2, p1), sub3(p3, p1));
  if (len3(c) < 1e-6) return null;
  const n = normalize3(c);
  const d = -dot3(n, p1);
  return { normal: n, d };
}

export function interpolateEdgePoint(
  model: PolyhedronModel,
  edgeIndex: number,
  ratio: number
): Vec3Tuple | null {
  if (model.edges.length === 0) return null;
  const safeEdge = model.edges[Math.abs(edgeIndex) % model.edges.length];
  const p1 = model.vertices[safeEdge.a].pos;
  const p2 = model.vertices[safeEdge.b].pos;
  const t = Math.max(0.05, Math.min(0.95, ratio));
  return [
    p1[0] + t * (p2[0] - p1[0]),
    p1[1] + t * (p2[1] - p1[1]),
    p1[2] + t * (p2[2] - p1[2]),
  ];
}

export function computeOxyzMetrics(cfg: OxyzSceneConfig): OxyzMetrics {
  const dot = dot3(cfg.vecU, cfg.vecV);
  const cross = cross3(cfg.vecU, cfg.vecV);
  const magU = len3(cfg.vecU);
  const magV = len3(cfg.vecV);
  const magCross = len3(cross);
  const angleDeg = angleBetweenDeg(cfg.vecU, cfg.vecV);

  const p = cfg.plane;
  const s = cfg.sphere;
  const planeNormalMag = Math.hypot(p.a, p.b, p.c);
  const signedDist =
    planeNormalMag > 1e-8
      ? (p.a * s.cx + p.b * s.cy + p.c * s.cz + p.d) / planeNormalMag
      : 0;
  const distCenterToPlane = Math.abs(signedDist);

  let spherePlaneStatusVi = 'Không cắt mặt cầu';
  let intersectionCircleRadius: number | null = null;
  let intersectionCenter: Vec3Tuple | null = null;

  if (planeNormalMag > 1e-8) {
    const unitN: Vec3Tuple = [p.a / planeNormalMag, p.b / planeNormalMag, p.c / planeNormalMag];
    const foot: Vec3Tuple = [
      s.cx - signedDist * unitN[0],
      s.cy - signedDist * unitN[1],
      s.cz - signedDist * unitN[2],
    ];
    if (distCenterToPlane < s.radius - 0.03) {
      intersectionCircleRadius = Math.sqrt(Math.max(0, s.radius * s.radius - distCenterToPlane * distCenterToPlane));
      intersectionCenter = foot;
      spherePlaneStatusVi = `Cắt theo đường tròn bán kính r ≈ ${intersectionCircleRadius.toFixed(2)}`;
    } else if (Math.abs(distCenterToPlane - s.radius) <= 0.03) {
      intersectionCircleRadius = 0;
      intersectionCenter = foot;
      spherePlaneStatusVi = 'Tiếp xúc mặt cầu tại 1 tiếp điểm';
    }
  }

  return {
    dot,
    cross,
    magU,
    magV,
    magCross,
    angleDeg,
    planeNormalMag,
    distCenterToPlane,
    spherePlaneStatusVi,
    intersectionCircleRadius,
    intersectionCenter,
  };
}

/**
 * Projects a 3D solid + optional cross-section + custom segments through a Three.js camera
 * directly into normalized [0..1] WhiteboardStroke[] & WhiteboardNote[] for SharedWhiteboardCanvas!
 */
export function project3DSceneToWhiteboard(params: {
  model: PolyhedronModel;
  camera: THREE.PerspectiveCamera;
  autoDashedHidden: boolean;
  showAltitude: boolean;
  crossSection: CrossSectionResult | null;
  customSegments: Array<{ from: Vec3Tuple; to: Vec3Tuple; color: string; dashed?: boolean }>;
  authorName: string;
}): { strokes: WhiteboardStroke[]; notes: WhiteboardNote[] } {
  const { model, camera, autoDashedHidden, showAltitude, crossSection, customSegments, authorName } =
    params;
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const camPos: Vec3Tuple = [camera.position.x, camera.position.y, camera.position.z];
  const visibility = classifyEdgeVisibility(model, camPos);
  const now = Date.now();
  const strokes: WhiteboardStroke[] = [];
  const notes: WhiteboardNote[] = [];

  const projectPt = (pt: Vec3Tuple): { x: number; y: number } => {
    const v = new THREE.Vector3(pt[0], pt[1], pt[2]).project(camera);
    const nx = Math.max(0.06, Math.min(0.94, (v.x + 1) * 0.5));
    const ny = Math.max(0.08, Math.min(0.92, (1 - v.y) * 0.5));
    return { x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)) };
  };

  // Solid edges
  for (const edge of model.edges) {
    const p1 = projectPt(model.vertices[edge.a].pos);
    const p2 = projectPt(model.vertices[edge.b].pos);
    const isVis = visibility.get(edge.index) ?? true;
    strokes.push({
      id: `proj-edge-${now}-${edge.index}`,
      tool: 'line',
      color: '#0F2D52',
      width: isVis ? 2.6 : 1.9,
      dashed: autoDashedHidden ? !isVis : false,
      points: [p1, p2],
      authorRole: 'teacher',
      authorName,
      createdAt: now,
    });
  }

  // Altitude
  if (showAltitude && model.altitude) {
    strokes.push({
      id: `proj-alt-${now}`,
      tool: 'line',
      color: '#C8102E',
      width: 2.2,
      dashed: true,
      points: [projectPt(model.altitude.from), projectPt(model.altitude.to)],
      authorRole: 'teacher',
      authorName,
      createdAt: now,
    });
  }

  // Cross-section polygon
  if (crossSection && crossSection.points.length >= 3) {
    for (let i = 0; i < crossSection.points.length; i++) {
      const a = projectPt(crossSection.points[i]);
      const b = projectPt(crossSection.points[(i + 1) % crossSection.points.length]);
      strokes.push({
        id: `proj-sec-${now}-${i}`,
        tool: 'line',
        color: '#D97706',
        width: 3.1,
        dashed: false,
        points: [a, b],
        authorRole: 'teacher',
        authorName,
        createdAt: now,
      });
    }
  }

  // Custom segments
  customSegments.forEach((seg, idx) => {
    strokes.push({
      id: `proj-custom-${now}-${idx}`,
      tool: 'line',
      color: seg.color || '#7C3AED',
      width: 2.6,
      dashed: Boolean(seg.dashed),
      points: [projectPt(seg.from), projectPt(seg.to)],
      authorRole: 'teacher',
      authorName,
      createdAt: now,
    });
  });

  // Vertex labels
  model.vertices.forEach((v, idx) => {
    const p = projectPt(v.pos);
    notes.push({
      id: `proj-lbl-${now}-${idx}`,
      x: Math.min(0.95, p.x + 0.012),
      y: Math.max(0.05, p.y - 0.018),
      text: v.label,
      isFormula: false,
      color: v.isAux ? '#C8102E' : '#0F2D52',
      fontSize: 15,
      authorRole: 'teacher',
      authorName,
      createdAt: now,
    });
  });

  // Header caption note
  notes.push({
    id: `proj-caption-${now}`,
    x: 0.03,
    y: 0.06,
    text: `${model.nameVi}${crossSection ? ` · Thiết diện: ${crossSection.polygonNameVi}` : ''}`,
    isFormula: false,
    color: '#0F2D52',
    fontSize: 14,
    authorRole: 'teacher',
    authorName,
    createdAt: now,
  });

  return { strokes, notes };
}

/**
 * Deterministic Vietnamese Spatial Geometry problem parser fallback
 * when offline or supplementing Gemini AI output.
 */
export function parseVietnameseGeometryHeuristic(problemText: string): {
  title: string;
  summaryVi: string;
  solidKind: SpatialSolidKind;
  baseSize: number;
  height: number;
  angleVisual: 'none' | 'line_base' | 'dihedral';
  sectionEnabled: boolean;
  hintsZpd: [string, string, string];
  keyFormulaLatex: string;
} {
  const lower = problemText.toLowerCase();
  let solidKind: SpatialSolidKind = 'pyramid_perp';
  if (/lăng trụ|prism|abc\.a'b'c'/.test(lower)) solidKind = 'prism_tri';
  else if (/lập phương|hình hộp|abcd\.a'b'c'd'/.test(lower)) solidKind = 'cube';
  else if (/hình nón|nón tròn xoay/.test(lower)) solidKind = 'cone';
  else if (/hình trụ|trụ tròn xoay/.test(lower)) solidKind = 'cylinder';
  else if (/mặt cầu|hình cầu/.test(lower)) solidKind = 'sphere';
  else if (/sa\s*(⊥|vuông góc|vuong goc)/.test(lower)) solidKind = 'pyramid_perp';
  else if (/chóp tứ giác đều|chóp đều/.test(lower)) solidKind = 'pyramid_square';
  else if (/tứ diện|s\.abc(?![d\w])/.test(lower)) solidKind = 'tetrahedron';
  else if (/s\.abcd/.test(lower)) solidKind = 'pyramid_perp';

  // Extract numeric dimensions if present
  const numMatches = problemText.match(/(?:cạnh|a\s*=|r\s*=|sa\s*=|h\s*=|chiều cao)\s*(?:bằng|=)?\s*(\d+(?:[.,]\d+)?)/gi) || [];
  let baseSize = 3.6;
  let height = 3.8;
  const firstMatch = numMatches[0];
  if (firstMatch) {
    const v1 = Number(firstMatch.replace(/[^0-9.,]/g, '').replace(',', '.'));
    if (Number.isFinite(v1) && v1 >= 1 && v1 <= 12) baseSize = Math.max(1.8, Math.min(5.5, v1));
  }
  const secondMatch = numMatches[1];
  if (secondMatch) {
    const v2 = Number(secondMatch.replace(/[^0-9.,]/g, '').replace(',', '.'));
    if (Number.isFinite(v2) && v2 >= 1 && v2 <= 12) height = Math.max(1.8, Math.min(5.5, v2));
  }

  const sectionEnabled = /thiết diện|giao tuyến|mặt phẳng\s*\([mnpijk]/i.test(problemText);
  const angleVisual: 'none' | 'line_base' | 'dihedral' = /nhị diện|góc giữa hai mặt phẳng|góc tạo bởi mặt bên/i.test(problemText)
    ? 'dihedral'
    : /góc giữa.*và mặt phẳng|góc giữa.*đáy/i.test(problemText)
      ? 'line_base'
      : 'dihedral';

  const model = buildPolyhedronModel(solidKind, baseSize, height);

  return {
    title: `Mô hình 3D: ${model.nameVi}`,
    summaryVi: `Hệ thống đã nhận diện khối ${model.nameVi} (cạnh/đường kính ≈ ${baseSize.toFixed(1)}, chiều cao ≈ ${height.toFixed(1)})${sectionEnabled ? ' kèm mặt phẳng cắt thiết diện' : ''}.`,
    solidKind,
    baseSize,
    height,
    angleVisual,
    sectionEnabled,
    hintsZpd: [
      'Tầng 1 (Quan sát): Xoay mô hình 3D quanh trục để phân biệt cạnh thấy (nét liền) và cạnh khuất (nét đứt), xác định rõ chân đường cao.',
      'Tầng 2 (Dựng yếu tố phụ): Từ chân đường cao, kẻ vuông góc tới giao tuyến hoặc nối với giao điểm đường chéo để tạo tam giác vuông đặc trưng.',
      'Tầng 3 (Tính toán): Áp dụng hệ thức lượng trong tam giác vuông và công thức thể tích / góc đã hiển thị ngay dưới khung hình 3D.',
    ],
    keyFormulaLatex: model.metrics.volumeLatex,
  };
}
