/**
 * What stands and lies about in a goblin hold as a tale shows it (`02-systems/27-sorties.md` § The tale, *The place*): the
 * fire in the yard, the tables and benches of the hall, beds in the huts, chests in the cellar, torches on the wall.
 * `tale-place.ts` has laid the land round it; all of this is of the picture alone.
 */

import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { DressThing } from '@render/scene/dress';
import type { PlaceKit } from './tale-old-places';

interface Spot { readonly x: number; readonly y: number }

export interface HoldFire { readonly tile: TileIndex; readonly strength: number; readonly reach: number }

const TORCH: DressThing = { key: 'place:torch', moves: true, glyph: ['¡', 'ember_orange'] };
/** What stands along the hall's walls, where nobody sleeps. */
const HALL: readonly DressThing[] = [
  { key: 'building:weapon_rack', color: 'brown', glyph: ['/', 'brown'] }, { key: 'item:barrel', color: 'oak_brown', dy: -3, glyph: ['o', 'oak_brown'] },
  { key: 'building:chest', color: 'oak_brown', glyph: ['■', 'oak_brown'] }, { key: 'item:barrel', color: 'oak_brown', dy: -3, glyph: ['o', 'oak_brown'] },
];
const CELLAR: readonly DressThing[] = [
  { key: 'building:chest', color: 'oak_brown', glyph: ['■', 'oak_brown'] }, { key: 'item:barrel', color: 'oak_brown', dy: -3, glyph: ['o', 'oak_brown'] },
  { key: 'item:bag', color: 'flax_straw', glyph: ['δ', 'flax_straw'] },
];

/** Dress the hold: where the party may leave a torch, and what burns there without it. */
export function dressHold(kit: PlaceKit): { readonly torches: readonly TileIndex[]; readonly fires: readonly HoldFire[] } {
  const { input, ground, map, rng, top, box, put, chance, drift } = kit;
  const { hold } = ground;
  const spotOf = (i: TileIndex): Spot & { readonly z: number } => map.unpack(kit.toPlace(i));
  const at = (s: Spot, z = top): TileIndex => map.index(s.x, s.y, z);
  const isFloor = (i: TileIndex): boolean => map.kindAt(i) === TileKind.Floor;
  const roofed = (i: TileIndex): boolean => isFloor(i) && !map.hasFlag(i, TileFlag.Outdoor);
  const wall = (x: number, y: number): boolean => map.kindAt(map.index(x, y, top)) === TileKind.Wall;
  const fires: HoldFire[] = [];
  const torches: TileIndex[] = [];
  if (hold === undefined) return { torches, fires };
  const lit = (i: TileIndex, reach: number): void => {
    if (!isFloor(i) || kit.things.has(i)) return;
    put(i, TORCH, true);
    fires.push({ tile: i, strength: 0.6, reach });
  };

  // ---------- the yard ----------
  const fire = spotOf(ground.goal);
  put(at(fire), { key: 'building:hearth', color: 'gray', moves: true, glyph: ['☼', 'ember_orange'] }, true);
  fires.push({ tile: at(fire), strength: 1, reach: 9 });
  for (const [dx, dy] of [[-2, 0], [2, 1], [0, 2], [-1, -2], [2, -1]] as const) {
    const i = at({ x: fire.x + dx, y: fire.y + dy });
    if (isFloor(i)) put(i, { key: 'pile:log', color: 'oak_brown', dy: 2, glyph: ['=', 'oak_brown'] });
  }
  for (const c of ground.spots['cages'] ?? []) put(kit.toPlace(c), { key: 'building:cage_building', color: 'dark_gray', glyph: ['#', 'gray'] });
  // The trollkin are fed, and nobody tidies up after them.
  (ground.pen ?? []).slice(0, 12).forEach((p, k) => {
    const s = spotOf(p);
    if (k % 3 === 0) kit.bones(s, top, k);
    else if (!kit.things.has(at(s))) put(at(s), { key: 'item:straw', color: 'flax_straw', flat: true, dx: (k % 5) * 2 - 4 });
  });
  // The gate has a torch on either side, within and on the walk; two more light the way to the hall.
  const inside = spotOf(hold.gate.inside);
  for (const g of hold.gaps) {
    const s = spotOf(g);
    if (fires.length < 7 && hold.gate.over.every((o) => { const d = spotOf(o); return Math.max(Math.abs(d.x - s.x), Math.abs(d.y - s.y)) >= 2; }) && fires.every((f) => { const d = map.unpack(f.tile); return Math.max(Math.abs(d.x - s.x), Math.abs(d.y - s.y)) > 5; })) lit(at(s, top + 1), 4);
  }
  for (const side of [-3, 3]) lit(at({ x: inside.x + side, y: inside.y }), 5);

  // ---------- under its roofs ----------
  const busy = new Set([...ground.posts.slice(0, input.holders.length), ...Object.values(ground.spots).flat()].map((i) => kit.toPlace(i)));
  const beds = new Set((ground.beds ?? []).map((i) => kit.toPlace(i)));
  (ground.beds ?? []).slice(0, Math.max(18, input.holders.length)).forEach((b, k) => {
    put(kit.toPlace(b), { key: k < 2 ? 'building:bed' : k % 3 === 0 ? 'building:straw_pallet' : 'building:pallet', color: k < 2 ? 'oak_brown' : k % 3 === 0 ? 'flax_straw' : 'hide_brown', facing: k % 4, flat: true, glyph: ['≈', 'flax_straw'] });
  });
  // One long table down the middle of the hall, where the second captain's seat is not.
  const second = spotOf(ground.posts[1] as TileIndex);
  const door = spotOf(ground.posts[0] as TileIndex);
  for (let dx = -4; dx <= 3; dx += 1) {
    const s = { x: door.x + dx, y: door.y - 6 };
    const i = at(s);
    if (!roofed(i) || busy.has(i) || beds.has(i) || kit.things.has(i) || Math.abs(dx) < 1) continue;
    put(i, { key: 'building:table', color: 'oak_brown', glyph: ['╤', 'oak_brown'] });
  }
  for (let y = box.y; y < box.y + box.h; y += 1) {
    for (let x = box.x; x < box.x + box.w; x += 1) {
      const i = map.index(x, y, top);
      if (roofed(i) && !beds.has(i) && !busy.has(i) && !kit.things.has(i) && (wall(x, y - 1) || wall(x - 1, y) || wall(x + 1, y)) && !(x === second.x && y === second.y) && chance(70, x, y) < 340) put(i, HALL[chance(71, x, y) % HALL.length] as DressThing);
      // Bare ground, worn to mud where they walk; ash about the fire.
      else if (isFloor(i) && map.hasFlag(i, TileFlag.Outdoor) && !map.hasFlag(i, TileFlag.Grass)) {
        if (Math.hypot(x - fire.x, y - fire.y) < 1.6 + chance(72, x, y) / 900) map.flags[i] = map.flagsAt(i) | TileFlag.Ash;
        else if (drift(73, x, y, 4) > 600) map.flags[i] = map.flagsAt(i) | TileFlag.Mud;
      }
    }
  }
  // ---------- the cellar ----------
  const cellar = (ground.spots['cellar'] ?? []).map((i) => kit.toPlace(i));
  cellar.slice(0, 14).forEach((i, k) => { if (k % 2 === 0) put(i, CELLAR[(k >> 1) % CELLAR.length] as DressThing); });
  // Whoever came to the gate before, and did not get in.
  for (let k = 0; k < 5; k += 1) kit.bones({ x: spotOf(hold.gate.stand[1] as TileIndex).x + rng.int(-7, 7), y: spotOf(hold.gate.stand[1] as TileIndex).y + rng.int(1, 5) }, top, k);

  const camp = spotOf(ground.camp);
  for (const i of [at({ x: camp.x + 2, y: camp.y }), cellar.at(-1) ?? -1]) if (i >= 0 && isFloor(i)) torches.push(i);
  return { torches, fires };
}
