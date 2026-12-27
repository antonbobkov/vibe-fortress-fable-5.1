/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1823: flowers and gardens, mock-ups, NOT FOR MASTER: the scenes. */
import { sheet } from './sheet';
import './flowers';
import './garden';
import { COLORS } from './flowers';
import { flowerOf, grow, meadow, type Way } from './flora';
import { plan } from './plan';
import { C, cropPicture, MOCK, Stage, registry, TileFlag, TileKind, type Picture } from './mock';
export type Out = (name: string, p: Picture) => void;
export const SCENES: Record<string, (out: Out) => Promise<void>> = {};
const D = `${(globalThis as any).__SAVES as string}/t-playtest-60-saves`;
export const END = `${D}/s32-sp1-y4-end.deepholm`;
void cropPicture; void MOCK;
SCENES['look'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 1); s.hour(12);
  const m = s.map; console.log('map', m.w, m.h, m.d, 'biome', JSON.stringify(s.world.site ?? {}).slice(0, 300), 'season', s.world.calendar.season);
  for (const z of [27, 28, 29]) { s.centre(66, 48, z); out(`z${z}`, s.shot()); }
  const b = s.e.with(C.Building).map((id: number) => { const q = s.e.get(id, C.Building); return `${registry.table('buildings').idOf(q.type ?? q.def)}@${JSON.stringify(q.origin ?? q.tile ?? 0)}`; });
  console.log(b.slice(0, 5), JSON.stringify(s.e.get(s.e.with(C.Building)[0], C.Building)).slice(0, 400));
  for (const id of s.dwarves()) { const p = s.e.get(id, C.Position); console.log(id, s.e.get(id, C.Creature).name, p.x, p.y, p.z); }
};

SCENES['plan'] = async () => {
  const s = await Stage.open(END, 'graphics', 1);
  console.log(plan(s, 28, 30, 25, 95, 75)); console.log(plan(s, 24, 45, 20, 95, 75));
  console.log(Object.keys(s.world.calendar), s.world.calendar.tick, JSON.stringify(s.game.host.headless.site ?? s.game.host.headless.embark ?? null)?.slice(0, 300));
  s.game.changeSettings({ graphicsZoom: 'auto' }); s.shot(); console.log('auto zoom', s.game.mapPainter.camera?.zoom, s.ui.view?.zoom, s.game.ui?.zoom);
  console.log(registry.table('buildings').ids().join(' '));
};
/** Year 4: the day of a season (0 spring) at an hour. */
export function day(s: Stage, season: number, d: number, h: number): void {
  s.world.calendar.current = (3 * 112 + season * 28 + d) * 1200 + h * 50;
  s.world.scheduler.byId('06')?.force('clear', s.world.calendar.current); s.world.scheduler.byId('06')?.refresh();
  redraw(s);
}
/** Every kept picture of the map drawn again. */
export function redraw(s: Stage): void { s.shot(); s.game.mapPainter.markPaused([], [{ type: 'SeasonChanged' }, { type: 'BuildingCompleted' }]); }
SCENES['first'] = async (out) => {
  for (const [n, season] of [['spring', 0], ['summer', 1], ['autumn', 2]] as const) {
    const s = await Stage.open(END, 'graphics', 2); day(s, season, 12, 12); s.centre(60, 58, 28); out(`${n}-meadow`, s.shot());
    if (season === 1) { s.centre(64, 40, 28); out('door', s.shot()); s.key('b'); out('build', s.shot()); s.key('Esc'); s.centre(70, 45, 24); out('z24', s.shot()); console.log(plan(s, 20, 45, 20, 95, 75)); s.centre(70, 45, 20); out('z20', s.shot()); }
  }
};

SCENES['flowersheet'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 1);
  out('all', sheet(s, ['single', 'drift', 'clump'].flatMap((w) => ['full', 'late'].map((a) => COLORS.map((c, k) => ({ key: `mock:flower/${w}/${c}`, anim: a, frame: k % 3 })))), 48, 44, 5, 0x1c4e1c));
};

/** The log and the seven farm hands as they are: only the words of another season taken off. */
function day0(s: Stage): void { s.world.calendar.current = (3 * 112 + 12) * 1200 + 600; s.world.scheduler.byId('06')?.force('clear', s.world.calendar.current); s.world.scheduler.byId('06')?.refresh(); }
export function still(s: Stage): void { s.ui.log.lines.length = 0; }
const SEASONS = [['spring', 0], ['autumn', 2]] as const;
SCENES['meadow'] = async (out) => {
  for (const [n, season] of SEASONS) for (const way of ['now', 'single', 'drift', 'clump'] as const) for (const [size, zoom] of [['view', 2], ['close', 4]] as const) {
    const s = await Stage.open(END, 'graphics', zoom); still(s); MOCK.flora = null; MOCK.standing = null;
    if (way !== 'now') grow(s, way as Way, { season }); day(s, season, 12, 12); if (zoom === 2) s.centre(62, 57, 28); else s.centre(70, 58, 28); out(`${way}-${n}-${size}`, s.shot());
  }
};
/** The letters' map: today's stars, and the drifts'; and a hive's reach on the drifts. */
SCENES['letters'] = async (out) => {
  for (const [n, way, hive] of [['now', null, false], ['drift', 'drift', false], ['hive', 'drift', true]] as const) {
    const s = await Stage.open(END, 'glyphs', 2); still(s); day0(s); s.centre(64, 57, 28); const m = s.map; MOCK.cell = null;
    if (way !== null) MOCK.cell = ((i: number, cell: any, glyph: (c: string) => number) => {
      const p = m.unpack(i); if (p.z !== 28 || !meadow(m, i)) return cell; const star = glyph('*'); const f = flowerOf('drift', p.x, p.y, p.z, 0); const plain = cell.glyph === star || cell.glyph === glyph('"') || cell.glyph === glyph("'") || cell.glyph === glyph('`');
      if (!plain) return cell; if (f === null) return cell.glyph === star ? { ...cell, glyph: glyph('"'), fg: 0x2f7a34 } : cell;
      const lit = hive && Math.max(Math.abs(p.x - HIVE.x), Math.abs(p.y - HIVE.y)) <= HIVE.r;
      return { ...cell, glyph: star, fg: ({ white: 0xececE0, yellow: 0xf0d040, blue: 0x6890e8, violet: 0xa878d8, red: 0xd84858 } as Record<string, number>)[f.color], ...(lit ? { bg: 0x5a4a14 } : {}) };
    }) as never;
    out(n, s.shot()); MOCK.cell = null;
  }
};

/** The Build panel open on the beehive, its ghost at a tile. */
export function placeHive(s: Stage, x: number, y: number, z: number): void {
  s.key('b', 'f'); const b = s.ui.build;
  for (let k = 0; k < 80; k++) { b.list.selected = k; if (b.current(s.ui.ctx)?.id === 'beehive') break; }
  s.key('Enter'); s.game.ui.cursor = { x, y }; s.game.ui.z = z; s.shot();
}
export const HIVE = { x: 66, y: 57, z: 28, r: 6 };
SCENES['hive'] = async (out) => {
  for (const way of ['single', 'drift', 'clump'] as const) {
    const s = await Stage.open(END, 'graphics', 2); still(s); const g = grow(s, way, { season: 0, hive: HIVE }); day(s, 0, 12, 12); s.item('beehive', 'oak', 58, 50, 28); s.centre(65, 56, 28);
    const n = g.inReach(); const need = way === 'drift' ? 12 : way === 'clump' ? 2 : 3; console.log(way, n);
    const what = way === 'drift' ? 'tiles in flower' : way === 'clump' ? 'clumps' : 'flowers';
    MOCK.data = { buildLines: [{ text: `In reach: ${n} ${what}.`, good: n >= need }, { text: `Bees need ${need}.`, good: n >= need }] };
    placeHive(s, HIVE.x, HIVE.y, HIVE.z); out(way, s.shot());
  }
};

/** How many of the grass tiles are in flower, and on how many a hive would find enough, on this map. */
SCENES['bees'] = async () => {
  const s = await Stage.open(END, 'graphics', 1); const m = s.map;
  for (const way of ['single', 'drift', 'clump'] as const) {
    const g = grow(s, way, { season: 0 }); let grass = 0; let bloom = 0; const reach: number[] = [];
    for (let z = 26; z <= 30; z++) for (let y = 6; y < 90; y++) for (let x = 6; x < 90; x++) {
      const i = m.index(x, y, z); if (m.kindAt(i) !== TileKind.Floor || !m.hasFlag(i, TileFlag.Grass) || !m.hasFlag(i, TileFlag.Outdoor)) continue;
      grass++; if (g.at(x, y, z) !== null) bloom++; if ((x + y) % 3 !== 0) continue; let n = 0; for (let b = y - 6; b <= y + 6; b++) for (let a = x - 6; a <= x + 6; a++) if (g.at(a, b, z) !== null) n++; reach.push(n);
    }
    console.log(way, 'grass', grass, 'in flower', (100 * bloom / grass).toFixed(1), '%', [1, 2, 3, 6, 8, 10, 12, 15, 20, 25].map((k) => `>=${k}: ${Math.round(100 * reach.filter((n) => n >= k).length / reach.length)}%`).join(' '));
  }
};
SCENES['ground'] = async () => {
  const s = await Stage.open(END, 'graphics', 1); const m = s.map;
  for (let y = 33; y <= 47; y++) { let r = `${y} `; for (let x = 50; x <= 76; x++) { const i = m.index(x, y, 28); r += m.kindAt(i) === TileKind.Floor ? (m.hasFlag(i, TileFlag.Grass) ? ',' : '.') : m.kindAt(i) === TileKind.Wall ? '#' : m.kindAt(i) === TileKind.Ramp ? '/' : m.kindAt(i) === 0 ? ' ' : 'T'; } console.log(r); }
  console.log('x from 50');
  for (const id of s.e.with(C.Building)) { const b = s.e.get(id, C.Building); const n = registry.table('buildings').idOf(b.type) as string; if (['candle_stand', 'lantern', 'beehive', 'statue', 'chair'].includes(n)) console.log(n, id, JSON.stringify(m.unpack(b.origin)), JSON.stringify(b).slice(0, 260)); }
  console.log(Object.keys(C).join(' '));
};
SCENES['gardensheet'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 1); const k = (key: string, anim = 'idle', frame = 0): { key: string; anim: string; frame: number } => ({ key: `mock:${key}`, anim, frame });
  out('all', sheet(s, [
    [k('hedge', 'm5'), k('hedge', 'm10'), k('hedge', 'm3'), k('hedge', 'm15'), k('topiary', 'ball'), k('topiary', 'cone')],
    [k('fence/back', 'm12'), k('fence/front', 'm3'), k('beans', 'full'), k('beans', 'full', 1), k('leek', 'full'), k('lavender', 'full')],
    [k('soil'), k('edge/plank/back', 'm12'), k('edge/plank/front', 'm3'), k('edge/stone/front', 'm3'), k('bedded/white', 'full'), k('bedded/red', 'full')],
    [k('bench/wood/u', 'm0'), k('bench/wood/u', 'm1'), k('bench/stone/v', 'm0'), k('bench/stone/v', 'm10'), k('bedded/violet', 'full'), k('bedded/yellow', 'full')],
    [k('shroom', 'tall'), k('shroom', 'low'), k('cushion'), k('cushion', 'idle', 1), k('rim', 'm3'), k('rim', 'm12')],
  ], 56, 60, 5, 0x1c4e1c));
};
import { lantern, layGarden, pose, unzone, type Garden } from './lay';
/** The ground beside the door: the way from the bridge's stones to the garden, the pasture gone from it. */
const DOOR = { x: 55, y: 36, z: 28 };
function doorstep(s: Stage, path: string): void {
  unzone(s, 62, 39, 28);
  const m = s.map; for (const [x, y] of [[53, 45], [53, 44], [53, 43], [53, 42], [53, 41], [53, 40], [53, 39], [54, 39]] as const) { const i = m.index(x, y, 28); if (m.kindAt(i) !== TileKind.Floor) m.setKind(i, TileKind.Floor, s.mat(path)); m.setMaterial(i, s.mat(path)); m.setFlag(i, TileFlag.Grass, false); m.setFlag(i, TileFlag.Mud, false); m.setFlag(i, TileFlag.Constructed, true); }
}
export const KITCHEN: Garden = { ...DOOR, rows: [
  'bbbbPbbbbHH',
  'ccccPppppPv',
  'ttttPssssPv',
  'PPPPPPPPPPv',
  'llllPYYRRPv',
  'ccccPWWVVPv',
  ',===,,,,,,,',
] };
export const HALLS: Garden = { ...DOOR, rows: [
  '###########',
  '#WWW===RRR#',
  '^o,,PPP,,o#',
  'PPPPPSPPP|#',
  '^o,,PPP,,o#',
  '#YYV,P,VBB#',
  '###########',
] };
const FENCED = (c: number, r: number): number => (r === 0 ? 8 : 0) | (r === 6 ? 2 : 0) | (c === 0 && r !== 3 ? 4 : 0) | (c === 10 ? 1 : 0);
const inside = (x: number, y: number): boolean => x >= 55 && x <= 65 && y >= 36 && y <= 42;
/** The dwarves who stood at the field and by the door, for the garden. */
const folk = (s: Stage): number[] => s.dwarves().filter((id) => s.e.get(id, C.Position).z === 28);
SCENES['b1'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 2); still(s); grow(s, 'drift', { season: 1, bare: inside }); doorstep(s, 'siltstone');
  layGarden(s, KITCHEN, { edge: 'plank', fence: FENCED, bench: 'wood', path: 'siltstone' }); day(s, 1, 12, 11);
  const f = folk(s); console.log(f.map((id) => `${s.e.get(id, C.Creature).name} ${s.e.get(id, C.Creature).stage ?? ''}`).join(', '));
  pose(s, f[0] as number, 57, 39, 28, 'tend', 1); pose(s, f[1] as number, 61, 39, 28, 'idle', 0); pose(s, f[2] as number, 57, 42, 28, 'sit', 1); pose(s, f[3] as number, 58, 42, 28, 'sit', 1); pose(s, f[4] as number, 64, 41, 28, 'tend', 2);
  s.centre(60, 42, 28); out('day', s.shot());
};
SCENES['b2'] = async (out) => {
  for (const [n, h] of [['day', 11], ['evening', 22]] as const) {
    MOCK.flora = null; MOCK.standing = null; MOCK.creatures.clear();
    const s = await Stage.open(END, 'graphics', 2); still(s); grow(s, 'drift', { season: 1, bare: inside }); doorstep(s, 'limestone');
    layGarden(s, HALLS, { edge: 'stone', bench: 'stone', path: 'limestone' }); lantern(s, 0, 61, 38, 28); lantern(s, 1, 59, 40, 28); day(s, 1, 12, h);
    const f = folk(s);
    if (n === 'day') { pose(s, f[0] as number, 60, 37, 28, 'sit', 1); pose(s, f[1] as number, 57, 38, 28, 'tend', 3); }
    else { pose(s, f[0] as number, 59, 37, 28, 'sit', 1); pose(s, f[1] as number, 60, 37, 28, 'sit', 1); pose(s, f[2] as number, 61, 37, 28, 'sit', 1); pose(s, f[3] as number, 64, 39, 28, 'sit', 2); pose(s, f[4] as number, 60, 41, 28, 'chat', 3); pose(s, f[5] as number, 61, 40, 28, 'drink', 2); pose(s, f[6] as number, 57, 39, 28, 'walk', 0); }
    s.centre(60, 42, 28); out(n, s.shot());
  }
};

/** The room with the window on the cave, two tiles wider: its tables and webs gone, moss laid, a pool dug. */
export const BELOW: Garden = { x: 64, y: 48, z: 20, rows: [
  'MnPummMnM',
  'mmPmm~~mn',
  'mmPm~~~~m',
  '|PPm~~~~u',
  '|PPu~~~~M',
  '|mmmm~~mn',
  'gnmunmMmM',
] };
SCENES['b3'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 2); still(s); const m = s.map;
  for (const id of s.e.with(C.Hostile)) s.e.destroy(id);
  for (const id of s.e.with(C.Building)) { const b = s.e.get(id, C.Building); const p = m.unpack(b.origin); if (p.z === 20 && p.x >= 64 && p.x <= 72 && p.y >= 48 && p.y <= 54 && registry.table('buildings').idOf(b.type) !== 'lantern') { m.setBuildingAt(b.origin, 0); s.e.destroy(id); } }
  unzone(s, 67, 51, 20); lantern(s, 0, 68, 48, 20);
  for (let y = 46; y <= 56; y++) for (let x = 60; x <= 74; x++) { m.setFlag(m.index(x, y, 20), TileFlag.Web, false); if (x >= 71 && y >= 47 && y <= 55) m.setFlag(m.index(x, y, 20), TileFlag.Discovered, true); }
  layGarden(s, BELOW, { bench: 'stone', ground: 'cave', path: 'siltstone' }); day(s, 1, 12, 11);
  const f = folk(s); pose(s, f[0] as number, 64, 51, 20, 'sit', 0); pose(s, f[2] as number, 64, 53, 20, 'sit', 0); pose(s, f[1] as number, 66, 50, 20, 'idle', 0); pose(s, f[4] as number, 66, 53, 20, 'tend', 0);
  s.centre(68, 51, 20); out('day', s.shot());
};
