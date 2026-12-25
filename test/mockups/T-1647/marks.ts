/** T-1647, mock-up code, NOT FOR MASTER: the marks of the kinds of place, 16 x 16, three ways. */
import { defineSprite } from '@render/sprites/registry';
import { mix, outline, Raster, shade, type Rgb } from '@render/sprites/raster';

export const KINDS = ['cave', 'bandits', 'camp', 'hold', 'old_hall', 'barrow', 'lair', 'steading', 'unknown', 'home'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAME: Record<Kind, string> = { cave: 'beast cave', bandits: 'bandit camp', camp: 'goblin camp', hold: 'goblin hold', old_hall: 'old hall', barrow: 'barrow field', lair: 'lair', steading: 'steading', unknown: 'only heard of', home: 'our hall' };
export const KIND_GLYPH: Record<Kind, readonly [string, string]> = { cave: ['○', 'brown'], bandits: ['^', 'hostile'], camp: ['¥', 'hostile'], hold: ['π', 'hostile_bright'], old_hall: ['Ω', 'magenta'], barrow: ['Θ', 'mound_green'], lair: ['*', 'cyan'], steading: ['⌂', 'trader_hillfolk'], unknown: ['?', 'text_dim'], home: ['☼', 'world_cursor'] };
const T = 16;
const solid = (r: Raster, x: number, y: number): boolean => x >= 0 && y >= 0 && x < T && y < T && r.alphaAt(x, y) > 0;
function poly(r: Raster, points: readonly (readonly [number, number])[], c: Rgb): void {
  for (let y = 0; y < T; y += 1) for (let x = 0; x < T; x += 1) {
    let hit = false; const px = x + 0.5, py = y + 0.5;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const [xi, yi] = points[i] as readonly [number, number]; const [xj, yj] = points[j] as readonly [number, number];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    if (hit) r.set(x, y, c);
  }
}
const oval = (r: Raster, cx: number, cy: number, rx: number, ry: number, c: (x: number, y: number) => Rgb | null): void => { for (let y = 0; y < T; y += 1) for (let x = 0; x < T; x += 1) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) { const q = c(x, y); if (q !== null) r.set(x, y, q); } };
function bevel(r: Raster): void {
  const ch: [number, number, Rgb][] = [];
  for (let y = 0; y < T; y += 1) for (let x = 0; x < T; x += 1) {
    if (!solid(r, x, y)) continue;
    const lit = !solid(r, x, y - 1) || !solid(r, x - 1, y); const dim = !solid(r, x, y + 1) || !solid(r, x + 1, y);
    if (lit !== dim) { const c = r.get(x, y).c; ch.push([x, y, lit ? mix(c, 0xf6f8fa, 0.24) : shade(c, 0.8)]); }
  }
  for (const [x, y, c] of ch) r.set(x, y, c);
}
/** Rows of a picture in letters, each a colour. */
function pix(r: Raster, x0: number, y0: number, rows: readonly string[], pal: Readonly<Record<string, Rgb>>): void {
  rows.forEach((row, y) => Array.from(row).forEach((ch, x) => { const c = pal[ch]; if (c !== undefined) r.set(x0 + x, y0 + y, c); }));
}
const RED = 0xd83a2a, REDL = 0xff7a5a, DARK = 0x1c1614, GOLD = 0xe0aa3a, GOLDL = 0xffe08a, STONE = 0xa09888, STONED = 0x6e685a, STONEL = 0xcac2b2;

/** A: the place itself, small. */
const PLACE: Record<Kind, (r: Raster) => void> = {
  cave: (r) => {
    poly(r, [[1, 15], [2, 8], [5, 3], [8, 1.5], [12, 4], [14, 9], [15, 15]], 0x9a7850);
    poly(r, [[8, 1.5], [12, 4], [14, 9], [15, 15], [12, 15], [11, 8]], 0x765a3c);
    oval(r, 8, 13, 4.4, 5.4, (_x, y) => (y > 14 ? null : DARK));
    r.set(6, 11, GOLDL); r.set(9, 11, GOLDL);
  },
  bandits: (r) => {
    poly(r, [[1, 14], [5.5, 3], [10, 14]], 0xd8b478); poly(r, [[5.5, 3], [10, 14], [7, 14]], 0xa8844c); poly(r, [[4, 14], [5.5, 8], [7, 14]], DARK);
    r.rect(5, 1, 1, 3, 0x6c4626);
    pix(r, 10, 8, [' y  ', ' yo ', 'oyo ', 'ooro', 'brrb'], { y: GOLDL, o: 0xff9a2a, r: RED, b: 0x6c4626 });
  },
  camp: (r) => {
    poly(r, [[3, 10], [8, 3], [13, 10]], 0x5c4660); poly(r, [[8, 3], [13, 10], [10, 10]], 0x3a2a3c);
    r.rect(8, 0, 1, 4, 0x4a2e18); r.rect(9, 0, 4, 1, REDL); r.rect(9, 1, 3, 1, RED); r.rect(9, 2, 2, 1, RED);
    for (const x of [1, 4, 7, 10, 13]) { r.rect(x, 9, 2, 6, 0x8a5a34); r.set(x, 8, 0xb98a58); r.rect(x + 1, 10, 1, 5, 0x5c3a20); }
    for (const x of [3, 6, 9, 12]) r.rect(x, 11, 1, 2, 0x4a2e18);
  },
  hold: (r) => {
    r.rect(1, 3, 4, 12, 0x5c4660); r.rect(11, 3, 4, 12, 0x5c4660); r.rect(5, 7, 6, 8, 0x3a2a3c);
    for (const x of [1, 4, 11, 14]) r.rect(x, 1, 1, 2, 0x5c4660);
    r.rect(5, 6, 1, 1, 0x3a2a3c); r.rect(7, 6, 2, 1, 0x3a2a3c); r.rect(10, 6, 1, 1, 0x3a2a3c);
    r.rect(6, 10, 4, 5, DARK); for (const x of [6, 8]) r.rect(x, 10, 1, 5, 0x8a5a34);
    r.rect(2, 5, 2, 2, RED); r.set(2, 5, REDL); r.rect(12, 5, 2, 2, RED); r.set(12, 5, REDL);
  },
  old_hall: (r) => {
    r.rect(2, 4, 3, 10, STONE); r.rect(2, 4, 3, 1, STONEL); r.rect(11, 7, 3, 7, STONE); r.rect(7, 10, 2, 4, STONED);
    poly(r, [[1, 14], [15, 14], [14, 12], [10, 13], [6, 12], [2, 13]], STONED);
    r.set(5, 6, STONE); r.set(10, 8, STONE); r.set(6, 7, 0xc070c8); r.set(8, 5, 0xc070c8); r.set(4, 2, 0xc070c8);
  },
  barrow: (r) => {
    oval(r, 7.5, 14, 7, 9, (_x, y) => (y > 14 ? null : 0x4f9a3c)); oval(r, 10, 14, 4.4, 7, (_x, y) => (y > 14 ? null : 0x3a7a30));
    r.rect(5, 9, 5, 1, STONEL); r.rect(5, 10, 1, 5, STONE); r.rect(9, 10, 1, 5, STONED); r.rect(6, 10, 3, 5, DARK);
    r.rect(12, 2, 2, 7, STONE); r.set(12, 2, STONEL);
  },
  lair: (r) => {
    pix(r, 1, 1, [
      'h            h', 'hh          hh', ' hh wwwwww hh ', '  hwwwwwwwwh  ', '   wwwwwwwg   ', '  wwwwwwwwwg  ', '  wkkwwwkkwg  ', '  wkrkwkrkwg  ', '  wwkwwwkwwg  ', '   wwwkwwwg   ', '    wwwwwg    ', '    wkwkwg    ', '    w w w     '],
      { h: 0xb8a078, w: 0xece4d0, g: 0xb4a88c, k: DARK, r: 0x58c8e8 });
  },
  steading: (r) => {
    poly(r, [[1, 8], [4, 3], [12, 3], [15, 8]], 0xb4583a); poly(r, [[9, 8], [12, 3], [15, 8]], 0x86402a);
    r.rect(3, 8, 10, 5, 0xe4d4ac); r.rect(7, 9, 2, 4, 0x6c4626); r.set(5, 10, GOLDL); r.set(10, 10, GOLDL);
    for (const x of [1, 4, 11, 14]) r.rect(x, 12, 1, 3, 0x8a5a34); r.rect(1, 13, 5, 1, 0x8a5a34); r.rect(10, 13, 5, 1, 0x8a5a34);
  },
  unknown: (r) => { pix(r, 3, 1, ['  xxxxx  ', ' xxxxxxx ', ' xx   xx ', '      xx ', '     xxx ', '    xxx  ', '   xxx   ', '   xx    ', '   xx    ', '         ', '   xx    ', '   xx    '], { x: 0xd8d4cc }); },
  home: (r) => {
    poly(r, [[0, 15], [8, 1], [16, 15]], 0x8c949e); poly(r, [[8, 1], [16, 15], [10, 15]], 0x646c78);
    r.rect(4, 7, 8, 8, STONEL); r.rect(5, 8, 6, 7, GOLD); r.rect(6, 9, 4, 6, 0x3a2410); r.rect(7, 9, 2, 1, GOLDL); r.rect(7, 11, 2, 4, 0xffb347);
  },
};
/** B: a round plate: its colour is who holds the place, its white sign what it is. */
const FIELD: Record<Kind, Rgb> = { cave: 0x7a5230, bandits: 0xb8641e, camp: 0xa8281e, hold: 0x6a1020, old_hall: 0x7a3a86, barrow: 0x2f7a34, lair: 0x1f6a8a, steading: 0x2a4fa0, unknown: 0x55555c, home: 0xc9963e };
const SIGN: Record<Kind, readonly string[]> = {
  cave: ['  xxxx  ', ' xx  xx ', ' x    x ', 'xx x xxx', 'x      x', 'x      x', 'x      x'],
  bandits: ['x      x', ' x    x ', '  x  x  ', '   xx   ', '  xxxx  ', ' xx  xx ', ' x    x '],
  camp: ['   x    ', 'x xxx  x', 'xxx xxxx', 'xx x xxx', 'xxxxxxxx', 'xx x x x', 'xx x x x'],
  hold: ['x x  x x', 'xxx  xxx', 'xxxxxxxx', 'xxxxxxxx', 'xxx  xxx', 'xxx  xxx', 'xxx  xxx'],
  old_hall: ['  xxxx  ', ' xx  xx ', 'xx    xx', 'xx    xx', ' xx  xx ', '  x  x  ', 'xxx  xxx'],
  barrow: ['        ', '   xx   ', '  xxxx  ', ' xxxxxx ', ' xx  xx ', 'xxx  xxx', 'xxx  xxx'],
  lair: ['x  x  x ', 'x  x  x ', 'xx xx xx', ' x  x  x', ' x  x  x', '  x  x  ', '        '],
  steading: ['   xx   ', '  xxxx  ', ' xxxxxx ', 'xxxxxxxx', ' xx  xx ', ' xx  xx ', ' xx  xx '],
  unknown: ['  xxxx  ', ' xx  xx ', '     xx ', '    xx  ', '   xx   ', '        ', '   xx   '],
  home: ['x      x', 'xx xx xx', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx', '        ', 'xxxxxxxx'],
};
function badge(r: Raster, k: Kind): void {
  const f = FIELD[k];
  oval(r, 8, 8, 7.6, 7.6, (x, y) => (x + y < 11 ? mix(f, 0xffffff, 0.45) : x + y > 20 ? shade(f, 0.55) : mix(f, 0xffffff, 0.2)));
  oval(r, 8, 8, 6.3, 6.3, () => f);
  pix(r, 4, 5, SIGN[k], { x: shade(f, 0.5) }); pix(r, 4, 4, SIGN[k], { x: 0xf6f2e8 });
}
/** C: who holds it, the game's own creature pictures. */
export const HOLDER: Record<Kind, string | null> = { cave: 'cave_crawler', bandits: 'hillfolk_bandit', camp: 'gloam_captain', hold: 'trollkin', old_hall: 'restless_dead', barrow: 'barrow_wight', lair: 'rime_wyrm', steading: 'human', unknown: null, home: 'dwarf' };

const made = new Map<string, Raster>();
export function mark(style: 'A' | 'B', k: Kind): Raster {
  const key = style + k; const was = made.get(key); if (was !== undefined) return was;
  const r = new Raster(T, T);
  if (style === 'A') { PLACE[k](r); if (k !== 'unknown' && k !== 'lair') bevel(r); outline(r); } else { badge(r, k); outline(r); }
  made.set(key, r); return r;
}
for (const st of ['A', 'B'] as const) for (const k of KINDS) defineSprite({ key: `icon:raid/${st}/${k}`, size: { w: T, h: T }, anchor: { x: T / 2, y: T / 2 }, facings: 1, frames: { idle: 1 }, tint: 'none', draw: (r) => r.draw(mark(st, k), 0, 0) });
