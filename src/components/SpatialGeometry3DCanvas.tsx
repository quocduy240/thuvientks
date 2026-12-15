import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  SpatialCameraPreset,
  SpatialGeometrySyncState,
  Vec3Tuple,
} from '../types/spatialGeometry';
import type { WhiteboardNote, WhiteboardStroke } from '../types/zpdWhiteboard';
import {
  buildPolyhedronModel,
  classifyEdgeVisibility,
  computeOxyzMetrics,
  computePolyhedronCrossSection,
  interpolateEdgePoint,
  planeFromThreePoints,
  project3DSceneToWhiteboard,
  type CrossSectionResult,
  type PolyhedronModel,
} from '../utils/spatialGeometryMath';
import {
  createDepthPrepassMesh,
  createDepthSplitCircle,
} from '../utils/depthHiddenLine';

export interface SpatialGeometry3DCanvasHandle {
  flyToPreset: (preset: SpatialCameraPreset) => void;
  exportToWhiteboard: (
    authorName: string
  ) => { strokes: WhiteboardStroke[]; notes: WhiteboardNote[] } | null;
  capturePngDataUrl: () => string | null;
}

interface SpatialGeometry3DCanvasProps {
  state: SpatialGeometrySyncState;
  height?: number;
  showSectionToggle?: boolean;
  interactivePickMode?: 'none' | 'vertex' | 'point_on_edge' | 'segment';
  selectedSegmentStart?: { label: string; pos: Vec3Tuple } | null;
  highlightVertexLabel?: string | null;
  onVertexClick?: (label: string, pos: Vec3Tuple) => void;
  onEdgeClick?: (edgeIndex: number, ratio: number, pos: Vec3Tuple, edgeName: string) => void;
  onCameraUserEnd?: (pos: Vec3Tuple, target: Vec3Tuple) => void;
  onCrossSectionComputed?: (section: CrossSectionResult | null) => void;
}

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpAxis = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createTextSprite(
  text: string,
  colorHex = '#0F2D52',
  bgHex = 'rgba(255,255,255,0.92)',
  scale = 0.56
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Pill badge
    const padX = 18;
    const r = 22;
    ctx.fillStyle = bgHex;
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(padX, 12, canvas.width - padX * 2, canvas.height - 24, r);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colorHex;
    ctx.font = '700 38px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * 1.45, scale * 0.8, 1);
  sprite.renderOrder = 25;
  return sprite;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    grad.addColorStop(0, 'rgba(15, 45, 82, 0.30)');
    grad.addColorStop(0.55, 'rgba(15, 45, 82, 0.12)');
    grad.addColorStop(1, 'rgba(15, 45, 82, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLineSegmentMesh(
  p1: Vec3Tuple,
  p2: Vec3Tuple,
  color: number,
  dashed: boolean,
  opacity = 1
): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(p1[0], p1[1], p1[2]),
    new THREE.Vector3(p2[0], p2[1], p2[2]),
  ]);
  const mat = dashed
    ? new THREE.LineDashedMaterial({
        color,
        dashSize: 0.18,
        gapSize: 0.12,
        transparent: opacity < 1,
        opacity,
        depthTest: false,
      })
    : new THREE.LineBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
      });
  const line = new THREE.Line(geo, mat);
  if (dashed) {
    line.computeLineDistances();
    line.renderOrder = 8;
  } else {
    line.renderOrder = 10;
  }
  return line;
}

function createRightAngleMarker(
  corner: Vec3Tuple,
  dirA: Vec3Tuple,
  dirB: Vec3Tuple,
  size = 0.38,
  color = 0xc8102e
): THREE.Line {
  const va = new THREE.Vector3(...dirA).normalize().multiplyScalar(size);
  const vb = new THREE.Vector3(...dirB).normalize().multiplyScalar(size);
  const c = new THREE.Vector3(...corner);
  const p1 = c.clone().add(va);
  const p2 = p1.clone().add(vb);
  const p3 = c.clone().add(vb);
  const geo = new THREE.BufferGeometry().setFromPoints([p1, p2, p3]);
  const mat = new THREE.LineBasicMaterial({ color, depthTest: false });
  const line = new THREE.Line(geo, mat);
  line.renderOrder = 16;
  return line;
}

function createAngleSectorMesh(
  vertex: Vec3Tuple,
  p1: Vec3Tuple,
  p2: Vec3Tuple,
  radius = 0.72,
  color = 0xc8102e
): THREE.Group {
  const group = new THREE.Group();
  const v = new THREE.Vector3(...vertex);
  const d1 = new THREE.Vector3(...p1).sub(v).normalize();
  const d2 = new THREE.Vector3(...p2).sub(v).normalize();
  const angle = d1.angleTo(d2);
  if (!Number.isFinite(angle) || angle < 0.02) return group;

  const normal = new THREE.Vector3().crossVectors(d1, d2).normalize();
  const segments = 20;
  const arcPoints: THREE.Vector3[] = [];
  const positions: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const theta = (angle * i) / segments;
    const pt = d1.clone().applyAxisAngle(normal, theta).multiplyScalar(radius).add(v);
    arcPoints.push(pt);
  }
  for (let i = 0; i < segments; i++) {
    positions.push(
      v.x,
      v.y,
      v.z,
      arcPoints[i].x,
      arcPoints[i].y,
      arcPoints[i].z,
      arcPoints[i + 1].x,
      arcPoints[i + 1].y,
      arcPoints[i + 1].z
    );
  }

  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const fanMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fanMesh = new THREE.Mesh(fanGeo, fanMat);
  fanMesh.renderOrder = 12;
  group.add(fanMesh);

  const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPoints);
  const arcMat = new THREE.LineBasicMaterial({ color, depthTest: false });
  const arcLine = new THREE.Line(arcGeo, arcMat);
  arcLine.renderOrder = 15;
  group.add(arcLine);

  // Two angle legs
  group.add(createLineSegmentMesh(vertex, p1, color, false, 0.9));
  group.add(createLineSegmentMesh(vertex, p2, color, false, 0.9));
  return group;
}

function createVectorArrow(
  origin: Vec3Tuple,
  vec: Vec3Tuple,
  color: number,
  label?: string
): THREE.Group {
  const group = new THREE.Group();
  const start = new THREE.Vector3(...origin);
  const dir = new THREE.Vector3(...vec);
  const length = dir.length();
  if (length < 0.05) return group;

  const dirNorm = dir.clone().normalize();
  const headLen = Math.min(0.42, length * 0.25);
  const shaftLen = Math.max(0.05, length - headLen);

  // Shaft cylinder
  const shaftGeo = new THREE.CylinderGeometry(0.045, 0.045, shaftLen, 12);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.35,
    metalness: 0.2,
  });
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.position.copy(start).addScaledVector(dirNorm, shaftLen * 0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirNorm);
  group.add(shaft);

  // Cone arrowhead
  const coneGeo = new THREE.ConeGeometry(0.13, headLen, 16);
  const cone = new THREE.Mesh(coneGeo, mat);
  cone.position.copy(start).addScaledVector(dirNorm, shaftLen + headLen * 0.5);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirNorm);
  group.add(cone);

  if (label) {
    const tip = start.clone().add(dir).addScaledVector(dirNorm, 0.35);
    const hexStr = `#${new THREE.Color(color).getHexString()}`;
    const sprite = createTextSprite(label, hexStr, 'rgba(255,255,255,0.95)', 0.52);
    sprite.position.copy(tip);
    group.add(sprite);
  }
  return group;
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m) {
          if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        }
      });
    } else if (obj instanceof THREE.Sprite) {
      obj.material.map?.dispose();
      obj.material.dispose();
    }
  });
}

function getCameraPresetTarget(
  preset: SpatialCameraPreset,
  height: number,
  isOxyz: boolean
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const midY = isOxyz ? 0.4 : height * 0.44;
  switch (preset) {
    case 'top_plan':
      return { pos: new THREE.Vector3(0.01, 10.2, 0.01), target: new THREE.Vector3(0, midY, 0) };
    case 'front_elev':
      return { pos: new THREE.Vector3(0, midY + 0.4, 9.4), target: new THREE.Vector3(0, midY, 0) };
    case 'along_intersection':
      return { pos: new THREE.Vector3(8.5, midY + 1.1, 0.4), target: new THREE.Vector3(0, midY, 0) };
    case 'oxyz_iso':
      return { pos: new THREE.Vector3(6.8, 5.4, 6.8), target: new THREE.Vector3(0, 0.3, 0) };
    case 'textbook_34':
    default:
      return { pos: new THREE.Vector3(5.6, midY + 3.4, 6.6), target: new THREE.Vector3(0, midY, 0) };
  }
}

export const SpatialGeometry3DCanvas = forwardRef<
  SpatialGeometry3DCanvasHandle,
  SpatialGeometry3DCanvasProps
>(function SpatialGeometry3DCanvas(
  {
    state,
    height = 420,
    showSectionToggle = true,
    interactivePickMode = 'none',
    selectedSegmentStart = null,
    highlightVertexLabel = null,
    onVertexClick,
    onEdgeClick,
    onCameraUserEnd,
    onCrossSectionComputed,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [localSection, setLocalSection] = useState<{
    enabled: boolean;
    ratio: number;
  } | null>(null);

  const effectiveSectionEnabled = localSection ? localSection.enabled : state.sectionEnabled;
  const effectiveSectionRatio = localSection ? localSection.ratio : state.sectionHeightRatio;
  const effectiveState: SpatialGeometrySyncState = localSection
    ? {
        ...state,
        sectionEnabled: localSection.enabled,
        sectionMode: 'horizontal_slice',
        sectionHeightRatio: localSection.ratio,
      }
    : state;

  const stateRef = useRef<SpatialGeometrySyncState>(effectiveState);
  const callbacksRef = useRef({
    onVertexClick,
    onEdgeClick,
    onCameraUserEnd,
    onCrossSectionComputed,
    interactivePickMode,
    selectedSegmentStart,
    highlightVertexLabel,
  });

  stateRef.current = effectiveState;
  callbacksRef.current = {
    onVertexClick,
    onEdgeClick,
    onCameraUserEnd,
    onCrossSectionComputed,
    interactivePickMode,
    selectedSegmentStart,
    highlightVertexLabel,
  };

  const sceneCtxRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    dynamicGroup: THREE.Group;
    edgesGroup: THREE.Group;
    pickables: THREE.Object3D[];
    currentModel: PolyhedronModel | null;
    currentSection: CrossSectionResult | null;
    isSoftwareGl: boolean;
    flyTargetPos: THREE.Vector3 | null;
    flyTargetLook: THREE.Vector3 | null;
    requestRender: () => void;
    rebuildScene: () => void;
    refreshEdgeVisibility: () => void;
  } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      flyToPreset(preset: SpatialCameraPreset) {
        const ctx = sceneCtxRef.current;
        if (!ctx) return;
        const { pos, target } = getCameraPresetTarget(
          preset,
          stateRef.current.height,
          stateRef.current.activeTab === 'oxyz'
        );
        ctx.flyTargetPos = pos;
        ctx.flyTargetLook = target;
        ctx.requestRender();
      },
      exportToWhiteboard(authorName: string) {
        const ctx = sceneCtxRef.current;
        if (!ctx || !ctx.currentModel) return null;
        return project3DSceneToWhiteboard({
          model: ctx.currentModel,
          camera: ctx.camera,
          autoDashedHidden: stateRef.current.autoDashedHidden,
          showAltitude: stateRef.current.showAltitude,
          crossSection: ctx.currentSection,
          customSegments: stateRef.current.customSegments,
          authorName,
        });
      },
      capturePngDataUrl() {
        const ctx = sceneCtxRef.current;
        if (!ctx) return null;
        ctx.renderer.render(ctx.scene, ctx.camera);
        try {
          return ctx.renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }),
    []
  );

  // Initialize WebGLRenderer & Three.js scene ONCE
  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, mount.clientWidth || 640);
    const canvasH = Math.max(280, mount.clientHeight || height);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f7fb);
    scene.fog = new THREE.Fog(0xf4f7fb, 20, 48);

    const camera = new THREE.PerspectiveCamera(42, width / canvasH, 0.1, 120);
    const initCam = getCameraPresetTarget(
      stateRef.current.cameraPreset,
      stateRef.current.height,
      stateRef.current.activeTab === 'oxyz'
    );
    camera.position.copy(initCam.pos);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      mount.replaceChildren();
      const notice = document.createElement('div');
      notice.className =
        'flex h-full w-full items-center justify-center p-6 text-center text-xs font-semibold text-slate-600 bg-slate-100';
      notice.textContent =
        'Trình duyệt hiện chưa bật tăng tốc phần cứng WebGL 3D. Vui lòng bật WebGL hoặc chuyển sang Đồ thị 2D / Bảng biến thiên.';
      mount.appendChild(notice);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, canvasH);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.replaceChildren();
    mount.appendChild(renderer.domElement);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(7.5, 11, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-8, 6, -7);
    scene.add(rimLight);

    // Ground plane + soft architectural grid + contact shadow
    const grid = new THREE.GridHelper(16, 16, 0x94a3b8, 0xcbd5e1);
    grid.position.y = -0.02;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    scene.add(grid);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 8.8),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.015;
    scene.add(shadowPlane);

    const dynamicGroup = new THREE.Group();
    const edgesGroup = new THREE.Group();
    scene.add(dynamicGroup);
    scene.add(edgesGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 24;
    controls.update();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const ctxObj = {
      renderer,
      scene,
      camera,
      controls,
      dynamicGroup,
      edgesGroup,
      pickables: [] as THREE.Object3D[],
      currentModel: null as PolyhedronModel | null,
      currentSection: null as CrossSectionResult | null,
      isSoftwareGl,
      flyTargetPos: null as THREE.Vector3 | null,
      flyTargetLook: null as THREE.Vector3 | null,
      requestRender: () => {},
      rebuildScene: () => {},
      refreshEdgeVisibility: () => {},
    };

    const refreshEdgeVisibility = () => {
      disposeObject3D(edgesGroup);
      edgesGroup.clear();
      const s = stateRef.current;
      const model = ctxObj.currentModel;
      if (!model || s.activeTab === 'oxyz' || model.isCurved || s.unfoldProgress > 0.04) {
        return;
      }
      const camPos: Vec3Tuple = [camera.position.x, camera.position.y, camera.position.z];
      const visMap = classifyEdgeVisibility(model, camPos);
      for (const edge of model.edges) {
        const p1 = model.vertices[edge.a].pos;
        const p2 = model.vertices[edge.b].pos;
        const isVis = visMap.get(edge.index) ?? true;
        const shouldDash = s.autoDashedHidden ? !isVis : false;
        const line = createLineSegmentMesh(
          p1,
          p2,
          shouldDash ? 0x475569 : 0x0f2d52,
          shouldDash,
          shouldDash ? 0.72 : 1
        );
        edgesGroup.add(line);
      }
    };

    const rebuildScene = () => {
      disposeObject3D(dynamicGroup);
      dynamicGroup.clear();
      ctxObj.pickables = [];
      ctxObj.currentSection = null;

      const s = stateRef.current;
      const cbs = callbacksRef.current;

      // Toggle studio grid height nicely
      grid.visible = true;
      shadowPlane.visible = s.activeTab !== 'oxyz';

      if (s.activeTab === 'oxyz') {
        ctxObj.currentModel = null;
        cbs.onCrossSectionComputed?.(null);

        // Oxyz Axes (Math convention mapped cleanly: X right, Z up, Y depth -> we label cleanly X, Y, Z)
        // Standard 3D right-handed Oxyz with Z pointing UP so Vietnamese textbook intuition holds!
        // Mapping helper: math (x, y, z) -> Three.js (x, z, -y)
        const m2t = (v: Vec3Tuple): Vec3Tuple => [v[0], v[2], -v[1]];

        dynamicGroup.add(createVectorArrow([0, 0, 0], m2t([4.8, 0, 0]), 0xdc2626, 'x'));
        dynamicGroup.add(createVectorArrow([0, 0, 0], m2t([0, 4.8, 0]), 0x16a34a, 'y'));
        dynamicGroup.add(createVectorArrow([0, 0, 0], m2t([0, 0, 4.8]), 0x2563eb, 'z'));

        // Origin O marker
        const originDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 16, 16),
          new THREE.MeshStandardMaterial({ color: 0x0f2d52, roughness: 0.3 })
        );
        dynamicGroup.add(originDot);
        const oLbl = createTextSprite('O', '#0F2D52', 'rgba(255,255,255,0.9)', 0.45);
        oLbl.position.set(-0.32, -0.25, 0.32);
        dynamicGroup.add(oLbl);

        const cfg = s.oxyz;
        const metrics = computeOxyzMetrics(cfg);

        // Vector u & v
        const uT = m2t(cfg.vecU);
        const vT = m2t(cfg.vecV);
        dynamicGroup.add(createVectorArrow([0, 0, 0], uT, 0xc8102e, 'u'));
        dynamicGroup.add(createVectorArrow([0, 0, 0], vT, 0x0f2d52, 'v'));

        // Parallelogram spanned by u and v
        if (cfg.showParallelogram && metrics.magCross > 0.05) {
          const p0 = new THREE.Vector3(0, 0, 0);
          const pU = new THREE.Vector3(...uT);
          const pV = new THREE.Vector3(...vT);
          const pUV = pU.clone().add(pV);
          const paraGeo = new THREE.BufferGeometry();
          paraGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(
              [
                p0.x, p0.y, p0.z,
                pU.x, pU.y, pU.z,
                pUV.x, pUV.y, pUV.z,
                p0.x, p0.y, p0.z,
                pUV.x, pUV.y, pUV.z,
                pV.x, pV.y, pV.z,
              ],
              3
            )
          );
          paraGeo.computeVertexNormals();
          const paraMat = new THREE.MeshPhysicalMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.28,
            roughness: 0.25,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          dynamicGroup.add(new THREE.Mesh(paraGeo, paraMat));
        }

        // Cross product vector [u, v] (scaled visually if very long)
        if (cfg.showCrossProduct && metrics.magCross > 0.05) {
          const rawCross = m2t(metrics.cross);
          const scaleFactor = metrics.magCross > 4.2 ? 4.2 / metrics.magCross : 1;
          const displayCross: Vec3Tuple = [
            rawCross[0] * scaleFactor,
            rawCross[1] * scaleFactor,
            rawCross[2] * scaleFactor,
          ];
          dynamicGroup.add(createVectorArrow([0, 0, 0], displayCross, 0x7c3aed, '[u,v]'));
        }

        // Plane (P): ax + by + cz + d = 0
        if (cfg.plane.enabled && metrics.planeNormalMag > 1e-6) {
          const nMath: Vec3Tuple = [
            cfg.plane.a / metrics.planeNormalMag,
            cfg.plane.b / metrics.planeNormalMag,
            cfg.plane.c / metrics.planeNormalMag,
          ];
          const distFromOrigin = -cfg.plane.d / metrics.planeNormalMag;
          const centerMath: Vec3Tuple = [
            nMath[0] * distFromOrigin,
            nMath[1] * distFromOrigin,
            nMath[2] * distFromOrigin,
          ];
          const nThree = new THREE.Vector3(...m2t(nMath)).normalize();
          const centerThree = new THREE.Vector3(...m2t(centerMath));

          const planeGeo = new THREE.PlaneGeometry(6.8, 6.8, 6, 6);
          const planeMat = new THREE.MeshPhysicalMaterial({
            color: 0x0284c7,
            transparent: true,
            opacity: 0.24,
            roughness: 0.2,
            metalness: 0.05,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const planeMesh = new THREE.Mesh(planeGeo, planeMat);
          planeMesh.position.copy(centerThree);
          planeMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nThree);
          dynamicGroup.add(planeMesh);

          const planeWire = new THREE.LineSegments(
            new THREE.EdgesGeometry(planeGeo),
            new THREE.LineBasicMaterial({ color: 0x0369a1 })
          );
          planeWire.position.copy(centerThree);
          planeWire.quaternion.copy(planeMesh.quaternion);
          dynamicGroup.add(planeWire);

          // Normal vector n on plane
          dynamicGroup.add(
            createVectorArrow(
              [centerThree.x, centerThree.y, centerThree.z],
              [nThree.x * 1.4, nThree.y * 1.4, nThree.z * 1.4],
              0x0369a1,
              'n(P)'
            )
          );
        }

        // Sphere (S)
        if (cfg.sphere.enabled && cfg.sphere.radius > 0.2) {
          const cT = m2t([cfg.sphere.cx, cfg.sphere.cy, cfg.sphere.cz]);
          const sphereGeo = new THREE.SphereGeometry(cfg.sphere.radius, 36, 28);
          const sphereMat = new THREE.MeshPhysicalMaterial({
            color: 0x1d4ed8,
            transparent: true,
            opacity: 0.22,
            roughness: 0.15,
            metalness: 0.1,
            clearcoat: 0.85,
            depthWrite: false,
          });
          const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
          sphereMesh.position.set(cT[0], cT[1], cT[2]);
          dynamicGroup.add(sphereMesh);

          const centerBall = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 16, 16),
            new THREE.MeshStandardMaterial({ color: 0xc8102e })
          );
          centerBall.position.set(cT[0], cT[1], cT[2]);
          dynamicGroup.add(centerBall);
          const iLbl = createTextSprite('I', '#C8102E', 'rgba(255,255,255,0.95)', 0.45);
          iLbl.position.set(cT[0], cT[1] + 0.35, cT[2]);
          dynamicGroup.add(iLbl);

          // Intersection circle if plane cuts sphere
          if (
            cfg.plane.enabled &&
            metrics.intersectionCenter &&
            metrics.intersectionCircleRadius !== null &&
            metrics.intersectionCircleRadius > 0.05
          ) {
            const icT = m2t(metrics.intersectionCenter);
            const nThree = new THREE.Vector3(
              ...m2t([cfg.plane.a, cfg.plane.b, cfg.plane.c])
            ).normalize();
            const ringGeo = new THREE.TorusGeometry(metrics.intersectionCircleRadius, 0.045, 14, 48);
            const ringMat = new THREE.MeshStandardMaterial({
              color: 0xd97706,
              emissive: 0xb45309,
              emissiveIntensity: 0.35,
              roughness: 0.25,
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.position.set(icT[0], icT[1], icT[2]);
            ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nThree);
            dynamicGroup.add(ring);

            // Distance segment I -> H
            dynamicGroup.add(createLineSegmentMesh(cT, icT, 0xc8102e, true, 0.95));
          }
        }

        // Optional 3D Line d
        if (cfg.line.enabled) {
          const p0 = new THREE.Vector3(...m2t(cfg.line.point));
          const dVec = new THREE.Vector3(...m2t(cfg.line.dir));
          if (dVec.length() > 1e-4) {
            dVec.normalize();
            const aPt = p0.clone().addScaledVector(dVec, -4.5);
            const bPt = p0.clone().addScaledVector(dVec, 4.5);
            dynamicGroup.add(
              createLineSegmentMesh(
                [aPt.x, aPt.y, aPt.z],
                [bPt.x, bPt.y, bPt.z],
                0x059669,
                false,
                0.95
              )
            );
          }
        }

        refreshEdgeVisibility();
        return;
      }

      // === POLYHEDRA & CURVED SOLIDS MODE ===
      const model = buildPolyhedronModel(s.solidKind, s.baseSize, s.height);
      ctxObj.currentModel = model;

      const faceMatBase = new THREE.MeshPhysicalMaterial({
        color: 0x0f2d52,
        transparent: true,
        opacity: s.xrayMode ? 0.22 : 0.78,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.65,
        side: THREE.DoubleSide,
        depthWrite: !s.xrayMode,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });

      const faceMatSide = new THREE.MeshPhysicalMaterial({
        color: 0x2563eb,
        transparent: true,
        opacity: s.xrayMode ? 0.17 : 0.68,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 0.75,
        side: THREE.DoubleSide,
        depthWrite: !s.xrayMode,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });

      if (model.isCurved) {
        const radius = s.baseSize / 2;
        const h = s.height;
        const u = s.unfoldProgress;

        if (model.kind === 'cone') {
          if (u < 0.05) {
            const coneGeo = new THREE.ConeGeometry(radius, h, 48, 1, false);
            coneGeo.translate(0, h / 2, 0);
            if (s.xrayMode && s.autoDashedHidden) {
              dynamicGroup.add(createDepthPrepassMesh(coneGeo.clone()));
            }
            const coneMesh = new THREE.Mesh(coneGeo, faceMatSide);
            coneMesh.castShadow = !isSoftwareGl;
            coneMesh.renderOrder = 4;
            dynamicGroup.add(coneMesh);

            // GPU Depth-Buffer Base Circle: front arc solid, back arc automatically dashed!
            dynamicGroup.add(
              createDepthSplitCircle({
                radius,
                center: new THREE.Vector3(0, 0.01, 0),
                plane: 'xz',
                segments: 64,
                options: {
                  visibleColor: 0x0f2d52,
                  hiddenColor: 0x475569,
                  autoDashed: s.autoDashedHidden,
                },
              })
            );
            // Cross-section circle if enabled on cone
            if (s.sectionEnabled) {
              const cutY = Math.max(0.2, Math.min(h - 0.2, s.sectionHeightRatio * h));
              const rCut = radius * (1 - cutY / h);
              if (rCut > 0.08) {
                const disc = new THREE.Mesh(
                  new THREE.CircleGeometry(rCut, 48),
                  new THREE.MeshBasicMaterial({
                    color: 0xf59e0b,
                    transparent: true,
                    opacity: 0.42,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                  })
                );
                disc.rotation.x = -Math.PI / 2;
                disc.position.y = cutY;
                disc.renderOrder = 12;
                dynamicGroup.add(disc);
                dynamicGroup.add(
                  createDepthSplitCircle({
                    radius: rCut,
                    center: new THREE.Vector3(0, cutY, 0),
                    plane: 'xz',
                    segments: 56,
                    options: {
                      visibleColor: 0xb45309,
                      hiddenColor: 0xd97706,
                      autoDashed: s.autoDashedHidden,
                    },
                  })
                );
              }
            }
            dynamicGroup.add(createLineSegmentMesh([0, h, 0], [radius, 0, 0], 0x0f2d52, false));
            dynamicGroup.add(createLineSegmentMesh([0, h, 0], [-radius, 0, 0], 0x0f2d52, false));
          } else {
            // Unfold cone smoothly into a flat circular sector + base disk!
            const slant = Math.hypot(radius, h);
            const sectorAngle = (2 * Math.PI * radius) / slant;
            const diskGeo = new THREE.CircleGeometry(radius, 40);
            diskGeo.rotateX(-Math.PI / 2);
            const diskMesh = new THREE.Mesh(diskGeo, faceMatBase);
            diskMesh.position.set(0, 0.01, 0);
            dynamicGroup.add(diskMesh);

            const sectorGeo = new THREE.CircleGeometry(slant, 48, -sectorAngle / 2, sectorAngle);
            sectorGeo.rotateX(-Math.PI / 2);
            const sectorMesh = new THREE.Mesh(sectorGeo, faceMatSide);
            sectorMesh.position.set(0, 0.015, radius + slant * u * 0.92);
            dynamicGroup.add(sectorMesh);
          }
        } else if (model.kind === 'cylinder') {
          if (u < 0.05) {
            const cylGeo = new THREE.CylinderGeometry(radius, radius, h, 48, 1, false);
            cylGeo.translate(0, h / 2, 0);
            if (s.xrayMode && s.autoDashedHidden) {
              dynamicGroup.add(createDepthPrepassMesh(cylGeo.clone()));
            }
            const cylMesh = new THREE.Mesh(cylGeo, faceMatSide);
            cylMesh.castShadow = !isSoftwareGl;
            cylMesh.renderOrder = 4;
            dynamicGroup.add(cylMesh);

            // Top & bottom base circles with automatic GPU Depth-Buffer solid/dashed split
            dynamicGroup.add(
              createDepthSplitCircle({
                radius,
                center: new THREE.Vector3(0, 0.01, 0),
                plane: 'xz',
                segments: 64,
                options: { visibleColor: 0x0f2d52, hiddenColor: 0x475569, autoDashed: s.autoDashedHidden },
              })
            );
            dynamicGroup.add(
              createDepthSplitCircle({
                radius,
                center: new THREE.Vector3(0, h, 0),
                plane: 'xz',
                segments: 64,
                options: { visibleColor: 0x0f2d52, hiddenColor: 0x475569, autoDashed: s.autoDashedHidden },
              })
            );
            dynamicGroup.add(createLineSegmentMesh([radius, 0, 0], [radius, h, 0], 0x0f2d52, false));
            dynamicGroup.add(createLineSegmentMesh([-radius, 0, 0], [-radius, h, 0], 0x0f2d52, false));
          } else {
            // Unfold cylinder into rectangle (2πr × h) + 2 circular bases
            const circ = 2 * Math.PI * radius;
            const rectGeo = new THREE.PlaneGeometry(circ * (0.4 + 0.6 * u), h);
            rectGeo.rotateX(-Math.PI / 2);
            const rectMesh = new THREE.Mesh(rectGeo, faceMatSide);
            rectMesh.position.set(0, 0.015, 0);
            dynamicGroup.add(rectMesh);

            const topDisk = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), faceMatBase);
            topDisk.rotation.x = -Math.PI / 2;
            topDisk.position.set(0, 0.02, -(h / 2 + radius));
            dynamicGroup.add(topDisk);

            const botDisk = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), faceMatBase);
            botDisk.rotation.x = -Math.PI / 2;
            botDisk.position.set(0, 0.02, h / 2 + radius);
            dynamicGroup.add(botDisk);
          }
        } else {
          // Sphere with GPU Depth-Buffer solid/dashed equator, meridian & section circle
          const sphereR = Math.max(1.2, s.baseSize * 0.52);
          const spGeo = new THREE.SphereGeometry(sphereR, 44, 32);
          if (s.xrayMode && s.autoDashedHidden) {
            const prepassGeo = spGeo.clone();
            prepassGeo.translate(0, sphereR, 0);
            dynamicGroup.add(createDepthPrepassMesh(prepassGeo));
          }
          const spMesh = new THREE.Mesh(spGeo, faceMatSide);
          spMesh.position.y = sphereR;
          spMesh.renderOrder = 4;
          dynamicGroup.add(spMesh);

          // Equator & prime meridian automatically dashed on the occluded hemisphere!
          dynamicGroup.add(
            createDepthSplitCircle({
              radius: sphereR,
              center: new THREE.Vector3(0, sphereR, 0),
              plane: 'xz',
              segments: 72,
              options: { visibleColor: 0x0f2d52, hiddenColor: 0x475569, autoDashed: s.autoDashedHidden },
            })
          );
          dynamicGroup.add(
            createDepthSplitCircle({
              radius: sphereR,
              center: new THREE.Vector3(0, sphereR, 0),
              plane: 'xy',
              segments: 72,
              options: {
                visibleColor: 0x334155,
                hiddenColor: 0x64748b,
                visibleOpacity: 0.55,
                hiddenOpacity: 0.45,
                autoDashed: s.autoDashedHidden,
              },
            })
          );

          if (s.sectionEnabled) {
            const cutY = Math.max(0.15, Math.min(sphereR * 1.85, s.sectionHeightRatio * sphereR * 2));
            const dy = Math.abs(cutY - sphereR);
            const rCut = Math.sqrt(Math.max(0, sphereR * sphereR - dy * dy));
            if (rCut > 0.08) {
              const disc = new THREE.Mesh(
                new THREE.CircleGeometry(rCut, 48),
                new THREE.MeshBasicMaterial({
                  color: 0xf59e0b,
                  transparent: true,
                  opacity: 0.42,
                  side: THREE.DoubleSide,
                  depthWrite: false,
                })
              );
              disc.rotation.x = -Math.PI / 2;
              disc.position.y = cutY;
              disc.renderOrder = 12;
              dynamicGroup.add(disc);
              dynamicGroup.add(
                createDepthSplitCircle({
                  radius: rCut,
                  center: new THREE.Vector3(0, cutY, 0),
                  plane: 'xz',
                  segments: 64,
                  options: {
                    visibleColor: 0xb45309,
                    hiddenColor: 0xd97706,
                    autoDashed: s.autoDashedHidden,
                  },
                })
              );
              // Vertical distance d(O, (P)) segment + right-angle triangle O-I-M
              dynamicGroup.add(
                createLineSegmentMesh([0, sphereR, 0], [0, cutY, 0], 0xc8102e, true, 0.95)
              );
              dynamicGroup.add(
                createLineSegmentMesh([0, cutY, 0], [rCut, cutY, 0], 0xb45309, false, 0.95)
              );
              dynamicGroup.add(
                createLineSegmentMesh([0, sphereR, 0], [rCut, cutY, 0], 0x0f2d52, false, 0.85)
              );
            }
          }
        }
      } else {
        // === POLYHEDRON WITH REAL HINGE-AXIS NET UNFOLDING ===
        const u = Math.max(0, Math.min(1, s.unfoldProgress));

        for (const face of model.faces) {
          const pts = face.vertexIndices.map((vi) => new THREE.Vector3(...model.vertices[vi].pos));
          if (pts.length < 3) continue;

          // Build triangle fan geometry for this face
          const positions: number[] = [];
          for (let i = 1; i < pts.length - 1; i++) {
            positions.push(
              pts[0].x, pts[0].y, pts[0].z,
              pts[i].x, pts[i].y, pts[i].z,
              pts[i + 1].x, pts[i + 1].y, pts[i + 1].z
            );
          }
          const fGeo = new THREE.BufferGeometry();
          fGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          fGeo.computeVertexNormals();

          const mat = face.isBase ? faceMatBase : faceMatSide;
          const faceMesh = new THREE.Mesh(fGeo, mat);

          if (u > 0.01 && !face.isBase) {
            // Find edge on y=0 plane to act as hinge!
            const basePts = pts.filter((p) => Math.abs(p.y) < 0.05);
            if (basePts.length >= 2) {
              const h1 = basePts[0];
              const h2 = basePts[1];
              const hingeDir = _tmpAxis.copy(h2).sub(h1).normalize();
              // Find a non-base vertex to determine fold angle to y=0 outward
              const apex = pts.find((p) => Math.abs(p.y) >= 0.05) || pts[0];
              const toApex = _tmpVecA.copy(apex).sub(h1);
              const proj = hingeDir.clone().multiplyScalar(toApex.dot(hingeDir));
              const perp = toApex.clone().sub(proj);
              const horiz = new THREE.Vector3(perp.x, 0, perp.z);
              const faceAngleFromFlat = Math.atan2(perp.y, horiz.length());
              // Outward rotation flattens face onto y=0 outside base centroid (0,0,0)
              const hingeMid = _tmpVecB.copy(h1).add(h2).multiplyScalar(0.5);
              const outwardDir = _tmpVecC.set(hingeMid.x, 0, hingeMid.z).normalize();
              const desiredTarget = outwardDir.clone();
              const currentNormal = new THREE.Vector3(...face.normal);
              const targetUp = new THREE.Vector3(0, 1, 0);
              const rotAngle = currentNormal.angleTo(targetUp);
              // Determine sign so apex moves outward along outwardDir
              const testQ1 = _tmpQuat.setFromAxisAngle(hingeDir, rotAngle);
              const r1 = perp.clone().applyQuaternion(testQ1);
              const testQ2 = new THREE.Quaternion().setFromAxisAngle(hingeDir, -rotAngle);
              const r2 = perp.clone().applyQuaternion(testQ2);
              const chosenSign = r1.dot(desiredTarget) >= r2.dot(desiredTarget) ? 1 : -1;
              const finalAngle = chosenSign * (Math.PI - faceAngleFromFlat) * u;

              const pivot = new THREE.Group();
              pivot.position.copy(h1);
              faceMesh.position.copy(h1).negate();
              pivot.add(faceMesh);
              // Also add wireframe border on unfolded face
              const borderPts = [...pts, pts[0]].map((p) => p.clone().sub(h1));
              const borderLine = new THREE.Line(
                new THREE.BufferGeometry().setFromPoints(borderPts),
                new THREE.LineBasicMaterial({ color: 0x0f2d52 })
              );
              pivot.add(borderLine);
              pivot.setRotationFromAxisAngle(hingeDir, finalAngle);
              dynamicGroup.add(pivot);
              continue;
            } else {
              // Top face (e.g. cube/prism roof): lift smoothly & fade when unfolding
              faceMesh.position.y = u * 1.4;
            }
          }

          dynamicGroup.add(faceMesh);
          if (u > 0.04) {
            const borderPts = [...pts, pts[0]];
            dynamicGroup.add(
              new THREE.Line(
                new THREE.BufferGeometry().setFromPoints(borderPts),
                new THREE.LineBasicMaterial({ color: 0x0f2d52 })
              )
            );
          }
        }

        // Invisible thicker tubes along edges for easy edge-point picking in Construct mode
        if (u < 0.05 && cbs.interactivePickMode === 'point_on_edge') {
          for (const edge of model.edges) {
            const p1 = new THREE.Vector3(...model.vertices[edge.a].pos);
            const p2 = new THREE.Vector3(...model.vertices[edge.b].pos);
            const dir = p2.clone().sub(p1);
            const len = dir.length();
            const hitCyl = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.14, len, 8),
              new THREE.MeshBasicMaterial({ visible: false })
            );
            hitCyl.position.copy(p1).add(p2).multiplyScalar(0.5);
            hitCyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
            hitCyl.userData = {
              pickType: 'edge',
              edgeIndex: edge.index,
              edgeName: `${edge.labelA}${edge.labelB}`,
              p1: model.vertices[edge.a].pos,
              p2: model.vertices[edge.b].pos,
            };
            dynamicGroup.add(hitCyl);
            ctxObj.pickables.push(hitCyl);
          }
        }
      }

      // === ALTITUDE & RIGHT-ANGLE SYMBOL ===
      if (s.showAltitude && model.altitude && s.unfoldProgress < 0.05) {
        dynamicGroup.add(
          createLineSegmentMesh(model.altitude.from, model.altitude.to, 0xc8102e, true, 0.95)
        );
        // Right angle square at foot of altitude
        dynamicGroup.add(
          createRightAngleMarker(model.altitude.to, [0, 1, 0], [1, 0, 0], 0.34, 0xc8102e)
        );
      }

      // === ANGLE VISUALIZER (LINE-BASE OR DIHEDRAL) ===
      if (s.unfoldProgress < 0.05) {
        if (s.angleVisual === 'line_base' && model.lineBaseAngle) {
          dynamicGroup.add(
            createAngleSectorMesh(
              model.lineBaseAngle.vertex,
              model.lineBaseAngle.p1,
              model.lineBaseAngle.p2,
              0.78,
              0xc8102e
            )
          );
        } else if (s.angleVisual === 'dihedral' && model.dihedralAngle) {
          dynamicGroup.add(
            createAngleSectorMesh(
              model.dihedralAngle.edgeMid,
              model.dihedralAngle.onBase,
              model.dihedralAngle.onFace,
              0.78,
              0xd97706
            )
          );
        }
      }

      // === REAL-TIME CROSS-SECTION SLICER ===
      let sectionRes: CrossSectionResult | null = null;
      if (s.sectionEnabled && !model.isCurved && s.unfoldProgress < 0.05) {
        let planeEq: { normal: Vec3Tuple; d: number } | null = null;
        const anchorPositions: Array<{ label: string; pos: Vec3Tuple }> = [];

        if (s.sectionMode === 'horizontal_slice') {
          const cutY = Math.max(0.2, Math.min(s.height - 0.2, s.sectionHeightRatio * s.height));
          planeEq = { normal: [0, 1, 0], d: -cutY };
        } else {
          const pts: Vec3Tuple[] = [];
          for (const anc of s.sectionAnchors) {
            const pt = interpolateEdgePoint(model, anc.edgeIndex, anc.ratio);
            if (pt) {
              pts.push(pt);
              anchorPositions.push({ label: anc.label, pos: pt });
            }
          }
          if (pts.length === 3) {
            planeEq = planeFromThreePoints(pts[0], pts[1], pts[2]);
          }
        }

        if (planeEq) {
          sectionRes = computePolyhedronCrossSection(model, planeEq.normal, planeEq.d);
          ctxObj.currentSection = sectionRes;

          if (sectionRes && sectionRes.points.length >= 3) {
            const pts3 = sectionRes.points.map((p) => new THREE.Vector3(...p));
            const triPos: number[] = [];
            for (let i = 1; i < pts3.length - 1; i++) {
              triPos.push(
                pts3[0].x, pts3[0].y, pts3[0].z,
                pts3[i].x, pts3[i].y, pts3[i].z,
                pts3[i + 1].x, pts3[i + 1].y, pts3[i + 1].z
              );
            }
            const secGeo = new THREE.BufferGeometry();
            secGeo.setAttribute('position', new THREE.Float32BufferAttribute(triPos, 3));
            secGeo.computeVertexNormals();
            const secMat = new THREE.MeshPhysicalMaterial({
              color: 0xf59e0b,
              emissive: 0xd97706,
              emissiveIntensity: 0.18,
              transparent: true,
              opacity: 0.48,
              roughness: 0.2,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const secMesh = new THREE.Mesh(secGeo, secMat);
            secMesh.renderOrder = 14;
            dynamicGroup.add(secMesh);

            // Bold amber perimeter outline of cross-section
            const loopPts = [...pts3, pts3[0]];
            const outline = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(loopPts),
              new THREE.LineBasicMaterial({ color: 0xb45309, depthTest: false })
            );
            outline.renderOrder = 18;
            dynamicGroup.add(outline);

            // Section vertices dots
            pts3.forEach((pt) => {
              const dot = new THREE.Mesh(
                new THREE.SphereGeometry(0.085, 14, 14),
                new THREE.MeshStandardMaterial({ color: 0xd97706 })
              );
              dot.position.copy(pt);
              dynamicGroup.add(dot);
            });
          }

          // Anchor badges M, N, P
          anchorPositions.forEach((ap) => {
            const mDot = new THREE.Mesh(
              new THREE.SphereGeometry(0.115, 16, 16),
              new THREE.MeshStandardMaterial({ color: 0xc8102e })
            );
            mDot.position.set(ap.pos[0], ap.pos[1], ap.pos[2]);
            dynamicGroup.add(mDot);
            const mLbl = createTextSprite(ap.label, '#C8102E', 'rgba(255,251,235,0.96)', 0.48);
            mLbl.position.set(ap.pos[0], ap.pos[1] + 0.34, ap.pos[2]);
            dynamicGroup.add(mLbl);
          });
        }
      }
      cbs.onCrossSectionComputed?.(sectionRes);

      // === CUSTOM CONSTRUCTED POINTS & SEGMENTS ===
      if (s.unfoldProgress < 0.05) {
        for (const cp of s.customPoints) {
          const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 16, 16),
            new THREE.MeshStandardMaterial({ color: cp.color || '#7C3AED' })
          );
          sphere.position.set(cp.coords[0], cp.coords[1], cp.coords[2]);
          sphere.userData = { pickType: 'vertex', label: cp.label, pos: cp.coords };
          dynamicGroup.add(sphere);
          ctxObj.pickables.push(sphere);

          if (s.showVertexLabels) {
            const lbl = createTextSprite(cp.label, cp.color || '#7C3AED', 'rgba(255,255,255,0.95)', 0.46);
            lbl.position.set(cp.coords[0], cp.coords[1] + 0.34, cp.coords[2]);
            dynamicGroup.add(lbl);
          }
        }

        for (const seg of s.customSegments) {
          const colorInt = new THREE.Color(seg.color || '#7C3AED').getHex();
          dynamicGroup.add(
            createLineSegmentMesh(seg.from, seg.to, colorInt, Boolean(seg.dashed), 0.95)
          );
        }
      }

      // === NAMED VERTEX SPHERES (CLICKABLE) & LABELS ===
      if (s.unfoldProgress < 0.05) {
        for (const v of model.vertices) {
          const isHighlighted =
            cbs.highlightVertexLabel === v.label ||
            cbs.selectedSegmentStart?.label === v.label;
          const vSphere = new THREE.Mesh(
            new THREE.SphereGeometry(isHighlighted ? 0.16 : 0.11, 16, 16),
            new THREE.MeshStandardMaterial({
              color: isHighlighted ? 0x16a34a : v.isAux ? 0xc8102e : 0x0f2d52,
              roughness: 0.28,
              metalness: 0.15,
            })
          );
          vSphere.position.set(v.pos[0], v.pos[1], v.pos[2]);
          vSphere.userData = { pickType: 'vertex', label: v.label, pos: v.pos };
          dynamicGroup.add(vSphere);
          ctxObj.pickables.push(vSphere);

          if (s.showVertexLabels) {
            const offsetY = v.pos[1] > s.height * 0.5 ? 0.38 : -0.32;
            const lbl = createTextSprite(
              v.label,
              isHighlighted ? '#15803D' : v.isAux ? '#C8102E' : '#0F2D52',
              'rgba(255,255,255,0.94)',
              0.48
            );
            lbl.position.set(v.pos[0], v.pos[1] + offsetY, v.pos[2]);
            dynamicGroup.add(lbl);
          }
        }
      }

      refreshEdgeVisibility();
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsMoreFrames = false;
        if (ctxObj.flyTargetPos && ctxObj.flyTargetLook) {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, ctxObj.flyTargetPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, ctxObj.flyTargetPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, ctxObj.flyTargetPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, ctxObj.flyTargetLook.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, ctxObj.flyTargetLook.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, ctxObj.flyTargetLook.z, lambda, dt);
          if (
            camera.position.distanceTo(ctxObj.flyTargetPos) < 0.04 &&
            controls.target.distanceTo(ctxObj.flyTargetLook) < 0.04
          ) {
            camera.position.copy(ctxObj.flyTargetPos);
            controls.target.copy(ctxObj.flyTargetLook);
            ctxObj.flyTargetPos = null;
            ctxObj.flyTargetLook = null;
          } else {
            needsMoreFrames = true;
          }
        }

        const didControlMove = controls.update();
        if (didControlMove && controls.enableDamping) {
          needsMoreFrames = true;
        }
        refreshEdgeVisibility();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || needsMoreFrames)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    ctxObj.requestRender = requestRender;
    ctxObj.rebuildScene = rebuildScene;
    ctxObj.refreshEdgeVisibility = refreshEdgeVisibility;
    sceneCtxRef.current = ctxObj;

    // Cancel camera preset transitions when user grabs canvas
    const onControlStart = () => {
      ctxObj.flyTargetPos = null;
      ctxObj.flyTargetLook = null;
    };
    const onControlChange = () => {
      requestRender();
    };
    const onControlEnd = () => {
      callbacksRef.current.onCameraUserEnd?.(
        [
          Number(camera.position.x.toFixed(2)),
          Number(camera.position.y.toFixed(2)),
          Number(camera.position.z.toFixed(2)),
        ],
        [
          Number(controls.target.x.toFixed(2)),
          Number(controls.target.y.toFixed(2)),
          Number(controls.target.z.toFixed(2)),
        ]
      );
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('end', onControlEnd);

    // Interactive Raycasting (click & hover cursor)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownXY = { x: 0, y: 0 };
    let lastHoverTs = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownXY = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerMove = (ev: PointerEvent) => {
      const mode = callbacksRef.current.interactivePickMode;
      if (mode === 'none') {
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      const now = performance.now();
      if (now - lastHoverTs < 50) return;
      lastHoverTs = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(ctxObj.pickables, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownXY.x, ev.clientY - pointerDownXY.y);
      if (dist > 6) return; // Was an orbit drag, not a click
      const mode = callbacksRef.current.interactivePickMode;
      if (mode === 'none') return;

      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(ctxObj.pickables, false);
      if (hits.length === 0) return;

      const hit = hits[0];
      const ud = hit.object.userData;
      if (ud?.pickType === 'vertex' && (mode === 'vertex' || mode === 'segment')) {
        callbacksRef.current.onVertexClick?.(ud.label, ud.pos);
      } else if (ud?.pickType === 'edge' && mode === 'point_on_edge') {
        const p1 = new THREE.Vector3(...(ud.p1 as Vec3Tuple));
        const p2 = new THREE.Vector3(...(ud.p2 as Vec3Tuple));
        const edgeVec = p2.clone().sub(p1);
        const lenSq = Math.max(1e-6, edgeVec.lengthSq());
        const rawT = hit.point.clone().sub(p1).dot(edgeVec) / lenSq;
        const snappedT = Math.abs(rawT - 0.5) < 0.08 ? 0.5 : Math.max(0.1, Math.min(0.9, Number(rawT.toFixed(2))));
        const exactPt = p1.clone().addScaledVector(edgeVec, snappedT);
        callbacksRef.current.onEdgeClick?.(
          ud.edgeIndex,
          snappedT,
          [Number(exactPt.x.toFixed(2)), Number(exactPt.y.toFixed(2)), Number(exactPt.z.toFixed(2))],
          ud.edgeName
        );
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp layout transitions
    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !mount) return;
      const w = Math.max(260, mount.clientWidth);
      const h = Math.max(240, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(mount);

    rebuildScene();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('end', onControlEnd);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeObject3D(dynamicGroup);
      disposeObject3D(edgesGroup);
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // Rebuild geometry whenever relevant state changes (never tears down WebGL!)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    ctx.rebuildScene();
    ctx.requestRender();
  }, [
    state.activeTab,
    state.solidKind,
    state.baseSize,
    state.height,
    state.unfoldProgress,
    state.xrayMode,
    state.autoDashedHidden,
    state.showAltitude,
    state.showVertexLabels,
    state.angleVisual,
    state.sectionEnabled,
    state.sectionMode,
    state.sectionHeightRatio,
    state.sectionAnchors,
    state.customPoints,
    state.customSegments,
    state.oxyz,
    effectiveSectionEnabled,
    effectiveSectionRatio,
    interactivePickMode,
    selectedSegmentStart,
    highlightVertexLabel,
  ]);

  // Apply remote synced camera position (when student follows teacher in ZPD Classroom)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !state.cameraPosition || !state.cameraTarget) return;
    const targetP = new THREE.Vector3(...state.cameraPosition);
    const targetL = new THREE.Vector3(...state.cameraTarget);
    if (ctx.camera.position.distanceTo(targetP) > 0.15) {
      ctx.flyTargetPos = targetP;
      ctx.flyTargetLook = targetL;
      ctx.requestRender();
    }
  }, [state.cameraPosition, state.cameraTarget]);

  const canShowSectionDock =
    showSectionToggle && state.activeTab !== 'oxyz' && state.unfoldProgress < 0.05;

  return (
    <div
      style={{ height: `${height}px` }}
      className="relative w-full overflow-hidden bg-[#F4F7FB]"
    >
      <div
        ref={containerRef}
        className="tks-interactive-canvas h-full w-full select-none"
        aria-label="Không gian mô phỏng hình học 3D WebGL"
      />
      {canShowSectionDock && (
        <div className="pointer-events-auto absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-xl border border-slate-300 bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 shadow-sm">
          <button
            type="button"
            onClick={() =>
              setLocalSection({
                enabled: !effectiveSectionEnabled,
                ratio: effectiveSectionRatio || 0.5,
              })
            }
            aria-pressed={effectiveSectionEnabled}
            className={`min-h-[30px] rounded-lg px-2.5 py-1 whitespace-nowrap cursor-pointer transition ${
              effectiveSectionEnabled
                ? "bg-amber-600 text-white"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200"
            }`}
          >
            {effectiveSectionEnabled ? "Mặt phẳng cắt: Đang bật" : "Bật mặt phẳng cắt"}
          </button>
          {effectiveSectionEnabled && (
            <label className="flex items-center gap-1.5 font-mono text-[10px] text-slate-700 whitespace-nowrap">
              <span>Cao {(effectiveSectionRatio * 100).toFixed(0)}%</span>
              <input
                type="range"
                min={0.15}
                max={0.85}
                step={0.05}
                value={effectiveSectionRatio}
                onChange={(e) =>
                  setLocalSection({
                    enabled: true,
                    ratio: Number(e.target.value),
                  })
                }
                aria-label="Độ cao mặt phẳng cắt thiết diện"
                className="w-20 accent-amber-600 cursor-pointer"
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
});
