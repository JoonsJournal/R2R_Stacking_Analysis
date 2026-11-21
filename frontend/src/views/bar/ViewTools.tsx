// ④ how to look at the 3D (D2 2.9) — kept apart from what to look at (the analysis bar above):
//   ViewHead      the thin row above the 3D panel: title · face chip · [정면|측면|상면|등각] ⟲ ⟳ [맞춤] · [3D 표시 ▾]
//   DisplayMenu   the 3D-only options in one popover (원근 · 화질 · OFF 표시 · 가려진 선은 점선)
//   BadgeRow      the 3D badges on one line; what does not fit folds into "+n"
//   CamPanel      camera lines: collapsed "카메라 선: 앞쪽만 · 3/4 ▾", open = mode + chips laid out like the equipment
import { Children, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Cam, type CamMode, chipLayout } from '../../lib/cameraLines';
import { OFF_MODES, OFF_TIP } from '../../lib/camoff';
import { arrangeFp, closeAllFp, openDetached, openFp, setFpPlace, toggleFp } from '../../lib/fpWindows';
import { Lko, Ltip } from '../../lib/labels';
import { store } from '../../lib/nav';
import { useUI, type ViewPreset } from '../../store';
import type { ViewState } from './Bar3D';

const PRESETS: [ViewPreset, string][] = [['front', '정면'], ['side', '측면'], ['top', '상면'], ['iso', '등각']];
const ROTATE_TIP = { ccw: '반시계 방향 90° 회전 (Q)', cw: '시계 방향 90° 회전 (E)' };

export function ViewHead({ title, sub, view, onFit, children }: {
  title: ReactNode; sub: ReactNode; view: (ViewState & { frontLabel?: string }) | null; onFit: () => void; children?: ReactNode;
}) {
  const preset = useUI((s) => s.preset.name);
  const setPreset = useUI((s) => s.setPreset);
  const set = useUI((s) => s.set);
  const rotate = (step: 1 | -1) => set({ rotate: { step, nonce: Date.now() } });
  const face = !view ? '' : view.free ? '자유 회전' : `${view.face} (${view.az}°)`;
  return (
    <div className="row bar-head" data-testid="view-head">
      <span className="panel-title">{title}</span>
      <span className="muted small bar-sub">{sub}</span>
      {view && (
        <span className="chip face-chip" data-testid="face-chip" data-az={view.az} data-free={view.free ? 1 : 0}
          style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} /* (narrow: cut with … and said whole on hover — RF6) */
          title={`${face}${view.frontLabel ? ` · 보이는 쪽: ${view.frontLabel}` : ''} — 0° = 정면 방향, 90° 씩 오른쪽면·뒷면·왼쪽면. 보이는 쪽 = bar 중심보다 앞에 있는 카메라`}>
          {face}{view.frontLabel ? ` · 보이는 쪽: ${view.frontLabel}` : ''}
        </span>
      )}
      <span className="row" style={{ gap: 4, marginLeft: 'auto' }}>
        <span className="seg" role="group" aria-label="시점">
          {PRESETS.map(([p, l]) => <button key={p} type="button" className={preset === p ? 'on' : ''} onClick={() => setPreset(p)}>{l}</button>)}
        </span>
        <button type="button" className="btn sm icon" aria-label={ROTATE_TIP.ccw} title={ROTATE_TIP.ccw} data-testid="rot-ccw" onClick={() => rotate(-1)}>⟲</button>
        <button type="button" className="btn sm icon" aria-label={ROTATE_TIP.cw} title={ROTATE_TIP.cw} data-testid="rot-cw" onClick={() => rotate(1)}>⟳</button>
        <button type="button" className="btn sm" onClick={onFit} title="적층 바운딩 박스에 다시 맞춤">맞춤</button>
        {children}
      </span>
    </div>
  );
}

/** [3D 표시 ▾]: the 3D-only display options in one popover (closed by a click outside or Esc). */
export function DisplayMenu({ hasOff, light, renderer, onGfx, fpCams = [] }: {
  hasOff: boolean; light: boolean; renderer: string | null; onGfx: (m: 'hq' | 'lite') => void; fpCams?: string[];
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const ui = useUI();
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span ref={box} className="popover-wrap">
      <button type="button" className={`btn sm${open ? ' on' : ''}`} aria-expanded={open} data-testid="display-menu" onClick={() => setOpen((v) => !v)}>3D 표시 ▾</button>
      {open && (
        <div className="popover" role="dialog" aria-label="3D 표시" data-testid="display-popover">
          <label className="small row" style={{ gap: 4 }} title={ui.preset.name === 'iso' ? '등각 보기 원근 투영' : '정면·측면·상면은 높이 정렬을 위해 항상 직교'}>
            <input type="checkbox" checked={ui.perspective} disabled={ui.preset.name !== 'iso'} onChange={(e) => ui.set({ perspective: e.target.checked })} /> 원근
          </label>
          <span className="row small" style={{ gap: 6 }}>화질
            <span className="seg" role="group" aria-label="3D 화질"
              title={`고화질 = 안티에일리어싱·고해상도, 경량 = 둘 다 끄고 회전 중 해상도를 낮춤. 처음에는 자동(소프트웨어 렌더링이면 경량) — 렌더러: ${renderer ?? '알 수 없음'}`}>
              {([['hq', '고화질'], ['lite', '경량']] as const).map(([m, l]) => (
                <button key={m} type="button" className={(light ? 'lite' : 'hq') === m ? 'on' : ''} onClick={() => onGfx(m)}>{l}</button>
              ))}
            </span>
          </span>
          {hasOff && (
            <span className="row small" style={{ gap: 6 }}>OFF 표시
              <span className="seg" role="group" aria-label="OFF 카메라" title={OFF_TIP}>
                {OFF_MODES.map(([m, l]) => (
                  <button key={m} type="button" className={ui.offMode === m ? 'on' : ''} onClick={() => ui.set({ offMode: m })}>OFF {l}</button>
                ))}
              </span>
            </span>
          )}
          <span className="row small" style={{ gap: 6 }}>바닥 방향 표시
            <span className="seg" role="group" aria-label="바닥 방향 표시" data-testid="axes-mode"
              title="MD·CD 화살표(바닥 틀 바깥, 가는 선). 자동 = 시선과 거의 평행한 축은 ⊙(이쪽)/⊗(저쪽) 기호로">
              {([['auto', '자동'], ['always', '항상'], ['off', '끔']] as const).map(([m, l]) => (
                <button key={m} type="button" className={ui.axesMode === m ? 'on' : ''}
                  onClick={() => { ui.set({ axesMode: m }); store('ui.axes', m); }}>{l}</button>
              ))}
            </span>
          </span>
          <label className="small row" style={{ gap: 4 }} title="카메라 선 중 층판 뒤에 가려진 구간을 옅은 점선으로">
            <input type="checkbox" data-testid="hidden-dash" checked={ui.hiddenDash} onChange={(e) => ui.set({ hiddenDash: e.target.checked })} /> 가려진 선은 점선
          </label>
          <label className="small row" style={{ gap: 4 }} title="RC7 5-3: 켜면 프로파일의 [FP 전체] 탭과 3D 모서리 선을 눌러 여는 FP 창 — 끄면(처음) 모서리 선은 롤 보기의 FP 연속 차트를 그 bar · 그 카메라로 엶 (지울지는 v0.7.0 에서)">
            <input type="checkbox" data-testid="bar-fp-on" checked={ui.barFp} onChange={(e) => { store('ui.barFp', e.target.checked ? '1' : null); ui.set({ barFp: e.target.checked }); }} /> ④ 의 FP 차트 (FP 전체 탭 · FP 창)
          </label>
          {ui.barFp && fpCams.length > 0 && (  // W1: the FP chart windows at once
            <span className="row small" style={{ gap: 6 }}>FP 차트
              <button type="button" className="btn sm" data-testid="fp-open-all" onClick={() => fpCams.forEach(openFp)}>모두 열기</button>
              <button type="button" className="btn sm" data-testid="fp-close-all" onClick={closeAllFp}>모두 닫기</button>
              <button type="button" className="btn sm" data-testid="fp-arrange" onClick={arrangeFp}>정렬</button>
            </span>
          )}
          <label className="small row" style={{ gap: 4 }} title="카메라 칩: 📈 로 창을 따로 열기, 또는 칩을 누를 때마다 꺼짐 → 선 → 선 + 창">카메라 칩
            <select className="select sm" data-testid="chip-mode" value={ui.fpChipMode}
              onChange={(e) => { const v = e.target.value as 'icon' | 'cycle'; store('ui.fpChipMode', v); ui.set({ fpChipMode: v }); }}>
              <option value="icon">선 · 📈 창 따로</option><option value="cycle">누를 때마다 순환</option>
            </select></label>
        </div>
      )}
    </span>
  );
}

/** The 3D badges on one line; badges that do not fit are clipped and counted in "+n" (click: all, wrapped). */
export function BadgeRow({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(0);
  const [open, setOpen] = useState(false);
  const items = Children.toArray(children).filter(Boolean);
  const sig = items.length;
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || open) return;
    const measure = () => {
      const kids = Array.from(el.children).filter((c) => !(c as HTMLElement).dataset.more) as HTMLElement[];
      kids.forEach((k) => { k.style.display = ''; }); // measure with every badge in place
      const right = (k: HTMLElement) => k.offsetLeft + k.offsetWidth;
      const fits = !kids.length || right(kids[kids.length - 1]) <= el.clientWidth;
      const limit = el.clientWidth - 46; // room for the "+n" chip
      const over = kids.map((k) => !fits && right(k) > limit);
      kids.forEach((k, i) => { k.style.display = over[i] ? 'none' : ''; }); // folded: out of the row, into "+n"
      setHidden(over.filter(Boolean).length);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });
  useEffect(() => { if (open && row.current) Array.from(row.current.children).forEach((c) => { (c as HTMLElement).style.display = ''; }); }, [open, sig]);
  return (
    <div ref={row} className={`overlay tl badge-row${open ? ' open' : ''}`} data-testid="badge-row" data-hidden={open ? 0 : hidden}>
      {items}
      {(hidden > 0 || open) && (
        <button type="button" className="badge more" data-more="1" data-testid="badge-more" onClick={() => setOpen((v) => !v)}
          title={open ? '접기' : '나머지 배지 보기'}>{open ? '접기' : `+${hidden}`}</button>
      )}
    </div>
  );
}

const MODE_LABEL: Record<CamMode, string> = { front: '앞쪽만', all: '모두', none: '없음' };

/** Camera lines: collapsed by default (this browser remembers it open); chips laid out like the equipment's cameras. */
export function CamPanel({ cams, view, uid }: { cams: Cam[]; view: ViewState | null; uid?: string }) {
  const mode = useUI((s) => s.fpMode);
  const offPos = useUI((s) => s.fpOff);
  const set = useUI((s) => s.set);
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [uid]); // fix 23: another bar opens with the camera menu closed
  const off = offPos ? offPos.split(',') : [];
  const on = cams.filter((c) => !off.includes(c.pos)).length;
  const toggle = (pos: string) => {
    const next = off.includes(pos) ? off.filter((p) => p !== pos) : [...off, pos];
    set({ fpOff: next.sort().join(',') });
  };
  const drawn = view?.drawn ?? [];
  const fpOpen = useUI((s) => s.fpOpen).filter((w) => !w.pin).map((w) => w.cam); // W1: the chips' chart icons
  const chipMode = useUI((s) => s.fpChipMode);
  const fpPlace = useUI((s) => s.fpPlace);
  const click = (c: Cam) => {  // W1 cycle mode: off → line → line + window → off
    if (chipMode !== 'cycle') { toggle(c.pos); return; }
    const isOff = off.includes(c.pos), win = fpOpen.includes(c.channel);
    if (isOff) toggle(c.pos);
    else if (!win) openFp(c.channel);
    else { toggleFp(c.channel); toggle(c.pos); }
  };
  return (
    <div className={`overlay tr cam-panel${open ? ' open' : ''}`} data-testid="cam-panel" data-open={open ? 1 : 0}>
      <button type="button" className="badge cam-toggle" data-testid="cam-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        title="층을 가로질러 각 카메라 점을 잇는 선">
        카메라 선: {MODE_LABEL[mode]} · {on}/{cams.length} {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="cam-body">
          <span className="seg" role="group" aria-label="카메라 선">
            {(Object.keys(MODE_LABEL) as CamMode[]).map((m) => (
              <button key={m} type="button" className={mode === m ? 'on' : ''} onClick={() => set({ fpMode: m })}
                title={m === 'front' ? '지금 시선에서 bar 중심보다 앞쪽 카메라만 (회전하면 바뀜)' : undefined}>{MODE_LABEL[m]}</button>
            ))}
          </span>
          <div className="cam-grid" data-testid="cam-grid">
            {chipLayout(cams).map((row, r) => (
              <div key={r} className="cam-row">
                {row.map((c, i) => (c ? (
                  <span key={c.pos} className="cam-chip-wrap">
                    <button type="button" data-testid="cam-chip" data-pos={c.pos} data-on={off.includes(c.pos) ? 0 : 1}
                      data-drawn={drawn.includes(c.pos) ? 1 : 0}
                      className={`cam-chip${off.includes(c.pos) ? ' off' : ''}`} style={{ borderColor: c.color, color: c.color }}
                      data-mode={chipMode}
                      title={`${c.channel} (${c.pos})${c.off ? ' — 카메라 OFF: 선은 OFF 표시 모드를 따름' : ''} · ${chipMode === 'cycle' ? '누를 때마다 꺼짐 → 선 → 선 + 창' : '눌러서 켜기/끄기'}`} onClick={() => click(c)}>
                      {c.channel}{c.off ? ' ✕' : ''}
                    </button>
                    {chipMode === 'icon' && <button type="button" data-testid="cam-fp" data-cam={c.channel} data-open={fpOpen.includes(c.channel) ? 1 : 0}
                      className={`cam-fp${fpOpen.includes(c.channel) ? ' on' : ''}`} style={{ color: c.color }} title={`${c.channel} FP 차트 창 열기·닫기`}
                      aria-label={`${c.channel} FP 차트 창`} onClick={() => toggleFp(c.channel)}><span>📈</span></button>}
                    {chipMode === 'cycle' && fpOpen.includes(c.channel) && <span className="cam-fp on" style={{ color: c.color }} aria-hidden>📈</span>}
                  </span>
                ) : <span key={`e${i}`} className="cam-chip cam-gap" />))}
              </div>
            ))}
          </div>
          <div className="row small" style={{ gap: 4 }} data-testid="cam-fp-place" data-place={fpPlace}>  {/* RC5 2.6 / #13: the FP windows' place, right under the chips */}
            <span className="muted">FP 차트 창</span>
            <span className="seg" role="group" aria-label="FP 차트 창 방식">
              {([['dock', 'place_dock', '▤'], ['float', 'place_float', '▢'], ['detach', 'place_detach', '⧉']] as const).map(([k, l, icon]) => (
                <button key={k} type="button" className={`btn sm${fpPlace === k ? ' primary' : ''}`} aria-pressed={fpPlace === k} data-testid={`cam-place-${k}`}
                  title={Ltip(l)} onClick={() => setFpPlace(k)}>{icon} {Lko(l)}</button>))}
            </span>
            {fpPlace === 'detach' && <button type="button" className="btn sm" data-testid="cam-detached-open" onClick={() => openDetached()?.focus()}>별도 창 앞으로</button>}
          </div>
        </div>
      )}
    </div>
  );
}
