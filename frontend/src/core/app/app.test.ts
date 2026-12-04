// The frame's pure parts (review S4-14 — moved out of FrameApp to be tested): the set made when there is none ·
// emptying keeps one step back · a resolve state as a command's reason · the menu lines in the frame's order for the
// pressed kind · the default open command off until something is chosen, then by the resolve.
import { describe, expect, it } from 'vitest';
import { defineCommands, offOf, type CmdCtx } from '../commands';
import { ref } from '../testkit/process';
import { t } from '../terms';
import { testApp } from '../testkit/app';
import { defineKinds } from '../windows/kind';
import { frameCommands, MENU_MAX, menuGroups, type Deps } from './commands';
import { emptiedModel, ensureSet, offForState } from './selection';

let n = 0;
const id = () => `s${++n}`;

describe('the set and emptying (#29)', () => {
  it('a fresh workspace gets an empty set for the group; an existing one is kept', () => {
    const tm = ensureSet({ sets: {}, groups: {} }, 'g1', id);
    const sid = tm.groups.g1.target;
    expect(tm.sets[sid].members).toEqual([]);
    expect(ensureSet(tm, 'g1', id)).toBe(tm);
  });
  it('emptying: the members go one step back (20 kept); nothing to empty leaves back as it was', () => {
    const tm0 = ensureSet({ sets: {}, groups: {} }, 'g1', id);
    const sid = tm0.groups.g1.target;
    const tm = { ...tm0, sets: { [sid]: { ...tm0.sets[sid], members: [ref('box', 'A1'), ref('box', 'A2')], cur: ref('box', 'A1') } } };
    const e = emptiedModel(tm, 'g1', id);
    expect(e.n).toBe(2);
    expect(e.model.sets[sid]).toMatchObject({ members: [], cur: null, span: null });
    expect(e.model.groups.g1.back[0].members.map((m) => m.id)).toEqual(['A1', 'A2']);
    expect(emptiedModel(e.model, 'g1', id)).toMatchObject({ n: 0, model: { groups: { g1: { back: e.model.groups.g1.back } } } });
  });
});

describe('a resolve state as a reason (ARCH_05 6.4)', () => {
  it('ok · empty · loading can run; the others say why with their numbers', () => {
    expect([offForState({ k: 'ok' }), offForState({ k: 'empty' }), offForState({ k: 'loading' })]).toEqual([null, null, null]);
    expect(offForState({ k: 'over', n: 25, max: 20 })).toEqual({ term: 'core.state.over', slots: { n: 25, max: 20 } });
    expect(offForState({ k: 'few', min: 2 })).toEqual({ term: 'core.state.few', slots: { min: 2 } });
    expect(offForState({ k: 'otherRoot' })).toBe('core.state.otherRoot');
  });
  it('rc5 #4: mixed groups a kind splits on one sheet can run; refused ones say why', () => {
    expect(offForState({ k: 'mixed', by: 'shelf', groups: ['a', 'b'], split: true })).toBeNull();
    expect(offForState({ k: 'mixed', by: 'shelf', groups: ['a', 'b'] })).toEqual({ term: 'core.state.mixed', slots: { kind: 'shelf', n: 2 } });
  });
});

describe('the frame\'s commands and the menu (UI_07 E-60 ~ E-75)', () => {
  const deps = (more: Partial<Deps> = {}): Deps => ({
    def: testApp(), offFor: () => null, open: () => {}, pick: () => {}, pickAll: () => {}, isMember: () => false, unpick: () => {},
    pickBelow: () => {}, page: () => {}, copyName: () => {}, isLeaf: (r) => r.kind === 'item', lookAt: () => {}, arr: null, arrange: () => {},
    explorerShown: true, toggleExplorer: () => {}, detailOpen: false, toggleDetail: () => {}, th: 'dark', toTheme: () => {}, presenting: false, togglePresent: () => {}, folded: false, toggleFold: () => {},  startOpen: () => {}, findFocus: () => {}, ...more,
  });
  const c0: CmdCtx = { win: null, members: [] };
  it('open.default: off "choose first" with nothing chosen; then the resolve decides', () => {
    const c = defineCommands(frameCommands(deps({ offFor: (refs) => (refs.length > 1 ? { term: 'core.state.over', slots: { n: refs.length, max: 1 } } : null) })));
    const d = c.get('open.default')!;
    expect(c.forKey('Enter')?.id).toBe('open.default'); // (S5-33 §3: Enter in a window opens as in the tree)
    expect(d.when?.(c0)).toBe('core.open.pickFirst');
    expect(d.when?.({ win: null, members: [ref('shelf', 'A')] })).toBeNull();
    expect(d.when?.({ win: null, members: [ref('shelf', 'A'), ref('shelf', 'B')] })).toMatchObject({ term: 'core.state.over' });
  });
  it('the app\'s gate over a kind\'s open line (7단계 차례 0 걸음 2-1): off with its words everywhere · left out of a quick menu · null = the resolve decides', () => {
    const app = testApp(), k = app.kinds.list[0].id, k2 = app.kinds.list[1]?.id;
    const menuIds = (c: ReturnType<typeof defineCommands>) => menuGroups(c, c0, ref('item', 'A1'), () => {}).flat().flatMap((l) => [l.id, ...(l.sub ?? []).map((x) => x.id)]);
    const free = defineCommands(frameCommands(deps({ def: app })));
    expect(menuIds(free)).toContain(`open.${k}`);
    const gated = defineCommands(frameCommands(deps({ def: { ...app, gate: (kind) => (kind === k ? { off: 'test.gate.why', hide: true } : null) }, offFor: () => 'test.resolve.why' })));
    expect(gated.get(`open.${k}`)!.when?.({ win: null, members: [ref('item', 'A1')] })).toBe('test.gate.why'); // (the ribbon · the search: listed, off — the gate's words before the resolve's)
    expect(menuIds(gated)).not.toContain(`open.${k}`);
    // (a place's menu: the other kinds under one line — the gated one is not among them either)
    const others = (c: ReturnType<typeof defineCommands>) => menuGroups(c, { ...c0, kind: 'grid' }, ref('item', 'A1'), () => {}, 'cell', undefined, undefined, () => 'none').flat().find((l) => l.id === 'open.other')?.sub?.map((x) => x.id) ?? [];
    expect(others(free)).toContain(`open.${k}`);
    expect(others(gated)).not.toContain(`open.${k}`);
    if (k2) { expect(gated.get(`open.${k2}`)!.when?.({ win: null, members: [ref('item', 'A1')] })).toBe('test.resolve.why'); expect(menuIds(gated)).toContain(`open.${k2}`); }
  });
  it('홈 holds the kinds the app names (검토 S7-58 §4 — none named: every kind, as before)', () => {
    const app = testApp(), [k1, k2] = app.kinds.list.map((k) => k.id);
    const onHome = (c: ReturnType<typeof defineCommands>, id: string) => [c.get(`open.${id}`)!.place!.ribbon].flat().some((r) => r?.tab === 'tab.home');
    const all = defineCommands(frameCommands(deps({ def: app }))), some = defineCommands(frameCommands(deps({ def: { ...app, homeKinds: [k1] } })));
    expect([onHome(all, k1), onHome(all, k2), onHome(some, k1), onHome(some, k2)]).toEqual([true, true, true, false]);
    expect(some.get(`open.${k2}`)!.place!.search).toBe(true); // (still found by the search)
  });
  it('the app\'s gate gives parts → the open line opens them side by side, said · its label says how many (S7-57d — the frame judges nothing)', () => {
    const app = testApp(), k = app.kinds.list[0].id, parts = [[ref('item', 'A1')], [ref('item', 'B1')]];
    const opened: unknown[] = [], said: string[] = [];
    const c = defineCommands(frameCommands(deps({ def: { ...app, gate: (kind) => (kind === k ? { off: null, hide: false, side: parts } : null) }, offFor: () => 'test.resolve.why', openSide: (kk, p) => { opened.push([kk.id, p.length]); } })));
    const ctx = { win: null, members: [ref('item', 'A1'), ref('item', 'B1')], say: (x: string) => said.push(x) };
    const line = c.get(`open.${k}`)!;
    expect(line.when?.(ctx)).toBeNull(); // (not the resolve's refusal)
    line.run(ctx);
    expect([opened, said.length, String(line.label?.(ctx))]).toEqual([[[k, 2]], 1, expect.stringContaining('2')]);
  });
  it('the menu: groups open → pick → edit → other; the add line names itself by membership; a leaf has nothing below', () => {
    const c = defineCommands(frameCommands(deps({ isMember: (r) => r.id === 'A1' })));
    const ran: string[] = [];
    const g = menuGroups(c, c0, ref('item', 'A1'), (x) => ran.push(x));
    const ids = g.map((x) => x.map((l) => l.id));
    expect(ids[0][0]).toMatch(/^open\./);
    expect(ids[2]).toEqual(['pick.this', 'pick.toggle', 'pick.below', 'pick.clear']);
    expect(ids[3]).toEqual(['copy.name']);
    expect(ids[4]).toEqual([]); // (검토 S7-104 §2: '속성' goes with '상세 보기' — one line '상세 ▸' in the open group)
    const det = g[0].find((l) => l.id === 'detail'); expect(det?.sub?.map((l) => l.id)).toEqual(['detail.show', 'detail.props']);
    const lines = g.flat();
    expect(lines.find((l) => l.id === 'pick.toggle')?.text).toBe('선택에서 빼기');
    expect(lines.find((l) => l.id === 'pick.below')?.off).toBe('아래에 고를 것이 없습니다');
    expect(lines.find((l) => l.id === 'pick.clear')?.off).toBe('선택한 것이 없습니다');
    lines.find((l) => l.id === 'pick.this')!.run();
    expect(ran).toEqual(['pick.this']);
  });
  it('걸음 2-2: a target\'s menu — the other kinds\' open lines one line per analysis (the kind\'s own tab, named as the tab), a kind without a tab under 다른 분석에서 열기; four or fewer stay lines', () => {
    const base = testApp(), k0 = base.kinds.list[0];
    const mk = (id: string, tab?: string) => ({ ...k0, id, done: true, ribbon: tab ? [{ tab, group: 'test.g', big: true }] : undefined });
    const kinds = defineKinds([mk('a1', 'tab.a'), mk('a2', 'tab.a'), mk('a3', 'tab.a'), mk('a4', 'tab.a'), mk('a5', 'tab.a'), mk('b1', 'tab.b'), mk('b2', 'tab.b'), mk('loose')]);
    const tabs = [{ id: 'tab.a', term: 'test.win.tiles' }, { id: 'tab.b', term: 'test.win.table' }];
    const c = defineCommands(frameCommands(deps({ def: { ...base, kinds, tabs } })));
    const open = menuGroups(c, c0, ref('box', 'A1'), () => {}, undefined, undefined, kinds, () => 'a1', tabs)[0].filter((l) => l.id.startsWith('open.') && l.id !== 'open.default' && l.id !== 'open.newWin'); // (the default line — Enter's — stays first, as before)
    expect(open.map((l) => [l.id, (l.sub ?? []).map((x) => x.id)])).toEqual([
      ['open.a1', []], ['open.in.tab.a', ['open.a2', 'open.a3', 'open.a4', 'open.a5']], ['open.in.tab.b', ['open.b1', 'open.b2']], ['open.other', ['open.loose']]]);
    expect([open[1].text, open[3].text]).toEqual([t('test.win.tiles'), '다른 분석에서 열기']); // (named as the tab — its term)
    // (an analysis whose lines are all left out has no line: tab.b's kinds gated away)
    const gated = defineCommands(frameCommands(deps({ def: { ...base, kinds, tabs, gate: (k) => (k.startsWith('b') ? { off: 'test.why', hide: true } : null) } })));
    expect(menuGroups(gated, c0, ref('box', 'A1'), () => {}, undefined, undefined, kinds, () => 'a1', tabs)[0].map((l) => l.id).filter((x) => x.startsWith('open.in.'))).toEqual(['open.in.tab.a']);
    // (a kind with buttons on two tabs: under its own first tab — not the first in the tabs' order)
    const two = defineKinds([mk('a1', 'tab.a'), mk('a2', 'tab.a'), mk('a3', 'tab.a'), mk('a4', 'tab.a'), mk('b1', 'tab.b'), { ...mk('b2', 'tab.b'), ribbon: [{ tab: 'tab.b', group: 'test.g', big: true }, { tab: 'tab.a', group: 'test.g', big: true }] }]);
    const ct = defineCommands(frameCommands(deps({ def: { ...base, kinds: two, tabs } })));
    expect(menuGroups(ct, c0, ref('box', 'A1'), () => {}, undefined, undefined, two, () => 'a1', tabs)[0].find((l) => l.id === 'open.in.tab.b')?.sub?.map((x) => x.id)).toEqual(['open.b1', 'open.b2']);
    // (few kinds: as before — plain lines)
    const few = defineKinds([mk('a1', 'tab.a'), mk('a2', 'tab.a'), mk('b1', 'tab.b')]);
    const cf = defineCommands(frameCommands(deps({ def: { ...base, kinds: few, tabs } })));
    expect(menuGroups(cf, c0, ref('box', 'A1'), () => {}, undefined, undefined, few, () => 'a1', tabs)[0].filter((l) => l.id.startsWith('open.') && l.id !== 'open.default' && l.id !== 'open.newWin').map((l) => l.id)).toEqual(['open.a1', 'open.a2', 'open.b1']);
  });
  it('review S7-12 §1: a place\'s menu — the lines of that place first (right under the head), then open · 넘기기; a line of another place not listed', () => {
    const base = testApp();
    const at = (id: string, menu: 'pick' | 'edit', where: string) => ({ id, term: 'test.win.tiles', scope: 'window' as const, run: () => {}, place: { menu, placeOnly: true, at: [where] } });
    const c = defineCommands([...frameCommands(deps({ def: base })), at('spot.pick', 'pick', 'spot'), at('spot.copy', 'edit', 'spot'), at('cell.copy', 'edit', 'cell'),
      { id: 'whole', term: 'test.win.tiles', scope: 'window' as const, run: () => {}, place: { menu: 'other' as const, placeOnly: true, at: ['spot', 'empty'] } }]);
    const g = menuGroups(c, { ...c0, win: 'w', inWindow: true }, ref('box', 'A1'), () => {}, 'spot');
    expect([g[0].map((l) => l.id), g.flat().some((l) => l.id === 'cell.copy'), g.slice(1).flat().some((l) => l.id === 'whole')]).toEqual([['spot.pick', 'spot.copy'], false, true]); // (a line also on the empty place: the window's — not lifted)
  });
  it('걸음 2-3: the lines that carry the pick elsewhere (menu: pass) — one 넘기기 line after the open lines, they under it; an off one is not listed; none on: no line', () => {
    const base = testApp();
    const pass = (id: string, off: string | null) => ({ id, term: 'test.win.tiles', scope: 'app' as const, when: () => off, run: () => {}, place: { menu: 'pass' as const } });
    const c = defineCommands([...frameCommands(deps({ def: base })), pass('go.a', null), pass('go.b', 'test.why'), pass('go.c', null)]);
    const g = menuGroups(c, c0, ref('box', 'A1'), () => {});
    expect(g[1].map((l) => [l.id, l.text, (l.sub ?? []).map((x) => x.id)])).toEqual([['pass', '넘기기', ['go.a', 'go.c']]]);
    const none = defineCommands([...frameCommands(deps({ def: base })), pass('go.b', 'test.why')]);
    expect(menuGroups(none, c0, ref('box', 'A1'), () => {})[1]).toEqual([]);
  });
  it('step 15: a kind not done goes to the old frame (marked) in a build given out — opens (marked) in a build for the work · a done kind just opens', () => {
    const base = testApp(), k0 = base.kinds.list[0];
    const sent: string[] = [], opened: string[] = [];
    const kinds = defineKinds([{ ...k0, id: 'later', toOld: () => { sent.push('later'); } }, { ...k0, id: 'ready', done: true, toOld: () => { sent.push('ready'); } }]);
    const run = (unfinished: boolean) => {
      const c = defineCommands(frameCommands(deps({ def: { ...base, kinds, oldBadge: 'test.old', unfinished: () => unfinished }, open: (k) => { opened.push(k); } })));
      const later = c.get('open.later')!, ready = c.get('open.ready')!;
      later.run({ ...c0, members: [ref('box', 'A1')] }); ready.run({ ...c0, members: [ref('box', 'A1')] });
      return [later.badge, ready.badge];
    };
    expect(run(false)).toEqual(['test.old', undefined]);
    expect([sent, opened]).toEqual([['later'], ['ready']]);
    expect(run(true)).toEqual(['core.badge.making', undefined]);
    expect([sent, opened]).toEqual([['later'], ['ready', 'later', 'ready']]);
  });
  it('NOTE_1125 8.5: a place\'s menu — the lines of that place (and the target\'s when one is under the pointer) · a kind\'s options at every place of its window · off lines dimmed with the reason · "이것들을 고름" picks the place\'s targets', () => {
    const base = testApp(), k0 = base.kinds.list[0];
    const kinds = defineKinds([{ ...k0, id: 'grid', commands: [
      { id: 'grid.full', term: 'core.menu.copy', scope: 'window', needs: 'view', place: { menu: 'other', at: ['cell', 'empty'] } },
      { id: 'grid.clear', term: 'core.menu.copy', scope: 'window', needs: 'view', place: { menu: 'pick', at: ['region'] }, when: () => 'core.explorer.nothing' },
    ] }]);
    const picked: string[][] = [];
    const c = defineCommands(frameCommands(deps({ def: { ...base, kinds }, pickAll: (refs) => { picked.push(refs.map((r) => r.id)); } })));
    const ids = (place: string, hit: ReturnType<typeof ref> | null, hits?: ReturnType<typeof ref>[]) => menuGroups(c, { ...c0, kind: 'grid' }, hit, () => {}, place, hits).flat().map((l) => l.id);
    expect(ids('empty', null)).toContain('grid.full');
    expect(ids('empty', null)).not.toContain('pick.this'); // (no target: no target lines)
    expect(ids('cell', ref('item', 'A1'))).toEqual(expect.arrayContaining(['grid.full', 'pick.this']));
    expect(ids('region', ref('item', 'A1'), [ref('item', 'A1'), ref('item', 'A2')])).toEqual(expect.arrayContaining(['pick.these', 'grid.clear']));
    expect(ids('region', null, [])).not.toContain('grid.full');
    const reg = menuGroups(c, { ...c0, kind: 'grid' }, null, (id, _h, more) => { const x = c.get(id)!; x.run({ ...c0, ...more }); }, 'region', [ref('item', 'A1'), ref('item', 'A2')]).flat();
    expect(reg.find((l) => l.id === 'grid.clear')?.off).toBe('선택한 것이 없습니다');
    reg.find((l) => l.id === 'pick.these')!.run();
    expect(picked).toEqual([['A1', 'A2']]);
    expect(ids('cell', ref('item', 'A1')).length).toBeLessThanOrEqual(12);
  });
  it('NOTE_1125 8.4: Enter opens the first window of the target\'s kind (none listed: the list\'s first)', () => {
    const base = testApp(), k0 = base.kinds.list[0];
    const kinds = defineKinds([{ ...k0, id: 'one' }, { ...k0, id: 'two', term: 'core.menu.copy' }]);
    const opened: string[] = [];
    const c = defineCommands(frameCommands(deps({ def: { ...base, kinds, firstOf: { item: 'two' } }, open: (k) => { opened.push(k); } })));
    const d = c.get('open.default')!;
    d.run({ ...c0, members: [ref('item', 'A1')], hit: ref('item', 'A1') });
    d.run({ ...c0, members: [ref('shelf', 'A')], hit: ref('shelf', 'A') });
    expect(opened).toEqual(['two', 'one']);
  });
  it('걸음 2-5 ② (U-129): a menu over twelve — the window kind\'s own lines one line (more than two of them) · then the pick lines one line; under twelve: as before', () => {
    const base = testApp(), kind = base.kinds.list[0].id;
    const own = (i: number) => ({ id: `opt.${kind}.o${i}`, term: 'test.win.tiles', scope: 'window' as const, of: kind, run: () => {}, place: { menu: 'other' as const } });
    const cmdOfKind = { id: 'act.x', term: 'test.win.table', scope: 'window' as const, of: kind, run: () => {}, place: { menu: 'other' as const } }; // (a command of the kind — an action, not a way of showing: never folded)
    // (two of them a value list — one line, its values under it: its head is no command of the kind; it is one of the own lines too)
    const val = (v: string) => ({ ...own(9), id: `opt.${kind}.v.${v}`, parent: { id: `opt.${kind}.v`, term: 'test.win.table' } });
    const edit = { id: 'edit.x', term: 'test.win.table', scope: 'app' as const, run: () => {}, place: { menu: 'edit' as const } }; // (a second edit line — beside the name copy)
    const big = defineCommands([...frameCommands(deps({ def: base, isMember: (r) => r.id === 'A1' })), ...[0, 1, 2, 3, 4].map(own), val('a'), val('b'), edit, cmdOfKind]);
    const ids = (extra: number) => menuGroups(big, { ...c0, kind }, ref('item', 'A1'), () => {}, undefined, undefined, undefined, undefined, undefined, extra).map((g) => g.map((l) => [l.id, (l.sub ?? []).length]));
    const g = ids(0), flat = g.flat();
    expect(g[4][0]).toEqual(['own', 6]); // (five own lines and a value list → one)
    expect(flat.filter(([id]) => String(id).startsWith(`opt.${kind}.`)).length).toBe(0); // (none of them left at the top)
    expect(flat.some(([id]) => id === 'act.x')).toBe(true); // (the kind's command stays at the top)
    expect(flat.length).toBeLessThanOrEqual(MENU_MAX);
    // (the frame's lines after them push it over: the pick lines go under one line too)
    const g2 = ids(MENU_MAX);
    expect(g2[2]).toEqual([['pick', 4]]);
    // (still over: the edit lines too — one line each step, and only while it is over)
    const g3 = ids(MENU_MAX + 5);
    expect([g3[2], g3[3]]).toEqual([[['pick', 4]], [['edit', 2]]]);
    // (far over: the kind's own commands too — one line '이 창에서'; the options line stays its own)
    const far = defineCommands([...frameCommands(deps({ def: base, isMember: (r) => r.id === 'A1' })), ...[0, 1, 2, 3, 4].map(own), edit, cmdOfKind, { ...cmdOfKind, id: 'act.y' }]);
    const gf = menuGroups(far, { ...c0, kind }, ref('item', 'A1'), () => {}, undefined, undefined, undefined, undefined, undefined, MENU_MAX + 8)[4].map((l) => [l.id, (l.sub ?? []).length]);
    expect(gf.slice(0, 2)).toEqual([['ownCmd', 2], ['own', 5]]);
    // (one line over: folding the picks is enough — the edit lines stay as they are)
    // (the top before any pick · edit folding: a folded line counts as its lines)
    const top0 = ids(0).flat().reduce((n, [id, k]) => n + (id === 'pick' || id === 'edit' ? Number(k) : 1), 0), justOver = ids(MENU_MAX - top0 + 1);
    expect([justOver[2].map(([id]) => id), justOver[3].map(([id]) => id)]).toEqual([['pick'], ['copy.name', 'edit.x']]);
    // (two own lines and a small menu: as they are)
    const small = defineCommands([...frameCommands(deps({ def: base, isMember: (r) => r.id === 'A1' })), own(0), own(1)]);
    const s2 = menuGroups(small, { ...c0, kind }, ref('item', 'A1'), () => {});
    expect(s2[4].map((l) => l.id).sort()).toEqual([`opt.${kind}.o0`, `opt.${kind}.o1`].sort()); // (two option lines: not folded)
    // (the pick lines are folded only when it is over twelve — the invented process's menu with no frame lines after it)
    const unfolded = s2.reduce((n, g2) => n + g2.length, 0) - 1 + (s2[2][0]?.id === 'pick' ? s2[2][0].sub!.length : 0);
    expect(s2[2][0]?.id === 'pick').toBe(unfolded > MENU_MAX);
  });
  it('걸음 2-5 (review S7-10 §1 1): the tree\'s own lines (pick what is below …) are not in a window\'s menu of the same thing', () => {
    const c = defineCommands(frameCommands(deps({ isMember: (r) => r.id === 'A1' })));
    const ids = (inWindow: boolean) => menuGroups(c, { ...c0, win: inWindow ? 'w1' : null, inWindow }, ref('box', 'A1'), () => {}).flat().flatMap((l) => [l.id, ...(l.sub ?? []).map((x) => x.id)]);
    expect([ids(false).includes('pick.below'), ids(true).includes('pick.below'), ids(true).includes('pick.this')]).toEqual([true, false, true]);
  });
  it('걸음 2-5: a paged window\'s menu has 넘겨 보기 ▸ 앞의 것 · 다음 것 · a window that does not page, and the explorer\'s menu: none', () => {
    const base = testApp(), k0 = base.kinds.list[0];
    const kinds = defineKinds([{ ...k0, id: 'paged', takes: { ...k0.takes, over: 'page' } }, { ...k0, id: 'whole', takes: { ...k0.takes, over: 'refuse' } }]);
    const c = defineCommands(frameCommands(deps({ def: { ...base, kinds } })));
    const page = (kind: string, inWindow: boolean) => menuGroups(c, { ...c0, win: 'w', kind, inWindow }, ref('box', 'A1'), () => {}).flat().find((l) => l.id === 'page')?.sub?.map((x) => x.id) ?? [];
    expect([page('paged', true), page('whole', true), page('paged', false)]).toEqual([['win.pagePrev', 'win.pageNext'], [], []]);
  });
  it('걸음 2-5: Shift + F10 is the frame\'s — the menu of the window in use (off with no window) · run: the frame opens it', () => {
    let asked = 0;
    const c = defineCommands(frameCommands(deps({ winMenu: () => { asked++; } })));
    const m = c.forKey('Shift+F10');
    expect([m?.id, m?.when?.({ win: null, members: [] }), m?.when?.({ win: 'w1', members: [] })]).toEqual(['win.menu', 'core.detail.noWindow', null]);
    m!.run({ win: 'w1', members: [] });
    expect(asked).toBe(1);
  });
  it('UI_02 B-21: PageDown · PageUp are the frame\'s (the window in use pages its units)', () => {
    const went: number[] = [];
    const c = defineCommands(frameCommands(deps({ page: (d) => { went.push(d); } })));
    expect([c.forKey('PageDown')?.id, c.forKey('PageUp')?.id]).toEqual(['win.pageNext', 'win.pagePrev']);
    c.get('win.pageNext')!.run(c0); c.get('win.pagePrev')!.run(c0);
    expect(went).toEqual([1, -1]);
  });
  it('5단계 차례 1: a kind\'s rows only in the menu of a window of that kind (another kind\'s are not listed off)', () => {
    const base = testApp(), k0 = base.kinds.list[0];
    const own = (id: string) => [{ id: `${id}.do`, term: 'core.menu.copy', scope: 'window' as const, needs: 'view' as const, place: { menu: 'other' as const } }];
    const kinds = defineKinds([{ ...k0, id: 'ka', commands: own('ka') }, { ...k0, id: 'kb', commands: own('kb') }]);
    const c = defineCommands(frameCommands(deps({ def: { ...base, kinds } })));
    const other = (kind?: string) => menuGroups(c, { ...c0, kind }, ref('item', 'A1'), () => {})[4].map((l) => l.id);
    expect(other('ka')).toContain('ka.do');
    expect(other('ka')).not.toContain('kb.do');
    expect(other(undefined).filter((x) => /^k[ab]\./.test(x))).toEqual([]);
  });
  it('G4 S-1: opening from the menu of a row that is one of the set keeps the set · of another row — that row becomes it', () => {
    const picked: string[][] = [];
    const c = defineCommands(frameCommands(deps({ pickAll: (refs) => { picked.push(refs.map((r) => r.id)); } })));
    const set = [ref('box', 'A1'), ref('box', 'A2'), ref('box', 'A3')];
    const open = c.all.find((x) => x.id.startsWith('open.') && x.id !== 'open.default')!;
    open.run({ ...c0, members: set, hit: ref('box', 'A2') });
    expect(picked).toEqual([]);
    open.run({ ...c0, members: set, hit: ref('box', 'B9') });
    expect(picked).toEqual([['B9']]);
  });
  it('a kind kept off (U-46) stays off on the ribbon and in the menu with its reason', () => {
    const c = defineCommands(frameCommands(deps()));
    const off = c.all.find((x) => x.id === 'open.scatter')!;
    expect(offOf(off, { ...c0, hit: ref('box', 'A1') })).toBeTruthy();
  });
});

describe('F2 ①: the set a window resolves against (review S5-17)', () => {
  it("the group's when it follows · its own bound set · null while that set is not there", async () => {
    const { setOfWindow } = await import('./selection');
    const g = { id: 'g' } as never, own = { id: 'own' } as never;
    expect(setOfWindow(g, { own }, { set: 'follow' })).toBe(g);
    expect(setOfWindow(g, { own }, undefined)).toBe(g);
    expect(setOfWindow(g, { own }, { set: 'own' })).toBe(own);
    expect(setOfWindow(g, {}, { set: 'own' })).toBeNull();
  });
});
