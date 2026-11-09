import { GizmoHelper, Html, Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BarDetail } from '../../api';
import { colorAt, type ColorSpec, type RGB, SUSPECT } from '../../lib/colors';
import { AXIS } from '../../lib/palette';
import { lightMode, rendererName } from '../../lib/gpu';
import {
  buildSlabPositions, CORNER_COLORS, cornerArms, K_COLOR, layerPitchMm, layerY, type ParityOffset, planCorners, stackHeight,
  stackPoints, TRIS_PER_LAYER, VIEW_DIRS,
} from '../../lib/geometry';
import type { Pt } from '../../lib/stats';
import { useUI, type ViewPreset } from '../../store';
import type { LayerYMap } from './LayerProfiles';

interface Props {
  detail: BarDetail;
  colorSpec: ColorSpec;
  exaggeration: number;
  zScale?: number;
  interactive?: boolean;
  onHoverXY?: (xy: [number, number] | null) => void;
  range?: [number, number];
  parity?: ParityOffset | null; // ④ 실제 좌표: each corner's Datum (stagger + camera offset) at true scale
  onYMap?: (m: LayerYMap) => void; // screen y (px) of the first / last layer centre on the stack axis + box
  fitNonce?: number; // bump to re-fit the camera ([맞춤])
  padPx?: [number, number]; // vertical fit margins (top, bottom) in px; default 8 % each
  shown?: boolean[] | null; // parity view (D2 2.8): the layers of the chosen parity; the others are not drawn (their slots stay)
  ghost?: boolean; // [나머지 층 흐리게 겹치기]: the other parity drawn faint instead
  vis?: number[]; // the shown layers' array indices (all when absent)
}

const DIM_TO: RGB = [0.93, 0.94, 0.95];
const DIM = 0.8; // share of the light grey in a dimmed layer

export const FIT_MARGIN = 0.08;
const DIRS: Record<ViewPreset, [number, number, number]> = VIEW_DIRS;

/** Camera fitted to the bar's actual points (every layer corner + design frame, 8 % margin) along the
 * current view direction — orthographic, or perspective in the iso view when enabled; re-fits on
 * preset, panel size, Z scale, XY exaggeration, section mode, projection and [맞춤]. */
function FitRig({ pts, controls, nonce, onYMap, yAxis, padPx }: {
  pts: THREE.Vector3[]; controls: React.RefObject<OrbitControlsImpl | null>; nonce: string;
  onYMap?: (m: LayerYMap) => void; yAxis: [number, number]; padPx?: [number, number];
}) {
  const preset = useUI((s) => s.preset);
  const { camera, size, invalidate } = useThree();
  const lastPreset = useRef<number>(-1);
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera | THREE.PerspectiveCamera;
    const ctl = controls.current;
    const target = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    let dir: THREE.Vector3;
    if (lastPreset.current !== preset.nonce || !ctl) {
      dir = new THREE.Vector3(...DIRS[preset.name]).normalize();
      lastPreset.current = preset.nonce;
    } else {
      dir = cam.position.clone().sub(ctl.target).normalize(); // keep the user's orientation
    }
    cam.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.99) cam.up.set(0, 0, -1);
    if ((cam as THREE.PerspectiveCamera).isPerspectiveCamera) {
      // perspective (iso only): distance from the bounding sphere, symmetric margins
      const pc = cam as THREE.PerspectiveCamera;
      const sphere = new THREE.Sphere();
      new THREE.Box3().setFromPoints(pts).getBoundingSphere(sphere);
      const fovV = THREE.MathUtils.degToRad(pc.fov);
      const fovH = 2 * Math.atan(Math.tan(fovV / 2) * (size.width / size.height));
      const dist = (sphere.radius * (1 + FIT_MARGIN)) / Math.sin(Math.min(fovV, fovH) / 2);
      pc.position.copy(sphere.center).addScaledVector(dir, dist);
      pc.up.copy(cam.up);
      pc.lookAt(sphere.center);
      pc.near = Math.max(0.01, dist - sphere.radius * 3); pc.far = dist + sphere.radius * 3;
      pc.updateProjectionMatrix();
      if (ctl) { ctl.target.copy(sphere.center); ctl.update(); }
      return;
    }
    cam.position.copy(target).addScaledVector(dir, 200);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    // extents of the actual points in camera space
    const inv = cam.matrixWorldInverse;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const q of pts) {
      const p = q.clone().applyMatrix4(inv);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    // centre the projected box
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const shift = right.multiplyScalar((x0 + x1) / 2).add(up.multiplyScalar((y0 + y1) / 2));
    target.add(shift);
    cam.position.add(shift);
    const oc = cam as THREE.OrthographicCamera;
    const [top, bottom] = padPx ?? [size.height * FIT_MARGIN, size.height * FIT_MARGIN];
    oc.zoom = Math.min(size.width / ((x1 - x0) * (1 + 2 * FIT_MARGIN)), Math.max(10, size.height - top - bottom) / (y1 - y0));
    // asymmetric margins: centre the box in the band [top, height − bottom]
    const lift = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar((top - bottom) / 2 / oc.zoom);
    target.add(lift);
    cam.position.add(lift);
    cam.updateProjectionMatrix();
    if (ctl) { ctl.target.copy(target); ctl.update(); }
    invalidate(); // demand frameloop: draw the fitted view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, size.width, size.height, nonce, camera, controls, padPx?.[0], padPx?.[1]]);

  // publish the layer → screen-y mapping of the stack axis (x = z = 0) for the profile columns
  const last = useRef<LayerYMap>({ y1: NaN, yN: NaN });
  const timer = useRef(0);
  const sent = useRef(NaN); // NaN until the first mapping went out (that one at once)
  useFrame(() => {
    if (!onYMap) return;
    const proj = (y: number) => ((1 - new THREE.Vector3(0, y, 0).project(camera).y) / 2) * size.height;
    let top = Infinity, bottom = -Infinity;
    for (const q of pts) {
      const sy = ((1 - q.clone().project(camera).y) / 2) * size.height;
      top = Math.min(top, sy); bottom = Math.max(bottom, sy);
    }
    const m = { y1: proj(yAxis[0]), yN: proj(yAxis[1]), boxTop: top, boxBottom: bottom };
    if (!Number.isFinite(last.current.y1) || Math.abs(m.y1 - last.current.y1) > 0.5 || Math.abs(m.yN - last.current.yN) > 0.5) {
      last.current = m;
      // the profile columns re-align once the camera has stopped (a React update per rotation frame
      // re-rendered the whole ④ screen)
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => onYMap(last.current), Number.isFinite(sent.current) ? SETTLE_MS : 0);
      sent.current = 1;
    }
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return null;
}

const SETTLE_MS = 150;

/** While the camera is being turned: no hover (each hover re-rendered the ④ screen and rebuilt the 3D
 *  lines — their shaders recompiled every mouse move under a software renderer); light mode (lib/gpu)
 *  also halves the resolution until the camera stops. */
const drag = { on: false };

function DragWatch({ controls, light, onHoverXY }: {
  controls: React.RefObject<OrbitControlsImpl | null>; light: boolean; onHoverXY?: (xy: [number, number] | null) => void;
}) {
  const setDpr = useThree((s) => s.setDpr);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const ctl = controls.current;
    if (!ctl) return;
    const down = () => {
      drag.on = true;
      if (useUI.getState().hoverLayer != null) useUI.getState().set({ hoverLayer: null });
      onHoverXY?.(null);
      if (light) { setDpr(0.5); invalidate(); }
    };
    const up = () => { drag.on = false; if (light) { setDpr(1); invalidate(); } };
    ctl.addEventListener('start', down);
    ctl.addEventListener('end', up);
    return () => { ctl.removeEventListener('start', down); ctl.removeEventListener('end', up); };
  });
  return null;
}

/** frameloop="demand": a frame after every React render of the scene and on the store values the scene
 *  reads inside useFrame (animation head, section, k, range); the player keeps frames coming. */
function Kick() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { invalidate(); });
  useEffect(() => useUI.subscribe((s, p) => {
    if (s.playLayer !== p.playLayer || s.playing !== p.playing || s.sectionMode !== p.sectionMode || s.selectedLayer !== p.selectedLayer
      || s.layerRange !== p.layerRange || s.hoverLayer !== p.hoverLayer) invalidate();
  }), [invalidate]);
  return null;
}

/** Advances the animation head; mesh drawRange is driven from the store without React re-render. */
function Player({ n, vis }: { n: number; vis?: number[] }) {
  const acc = useRef(0);
  const invalidate = useThree((st) => st.invalidate);
  useFrame((_, dt) => {
    const s = useUI.getState();
    if (!s.playing) return;
    invalidate(); // demand frameloop: keep frames coming while playing
    const order = vis && vis.length ? vis : null; // parity view: only the shown layers, layers/s counts them
    const last = order ? order[order.length - 1] : n - 1;
    const head = s.playLayer ?? (order ? order[0] : 0);
    acc.current += dt * s.playSpeed;
    const step = Math.floor(acc.current);
    if (step < 1) return;
    acc.current -= step;
    let next: number;
    if (order) {
      let j = order.indexOf(head);
      if (j < 0) j = order.findIndex((i) => i > head) - 1;
      next = order[Math.min(order.length - 1, Math.max(0, j) + step)];
    } else next = Math.min(n - 1, head + step);
    s.set({ playLayer: next, playing: next < last });
  });
  return null;
}

/** Design frame (dashed) at true positions, full stack height. */
const Ghost = memo(function Ghost({ arms, H }: { arms: Pt[]; H: number }) {
  const ring = (y: number): [number, number, number][] => [...arms, arms[0]].map(([x, z]) => [x / 1000, y, -z / 1000]);
  const edges: [number, number, number][][] = [ring(0), ring(H)];
  for (const [x, z] of arms) edges.push([[x / 1000, 0, -z / 1000], [x / 1000, H, -z / 1000]]);
  return (
    <group>
      {edges.map((pts, i) => (
        <Line key={i} points={pts} color="#9AA3AF" lineWidth={1} dashed dashSize={0.4} gapSize={0.3} transparent opacity={0.8} />
      ))}
    </group>
  );
});

const Columns = memo(function Columns({ detail, plan, lo, hi, h, shown }: { detail: BarDetail; plan: Pt[][]; lo: number; hi: number; h: number; shown?: boolean[] | null }) {
  const L = detail.layers;
  const pts = useMemo(() => {
    const out: [number, number, number][][] = [[], [], [], []];
    const stride = Math.max(1, Math.floor((hi - lo + 1) / 300));
    for (let k = lo; k <= hi; k += stride) {
      if (shown && !shown[k]) continue; // corner columns through the shown layers
      const y = layerY(L, k, h) + h * 0.8;
      for (let i = 0; i < 4; i++) out[i].push([plan[k][i][0] / 1000, y, -plan[k][i][1] / 1000]);
    }
    return out;
  }, [L, plan, lo, hi, h, shown]);
  return (
    <group>
      {pts.map((p, i) => (p.length > 1 ? <Line key={i} points={p} color={CORNER_COLORS[i]} lineWidth={1.6} /> : null))}
    </group>
  );
});

function LayerRing({ detail, plan, k, color, h, width = 3 }: { detail: BarDetail; plan: Pt[][]; k: number; color: string; h: number; width?: number }) {
  const y = layerY(detail.layers, k, h) + h * 0.4;
  const pts = [0, 1, 2, 3, 0].map((i) => [plan[k][i][0] / 1000, y, -plan[k][i][1] / 1000] as [number, number, number]);
  // drawn over the slabs (an edge-on ring would hide inside its own layer in front / side views)
  return <Line points={pts} color={color} lineWidth={width} depthTest={false} renderOrder={10} />;
}

function Stack({ detail, colorSpec, interactive, onHoverXY, range, plan, h, shown, ghost }: Props & { plan: Pt[][]; h: number }) {
  const L = detail.layers;
  const n = L.layer_idx.length;
  const layerRange = useUI((s) => s.layerRange);
  const sectionMode = useUI((s) => s.sectionMode);
  const hover = useUI((s) => s.hoverLayer);
  const selected = useUI((s) => s.selectedLayer);
  const set = useUI((s) => s.set);
  // drawn layers: section → 1…k, full → all, range → [lo, hi]
  const [lo, hi] = range ?? (sectionMode === 'range' ? [Math.max(0, layerRange[0]), Math.min(n - 1, layerRange[1])]
    : sectionMode === 'section' && selected != null && selected < n ? [0, selected] : [0, n - 1]);

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 108), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 108), 3));
    return g;
  }, [n]);
  useEffect(() => () => geom.dispose(), [geom]);

  useLayoutEffect(() => {
    const attr = geom.getAttribute('position') as THREE.BufferAttribute;
    const pos = buildSlabPositions(L, plan, h, attr.array as Float32Array);
    // parity view: a hidden layer collapses to a point — not drawn, never hit; its slot (height) stays empty
    if (shown && !ghost) for (let k = 0; k < n; k++) if (!shown[k]) pos.fill(0, k * 108, (k + 1) * 108);
    attr.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    geom.computeBoundingBox();
  }, [geom, L, plan, h, shown, ghost, n]);

  useLayoutEffect(() => {
    const attr = geom.getAttribute('color') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let k = 0; k < n; k++) {
      // GRADE / 마진율: the layer's own colour (grey = 값 없음); otherwise suspect layers are grey
      let c = colorSpec.quality ? colorSpec.quality.rgb[k] : L.outlier_corner[k] >= 0 ? SUSPECT : colorAt(colorSpec, colorSpec.values[k]);
      if (shown && !shown[k]) c = c.map((x, i) => x + (DIM_TO[i] - x) * DIM) as RGB; // ghost: faint
      for (let v = 0; v < 36; v++) arr.set(c, (k * 36 + v) * 3);
    }
    attr.needsUpdate = true;
  }, [geom, L, colorSpec, n, shown]);

  // drawRange: section ∩ animation head (read every frame to avoid re-render)
  useFrame(() => {
    const head = range ? null : useUI.getState().playLayer;
    const top = head == null ? hi : Math.min(hi, head);
    geom.setDrawRange(lo * 36, Math.max(0, top - lo + 1) * 36);
  });

  const toLayer = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.faceIndex == null ? null : Math.floor(e.faceIndex / TRIS_PER_LAYER));

  return (
    <group>
      <mesh
        geometry={geom}
        onPointerMove={interactive ? (e) => {
          e.stopPropagation();
          if (drag.on) return; // turning the camera: no hover
          const k = toLayer(e);
          if (k != null && k !== useUI.getState().hoverLayer) set({ hoverLayer: k });
          onHoverXY?.([e.nativeEvent.offsetX, e.nativeEvent.offsetY]);
        } : undefined}
        onPointerOut={interactive ? () => { set({ hoverLayer: null }); onHoverXY?.(null); } : undefined}
        onClick={interactive ? (e) => { e.stopPropagation(); const k = toLayer(e); if (k != null) set({ selectedLayer: k }); } : undefined /* a faint (ghost) layer snaps to the nearest shown one (BarView) */}
      >
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.85} metalness={0} flatShading />
      </mesh>
      <Columns detail={detail} plan={plan} lo={lo} hi={hi} h={h} shown={shown} />
      {interactive && hover != null && hover <= n - 1 && <LayerRing detail={detail} plan={plan} k={hover} color="#1C1F24" h={h} width={2} />}
      {interactive && selected != null && selected <= n - 1 && <LayerRing detail={detail} plan={plan} k={selected} color={K_COLOR} h={h} width={4} />}
    </group>
  );
}

// Scene axes: x = MD, y = height (layers), z = −CD. The direction marks are 3D objects (shaft +
// cone + label at the tip), so they turn with the camera; no screen-fixed glyph arrows.
const AXIS_COLOR = { md: AXIS.md, cd: AXIS.cd, z: AXIS.z }; // lib/palette (the same on the profiles and the layer detail)
const UP = new THREE.Vector3(0, 1, 0);

function Arrow({ from, dir, len, color, label, testId }: {
  from: THREE.Vector3; dir: THREE.Vector3; len: number; color: string; label: string; testId?: string;
}) {
  const head = Math.max(len * 0.12, 0.25);
  const tip = from.clone().addScaledVector(dir, len);
  const base = from.clone().addScaledVector(dir, len - head);
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(UP, dir), [dir]);
  const cone = base.clone().addScaledVector(dir, head / 2);
  return (
    <group>
      {/* drawn over the stack (the bar never hides its own direction marks) */}
      <Line points={[from.toArray(), base.toArray()]} color={color} lineWidth={2.5} depthTest={false} renderOrder={10} />
      <mesh position={cone} quaternion={q} renderOrder={10}>
        <coneGeometry args={[head * 0.38, head, 18]} />
        <meshBasicMaterial color={color} depthTest={false} />
      </mesh>
      <Html position={tip.clone().addScaledVector(dir, head * 0.9).toArray()} center
        style={{ fontSize: 12, fontWeight: 700, color, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
        <span data-testid={testId}>{label}</span>
      </Html>
    </group>
  );
}

const Axes = memo(function Axes({ ext }: { ext: [number, number] }) {
  const [x, z] = [ext[0] + 1.2, ext[1] + 1.2];
  // origin = the stack's bottom corner on the −MD / −CD side (scene z = −CD): inside the fitted view in
  // every preset; MD runs along +x, CD along −z
  const o = useMemo(() => new THREE.Vector3(-ext[0], 0, ext[1]), [ext]);
  const md = useMemo(() => new THREE.Vector3(1, 0, 0), []);
  const cd = useMemo(() => new THREE.Vector3(0, 0, -1), []);
  return (
    <group>
      <Line points={[[-x, 0, z], [x, 0, z]]} color="#B8BEC7" lineWidth={1} />
      <Line points={[[-x, 0, z], [-x, 0, -z]]} color="#B8BEC7" lineWidth={1} />
      <Arrow from={o} dir={md} len={Math.max(2 * ext[0] * 0.5, 1)} color={AXIS_COLOR.md} label="MD" testId="axis-md" />
      <Arrow from={o} dir={cd} len={Math.max(2 * ext[1] * 0.5, 1)} color={AXIS_COLOR.cd} label="CD" testId="axis-cd" />
      <AxisProbe o={o} md={md} cd={cd} />
    </group>
  );
});

/** Test hook: screen positions of the axis origin and unit steps along MD / CD / Z (window.__r2rAxes). */
function AxisProbe({ o, md, cd }: { o: THREE.Vector3; md: THREE.Vector3; cd: THREE.Vector3 }) {
  const { camera, size } = useThree();
  useFrame(() => {
    const px = (v: THREE.Vector3) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * size.width, (1 - p.y) / 2 * size.height]; };
    (window as unknown as { __r2rAxes?: unknown }).__r2rAxes = {
      o: px(o), md: px(o.clone().add(md)), cd: px(o.clone().add(cd)), z: px(o.clone().add(UP)),
    };
  });
  return null;
}

function textSprite(text: string, color: string): THREE.SpriteMaterial {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.font = 'bold 40px sans-serif';
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 34);
  }
  return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false });
}

/** Corner orientation mark (follows the camera like the scene): MD, CD and 층 (height) axes. No
 *  downloaded fonts — canvas labels (the work network may be offline). */
const OrientationGizmo = memo(function OrientationGizmo() {
  const axes = useMemo(() => ([
    { dir: new THREE.Vector3(1, 0, 0), color: AXIS_COLOR.md, label: 'MD' },
    { dir: new THREE.Vector3(0, 0, -1), color: AXIS_COLOR.cd, label: 'CD' },
    { dir: new THREE.Vector3(0, 1, 0), color: AXIS_COLOR.z, label: '층' },
  ].map((a) => ({ ...a, sprite: textSprite(a.label, a.color) }))), []);
  return (
    <GizmoHelper alignment="bottom-right" margin={[56, 56]}>
      <group scale={34}>
        {axes.map((a) => (
          <group key={a.label}>
            <Line points={[[0, 0, 0], a.dir.toArray()]} color={a.color} lineWidth={3} />
            <sprite material={a.sprite} position={a.dir.clone().multiplyScalar(1.35).toArray()} scale={[0.8, 0.4, 1]} />
          </group>
        ))}
      </group>
    </GizmoHelper>
  );
});

export default function Bar3D(props: Props & { mini?: boolean }) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { detail, exaggeration, zScale = 1, parity = null } = props;
  const L = detail.layers;
  const n = L.layer_idx.length;
  const arms = useMemo(() => cornerArms(detail.nominal), [detail.nominal]);
  const plan = useMemo(() => planCorners(L, arms, exaggeration, parity), [L, arms, exaggeration, parity]);
  const h = layerPitchMm(L, detail.nominal, zScale);
  const H = stackHeight(L, h);
  const sectionMode = useUI((s) => s.sectionMode);
  const preset = useUI((s) => s.preset.name);
  const persp = useUI((s) => s.perspective) && preset === 'iso'; // front / side / top stay orthographic
  // fit set: every layer's corners (bottom + top of the slab) ∪ the design frame — the same points as fitExaggeration
  const pts = useMemo(() => stackPoints(L, arms, exaggeration, h, parity).map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    [L, arms, exaggeration, h, parity]);
  const ext = useMemo(() => {
    let mx = 0, mz = 0;
    for (const p of pts) { mx = Math.max(mx, Math.abs(p.x)); mz = Math.max(mz, Math.abs(p.z)); }
    return [mx, mz] as [number, number];
  }, [pts]);
  const nonce = `${zScale}|${exaggeration}|${parity ? 'abs' : 'rel'}|${sectionMode}|${props.fitNonce ?? 0}|${detail.uid}|${persp}`;
  const yAxis: [number, number] = [layerY(L, 0, h) + h * 0.4, layerY(L, n - 1, h) + h * 0.4];
  const light = lightMode(useUI((s) => s.gfx), rendererName()); // lib/gpu: software renderer → light
  return (
    <Canvas key={light ? 'lite' : 'hq'} data-testid="bar-canvas" data-projection={persp ? 'perspective' : 'orthographic'}
      data-gfx={light ? 'lite' : 'hq'} dpr={light ? 1 : [1, 2]} gl={{ antialias: !light }} frameloop="demand">
      {persp
        ? <PerspectiveCamera key="cam-p" makeDefault fov={35} position={[30, 24, 34]} near={0.1} far={2000} />
        : <OrthographicCamera key="cam-o" makeDefault zoom={20} position={[30, 24, 34]} near={-1000} far={1000} />}
      <ambientLight intensity={0.75} />
      <directionalLight position={[20, 30, 15]} intensity={0.9} />
      <directionalLight position={[-15, 10, -20]} intensity={0.35} />
      <Stack {...props} plan={plan} h={h} />
      <Ghost arms={arms} H={H} />
      {!props.mini && <Axes ext={ext} />}
      {!props.mini && <OrientationGizmo />}
      <OrbitControls key={persp ? 'ctl-p' : 'ctl-o'} ref={controls} enableDamping={!props.mini} makeDefault />
      <FitRig key={persp ? 'fp' : 'fo'} pts={pts} controls={controls} nonce={nonce} onYMap={props.onYMap} yAxis={yAxis} padPx={props.padPx} />
      {!props.mini && <Player n={n} vis={props.shown ? props.vis : undefined} />}
      <DragWatch controls={controls} light={light} onHoverXY={props.onHoverXY} />
      <Kick />
    </Canvas>
  );
}
