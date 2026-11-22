// The mock-up of the frame (3-4) on the invented process (core/testkit — 지어낸 보기). Query: theme=dark|light ·
// layout=four|two|one · scene=normal|over|changing|stale|replaced|empty · measure=1 (canvases log their text).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Board, DetailPane, Explorer, Icon, Ribbon, SayLine, StatusLine, tip, TipHost, TitleLine, WindowBox, type Button, type Layout, type Row, type Tab, type WinState } from '../core/frame';
import { color, apply, theme as currentTheme } from '../core/style/theme';
import { act, keyOf, pickAt, resolve, type Ctx, type Resolved, type TargetRef, type TargetsModel, type Takes } from '../core/targets';
import { registerTerms, t } from '../core/terms';
import { makeTree, ref } from '../core/testkit/process';
import { copyText } from '../core/platform';
import { MemoryRouter } from 'react-router-dom';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { RollFpRun, type FrameBits } from '../views/roll/RollFpRun';

/** The colour and size step for rc8's drawing parts (3-5): names from core, 14 px names · 12 px ticks. */
const paint: Paint = { color: (n) => color(n), size: (r) => (r === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif" };
/** The real FP 연속 차트 on the synthetic dataset (made data only — never field data). */
const FP = { eq: 'EQ097', product: 'CM27', rolls: ['R09701000@20261109T0747', 'R09701001@20261110T1224', 'R09701002@20261111T1000'] };

registerTerms({
  'test.app': '창고 살핌',
  'test.tab.store': '창고',
  'test.tab.box': '상자',
  'test.group.see': '보기',
  'test.group.pick': '선택',
  'test.group.out': '내보내기',
  'test.win.line': '이어 그림',
  'test.win.tiles': '상자 견줌',
  'test.win.table': '물건 표',
  'test.win.scatter': '흩어 봄',
  'test.kind.shelf': '선반',
  'test.kind.box': '상자',
  'test.off.later': '다음 단계에서',
  'test.off.need': '상자 2개 이상 선택 — 지금 1개',
  'test.tool.zin': '확대·축소',
  'test.tool.pan': '이동',
  'test.tool.span': '선택',
  'test.one.scatter': '상자의 값을 두 축에 점으로 흩어 견줌',
}, 'test');

const tree = makeTree();
let idn = 0;
const ctx = (): Ctx => ({ at: Date.now(), by: 'mock', newId: () => `m${++idn}`, tree });

type Kind = { id: string; term: string; icon: string; takes: Takes };
const KINDS: Kind[] = [
  { id: 'line', term: 'test.win.line', icon: 'l1', takes: { unit: 'box', way: 'concat', fit: 'down', max: 8, over: 'refuse', order: 'tree' } },
  { id: 'tiles', term: 'test.win.tiles', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down', max: 6, over: 'page' } },
  { id: 'table', term: 'test.win.table', icon: 'xls', takes: { unit: 'shelf', way: 'pool', fit: 'both' } },
  { id: 'scatter', term: 'test.win.scatter', icon: 'img', takes: { unit: 'box', way: 'overlay', fit: 'down', max: 4, over: 'refuse' } },
];

const series = (seed: number, n = 120) => Array.from({ length: n }, (_, i) => Math.sin(i / 9 + seed) * 4 + Math.sin(i / 2.3 + seed * 3) * 0.8 + seed * 0.6);

/** A small canvas chart drawn from colour names only; with measure=1 it logs the text it draws. */
function Chart({ kind, units, cur }: { kind: string; units: TargetRef[]; cur: TargetRef | null }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 300, h: 200 });
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const r = window.devicePixelRatio || 1;
    c.width = size.w * r; c.height = size.h * r; c.style.width = `${size.w}px`; c.style.height = `${size.h}px`;
    const g = c.getContext('2d')!;
    g.setTransform(r, 0, 0, r, 0, 0);
    const log: { text: string; size: number; name: string }[] = [];
    const keep = () => {
      if (new URLSearchParams(location.search).get('measure') !== '1') return;
      const w = window as unknown as { __canvasText?: Record<string, unknown[]> };
      (w.__canvasText ??= {})[`${kind}:${units.length}`] = log;
    };
    const text = (s: string, x: number, y: number, name: string, px = 12) => {
      g.font = `400 ${px}px Pretendard, 'Malgun Gothic', sans-serif`; g.fillStyle = color(name); g.fillText(s, x, y); log.push({ text: s, size: px, name });
    };
    g.fillStyle = color('chart-paper'); g.fillRect(0, 0, size.w, size.h);
    const L = 44, B = 26, T = 8, R = 8, W = size.w - L - R, H = size.h - T - B;
    for (let i = 0; i <= 4; i++) {
      const y = T + (H * i) / 4;
      g.strokeStyle = color(i === 4 ? 'chart-rule-strong' : 'chart-rule-faint'); g.lineWidth = 1;
      g.beginPath(); g.moveTo(L, y + 0.5); g.lineTo(L + W, y + 0.5); g.stroke();
      text(String(8 - i * 4), 8, y + 4, 'chart-tick');
    }
    if (kind === 'table') { keep(); return; }
    const n = Math.max(1, units.length);
    if (kind === 'tiles') {
      units.forEach((u, i) => {
        const v = series(i + 1, 1)[0];
        const x = L + (W * i) / n + 6, w = W / n - 12, h = ((v + 4) / 12) * H;
        g.fillStyle = color(cur && keyOf(cur) === keyOf(u) ? 'chart-select' : 'chart-mark-plain'); g.fillRect(x, T + H - h, w, h);
        text(u.id, x, T + H + 18, 'chart-label', 14);
      });
      keep();
      return;
    }
    units.forEach((u, i) => {
      const ys = series(i + 1);
      g.strokeStyle = color(`series-${(i % 8) + 1}`); g.lineWidth = 1.5;
      g.beginPath();
      ys.forEach((v, k) => {
        const x = kind === 'line' ? L + (W * (i + k / ys.length)) / n : L + (W * k) / ys.length;
        const y = T + H - ((v + 4) / 12) * H;
        if (kind === 'scatter') { g.moveTo(x + 1.5, y); g.arc(x, y, 1.5, 0, Math.PI * 2); } else if (k) g.lineTo(x, y); else g.moveTo(x, y);
      });
      g.stroke();
      if (kind === 'line') text(u.id, L + (W * i) / n + 4, T + H + 18, 'chart-label', 14);
    });
    keep();
  }, [kind, units, cur, size]);
  return <div ref={box} style={{ position: 'absolute', inset: 0 }}><canvas ref={cv} data-chart={kind} /></div>;
}

function Table({ units }: { units: TargetRef[] }) {
  return (
    <table className="mock-table">
      <thead><tr><th className="t-strong">{t('test.kind.shelf')}</th><th className="t-strong">{t('test.kind.box')}</th><th className="t-strong">값</th></tr></thead>
      <tbody>{units.flatMap((u) => (tree.children(u, {}) ?? []).map((b, i) => (
        <tr key={keyOf(b)}><td className="t-body">{u.id}</td><td className="t-body">{b.id}</td><td className="t-body">{series(i + 1, 1)[0].toFixed(2)}</td></tr>
      )))}</tbody>
    </table>
  );
}

/** scene=states (UI_06 P-5): the windows show the answers a person meets — refused over · mixed · not found. */
function forced(r: Resolved, i: number): Resolved {
  if (i === 0) return { ...r, units: [], state: { k: 'over', n: 5, max: 4 } };
  if (i === 1) return { ...r, units: [], state: { k: 'mixed', by: 'shelf', groups: ['A', 'B'] } };
  if (i === 2) return { ...r, units: [], state: { k: 'gone', refs: [ref('box', 'A9'), ref('box', 'B7')] } };
  return r;
}

function stateOf(r: Resolved, openPicked: () => void = () => {}, unpick: () => void = () => {}): WinState {
  const s = r.state;
  if (s.k === 'ok') return { k: 'ok' };
  if (s.k === 'over') return r.units.length ? { k: 'ok' } : { k: 'say', term: 'core.state.over', slots: { n: s.n, max: s.max }, tone: 'warn', action: { term: 'core.detail.picked', run: openPicked } }; // (a refusing window: its way out is the picked tab — UI_06 Q2; paging only for kinds that page)
  if (s.k === 'mixed') return { k: 'say', term: 'core.state.mixed', slots: { kind: t(`test.kind.${s.by}`), n: s.groups.length }, tone: 'warn', action: { term: 'core.detail.picked', run: openPicked } };
  if (s.k === 'gone') return { k: 'say', term: 'core.state.gone', slots: { n: s.refs.length }, tone: 'warn', action: { term: 'core.cmd.unpick', run: unpick } };
  if (s.k === 'loading') return { k: 'say', term: 'core.state.loading', tone: 'wait' };
  if (s.k === 'few') return { k: 'say', term: 'core.state.few', slots: { min: s.min } };
  if (s.k === 'unfit') return { k: 'say', term: 'core.state.unfit', slots: { n: s.refs.length } };
  return { k: 'say', term: `core.state.${s.k}` };
}

export function MockApp({ q }: { q: URLSearchParams }) {
  const scene = q.get('scene') ?? 'normal';
  const layout = (q.get('layout') as Layout) ?? 'four';
  const [model, setModel] = useState<TargetsModel>(() => ({
    sets: { s1: { id: 's1', origin: { how: 'explorer' }, members: scene === 'empty' ? [] : scene === 'over' ? [ref('store', 'st1')] : [ref('shelf', 'A'), ref('shelf', 'B')],
      cur: scene === 'empty' ? null : ref('box', 'A2'), span: null, fence: {}, kept: false, at: 0, by: 'mock' } },
    groups: { g: { target: 's1', back: [] } },
  }));
  const [open, setOpen] = useState<Set<string>>(new Set(['st1/store:st1', 'st1/shelf:A']));
  const [active, setActive] = useState(0);
  const [say, setSay] = useState<{ text: string } | undefined>(scene === 'replaced' ? { text: t('core.say.replaced', { n: 2 }) } : undefined);
  const [th, setTh] = useState(currentTheme());
  const [detail, setDetail] = useState(q.get('detail') !== '0');
  const [bits, setBits] = useState<Record<string, FrameBits>>({});
  const strip = q.get('strip') === '1';
  const merged = q.get('merge') === '1'; // S3-34: the chart's inner rows hidden — its tools in the frame
  // fpscroll=1: scroll each real chart's box down to the chart once it is drawn (to measure the canvas text)
  useEffect(() => {
    if (q.get('fpscroll') !== '1') return;
    const t = setInterval(() => {
      for (const el of document.querySelectorAll<HTMLElement>('.mock-fp')) {
        const c = el.querySelector('.axis-head, [data-testid=fprun-head]');
        if (c) el.scrollTop = c.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 4;
      }
    }, 300);
    return () => clearInterval(t);
  }, [q]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === '.') { e.preventDefault(); setDetail((v) => !v); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const set = model.sets[model.groups.g.target];

  const rows = useMemo(() => {
    const out: Row[] = [];
    const walk = (r: TargetRef, depth: number) => {
      const kids = r.kind === 'item' ? [] : tree.children(r, {}) ?? [];
      const k = keyOf(r);
      out.push({ key: k, depth, label: r.kind === 'store' ? '창고 1' : r.id, icon: r.kind === 'store' ? 'db' : r.kind === 'shelf' ? 'folder' : undefined,
        count: kids.length || undefined, open: open.has(k), leaf: !kids.length, picked: set.members.some((m) => keyOf(m) === k), cur: !!set.cur && keyOf(set.cur) === k });
      if (open.has(k)) for (const c of kids) walk(c, depth + 1);
    };
    walk(ref('store', 'st1'), 0);
    return out;
  }, [open, set]);
  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);
  const refOf = (k: string): TargetRef => { const [root, rest] = k.split('/'); const [kind, id] = rest.split(':'); return { root, kind, id }; };

  const tabs: Tab[] = [
    { id: 'file', term: 'core.tab.file', groups: [] },
    { id: 'home', term: 'core.tab.home', groups: [
      { term: 'test.group.see', buttons: [
        { id: 'line', icon: 'l1', term: 'test.win.line', big: true, on: true }, { id: 'tiles', icon: 'l22', term: 'test.win.tiles', big: true },
        { id: 'table', icon: 'xls', term: 'test.win.table', big: true }, { id: 'scatter', icon: 'img', term: 'test.win.scatter', big: true, off: 'test.off.need', one: 'test.one.scatter' },
      ] },
      { term: 'test.group.pick', buttons: [{ id: 'unpick', icon: 'x', term: 'core.cmd.unpick', key: 'Esc' }, { id: 'fit', icon: 'fit', term: 'core.cmd.fit', key: 'Home' }] },
      { term: 'test.group.out', buttons: [{ id: 'copy', icon: 'copy', term: 'core.cmd.copy' }, { id: 'img', icon: 'export', term: 'core.cmd.download' }] },
    ] },
    { id: 'store', term: 'test.tab.store', groups: [] },
    { id: 'box', term: 'test.tab.box', groups: [] },
    { id: 'view', term: 'core.tab.view', groups: [] },
    { id: 'tools', term: 'core.tab.tools', groups: [] },
    { id: 'help', term: 'core.tab.help', groups: [] },
  ];
  const copyValues = async () => {
    const text = set.members.map((m) => m.id).join('\t');
    const r = await copyText(text);
    (window as unknown as { __copied?: unknown }).__copied = { ...r, text };
    setSay({ text: r.ok ? `복사했습니다 (${r.how})` : `복사하지 못했습니다 — ${r.reason ?? ''}` });
  };
  const tools: Button[] = [
    { id: 'fit', icon: 'fit', term: 'core.cmd.fit', key: 'Home' }, { id: 'zin', icon: 'zin', term: 'test.tool.zin', key: 'Ctrl + 휠' }, { id: 'pan', icon: 'pan', term: 'test.tool.pan', key: 'Shift + 끌기' },
    { id: 'span', icon: 'span', term: 'test.tool.span', on: true }, { id: 'copy', icon: 'copy', term: 'core.cmd.copy', run: () => { void copyValues(); } },
    { id: 'img', icon: 'export', term: 'core.cmd.download' },
  ];
  const kinds = layout === 'one' ? KINDS.slice(0, 1) : layout === 'two' ? KINDS.slice(0, 2) : KINDS;
  const res = kinds.map((k) => resolve(set, k.takes, { set: 'follow', pick: 'all' }, tree));

  return (
    <MemoryRouter>
    <div className={`core-root core-frame${merged ? ' merged' : ''}`}>
      {(() => { const right = <>
        <button type="button" {...tip({ name: t('core.cmd.detailToggle'), key: 'Ctrl + .' })} onClick={() => setDetail((v) => !v)} data-cmd="detail.toggle">
          <Icon name="sbr" size={16} /><span className="t-body">{t('core.detail')}</span>
        </button>
        <button type="button" onClick={() => { const n = th === 'dark' ? 'light' : 'dark'; apply(n); setTh(n); }}>
          <Icon name={th === 'dark' ? 'moon' : 'sun'} size={16} /><span className="t-body">{t(th === 'dark' ? 'core.theme.dark' : 'core.theme.light')}</span>
        </button></>;
        // merge=1: the title line in the tab row (UI_06 P-1 ~ P-4)
        return merged ? <Ribbon tabs={tabs} head={{ app: t('test.app'), right }} /> : <><TitleLine app={t('test.app')} right={right} /><Ribbon tabs={tabs} /></>; })()}
      <Explorer rows={rows} onToggle={(k) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
        onRow={(k, mods) => {
          const r = pickAt(model, 'g', refOf(k), mods, ctx());
          setModel(r.model);
          setSay(r.said?.k === 'replaced' ? { text: t('core.say.replaced', { n: r.said.n }) } : undefined);
          void byKey;
        }} />
      <Board layout={layout} over={<SayLine say={say ? { ...say, undo: () => { setModel(act(model, 'g', { op: 'back' }, ctx()).model); setSay(undefined); } } : undefined} />}>
        {kinds.map((k, i) => {
          const r = res[i];
          const units = r.units.map((u) => u.ref);
          return (
            <WindowBox key={k.id} icon={k.icon} name={q.get('body') === 'fp' ? 'FP 연속 차트' : t(k.term)} active={i === active} onFocus={() => setActive(i)}
              summary={q.get('body') === 'fp' ? 'EQ097 · CM27 · 롤 3' : set.members.map((m) => m.id).join(' · ')} count={q.get('body') === 'fp' ? 3 : r.n.units} sync={i < 2 ? 'A' : undefined}
              line={strip && bits[k.id] ? bits[k.id].line ?? undefined : i === 0 ? '평균 3.21 · 선택 A2' : undefined}
              tools={strip && bits[k.id] ? bits[k.id].tools.map((f) => ({ id: f.id, icon: f.icon ?? '', term: '', label: f.text ?? f.title, words: !!f.text, on: f.on, run: f.run })) : tools}
              state={q.get('body') === 'fp' ? { k: 'ok' } : stateOf(scene === 'states' ? forced(r, i) : r, () => setDetail(true), () => setSay({ text: t('core.cmd.unpick') }))}
              changing={scene === 'changing' && i === 1} stale={(scene === 'stale' && i === 2) || scene === 'notes'}
              notes={[ // UI_06 9장 — in order; scene=notes shows all three (P-7)
                ...(r.left.outside.length || scene === 'notes' ? [{ id: 'outside', text: t('core.left.outside', { n: r.left.outside.length || 3 }), short: { name: t('core.left.outside', { n: r.left.outside.length || 3 }), text: t('core.left.outside.short', { n: r.left.outside.length || 3 }) }, late: true }] /* short only when still cut — after the thinning note; UI_06 9장 says never: asked as P-7's question */ : []),
                ...((strip && bits[k.id]?.status) || scene === 'notes' ? [{ id: 'thinned', text: t('core.left.thinned'), short: { name: t('core.left.thinned.name'), one: t('core.left.thinned.one') } }] : []),
              ]}>
              {q.get('body') === 'fp' ? (
                <PaintProvider value={paint}><div className="mock-fp">
                  <RollFpRun key={th} eq={FP.eq} product={FP.product} rolls={FP.rolls} selUid={null} onBar={() => {}} here="dock"
                    chrome={strip ? 'frame' : 'own'} onFrame={(f) => setBits((b) => ({ ...b, [k.id]: f }))} onOptions={() => setDetail(true)} />
                </div></PaintProvider>
              ) : k.id === 'table' ? <Table units={units} /> : <Chart kind={k.id} units={units} cur={set.cur} />}
            </WindowBox>
          );
        })}
      </Board>
      <DetailPane open={detail} line={set.cur ? `상자 ${set.cur.id} — 평균 3.21` : t('core.state.empty')}
        rows={[['선반', set.members.map((m) => m.id).join(' · ') || '—'], ['상자 수', String(res[0]?.n.units ?? 0)], ['들어온 날', '2026-01-02'], ['물건', '2'], ['값의 폭', '−0.8 ~ 4.6']]} />
      <TipHost />
      <StatusLine items={[t('core.status.ready'), t('core.status.jobs', { n: 0 }), th === 'dark' ? t('core.theme.dark') : t('core.theme.light')]} />
    </div>
    </MemoryRouter>
  );
}
