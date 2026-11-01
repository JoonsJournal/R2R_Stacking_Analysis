import { Html, Line, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BarDetail } from '../../api';
import { colorAt, type ColorSpec, SUSPECT } from '../../lib/colors';
import {
  BAR_HEIGHT_MM, buildSlabPositions, CORNER_COLORS, cornerArms, layerPitchMm, layerY, planCorners, TRIS_PER_LAYER,
} from '../../lib/geometry';
import type { Pt } from '../../lib/stats';
import { useUI, type ViewPreset } from '../../store';

interface Props {
  detail: BarDetail;
  colorSpec: ColorSpec;
  exaggeration: number;
  interactive?: boolean;
  onHoverXY?: (xy: [number, number] | null) => void;
  range?: [number, number];
  stagger?: boolean; // design odd/even offset drawn at true scale
}

const CENTER = new THREE.Vector3(0, BAR_HEIGHT_MM / 2, 0);
const PRESETS: Record<ViewPreset, [number, number, number]> = {
  front: [0, BAR_HEIGHT_MM / 2, 46],
  side: [46, BAR_HEIGHT_MM / 2, 0],
  top: [0, 52, 0.001],
  iso: [30, 24, 34],
};

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const preset = useUI((s) => s.preset);
  const { camera } = useThree();
  useEffect(() => {
    const [x, y, z] = PRESETS[preset.name];
    camera.position.set(x, y, z);
    camera.up.set(0, 1, 0);
    if (preset.name === 'top') camera.up.set(0, 0, -1);
    camera.lookAt(CENTER);
    controls.current?.target.copy(CENTER);
    controls.current?.update();
  }, [preset, camera, controls]);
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

function Ghost({ a, b }: { a: number; b: number }) {
  const x = a / 1000, z = b / 1000, H = BAR_HEIGHT_MM;
  const edges: [number, number, number][][] = [];
  const ring = (y: number): [number, number, number][] => [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], [-x, y, -z]];
  edges.push(ring(0), ring(H));
  for (const [px, pz] of [[-x, -z], [x, -z], [x, z], [-x, z]]) edges.push([[px, 0, pz], [px, H, pz]]);
  return (
    <group>
      {edges.map((pts, i) => (
        <Line key={i} points={pts} color="#9AA3AF" lineWidth={1} dashed dashSize={0.4} gapSize={0.3} transparent opacity={0.8} />
      ))}
    </group>
  );
}

function Columns({ detail, plan, lo, hi }: { detail: BarDetail; plan: Pt[][]; lo: number; hi: number }) {
  const L = detail.layers;
  const h = layerPitchMm(L);
  const pts = useMemo(() => {
    const out: [number, number, number][][] = [[], [], [], []];
    const stride = Math.max(1, Math.floor((hi - lo + 1) / 300));
    for (let k = lo; k <= hi; k += stride) {
      const y = layerY(L, k) + h * 0.8;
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

function LayerRing({ detail, plan, k, color }: { detail: BarDetail; plan: Pt[][]; k: number; color: string }) {
  const y = layerY(detail.layers, k) + layerPitchMm(detail.layers) * 0.9;
  const pts = [0, 1, 2, 3, 0].map((i) => [plan[k][i][0] / 1000, y, -plan[k][i][1] / 1000] as [number, number, number]);
  return <Line points={pts} color={color} lineWidth={3} />;
}

function Stack({ detail, colorSpec, exaggeration, interactive, onHoverXY, range, stagger }: Props) {
  const L = detail.layers;
  const n = L.layer_idx.length;
  const { a_um: a, b_um: b, parity_offset_um: po } = detail.nominal;
  const arms = useMemo(() => cornerArms(detail.nominal), [detail.nominal]);
  const plan = useMemo(() => planCorners(L, arms, exaggeration, stagger ? po : null), [L, arms, exaggeration, stagger, po]);
  const meshRef = useRef<THREE.Mesh>(null);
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
    buildSlabPositions(L, plan, attr.array as Float32Array);
    attr.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    geom.computeBoundingBox();
  }, [geom, L, plan]);

  useLayoutEffect(() => {
    const attr = geom.getAttribute('color') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const c = L.outlier_corner[k] >= 0 ? SUSPECT : colorAt(colorSpec, colorSpec.values[k]);
      for (let v = 0; v < 36; v++) arr.set(c, (k * 36 + v) * 3);
    }
    attr.needsUpdate = true;
  }, [geom, L, colorSpec, n]);

  // drawRange: section slider ∩ animation head (read every frame to avoid re-render)
  useFrame(() => {
    const head = range ? null : useUI.getState().playLayer;
    const top = head == null ? hi : Math.min(hi, head);
    geom.setDrawRange(lo * 36, Math.max(0, top - lo + 1) * 36);
  });

  const toLayer = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.faceIndex == null ? null : Math.floor(e.faceIndex / TRIS_PER_LAYER));

  return (
    <group>
      <mesh
        ref={meshRef}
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
      <Ghost a={a} b={b} />
      <Columns detail={detail} plan={plan} lo={lo} hi={hi} />
      {interactive && hover != null && hover <= n - 1 && <LayerRing detail={detail} plan={plan} k={hover} color="#1C1F24" />}
      {interactive && selected != null && selected <= n - 1 && <LayerRing detail={detail} plan={plan} k={selected} color="#1F5FBF" />}
    </group>
  );
}

function Axes({ a, b }: { a: number; b: number }) {
  const x = a / 1000 + 1.5, z = b / 1000 + 1.5;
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
  const n = props.detail.layers.layer_idx.length;
  return (
    <Canvas camera={{ position: PRESETS.iso, fov: 35, near: 0.1, far: 500 }} dpr={[1, 2]} frameloop={props.mini ? 'demand' : 'always'}>
      <ambientLight intensity={0.75} />
      <directionalLight position={[20, 30, 15]} intensity={0.9} />
      <directionalLight position={[-15, 10, -20]} intensity={0.35} />
      <Stack {...props} />
      {!props.mini && <Axes a={props.detail.nominal.a_um} b={props.detail.nominal.b_um} />}
      <OrbitControls ref={controls} target={CENTER} enableDamping={!props.mini} makeDefault />
      {!props.mini && <CameraRig controls={controls} />}
      {!props.mini && <Player n={n} />}
    </Canvas>
  );
}
