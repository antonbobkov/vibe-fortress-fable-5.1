/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1567's scenes, mock-up code, NOT FOR MASTER. */
import { C, hex, MOCK, Stage, TileKind, type MockLook, type Mode, type Picture } from './mock';
import * as P from './panels';
import { defineSprite, SPRITES, type SpriteDef } from '@render/sprites/registry';

export type Out = (name: string, p: Picture) => void;
const SAVES = (globalThis as any).__SAVES as string;
export const RICH = `${SAVES}/t-grass-mockups-shots/saves/green.deepholm`;
export const BROOK = `${SAVES}/t-playtest-29-shots/saves/default-au10-y2.deepholm`;
export const TAIGA = `${SAVES}/t-playtest-30-shots/saves/peril-au2-y1-before-gloam.deepholm`;
export const MODES: readonly Mode[] = ['graphics', 'glyphs'];

export const SCENES: Record<string, (out: Out) => Promise<void>> = {};

export function calm(s: Stage): void {
  for (const id of s.e.with(C.Hostile)) s.e.destroy(id);
  s.ui.log.lines.length = 0;
}

// ---------- 1, 2, 3: the panels ----------

const panelStage = async (mode: Mode): Promise<Stage> => { const s = await Stage.open(BROOK, mode); s.hour(13); s.centre(70, 60, 24); s.ui.log.lines.length = 0; return s; };

SCENES['bestiary'] = async (out) => {
  for (const mode of MODES) {
    const s = await panelStage(mode);
    s.key('n', '2'); out(`${mode}-now`, s.shot());
    for (const [k, f] of [['a', P.bestiaryLines('magpie')], ['a2', P.bestiaryLines('hoard_drake')], ['b', P.bestiaryTwo]] as const) { MOCK.data['animals'] = f; out(`${mode}-${k}`, s.shot()); }
    MOCK.data = {};
    s.key('Esc');
    s.game.pushScreen(new P.BestiaryScreen('hoard_drake')); out(`${mode}-c`, s.shot());
  }
};

SCENES['threats'] = async (out) => {
  for (const mode of MODES) {
    const s = await panelStage(mode);
    s.key('t'); out(`${mode}-now`, s.shot());
    for (const k of Object.keys(P.THREATS)) { MOCK.data['threats'] = P.threats(k); out(`${mode}-${k}`, s.shot()); }
    MOCK.data = {};
  }
};

const HILLS: P.Region = {
  peril: 2, goblins: '61 regions (W). Raids from the second year.', dangerous: 'bear, boar, badger, crag eagle', also: 'deer, fox, mountain goat, rabbit, marmot, raven, magpie', herds: 'saiga, in spring and autumn',
  beasts: [{ id: 'hill_giant', line: 'eats the food and drink left outdoors' }, { id: 'iron_boar', line: 'roots up the fields' }, { id: 'hoard_drake', line: 'takes gold and gems left outdoors, burns buildings' }, { id: 'dawn_troll', line: 'breaks what is built outdoors, by night' }, { id: 'black_hound', line: 'comes for one dwarf, by night' }],
};
SCENES['region'] = async (out) => {
  for (const mode of MODES) {
    const s = await panelStage(mode);
    const world = s.game.host.worldMap;
    s.game.openWorldMap(world);
    const top = s.game.top();
    const pick = (peril: number): any => world.regions.find((r: any) => r.biome === 'temperate_hills' && r.peril === peril) ?? world.regions.find((r: any) => r.biome.includes('hills') && r.peril >= peril);
    const hills = pick(2), quiet = pick(0) ?? pick(1);
    console.log(hills?.name, hills?.peril, quiet?.name, quiet?.peril, [...new Set(world.regions.map((r: any) => `${r.biome}${r.peril}`))].filter((x: any) => /hills/.test(x)).join(' '));
    top.focus(hills.id); out(`${mode}-now`, s.shot());
    for (const k of ['a', 'b', 'c'] as const) { MOCK.data['region'] = P.region(k, HILLS); out(`${mode}-${k}`, s.shot()); }
    top.focus(quiet.id); MOCK.data = {}; out(`${mode}-quiet-now`, s.shot());
    for (const k of ['a', 'b'] as const) { MOCK.data['region'] = P.region(k, { ...HILLS, peril: 0 }); out(`${mode}-quiet-${k}`, s.shot()); }
    MOCK.data = {};
  }
};

// ---------- 4 to 8: on the map ----------

const RED = hex('#E60000');
/** The gate of the hall in the taiga: its door, the open ground before it. */
const G = 29;
async function gate(mode: Mode, h: number, zoom = 2): Promise<Stage> {
  const s = await Stage.open(TAIGA, mode, zoom);
  calm(s);
  for (const id of s.e.with(C.Creature, C.Position)) if (!s.dwarves().includes(id)) { const p = s.e.get(id, C.Position); if (p.z >= 27) s.e.destroy(id); }
  s.hour(h);
  return s;
}


const cleared = (s: Stage, x0: number, y0: number, x1: number, y1: number, z: number, mat = 'loam', grass = true): void => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (s.map.kindAt(s.at(x, y, z)) !== TileKind.Open && s.map.kindAt(s.at(x, y, z)) !== TileKind.Ramp && s.map.kindAt(s.at(x, y, z)) !== TileKind.Wall) s.floor(x, y, z, mat, grass); };
type Spot = { key: string; anim?: string; tint?: number; dx?: number; dy?: number; facing?: number };
/** Sprites set on tiles of the graphical map, after what stands there (or before it). */
function put(spots: Map<number, Spot[]>, before = false): void {
  for (const i of spots.keys()) MOCK.tiles.add(i as never);
  MOCK.tile = ((ctx: any, t: any, b: boolean) => { if (b !== before) return; for (const p of spots.get(t.i) ?? []) ctx.sprite(t, p.key, t.sx + (p.dx ?? 0), t.sy + (p.dy ?? 0), { anim: p.anim ?? 'idle', tMs: 0, facing: p.facing ?? 0, ...(p.tint === undefined ? {} : { tint: p.tint }) }); }) as never;
}
const cells = (m: Map<number, { glyph: string; fg: number; bg?: number }>): void => { MOCK.cellLit = (i, c, g) => { const x = m.get(i); return x === undefined ? c : { glyph: g(x.glyph), fg: x.fg as never, bg: (x.bg ?? c.bg) as never }; }; };
const wipe = (): void => { MOCK.creatures.clear(); MOCK.cell = null; MOCK.cellLit = null; MOCK.tile = null; MOCK.tiles.clear(); };

const FIELD: [number, number, number, number] = [51, 47, 56, 55];
SCENES['size'] = async (out) => {
  for (const mode of MODES) {
    const s = await gate(mode, 13);
    cleared(s, ...FIELD, G);
    const dw = s.dwarves();
    const at: [number, number][] = [[54, 52], [52, 49], [55, 48], [52, 54], [55, 50], [53, 53], [52, 47]];
    dw.forEach((id, k) => { const p = at[k]; if (p !== undefined) s.move(id, p[0], p[1], G); });
    const xy: [number, number][] = [[54, 50], [51, 53], [55, 54]];
    const ids = ['hill_giant', 'hoard_drake', 'iron_boar'];
    const three = ids.map((id, k) => s.spawn(id, xy[k]![0], xy[k]![1], G, 'wild'));
    const letter = ['J', 'W', 'B'];
    for (const [n, w, suffix] of [['a', 26, '-mass'], ['b', 40, ''], ['c', 56, '-tower']] as const) {
      wipe();
      const m = new Map<number, { glyph: string; fg: number; bg?: number }>();
      three.forEach((id, k) => {
        MOCK.creatures.set(id, { ring: RED, ringW: w, facing: 0, key: `creature:${ids[k]}${suffix}`, tint: [undefined, hex('#FFD700'), hex('#6E7278')][k] as never });
        const [x, y] = xy[k]!;
        if (n === 'c') for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) m.set(s.at(x + i, y + j, G), { glyph: letter[k]!, fg: 0x8a0000 });
        m.set(s.at(x, y, G), n === 'b' ? { glyph: letter[k]!, fg: 0xffffff, bg: RED } : { glyph: letter[k]!, fg: RED });
      });
      cells(m);
      s.centre(54, 50, G); out(`${mode}-${n}`, s.shot());
    }
    // The giant at his meal, by the stockpile.
    wipe();
    if (mode === 'graphics') {
      s.move(three[1]!, 95, 95, 40); s.move(three[2]!, 95, 95, 40); s.move(three[0]!, 53, 51, G);
      MOCK.creatures.set(three[0]!, { ring: RED, ringW: 40, facing: 0, anim: 'feast' });
      s.centre(54, 50, G); out('meal', s.shot());
      MOCK.creatures.set(three[0]!, { ring: RED, ringW: 40, facing: 0, key: 'creature:dawn_troll' });
      out('brute', s.shot());
    }
  }
};

// 8: the picks and the other drawings, the same three tiles.
SCENES['kinds'] = async (out) => {
  const s = await gate('graphics', 13);
  cleared(s, ...FIELD, G);
  for (const id of s.dwarves()) s.move(id, 95, 95, 40);
  s.move(s.dwarves()[0]!, 53, 52, G);
  const xy: [number, number][] = [[55, 50], [51, 53], [54, 54]];
  const three = ['hill_giant', 'hoard_drake', 'iron_boar'].map((id, k) => s.spawn(id, xy[k]![0], xy[k]![1], G, 'wild'));
  const tint = [undefined, hex('#FFD700'), hex('#6E7278')];
  for (const [n, keys] of [['a', ['hill_giant', 'hoard_drake', 'iron_boar']], ['b', ['dawn_troll', 'hoard_drake-wyrm', 'iron_boar-bristle']]] as const) {
    three.forEach((id, k) => MOCK.creatures.set(id, { ring: RED, ringW: 40, facing: 0, key: `creature:${keys[k]}`, tint: tint[k] as never }));
    s.centre(54, 51, G); out(n, s.shot());
  }
  wipe();
};

SCENES['perch'] = async (out) => {
  for (const mode of MODES) {
    const s = await gate(mode, 13);
    cleared(s, ...FIELD, G);
    for (let y = 46; y <= 48; y += 1) for (let x = 57; x <= 59; x += 1) s.floor(x, y, 30, 'oak', false);
    const d = s.spawn('hoard_drake', 58, 47, 30, 'wild');
    const look = (anim: string): MockLook => ({ ring: RED, ringW: 40, facing: 0, anim, key: 'creature:hoard_drake', glyph: 'W', fg: 0xffffff as never, bg: RED as never, ...(mode === 'graphics' ? { tint: hex('#FFD700') as never } : {}) });
    MOCK.creatures.set(d, look('idle')); s.centre(56, 48, 30); out(`${mode}-top-a`, s.shot());
    MOCK.creatures.set(d, look('walk')); out(`${mode}-top-b`, s.shot());
    s.centre(56, 48, G); out(`${mode}-below-now`, s.shot());
    wipe();
    const i = s.at(58, 47, G);
    const near = s.at(56, 50, G);
    put(new Map([[near, [{ key: 'mark:above', dx: 96, dy: -24 }]]])); cells(new Map([[i, { glyph: '▲', fg: RED }]]));
    out(`${mode}-below-a`, s.shot());
    put(new Map([[near, [{ key: 'creature:hoard_drake', dx: 96, dy: -64, tint: hex('#FFD700') }]]])); cells(new Map([[i, { glyph: 'W', fg: 0xffffff, bg: RED }]]));
    out(`${mode}-below-b`, s.shot());
    wipe();
  }
};

SCENES['night'] = async (out) => {
  for (const mode of MODES) {
    const s = await gate(mode, 1);
    cleared(s, ...FIELD, G);
    const dw = s.dwarves();
    dw.forEach((id, k) => { if (k < 2) s.move(id, 56, 47 + k, G); else s.move(id, 95, 95, 40); });
    s.centre(55, 49, G); out(`${mode}-now`, s.shot());
    const i = s.at(51, 51, G);
    put(new Map([[i, [{ key: 'mark:eyes' }]]])); MOCK.cellLit = (j, c, g) => (j === i ? { ...c, glyph: g(':'), fg: hex('#FF5555') as never } : c);
    out(`${mode}-a`, s.shot());
    const path = [[49, 52], [50, 52], [51, 51], [52, 50], [53, 50], [53, 49], [54, 48]].map(([x, y]) => s.at(x!, y!, G));
    put(new Map(path.map((p) => [p, [{ key: 'mark:tracks' }]]))); MOCK.cellLit = (j, c, g) => (path.includes(j) ? { ...c, glyph: g('"'), fg: hex('#9A9080') as never } : c);
    out(`${mode}-b`, s.shot());
    wipe();
    const hound = s.spawn('black_hound', 51, 51, G, 'wild');
    MOCK.creatures.set(hound, { ring: RED, ringW: 40, glyph: 'H', fg: RED as never, facing: 0 }); cells(new Map([[i, { glyph: 'H', fg: 0xffffff, bg: RED }]]));
    out(`${mode}-c`, s.shot());
    wipe(); s.e.destroy(hound);
  }
};

SCENES['things'] = async (out) => {
  for (const mode of MODES) {
    const b = await Stage.open(BROOK, mode); calm(b); b.hour(13);
    const Z = 27;
    // The dam, across the brook west of the wagon; two beavers on it and beside it.
    const [x, y] = [39, 49];
    b.spawn('beaver', 40, 48, Z, 'wild'); b.spawn('beaver', 38, 50, Z, 'wild');
    const oak = hex('#A0703A');
    const water = hex('#0A1840');
    b.centre(41, 48, Z); out(`${mode}-dam-now`, b.shot());
    for (const [n, spot, g, bg] of [['a', { key: 'building:beaver_dam', dx: 16, dy: -12 }, '╪', water], ['b', { key: 'building:wall', tint: oak, dx: 16, dy: -12 }, '▓', 0], ['c', { key: 'item:log', tint: oak, dx: 16, dy: -12 }, '≡', water]] as const) {
      put(new Map([[b.at(x, y + 1, Z), [spot]]])); const m = { glyph: g, fg: oak, bg }; cells(new Map([[b.at(x, y, Z), m], [b.at(x, y, Z - 1), m]]));
      out(`${mode}-dam-${n}`, b.shot());
    }
    wipe();
    const trees: [number, number][] = [];
    for (let ty = 34; ty <= 50; ty += 1) for (let tx = 40; tx <= 56; tx += 1) if (b.map.kindAt(b.at(tx, ty, Z)) === TileKind.Tree) trees.push([tx, ty]);
    if (mode === 'graphics') console.log(trees.join(' '));
    const [nx, ny] = [46, 48];
    const mag = b.spawn('magpie', nx + 1, ny + 2, Z, 'wild'); void mag;
    b.centre(nx, ny, Z); const i = b.at(nx, ny, Z);
    out(`${mode}-nest-now`, b.shot());
    for (const [n, spot, g] of [['a', { key: 'mark:nest', anim: 'full', dy: -20 }, 'Ö'], ['b', { key: 'mark:nest', anim: 'full', dx: 6, dy: -2 }, '*'], ['c', { key: 'mark:nest', anim: 'idle', dy: -20 }, '∩']] as const) {
      put(new Map([[n === 'b' ? b.at(nx, ny + 1, Z) : i, [spot]]])); cells(new Map([[i, { glyph: g, fg: n === 'c' ? hex('#8B6B3B') : hex('#FFD700') }]])); out(`${mode}-nest-${n}`, b.shot());
    }
    wipe();
  }
};

SCENES['troll'] = async (out) => {
  const STONE = hex('#9A9080');
  for (const mode of MODES) {
    const s = await gate(mode, 9);
    cleared(s, ...FIELD, G);
    const dw = s.dwarves(); dw.forEach((id, k) => { if (k < 3) s.move(id, [53, 51, 55][k]!, [52, 48, 52][k]!, G); else s.move(id, 95, 95, 40); });
    const i = s.at(53, 48, G);
    for (const [n, spot, g] of [['a', { key: 'building:statue', tint: STONE }, 'Ω'], ['b', { key: 'building:troll_statue', tint: STONE, anim: 'attack' }, 'T'], ['c', { key: 'building:troll_statue', tint: STONE, anim: 'asleep' }, 'Ω']] as const) {
      put(new Map([[i, [spot]]])); cells(new Map([[i, { glyph: g, fg: STONE, bg: 0 }]])); s.centre(54, 49, G); out(`${mode}-statue-${n}`, s.shot());
    }
    // The boulders, before the door.
    wipe();
    const door = s.at(56, 48, G); void door;
    const near: [number, number][] = [[56, 48], [55, 48], [56, 49], [55, 49], [55, 50], [56, 50]];
    const m = new Map<number, Spot[]>(); const c = new Map<number, { glyph: string; fg: number; bg?: number }>();
    near.forEach(([x, y]) => { m.set(s.at(x, y, G), [{ key: 'item:raw_stone', tint: STONE }]); c.set(s.at(x, y, G), { glyph: '•', fg: STONE }); });
    put(m); cells(c); out(`${mode}-boulders-a`, s.shot());
    put(new Map([[s.at(56, 48, G), [{ key: 'building:troll_boulders', tint: STONE }]]])); cells(new Map([[s.at(56, 48, G), { glyph: 'Θ', fg: STONE, bg: 0 }]])); out(`${mode}-boulders-b`, s.shot());
    const three: [number, number][] = [[56, 48], [55, 48], [56, 49]];
    put(new Map(three.map(([x, y]) => [s.at(x, y, G), [{ key: 'building:troll_boulders', anim: 'one', tint: STONE }]]))); cells(new Map(three.map(([x, y]) => [s.at(x, y, G), { glyph: '○', fg: STONE, bg: 0 }]))); out(`${mode}-boulders-c`, s.shot());
  }
};
if (!SPRITES.has('mark:rat')) defineSprite({ ...(SPRITES.get('creature:rat') as SpriteDef), key: 'mark:rat', tint: 'material' });
SCENES['larder'] = async (out) => {
  for (const mode of MODES) {
    const s = await panelStage(mode);
    const Z = 24;
    const spots: [number, number][] = [[67, 58], [68, 58], [69, 58], [70, 58], [71, 58], [67, 59], [69, 59], [71, 59], [66, 60], [68, 60], [70, 61], [67, 61]];
    s.centre(68, 58, Z); out(`${mode}-now`, s.shot());
    const rats = spots.map(([x, y]) => s.spawn('rat', x, y, Z, 'wild'));
    out(`${mode}-a`, s.shot());
    const PALE = hex('#9A9080');
    // B: lighter, at the foot of what they gnaw; in text every second beat (the shown half of them).
    const side = [[-9, 7], [9, 7], [0, 10]] as const;
    rats.forEach((id) => MOCK.creatures.set(id, { hidden: true }));
    put(new Map(spots.map(([x, y], k) => [s.at(x, y, Z), [{ key: 'mark:rat', tint: PALE, facing: k % 2, anim: k % 3 === 0 ? 'attack' : 'idle', dx: side[k % 3]![0], dy: side[k % 3]![1] }]])));
    cells(new Map(spots.map(([x, y]) => [s.at(x, y, Z), { glyph: 'r', fg: PALE }])));
    out(`${mode}-b`, s.shot());
    MOCK.cellLit = null; if (mode === 'glyphs') out(`${mode}-b2`, s.shot());
    // C: one rat for them all, with the count.
    wipe(); rats.forEach((id, k) => MOCK.creatures.set(id, k === 3 ? { tint: PALE as never, key: 'mark:rat' } : { hidden: true }));
    cells(new Map([[s.at(70, 58, Z), { glyph: 'r', fg: hex('#FFB700') }]]));
    out(`${mode}-c`, s.shot());
    wipe();
  }
};
