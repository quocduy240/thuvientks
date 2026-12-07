import * as THREE from 'three';

/**
 * 2-Pass Depth-Buffer Solid / Dashed Hidden-Line Rendering Utility
 *
 * Principle (inspired by depth-buffered technical math illustration):
 * 1. The solid mesh writes to the WebGL depth buffer first (with slight polygonOffset
 *    so lines sitting on the surface do not Z-fight).
 * 2. Every geometric curve/circle/edge is drawn in TWO passes sharing the same geometry:
 *    - Pass A (Visible / Solid): depthTest = true, depthFunc = THREE.LessEqualDepth
 *    - Pass B (Occluded / Dashed): depthTest = true, depthFunc = THREE.GreaterDepth
 *
 * Unlike face-normal dot-product visibility checks (which only work for flat convex
 * polyhedra), this GPU depth-buffer technique works seamlessly for CURVED SURFACES
 * (cones, cylinders, spheres, paraboloids, and solids of revolution) at any 360° angle.
 */

export interface DepthSplitLineOptions {
  visibleColor?: number;
  hiddenColor?: number;
  visibleOpacity?: number;
  hiddenOpacity?: number;
  dashSize?: number;
  gapSize?: number;
  autoDashed?: boolean;
}

export function createDepthSplitPolyline(
  points: THREE.Vector3[],
  options: DepthSplitLineOptions = {}
): THREE.Group {
  const {
    visibleColor = 0x0f2d52,
    hiddenColor = 0x475569,
    visibleOpacity = 1,
    hiddenOpacity = 0.68,
    dashSize = 0.16,
    gapSize = 0.11,
    autoDashed = true,
  } = options;

  const group = new THREE.Group();
  if (points.length < 2) return group;

  // Pass A: Visible segments (front of occluding solid)
  const solidGeo = new THREE.BufferGeometry().setFromPoints(points);
  const solidMat = new THREE.LineBasicMaterial({
    color: visibleColor,
    transparent: visibleOpacity < 1,
    opacity: visibleOpacity,
    depthTest: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
  });
  const solidLine = new THREE.Line(solidGeo, solidMat);
  solidLine.renderOrder = 11;
  group.add(solidLine);

  if (autoDashed) {
    // Pass B: Hidden segments (strictly behind occluding solid depth)
    const dashedGeo = new THREE.BufferGeometry().setFromPoints(points);
    const dashedMat = new THREE.LineDashedMaterial({
      color: hiddenColor,
      dashSize,
      gapSize,
      transparent: true,
      opacity: hiddenOpacity,
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
    });
    const dashedLine = new THREE.Line(dashedGeo, dashedMat);
    dashedLine.computeLineDistances();
    dashedLine.renderOrder = 10;
    group.add(dashedLine);
  }

  return group;
}

/**
 * Generates a closed 3D circle lying in a plane with automatic GPU depth-buffered
 * solid (front) vs dashed (occluded behind curved surface) rendering.
 */
export function createDepthSplitCircle(params: {
  radius: number;
  center?: THREE.Vector3;
  plane?: 'xz' | 'xy' | 'yz';
  segments?: number;
  options?: DepthSplitLineOptions;
}): THREE.Group {
  const {
    radius,
    center = new THREE.Vector3(0, 0, 0),
    plane = 'xz',
    segments = 64,
    options = {},
  } = params;

  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const c = Math.cos(theta) * radius;
    const s = Math.sin(theta) * radius;
    if (plane === 'xz') {
      pts.push(new THREE.Vector3(center.x + c, center.y, center.z + s));
    } else if (plane === 'xy') {
      pts.push(new THREE.Vector3(center.x + c, center.y + s, center.z));
    } else {
      pts.push(new THREE.Vector3(center.x, center.y + c, center.z + s));
    }
  }
  return createDepthSplitPolyline(pts, options);
}

/**
 * Invisible depth-only pre-pass mesh used when the visual surface is X-Ray transparent
 * (depthWrite: false). By writing the solid silhouette into the depth buffer with
 * colorWrite: false, subsequent depth-split lines know exactly which parts lie behind
 * the curved surface while the X-Ray glass material stays crisp and artifact-free.
 */
export function createDepthPrepassMesh(geometry: THREE.BufferGeometry): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.renderOrder = 1;
  return mesh;
}
