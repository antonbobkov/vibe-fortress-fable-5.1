/**
 * T-921: the mock's code-drawn things: creatures from small pixel templates drawn for this mock,
 * trees and shrubs grown from blobs, items, furniture and workshops built of boxes. All of it is
 * coloured from the game's own content (a material's colour, a species' colour) and shaded here.
 */

import { type Box, drawBox, K, lit, type Projection, project, solidBox } from './iso';
import { hash01, mix, Raster, type Rgb, rgb, shade } from './raster';
import { drawBuildingRow, drawCropSpecies, drawGear, drawItemRow, SPECIES_COLORS, SPECIES_TEMPLATES } from './assets';
import type { BuildingInfo, CreatureInfo, ItemInfo } from './world-model';

// ---------- creatures ----------

/**
 * Pixel templates, one character a pixel: `.` is empty; the letters are filled from the creature's
 * colours by {@link drawCreature}. Drawn for this mock: a stocky bearded dwarf, a hooded raider
 * and two four-legged animals.
 */
const DWARF = [
  '...hhh...',
  '..hhhhh..',
  '.hhhhhhh.',
  '.kseseSk.',
  '..sssss..',
  '.bbbbbbb.',
  'tbbbbbbbt',
  'ttbbbbbtt',
  'tttbbbttt',
  'stttktttS',
  '.tttkttt.',
  '.ttt.ttt.',
  '.kk...kk.',
  '.kk...kk.',
];

const RAIDER = [
  '...kkk...',
  '..kkkkk..',
  '.kkgkgkk.',
  '.kkkkkkk.',
  '..kmmmk..',
  '.ccccccc.',
  'ccccccccc',
  'ccrcccrcc',
  '.ccccccc.',
  '.ccccccc.',
  '.ccc.ccc.',
  '.ccc.ccc.',
  '.kk...kk.',
];

const BEAST = [
  '..kkkkkkk..',
  '.kkgkkkgkk.',
  '.kkkkkkkkk.',
  '..kmmmmmk..',
  'cccccccccc.',
  'ccccccccccc',
  'ccccccccccc',
  'ccccccccccc',
  '.ccccccccc.',
  '.ccccccccc.',
  '.cccc.cccc.',
  '.cccc.cccc.',
  '.cccc.cccc.',
  '.kkk...kkk.',
];

const QUAD_LARGE = [
  '..........ff..',
  '.........ffff.',
  '.........fefFn',
  'f.fffffffffff.',
  '.ffffffffffff.',
  '..ffffffffff..',
  '..ffdffffdff..',
  '..f.f....f.f..',
  '..k.k....k.k..',
];

const QUAD_SMALL = [
  '.......ff.',
  '......fef.',
  'f.fffffff.',
  '.fffffff..',
  '.f.f..f.f.',
  '.k.k..k.k.',
];

/** A wizard: a tall pointed hat, a long robe with stars, a staff with a glowing head. */
const WIZARD = [
  '....h....',
  '....h....',
  '...hhh...',
  '...hhh...',
  '..hhhhh..',
  '.hhhhhhh.',
  '..seses..',
  '..sssss..',
  '..bbbbb..',
  '.rrbbbrr.',
  'rrrrrrrrr',
  'rrrorrrrr',
  'rrrrrrorr',
  'rrorrrrrr',
  'rrrrrrrrr',
  '.kk...kk.',
];

/** A sheep: a round fleece, a dark face. */
const SHEEP = [
  '...........',
  '..fffffff..',
  '.fffffffffk',
  'ffffffffffkk',
  'fffffffffkek',
  '.fffffffff..',
  '..k.k..k.k..',
  '..k.k..k.k..',
];

/** A deer: long legs, antlers. */
const DEER = [
  '.........a.a.',
  '..........aa.',
  '.........fff.',
  '.........fefn',
  'f.ffffffffff.',
  '.fffffffffff.',
  '..fdfffffdf..',
  '..f.f...f.f..',
  '..f.f...f.f..',
  '..k.k...k.k..',
];

/** A bird with its wings up, and down (the flying bird of the demo). */
export const BIRD_UP = [
  'w.......w',
  'ww.....ww',
  '.wwwbwww.',
  '...bbbe..',
  '....b....',
];
export const BIRD_DOWN = [
  '.........',
  '...wbw...',
  '.wwbbbew.',
  'ww..b..ww',
  'w.......w',
];

const HATS: readonly Rgb[] = [0x8a3324, 0x2f5d8a, 0x3f7a3a, 0x8a6a24, 0x6a3a7a, 0x7a7a6a];
const BEARDS: readonly Rgb[] = [0x6b3e1f, 0xa8582a, 0x3a2a1e, 0xc8c0b0, 0x8a6a3a];
const TUNICS: readonly Rgb[] = [0x5a6a3a, 0x7a4a2a, 0x4a5a7a, 0x6a4a6a, 0x8a7a5a, 0x5a5a5a];
const SKIN = 0xe0a878;
const DARK = 0x2a2018;

/** Draw a creature standing with its feet at (fx, fy). */
export function drawCreature(r: Raster, c: CreatureInfo, fx: number, fy: number, alpha = 1): void {
  const pick = <T>(list: readonly T[], salt: number): T => list[Math.floor(hash01(c.id, salt) * list.length)] as T;
  let tpl: readonly string[];
  const colors: Record<string, Rgb> = { k: DARK };
  const own = SPECIES_TEMPLATES[c.species];
  if (own !== undefined) {
    tpl = own;
    Object.assign(colors, SPECIES_COLORS[c.species] ?? {});
  } else if (c.role === 'wizard') {
    tpl = WIZARD;
    colors['h'] = 0x3a3a9a;
    colors['r'] = 0x4a3aa8;
    colors['o'] = 0xf0e060;
    colors['b'] = 0xd8d8e0;
    colors['s'] = SKIN;
    colors['e'] = 0x1a1410;
  } else if (c.cls === 'dwarf') {
    tpl = DWARF;
    colors['h'] = c.soldier ? 0xa8b0b8 : pick(HATS, 1);
    colors['b'] = pick(BEARDS, 2);
    colors['t'] = c.soldier ? 0x6a7078 : pick(TUNICS, 3);
    colors['s'] = SKIN;
    colors['S'] = SKIN;
    colors['e'] = 0x1a1410;
    if (c.child) colors['b'] = SKIN;
  } else if (c.cls === 'hostile' && c.size >= 100) {
    tpl = BEAST;
    colors['c'] = mix(c.color, 0x40203a, 0.35);
    colors['g'] = 0xf0f060;
    colors['m'] = 0x601818;
  } else if (c.cls === 'hostile' || c.species === 'human' || c.species === 'elf' || c.species.endsWith('bearer')) {
    tpl = RAIDER;
    colors['c'] = c.cls === 'hostile' ? mix(c.color, 0x3a2a4a, 0.45) : c.color;
    colors['k'] = c.cls === 'hostile' ? 0x1e1a26 : DARK;
    colors['g'] = c.cls === 'hostile' ? 0xd8f060 : 0x201810;
    colors['m'] = 0x3a3040;
    colors['r'] = c.cls === 'hostile' ? 0x8a2a2a : c.color;
  } else if (c.species === 'sheep' || c.species.endsWith('goat')) {
    tpl = SHEEP;
    colors['f'] = mix(c.color, 0xf0ece0, 0.5);
    colors['k'] = 0x3a3028;
    colors['e'] = 0xf0f0f0;
  } else if (c.species === 'deer' || c.species === 'elk' || c.species === 'reindeer') {
    tpl = DEER;
    colors['f'] = c.color;
    colors['d'] = shade(c.color, 0.7);
    colors['a'] = 0xd8c8a0;
    colors['e'] = 0x101010;
    colors['n'] = 0x201810;
  } else {
    tpl = c.size >= 30 ? QUAD_LARGE : QUAD_SMALL;
    colors['f'] = c.color;
    colors['F'] = shade(c.color, 1.2);
    colors['d'] = shade(c.color, 0.7);
    colors['e'] = 0x101010;
    colors['n'] = 0x201810;
  }
  const flip = hash01(c.id, 9) < 0.5;
  const h = tpl.length;
  const w = (tpl[0] ?? '').length;
  const x0 = Math.round(fx - w / 2);
  const y0 = Math.round(fy - h);
  // A soft shadow on the ground.
  for (let dx = -5; dx <= 5; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
    if ((dx * dx) / 25 + dy * dy <= 1) r.set(Math.round(fx) + dx, Math.round(fy) + dy, 0x000000, 0.25 * alpha);
  }
  const at = (i: number, j: number): string => {
    const row = tpl[j] ?? '';
    return row[flip ? w - 1 - i : i] ?? '.';
  };
  // A dark outline first, so every sprite reads on any ground.
  for (let j = -1; j <= h; j += 1) for (let i = -1; i <= w; i += 1) {
    if (at(i, j) !== '.' && j >= 0 && j < h && i >= 0 && i < w) continue;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
      const ii = i + (a as number), jj = j + (b as number);
      return ii >= 0 && jj >= 0 && ii < w && jj < h && at(ii, jj) !== '.';
    });
    if (near) r.set(x0 + i, y0 + j, 0x100c0a, 0.75 * alpha);
  }
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const ch = at(i, j);
      if (ch === '.') continue;
      let col = colors[ch] ?? colors[ch.toLowerCase()] ?? 0xff00ff;
      // Light from the upper left: the sprite's left half a little brighter.
      col = shade(col, i < w / 2 !== flip ? 1.08 : 0.92);
      if (c.down) col = mix(col, 0x601010, 0.4);
      if (c.asleep) col = mix(col, 0x3a4a8a, 0.3);
      r.set(x0 + i, y0 + j, col, alpha);
    }
  }
  if (c.cls === 'dwarf' && c.soldier && c.gear === undefined) {
    // A spear held upright.
    const sx = flip ? x0 - 1 : x0 + w;
    for (let j = -4; j < h - 2; j += 1) r.set(sx, y0 + j, 0x7a5a3a, alpha);
    r.set(sx, y0 - 5, 0xd0d8e0, alpha);
    r.set(sx, y0 - 6, 0xd0d8e0, alpha);
  }
  if (c.gear !== undefined && own === undefined) {
    drawGear(r, x0, y0, w, h, flip, c.gear, alpha);
    return;
  }
  if (c.species === 'troll') {
    // A tree-limb club.
    const sx = flip ? x0 - 1 : x0 + w;
    for (let j = 4; j < h - 2; j += 1) { r.set(sx, y0 + j, 0x6a4a2a, alpha); if (j < 8) r.set(sx + (flip ? -1 : 1), y0 + j, 0x5a3a20, alpha); }
    return;
  }
  if (own !== undefined) return;
  if (c.role === 'wizard') {
    // A staff with a glowing head.
    const sx = flip ? x0 - 1 : x0 + w;
    for (let j = 2; j < h; j += 1) r.set(sx, y0 + j, 0x6a4a2a, alpha);
    for (const [dx, dy, col] of [[0, 0, 0xffffc0], [-1, 0, 0x80e0ff], [1, 0, 0x80e0ff], [0, -1, 0x80e0ff], [0, 1, 0x80e0ff]] as const) r.set(sx + dx, y0 + 1 + dy, col, alpha);
  } else if (c.role === 'crossbow') {
    // A crossbow held across the chest.
    for (let i = -2; i < w + 2; i += 1) r.set(x0 + i, y0 + 8, 0x6a4a2a, alpha);
    for (let j = 6; j <= 10; j += 1) r.set(flip ? x0 - 2 : x0 + w + 1, y0 + j, 0x9aa0a8, alpha);
  } else if (c.cls === 'dwarf' && !c.soldier && hash01(c.id, 21) < 0.45) {
    // A tool over the shoulder: a pick or an axe.
    const sx = flip ? x0 - 1 : x0 + w;
    for (let j = 3; j < 11; j += 1) r.set(sx, y0 + j, 0x7a5a3a, alpha);
    const head = hash01(c.id, 22) < 0.5 ? [[-1, 3], [1, 3], [-2, 4], [2, 4]] : [[1, 3], [1, 4], [2, 4], [1, 5]];
    for (const [dx, dy] of head) r.set(sx + (dx as number), y0 + (dy as number), 0xb0b8c0, alpha);
  }
  if (c.cls === 'hostile' && c.species.includes('archer')) {
    const bx = flip ? x0 - 2 : x0 + w + 1;
    for (let j = 3; j < 11; j += 1) r.set(bx + (j === 3 || j === 10 ? (flip ? 1 : -1) : 0), y0 + j, 0x8a6a3a, alpha);
  } else if (c.cls === 'hostile' && c.size < 100) {
    const bx = flip ? x0 - 1 : x0 + w;
    for (let j = 4; j < 11; j += 1) r.set(bx, y0 + j, 0xc0c8d0, alpha);
  }
}

// ---------- plants ----------

function blob(r: Raster, cx: number, cy: number, rad: number, base: Rgb, seed: number, alpha = 1): void {
  for (let dy = -rad; dy <= rad; dy += 1) {
    for (let dx = -rad - 1; dx <= rad + 1; dx += 1) {
      const d = (dx * dx) / ((rad + 1) * (rad + 1)) + (dy * dy) / (rad * rad);
      const n = hash01(seed, dx, dy);
      if (d > 1 - n * 0.25) continue;
      // Lit from the upper left; leaves dithered.
      const light = 1.15 - (dx + dy) / (rad * 4) - d * 0.25;
      let c = shade(base, light);
      if (n < 0.18) c = shade(c, 1.25);
      else if (n > 0.85) c = shade(c, 0.75);
      r.set(cx + dx, cy + dy, c, alpha);
    }
  }
}

/** A tree whose trunk stands at (fx, fy): a broadleaf crown or a conifer's tiers. */
export function drawTree(r: Raster, fx: number, fy: number, leaf: Rgb, trunk: Rgb, conifer: boolean, seed: number, alpha = 1, kind = ''): void {
  const x = Math.round(fx), y = Math.round(fy);
  for (let dx = -3; dx <= 3; dx += 1) for (let dy = -1; dy <= 1; dy += 1) r.set(x + dx, y + dy, 0x000000, 0.22 * alpha);
  if (kind !== '' && drawSpecies(r, x, y, leaf, trunk, seed, alpha, kind)) return;
  const trunkH = conifer ? 8 : 12;
  for (let j = 0; j < trunkH; j += 1) {
    r.set(x - 1, y - j, shade(trunk, 1.1), alpha);
    r.set(x, y - j, trunk, alpha);
    r.set(x + 1, y - j, shade(trunk, 0.75), alpha);
  }
  if (conifer) {
    const tiers = 4;
    for (let t = 0; t < tiers; t += 1) {
      const ty = y - trunkH + 2 - t * 6;
      const half = 9 - t * 2;
      for (let j = 0; j < 9; j += 1) {
        const w = Math.round((half * j) / 8);
        for (let i = -w; i <= w; i += 1) {
          const n = hash01(seed, t, i, j);
          let c = shade(leaf, i < 0 ? 1.05 : 0.8);
          if (n < 0.12) c = shade(c, 1.3);
          r.set(x + i, ty - 8 + j, c, alpha);
        }
      }
    }
    return;
  }
  const top = y - trunkH - 6;
  const count = 4 + Math.floor(hash01(seed, 1) * 3);
  for (let k = 0; k < count; k += 1) {
    const a = hash01(seed, k, 2) * Math.PI * 2;
    const d = 3 + hash01(seed, k, 3) * 5;
    blob(r, x + Math.round(Math.cos(a) * d * 1.3), top + Math.round(Math.sin(a) * d * 0.8), 5 + Math.floor(hash01(seed, k, 4) * 3), leaf, seed + k, alpha);
  }
  blob(r, x - 1, top - 3, 7, shade(leaf, 1.05), seed + 99, alpha);
}

export function drawShrub(r: Raster, fx: number, fy: number, leaf: Rgb, seed: number, alpha = 1): void {
  blob(r, Math.round(fx), Math.round(fy) - 3, 3 + Math.floor(hash01(seed) * 2), leaf, seed, alpha);
  if (hash01(seed, 7) < 0.4) r.set(Math.round(fx) + 1, Math.round(fy) - 5, 0xd04060, alpha);
}

export function drawSapling(r: Raster, fx: number, fy: number, leaf: Rgb, alpha = 1): void {
  const x = Math.round(fx), y = Math.round(fy);
  for (let j = 0; j < 5; j += 1) r.set(x, y - j, 0x6a5030, alpha);
  for (const [dx, dy] of [[-1, -5], [1, -5], [-2, -4], [2, -6], [0, -6], [-1, -3], [1, -4]] as const) r.set(x + dx, y + dy, leaf, alpha);
}

// ---------- items ----------

/** Up to three items on a tile, as small things laid on the floor. */
export function drawItems(r: Raster, p: Projection, u: number, v: number, z: number, items: readonly ItemInfo[], seed: number, alpha = 1): void {
  const spots: readonly (readonly [number, number])[] = [[0.3, 0.3], [0.62, 0.38], [0.38, 0.64]];
  const shown = items.slice(0, 3);
  for (let k = 0; k < shown.length; k += 1) {
    const it = shown[k] as ItemInfo;
    const [a, b] = spots[k] as readonly [number, number];
    const bu = u + a, bv = v + b;
    if (drawItemRow(r, p, bu, bv, z, it, alpha)) continue;
    const cat = it.category;
    const c = it.color;
    if (cat === 'wood/log') {
      solidBox(r, p, { u: bu - 0.18, v: bv - 0.06, z, du: 0.36, dv: 0.12, dz: 0.12 }, shade(c, 0.9), alpha);
      solidBox(r, p, { u: bu - 0.16, v: bv + 0.07, z, du: 0.34, dv: 0.12, dz: 0.12 }, c, alpha);
      solidBox(r, p, { u: bu - 0.14, v: bv, z: z + 0.12, du: 0.3, dv: 0.12, dz: 0.11 }, shade(c, 1.1), alpha);
    } else if (cat === 'container/barrel') {
      drawBox(r, p, { u: bu - 0.12, v: bv - 0.12, z, du: 0.24, dv: 0.24, dz: 0.38 }, (f, _a, bb) => (bb > 0.18 && bb < 0.26) || (bb > 0.72 && bb < 0.8) ? lit(f, 0x3a3a3a) : lit(f, shade(c, f === 'top' ? 0.8 : 1)), alpha);
    } else if (cat.startsWith('container/')) {
      solidBox(r, p, { u: bu - 0.14, v: bv - 0.12, z, du: 0.28, dv: 0.24, dz: 0.22 }, c, alpha, true);
    } else if (cat.startsWith('bar/')) {
      solidBox(r, p, { u: bu - 0.14, v: bv - 0.06, z, du: 0.28, dv: 0.12, dz: 0.06 }, shade(c, 1.1), alpha, true);
      solidBox(r, p, { u: bu - 0.12, v: bv + 0.08, z, du: 0.28, dv: 0.12, dz: 0.06 }, c, alpha, true);
    } else if (cat === 'stone/block' || cat === 'wood/block') {
      solidBox(r, p, { u: bu - 0.13, v: bv - 0.13, z, du: 0.26, dv: 0.26, dz: 0.2 }, c, alpha, true);
    } else if (cat.startsWith('stone/') || cat === 'ore') {
      drawBox(r, p, { u: bu - 0.12, v: bv - 0.1, z, du: 0.24, dv: 0.2, dz: 0.14 }, (f, aa, bb) => {
        const n = hash01(seed, k, Math.floor(aa * 6), Math.floor(bb * 6));
        return lit(f, n < 0.2 ? shade(c, 1.3) : n > 0.8 ? shade(c, 0.7) : c);
      }, alpha);
    } else if (cat.startsWith('refuse/')) {
      solidBox(r, p, { u: bu - 0.2, v: bv - 0.1, z, du: 0.4, dv: 0.2, dz: 0.08 }, cat === 'refuse/skeleton' ? 0xe0d8c0 : 0x7a2018, alpha);
    } else if (cat.startsWith('weapon/') || cat.startsWith('tool/') || cat === 'ammo') {
      // A blade or a haft laid down: a long thin bar with a grip.
      solidBox(r, p, { u: bu - 0.22, v: bv - 0.03, z, du: 0.34, dv: 0.06, dz: 0.04 }, cat.startsWith('tool/') ? 0x8a6a40 : shade(c, 1.15), alpha);
      solidBox(r, p, { u: bu + 0.12, v: bv - 0.06, z, du: 0.08, dv: 0.12, dz: 0.05 }, cat.startsWith('tool/') ? shade(c, 1.1) : 0x5a3a20, alpha);
    } else if (cat.startsWith('armor/') || cat.startsWith('clothing/')) {
      const metal = cat.startsWith('armor/');
      solidBox(r, p, { u: bu - 0.12, v: bv - 0.12, z, du: 0.24, dv: 0.24, dz: metal ? 0.16 : 0.06 }, metal ? shade(c, 1.1) : c, alpha, true);
      if (metal) solidBox(r, p, { u: bu - 0.08, v: bv - 0.08, z: z + 0.16, du: 0.16, dv: 0.16, dz: 0.06 }, shade(c, 1.25), alpha);
    } else if (cat === 'food/meat/raw' || cat === 'food/meat/cured' || cat === 'food/fish/raw' || cat === 'food/fish/cured') {
      solidBox(r, p, { u: bu - 0.14, v: bv - 0.08, z, du: 0.28, dv: 0.16, dz: 0.08 }, cat.includes('fish') ? 0x9ab0c0 : 0xb04a40, alpha, true);
    } else if (cat.startsWith('food/meal')) {
      solidBox(r, p, { u: bu - 0.14, v: bv - 0.14, z, du: 0.28, dv: 0.28, dz: 0.03 }, 0xe8e4d8, alpha);
      solidBox(r, p, { u: bu - 0.07, v: bv - 0.07, z: z + 0.03, du: 0.14, dv: 0.14, dz: 0.05 }, cat.endsWith('lavish') ? 0xc87a30 : 0x9a7040, alpha);
    } else if (cat.startsWith('textile/')) {
      drawBox(r, p, { u: bu - 0.16, v: bv - 0.07, z, du: 0.32, dv: 0.14, dz: 0.12 }, (f, aa) => lit(f, f === 'top' && aa % 0.25 < 0.05 ? shade(c, 0.8) : c), alpha);
    } else if (cat.startsWith('stone/gem') || cat === 'craft/ring' || cat === 'craft/amulet' || cat === 'craft/crown') {
      const at = project(p, bu, bv, z + 0.05);
      for (const [dx, dy, k2] of [[0, -2, 1.5], [-1, -1, 1.1], [1, -1, 0.8], [0, -1, 1.2], [0, 0, 0.9], [-1, 0, 1], [1, 0, 0.7]] as const) r.set(Math.round(at.x) + dx, Math.round(at.y) + dy, shade(c, k2), alpha);
      r.set(Math.round(at.x) + 1, Math.round(at.y) - 3, 0xffffff, alpha);
    } else if (cat.startsWith('craft/')) {
      solidBox(r, p, { u: bu - 0.05, v: bv - 0.05, z, du: 0.1, dv: 0.1, dz: 0.24 }, shade(c, 1.1), alpha, true);
      solidBox(r, p, { u: bu - 0.07, v: bv - 0.07, z, du: 0.14, dv: 0.14, dz: 0.04 }, shade(c, 0.85), alpha);
    } else if (cat.startsWith('furniture/')) {
      solidBox(r, p, { u: bu - 0.15, v: bv - 0.15, z, du: 0.3, dv: 0.3, dz: 0.16 }, c, alpha, true);
    } else {
      // A sack or a little heap: food, seed, cloth, crafts.
      const sack = cat.startsWith('food') || cat === 'seed' || cat.startsWith('farm') || cat.startsWith('powder');
      solidBox(r, p, { u: bu - 0.1, v: bv - 0.1, z, du: 0.2, dv: 0.2, dz: sack ? 0.16 : 0.1 }, sack ? mix(0xb09a70, c, 0.35) : c, alpha, true);
    }
  }
}

// ---------- buildings ----------

const WOOD = 0x8a6038;
const CLOTH: readonly Rgb[] = [0x9a2a2a, 0x2a5a8a, 0x3a7a4a, 0x8a6a2a];

/**
 * A built building's part on one tile of its footprint, laid on the floor of cell (u, v, z).
 * `toWorld` turns a view offset into the world's (for doors, which lie along their wall).
 */
export function drawBuildingPart(r: Raster, p: Projection, u: number, v: number, z: number, b: BuildingInfo, wallAlongU: boolean, alpha = 1): void {
  const c = b.color;
  const box = (bu: number, bv: number, bz: number, du: number, dv: number, dz: number): Box => ({ u: u + bu, v: v + bv, z: z + bz, du, dv, dz });
  const planned = b.state === 'planned' || b.state === 'constructing';
  const a = planned ? alpha * 0.4 : alpha;
  const centre = b.dx === Math.floor(b.w / 2) && b.dy === Math.floor(b.h / 2);
  const seed = b.id;
  switch (b.typeId) {
    case 'door':
    case 'hatch':
    case 'floodgate_building': {
      if (b.typeId === 'hatch') {
        solidBox(r, p, box(0.1, 0.1, 0, 0.8, 0.8, 0.06), c, a, true);
        return;
      }
      if (b.open) {
        if (wallAlongU) solidBox(r, p, box(0.05, 0.05, 0, 0.12, 0.7, 0.92), c, a, true);
        else solidBox(r, p, box(0.05, 0.05, 0, 0.7, 0.12, 0.92), c, a, true);
      } else if (wallAlongU) {
        drawBox(r, p, box(0, 0.4, 0, 1, 0.2, 0.95), doorShader(c), a);
      } else {
        drawBox(r, p, box(0.4, 0, 0, 0.2, 1, 0.95), doorShader(c), a);
      }
      return;
    }
    case 'bed':
    case 'stone_bed':
    case 'straw_pallet':
    case 'pallet': {
      const cloth = CLOTH[Math.floor(hash01(seed) * CLOTH.length)] as Rgb;
      solidBox(r, p, box(0.12, 0.2, 0, 0.76, 0.6, 0.18), b.typeId === 'stone_bed' ? c : shade(c, 0.9), a, true);
      solidBox(r, p, box(0.32, 0.22, 0.18, 0.54, 0.56, 0.06), b.typeId === 'straw_pallet' ? 0xc8b060 : cloth, a);
      solidBox(r, p, box(0.14, 0.26, 0.18, 0.16, 0.48, 0.08), 0xe8e0d0, a);
      return;
    }
    case 'table': {
      for (const [lu, lv] of [[0.18, 0.18], [0.74, 0.18], [0.18, 0.74], [0.74, 0.74]] as const) solidBox(r, p, box(lu, lv, 0, 0.08, 0.08, 0.42), shade(c, 0.8), a);
      solidBox(r, p, box(0.12, 0.12, 0.42, 0.76, 0.76, 0.08), c, a, true);
      return;
    }
    case 'chair': {
      solidBox(r, p, box(0.3, 0.3, 0, 0.4, 0.4, 0.26), c, a, true);
      solidBox(r, p, box(0.3, 0.3, 0.26, 0.4, 0.08, 0.36), shade(c, 0.9), a);
      return;
    }
    case 'chest':
    case 'cabinet':
    case 'coffin':
    case 'weapon_rack':
    case 'armor_stand': {
      const tall = b.typeId === 'cabinet' || b.typeId === 'weapon_rack' || b.typeId === 'armor_stand';
      solidBox(r, p, box(0.2, 0.25, 0, 0.6, 0.5, tall ? 0.75 : 0.3), c, a, true);
      if (b.typeId === 'chest') solidBox(r, p, box(0.46, 0.25, 0.12, 0.08, 0.52, 0.06), 0xc8a040, a);
      return;
    }
    case 'statue':
    case 'memorial_slab': {
      solidBox(r, p, box(0.2, 0.2, 0, 0.6, 0.6, 0.2), shade(c, 0.85), a, true);
      if (b.typeId === 'statue') {
        drawBox(r, p, box(0.35, 0.35, 0.2, 0.3, 0.3, 0.7), (f, aa, bb) => lit(f, shade(c, 1.1 - bb * 0.2 + (aa < 0.3 ? 0.1 : 0))), a);
        solidBox(r, p, box(0.38, 0.38, 0.9, 0.24, 0.24, 0.2), shade(c, 1.15), a);
      } else {
        solidBox(r, p, box(0.25, 0.42, 0.2, 0.5, 0.12, 0.55), c, a, true);
      }
      return;
    }
    case 'hearth': {
      solidBox(r, p, box(0.05, 0.05, 0, 0.9, 0.9, 0.18), shade(c, 0.9), a, true);
      solidBox(r, p, box(0.2, 0.2, 0.05, 0.6, 0.6, 0.14), 0x201008, a);
      fire(r, p, u + 0.5, v + 0.5, z + 0.18, seed, a);
      return;
    }
    case 'candle_stand':
    case 'lantern': {
      solidBox(r, p, box(0.45, 0.45, 0, 0.1, 0.1, 0.7), 0x5a4a3a, a);
      glow(r, p, u + 0.5, v + 0.5, z + 0.75, 10, 0xffd070, a * 0.5);
      solidBox(r, p, box(0.42, 0.42, 0.7, 0.16, 0.16, 0.12), 0xfff0a0, a);
      return;
    }
    case 'well': {
      solidBox(r, p, box(0.1, 0.1, 0, 0.8, 0.8, 0.3), c, a, true);
      solidBox(r, p, box(0.25, 0.25, 0.25, 0.5, 0.5, 0.05), 0x2a5a9a, a);
      for (const [lu, lv] of [[0.12, 0.12], [0.8, 0.8]] as const) solidBox(r, p, box(lu, lv, 0.3, 0.08, 0.08, 0.6), WOOD, a);
      solidBox(r, p, box(0.05, 0.05, 0.9, 0.9, 0.9, 0.08), 0x7a3a2a, a, true);
      return;
    }
    case 'trade_depot':
    case 'wagon':
    case 'kennel':
      platform(r, p, u, v, z, b, a);
      if (b.typeId === 'wagon' && centre) {
        for (const lu of [0.1, 0.65]) solidBox(r, p, box(lu, 0.88, 0, 0.25, 0.06, 0.3), 0x3a2a1a, a);
        solidBox(r, p, box(0.02, 0.1, 0.25, 0.96, 0.78, 0.3), WOOD, a, true);
        drawBox(r, p, box(0.06, 0.14, 0.55, 0.88, 0.7, 0.45), (f, aa) => lit(f, aa % 0.25 < 0.04 ? 0xb0a080 : 0xe8dcc0), a);
      } else if (b.typeId === 'trade_depot' && hash01(seed, b.dx, b.dy) < 0.6) {
        solidBox(r, p, box(0.2, 0.2, 0.08, 0.5, 0.5, 0.4), WOOD, a, true);
      } else if (b.typeId === 'kennel' && centre) {
        solidBox(r, p, box(0.1, 0.1, 0.08, 0.8, 0.8, 0.5), WOOD, a, true);
        solidBox(r, p, box(0.05, 0.05, 0.58, 0.9, 0.9, 0.12), 0x7a3a2a, a, true);
      }
      return;
    default:
      break;
  }
  if (drawBuildingRow(r, p, u, v, z, b, a)) return;
  if (b.category === 'workshop') {
    platform(r, p, u, v, z, b, a);
    workshopPiece(r, p, u, v, z, b, centre, a);
    return;
  }
  if (b.category === 'construction') {
    // A planned wall, floor or stair: its outline on the ground.
    solidBox(r, p, box(0.05, 0.05, 0, 0.9, 0.9, b.typeId === 'wall' ? 0.9 : 0.1), 0x6a8ab0, a * 0.6, true);
    return;
  }
  if (b.category === 'trap') {
    for (let k = 0; k < 4; k += 1) solidBox(r, p, box(0.2 + k * 0.17, 0.4, 0, 0.06, 0.06, 0.12), 0x9aa0a8, a);
    return;
  }
  // Anything else: a crate in its material.
  solidBox(r, p, box(0.25, 0.25, 0, 0.5, 0.5, 0.4), c, a, true);
}

function doorShader(c: Rgb) {
  return (f: 'top' | 'u' | 'v', a: number, b: number): Rgb => {
    let col = lit(f, c);
    if (f !== 'top' && (a < 0.08 || a > 0.92 || b < 0.06)) col = shade(col, 0.7);
    if (f !== 'top' && Math.abs(a - 0.5) < 0.05) col = shade(col, 0.82);
    if (f !== 'top' && a > 0.72 && a < 0.8 && b > 0.45 && b < 0.55) col = 0xd0b040;
    return col;
  };
}

/** A workshop's floor: planks or flagstones over its footprint. */
function platform(r: Raster, p: Projection, u: number, v: number, z: number, b: BuildingInfo, a: number): void {
  const plank = b.typeId === 'carpenter' || b.typeId === 'trade_depot' || b.typeId === 'kennel' || b.typeId === 'bowyer' || b.typeId === 'wagon';
  const base = plank ? WOOD : mix(b.color, 0x908880, 0.3);
  drawBox(r, p, { u: u + 0.02, v: v + 0.02, z, du: 0.96, dv: 0.96, dz: 0.06 }, (f, aa, bb) => {
    if (f !== 'top') return lit(f, shade(base, 0.7));
    const line = plank ? aa * 4 % 1 < 0.12 : aa * 2 % 1 < 0.06 || bb * 2 % 1 < 0.06;
    return shade(base, line ? 0.78 : 0.95 + hash01(b.id, Math.floor(aa * 8), Math.floor(bb * 8)) * 0.1);
  }, a);
}

/** The thing a workshop's tiles hold: the centre a station by type, the rest benches and stock. */
function workshopPiece(r: Raster, p: Projection, u: number, v: number, z: number, b: BuildingInfo, centre: boolean, a: number): void {
  const box = (bu: number, bv: number, bz: number, du: number, dv: number, dz: number): Box => ({ u: u + bu, v: v + bv, z: z + 0.06 + bz, du, dv, dz });
  const t = b.typeId;
  const furnace = t === 'forge' || t === 'smelter' || t === 'wood_furnace' || t === 'kiln' || t.startsWith('magma_') || t === 'runeforge';
  if (centre) {
    if (furnace) {
      drawBox(r, p, box(0.08, 0.08, 0, 0.84, 0.84, 0.75), (f, aa, bb) => {
        const brick = (bb * 6) % 1 < 0.12 || ((aa * 4 + (Math.floor(bb * 6) % 2) * 0.5) % 1) < 0.08;
        let col = lit(f, brick ? 0x5a3a2a : 0x8a4a32);
        if (f === 'v' && aa > 0.3 && aa < 0.7 && bb > 0.55) col = mix(0xffa030, 0xff4010, hash01(b.id, Math.floor(aa * 10), Math.floor(bb * 10)));
        return col;
      }, a);
      solidBox(r, p, box(0.55, 0.15, 0.75, 0.25, 0.25, 0.55), 0x5a3a2a, a, true);
      glow(r, p, u + 0.5, v + 0.95, z + 0.2, 12, 0xff8030, a * 0.35);
      return;
    }
    if (t === 'still' || t === 'kitchen') {
      solidBox(r, p, box(0.15, 0.15, 0, 0.7, 0.7, 0.25), 0x6a5a4a, a, true);
      drawBox(r, p, box(0.22, 0.22, 0.25, 0.56, 0.56, 0.4), (f, aa) => lit(f, shade(t === 'still' ? 0xc07040 : 0x505058, 1.2 - Math.abs(aa - 0.4))), a);
      if (t === 'still') solidBox(r, p, box(0.45, 0.45, 0.65, 0.1, 0.1, 0.35), 0xc07040, a);
      else glow(r, p, u + 0.5, v + 0.5, z + 0.1, 8, 0xff8030, a * 0.3);
      return;
    }
    if (t === 'carpenter' || t === 'bowyer') {
      for (const lv of [0.2, 0.7]) solidBox(r, p, box(0.15, lv, 0, 0.7, 0.08, 0.35), shade(WOOD, 0.8), a);
      solidBox(r, p, box(0.1, 0.15, 0.35, 0.8, 0.7, 0.07), shade(WOOD, 1.15), a, true);
      return;
    }
    if (t === 'mason') {
      solidBox(r, p, box(0.15, 0.15, 0, 0.7, 0.7, 0.45), b.color, a, true);
      solidBox(r, p, box(0.3, 0.3, 0.45, 0.3, 0.3, 0.12), shade(b.color, 1.2), a, true);
      return;
    }
    if (t === 'loom' || t === 'clothier') {
      // A loom: two posts, a beam, warp threads.
      for (const lu of [0.15, 0.78]) solidBox(r, p, box(lu, 0.4, 0, 0.07, 0.07, 0.75), shade(WOOD, 0.9), a);
      solidBox(r, p, box(0.15, 0.38, 0.72, 0.7, 0.1, 0.07), WOOD, a);
      drawBox(r, p, box(0.22, 0.42, 0.12, 0.56, 0.02, 0.58), (f, aa) => (Math.floor(aa * 10) % 2 === 0 ? lit(f, t === 'loom' ? 0xe0d8c0 : 0xb04040) : -1), a);
      solidBox(r, p, box(0.2, 0.55, 0, 0.6, 0.3, 0.3), WOOD, a, true);
      return;
    }
    if (t === 'tannery' || t === 'leatherworks') {
      for (const [lu, lv] of [[0.1, 0.1], [0.5, 0.45]] as const) {
        solidBox(r, p, box(lu, lv, 0, 0.38, 0.38, 0.3), 0x7a5a3a, a, true);
        solidBox(r, p, box(lu + 0.05, lv + 0.05, 0.3, 0.28, 0.28, 0.01), t === 'tannery' ? 0x6a5a2a : 0x8a4a2a, a);
      }
      return;
    }
    if (t === 'butcher') {
      solidBox(r, p, box(0.2, 0.2, 0, 0.6, 0.6, 0.4), 0x8a6a4a, a, true);
      solidBox(r, p, box(0.35, 0.35, 0.4, 0.3, 0.2, 0.06), 0xb04a40, a);
      for (const lu of [0.15, 0.8]) solidBox(r, p, box(lu, 0.1, 0, 0.05, 0.05, 0.9), WOOD, a);
      solidBox(r, p, box(0.15, 0.1, 0.88, 0.7, 0.05, 0.05), WOOD, a);
      solidBox(r, p, box(0.45, 0.1, 0.55, 0.1, 0.06, 0.3), 0xa04040, a);
      return;
    }
    if (t === 'farmers_workshop') {
      drawBox(r, p, box(0.15, 0.15, 0, 0.7, 0.7, 0.22), (f, aa, bb) => lit(f, f === 'top' && Math.hypot(aa - 0.5, bb - 0.5) < 0.12 ? 0x5a5048 : 0x9a948a), a);
      solidBox(r, p, box(0.25, 0.25, 0.22, 0.5, 0.5, 0.12), 0x8a847a, a, true);
      solidBox(r, p, box(0.47, 0.47, 0.34, 0.06, 0.06, 0.3), WOOD, a);
      return;
    }
    if (t === 'mechanic') {
      solidBox(r, p, box(0.15, 0.15, 0, 0.7, 0.7, 0.42), WOOD, a, true);
      const at = project(p, u + 0.5, v + 0.5, z + 0.5);
      for (let k = 0; k < 8; k += 1) {
        const an = (k / 8) * Math.PI * 2;
        r.rect(Math.round(at.x + Math.cos(an) * 5), Math.round(at.y + Math.sin(an) * 3) - 2, 2, 2, 0xb0b8c0, a);
      }
      r.rect(Math.round(at.x) - 2, Math.round(at.y) - 4, 4, 3, 0x8a929a, a);
      return;
    }
    if (t === 'craftdwarf') {
      solidBox(r, p, box(0.2, 0.2, 0, 0.6, 0.6, 0.3), WOOD, a, true);
      drawBox(r, p, box(0.3, 0.3, 0.3, 0.4, 0.4, 0.04), (f) => lit(f, 0x8a8a8a), a);
      drawBox(r, p, box(0.4, 0.4, 0.34, 0.2, 0.2, 0.2), (f, aa) => lit(f, shade(0xb0704a, 1.1 - Math.abs(aa - 0.5))), a);
      return;
    }
    // Craft benches: a table with the work on it.
    solidBox(r, p, box(0.15, 0.15, 0, 0.7, 0.7, 0.42), WOOD, a, true);
    solidBox(r, p, box(0.35, 0.3, 0.42, 0.2, 0.2, 0.1), t === 'jeweler' ? 0x50c0e0 : t === 'loom' || t === 'clothier' ? 0xb04040 : 0xc8a050, a);
    return;
  }
  const n = hash01(b.id, b.dx, b.dy);
  if (t === 'forge' && b.dx === 0 && b.dy === Math.floor(b.h / 2)) {
    // The anvil on its block.
    solidBox(r, p, box(0.3, 0.3, 0, 0.4, 0.4, 0.25), WOOD, a, true);
    solidBox(r, p, box(0.2, 0.38, 0.25, 0.6, 0.24, 0.14), 0x4a4e56, a, true);
    return;
  }
  if (furnace && n < 0.5) {
    // A heap of coal or ore.
    const at = project(p, u + 0.5, v + 0.5, z);
    for (let k = 0; k < 14; k += 1) r.rect(Math.round(at.x + (hash01(b.id, k, 1) - 0.5) * 12), Math.round(at.y - hash01(b.id, k, 2) * 4), 2, 2, hash01(b.id, k) < 0.7 ? 0x26262a : 0x8a4a2a, a);
    return;
  }
  if (n < 0.35) solidBox(r, p, box(0.25, 0.25, 0, 0.45, 0.45, 0.3), furnace ? 0x2a2a2a : WOOD, a, true);
  else if (n < 0.55) solidBox(r, p, box(0.2, 0.3, 0, 0.5, 0.35, 0.18), mix(b.color, 0xa09080, 0.3), a, true);
}

/** Flames at (u, v, z): a few flickering pixels (each K pixels square). */
export function fire(r: Raster, p: Projection, u: number, v: number, z: number, seed: number, a: number): void {
  const at = project(p, u, v, z);
  glow(r, p, u, v, z, 14, 0xff9040, a * 0.4);
  for (let j = 0; j < 8; j += 1) {
    const w = Math.round(3 - j * 0.35);
    for (let i = -w; i <= w; i += 1) {
      if (hash01(seed, i, j) < 0.25) continue;
      const c = j < 2 ? 0xfff0a0 : j < 5 ? 0xffb030 : 0xe04010;
      r.rect(Math.round(at.x) + i * K, Math.round(at.y) - j * K, K, K, c, a);
    }
  }
}

/** A soft round light. */
export function glow(r: Raster, p: Projection, u: number, v: number, z: number, radius: number, c: Rgb, a: number): void {
  const at = project(p, u, v, z);
  const rad = radius * K;
  for (let dy = -rad; dy <= rad; dy += 1) for (let dx = -rad * 2; dx <= rad * 2; dx += 1) {
    const d = Math.sqrt((dx * dx) / 4 + dy * dy) / rad;
    if (d < 1) r.set(Math.round(at.x) + dx, Math.round(at.y) + dy, c, a * (1 - d) * (1 - d));
  }
}

/** A crop on a farm tile, grown by stage. */
export function drawCrop(r: Raster, fx: number, fy: number, stage: number, seed: number, alpha = 1, species = ''): void {
  if (species !== '' && drawCropSpecies(r, fx, fy, species, stage, seed)) return;
  const h = 2 + stage * 2;
  const green = rgb(70 + stage * 20, 140 + stage * 15, 50);
  for (const dx of [-4, 0, 4]) {
    const x = Math.round(fx) + dx + (hash01(seed, dx) < 0.5 ? 0 : 1);
    for (let j = 0; j < h; j += 1) r.set(x, Math.round(fy) - j, green, alpha);
    r.set(x - 1, Math.round(fy) - h + 1, green, alpha);
    r.set(x + 1, Math.round(fy) - h + 2, green, alpha);
    if (stage >= 3) r.set(x, Math.round(fy) - h, 0xe0c040, alpha);
  }
}

/**
 * Draw a pixel sprite at K times its size: `draw` paints it at 1x into a scratch raster, anchored
 * at (ax, ay), and each of its pixels is laid down as a K x K block with its feet at (fx, fy).
 */
export function scaledSprite(r: Raster, fx: number, fy: number, draw: (t: Raster, ax: number, ay: number) => void): void {
  if (K === 1) {
    draw(r, fx, fy);
    return;
  }
  const t = new Raster(96, 112);
  const ax = 48, ay = 96;
  draw(t, ax, ay);
  const x0 = Math.round(fx), y0 = Math.round(fy);
  for (let j = 0; j < t.height; j += 1) {
    for (let i = 0; i < t.width; i += 1) {
      const px = t.get(i, j);
      if (px.a > 0) r.rect(x0 + (i - ax) * K, y0 + (j - ay) * K, K, K, px.c, px.a);
    }
  }
}

/**
 * Trees and cave plants by species, where the species has a shape of its own: birch, willow, ash,
 * the cave mushrooms and the stalk fern. False for the rest, which take the broadleaf or conifer.
 */
function drawSpecies(r: Raster, x: number, y: number, leaf: Rgb, trunk: Rgb, seed: number, alpha: number, kind: string): boolean {
  const stem = (h: number, c: Rgb, w = 1): void => {
    for (let j = 0; j < h; j += 1) for (let i = -w; i <= w; i += 1) r.set(x + i, y - j, i < 0 ? shade(c, 1.1) : i > 0 ? shade(c, 0.75) : c, alpha);
  };
  if (kind === 'birch') {
    stem(18, 0xe8e4d8, 0);
    for (let j = 0; j < 18; j += 1) r.set(x + 1, y - j, j % 4 === 1 ? 0x2a2420 : 0xc8c4b8, alpha);
    for (let k = 0; k < 4; k += 1) blob(r, x + Math.round((hash01(seed, k) - 0.5) * 10), y - 16 - k * 3, 3 + (k % 2), leaf, seed + k, alpha);
    return true;
  }
  if (kind === 'willow') {
    stem(10, trunk);
    blob(r, x, y - 16, 8, leaf, seed, alpha);
    // Hanging strands.
    for (let i = -9; i <= 9; i += 2) {
      const len = 6 + Math.floor(hash01(seed, i) * 8);
      for (let j = 0; j < len; j += 1) r.set(x + i, y - 14 + j, shade(leaf, 0.85 + (j % 3) * 0.08), alpha);
    }
    return true;
  }
  if (kind === 'ash') {
    stem(12, trunk);
    for (let k = 0; k < 3; k += 1) blob(r, x, y - 14 - k * 6, 6 - k, leaf, seed + k, alpha);
    return true;
  }
  if (kind === 'dimcap' || kind === 'glowcap' || kind === 'tower_shroom' || kind === 'pale_bell' || kind.endsWith('_patch')) {
    const tall = kind === 'tower_shroom' ? 22 : 12 + Math.floor(hash01(seed) * 5);
    stem(tall, 0xd8d0c0);
    const capW = kind === 'tower_shroom' ? 11 : 8;
    for (let j = -5; j <= 1; j += 1) {
      const half = Math.round(capW * Math.sqrt(Math.max(0, 1 - ((j + 2) * (j + 2)) / 16)));
      for (let i = -half; i <= half; i += 1) {
        let c = shade(leaf, 1.15 - (i + capW) / (4 * capW) - (j + 5) * 0.03);
        if (hash01(seed, i, j) < 0.1) c = shade(leaf, 1.45);
        r.set(x + i, y - tall + j, c, alpha);
      }
    }
    if (kind.startsWith('glowcap')) {
      for (let dy = -10; dy <= 6; dy += 1) for (let dx = -16; dx <= 16; dx += 1) {
        const d = Math.sqrt((dx * dx) / 4 + dy * dy) / 10;
        if (d < 1) r.set(x + dx, y - tall + dy, 0x60f0ff, alpha * 0.12 * (1 - d));
      }
    }
    return true;
  }
  if (kind === 'stalk_fern') {
    for (let f = 0; f < 6; f += 1) {
      const ang = -Math.PI / 2 + (f - 2.5) * 0.35;
      for (let t = 0; t < 12; t += 1) {
        const px = x + Math.round(Math.cos(ang) * t + (f - 2.5) * t * 0.05), py = y - Math.round(-Math.sin(ang) * t * 0.9 - t * t * 0.02);
        r.set(px, py, shade(leaf, 0.9 + (t % 3) * 0.1), alpha);
        if (t % 2 === 0) { r.set(px - 1, py + 1, leaf, alpha); r.set(px + 1, py + 1, shade(leaf, 0.8), alpha); }
      }
    }
    return true;
  }
  return false;
}

/** Decorations the demo scatters by hash: grass tufts and wild flowers, pebbles, cave mushrooms. */
export function drawTuft(r: Raster, fx: number, fy: number, kind: 'tuft' | 'flowers' | 'pebbles' | 'mushrooms', seed: number): void {
  const x = Math.round(fx), y = Math.round(fy);
  for (let k = 0; k < 4; k += 1) {
    const dx = Math.round((hash01(seed, k, 1) - 0.5) * 18), dy = Math.round((hash01(seed, k, 2) - 0.5) * 8);
    if (kind === 'tuft') {
      for (let j = 0; j < 3; j += 1) { r.set(x + dx, y + dy - j, 0x4a8a2a); r.set(x + dx + (j === 2 ? 1 : 0) - 1, y + dy - j, 0x6aaa3a); }
    } else if (kind === 'flowers') {
      const c = [0xf0e060, 0xe07090, 0xf0f0f0, 0x9a80f0][Math.floor(hash01(seed, k) * 4)] as Rgb;
      r.set(x + dx, y + dy, 0x3a7a2a); r.set(x + dx, y + dy - 1, 0x3a7a2a);
      r.set(x + dx, y + dy - 2, c); r.set(x + dx - 1, y + dy - 2, shade(c, 0.8)); r.set(x + dx + 1, y + dy - 2, shade(c, 0.9)); r.set(x + dx, y + dy - 3, shade(c, 1.1));
    } else if (kind === 'pebbles') {
      const c = shade(0x9a9488, 0.8 + hash01(seed, k) * 0.4);
      r.set(x + dx, y + dy, c); r.set(x + dx + 1, y + dy, shade(c, 0.8)); r.set(x + dx, y + dy - 1, shade(c, 1.2));
    } else {
      const c = [0xd0b090, 0xb06050, 0xc8c0e0][Math.floor(hash01(seed, k) * 3)] as Rgb;
      r.set(x + dx, y + dy, 0xe0d8c8); r.set(x + dx, y + dy - 1, 0xe0d8c8);
      for (let i = -1; i <= 1; i += 1) r.set(x + dx + i, y + dy - 2, shade(c, i < 0 ? 1.1 : 0.9));
      r.set(x + dx, y + dy - 3, shade(c, 1.2));
    }
  }
}

/** A standing brazier with its flames (the demo flickers a light over it). */
export function drawBrazier(r: Raster, p: Projection, u: number, v: number, z: number): void {
  solidBox(r, p, { u: u + 0.44, v: v + 0.44, z, du: 0.12, dv: 0.12, dz: 0.45 }, 0x4a4a52);
  solidBox(r, p, { u: u + 0.32, v: v + 0.32, z: z + 0.45, du: 0.36, dv: 0.36, dz: 0.12 }, 0x5a5a62, 1, true);
  fire(r, p, u + 0.5, v + 0.5, z + 0.57, Math.floor(u * 7 + v * 13), 1);
}

/** A rug laid on a floor: a woven border and a field of colour. */
export function drawRug(r: Raster, p: Projection, u: number, v: number, z: number, c: Rgb): void {
  drawBox(r, p, { u: u + 0.06, v: v + 0.06, z, du: 0.88, dv: 0.88, dz: 0.02 }, (face, a, b) => {
    if (face !== 'top') return shade(c, 0.6);
    const border = a < 0.12 || a > 0.88 || b < 0.12 || b > 0.88;
    const stripe = Math.floor((a + b) * 6) % 2 === 0;
    return border ? 0xd8c070 : stripe ? c : shade(c, 0.82);
  });
}
