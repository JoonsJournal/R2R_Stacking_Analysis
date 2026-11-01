import { Html, Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BarDetail } from '../../api';
import { colorAt, type ColorSpec, SUSPECT } from '../../lib/colors';
import {
  buildSlabPositions, CORNER_COLORS, cornerArms, K_COLOR, layerPitchMm, layerY, planCorners, stackHeight, stackPoints,
  TRIS_PER_LAYER, VIEW_DIRS,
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
  stagger?: boolean; // design odd/even offset drawn at true scale
  onYMap?: (m: LayerYMap) => void; // screen y (px) of the first / last layer centre on the stack axis + box
  fitNonce?: number; // bump to re-fit the camera ([맞춤])
  padPx?: [number, number]; // vertical fit margins (top, bottom) in px; default 8 % each
}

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
  const { camera, size } = useThree();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, size.width, size.height, nonce, camera, controls, padPx?.[0], padPx?.[1]]);

  // publish the layer → screen-y mapping of the stack axis (x = z = 0) for the profile columns
  const last = useRef<LayerYMap>({ y1: NaN, yN: NaN });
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
      onYMap(m);
    }
  });
  return null;
}

/** Advances the animation head; mesh drawRange is driven from the store without React re-render. */
function Player({ n }: { n: number }) {
  const acc = useRef(0);
  useFrame((_, dt) => {
    const s = useUI.getState();
    if (!s.playing) return;
    const head = s.playLayer ?? 0;
    acc.current += dt * s.playSpeed;
    const step = Math.floor(acc.current);
    if (step < 1) return;
    acc.current -= step;
    const next = Math.min(n - 1, head + step);
    s.set({ playLayer: next, playing: next < n - 1 });
  });
  return null;
}

/** Design frame (dashed) at true positions, full stack height. */
function Ghost({ arms, H }: { arms: Pt[]; H: number }) {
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
}

function Columns({ detail, plan, lo, hi, h }: { detail: BarDetail; plan: Pt[][]; lo: number; hi: number; h: number }) {
  const L = detail.layers;
  const pts = useMemo(() => {
    const out: [number, number, number][][] = [[], [], [], []];
    const stride = Math.max(1, Math.floor((hi - lo + 1) / 300));
    for (let k = lo; k <= hi; k += stride) {
      const y = layerY(L, k, h) + h * 0.8;
      for (let i = 0; i < 4; i++) out[i].push([plan[k][i][0] / 1000, y, -plan[k][i][1] / 1000]);
    }
    return out;
  }, [L, plan, lo, hi, h]);
  return (
    <group>
      {pts.map((p, i) => (p.length > 1 ? <Line key={i} points={p} color={CORNER_COLORS[i]} lineWidth={1.6} /> : null))}
    </group>
  );
}

function LayerRing({ detail, plan, k, color, h, width = 3 }: { detail: BarDetail; plan: Pt[][]; k: number; color: string; h: number; width?: number }) {
  const y = layerY(detail.layers, k, h) + h * 0.4;
  const pts = [0, 1, 2, 3, 0].map((i) => [plan[k][i][0] / 1000, y, -plan[k][i][1] / 1000] as [number, number, number]);
  // drawn over the slabs (an edge-on ring would hide inside its own layer in front / side views)
  return <Line points={pts} color={color} lineWidth={width} depthTest={false} renderOrder={10} />;
}

function Stack({ detail, colorSpec, interactive, onHoverXY, range, plan, h }: Props & { plan: Pt[][]; h: number }) {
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
    buildSlabPositions(L, plan, h, attr.array as Float32Array);
    attr.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    geom.computeBoundingBox();
  }, [geom, L, plan, h]);

  useLayoutEffect(() => {
    const attr = geom.getAttribute('color') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const c = L.outlier_corner[k] >= 0 ? SUSPECT : colorAt(colorSpec, colorSpec.values[k]);
      for (let v = 0; v < 36; v++) arr.set(c, (k * 36 + v) * 3);
    }
    attr.needsUpdate = true;
  }, [geom, L, colorSpec, n]);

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
          const k = toLayer(e);
          if (k != null && k !== useUI.getState().hoverLayer) set({ hoverLayer: k });
          onHoverXY?.([e.nativeEvent.offsetX, e.nativeEvent.offsetY]);
        } : undefined}
        onPointerOut={interactive ? () => { set({ hoverLayer: null }); onHoverXY?.(null); } : undefined}
        onClick={interactive ? (e) => { e.stopPropagation(); const k = toLayer(e); if (k != null) set({ selectedLayer: k }); } : undefined}
      >
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.85} metalness={0} flatShading />
      </mesh>
      <Columns detail={detail} plan={plan} lo={lo} hi={hi} h={h} />
      {interactive && hover != null && hover <= n - 1 && <LayerRing detail={detail} plan={plan} k={hover} color="#1C1F24" h={h} width={2} />}
      {interactive && selected != null && selected <= n - 1 && <LayerRing detail={detail} plan={plan} k={selected} color={K_COLOR} h={h} width={4} />}
    </group>
  );
}

function Axes({ ext }: { ext: [number, number] }) {
  const [x, z] = [ext[0] + 1.2, ext[1] + 1.2];
  return (
    <group>
      <Line points={[[-x, 0, z], [x, 0, z]]} color="#5B6470" lineWidth={1} />
      <Line points={[[x, 0, z], [x, 0, -z]]} color="#5B6470" lineWidth={1} />
      <Html position={[0, 0, z + 0.8]} center style={{ fontSize: 11, color: '#5B6470', whiteSpace: 'nowrap', pointerEvents: 'none' }}>MD →</Html>
      <Html position={[x + 0.8, 0, 0]} center style={{ fontSize: 11, color: '#5B6470', whiteSpace: 'nowrap', pointerEvents: 'none' }}>CD ↑</Html>
    </group>
  );
}

export default function Bar3D(props: Props & { mini?: boolean }) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { detail, exaggeration, zScale = 1, stagger } = props;
  const L = detail.layers;
  const n = L.layer_idx.length;
  const po = detail.nominal.parity_offset_um;
  const arms = useMemo(() => cornerArms(detail.nominal), [detail.nominal]);
  const plan = useMemo(() => planCorners(L, arms, exaggeration, stagger ? po : null), [L, arms, exaggeration, stagger, po]);
  const h = layerPitchMm(L, detail.nominal, zScale);
  const H = stackHeight(L, h);
  const sectionMode = useUI((s) => s.sectionMode);
  const preset = useUI((s) => s.preset.name);
  const persp = useUI((s) => s.perspective) && preset === 'iso'; // front / side / top stay orthographic
  // fit set: every layer's corners (bottom + top of the slab) ∪ the design frame — the same points as fitExaggeration
  const pts = useMemo(() => stackPoints(L, arms, exaggeration, h, stagger ? po : null).map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    [L, arms, exaggeration, h, stagger, po]);
  const ext = useMemo(() => {
    let mx = 0, mz = 0;
    for (const p of pts) { mx = Math.max(mx, Math.abs(p.x)); mz = Math.max(mz, Math.abs(p.z)); }
    return [mx, mz] as [number, number];
  }, [pts]);
  const nonce = `${zScale}|${exaggeration}|${stagger}|${sectionMode}|${props.fitNonce ?? 0}|${detail.uid}|${persp}`;
  const yAxis: [number, number] = [layerY(L, 0, h) + h * 0.4, layerY(L, n - 1, h) + h * 0.4];
  return (
    <Canvas data-testid="bar-canvas" data-projection={persp ? 'perspective' : 'orthographic'} dpr={[1, 2]} frameloop={props.mini ? 'demand' : 'always'}>
      {persp
        ? <PerspectiveCamera key="p" makeDefault fov={35} position={[30, 24, 34]} near={0.1} far={2000} />
        : <OrthographicCamera key="o" makeDefault zoom={20} position={[30, 24, 34]} near={-1000} far={1000} />}
      <ambientLight intensity={0.75} />
      <directionalLight position={[20, 30, 15]} intensity={0.9} />
      <directionalLight position={[-15, 10, -20]} intensity={0.35} />
      <Stack {...props} plan={plan} h={h} />
      <Ghost arms={arms} H={H} />
      {!props.mini && <Axes ext={ext} />}
      <OrbitControls key={persp ? 'p' : 'o'} ref={controls} enableDamping={!props.mini} makeDefault />
      <FitRig key={persp ? 'fp' : 'fo'} pts={pts} controls={controls} nonce={nonce} onYMap={props.onYMap} yAxis={yAxis} padPx={props.padPx} />
      {!props.mini && <Player n={n} />}
    </Canvas>
  );
}
