/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** The great work's scenes, mock-up code, NOT FOR MASTER. */
import './art';
import * as P from './panels';
import { C, hex, MOCK, Stage, TileFlag, TileKind, type Picture } from './mock';
export type Out = (name: string, p: Picture) => void;
export const SCENES: Record<string, (out: Out) => Promise<void>> = {};
const D = `${(globalThis as any).__SAVES as string}/t-playtest-40-saves`;
export const WINTER = `${D}/28-y4-wi13.deepholm`;
export const SUMMER = `${D}/24-y4-su.deepholm`;

SCENES['look'] = async (out) => {
  const s = await Stage.open(SUMMER, 'graphics', 1);
  s.hour(13); s.ui.log.lines.length = 0;
  s.centre(66, 47, 32); out('z32', s.shot());
  s.centre(70, 45, 27); out('z27', s.shot());
};

const SEAT = 32;
type Spot = { key: string; anim?: string; tint?: number; dx?: number; dy?: number; facing?: number };
const wipe = (): void => { MOCK.creatures.clear(); MOCK.tile = null; MOCK.tiles.clear(); };
export function put(spots: Map<number, Spot[]>): void {
  for (const i of spots.keys()) MOCK.tiles.add(i as never);
  MOCK.tile = ((ctx: any, t: any, b: boolean) => { if (b) return; for (const p of spots.get(t.i) ?? []) ctx.sprite(t, p.key, t.sx + (p.dx ?? 0), t.sy + (p.dy ?? 0), { anim: p.anim ?? 'idle', tMs: 0, facing: p.facing ?? 0, ...(p.tint === undefined ? {} : { tint: p.tint }) }); }) as never;
}
export function calm(s: Stage): void { for (const id of s.e.with(C.Hostile)) { const p = s.e.get(id, C.Position); if (p === undefined || p.z >= 27) s.e.destroy(id); } s.ui.log.lines.length = 0; }
const GRANITE = hex('#A8A49C');


/** Dwarves of the hall set down at work: [x, y, what they do, the way they face]. */
function crew(s: Stage, z: number, spots: readonly (readonly [number, number, string, number])[], from = 0): void {
  const free = s.dwarves().filter((id) => s.e.get(id, C.Soldier) === undefined);
  spots.forEach(([x, y, anim, facing], k) => { const id = free[from + k]; if (id === undefined) return; s.move(id, x, y, z); MOCK.creatures.set(id, { anim, facing, ring: null }); });
}

SCENES['colossus'] = async (out) => {
  const [x, y] = [66, 37];
  for (const anim of ['plinth', 'half', 'done']) {
    const s = await Stage.open(SUMMER, 'graphics', 2);
    calm(s); s.hour(13); wipe();
    s.clear(x - 5, y - 4, x + 4, y + 5, SEAT, false);
    put(new Map([[s.at(x + 1, y + 1, SEAT), [{ key: 'building:colossus', anim, tint: GRANITE }]]]));
    if (anim !== 'done') {
      for (const [dx, dy, n] of [[-4, 3, 3], [-3, 3, 3], [-4, 4, 2], [-3, 4, 1], [3, -3, 2], [3, -2, 2]] as const) s.item('stone_block', 'granite', x + dx, y + dy, SEAT, n);
      s.item('log', 'pine', x - 4, y + 1, SEAT); s.item('log', 'pine', x - 4, y, SEAT);
      crew(s, SEAT, [[x - 2, y + 2, 'tap', 3], [x, y + 2, 'tap', 3], [x + 2, y + 1, 'tap', 2], [x - 3, y + 2, 'walk', 0], [x - 1, y + 4, 'walk', 3], [x + 2, y - 1, 'tap', 2]]);
    } else crew(s, SEAT, [[x - 2, y + 3, 'idle', 3], [x - 1, y + 4, 'idle', 3], [x + 1, y + 3, 'idle', 3]]);
    s.centre(x - 1, y + 1, SEAT); out(anim, s.shot());
  }
};
void TileFlag; void TileKind;

SCENES['bell'] = async (out) => {
  for (const anim of ['pour', 'idle']) {
    const s = await Stage.open(SUMMER, 'graphics', 2);
    calm(s); s.hour(21); wipe();
    s.clear(63, 49, 68, 51, SEAT); 
    put(new Map([[s.at(66, 51, SEAT), [{ key: 'building:great_bell', anim }]]]));
    crew(s, SEAT, anim === 'pour' ? [[67, 49, 'tap', 1], [64, 50, 'idle', 0], [64, 49, 'idle', 0], [68, 51, 'idle', 2]] : [[67, 51, 'tap', 1], [63, 50, 'idle', 0]]);
    s.centre(67, 49, SEAT); out(anim, s.shot());
  }
};

SCENES['road'] = async (out) => {
  const Z = 27;
  for (const n of ['half', 'done']) {
    const s = await Stage.open(SUMMER, 'graphics', 2);
    calm(s); s.hour(13); wipe();
    const spots = new Map<number, Spot[]>();
    const end = n === 'half' ? 85 : 95;
    for (let x = 72; x <= end; x += 1) for (let y = 46; y <= 48; y += 1) {
      s.floor(x, y, Z, y === 47 ? 'basalt' : 'granite');
      for (const f of [TileFlag.Constructed]) s.map.setFlag(s.at(x, y, Z), f, n === 'done' || x < 80);
    }
    for (let x = 71; x <= Math.min(95, end + 1); x += 1) for (const y of [45, 49]) s.map.setFlag(s.at(x, y, Z), TileFlag.Discovered, true);
    s.clear(72, 46, 95, 48, Z);
    if (n === 'done') {
      for (let x = 74; x <= 90; x += 4) { spots.set(s.at(x, 46, Z), [{ key: 'building:lantern', tint: hex('#CD7F32') }]); }
      spots.set(s.at(91, 48, Z), [{ key: 'building:road_gate', tint: GRANITE }]);
      const mule = (x: number, y: number, id: string): void => { const m = s.spawn(id, x, y, Z, 'mountainhome'); MOCK.creatures.set(m, { facing: 2, anim: 'walk', ring: null }); };
      mule(84, 47, 'mule'); mule(87, 47, 'mule'); mule(82, 47, 'dwarf'); mule(89, 47, 'dwarf');
      crew(s, Z, [[76, 47, 'idle', 0], [77, 48, 'idle', 0]]);
    } else {
      for (const x of [74, 78]) spots.set(s.at(x, 46, Z), [{ key: 'building:lantern', tint: hex('#CD7F32') }]);
      crew(s, Z, [[85, 46, 'work', 0], [85, 47, 'work', 0], [85, 48, 'work', 0], [81, 47, 'walk', 2], [79, 48, 'tap', 0]]);
      for (const [x, y] of [[84, 46], [83, 48], [84, 48], [82, 46]] as const) s.item('raw_stone', 'basalt', x, y, Z);
      for (const [x, y] of [[80, 46], [80, 48]] as const) s.item('stone_block', 'granite', x, y, Z, 3);
    }
    put(spots); s.centre(84, 47, Z); out(n, s.shot());
  }
};

/** The great hall, a cross: the nave along x, its crossing at (48,52), an apse at the west; at z27, west of the dining hall. */
const inHall = (x: number, y: number): boolean => (x >= 41 && x <= 59 && y >= 49 && y <= 55) || (x >= 46 && x <= 50 && y >= 45 && y <= 59) || (x === 40 && y >= 50 && y <= 54);
const PILLARS: readonly (readonly [number, number])[] = [[45, 48], [51, 48], [45, 56], [51, 56]];
SCENES['hall'] = async (out) => {
  const Z = 27;
  for (const n of ['half', 'done'] as const) {
    const s = await Stage.open(SUMMER, 'graphics', 2);
    calm(s); s.hour(13); wipe();
    const done = n === 'done';
    const dug = (x: number, y: number): boolean => inHall(x, y) && (done || x >= 47 || (x === 46 && y > 50));
    const spots = new Map<number, Spot[]>();
    const add = (x: number, y: number, ...p: Spot[]): void => { spots.set(s.at(x, y, Z), [...(spots.get(s.at(x, y, Z)) ?? []), ...p]); };
    for (let x = 39; x <= 60; x += 1) for (let y = 44; y <= 60; y += 1) {
      const i = s.at(x, y, Z);
      if (dug(x, y)) {
        const cross = Math.abs(x - 48) <= 2 && Math.abs(y - 52) <= 2;
        const run = y === 52 || (x === 48 && !cross);
        const paved = done || x >= 54;
        s.floor(x, y, Z, !paved ? 'basalt' : cross ? ((x + y) % 2 === 0 ? 'marble' : 'basalt') : run ? 'brick' : 'granite');
        s.map.setFlag(i, paved ? TileFlag.Constructed : TileFlag.Smoothed, paved || x >= 51);
        if (done && !cross && !run) { s.map.setFlag(i, TileFlag.Smoothed, true); s.map.setFlag(i, TileFlag.Constructed, false); s.map.setFlag(i, TileFlag.Engraved, true); }
      } else if ([-1, 0, 1].some((a) => [-1, 0, 1].some((b) => dug(x + a, y + b))) && x < 60) {
        if (s.map.kindAt(i) === TileKind.Wall) { s.map.setFlag(i, TileFlag.Discovered, true); if (done) { s.map.setFlag(i, TileFlag.Smoothed, true); s.map.setFlag(i, TileFlag.Engraved, true); } }
      }
    }
    s.clear(39, 44, 59, 60, Z);
    void PILLARS;
    const gold = hex('#FFD24A'), silver = hex('#C8D0D8'), bronze = hex('#CD7F32');
    if (done) {
      add(48, 52, { key: 'building:hearth', anim: 'lit', tint: GRANITE });
      add(40, 52, { key: 'building:statue', tint: gold });
      for (const [x, y] of [[47, 45], [49, 45]] as const) add(x, y, { key: 'building:statue', tint: silver });
      for (const [x, y] of [[47, 59], [49, 59]] as const) add(x, y, { key: 'building:statue', tint: bronze, facing: 3 });
      for (const x of [43]) { add(x, 49, { key: 'building:lantern', tint: bronze }); add(x, 55, { key: 'building:lantern', tint: bronze }); }
      for (const [x, y] of [[46, 47], [50, 47], [46, 57], [50, 57]] as const) add(x, y, { key: 'building:lantern', tint: bronze });
      for (const y of [50, 54]) for (let x = 52; x <= 58; x += 1) { add(x, y, { key: 'building:table', tint: hex('#8A5A34') }); }
      for (const [y, f] of [[49, 1], [51, 3], [53, 1], [55, 3]] as const) for (let x = 52; x <= 58; x += 1) add(x, y, { key: 'building:chair', tint: hex('#B08050'), facing: f });
      const guests: [number, number, string, number][] = [[46, 51, 'idle', 0], [47, 54, 'idle', 3], [49, 50, 'idle', 1], [50, 53, 'idle', 2], [46, 53, 'idle', 0], [50, 51, 'idle', 2], [44, 52, 'walk', 0], [42, 51, 'idle', 2], [42, 53, 'idle', 2], [48, 47, 'idle', 3], [55, 52, 'walk', 2], [48, 57, 'walk', 3], [53, 49, 'sit', 1], [54, 49, 'sit', 1], [56, 49, 'sit', 1], [55, 53, 'sit', 1], [57, 53, 'sit', 1]];
      crew(s, Z, guests);
    } else {
      add(58, 49, { key: 'building:lantern', tint: bronze }); add(58, 55, { key: 'building:lantern', tint: bronze }); add(53, 49, { key: 'building:lantern', tint: bronze });
      crew(s, Z, [[47, 47, 'work', 2], [47, 50, 'work', 2], [47, 54, 'work', 2], [52, 51, 'tend', 0], [54, 54, 'tend', 0], [50, 52, 'walk', 0], [49, 57, 'work', 1], [56, 52, 'walk', 2]]);
      for (const [x, y] of [[48, 46], [48, 49], [49, 53], [48, 55], [50, 58], [49, 48], [48, 51]] as const) s.item('raw_stone', 'basalt', x, y, Z);
      for (const [x, y, k] of [[53, 50, 3], [54, 50, 3], [53, 55, 2]] as const) s.item('stone_block', 'granite', x, y, Z, k);
    }
    put(spots); s.centre(50, 52, Z); out(n, s.shot());
  }
};

SCENES['panels'] = async (out) => {
  const [x, y] = [66, 37];
  const open = async (anim: string | null): Promise<Stage> => {
    const s = await Stage.open(SUMMER, 'graphics', 2);
    calm(s); s.hour(13); wipe();
    s.clear(x - 5, y - 4, x + 4, y + 5, SEAT, false);
    if (anim !== null) {
      put(new Map([[s.at(x + 1, y + 1, SEAT), [{ key: 'building:colossus', anim, tint: GRANITE }]]]));
      for (const [dx, dy, n] of [[-4, 3, 3], [-3, 3, 3], [-4, 4, 2], [-3, 4, 1], [3, -3, 2], [3, -2, 2]] as const) s.item('stone_block', 'granite', x + dx, y + dy, SEAT, n);
      crew(s, SEAT, [[x - 2, y + 2, 'tap', 3], [x, y + 2, 'tap', 3], [x + 2, y + 1, 'tap', 2], [x - 3, y + 2, 'walk', 0], [x - 1, y + 4, 'walk', 3], [x + 2, y - 1, 'tap', 2]]);
    }
    s.centre(x + 3, y + 3, SEAT);
    return s;
  };
  const s = await open('half');
  s.key('u');
  MOCK.data['units'] = P.page; out('a', s.shot());
  delete MOCK.data['units']; MOCK.data['line'] = P.LINE; out('c', s.shot());
  MOCK.data = {}; s.key('Esc');
  s.game.pushScreen(new P.WorkScreen()); out('b', s.shot());
  const o = await open(null);
  o.key('u'); MOCK.data['units'] = P.offer; out('offer', o.shot());
};

SCENES['after'] = async (out) => {
  const [x, y] = [66, 37];
  for (const n of ['shut', 'boots', 'tomb'] as const) {
    const s = await Stage.open(SUMMER, 'graphics', 2);
    calm(s); s.hour(13); wipe();
    if (n === 'tomb') { s.centre(74, 62, SEAT); out(n, s.shot()); continue; }
    s.clear(x - 5, y - 4, x + 4, y + 5, SEAT, false);
    if (n === 'shut') {
      s.clear(50, 30, 72, 47, SEAT, true, false);
      put(new Map([[s.at(x + 1, y + 1, SEAT), [{ key: 'building:colossus', anim: 'done', tint: GRANITE }]]]));
      const g = [[-2, 1, 'attack', 0], [-2, 0, 'attack', 0], [0, 2, 'attack', 3], [1, 2, 'attack', 3], [-1, 2, 'attack', 3], [-3, 3, 'idle', 0], [-4, 2, 'idle', 0], [2, 1, 'attack', 2], [-2, 4, 'idle', 3], [-5, 4, 'idle', 0]] as const;
      g.forEach(([dx, dy, anim, facing], k) => { const id = s.spawn(k === 5 ? 'gloam_captain' : k % 4 === 3 ? 'gloam_archer' : 'gloam_warrior', x + dx, y + dy, SEAT, 'gloam'); MOCK.creatures.set(id, { anim, facing }); });
    } else {
      put(new Map([[s.at(x + 1, y + 1, SEAT), [{ key: 'building:colossus', anim: 'boots', tint: GRANITE }]]]));
      crew(s, SEAT, [[x - 2, y + 3, 'idle', 3], [x - 3, y + 2, 'idle', 0]]);
    }
    s.centre(x - 1, y + 1, SEAT); out(n, s.shot());
  }
};
