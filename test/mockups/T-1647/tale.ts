/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647, mock-up code, NOT FOR MASTER: the cave, the fight in it, and the tale's viewer, three ways. */
import { FluidType } from '@core/map3d';
import { bar, label } from '@ui/widgets';
import { C, MOCK, registry, type Picture, type Stage, TileFlag, TileKind } from './mock';
import { icon, keys, pick, rule, say, tone, type Tone } from './draw';
import { face, squadsOf } from './panel';

export const Z = 20, OX = 14, OY = 44;
const hash = (x: number, y: number): number => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const blob = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 + (hash(x, y) - 0.5) * 0.35;
export function dig(s: Stage): void {
  const m = s.map; const basalt = s.mat('basalt'), brim = s.mat('brimstone'), obs = s.mat('obsidian');
  for (let y = -6; y < 32; y += 1) for (let x = -10; x < 40; x += 1) { const i = s.at(OX + x, OY + y, Z), j = s.at(OX + x, OY + y, Z + 1); for (const k of [i, j]) { m.setKind(k, TileKind.Wall, basalt); m.fluid[k] = 0; for (const f of [TileFlag.Grass, TileFlag.Discovered]) m.setFlag(k, f, false); } }
  for (let y = 0; y < 96; y += 1) for (let x = 0; x < 96; x += 1) for (const z of [Z - 1, Z, Z + 1]) { m.setFlag(s.at(x, y, z), TileFlag.Discovered, false); m.setDesignation(s.at(x, y, z), 0, 0); }
  s.clear(0, 0, 95, 95, Z);
  const open = (x: number, y: number): boolean => blob(x, y, 12, 11, 8, 6) || blob(x, y, 4, 5, 4, 4) || blob(x, y, 4, 16, 3.4, 3) || (x >= 18 && x <= 28 && Math.abs(y - 11 - Math.round(Math.sin(x / 2.4))) <= 1) || blob(x, y, 8, 8, 4, 3) || blob(x, y, 7, 14, 4, 3);
  for (let y = -4; y < 30; y += 1) for (let x = -8; x < 38; x += 1) {
    const i = s.at(OX + x, OY + y, Z); const o = open(x, y);
    if (o) { m.setKind(i, TileKind.Floor, basalt); m.setFlag(i, TileFlag.Discovered, true); if (blob(x, y, 14, 15.4, 3.2, 1.7)) m.fluid[i] = 7 | (FluidType.Magma << 3) | 16; }
    else { let near = false; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (open(x + dx, y + dy)) near = true; if (near) m.setFlag(i, TileFlag.Discovered, true); if (near && blob(x, y, 2, 17, 5, 4)) m.setKind(i, TileKind.Wall, brim); else if (near && blob(x, y, 14, 18, 5, 2)) m.setKind(i, TileKind.Wall, obs); }
  }
}
const party = (s: Stage): number[] => [...squadsOf({ readers: s.game.host.readers })[2].members, s.dwarves().find((id) => s.e.get(id, C.Creature).name === 'Mette Boarspark')] as number[];
type At = readonly [number, number, string, number];
export interface Moment { dwarves: readonly At[]; beasts: readonly At[]; blood?: readonly (readonly [number, number])[]; heap: number }
/** Facing: 0 east-south, 1 south-west, 2 west-north, 3 north-east. */
export const MOMENTS: Record<string, Moment> = {
  in: { dwarves: [[21, 11, 'walk', 1], [23, 11, 'walk', 1], [22, 12, 'walk', 1], [24, 12, 'walk', 1], [25, 11, 'walk', 1], [19, 11, 'walk', 1], [26, 12, 'walk', 1]], beasts: [[3, 4, 'lying', 0], [5, 6, 'lying', 1], [4, 7, 'lying', 2], [2, 6, 'lying', 0], [6, 4, 'lying', 1]], heap: 12 },
  wakes: { dwarves: [[12, 10, 'walk', 1], [14, 11, 'walk', 1], [13, 12, 'walk', 1], [15, 10, 'walk', 1], [10, 12, 'walk', 1], [16, 12, 'walk', 1], [18, 11, 'walk', 1]], beasts: [[6, 6, 'idle', 0], [3, 4, 'lying', 1], [4, 7, 'lying', 2], [2, 6, 'lying', 0], [5, 3, 'lying', 1]], heap: 12 },
  fight: { dwarves: [[9, 8, 'attack', 2], [10, 10, 'attack', 2], [11, 8, 'lying', 1], [9, 11, 'attack', 2], [6, 14, 'walk', 1], [12, 10, 'hurt', 2], [13, 9, 'walk', 2]], beasts: [[8, 7, 'attack', 0], [8, 10, 'attack', 0], [10, 7, 'attack', 0], [7, 11, 'hurt', 0], [6, 7, 'lying', 0]], blood: [[6, 7], [8, 8], [11, 8], [10, 9], [7, 10]], heap: 12 },
  up: { dwarves: [[11, 9, 'attack', 2], [12, 10, 'walk', 2], [10, 9, 'attack', 2], [11, 11, 'walk', 2], [9, 13, 'walk', 1], [13, 11, 'walk', 2], [15, 11, 'idle', 2]], beasts: [[9, 8, 'attack', 0], [6, 6, 'walk', 0], [9, 10, 'walk', 0], [7, 8, 'walk', 0], [5, 3, 'lying', 1]], heap: 12 },
  runs: { dwarves: [[8, 8, 'attack', 2], [9, 10, 'idle', 2], [11, 8, 'lying', 1], [7, 10, 'walk', 2], [5, 14, 'work', 1], [6, 15, 'work', 1], [11, 9, 'work', 3]], beasts: [[4, 5, 'walk', 2], [8, 10, 'lying', 0], [10, 7, 'lying', 0], [7, 11, 'lying', 0], [6, 7, 'lying', 0]], blood: [[6, 7], [8, 8], [11, 8], [10, 9], [7, 10], [8, 10], [10, 7], [7, 11], [6, 6]], heap: 7 },
  home: { dwarves: [[20, 11, 'walk', 0], [18, 11, 'walk', 0], [17, 11, 'lying', 0], [16, 10, 'walk', 0], [17, 11, 'walk', 0], [24, 12, 'walk', 0], [15, 12, 'walk', 0]], beasts: [[8, 10, 'lying', 0], [10, 7, 'lying', 0], [7, 11, 'lying', 0], [6, 7, 'lying', 0]], blood: [[6, 7], [8, 8], [11, 8], [10, 9], [7, 10], [8, 10], [10, 7]], heap: 0 },
};
export function set(s: Stage, name: string): void {
  const m = MOMENTS[name] as Moment; MOCK.creatures.clear(); MOCK.tiles.clear(); MOCK.tile = null; dig(s);
  party(s).forEach((id, k) => { const [x, y, anim, facing] = m.dwarves[k] as At; s.move(id, OX + x, OY + y, Z); MOCK.creatures.set(id, { anim, facing, ring: k === 2 && anim === 'lying' ? tone({ theme: s.game.theme, color: () => 0 }, 'bad') : 0x55ff55 }); });
  for (const [x, y, anim, facing] of m.beasts) { const id = s.spawn('cave_crawler', OX + x, OY + y, Z, 'wild'); MOCK.creatures.set(id, { anim, facing, ring: anim === 'lying' ? null : 0xff5555 }); }
  for (let k = 0; k < m.heap; k += 1) s.item('raw_stone', 'brimstone', OX + [3, 4, 2, 5, 3, 4][k % 6]! + (k > 5 ? 1 : 0), OY + [15, 16, 16, 15, 17, 14][k % 6]!, Z);
  for (const [x, y] of [[3, 3], [5, 5], [2, 7]] as const) s.item('bone_pile', 'bone', OX + x, OY + y, Z, 2);
  const spots = new Set((m.blood ?? []).map(([x, y]) => s.at(OX + x, OY + y, Z)));
  for (const i of spots) MOCK.tiles.add(i as never);
  MOCK.tile = ((ctx: any, t: any, before: boolean) => { if (before && spots.has(t.i)) ctx.sprite(t, STAIN, t.sx, t.sy, { anim: 'stain', tMs: 0, facing: 0 }); }) as never;
}
export let STAIN = 'fx:blood/1';

export const LINES: readonly (readonly [string, string, Tone])[] = [
  ['in', 'They go in at night, by the east crack. Five crawlers lie asleep.', 'text'],
  ['wakes', 'A crawler wakes. Jarl Bronzeheart wore mail.', 'alert'],
  ['up', 'Four crawlers are up. The Iron Shields stand and fight.', 'text'],
  ['fight', 'Hrolf Marblebrook is down.', 'bad'],
  ['runs', 'The last crawler runs. Twelve brimstone are taken.', 'good'],
  ['home', 'Kolfinna Veinheart carries Hrolf. All seven go home.', 'good'],
];
const AT = [0, 150, 270, 480, 900, 1180]; const END = 1430; const NOW = 3;
const TITLE = 'Our raid on Cinder Hole';
const KEYS: [string, string][] = [['Spc', 'pause'], ['1-4', 'speed'], [',', 'back'], ['.', 'step'], ['m', 'next moment'], ['f', 'follow'], ['k', 'look'], ['Tab', "the fight's log"], ['p', 'keep this tale'], ['Esc', 'close']];
const gold = (s: any): number => s.color('artifact_gold');
function track(s: any, col: number, row: number, cols: number): void {
  AT.forEach((t, k) => { const c = col + Math.round((t / END) * (cols - 1)); s.put(c, row, s.glyphs.index(k === NOW ? '▼' : '│'), k === NOW ? s.theme.key : s.theme.dim, s.theme.black); });
  bar(s, col, row + 1, 480, END, cols, gold(s));
}
function frame(s: any, r: { col: number; row: number; cols: number; rows: number }): void {
  const c = gold(s); const p = (x: number, y: number, ch: string): void => s.put(x, y, s.glyphs.index(ch), c, s.theme.black); const x1 = r.col + r.cols - 1, y1 = r.row + r.rows - 1;
  for (let x = r.col; x <= x1; x += 1) { p(x, r.row, '═'); p(x, y1, '═'); } for (let y = r.row; y <= y1; y += 1) { p(r.col, y, '║'); p(x1, y, '║'); } p(r.col, r.row, '╔'); p(x1, r.row, '╗'); p(r.col, y1, '╚'); p(x1, y1, '╝');
}
/** A: the map view as it is, in a brass frame, the tale in the side panel. */
export function viewA(s: any, _l: any, ctx: any): void {
  const g = s.mode === 'graphics'; const W = 38, x0 = s.cols - W, foot = s.rows - 5; if (!g) s.fill({ col: 60, row: 1, cols: x0 - 61, rows: foot - 2 }, 0x0a0a0a); const t = s.theme;
  frame(s, { col: 0, row: 0, cols: x0, rows: foot }); const head = ` It has happened: ${TITLE}, 13 Summer, Year 4 `; label(s, Math.floor((x0 - head.length) / 2), 0, head, { fg: gold(s), keys: false });
  s.fill({ col: x0, row: 0, cols: W, rows: foot }, g ? t.panelBg : t.black); if (g) s.mark({ kind: 'panel', rect: { col: x0, row: 0, cols: W, rows: foot }, title: TITLE });
  label(s, x0 + 2, 0, TITLE, { fg: t.key, keys: false }); const x = x0 + 2, w = W - 4; let row = 2;
  if (g) icon(s, 'icon:raid/A/cave', x, row, 3, 3); const ix = g ? x + 4 : x; say(s, ix, row, w, '13 Summer, Year 4, by night'); say(s, ix, row + 1, w, 'won', 'good'); say(s, ix, row + 2, w, '7 of 7 came home'); row += 4;
  row = rule(s, x, row, w, 'The tale');
  LINES.forEach(([, line, c], k) => { const at = row; if (k === NOW && g) pick(s, x - 1, row, w + 2); row = say(s, x + 2, row, w - 2, line, k > NOW ? 'dim' : k === NOW ? 'key' : c); if (k <= NOW) s.put(x, at, s.glyphs.index(k === NOW ? '►' : '·'), k === NOW ? t.key : t.dim, t.black); row += 1; });
  row = rule(s, x, row, w, 'Who is there');
  const ids = squadsOf(ctx)[2].members as number[]; const st: [string, Tone][] = [['fighting', 'text'], ['fighting', 'text'], ['down, bleeding', 'bad'], ['fighting', 'text'], ['taking brimstone', 'text'], ['hurt: left arm', 'alert']];
  ids.forEach((id, k) => { const n = (ctx.readers.entities.get(id, C.Creature)?.name ?? '') as string; face(s, ctx, id, x, row); const c = g ? x + 3 : x; label(s, c, row, n, { keys: false }); label(s, c, row + 1, (st[k] as [string, Tone])[0], { fg: tone(s, (st[k] as [string, Tone])[1]), keys: false }); row += g ? 3 : 2; });
  say(s, x, row, w, 'Mette Boarspark, medic: coming up'); row += 2;
  row = rule(s, x, row, w, 'What they took'); say(s, x, row, w, 'nothing yet, of brimstone 12, newts 3', 'dim');
  s.fill({ col: 0, row: foot, cols: s.cols, rows: 5 }, g ? t.panelBg : t.black); track(s, 2, foot + 0, s.cols - 24); label(s, s.cols - 20, foot + 1, 'moment 4 of 6', { fg: t.value, keys: false });
  const kr = foot + (g ? 2 : 3); keys(s, 2, kr, KEYS.slice(0, 7), 2); keys(s, 2, kr + 1, KEYS.slice(7), 2);
}
export const PAPER = 0xd9c79a, INK = 0x3a2a18;
export const HOLE = { col: 66, row: 5, cols: 68, rows: 46 };
/** B: a book lying open: the tale on the left page, a picture of the moment on the right. */
export function viewB(s: any, _l: any, ctx: any): void {
  const red = 0x9c2a1c, faint = 0x8a744c; void ctx; s.fill({ col: 0, row: 0, cols: s.cols, rows: s.rows }, 0x1a120c);
  s.fill({ col: 2, row: 1, cols: s.cols - 4, rows: s.rows - 6 }, PAPER); for (let r = 1; r < s.rows - 5; r += 1) s.put(63, r, s.glyphs.index('│'), faint, PAPER);
  const w = (c: number, r: number, t: string, fg = INK): void => { label(s, c, r, t, { fg, bg: PAPER, keys: false }); };
  const para = (c: number, r: number, cols: number, t: string, fg = INK): number => { let line = ''; for (const q of t.split(' ')) { if ((line + ' ' + q).trim().length > cols) { w(c, r, line, fg); r += 2; line = q; } else line = (line + ' ' + q).trim(); } w(c, r, line, fg); return r + 2; };
  w(6, 4, 'OUR RAID ON CINDER HOLE', red); w(6, 6, '13 Summer, Year 4'); let r = 10;
  const T = ['They went in at night, by the east crack. Five crawlers lay asleep in the den.', 'A crawler woke. Jarl Bronzeheart wore mail.', 'Four crawlers were up. The Iron Shields stood and fought.', 'Hrolf Marblebrook went down.', 'The last crawler ran. Twelve brimstone were taken, and three ember newts.', 'Kolfinna Veinheart carried Hrolf. All seven came home on 22 Summer.'];
  T.forEach((q, k) => { if (k === NOW) s.put(4, r, s.glyphs.index('►'), red, PAPER); r = para(6, r, 54, q, k === NOW ? red : k > NOW ? faint : INK) + 1; });
  w(6, s.rows - 10, 'page 4 of the book of tales', faint);
  w(HOLE.col, HOLE.row + HOLE.rows + 2, 'Hrolf Marblebrook goes down.', red); w(HOLE.col, HOLE.row + HOLE.rows + 4, 'The picture moves till the next moment, then waits.', faint);
  keys(s, 4, s.rows - 3, [['m', 'turn to the next moment'], ['M', 'the one before'], ['Spc', 'pause'], ['Tab', "the fight's log"], ['p', 'keep this tale'], ['Esc', 'close the book']]);
}
export const THUMB = { w: 296, h: 154, x: (k: number): number => 24 + k * 316, y: 836 };
/** C: the map the whole width, the words as a caption, the moments as small pictures along the foot. */
export function viewC(s: any, _l: any, ctx: any): void {
  void ctx; const t = s.theme; const cell = 1920 / s.cols; const top = Math.floor((THUMB.y - 20) / cell);
  s.fill({ col: 0, row: top, cols: s.cols, rows: s.rows - top }, t.panelBg);
  const head = `${TITLE}. 13 Summer, Year 4. Won.`; label(s, 2, 1, head, { fg: gold(s), keys: false });
  const c = LINES[NOW]![1]; const col = Math.floor((s.cols - c.length) / 2); s.fill({ col: col - 2, row: top - 5, cols: c.length + 4, rows: 3 }, t.black); label(s, col, top - 4, c, { fg: t.key, keys: false });
  LINES.forEach(([, l], k) => { const x = Math.ceil(THUMB.x(k) / cell); const short = ['They go in', 'One wakes', 'Four are up', 'Hrolf is down', 'The last one runs', 'Going home'][k] as string; void l; label(s, x, Math.ceil((THUMB.y + THUMB.h + 4) / cell), `${k + 1}  ${short}`, { fg: k === NOW ? t.key : k > NOW ? t.dim : t.text, bg: t.panelBg, keys: false }); });
  keys(s, 2, s.rows - 2, KEYS.filter(([k]) => k !== ',' && k !== '.'), 2);
}
export function paste(d: Picture, q: Picture, x: number, y: number, shade = 1): void { for (let yy = 0; yy < q.height; yy += 1) for (let xx = 0; xx < q.width; xx += 1) for (let c = 0; c < 3; c += 1) (d.rgb as any)[((y + yy) * d.width + x + xx) * 3 + c] = (q.rgb as any)[(yy * q.width + xx) * 3 + c] * shade; }
export function rim(d: Picture, x: number, y: number, w: number, h: number, t: number, c: number): void { for (let yy = y - t; yy < y + h + t; yy += 1) for (let xx = x - t; xx < x + w + t; xx += 1) { if (xx >= x && xx < x + w && yy >= y && yy < y + h) continue; const o = (yy * d.width + xx) * 3; (d.rgb as any)[o] = c >> 16; (d.rgb as any)[o + 1] = (c >> 8) & 255; (d.rgb as any)[o + 2] = c & 255; } }
