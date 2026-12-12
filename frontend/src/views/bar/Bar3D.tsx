import { GizmoHelper, Html, Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { axisInk, ink } from '../../lib/theme';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GlFence, GlSay, glAvailable, watchContext, type GlWhy } from './GlGuard';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BarDetail, LayerSeries } from '../../api';
import { colorAt, type ColorSpec, type RGB, SUSPECT } from '../../lib/colors';
import { AXIS } from '../../lib/palette';
import { type Cam, type CamPos, drawnCams } from '../../lib/cameraLines';
import { type Az, azOf, dirFor, FACE_NAMES, isFree, normDeg, snapAz, stepAz } from '../../lib/viewAngle';
import { lightMode, rendererName } from '../../lib/gpu';
import {
  buildSlabPositions, cornerArms, K_COLOR, layerPitchMm, layerY, type ParityOffset, planCorners, stackHeight,
  stackPoints, TRIS_PER_LAYER,
} from '../../lib/geometry';
import type { Pt } from '../../lib/stats';
import { type AxesMode, useUI } from '../../store';
import { useBarNow, useBarSet, useBarUI } from '../../lib/barHost';
import { useWinHosted } from '../../lib/winOpt';
import { openFp } from '../../lib/fpWindows';
import { openFprunForBar } from '../../lib/fprunWindow';
import { fmtUm, rulerUm } from '../../lib/ruler';
import type { LayerYMap } from './LayerProfiles';

interface Props {
  detail: BarDetail;
  colorSpec: ColorSpec;
  exaggeration: number;
  zScale?: number;
  interactive?: boolean;
  onHoverXY?: (xy: [number, number] | null) => void;
  range?: [number, number];
  parity?: ParityOffset | null; // ④ 보정값: each corner's Datum (stagger + camera offset) at true scale
  onYMap?: (m: LayerYMap) => void; // screen y (px) of the first / last layer centre on the stack axis + box
  fitNonce?: number; // bump to re-fit the camera ([맞춤])
  padPx?: [number, number]; // vertical fit margins (top, bottom) in px; default 8 % each
  shown?: boolean[] | null; // parity view (D2 2.8): the layers of the chosen parity; the others are not drawn (their slots stay)
  ghost?: boolean; // [나머지 층 흐리게 겹치기]: the other parity drawn faint instead
  vis?: number[]; // the shown layers' array indices (all when absent)
  cams?: Cam[]; // camera lines (D2 2.9): the bar's cameras (corners and 5 · 6 camera middle ones)
  midPts?: Partial<Record<CamPos, Pt[]>>; // middle cameras: design-plane point per layer (µm, after exaggeration / OFF mode)
  onView?: (v: ViewState) => void; // the azimuth step, free rotation, front cameras and the camera lines drawn
  turnFor?: string; // (S7-17 §1: a 2판 window's id — it turns on that window's Q · E alone; the old frame: every request)
  before?: LayerSeries | null; // (3D [지금 | 가정] · NOTE_1205 §4-2: the bar as it is now — rings; `detail` is then the assumed one, drawn solid)
  beforeColor?: string; // (S7-190 §2: the plate 8's 'now' colour — orange)
}

/** What the 3D view shows now (D2 2.9): reported when it changes. */
export interface ViewState { az: Az; free: boolean; face: string; front: CamPos[]; drawn: CamPos[] }

const DIM_TO: RGB = [0.93, 0.94, 0.95];
const DIM = 0.8; // share of the light grey in a dimmed layer
/** (검토 S7-135) a layer outside the group's range under '전체': the same hue, less saturated and a little lighter — never grey. */
const outside = (c: RGB): RGB => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return c.map((x, i) => { const d = x + (l - x) * 0.45; return d + (DIM_TO[i] - d) * 0.35; }) as RGB; };

export const FIT_MARGIN = 0.08;
/** Camera up vector for a direction: the world up, or — looking straight down — the far side turned with the azimuth. */
function upFor(dir: THREE.Vector3): THREE.Vector3 {
  if (Math.abs(dir.y) <= 0.99) return new THREE.Vector3(0, 1, 0);
  const a = Math.atan2(dir.x, dir.z) || (useUI.getState().az * Math.PI) / 180;
  return new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
}

/** Camera fitted to the bar's actual points (every layer corner + design frame, 8 % margin) along the
 * current view direction — orthographic, or perspective in the iso view when enabled; re-fits on
 * preset, panel size, Z scale, XY exaggeration, section mode, projection and [맞춤]. */
function FitRig({ pts, controls, nonce, onYMap, yAxis, padPx }: {
  pts: THREE.Vector3[]; controls: React.RefObject<OrbitControlsImpl | null>; nonce: string;
  onYMap?: (m: LayerYMap) => void; yAxis: [number, number]; padPx?: [number, number];
}) {
  const preset = useBarUI('preset');
  const { camera, size, invalidate } = useThree();
  const lastPreset = useRef<number>(-1);
  const lastCam = useRef<THREE.Camera | null>(null);
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera | THREE.PerspectiveCamera;
    const ctl = controls.current;
    const target = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    let dir: THREE.Vector3;
    // a new camera object (drei's makeDefault camera replaces the first one) starts from the preset too: its position
    // is the start constant, not an orientation the user chose
    if (lastPreset.current !== preset.nonce || !ctl || lastCam.current !== camera) {
      dir = new THREE.Vector3(...dirFor(preset.name, useUI.getState().az)).normalize(); // the preset's elevation at the azimuth step
      // only once the controls exist: a fit before them cannot set their target, and the next fit would take the
      // direction from the camera to the default target (0, 0, 0) — off the preset (a URL view= opened "free")
      if (ctl) { lastPreset.current = preset.nonce; lastCam.current = camera; }
    } else {
      dir = cam.position.clone().sub(ctl.target).normalize(); // keep the user's orientation
    }
    cam.up.copy(dir.y > 0.99 ? new THREE.Vector3(-Math.sin((useUI.getState().az * Math.PI) / 180), 0, -Math.cos((useUI.getState().az * Math.PI) / 180)) : upFor(dir));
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
    // keep the orientation mark's corner (bottom right, GIZMO_PX square) clear: pan the bar left when there is room,
    // else zoom out just enough (the height fill does not change while the box only moves sideways)
    const bw = (x1 - x0) * oc.zoom, bh = (y1 - y0) * oc.zoom;
    const boxBottom = (size.height + bh) / 2 + (top - bottom) / 2;
    if (size.width >= GIZMO_MIN_W && boxBottom > size.height - GIZMO_PX && size.width / 2 + bw / 2 > size.width - GIZMO_PX) {
      const need = size.width / 2 + bw / 2 - (size.width - GIZMO_PX - 4);
      const room = size.width / 2 - bw / 2 - 6;
      if (need > room) oc.zoom *= (size.width - GIZMO_PX - 16) / bw;
      const zb = (x1 - x0) * oc.zoom;
      const shiftPx = Math.max(0, size.width / 2 + zb / 2 - (size.width - GIZMO_PX - 4));
      const pan = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(shiftPx / oc.zoom);
      target.add(pan);
      cam.position.add(pan);
    }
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
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    for (const q of pts) {
      const p = q.clone().project(camera);
      const sy = ((1 - p.y) / 2) * size.height, sx = ((p.x + 1) / 2) * size.width;
      top = Math.min(top, sy); bottom = Math.max(bottom, sy); left = Math.min(left, sx); right = Math.max(right, sx);
    }
    // the bar's projected box (screen px from the canvas top-left): the overlays must stay clear of it (e2e)
    const m = { y1: proj(yAxis[0]), yN: proj(yAxis[1]), boxTop: top, boxBottom: bottom, boxLeft: left, boxRight: right };
    if (!Number.isFinite(last.current.y1) || Math.abs(m.y1 - last.current.y1) > 0.5 || Math.abs(m.yN - last.current.yN) > 0.5
      || Math.abs((m.boxLeft ?? 0) - (last.current.boxLeft ?? 0)) > 0.5) {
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
  const setUI = useBarSet(), now = useBarNow(); // (6단계: the pointer is the group's in a 2판 window)
  useEffect(() => {
    const ctl = controls.current;
    if (!ctl) return;
    const down = () => {
      drag.on = true;
      if (now('hoverLayer') != null) setUI({ hoverLayer: null });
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
  // (6단계: the chosen layer · the pointer's — the window's host in a 2판 window, the old store otherwise — a frame when they change)
  const sel = useBarUI('selectedLayer'), hov = useBarUI('hoverLayer');
  useEffect(() => { invalidate(); }, [sel, hov, invalidate]);
  const lr = useBarUI('layerRange'), sm = useBarUI('sectionMode'); // (S7-13 §2: the range through the host — the group's)
  useEffect(() => { invalidate(); }, [lr, sm, invalidate]);
  useEffect(() => useUI.subscribe((s, p) => { if (s.playLayer !== p.playLayer || s.playing !== p.playing) invalidate(); }), [invalidate]);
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
    acc.current += Math.min(dt, 0.1) * s.playSpeed; // (S7-14 §2: drawn on demand — the first frame after a still spell carries seconds; it jumped to the end)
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
        <Line key={i} points={pts} color={ink('#9AA3AF')} lineWidth={1} dashed dashSize={0.4} gapSize={0.3} transparent opacity={0.8} />
      ))}
    </group>
  );
});


function LayerRing({ detail, plan, k, color, h, width = 3, dashed = false }: { detail: BarDetail; plan: Pt[][]; k: number; color: string; h: number; width?: number; dashed?: boolean }) {
  const y = layerY(detail.layers, k, h) + h * 0.4;
  const pts = [0, 1, 2, 3, 0].map((i) => [plan[k][i][0] / 1000, y, -plan[k][i][1] / 1000] as [number, number, number]);
  // drawn over the slabs (an edge-on ring would hide inside its own layer in front / side views)
  return <Line points={pts} color={color} lineWidth={width} depthTest={false} renderOrder={10} dashed={dashed} dashSize={0.02} gapSize={0.012} />;
}

/** 3D [지금 | 가정]: the bar now as rings (solid · 2 px · the given colour) over the assumed stack — every layer up to 24, else 24 evenly. */
function BeforeRings({ detail, plan, h, color }: { detail: BarDetail; plan: Pt[][]; h: number; color?: string }) {
  const n = Math.min(plan.length, detail.layers.layer_idx.length);
  const ks = n <= 24 ? [...Array(n).keys()] : [...Array(24).keys()].map((i) => Math.round((i * (n - 1)) / 23));
  return <group name="before-rings">{ks.map((k) => <LayerRing key={k} detail={detail} plan={plan} k={k} color={color ?? ink('#9AA3AF')} h={h} width={2} />)}</group>;
}

const ROTATE_MS = 300;
/** The orientation mark's corner square (px, bottom right): the fit keeps the bar out of it. */
const GIZMO_PX = 76;
/** Narrower canvases (1280 px screens) leave the corner mark out — the bar needs the width; the MD / CD arrows at the
 *  bar's base still show the directions. */
export const GIZMO_MIN_W = 420;
/** The cameras' starting position — one constant: a new array on each render made react-three-fiber put the camera
 *  back there whenever the scene re-rendered (after a fit or a rotation). FitRig places the camera. */
const CAM_START: [number, number, number] = [30, 24, 34];

/** ⟲ ⟳ / Q E: turns the camera about the bar's vertical axis to the next 90° step (a free angle snaps first), keeping the
 *  target, distance, elevation and zoom; smooth over ROTATE_MS (frames are requested while it turns, no hover). */
function Rotator({ controls, turnFor }: { controls: React.RefObject<OrbitControlsImpl | null>; turnFor?: string }) {
  const { camera, invalidate } = useThree();
  const anim = useRef<{ t0: number; from: number; delta: number; to: Az } | null>(null);
  // every request, even two in one React render (two quick key presses): a store subscription, not a state value
  const nowR = useBarNow(); // (6단계: the preset the window's in a 2판 window)
  useEffect(() => useUI.subscribe((s, p) => {
    const req = s.rotate;
    const ctl = controls.current;
    if (!req || req === p.rotate || !ctl || (req.win !== undefined && req.win !== turnFor)) return;
    const off = camera.position.clone().sub(ctl.target);
    const cur = azOf(nowR('preset').name, [off.x, off.y, off.z]);
    // a press while turning steps on from where that turn is going (two quick ⟳ = 180°)
    const to = anim.current ? stepAz(anim.current.to, req.step) : stepAz(cur, req.step);
    let delta = normDeg(to - cur);
    if (delta > 180) delta -= 360;
    anim.current = { t0: performance.now(), from: Math.atan2(off.x, off.z), delta: (delta * Math.PI) / 180, to };
    drag.on = true;
    invalidate();
  }), [camera, controls, invalidate, nowR, turnFor]);
  useFrame(() => {
    const a = anim.current, ctl = controls.current;
    if (!a || !ctl) return;
    const t = Math.min(1, (performance.now() - a.t0) / ROTATE_MS);
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const off = camera.position.clone().sub(ctl.target);
    const r = Math.hypot(off.x, off.z), th = a.from + a.delta * e;
    if (r > 1e-6) camera.position.set(ctl.target.x + r * Math.sin(th), camera.position.y, ctl.target.z + r * Math.cos(th));
    else camera.up.set(-Math.sin(th), 0, -Math.cos(th)); // 상면: the picture turns about the view axis
    camera.lookAt(ctl.target);
    ctl.update();
    invalidate();
    if (t >= 1) {
      anim.current = null;
      drag.on = false;
      useUI.getState().set({ az: a.to });
    }
  });
  return null;
}

/** Camera lines (D2 2.9): a line per camera through the shown layers in its colour; [앞쪽만] keeps the cameras on the
 *  viewer's side (re-judged as the view turns), chips switch cameras off; the part hidden behind the layers dashed.
 *  Also reports the view (azimuth step, free rotation, face, front cameras, lines drawn) when it changes. */
function CamLines({ cams, pts, shown, lo, hi, onView, onCorner }: {
  cams: Cam[]; pts: Partial<Record<CamPos, [number, number, number][]>>; shown?: boolean[] | null; lo: number; hi: number;
  onView?: (v: ViewState) => void; onCorner: (channel: string) => void;
}) {
  const { camera } = useThree();
  const controls = useThree((st) => st.controls) as unknown as OrbitControlsImpl | null;
  const mode = useBarUI('fpMode');
  const offPos = useBarUI('fpOff');
  const nowP = useBarNow();
  const dash = useBarUI('hiddenDash');
  const [key, setKey] = useState('');
  const last = useRef('');
  useFrame(() => {
    const target = controls?.target ?? new THREE.Vector3();
    const o = camera.position.clone().sub(target);
    const dir: [number, number, number] = [o.x, o.y, o.z];
    const s = useUI.getState();
    const deg = azOf(nowP('preset').name, dir); // (6단계: the window's preset in a 2판 window)
    const free = isFree(deg);
    const az = free ? s.az : snapAz(deg);
    const front = drawnCams(cams, 'front', [], dir);
    const drawn = drawnCams(cams, mode, offPos ? offPos.split(',') : [], dir);
    const k = `${az}|${free}|${front.join(',')}|${drawn.join(',')}`;
    if (k === last.current) return;
    last.current = k;
    setKey(drawn.join(','));
    onView?.({ az, free, face: FACE_NAMES[az], front, drawn });
  });
  const focus = useBarUI('focusCam'); // the cause panel's decisive camera: always drawn, bold — (6단계: the group's in a 2판 window)
  const drawn = [...(key ? key.split(',') : []), ...(focus ? [focus] : [])];
  // W1: a camera line opens that camera's FP chart window — thicker and a hand under the pointer; a press moved
  // 4 px or more is a rotation, not a click
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => { document.body.style.cursor = over ? 'pointer' : ''; return () => { document.body.style.cursor = ''; }; }, [over]);
  return (
    <group>
      {cams.filter((c) => drawn.includes(c.pos)).map((c) => {
        const p = (pts[c.pos] ?? []).filter((_, k) => k >= lo && k <= hi && (!shown || shown[k]));
        if (p.length < 2) return null;
        return (
          <group key={c.pos}>
            <Line points={p} color={c.color} lineWidth={focus === c.pos || over === c.pos ? 4 : 1.6}
              onPointerOver={(e) => { e.stopPropagation(); setOver(c.pos); }} onPointerOut={() => setOver((o) => (o === c.pos ? null : o))}
              onClick={(e) => { if (e.delta < 4) { e.stopPropagation(); onCorner(c.channel); } }} />
            {dash && <Line points={p} color={c.color} lineWidth={1.2} dashed dashSize={0.25} gapSize={0.25} transparent opacity={0.45}
              depthFunc={THREE.GreaterDepth} depthWrite={false} />}
          </group>
        );
      })}
    </group>
  );
}

const CORNER_POS: CamPos[] = ['TL', 'TR', 'BR', 'BL']; // engine corner order l1…l4

function Stack({ detail, colorSpec, interactive, onHoverXY, range, plan, h, shown, ghost, cams, midPts, onView }: Props & { plan: Pt[][]; h: number }) {
  const L = detail.layers;
  const n = L.layer_idx.length;
  const layerRange = useBarUI('layerRange'); // (S7-13 §2: the group's range in a 2판 window)
  const sectionMode = useBarUI('sectionMode');
  const hover = useBarUI('hoverLayer'); // (6단계: the group's pointer in a 2판 window — rAF-told)
  const now = useBarNow();
  const selected = useBarUI('selectedLayer'); // (6단계 걸음 1 나: the first value through the window's host — the group's selection there)
  const selSeg = useBarUI('selSeg'); // T3: the chosen trend segment's first and last layer (dashed rings) — (6단계: the group's in a 2판 window)
  const segEdges = useMemo(() => (!selSeg ? [] : [selSeg.k0, selSeg.k1].map((l) => detail.layers.layer_idx.indexOf(l)).filter((k) => k >= 0)),
    [selSeg, detail.layers.layer_idx]);
  const set = useBarSet(); // (6단계: a layer clicked → the window's host — the group's selection there; the rest the old store's)
  // (검토 S7-134a: 'full' with a range of the group's (a zoom elsewhere · a segment) — all drawn, the range marked: the outside faint)
  const marked: [number, number] | null = !range && sectionMode === 'full' && layerRange && (layerRange[0] > 0 || layerRange[1] < n - 1) ? [Math.max(0, layerRange[0]), Math.min(n - 1, layerRange[1])] : null;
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
      let c = colorSpec.quality ? colorSpec.quality.rgb[k] : colorSpec.rgb ? colorSpec.rgb[k] : L.outlier_corner[k] >= 0 ? SUSPECT : colorAt(colorSpec, colorSpec.values[k]);
      if (shown && !shown[k]) c = c.map((x, i) => x + (DIM_TO[i] - x) * DIM) as RGB; // ghost: faint
      if (marked && (k < marked[0] || k > marked[1])) c = outside(c); // (검토 S7-134a · S7-135: 'full' with the group's range — the outside faint, its value's colour kept)
      for (let v = 0; v < 36; v++) arr.set(c, (k * 36 + v) * 3);
    }
    attr.needsUpdate = true;
  }, [geom, L, colorSpec, n, shown, marked?.[0], marked?.[1]]);

  // drawRange: section ∩ animation head (read every frame to avoid re-render)
  useFrame(() => {
    const head = range ? null : useUI.getState().playLayer;
    const top = head == null ? hi : Math.min(hi, head);
    geom.setDrawRange(lo * 36, Math.max(0, top - lo + 1) * 36);
  });

  const toLayer = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.faceIndex == null ? null : Math.floor(e.faceIndex / TRIS_PER_LAYER));
  // camera line points (world): the corners from the plan, the middle cameras from midPts, at each slab's top
  const linePts = useMemo(() => {
    const out: Partial<Record<CamPos, [number, number, number][]>> = {};
    const w = (k: number, q: Pt): [number, number, number] => [q[0] / 1000, layerY(L, k, h) + h * 0.8, -q[1] / 1000];
    CORNER_POS.forEach((pos, i) => { out[pos] = plan.map((c, k) => w(k, c[i])); });
    for (const [pos, q] of Object.entries(midPts ?? {}) as [CamPos, Pt[]][]) out[pos] = q.map((x, k) => w(k, x));
    return out;
  }, [L, plan, h, midPts]);

  return (
    <group>
      <mesh
        geometry={geom}
        onPointerMove={interactive ? (e) => {
          e.stopPropagation();
          if (drag.on) return; // turning the camera: no hover
          const k = toLayer(e);
          if (k != null && k !== now('hoverLayer')) set({ hoverLayer: k });
          onHoverXY?.([e.nativeEvent.offsetX, e.nativeEvent.offsetY]);
        } : undefined}
        onPointerOut={interactive ? () => { set({ hoverLayer: null }); onHoverXY?.(null); } : undefined}
        onClick={interactive ? (e) => { e.stopPropagation(); const k = toLayer(e); if (k != null) set({ selectedLayer: k }); } : undefined /* a faint (ghost) layer snaps to the nearest shown one (BarView) */}
      >
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.85} metalness={0} flatShading />
      </mesh>
      {cams && <CamLines cams={cams} pts={linePts} shown={shown} lo={lo} hi={hi} onView={onView}
        onCorner={(ch) => (useUI.getState().barFp ? openFp(ch) : openFprunForBar({ eq: detail.equip_id, product: detail.product, roll: detail.roll_id, uid: detail.uid }, ch))} />}
      {interactive && hover != null && hover <= n - 1 && <LayerRing detail={detail} plan={plan} k={hover} color={ink('#1C1F24')} h={h} width={2} />}
      {interactive && selected != null && selected <= n - 1 && <LayerRing detail={detail} plan={plan} k={selected} color={K_COLOR} h={h} width={4} />}
      {interactive && segEdges.map((k) => <LayerRing key={`seg${k}`} detail={detail} plan={plan} k={k} color={ink('#1C1F24')} h={h} width={2} dashed />)}
    </group>
  );
}

// Scene axes: x = MD, y = height (layers), z = −CD. The floor direction marks (PLAN I8): outside the floor
// frame corner and a little below layer 1, a thin screen-width shaft (1.5 px at any zoom) drawn first and
// half transparent with depth test — the camera pillar lines always stay on top — and an 8 px head that
// turns with the projected direction. An axis within 15° of the line of sight becomes ⊙ (towards the viewer)
// or ⊗ (away) with its label instead of a foreshortened arrow. [3D 표시 ▾] 바닥 방향 표시: 자동 | 항상 | 끔.
const AXIS_COLOR = { md: AXIS.md, cd: AXIS.cd, z: AXIS.z }; // lib/palette (the same on the profiles and the layer detail)
const UP = new THREE.Vector3(0, 1, 0);
export const AXIS_LINE_PX = 1.5;
export const AXIS_HEAD_PX = 8;
const END_ON_COS = Math.cos((15 * Math.PI) / 180); // |cos| above this: the axis looks end-on

function Arrow({ from, dir, len, color, label, testId, mode, labelOff }: {
  from: THREE.Vector3; dir: THREE.Vector3; len: number; color: string; label: string; testId?: string; mode: AxesMode;
  labelOff?: THREE.Vector3; // (moves the label only — the arrow stays)
}) {
  const tip = from.clone().addScaledVector(dir, len);
  const shaft = useRef<THREE.Object3D>(null);
  const head = useRef<HTMLDivElement>(null);
  const sym = useRef<HTMLSpanElement>(null);
  const { camera, size } = useThree();
  useFrame(() => {
    const view = new THREE.Vector3();
    camera.getWorldDirection(view);
    const c = dir.dot(view); // > 0: the axis points away from the viewer
    const endOn = mode === 'auto' && Math.abs(c) > END_ON_COS;
    if (shaft.current) shaft.current.visible = !endOn;
    const a = from.clone().project(camera), b = tip.clone().project(camera);
    const ang = Math.atan2(-(b.y - a.y) * size.height, (b.x - a.x) * size.width) * (180 / Math.PI);
    if (head.current) {
      head.current.style.transform = `rotate(${ang}deg)`;
      head.current.style.visibility = endOn ? 'hidden' : 'visible';
    }
    if (sym.current) sym.current.textContent = endOn ? `${c > 0 ? '⊗' : '⊙'} ${label}` : label;
  });
  return (
    <group>
      <Line ref={shaft as never} points={[from.toArray(), tip.toArray()]} color={color} lineWidth={AXIS_LINE_PX}
        transparent opacity={0.55} renderOrder={-1} />
      <Html position={tip.toArray()} center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={head} data-testid={testId ? `${testId}-head` : undefined} style={{ width: AXIS_HEAD_PX, height: AXIS_HEAD_PX, opacity: 0.75 }}>
          <svg width={AXIS_HEAD_PX} height={AXIS_HEAD_PX} viewBox="0 0 8 8"><path d="M0 0 L8 4 L0 8 z" fill={color} /></svg>
        </div>
      </Html>
      <Html position={(labelOff ? tip.clone().add(labelOff) : tip.clone()).addScaledVector(dir, len * 0.12).toArray()} center zIndexRange={[0, 0]}
        style={{ fontSize: 12, fontWeight: 700, color, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
        <span ref={sym} data-testid={testId}>{label}</span>
      </Html>
    </group>
  );
}

const Axes = memo(function Axes({ ext, mode }: { ext: [number, number]; mode: AxesMode }) {
  const [x, z] = [ext[0] + 1.2, ext[1] + 1.2];
  const pad = 0.12 * Math.max(ext[0], ext[1], 1); // outside the floor frame
  const drop = 0.02 * Math.max(ext[0], ext[1], 1); // a little below layer 1
  // origin = outside the frame's −MD / −CD corner (scene z = −CD); MD runs along +x, CD along −z
  const o = useMemo(() => new THREE.Vector3(-x - pad, -drop, z + pad), [x, z, pad, drop]);
  const md = useMemo(() => new THREE.Vector3(1, 0, 0), []);
  const cd = useMemo(() => new THREE.Vector3(0, 0, -1), []);
  // (6단계 걸음 12 — S6-7 §3: a 2판 window moves 'CD' out to −MD — it sat on the stack's edge · the old frame as it was)
  const hosted = useWinHosted();
  const cdOff = useMemo(() => (hosted ? new THREE.Vector3(-3 * pad, 0, 0) : undefined), [hosted, pad]);
  return (
    <group>
      <Line points={[[-x, 0, z], [x, 0, z]]} color={ink('#B8BEC7')} lineWidth={1} />
      <Line points={[[-x, 0, z], [-x, 0, -z]]} color={ink('#B8BEC7')} lineWidth={1} />
      {mode !== 'off' && <>
        <Arrow from={o} dir={md} len={Math.max(2 * ext[0] * 0.5, 1)} color={axisInk(AXIS_COLOR.md)} label="MD" testId="axis-md" mode={mode} />
        <Arrow from={o} dir={cd} len={Math.max(2 * ext[1] * 0.5, 1)} color={axisInk(AXIS_COLOR.cd)} label="CD" testId="axis-cd" mode={mode} labelOff={cdOff} />
      </>}
      <AxisProbe o={o} md={md} cd={cd} />
    </group>
  );
});

/** ━ 10 µm (PLAN I5): a real-µm length along MD on the back edge just above the stack top (clear of the
 *  legend and the floor marks in every preset), drawn at the deviation magnification — the display square
 *  is not to scale, the ruler tells how large the deviations are. */
const Ruler = memo(function Ruler({ ext, widthUm, X, top }: { ext: [number, number]; widthUm: number; X: number; top: number }) {
  const hosted = useWinHosted();
  const um = rulerUm(X, widthUm);
  const len = (um * X) / 1000; // scene mm
  const z = -ext[1];
  const y = top * 1.03;
  const x0 = ext[0] - len;
  const t = 0.04 * Math.max(ext[0], 1);
  return (
    <group>
      <Line points={[[x0, y, z], [x0 + len, y, z]]} color={ink('#3A4250')} lineWidth={2} />
      <Line points={[[x0, y - t, z], [x0, y + t, z]]} color={ink('#3A4250')} lineWidth={2} />
      <Line points={[[x0 + len, y - t, z], [x0 + len, y + t, z]]} color={ink('#3A4250')} lineWidth={2} />
      <Html position={[x0 + len / 2, y + 3 * t, z]} center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
        <span className="ruler-label" data-testid="ruler" data-um={um} data-len-mm={len.toFixed(4)}>{fmtUm(um)}{hosted ? ' 편차' : ''}</span>{/* (6단계 걸음 12 — S6-7 §3: a 2판 window says it measures the deviation, drawn × the factor — a tooltip cannot: the label lets the pointer through) */}
      </Html>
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

function GizmoIfRoom() {
  const w = useThree((st) => st.size.width);
  return w >= GIZMO_MIN_W ? <OrientationGizmo /> : null;
}

/** Corner orientation mark (follows the camera like the scene): MD, CD and 층 (height) axes. No
 *  downloaded fonts — canvas labels (the work network may be offline). */
const OrientationGizmo = memo(function OrientationGizmo() {
  const axes = useMemo(() => ([
    { dir: new THREE.Vector3(1, 0, 0), color: axisInk(AXIS_COLOR.md), label: 'MD' },
    { dir: new THREE.Vector3(0, 0, -1), color: axisInk(AXIS_COLOR.cd), label: 'CD' },
    { dir: new THREE.Vector3(0, 1, 0), color: axisInk(AXIS_COLOR.z), label: '층' },
  ].map((a) => ({ ...a, sprite: textSprite(a.label, a.color) }))), []);
  return (
    <GizmoHelper alignment="bottom-right" margin={[GIZMO_PX / 2, GIZMO_PX / 2]}>
      <group scale={GIZMO_PX * 0.3}>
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

/** 검토 S7-168a §2-1: the 3D with its reason when the browser gives no WebGL context (asked first · the canvas' failure fenced ·
 *  lost and not given back) — [다시 시도] makes a new canvas; `glMore`: the caller's 2D ways. A context given back redraws. */
export default function Bar3D(props: Props & { mini?: boolean; glMore?: ReactNode; glWords?: (key: string, fallback: string) => string; onGl?: (why: GlWhy | null) => void }) {
  const [tryN, setTryN] = useState(0);
  const [why, setWhy] = useState<GlWhy | null>(null);
  const ok = useMemo(() => glAvailable(), [tryN]); // eslint-disable-line react-hooks/exhaustive-deps -- (asked again on [다시 시도])
  const shown = !ok ? 'none' : why;
  const onGl = useRef(props.onGl); onGl.current = props.onGl;
  useEffect(() => { onGl.current?.(shown); }, [shown]);
  if (shown) return <GlSay why={shown} retry={() => { setWhy(null); setTryN((n) => n + 1); }} more={props.glMore} w={props.glWords} />;
  return (
    <GlFence key={tryN} onError={() => setWhy('none')}>
      <Bar3DScene {...props} onLost={() => setWhy('lost')} />
    </GlFence>);
}

function Bar3DScene(props: Props & { mini?: boolean; onLost: () => void }) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { detail, exaggeration, zScale = 1, parity = null } = props;
  const L = detail.layers;
  const n = L.layer_idx.length;
  const arms = useMemo(() => cornerArms(detail.nominal), [detail.nominal]);
  const plan = useMemo(() => planCorners(L, arms, exaggeration, parity), [L, arms, exaggeration, parity]);
  const planBefore = useMemo(() => (props.before ? planCorners(props.before, arms, exaggeration, parity) : null), [props.before, arms, exaggeration, parity]);
  const h = layerPitchMm(L, detail.nominal, zScale);
  const H = stackHeight(L, h);
  const sectionMode = useBarUI('sectionMode');
  const preset = useBarUI('preset').name; // (6단계: the window's preset in a 2판 window)
  const persp = useBarUI('perspective') && preset === 'iso'; // front / side / top stay orthographic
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
  const light = lightMode(useBarUI('gfx'), rendererName()); // lib/gpu: software renderer → light
  const axesMode = useBarUI('axesMode');
  const armWidthUm = useMemo(() => 2 * Math.max(...arms.map((p) => Math.abs(p[0]))), [arms]);
  return (
    <Canvas key={light ? 'lite' : 'hq'} data-testid="bar-canvas" data-projection={persp ? 'perspective' : 'orthographic'}
      data-gfx={light ? 'lite' : 'hq'} dpr={light ? 1 : [1, 2]} gl={{ antialias: !light }} frameloop="demand"
      onCreated={({ gl, invalidate }) => { watchContext(gl.domElement, () => invalidate(), props.onLost, () => {}); }}>
      {persp
        ? <PerspectiveCamera key="cam-p" makeDefault fov={35} position={CAM_START} near={0.1} far={2000} />
        : <OrthographicCamera key="cam-o" makeDefault zoom={20} position={CAM_START} near={-1000} far={1000} />}
      <ambientLight intensity={0.75} />
      <directionalLight position={[20, 30, 15]} intensity={0.9} />
      <directionalLight position={[-15, 10, -20]} intensity={0.35} />
      <Stack {...props} plan={plan} h={h} />
      {planBefore && <BeforeRings detail={detail} plan={planBefore} h={h} color={props.beforeColor} />}
      <Ghost arms={arms} H={H} />
      {!props.mini && <Axes ext={ext} mode={axesMode} />}
      {!props.mini && <Ruler ext={ext} widthUm={armWidthUm} X={exaggeration} top={H} />}
      {!props.mini && <GizmoIfRoom />}
      <OrbitControls key={persp ? 'ctl-p' : 'ctl-o'} ref={controls} enableDamping={!props.mini} makeDefault />
      <FitRig key={persp ? 'fp' : 'fo'} pts={pts} controls={controls} nonce={nonce} onYMap={props.onYMap} yAxis={yAxis} padPx={props.padPx} />
      {!props.mini && <Player n={n} vis={props.shown ? props.vis : undefined} />}
      {!props.mini && <Rotator controls={controls} turnFor={props.turnFor} />}
      <DragWatch controls={controls} light={light} onHoverXY={props.onHoverXY} />
      <Kick />
    </Canvas>
  );
}
