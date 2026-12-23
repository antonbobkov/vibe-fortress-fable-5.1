/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1481's scenes, mock-up code, NOT FOR MASTER: each fills `MOCK` for each option and hands its pictures over. */
import { C, hex, MOCK, Stage, TileFlag, TileKind, type MockLook } from './mock';

type Saves = Record<'taiga' | 'forest', () => Uint8Array>;
type Out = (name: string, p: ReturnType<Stage['glyph']>) => void;

// ---------- 1: the lingerer ----------

const LINGER: Record<string, MockLook> = {
  a: { glyph: '☺', fg: hex('#A8C0C8'), alternate: true, cold: { tint: hex('#A8C0C8'), alpha: 0.5 }, ring: null },
  b: { glyph: '☺', fg: hex('#6CE2F0'), alternate: true, cold: { tint: hex('#6CE2F0'), alpha: 0.6 }, ring: null, shadow: false },
  c: { glyph: '☺', fg: hex('#5CE0F0'), fade: 0.45, cold: { tint: hex('#5CE0F0'), alpha: 0.4 }, ring: null, shadow: false },
};

async function linger(saves: Saves, out: Out): Promise<void> {
  const s = await Stage.open(saves.taiga());
  s.hour(1);
  const d = s.dwarves();
  const Z = 22;
  const dead = d.slice(0, 4);
  const living = d.slice(4, 7);
  s.clearCreatures(40, 36, 75, 70, 22, 22);
  const at: [number, number][] = [[57, 49], [61, 45], [62, 48], [56, 44]];
  dead.forEach((id, k) => s.move(id, at[k]![0], at[k]![1], Z));
  s.move(living[0]!, 59, 49, Z);
  s.move(living[1]!, 61, 48, Z);
  s.move(living[2]!, 57, 44, Z);
  for (const [name, look] of Object.entries(LINGER)) {
    MOCK.creatures.clear();
    for (const id of dead) MOCK.creatures.set(id, look);
    out(`hall-${name}-0`, s.glyph(50, 40, Z, 16, 13, 0));
    out(`hall-${name}-1`, s.glyph(50, 40, Z, 16, 13, 1));
    out(`hall-iso-${name}`, s.iso(58, 46, Z, 460, 400));
  }
  const G = 29; // the taiga's ground
  s.clearCreatures(40, 36, 75, 70, 26, 31);
  s.move(dead[0]!, 60, 45, G);
  s.move(dead[1]!, 54, 45, G);
  s.move(living[0]!, 61, 46, G);
  s.move(living[1]!, 53, 46, G);
  for (const h of [1, 13]) {
    s.hour(h);
    for (const [name, look] of Object.entries(LINGER)) {
      MOCK.creatures.clear();
      for (const id of dead) MOCK.creatures.set(id, look);
      out(`out${h}-${name}`, s.glyph(50, 40, G, 16, 10, 0));
      if (h === 1) out(`out-iso-${name}`, s.iso(58, 45, G, 460, 300));
    }
  }
}


// ---------- a cleared field on the taiga's ground ----------

const G = 27;
/** Level grass, cleared of trees and people: the ground of the outdoor scenes. */
function field(s: Stage, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) s.floor(x, y, G, 'loam', { grass: true });
  s.clearCreatures(x0 - 12, y0 - 12, x1 + 12, y1 + 12, 26, 32);
}

const UNDEAD = '#9C9C7A';
const HOSTILE = '#E60000';
const red = hex(HOSTILE);

// ---------- 2: a dead with a name ----------

async function named(saves: Saves, out: Out): Promise<void> {
  const s = await Stage.open(saves.forest());
  s.hour(1);
  s.dx = -11;
  s.dy = 22;
  field(s, 34, 50, 55, 58);
  const zs = [[36, 52], [38, 55], [39, 51], [41, 54], [37, 57]].map(([x, y]) => s.spawn('restless_dead', x!, y!, G, 'hostile:undead'));
  const rev = s.spawn('restless_dead', 39, 53, G, 'hostile:undead');
  s.item('skull', 'bone', 40, 53, G);
  const party = [[47, 52, 'gloam_warrior'], [49, 51, 'gloam_warrior'], [50, 54, 'gloam_archer'], [48, 56, 'gloam_warrior'], [52, 53, 'gloam_archer']].map(([x, y, k]) => s.spawn(k as string, x as number, y as number, G, 'hostile:gloam'));
  void party;
  const d = s.dwarves();
  const risen = d[0]!;
  s.move(risen, 48, 54, G);
  s.move(d[1]!, 45, 53, G);
  s.move(d[2]!, 45, 55, G);
  const tone = hex('#A09C84');
  const opts: Record<string, [MockLook, MockLook]> = {
    a: [{ glyph: '☻', fg: hex(UNDEAD), key: 'creature:revenant', ring: red, facing: 0 }, { glyph: '☻', fg: red, wash: { color: tone, alpha: 0.72 }, eyes: red, ring: red, facing: 0 }],
    b: [{ glyph: 'Z', fg: hex('#F4F4A8'), key: 'creature:revenant-b', ring: red, facing: 0 }, { glyph: 'Z', fg: hex('#FF7A7A'), eyes: red, ring: red, facing: 0 }],
    c: [{ glyph: '☻', fg: hex('#D0E060'), key: 'creature:revenant', ring: red, facing: 0 }, { glyph: '☻', fg: hex('#FF7A7A'), pale: true, eyes: red, ring: red, facing: 0 }],
  };
  for (const h of [1, 13]) {
    s.hour(h);
    for (const [name, [r, k]] of Object.entries(opts)) {
      MOCK.creatures.clear();
      for (const id of zs) MOCK.creatures.set(id, { glyph: 'Z', fg: hex(UNDEAD), key: 'creature:restless_dead', ring: red, facing: 0 });
      MOCK.creatures.set(rev, r);
      MOCK.creatures.set(risen, k);
      out(`${h}-${name}`, s.glyph(34, 50, G, 21, 9, 0));
      if (h === 1) {
        out(`iso-rev-${name}`, s.iso(39, 54, G, 400, 300));
        out(`iso-risen-${name}`, s.iso(48, 54, G, 400, 300));
      }
    }
  }
}

// ---------- 3: four kinds of Z ----------

type Four = Record<'restless' | 'drowned' | 'wight' | 'risen', MockLook>;
const FOUR: Record<string, Four> = {
  a: {
    restless: { glyph: 'Z', fg: hex(UNDEAD), key: 'creature:restless_dead', ring: red, facing: 0 },
    drowned: { glyph: 'Z', fg: hex('#4C9C94'), key: 'creature:drowned_dead-b', ring: red, facing: 0 },
    wight: { glyph: 'Z', fg: hex('#C8D8B0'), key: 'creature:barrow_wight-b', ring: red, facing: 0 },
    risen: { glyph: 'Z', fg: red, key: 'risen:human', ring: red, facing: 0 },
  },
  b: {
    restless: { glyph: 'Z', fg: hex(UNDEAD), key: 'creature:restless_dead', ring: red, facing: 0 },
    drowned: { glyph: 'Z', fg: hex('#30C0E8'), key: 'creature:drowned_dead', ring: red, facing: 0 },
    wight: { glyph: 'Z', fg: hex('#F0F8C0'), key: 'creature:barrow_wight', ring: red, facing: 0 },
    risen: { glyph: 'Z', fg: red, key: 'risen:gloam_warrior', ring: red, facing: 0 },
  },
  c: {
    restless: { glyph: 'Z', fg: hex(UNDEAD) },
    drowned: { glyph: 'z', fg: hex('#4CBCB0') },
    wight: { glyph: 'U', fg: hex('#D8E8B8') },
    risen: { glyph: 'Z', fg: red },
  },
};

async function kinds(saves: Saves, out: Out): Promise<void> {
  const s = await Stage.open(saves.forest());
  s.dx = -13;
  s.dy = 22;
  field(s, 36, 50, 53, 58);
  const X = 38, Y = 51;
  const grounds = ['grass', 'snow', 'peat', 'stone'] as const;
  const ids: Record<string, number>[] = [];
  grounds.forEach((g, n) => {
    const x0 = X + (n % 2) * 6, y0 = Y + (n >> 1) * 3;
    for (let y = y0; y < y0 + 3; y += 1) for (let x = x0; x < x0 + 6; x += 1) {
      if (g === 'grass' || g === 'snow') s.floor(x, y, G, 'loam', { grass: true, snow: g === 'snow' });
      else s.floor(x, y, G, g === 'peat' ? 'peat' : 'granite');
    }
    ids.push(Object.fromEntries((['restless', 'drowned', 'wight', 'risen'] as const).map((k, j) => [k, s.spawn('restless_dead', x0 + 1 + j, y0 + 1, G, 'hostile:undead')])));
  });
  for (const h of [13, 1]) {
    s.hour(h);
    for (const [name, four] of Object.entries(FOUR)) {
      MOCK.creatures.clear();
      for (const set of ids) for (const k of Object.keys(four) as (keyof Four)[]) MOCK.creatures.set(set[k]!, four[k]);
      out(`${h}-${name}`, s.glyph(X - 1, Y - 1, G, 14, 8, 0));
      if (name !== 'c') out(`iso-${h}-${name}`, s.iso(44, 54, G, 640, 420));
    }
  }
}

// ---------- 4: the bone-caller ----------

async function caller(saves: Saves, out: Out): Promise<void> {
  const s = await Stage.open(saves.forest());
  s.dx = -11;
  s.dy = 23;
  field(s, 34, 49, 56, 60);
  const p: [string, number, number][] = [
    ['gloam_warrior', 40, 52], ['gloam_warrior', 41, 54], ['gloam_warrior', 42, 52], ['gloam_warrior', 43, 55], ['gloam_archer', 45, 51],
    ['gloam_archer', 46, 53], ['gloam_archer', 44, 57], ['gloam_warrior', 40, 56], ['gloam_captain', 43, 53], ['gloam_hexer', 47, 55],
  ];
  p.forEach(([k, x, y]) => s.spawn(k, x, y, G, 'hostile:gloam'));
  const bc = s.spawn('gloam_hexer', 45, 54, G, 'hostile:gloam');
  // A warrior dead before them, another raised already.
  s.corpse('gloam_warrior', null, 38, 53, G);
  s.corpse('dwarf', 'Orm Ashbrow', 38, 56, G);
  const up = s.spawn('gloam_warrior', 37, 54, G, 'hostile:gloam');
  const d = s.dwarves();
  s.move(d[0]!, 35, 53, G);
  s.move(d[1]!, 35, 55, G);
  const bone = hex('#E8E0C8');
  const opts: Record<string, MockLook> = {
    a: { glyph: 'G', fg: bone, key: 'creature:gloam_bonecaller-b', ring: red, facing: 1 },
    b: { glyph: 'G', fg: bone, bg: hex('#7A0C0C'), key: 'creature:gloam_bonecaller', ring: red, facing: 1 },
    c: { glyph: 'G', fg: hex('#C850F0'), ring: red },
  };
  const flash = s.at(38, 53, G);
  for (const h of [13, 1, 14]) {
    s.hour(h === 14 ? 13 : h);
    if (h === 14) for (let y = 49; y <= 60; y += 1) for (let x = 34; x <= 56; x += 1) s.map.setFlag(s.at(x, y, G), 32, true);
    for (const [name, look] of Object.entries(opts)) {
      MOCK.creatures.clear();
      MOCK.creatures.set(bc, look);
      MOCK.creatures.set(up, { glyph: 'Z', fg: red, key: 'risen:gloam_warrior', ring: red, facing: 0 });
      MOCK.cellLit = name === 'a' || h !== 13 ? null : (i, c) => (i === flash ? { ...c, bg: bone, fg: 0x5a0c0c } : c);
      out(`${h === 14 ? 'snow' : h}-${name}`, s.glyph(34, 49, G, 18, 11, 0));
      MOCK.cellLit = null;
      if (name !== 'c' && h !== 14) out(`iso-${h}-${name}`, s.iso(43, 54, G, 560, 420));
    }
  }
  // The raising, in the graphical mode: the body, the spell on it, what stands up.
  for (let y = 49; y <= 60; y += 1) for (let x = 34; x <= 56; x += 1) s.map.setFlag(s.at(x, y, G), 32, false);
  s.hour(13);
  MOCK.creatures.set(bc, opts['b']!);
  s.move(bc, 41, 55, G);
  s.clearCreatures(39, 49, 50, 58, G, G, [bc]);
  MOCK.tiles.add(flash);
  const cast = (anim: string, f: number) => (ctx: never, tile: never, before: boolean): void => {
    const c = ctx as any, t = tile as any;
    if (!before && t.i === flash) c.sprite(t, 'fx:raise', t.sx, t.sy, { anim, tMs: f * 150, steps: 0 });
  };
  out('raise-0', s.iso(39, 54, G, 260, 220));
  MOCK.tile = cast('impact', 1);
  out('raise-1', s.iso(39, 54, G, 260, 220));
  MOCK.tile = cast('impact', 3);
  out('raise-2', s.iso(39, 54, G, 260, 220));
  MOCK.tile = null;
  for (const id of s.world.entities.with(C.Corpse)) if (s.world.entities.get(id, C.Corpse).dwarfName === null) { const q = s.world.entities.get(id, C.Position); if (q?.x === 38 && q?.y === 53) s.world.entities.destroy(id); }
  const second = s.spawn('gloam_warrior', 38, 53, G, 'hostile:gloam');
  MOCK.creatures.set(second, { key: 'risen:gloam_warrior', ring: red, facing: 0 });
  out('raise-3', s.iso(39, 54, G, 260, 220));
}

export const SCENES: Record<string, (saves: Saves, out: Out) => Promise<void>> = { linger, named, kinds, caller };

// ---------- 5: the barrow ----------

SCENES['barrow'] = async (saves, out) => {
  const s = await Stage.open(saves.forest());
  s.hour(13);
  field(s, 20, 72, 36, 83);
  const cx = 28, cy = 77;
  const grassTint = 0x4c7a30;
  const stoneTint = 0xb8b4a8;
  const middle = s.at(cx, cy, G);
  const d = s.dwarves();
  s.move(d[0]!, 24, 78, G);
  // C first, on the flat: one picture over the nine tiles.
  const piece = (key: string) => (ctx: never, tile: never, before: boolean): void => {
    const c = ctx as any, t = tile as any;
    if (before || t.i !== middle) return;
    c.sprite(t, key, t.sx, t.sy, { anim: 'idle', tint: grassTint });
    c.sprite(t, `${key}-stone`, t.sx, t.sy, { anim: 'idle', tint: stoneTint });
  };
  MOCK.tiles.add(middle);
  for (const [n, k] of [['c', 'barrow:mound'], ['d', 'barrow:kerb']] as const) {
    MOCK.tile = piece(k);
    out(`iso-${n}`, s.iso(cx, cy, G, 400, 300));
  }
  MOCK.tile = null;
  // The mound in tiles: soil one level proud, grass on it, the stone in the middle; the chamber under it.
  for (let y = cy - 1; y <= cy + 1; y += 1) for (let x = cx - 1; x <= cx + 1; x += 1) {
    s.map.setKind(s.at(x, y, G), TileKind.Wall, s.mat('loam'));
    s.map.setFlag(s.at(x, y, G), TileFlag.Discovered, true);
    s.floor(x, y, G + 1, 'loam', { grass: true });
    s.floor(x, y, G - 1, 'loam');
  }
  const top = s.at(cx, cy, G + 1);
  const ground = [G, G + 1] as const;
  out('iso-low-a', s.iso(cx, cy, G, 400, 300));
  s.map.setKind(top, TileKind.Boulder, s.mat('limestone'));
  for (const z of ground) {
    out(`a-${z - G}`, s.glyph(20, 72, z, 17, 11, 0));
    out(`iso-a-${z - G}`, s.iso(cx, cy, z, 400, 300));
  }
  const bone = hex('#E8E0C8');
  // The stone as the design has it, on top; and the mound as grass seen from the ground, its stone standing through.
  const around = new Set<number>();
  for (let y = cy - 1; y <= cy + 1; y += 1) for (let x = cx - 1; x <= cx + 1; x += 1) around.add(s.at(x, y, G));
  MOCK.cell = (i, c, g) => (i === top ? { ...c, glyph: g('∩'), fg: bone } : c);
  out('a-1', s.glyph(20, 72, G + 1, 17, 11, 0));
  const green = hex('#2E8B2E');
  MOCK.cell = (i, c, g) => (i === top || i === middle ? { glyph: g('∩'), fg: bone, bg: i === middle ? hex('#1E4A1E') : c.bg } : around.has(i) ? { glyph: g('"'), fg: green, bg: hex('#1E4A1E') } : c);
  out('b-0', s.glyph(20, 72, G, 17, 11, 0));
  out('b-1', s.glyph(20, 72, G + 1, 17, 11, 0));
  MOCK.cell = (i, c, g) => (i === top || i === middle ? { ...c, glyph: g('∩'), fg: bone } : c);
  out('c-0', s.glyph(20, 72, G, 17, 11, 0));
  MOCK.cell = null;
  // B in the graphical mode: the same tiles, a standing stone on them in the boulder's place.
  s.map.setKind(top, TileKind.Floor, s.mat('loam'));
  MOCK.tiles.clear();
  MOCK.tiles.add(top);
  MOCK.tile = (ctx, tile, before) => {
    const c = ctx as any, t = tile as any;
    if (!before && t.i === top) c.sprite(t, 'barrow:stone', t.sx, t.sy, { anim: 'idle', tint: stoneTint });
  };
  for (const z of ground) out(`iso-b-${z - G}`, s.iso(cx, cy, z, 400, 300));
  MOCK.tile = null;
  // The chamber, opened: its goods and its keeper.
  const goods: [string, string, number, number][] = [['short_sword', 'bronze', cx - 1, cy - 1], ['shield', 'bronze', cx + 1, cy - 1], ['ring', 'gold', cx + 1, cy + 1]];
  for (const [id, mat, x, y] of goods) s.item(id, mat, x, y, G - 1);
  const keeper = s.spawn('restless_dead', cx, cy, G - 1, 'hostile:undead');
  s.floor(cx, cy + 2, G - 1, 'loam');
  s.floor(cx, cy + 3, G - 1, 'loam');
  s.move(d[1]!, cx, cy + 3, G - 1);
  for (const [n, look] of Object.entries({ a: FOUR['a']!.wight, b: FOUR['b']!.wight })) {
    MOCK.creatures.set(keeper, look);
    out(`chamber-${n}`, s.glyph(20, 72, G - 1, 17, 11, 0));
    out(`iso-chamber-${n}`, s.iso(cx, cy, G - 1, 400, 300));
  }
};

// ---------- 6: the mere and its mist ----------

SCENES['mere'] = async (saves, out) => {
  const s = await Stage.open(saves.forest());
  s.hour(13);
  const cx = 27, cy = 73;
  const R = 6;
  const sim = s.world.scheduler.byId('04').sim;
  s.clearCreatures(10, 55, 45, 90, 24, 30);
  const below: number[] = [];
  const wet = new Set<number>();
  const bank = new Set<number>();
  for (let y = cy - R - 3; y <= cy + R + 3; y += 1) for (let x = cx - R - 3; x <= cx + R + 3; x += 1) {
    const r = Math.hypot(x - cx, y - cy);
    if (r > R + 3.2) continue;
    s.floor(x, y, G, 'peat');
    if (r > R + 0.3) { bank.add(s.at(x, y, G)); continue; }
    s.map.setKind(s.at(x, y, G), TileKind.Open, 0);
    s.map.setFlag(s.at(x, y, G), TileFlag.Grass, false);
    s.floor(x, y, G - 1, 'peat');
    s.map.setFlag(s.at(x, y, G - 1), TileFlag.Outdoor, true);
    sim.pour(s.at(x, y, G - 1), 7, false, false);
    below.push(s.at(x, y, G - 1));
    wet.add(s.at(x, y, G));
  }
  const body = s.item('bone_pile', 'bone', cx + 7, cy + 2, G);
  const d = s.dwarves();
  s.move(d[0]!, 39, 74, G);
  const teal = hex('#4C9C94');
  const bodyAt = s.at(cx + 7, cy + 2, G);
  const mist = hex('#B8C8C8');
  const h01 = (i: number, k: number): number => { let n = Math.imul(i ^ (k * 0x9e3779b1), 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32; };
  const bog = (i: number, c: any, g: (ch: string) => number): any => (i === bodyAt ? { ...c, glyph: g('%'), fg: teal } : c);
  const dark = (i: number, c: any): any => (wet.has(i) ? { ...c, fg: hex('#2C5C64'), bg: hex('#08161A') } : c);
  MOCK.cell = (i, c, g) => bog(i, c, g);
  out('day-a', s.glyph(16, 62, G, 25, 22, 0));
  out('iso-day-a', s.iso(cx, cy, G, 700, 560));
  MOCK.cell = (i, c, g) => bog(i, dark(i, c), g);
  out('day-b', s.glyph(16, 62, G, 25, 22, 0));
  for (const i of below) MOCK.water.set(i, hex('#16343A'));
  out('iso-day-b', s.iso(cx, cy, G, 700, 560));
  const all = new Set([...wet, ...bank]);
  const mix = (a: number, b: number, t: number): number => { const f = (k: number): number => Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k; return f(16) | f(8) | f(0); };
  const zs = [[cx - 7, cy - 2], [cx + 1, cy + 7], [cx + 5, cy + 5]].map(([x, y]) => s.spawn('restless_dead', x!, y!, G, 'hostile:undead'));
  const dead = new Set(zs.map((id) => { const p = s.world.entities.get(id, C.Position); return s.at(p.x, p.y, p.z); }));
  s.hour(1);
  const night: Record<string, (p: number) => void> = {
    a: (p) => { MOCK.cell = (i, c, g) => { const b = bog(i, c, g); return all.has(i) && !dead.has(i) && h01(i, p + 1) < 1 / 3 ? { ...b, glyph: g('░'), fg: mist } : b; }; },
    b: (p) => { MOCK.cell = (i, c, g) => { const b = bog(i, dark(i, c), g); return all.has(i) ? { ...b, bg: mix(b.bg, mist, 0.2 + 0.28 * h01(i, p + 1)) } : b; }; },
    c: (p) => {
      MOCK.cell = (i, c, g) => bog(i, dark(i, c), g);
      MOCK.cellLit = (i, c, g) => (!all.has(i) ? c : !dead.has(i) && i !== bodyAt && h01(i, p + 1) < 0.2 ? { glyph: g('░'), fg: mix(c.bg, mist, 0.6), bg: mix(c.bg, mist, 0.16) } : { ...c, bg: mix(c.bg, mist, 0.16) });
    },
    // The evening of the warning: wisps on the water only.
    eve: (p) => { MOCK.cell = (i, c, g) => bog(i, dark(i, c), g); MOCK.cellLit = (i, c, g) => (wet.has(i) && h01(i, p + 1) < 0.1 ? { ...c, glyph: g('░'), fg: mix(c.bg, mist, 0.6) } : c); },
  };
  MOCK.cell = null;
  for (const i of all) MOCK.tiles.add(i);
  const iso: Record<string, (ctx: never, tile: never, before: boolean) => void> = {
    a: (ctx, tile, before) => { const c = ctx as any, t = tile as any; if (!before && all.has(t.i)) c.sprite(t, 'fx:veil/mist', t.sx, t.sy, { anim: 'drift', tMs: Math.floor(h01(t.i, 3) * 4) * 150, alpha: 0.7 }); },
    b: (ctx, tile, before) => { const c = ctx as any, t = tile as any; if (!before && all.has(t.i)) c.sprite(t, 'fx:fog/bank', t.sx, t.sy, { tint: mist, alpha: 0.06 + 0.26 * h01(t.i, 5), steps: Math.max(0, t.steps - 2) }); },
  };
  for (const [n, f] of Object.entries(iso)) {
    if (n === 'a') MOCK.water.clear();
    else for (const i of below) MOCK.water.set(i, hex('#16343A'));
    for (const id of zs) MOCK.creatures.set(id, n === 'a' ? FOUR['a']!.drowned : FOUR['b']!.drowned);
    MOCK.tile = f;
    out(`iso-night-${n}`, s.iso(cx, cy, G, 700, 560));
  }
  MOCK.tile = null;
  for (const [n, set] of Object.entries(night)) {
    s.hour(n === 'eve' ? 19 : 1);
    if (n === 'eve') for (const id of zs) s.world.entities.destroy(id);
    for (const id of zs) MOCK.creatures.set(id, n === 'a' ? FOUR['a']!.drowned : FOUR['b']!.drowned);
    for (const p of [0, 1]) { set(p); out(`night-${n}-${p}`, s.glyph(16, 62, G, 25, 22, 0)); }
  }
  MOCK.cell = null;
  MOCK.cellLit = null;
  void body;
};

// ---------- the sites, looked over ----------

SCENES['sites'] = async (saves, out) => {
  const a = await Stage.open(saves.forest());
  a.hour(13);
  out('forest', a.glyph(10, 36, 27, 80, 50, 0));
  const b = await Stage.open(saves.taiga());
  b.hour(13);
  out('taiga', b.glyph(10, 30, 29, 80, 50, 0));
};
