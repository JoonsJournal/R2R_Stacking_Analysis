// RC5 2.4 the tool row of every chart — one part, one order:
//   [측정값|보정값|Datum 상대값] [전체|홀수층|짝수층] [이동][확대·축소][구간 선택][Bar 보기] [전체 범위][값 맞춤] [표시 ▾]
//   [붙이기|떠 있는 창|별도 창] [PNG][xlsx][?]  then the chart's own items.
// Every button says its shortcut in its tooltip (Ctrl or ⌘ as this computer has it); a held key lights its tool;
// [?] shows the controls on one page. The parity is the program's one choice (④'s too).
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useOffer, useOfferMany } from '../shell/commandBus';
import { PARITY_LABELS, type Parity } from '../lib/analysisSettings';
import { store as keep } from '../lib/browserStore';
import { countUse, hintLine, interaction, keyName, type Tool, TOOLS, toolTip } from '../lib/interaction';
import { Lko, Ltip } from '../lib/labels';
import { useHeldTool } from '../lib/useChartNav';
import { useUI } from '../store';
import { downloadUrl } from '../lib/download';
import type { JobSnap } from '../api';

export type ValueKind = 'raw' | 'actual' | 'rel';
export type Place = 'dock' | 'float' | 'detach';
const VALUE_KINDS: [ValueKind, string][] = [['raw', 'value_measured'], ['actual', 'value_corrected'], ['rel', 'value_rel']];
const PLACES: [Place, string, string][] = [['dock', 'place_dock', '▤'], ['float', 'place_float', '▢'], ['detach', 'place_detach', '⧉']];
const TOOL_KEY: Record<Tool, string> = { select: 'tool_select', pan: 'tool_pan', zoom: 'tool_zoom' };
const PARITY_KEY: Record<Parity, string> = { all: 'parity_all', odd: 'parity_odd', even: 'parity_even' };

export function ChartTools({ name, value, tool, setTool, onFullRange, onValueFit, openBar, show, place, png, xlsx, children, compact = false, split = false, noParity = false }: {
  name: string; // test ids and use counts: "fprun", "fp" …
  value?: { cur: ValueKind; set: (v: ValueKind) => void; note?: Partial<Record<ValueKind, ReactNode>> };
  tool: Tool; setTool: (t: Tool) => void;
  onFullRange: () => void; onValueFit?: () => void; // (none: [값 맞춤] greyed — the chart's value axes are fixed)
  openBar?: { can: boolean; run: () => void }; // RC6 2 [Bar 보기]: an action on the chosen point / span (off with nothing chosen)
  show?: ReactNode; // the [표시 ▾] menu
  place?: { cur: Place; set: (p: Place) => void; allowed?: Place[] };
  png?: () => void; xlsx?: string;
  children?: ReactNode; // the chart's own items, after the common ones
  compact?: boolean; // a narrow window: the place buttons as icons
  split?: boolean; // RC6 7-0: [한 칸 | 두 칸] next to the parity choice, in 전체 only
  noParity?: boolean; // RC7 3-5: a chart without layers (the bar-axis tabs) — no 홀짝 choice
}) {
  const parity = useUI((s) => s.parity), paritySplit = useUI((s) => s.paritySplit);
  const set = useUI((s) => s.set);
  const held = useHeldTool();
  // v0.7.0 G2: the ribbon's 값 종류 · 층 · 확대 · 선택 call these same buttons' handlers (the chart touched last answers)
  const rowRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => { rootRef.current = rowRef.current?.parentElement ?? null; });
  useOfferMany({
    'chart.value.raw': value ? { run: () => value.set('raw'), on: value.cur === 'raw' } : null,
    'chart.value.actual': value ? { run: () => value.set('actual'), on: value.cur === 'actual' } : null,
    'chart.value.rel': value ? { run: () => value.set('rel'), on: value.cur === 'rel' } : null,
    'chart.parity.all': noParity ? null : { run: () => set({ parity: 'all' }), on: parity === 'all' },
    'chart.parity.odd': noParity ? null : { run: () => set({ parity: 'odd' }), on: parity === 'odd' },
    'chart.parity.even': noParity ? null : { run: () => set({ parity: 'even' }), on: parity === 'even' },
    'chart.tool.select': { run: () => setTool('select'), on: tool === 'select' },
    'chart.tool.pan': { run: () => setTool('pan'), on: tool === 'pan' },
    'chart.tool.zoom': { run: () => setTool('zoom'), on: tool === 'zoom' },
    'chart.full': { run: onFullRange },
    'chart.fit': { run: () => onValueFit?.(), off: onValueFit ? null : '이 차트의 값 축은 고정 — 맞출 것이 없음' },
    'chart.bar': openBar ? { run: openBar.run, off: openBar.can ? null : '먼저 점이나 구간을 고르세요' } : null,
  }, rootRef);
  const btn = (key: string, on: boolean, title: string, click: () => void, text: ReactNode, id: string) => (
    <button key={id} type="button" className={`btn sm${on ? ' primary' : ''}`} aria-pressed={on} data-testid={`${name}-${id}`} title={title}
      onClick={() => { countUse(`${name}.btn.${key}`); click(); }}>{text}</button>);
  return (
    <div ref={rowRef} className="row small chart-tools" data-testid={`${name}-tools`} data-order={[
      value ? 'value' : '', 'parity', 'tools', openBar ? 'open' : '', 'range', show ? 'show' : '', place ? 'place' : '', 'export', 'help'].filter(Boolean).join(',')}>
      {value && <span className="seg" role="group" aria-label="값 종류" data-testid={`${name}-value`} data-value={value.cur}>
        {VALUE_KINDS.map(([k, l]) => btn(`value_${k}`, value.cur === k, Ltip(l), () => value.set(k), <>{Lko(l)}{value.note?.[k]}</>, `value-${k}`))}
      </span>}
      {!noParity && <span className="seg" role="group" aria-label="홀짝" data-testid={`${name}-parity`} data-parity={parity}>
        {PARITY_LABELS.map(([k]) => btn(`parity_${k}`, parity === k, Ltip(PARITY_KEY[k]), () => set({ parity: k }), Lko(PARITY_KEY[k]), `parity-${k}`))}
      </span>}
      {split && parity === 'all' && <span className="seg" role="group" aria-label="전체 보기의 칸" data-testid={`${name}-split`} data-split={paritySplit ? 'two' : 'one'}>
        {btn('split_one', !paritySplit, '한 칸 — 홀수층과 짝수층을 한 값 축에', () => set({ paritySplit: false }), '한 칸', 'split-one')}
        {btn('split_two', paritySplit, '두 칸 — 위 홀수층 · 아래 짝수층, 칸마다 값 축(그 칸의 값이 80 %)', () => set({ paritySplit: true }), '두 칸', 'split-two')}
      </span>}
      <span className="seg" role="group" aria-label="도구" data-testid={`${name}-tool`} data-tool={tool} data-held={held ?? ''}>
        {TOOLS.map((t) => (
          <button key={t} type="button" className={`btn sm${tool === t ? ' primary' : ''}${held === t && tool !== t ? ' held' : ''}`} aria-pressed={tool === t}
            data-testid={`${name}-tool-${t}`} title={toolTip(t, Lko(TOOL_KEY[t]), Ltip(TOOL_KEY[t]))}
            onClick={() => { countUse(`${name}.tool.${t}`); setTool(t); }}>{Lko(TOOL_KEY[t])}</button>))}
      </span>
      {openBar && <span className="seg" role="group" aria-label="실행">
        <button type="button" className="btn sm" data-testid={`${name}-open-bar`} disabled={!openBar.can}
          title={openBar.can ? `${Ltip('tool_bar')} — 두 번 클릭 · 오른쪽 클릭 메뉴` : '먼저 점이나 구간을 고르세요'}
          onClick={() => { countUse(`${name}.btn.open_bar`); openBar.run(); }}>{Lko('tool_bar')}</button></span>}
      <span className="seg" role="group" aria-label="범위">
        {btn('full_range', false, `${Ltip('full_range')} — Home`, onFullRange, Lko('full_range'), 'full')}
        {onValueFit ? btn('value_fit', false, Ltip('value_fit'), onValueFit, Lko('value_fit'), 'fit')
          : <button type="button" className="btn sm" data-testid={`${name}-fit`} disabled title="이 차트의 값 축은 고정 — 맞출 것이 없음">{Lko('value_fit')}</button>}
      </span>
      {show && <ShowMenu name={name}>{show}</ShowMenu>}
      {place && <span className="seg" role="group" aria-label="창 방식" data-testid={`${name}-place`} data-place={place.cur}>
        {PLACES.filter(([k]) => !place.allowed || place.allowed.includes(k)).map(([k, l, icon]) => (
          btn(`place_${k}`, place.cur === k, Ltip(l), () => place.set(k), compact ? icon : `${icon} ${Lko(l)}`, `place-${k}`)))}
      </span>}
      {(png || xlsx) && <span className="row" style={{ gap: 2 }}>
        {png && btn('png', false, '그림 (PNG)', png, 'PNG', 'png')}
        {xlsx && <XlsxButton name={name} url={xlsx} />}
      </span>}
      <HelpButton name={name} />
      {children}
    </div>
  );
}

/** [표시 ▾]: what is drawn over the chart (closes on Esc or a click outside). */
export function ShowMenu({ name, children }: { name: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: Event) => { const d = ref.current; if (d?.open && !d.contains(e.target as Node)) d.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current) ref.current.open = false; };
    window.addEventListener('pointerdown', away); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, []);
  return (
    <details ref={ref} className="menu chart-show" data-testid={`${name}-show`} onPointerDown={(e) => e.stopPropagation()}>
      <summary className="btn sm" title={Ltip('show_menu')}>{Lko('show_menu')} ▾</summary>
      <div className="menu-pop">{children}</div>
    </details>
  );
}

/** [?] the controls on one page (RC5 2.2 · 2.3), in this computer's key names. */
function HelpButton({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const k = keyName();
  const rows: [string, string][] = [
    ['휠', '페이지 스크롤 (차트가 가로채지 않음)'],
    [`${k} + 휠`, interaction().axis_keys === 'screen' // RC6 6: which axis the zoom key takes on ④
      ? '마우스 위치를 중심으로 확대·축소 — 화면의 가로축: ③ bar · ④ 값(가로), 값 축 이름·눈금 위 = 값 축'
      : '마우스 위치를 중심으로 확대·축소 — 그림 위 = 주축(③ bar · ④ 층), 값 축 이름·눈금 위 = 값 축'],
    ['Shift + 휠', '값 축 확대·축소 — 마우스가 놓인 줄만, 마우스 위치 중심 (그 줄은 수동 🔒 · [값 맞춤] 으로 자동)'],
    ['[확대·축소] 를 고르고 휠', '확대·축소'],
    ['끌기', '고른 도구: [이동] 이동 · [확대·축소] 끈 범위로 확대 · [구간 선택] 구간을 고름 · [Bar 보기] 끈 구간을 ④ 에서 엶'],
    [`${k} + 끌기`, '끈 범위로 확대'],
    ['Shift + 끌기', '구간 선택'],
    ['Space + 끌기 · 휠 버튼 끌기', '이동'],
    ['클릭', '그 점(bar·층)을 선택 — 다시 눌러도 선택 유지, 다른 화면에도 표시'],
    ['두 번 클릭', '③ 그 bar·층을 ④ Bar 보기에서 열기 · ④ 그 층 상세'],
    ['Shift + 클릭', '앞서 클릭한 곳부터 여기까지 구간 선택'],
    [`${k} + 클릭`, '선택에 추가 (롤·카메라처럼 여러 개 고르는 곳)'],
    ['Esc', '선택 해제, 도구를 [이동] 으로'],
    ['Home', '전체 범위로'],
    ['← → / ↑ ↓', '주축 방향으로 한 칸 (③ bar, ④ 층)'],
    ['[ ]', '이전·다음 사건 (④)'],
  ];
  return (
    <span className="chart-help-wrap">
      <button type="button" className={`btn sm${open ? ' primary' : ''}`} data-testid={`${name}-help`} title={`${Ltip('help_keys')}`} aria-expanded={open}
        onClick={() => { countUse(`${name}.btn.help`); setOpen(!open); }}>?</button>
      {open && <div className="panel chart-help small" data-testid={`${name}-help-table`} role="dialog" aria-label="조작표">
        <div className="row" style={{ justifyContent: 'space-between' }}><b>{Lko('help_keys')}</b>
          <button type="button" className="btn sm" aria-label="닫기" onClick={() => setOpen(false)}>✕</button></div>
        <table className="tbl"><tbody>{rows.map(([a, b]) => <tr key={a}><td style={{ whiteSpace: 'nowrap' }}><b>{a}</b></td><td>{b}</td></tr>)}</tbody></table>
        <div className="muted">모든 동작은 위의 버튼만으로도 됩니다. 키·마우스 조합은 지름길입니다. ④ 3D 는 예외 — 끌기 = 회전, 휠 = 확대.</div>
      </div>}
    </span>
  );
}

/** The hint line under a chart (the same words everywhere). */
export function ChartHint({ main, testid, children }: { main: 'bar' | 'layer'; testid?: string; children?: ReactNode }) {
  return <span className="muted chart-hint" data-testid={testid}>{children ?? hintLine({ main })}</span>;
}

/** RC6 8.1 층별 값 [점 | 선 | 점 + 선 | 숨김] and "전체 보기에서 모든 층을 차례로 잇기" — one choice for every FP chart (③ · ④ ·
 *  the separate windows), kept in this browser. */
export function MarkChoice() {
  const mark = useUI((s) => s.fpMark), joinAll = useUI((s) => s.fpJoinAll), set = useUI((s) => s.set);
  return (
    <span className="row" style={{ gap: 6, flexWrap: 'wrap' }} data-testid="mark-choice" data-mark={mark}>
      <span className="muted" title={Ltip('mark_values')}>{Lko('mark_values')}</span>
      <span className="seg" role="group" aria-label={Lko('mark_values')}>
        {(['dot', 'line', 'both', 'hide'] as const).map((m) => <button key={m} type="button" className={mark === m ? 'on' : ''} data-testid={`fp-mark-${m}`} title={Ltip(`mark_${m}`)}
          onClick={() => { countUse(`mark.${m}`); keep('ui.fpMark', m === 'dot' ? null : m); set({ fpMark: m }); }}>{Lko(`mark_${m}`)}</button>)}
      </span>
      <label className="row" style={{ gap: 4 }} title={Ltip('join_all')}><input type="checkbox" data-testid="fp-join-all" checked={joinAll}
        onChange={(e) => { keep('ui.fpJoinAll', e.target.checked ? '1' : null); set({ fpJoinAll: e.target.checked }); }} /> {Lko('join_all')}</label>
    </span>
  );
}

/** RC7 1-1: the xlsx is made on the server — after 1 s "만드는 중 (n초)", after 3 s [취소] (ends at once); a failure is a notice. */
/** RC8 묶음 C (회사 B14): the two long files (the quality report, the run chart's values) are server jobs — the stage, n of
 *  total and the time left on the button, a cancel that stops the server, then the file. Other xlsx: fetched as before. */
function jobFor(url: string): { start: string; base: string; ds: string | null } | null {
  try {
    const u = new URL(url, window.location.origin), base = u.pathname.replace(/\/(reports\/quality|equipments\/[^/]+\/fp-run)\.xlsx$/, '');
    if (base === u.pathname) return null;
    const m = /\/equipments\/([^/]+)\/fp-run\.xlsx$/.exec(u.pathname);
    if (m) u.searchParams.set('eq', decodeURIComponent(m[1]));
    return { start: `${base}/jobs/xlsx/${m ? 'fp-run' : 'quality'}?${u.searchParams}`, base, ds: u.searchParams.get('dataset') };
  } catch { return null; }
}

export function XlsxButton({ name, url, label = 'xlsx', file, testid, title = '값 (xlsx)', style, cmd }: {
  name: string; url: string; label?: string; file?: string; testid?: string; title?: string; style?: CSSProperties; // (RC7 묶음 7: ② 품질 보고서 too)
  cmd?: string; // v0.7.0 G2: a ribbon command that is this button (besides 내보내기 › Excel 로)
}) {
  const [t0, setT0] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [snap, setSnap] = useState<JobSnap | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const jobId = useRef<string | null>(null);
  useEffect(() => { if (t0 == null) return undefined; const id = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(id); }, [t0]);
  useEffect(() => () => ctl.current?.abort(), []);
  const s = t0 == null ? 0 : (Date.now() - t0) / 1000;
  const jf = jobFor(url);
  const q = (path: string) => `${jf?.base}${path}${jf?.ds ? `?dataset=${encodeURIComponent(jf.ds)}` : ''}`;
  const go = () => {
    if (ctl.current) return;
    countUse(`${name}.btn.xlsx`);
    const c = new AbortController(); ctl.current = c; setT0(Date.now());
    const done = () => { ctl.current = null; jobId.current = null; setT0(null); setSnap(null); };
    if (!jf) { void downloadUrl(url, file ?? `${name}.xlsx`, c.signal).finally(done); return; }
    void (async () => {
      const r0 = await fetch(jf.start, { method: 'POST', signal: c.signal });
      if (!r0.ok) {  // (as downloadUrl: a server error is a notice in this window — the page and chart stay, 검토 R1-2)
        let detail = '';
        try { const j = await r0.json(); detail = typeof j?.detail === 'string' ? j.detail : ''; } catch { /* not JSON */ }
        useUI.getState().notify(`파일을 받지 못했습니다: 서버 응답 ${r0.status}${detail ? ` — ${detail}` : ''}`);
        return;
      }
      let st = await r0.json() as JobSnap;
      jobId.current = st.job_id; setSnap(st);
      while (st.status === 'running' && st.job_id && !c.signal.aborted) {
        await new Promise((r) => setTimeout(r, 400));
        st = await (await fetch(q(`/jobs/${st.job_id}`), { signal: c.signal })).json() as JobSnap;
        setSnap(st);
      }
      if (st.status === 'done' && st.job_id) await downloadUrl(q(`/jobs/${st.job_id}/file`), file ?? `${name}.xlsx`, c.signal);
      else if (st.status === 'failed') useUI.getState().notify(`파일을 받지 못했습니다: ${st.error ?? ''}`);
    })().catch(() => { /* cancelled · gone: said by the button going back */ }).finally(done);
  };
  useOffer('export.xlsx', go, t0 != null ? '만드는 중입니다' : null);
  useOffer(cmd ?? null, go, t0 != null ? '만드는 중입니다' : null);
  const cancel = () => {
    if (jobId.current && jf) void fetch(q(`/jobs/${jobId.current}/cancel`), { method: 'POST' }).catch(() => {});
    ctl.current?.abort();
  };
  const cur = snap?.stages?.find((x) => x.state === 'running');
  const left = snap?.eta_s != null ? ` · 남은 약 ${Math.max(1, Math.round(snap.eta_s))}초` : '';
  return <>
    <button type="button" className="btn sm" style={style} data-testid={testid ?? `${name}-xlsx`} data-href={url} title={title} disabled={t0 != null} onClick={go}
      data-job-stage={snap?.stage ?? ''}>
      {t0 != null && s >= 1 ? `${label} 만드는 중${cur ? ` — ${cur.label}${cur.total ? ` ${cur.n ?? 0}/${cur.total}` : ''}` : ''} (${Math.floor(s)}초${left})` : label}</button>
    {t0 != null && s >= 3 && <button type="button" className="btn sm" data-testid={`${testid ?? `${name}-xlsx`}-cancel`} onClick={cancel}>취소</button>}
  </>;
}
