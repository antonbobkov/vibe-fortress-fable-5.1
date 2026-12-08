/**
 * T-921 assets: a representative set of art drawn for single content rows, all code-drawn in the
 * classic style for this mock (nothing copied from any game):
 *
 * - creatures with silhouettes of their own: bear, boar, wolf, the giant cave spider, the troll;
 * - worn armour and held weapons drawn over the humanoids (helm, body armour, shield, weapon by kind);
 * - characterful buildings: archery target, beehive, rune circle, drying rack, cage, lever, spike
 *   trap, nest box;
 * - items by row rather than by category (weapons, armour, crafts, food, tools, containers);
 * - crops with four growth stages by species: pumpkin and barley.
 *
 * The `OWN_*` sets list what has art of its own, for the coverage count (ASSETS.md).
 */

import { type Box, drawBox, lit, type Projection, project, solidBox } from './iso';
import { hash01, mix, type Raster, type Rgb, shade } from './raster';
import type { BuildingInfo, Gear, ItemInfo } from './world-model';

// ---------- creatures ----------

/** Pixel templates of species drawn for this mock. f body, F light, d dark, k paws and outline, e eye, n nose, t tusk, l legs, g glow, m mouth. */
export const SPECIES_TEMPLATES: Readonly<Record<string, readonly string[]>> = {
  bear: [
    '..........kk.k..',
    '...fffff..ffff..',
    '..fFFffffffffff.',
    '.fffffffffffffef',
    '.ffffffffffffffn',
    '.ffffffffffffff.',
    '.fffffffffffff..',
    '..ffff....ffff..',
    '..ffdd....ffdd..',
    '..kkkk....kkkk..',
  ],
  boar: [
    '....k.k.k.k...',
    '...fffffffff.k',
    '..fffffffffffk',
    '.ffFfffffffffe',
    'fffffffffffffn',
    '.fffffffffffft',
    '..ffd.ff..ffd.',
    '..kk..kk..kk..',
  ],
  wolf: [
    '...........k.k.',
    '..........ffff.',
    'f.........ffef.',
    '.f.fffffffffffn',
    '..ffFFfffffff..',
    '...ffffffffff..',
    '...f.f....f.f..',
    '...f.f....f.f..',
    '...k.k....k.k..',
  ],
  giant_cave_spider: [
    '.l...l...l...l.',
    '..l..l...l..l..',
    '...ll.fff.ll...',
    '....fffffff....',
    'l.fffffFfffgfgl',
    '.l.fffffffff.l.',
    '..l..fffff..l..',
    '.l....l.l....l.',
    'l....l...l....l',
  ],
  troll: [
    '....kkkk......',
    '...kffffk.....',
    '...fgfgff.....',
    '...ffmtff.....',
    '..fffffffff...',
    '.ffFfffffffff.',
    'fffFffffffffff',
    'ff.ffffffff.ff',
    'ff.ffffffff.ff',
    'ff.ffffffff.ff',
    'fd.ffffffff.df',
    'kk..ffffff..kk',
    '....fff.fff...',
    '....fff.fff...',
    '...kkkk.kkkk..',
  ],
};

export const SPECIES_COLORS: Readonly<Record<string, Readonly<Record<string, Rgb>>>> = {
  bear: { f: 0x6a4a2e, F: 0x8a6440, d: 0x3a281a, k: 0x201810, e: 0x101010, n: 0x101010 },
  boar: { f: 0x5a4232, F: 0x7a5a44, d: 0x3a2a1e, k: 0x1a1410, e: 0x101010, n: 0xc08070, t: 0xf0ead8 },
  wolf: { f: 0x7a7a80, F: 0xa8a8b0, d: 0x4a4a50, k: 0x1a1a1e, e: 0xf0d040, n: 0x101010 },
  giant_cave_spider: { f: 0x3a2a40, F: 0x6a4a78, l: 0x241a2a, g: 0xff4030, k: 0x141018 },
  troll: { f: 0x5a7a4a, F: 0x7a9a64, d: 0x3a5030, k: 0x1a2416, g: 0xf0e040, m: 0x2a1a14, t: 0xe8e0c8 },
};


/**
 * Lay gear over a 9-wide humanoid drawn at (x0, y0): the helm over the head rows, the body armour
 * over the torso, the shield on the off side, the weapon in the hand by its kind.
 */
export function drawGear(r: Raster, x0: number, y0: number, w: number, h: number, flip: boolean, g: Gear, alpha: number): void {
  const metal = (c: Rgb, i: number, j: number): Rgb => shade(c, (i + j) % 3 === 0 ? 1.25 : i < w / 2 !== flip ? 1.05 : 0.85);
  if (g.armor !== undefined) {
    // A mail shirt: the torso rows, with rivet glints.
    for (let j = Math.round(h * 0.42); j < Math.round(h * 0.75); j += 1) for (let i = 1; i < w - 1; i += 1) {
      if ((i + j) % 2 === 0) r.set(x0 + i, y0 + j, metal(g.armor, i, j), alpha * 0.85);
    }
  }
  if (g.helm !== undefined) {
    for (let j = 0; j < 3; j += 1) for (let i = 2 - j + 1; i < w - (2 - j) - 1; i += 1) r.set(x0 + i, y0 + j + 1, metal(g.helm, i, j), alpha);
    for (let i = 1; i < w - 1; i += 1) r.set(x0 + i, y0 + 3, shade(g.helm, 0.8), alpha);
    r.set(x0 + Math.floor(w / 2), y0 + 4, shade(g.helm, 0.9), alpha);
  }
  const hand = flip ? x0 - 1 : x0 + w;
  const off = flip ? x0 + w : x0 - 4;
  if (g.shield !== undefined) {
    for (let j = 0; j < 6; j += 1) for (let i = 0; i < 4; i += 1) {
      if ((j === 0 || j === 5) && (i === 0 || i === 3)) continue;
      r.set(off + i, y0 + Math.round(h * 0.4) + j, i === 0 || i === 3 || j === 0 || j === 5 ? shade(g.shield, 0.7) : g.shield, alpha);
    }
    r.set(off + 1 + (flip ? 1 : 0), y0 + Math.round(h * 0.4) + 2, 0xd8d0b0, alpha);
  }
  if (g.weapon === undefined) return;
  const c = g.weaponColor ?? 0xc8d0d8;
  const wood = 0x7a5a3a;
  const yH = y0 + Math.round(h * 0.55);
  const line = (x: number, ya: number, yb: number, col: Rgb): void => { for (let y = ya; y <= yb; y += 1) r.set(x, y, col, alpha); };
  const kind = g.weapon;
  if (kind === 'spear' || kind === 'pike' || kind === 'training_spear') {
    line(hand, yH - 12, yH + 3, wood);
    r.set(hand, yH - 13, c, alpha); r.set(hand, yH - 14, c, alpha); r.set(hand - 1, yH - 12, c, alpha); r.set(hand + 1, yH - 12, c, alpha);
  } else if (kind.includes('axe')) {
    line(hand, yH - 8, yH + 2, wood);
    for (let j = 0; j < 4; j += 1) { r.set(hand + (flip ? -1 : 1), yH - 8 + j, c, alpha); if (kind === 'great_axe') r.set(hand + (flip ? -2 : 2), yH - 8 + j, c, alpha); }
  } else if (kind === 'pick') {
    line(hand, yH - 7, yH + 2, wood);
    for (const d of [-2, -1, 1, 2]) r.set(hand + d, yH - 7 + (Math.abs(d) === 2 ? 1 : 0), c, alpha);
  } else if (kind === 'maul' || kind === 'warhammer' || kind === 'mace' || kind === 'club') {
    line(hand, yH - 7, yH + 2, wood);
    const head = kind === 'club' ? wood : c;
    for (let j = 0; j < 3; j += 1) for (const d of [-1, 0, 1]) r.set(hand + d, yH - 9 + j, shade(head, d < 0 ? 1.15 : 0.9), alpha);
  } else if (kind === 'bow' || kind === 'horn_bow') {
    for (let j = 0; j < 11; j += 1) r.set(hand + (j === 0 || j === 10 ? 0 : j < 3 || j > 7 ? (flip ? -1 : 1) : (flip ? -2 : 2)) - (flip ? -1 : 1), yH - 7 + j, kind === 'horn_bow' ? 0xd8c8a0 : wood, alpha);
    line(hand - (flip ? -1 : 1), yH - 7, yH + 3, 0xe8e0d0);
  } else if (kind === 'crossbow') {
    for (let i = -2; i < w + 2; i += 1) r.set(x0 + i, yH - 1, wood, alpha);
    line(flip ? x0 - 2 : x0 + w + 1, yH - 3, yH + 1, c);
  } else if (kind === 'staff' || kind === 'wand') {
    line(hand, kind === 'wand' ? yH - 4 : yH - 12, yH + 3, 0x6a4a2a);
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1]] as const) r.set(hand + dx, (kind === 'wand' ? yH - 5 : yH - 13) + dy, 0x90e8ff, alpha);
  } else {
    // A sword or a dagger: a blade with a crossguard.
    const len = kind === 'dagger' ? 4 : 8;
    line(hand, yH - len, yH, c);
    r.set(hand - 1, yH + 1, 0xb09040, alpha); r.set(hand + 1, yH + 1, 0xb09040, alpha); r.set(hand, yH + 1, 0xb09040, alpha);
    r.set(hand, yH + 2, wood, alpha);
  }
}

// ---------- buildings ----------

export const OWN_BUILDINGS_NEW = ['archery_target', 'beehive', 'rune_circle', 'drying_rack', 'cage_building', 'lever', 'spike_trap', 'nest_box'] as const;

/** The new buildings' parts; false for a row this module does not draw. */
export function drawBuildingRow(r: Raster, p: Projection, u: number, v: number, z: number, b: BuildingInfo, a: number): boolean {
  const box = (bu: number, bv: number, bz: number, du: number, dv: number, dz: number): Box => ({ u: u + bu, v: v + bv, z: z + bz, du, dv, dz });
  const WOOD = 0x8a6038;
  switch (b.typeId) {
    case 'archery_target': {
      for (const lu of [0.3, 0.62]) solidBox(r, p, box(lu, 0.55, 0, 0.06, 0.06, 0.75), shade(WOOD, 0.8), a);
      const at = project(p, u + 0.5, v + 0.5, z + 0.62);
      // A straw boss with painted rings.
      for (let dy = -6; dy <= 6; dy += 1) for (let dx = -6; dx <= 6; dx += 1) {
        const d = Math.hypot(dx, dy * 1.05);
        if (d > 6.3) continue;
        const ring = d < 1.6 ? 0xd03030 : d < 3.3 ? 0xf0f0e8 : d < 5 ? 0xd03030 : 0xd8c070;
        r.set(Math.round(at.x) + dx, Math.round(at.y) + dy, shade(ring, dx < 0 ? 1.05 : 0.9), a);
      }
      return true;
    }
    case 'beehive': {
      solidBox(r, p, box(0.35, 0.35, 0, 0.3, 0.3, 0.25), shade(WOOD, 0.8), a);
      const at = project(p, u + 0.5, v + 0.5, z + 0.25);
      // A straw skep: stacked coils, a dark door, a few bees.
      for (let j = 0; j < 12; j += 1) {
        const half = Math.round(7 * Math.sqrt(1 - ((j - 1) / 12) ** 2));
        for (let i = -half; i <= half; i += 1) r.set(Math.round(at.x) + i, Math.round(at.y) - j, shade(0xd8b050, (j % 3 === 0 ? 0.78 : 1) * (i < 0 ? 1.05 : 0.88)), a);
      }
      r.rect(Math.round(at.x) - 1, Math.round(at.y) - 3, 3, 2, 0x2a2010, a);
      for (let k = 0; k < 5; k += 1) r.set(Math.round(at.x + (hash01(b.id, k) - 0.5) * 22), Math.round(at.y - 6 - hash01(k, b.id) * 12), 0x201808, a);
      return true;
    }
    case 'rune_circle': {
      // A ring of glowing runes on the floor and four standing stones.
      drawBox(r, p, box(0, 0, 0, 1, 1, 0.01), (_f, aa, bb) => {
        const d = Math.hypot(aa - 0.5, bb - 0.5);
        if (d > 0.36 && d < 0.44) return Math.floor(Math.atan2(bb - 0.5, aa - 0.5) * 6) % 2 === 0 ? 0x80f0ff : 0x3aa0c0;
        if (d < 0.08) return 0xc0f8ff;
        return -1;
      }, a);
      for (const [lu, lv] of [[0.05, 0.45], [0.85, 0.45], [0.45, 0.05], [0.45, 0.85]] as const) solidBox(r, p, box(lu, lv, 0, 0.1, 0.1, 0.5), 0x6a6a78, a, true);
      const at = project(p, u + 0.5, v + 0.5, z);
      for (let dy = -10; dy <= 4; dy += 1) for (let dx = -18; dx <= 18; dx += 1) {
        const d = Math.sqrt((dx * dx) / 4 + dy * dy) / 10;
        if (d < 1) r.set(Math.round(at.x) + dx, Math.round(at.y) + dy, 0x60e0ff, a * 0.18 * (1 - d));
      }
      return true;
    }
    case 'drying_rack': {
      for (const lu of [0.12, 0.82]) solidBox(r, p, box(lu, 0.45, 0, 0.06, 0.06, 0.8), WOOD, a);
      solidBox(r, p, box(0.12, 0.45, 0.78, 0.76, 0.06, 0.05), shade(WOOD, 1.1), a);
      // Hides and herb bundles hanging from the beam.
      for (const [lu, c, len] of [[0.22, 0xa87850, 0.45], [0.42, 0x6a9a4a, 0.3], [0.6, 0xb08860, 0.5], [0.74, 0x8aa050, 0.28]] as const) {
        solidBox(r, p, box(lu, 0.46, 0.78 - len, 0.1, 0.03, len), c, a);
      }
      return true;
    }
    case 'cage_building': {
      solidBox(r, p, box(0.15, 0.15, 0, 0.7, 0.7, 0.06), 0x5a5a62, a);
      drawBox(r, p, box(0.15, 0.15, 0.06, 0.7, 0.7, 0.7), (f, aa) => (f === 'top' ? lit(f, 0x6a6a72) : Math.floor(aa * 7) % 2 === 0 ? lit(f, 0x8a8a94) : -1), a);
      return true;
    }
    case 'lever': {
      solidBox(r, p, box(0.35, 0.35, 0, 0.3, 0.3, 0.15), 0x5a5a62, a, true);
      const at = project(p, u + 0.5, v + 0.5, z + 0.15);
      for (let j = 0; j < 9; j += 1) r.set(Math.round(at.x) + Math.round(j * 0.5), Math.round(at.y) - j, 0x8a6a40, a);
      r.rect(Math.round(at.x) + 3, Math.round(at.y) - 11, 3, 3, 0xc03030, a);
      return true;
    }
    case 'spike_trap': {
      for (let k = 0; k < 9; k += 1) {
        const at = project(p, u + 0.2 + (k % 3) * 0.3, v + 0.2 + Math.floor(k / 3) * 0.3, z);
        for (let j = 0; j < 4; j += 1) r.set(Math.round(at.x), Math.round(at.y) - j, j === 3 ? 0xe8eef4 : 0x9aa0a8, a);
      }
      return true;
    }
    case 'nest_box': {
      solidBox(r, p, box(0.2, 0.2, 0, 0.6, 0.6, 0.3), WOOD, a, true);
      drawBox(r, p, box(0.26, 0.26, 0.3, 0.48, 0.48, 0.01), (_f, aa, bb) => (Math.hypot(aa - 0.55, bb - 0.5) < 0.14 ? 0xf4ecdc : shade(0xd8c070, 0.8 + hash01(Math.floor(aa * 9), Math.floor(bb * 9)) * 0.3)), a);
      return true;
    }
    default:
      return false;
  }
}

// ---------- items by row ----------

/** The item rows drawn by a shape of their own. */
export const OWN_ITEMS = [
  'axe', 'pick', 'bow', 'crossbow', 'spear', 'short_sword', 'dagger', 'warhammer', 'shield', 'buckler', 'helm', 'mail_shirt', 'breastplate',
  'mug', 'crown', 'figurine', 'rough_gem', 'cut_gem', 'ring', 'cheese', 'egg', 'honeycomb', 'bucket', 'bag', 'candle', 'powder_keg',
  'totem', 'skull', 'quiver', 'anvil', 'rope', 'pot',
] as const;

/** An item drawn by its row's shape at (bu, bv); false for rows this module does not draw. */
export function drawItemRow(r: Raster, p: Projection, bu: number, bv: number, z: number, it: ItemInfo, alpha: number): boolean {
  const c = it.color;
  const at = (du = 0, dv = 0, dz = 0): { x: number; y: number } => { const s = project(p, bu + du, bv + dv, z + dz); return { x: Math.round(s.x), y: Math.round(s.y) }; };
  const px = (x: number, y: number, col: Rgb): void => r.set(x, y, col, alpha);
  const WOOD = 0x7a5a3a;
  const lay = (len: number, head: (x: number, y: number) => void, haft = WOOD): void => {
    // A long thing laid on the ground along the screen's diagonal, its head at the far end.
    const s = at();
    for (let k = 0; k < len; k += 1) px(s.x - Math.round(len / 2) + k, s.y + Math.round((k - len / 2) * 0.35), haft);
    head(s.x + Math.round(len / 2), s.y + Math.round(len * 0.17));
  };
  switch (it.typeId) {
    case 'axe': lay(9, (x, y) => { for (let j = -2; j <= 1; j += 1) { px(x, y + j, c); px(x + 1, y + j, shade(c, 0.8)); } }); return true;
    case 'pick': lay(9, (x, y) => { for (const d of [-3, -2, -1, 0, 1, 2]) px(x + Math.round(d * 0.4), y + d, c); }); return true;
    case 'warhammer': lay(9, (x, y) => { for (let j = -2; j <= 1; j += 1) for (let i = 0; i < 3; i += 1) px(x + i, y + j, shade(c, i === 0 ? 1.15 : 0.9)); }); return true;
    case 'spear': lay(14, (x, y) => { px(x, y, c); px(x + 1, y, c); px(x + 2, y + 1, shade(c, 1.2)); }); return true;
    case 'short_sword': lay(9, (x, y) => { void x; void y; }, c); { const s = at(); px(s.x - 4, s.y - 2, 0xb09040); px(s.x - 4, s.y - 1, 0xb09040); px(s.x - 5, s.y - 2, WOOD); } return true;
    case 'dagger': lay(5, () => {}, c); return true;
    case 'bow': { const s = at(); for (let k = -5; k <= 5; k += 1) { px(s.x + k, s.y - Math.round(3 - (k * k) / 9), WOOD); px(s.x + k, s.y, 0xe8e0d0); } return true; }
    case 'crossbow': { const s = at(); for (let k = -4; k <= 4; k += 1) px(s.x + k, s.y + Math.round(k * 0.35), WOOD); for (let j = -3; j <= 3; j += 1) px(s.x + 3, s.y + 1 + j, c); return true; }
    case 'shield': case 'buckler': {
      const s = at(0, 0, 0.02), rad = it.typeId === 'shield' ? 5 : 3;
      for (let dy = -rad; dy <= rad; dy += 1) for (let dx = -rad - 1; dx <= rad + 1; dx += 1) if ((dx * dx) / ((rad + 1) * (rad + 1)) + (dy * dy) / (rad * rad) <= 1) px(s.x + dx, s.y + Math.round(dy * 0.6), shade(c, dx * dx + dy * dy <= 2 ? 1.3 : dx < 0 ? 1.05 : 0.85));
      return true;
    }
    case 'helm': {
      const s = at();
      for (let j = 0; j < 5; j += 1) { const half = Math.round(4 * Math.sqrt(1 - (j / 5) ** 2)); for (let i = -half; i <= half; i += 1) px(s.x + i, s.y - j, shade(c, i < 0 ? 1.15 : 0.85)); }
      px(s.x, s.y + 1, shade(c, 0.8));
      return true;
    }
    case 'mail_shirt': case 'breastplate': {
      const s = at();
      for (let j = -4; j <= 2; j += 1) for (let i = -4; i <= 4; i += 1) {
        if (j < -2 && Math.abs(i) < 2) continue;
        px(s.x + i, s.y + j, it.typeId === 'mail_shirt' && (i + j) % 2 === 0 ? shade(c, 1.25) : shade(c, i < 0 ? 1 : 0.85));
      }
      return true;
    }
    case 'mug': { const s = at(); for (let j = 0; j < 5; j += 1) for (let i = -2; i <= 2; i += 1) px(s.x + i, s.y - j, shade(c, i < 0 ? 1.1 : 0.85)); px(s.x + 3, s.y - 3, c); px(s.x + 3, s.y - 2, c); px(s.x - 1, s.y - 5, 0xf0e8c8); px(s.x, s.y - 5, 0xf0e8c8); return true; }
    case 'crown': { const s = at(); for (let i = -4; i <= 4; i += 1) { px(s.x + i, s.y, shade(c, 1.1)); px(s.x + i, s.y - 1, c); if (i % 2 === 0) { px(s.x + i, s.y - 2, c); px(s.x + i, s.y - 3, shade(c, 1.3)); } } px(s.x, s.y - 1, 0xe03040); return true; }
    case 'figurine': case 'totem': {
      const s = at();
      const tall = it.typeId === 'totem' ? 9 : 6;
      for (let j = 0; j < tall; j += 1) for (let i = -1; i <= 1; i += 1) px(s.x + i, s.y - j, shade(c, (j === tall - 2 ? 1.3 : 1) * (i < 0 ? 1.1 : 0.85)));
      px(s.x - 2, s.y - tall + 3, c); px(s.x + 2, s.y - tall + 3, c);
      return true;
    }
    case 'rough_gem': case 'cut_gem': case 'ring': {
      const s = at();
      if (it.typeId === 'ring') { for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1]] as const) px(s.x + dx, s.y + dy, 0xd8b040); px(s.x, s.y - 2, c); return true; }
      const pts = it.typeId === 'cut_gem' ? [[0, -3], [-1, -2], [0, -2], [1, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [0, 0], [1, 0], [0, 1]] : [[0, -2], [1, -2], [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [0, 0], [1, 0]];
      for (const [dx, dy] of pts as number[][]) px(s.x + (dx as number), s.y + (dy as number), shade(c, (dx as number) < 0 ? 1.3 : 0.85));
      px(s.x, s.y - 2, 0xffffff);
      return true;
    }
    case 'cheese': solidBox(r, p, { u: bu - 0.12, v: bv - 0.12, z, du: 0.24, dv: 0.24, dz: 0.12 }, 0xe8c050, alpha, true); { const s = at(0, 0, 0.12); px(s.x, s.y, 0xc89830); px(s.x + 2, s.y + 1, 0xc89830); } return true;
    case 'egg': { const s = at(); for (const [dx, dy] of [[0, 0], [-1, -1], [0, -1], [1, -1], [0, -2], [-1, -2], [1, -2], [0, -3]] as const) px(s.x + dx, s.y + dy, dx < 0 ? 0xfaf4e8 : 0xe0d8c8); return true; }
    case 'honeycomb': drawBox(r, p, { u: bu - 0.12, v: bv - 0.1, z, du: 0.24, dv: 0.2, dz: 0.06 }, (f, aa, bb) => lit(f, (Math.floor(aa * 6) + Math.floor(bb * 5)) % 2 === 0 ? 0xe8a830 : 0xc88820), alpha); return true;
    case 'bucket': drawBox(r, p, { u: bu - 0.1, v: bv - 0.1, z, du: 0.2, dv: 0.2, dz: 0.25 }, (f, _aa, bb) => (f === 'top' ? 0x3a6aa8 : lit(f, bb > 0.2 && bb < 0.3 ? 0x6a6a6a : WOOD)), alpha); return true;
    case 'bag': { const s = at(); for (let j = 0; j < 6; j += 1) { const half = j < 1 ? 1 : 3; for (let i = -half; i <= half; i += 1) px(s.x + i, s.y - j, shade(0xb09a70, i < 0 ? 1.1 : 0.85)); } px(s.x, s.y - 6, 0x7a5a3a); return true; }
    case 'candle': { const s = at(); for (let j = 0; j < 5; j += 1) px(s.x, s.y - j, 0xf0ead8); px(s.x + 1, s.y - 1, 0xd8d0c0); px(s.x, s.y - 6, 0xffd060); px(s.x, s.y - 7, 0xfff0a0); return true; }
    case 'powder_keg': drawBox(r, p, { u: bu - 0.11, v: bv - 0.11, z, du: 0.22, dv: 0.22, dz: 0.28 }, (f, _aa, bb) => lit(f, f === 'top' ? 0x3a3a3a : bb > 0.4 && bb < 0.55 ? 0xc03030 : 0x5a4a3a), alpha); return true;
    case 'skull': { const s = at(); for (let j = 0; j < 4; j += 1) for (let i = -2; i <= 2; i += 1) px(s.x + i, s.y - j, 0xe8e0c8); px(s.x - 1, s.y - 2, 0x2a2420); px(s.x + 1, s.y - 2, 0x2a2420); px(s.x, s.y, 0x2a2420); return true; }
    case 'quiver': { const s = at(); for (let j = 0; j < 7; j += 1) { px(s.x, s.y - j, 0x8a5a30); px(s.x + 1, s.y - j, 0x6a4020); } for (const dx of [-1, 0, 1, 2]) px(s.x + dx, s.y - 8, 0xf0f0f0); return true; }
    case 'anvil': solidBox(r, p, { u: bu - 0.1, v: bv - 0.08, z, du: 0.2, dv: 0.16, dz: 0.12 }, 0x4a4e56, alpha, true); solidBox(r, p, { u: bu - 0.18, v: bv - 0.1, z: z + 0.12, du: 0.36, dv: 0.2, dz: 0.08 }, 0x5a5e66, alpha, true); return true;
    case 'rope': { const s = at(); for (let k = 0; k < 18; k += 1) { const an = k * 0.7; px(s.x + Math.round(Math.cos(an) * (2 + k * 0.12) * 1.5), s.y + Math.round(Math.sin(an) * (2 + k * 0.12) * 0.7), k % 2 ? 0xc8a868 : 0xa88848); } return true; }
    case 'pot': { const s = at(); for (let j = 0; j < 6; j += 1) { const half = j === 0 || j === 5 ? 2 : 3; for (let i = -half; i <= half; i += 1) px(s.x + i, s.y - j, shade(mix(c, 0xb0704a, 0.5), i < 0 ? 1.1 : 0.85)); } return true; }
    default:
      return false;
  }
}

// ---------- crops by species ----------

export const OWN_CROPS = ['pumpkin', 'barley'] as const;

/** A crop of a species with art of its own, by stage 0 … 3; false for the rest. */
export function drawCropSpecies(r: Raster, fx: number, fy: number, species: string, stage: number, seed: number): boolean {
  const x = Math.round(fx), y = Math.round(fy);
  const green = 0x4a8a2a, light = 0x6aaa3a;
  if (species === 'pumpkin') {
    // Sprouts, then broad leaves, then vines with green gourds, then ripe orange pumpkins.
    for (const [dx, dy] of [[-6, 2], [0, 0], [6, -2]] as const) {
      const cx = x + dx, cy = y + dy;
      if (stage === 0) { r.set(cx, cy, green); r.set(cx - 1, cy - 1, light); r.set(cx + 1, cy - 1, light); continue; }
      for (let i = -3; i <= 3; i += 1) for (let j = -1; j <= 0; j += 1) if (Math.abs(i) + Math.abs(j) < 4) r.set(cx + i, cy + j - 1, (i + j) % 2 === 0 ? green : light);
      if (stage >= 2) for (let k = 0; k < 6; k += 1) r.set(cx - 3 + k, cy + 1 - (k % 2), 0x3a6a20);
      if (stage >= 2) {
        const c = stage === 3 ? 0xe07820 : 0x7aa040;
        const rad = stage === 3 ? 3 : 2;
        for (let j = -rad; j <= rad; j += 1) for (let i = -rad - 1; i <= rad + 1; i += 1) if ((i * i) / ((rad + 1) ** 2) + (j * j) / (rad * rad) <= 1) r.set(cx + 2 + i, cy + j - 1, shade(c, Math.abs(i) % 2 === 0 ? 1 : 0.85));
        r.set(cx + 2, cy - rad - 2, 0x3a6a20);
      }
    }
    return true;
  }
  if (species === 'barley') {
    // Rows of stalks, taller each stage; heads come at stage 2, golden and drooping at 3.
    const h = [2, 5, 8, 9][Math.min(3, stage)] as number;
    for (let k = 0; k < 7; k += 1) {
      const sx = x - 9 + k * 3, sy = y + Math.round((k - 3) * 0.5);
      const col = stage === 3 ? 0xd8b858 : green;
      for (let j = 0; j < h; j += 1) r.set(sx + (stage === 3 && j > h - 3 ? 1 : 0), sy - j, j > h - 3 && stage >= 2 ? (stage === 3 ? 0xf0d070 : 0x9ac050) : col);
      if (stage >= 2) { r.set(sx - 1 + (stage === 3 ? 2 : 0), sy - h + 1, stage === 3 ? 0xf0d070 : 0x9ac050); r.set(sx + 1 + (stage === 3 ? 1 : 0), sy - h + 2, stage === 3 ? 0xe0c060 : 0x8ab040); }
    }
    void seed;
    return true;
  }
  return false;
}

export const OWN_CREATURES_NEW = Object.keys(SPECIES_TEMPLATES);
