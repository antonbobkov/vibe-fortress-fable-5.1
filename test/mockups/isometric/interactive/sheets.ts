/**
 * T-921 interactive demo: two contact sheets of the art, drawn in the demo's steep projection, each
 * sprite labelled and the ones the assets pass added marked NEW: the creature lineup (with worn and
 * held gear), and the furniture, buildings, items and crops.
 */

import { OWN_BUILDINGS_NEW, OWN_ITEMS } from '../assets';
import { type Basis, type Projection, project, setBasis, setGeometry } from '../iso';
import { Raster, type Rgb } from '../raster';
import { drawBuildingPart, drawCreature, drawCrop, drawItems } from '../sprites';
import { framed, text } from '../text';
import type { BuildingInfo, CreatureInfo, Gear } from '../world-model';

interface Cell { readonly label: string; readonly isNew: boolean; readonly draw: (r: Raster, p: Projection) => void }

function sheet(title: string, notes: string[], cells: readonly Cell[], basis: Basis, scale: number, cols: number): Raster {
  const W = 96, H = 92;
  // Each sprite drawn on its own, cropped to what it drew, then shown at `scale` in a cell of the largest's size.
  const tiles = cells.map((c) => {
    setBasis(basis);
    const r = new Raster(W, H);
    const p: Projection = { ox: W / 2, oy: H - 30, zRef: 0, k: 1, b: basis };
    c.draw(r, p);
    setGeometry(1);
    const b = r.bounds();
    return r.crop(b.x - 2, b.y - 2, b.w + 4, b.h + 4).scaled(scale);
  });
  const cw = Math.max(...tiles.map((t) => t.width), 18 * 8) + 16, ch = Math.max(...tiles.map((t) => t.height)) + 34;
  const rows = Math.ceil(cells.length / cols);
  const out = new Raster(cols * cw, rows * ch);
  out.rect(0, 0, out.width, out.height, 0x161b26);
  cells.forEach((c, k) => {
    const x = (k % cols) * cw, y = Math.floor(k / cols) * ch;
    const t = tiles[k] as Raster;
    out.rect(x + 2, y + 2, cw - 4, ch - 4, c.isNew ? 0x262c1c : 0x1c2230);
    out.draw(t, x + Math.floor((cw - t.width) / 2), y + ch - 24 - t.height);
    text(out, x + 6, y + ch - 18, c.label.slice(0, Math.floor((cw - 12) / 8)), 0xe8e2d0, 1);
    if (c.isNew) text(out, x + cw - 34, y + 6, 'NEW', 0xffe080, 1);
  });
  return framed(out, title, notes, 2);
}

const floorTile = (r: Raster, p: Projection, c: Rgb = 0x5a6a48): void => {
  const pts = [[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5]].map(([u, v]) => project(p, (u as number) - 0.5, (v as number) - 0.5, 0));
  // Fill the diamond pixel by pixel.
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x += 1) {
      let inside = true;
      for (let k = 0; k < 4; k += 1) {
        const a = pts[k] as { x: number; y: number }, b = pts[(k + 1) % 4] as { x: number; y: number };
        if ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) < 0) inside = false;
      }
      if (inside) r.set(x, y, c, 0.6);
    }
  }
};

export function creatureSheet(basis: Basis): Raster {
  const mk = (id: number, cls: CreatureInfo['cls'], species: string, size: number, color: Rgb, extra: Partial<CreatureInfo> = {}): CreatureInfo =>
    ({ id, cls, species, size, color, soldier: false, asleep: false, down: false, child: false, ...extra });
  const gear = (g: Gear): Partial<CreatureInfo> => ({ gear: g });
  const steel = 0xa8b0b8;
  const list: [string, boolean, CreatureInfo][] = [
    ['dwarf', false, mk(1, 'dwarf', 'dwarf', 60, 0xd0a070)],
    ['dwarf, pick', false, mk(5, 'dwarf', 'dwarf', 60, 0xd0a070)],
    ['dwarf soldier', true, mk(2, 'dwarf', 'dwarf', 60, 0xd0a070, { soldier: true, ...gear({ helm: steel, armor: 0x9aa2aa, shield: 0x8a5a30, weapon: 'spear' }) })],
    ['dwarf axeman', true, mk(3, 'dwarf', 'dwarf', 60, 0xd0a070, { soldier: true, ...gear({ helm: 0xc08040, armor: 0xb07038, shield: 0x2a4a8a, weapon: 'great_axe' }) })],
    ['crossbowman', true, mk(4, 'dwarf', 'dwarf', 60, 0xd0a070, { soldier: true, role: 'crossbow', ...gear({ helm: steel, weapon: 'crossbow' }) })],
    ['hammerdwarf', true, mk(6, 'dwarf', 'dwarf', 60, 0xd0a070, { soldier: true, ...gear({ helm: steel, armor: steel, weapon: 'warhammer' }) })],
    ['wizard', false, mk(7, 'dwarf', 'dwarf', 60, 0xd0a070, { role: 'wizard' })],
    ['gloam warrior', true, mk(8, 'hostile', 'gloam_warrior', 55, 0xc03030, gear({ shield: 0x4a3020, weapon: 'short_sword' }))],
    ['gloam archer', true, mk(9, 'hostile', 'gloam_archer', 50, 0xc03030, gear({ weapon: 'bow' }))],
    ['gloam captain', true, mk(10, 'hostile', 'gloam_captain', 60, 0xc03030, gear({ helm: 0x6a6a74, armor: 0x5a5a64, shield: 0x8a2020, weapon: 'great_axe' }))],
    ['gloam hexer', true, mk(11, 'hostile', 'gloam_hexer', 50, 0xc03030, gear({ weapon: 'staff' }))],
    ['troll', true, mk(12, 'hostile', 'troll', 140, 0x5a7a4a)],
    ['bear', true, mk(13, 'wild', 'bear', 130, 0x6a4a2e)],
    ['boar', true, mk(14, 'wild', 'boar', 60, 0x5a4232)],
    ['wolf', true, mk(15, 'wild', 'wolf', 35, 0x7a7a80)],
    ['giant cave spider', true, mk(16, 'wild', 'giant_cave_spider', 70, 0x3a2a40)],
    ['sheep', false, mk(17, 'tame', 'sheep', 40, 0xe8e0c8)],
    ['deer', false, mk(18, 'wild', 'deer', 40, 0xb08850)],
    ['dog (generic)', false, mk(19, 'tame', 'dog', 20, 0xc8a070)],
    ['cat (generic)', false, mk(20, 'tame', 'cat', 6, 0x9a9a9a)],
    ['hollow maw (generic)', false, mk(21, 'hostile', 'hollow_maw', 250, 0x7a4a9a)],
  ];
  const cells: Cell[] = list.map(([label, isNew, info]) => ({ label, isNew, draw: (r, p) => { floorTile(r, p); const m = project(p, 0.5, 0.5, 0); drawCreature(r, info, m.x, m.y); } }));
  return sheet('Creatures: the lineup in the steep view', ['NEW: drawn in the assets pass (own silhouettes, worn armour and held weapons). The rest were drawn before;', '"generic" rows stand for every creature still drawn by a shared four-legged or robed template.'], cells, basis, 4, 7);
}

export function thingsSheet(basis: Basis): Raster {
  const b = (typeId: string, category: string, color: Rgb, id = 1): BuildingInfo => ({ id, typeId, category, state: 'built', color, dx: 0, dy: 0, w: 1, h: 1, open: false });
  const cells: Cell[] = [];
  const old: [string, string, Rgb][] = [['bed', 'furniture', 0x8a6038], ['table', 'furniture', 0x9a9a9a], ['chair', 'furniture', 0x8a6038], ['chest', 'furniture', 0x8a6038], ['statue', 'furniture', 0xb8b0a0], ['hearth', 'special', 0x8a8a8a], ['well', 'special', 0x9a9a9a], ['door', 'furniture', 0x8a6038]];
  for (const [t, cat, c] of old) cells.push({ label: t, isNew: false, draw: (r, p) => { floorTile(r, p); drawBuildingPart(r, p, 0, 0, 0, b(t, cat, c), true); } });
  const cats: Record<string, string> = { archery_target: 'furniture', beehive: 'furniture', rune_circle: 'special', drying_rack: 'special', cage_building: 'furniture', lever: 'mechanism', spike_trap: 'trap', nest_box: 'furniture' };
  for (const t of OWN_BUILDINGS_NEW) cells.push({ label: t.replace(/_/g, ' '), isNew: true, draw: (r, p) => { floorTile(r, p); drawBuildingPart(r, p, 0, 0, 0, b(t, cats[t] ?? 'furniture', 0x8a6038, 7), true); } });
  const colorOf = (t: string): Rgb => (['crown', 'ring'].includes(t) ? 0xe0b840 : ['rough_gem', 'cut_gem'].includes(t) ? 0x9966cc : ['bow', 'bag', 'bucket', 'quiver', 'totem', 'rope', 'powder_keg', 'mug'].includes(t) ? 0x9a6a3a : 0xa0a8b0);
  for (const [t, cat, c] of [['log', 'wood/log', 0x8a6038], ['barrel', 'container/barrel', 0x8a6038], ['bar', 'bar/metal', 0xc0c0c8], ['stone_block', 'stone/block', 0x9a948a]] as [string, string, Rgb][]) {
    cells.push({ label: `${t} (before)`, isNew: false, draw: (r, p) => { floorTile(r, p); drawItems(r, p, -0.1, -0.1, 0, [{ typeId: t, category: cat, color: c, count: 1 }], 3); } });
  }
  for (const t of OWN_ITEMS) cells.push({ label: t.replace(/_/g, ' '), isNew: true, draw: (r, p) => { floorTile(r, p); drawItems(r, p, -0.1, -0.1, 0, [{ typeId: t, category: 'x', color: colorOf(t), count: 1 }], 5); } });
  for (const sp of ['pumpkin', 'barley']) for (let st = 0; st < 4; st += 1) {
    cells.push({ label: `${sp} stage ${st}`, isNew: true, draw: (r, p) => { floorTile(r, p, 0x6a5038); const m = project(p, 0.5, 0.5, 0); drawCrop(r, m.x, m.y, st, 1, 1, sp); } });
  }
  return sheet('Buildings, furniture, items and crops in the steep view', ['NEW: drawn in the assets pass, each for its own content row (items by row, not by category; crops by stage).', 'Unmarked: drawn before, shown for comparison.'], cells, basis, 3, 10);
}
