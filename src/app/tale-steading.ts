/**
 * What stands and lies about in a settlement of a trading people as a tale shows it (`02-systems/27-sorties.md` § The tale,
 * *The place*): the well, the stores, the beds, and behind their barred door those who do not fight. They are of the
 * picture alone: nobody in the fight can reach them, or hurt them.
 */

import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { DressThing } from '@render/scene/dress';
import type { PlaceKit } from './tale-old-places';

interface Spot { readonly x: number; readonly y: number; readonly z: number }
export interface Fire { readonly tile: TileIndex; readonly strength: number; readonly reach: number }

const STRAW: DressThing = { key: 'item:straw', color: 'flax_straw', flat: true };
const TORCH: DressThing = { key: 'place:torch', moves: true, glyph: ['¡', 'ember_orange'] };
const HEARTH: DressThing = { key: 'building:hearth', color: 'gray', moves: true, glyph: ['☼', 'ember_orange'] };
const LANTERN: DressThing = { key: 'building:lantern', color: 'oak_brown', glyph: ['¤', 'gold_yellow'] };

/** What stands along the walls of a store: what they would have sold us. */
const STORES: readonly DressThing[] = [
  { key: 'item:barrel', color: 'oak_brown', glyph: ['o', 'oak_brown'] }, { key: 'pile:cheese', color: 'gold_yellow', glyph: ['•', 'gold_yellow'] },
  { key: 'item:bag', color: 'flax_straw', glyph: ['δ', 'flax_straw'] }, { key: 'building:chest', color: 'oak_brown', glyph: ['■', 'oak_brown'] },
  { key: 'pile:cloth', color: 'flax_straw', glyph: ['≡', 'flax_straw'] }, { key: 'item:basket', color: 'flax_straw', glyph: ['u', 'flax_straw'] },
];

/** Dress the place: where a torch may be left, in the party's order, and what burns there of itself. */
export function dressSteading(kit: PlaceKit): { readonly torches: readonly TileIndex[]; readonly fires: readonly Fire[] } {
  const { ground, map, top, put, chance, drift } = kit;
  const grove = kit.input.ground.kind === 'steading' && kit.input.ground.people === 'wildwood';
  const spotOf = (i: TileIndex): Spot => map.unpack(kit.toPlace(i));
  const at = (x: number, y: number, z: number): TileIndex => map.index(x, y, z);
  const free = (i: TileIndex): boolean => map.kindAt(i) === TileKind.Floor && !kit.things.has(i);
  const spots = (what: string): Spot[] => (ground.spots[what] ?? []).map(spotOf).sort((a, b) => a.y - b.y || a.x - b.x);
  const fires: Fire[] = [];
  const burn = (i: TileIndex, thing: DressThing, strength: number, reach: number): void => {
    if (!free(i)) return;
    put(i, thing, thing.moves === true);
    fires.push({ tile: i, strength, reach });
  };

  const [well] = spots('well');
  if (well !== undefined) {
    const i = at(well.x, well.y, well.z);
    map.kind[i] = TileKind.Floor;
    put(i, { key: 'building:well', color: 'gray', glyph: ['○', 'well_blue'] });
    const beside = at(well.x + 1, well.y + 1, well.z);
    if (free(beside)) put(beside, { key: 'item:bucket', color: 'oak_brown', dx: -6 });
  }

  // The ways up are of logs, and nothing grows on them.
  for (let y = kit.box.y; y < kit.box.y + kit.box.h; y += 1) {
    for (let x = kit.box.x; x < kit.box.x + kit.box.w; x += 1) {
      const i = at(x, y, top);
      if (map.kindAt(i) === TileKind.Ramp) map.flags[i] = (map.flagsAt(i) & ~TileFlag.Outdoor) | TileFlag.Constructed;
    }
  }

  // Those who do not fight: about their fire, the small ones furthest from the door.
  const folk = spots('folk');
  const [first, last] = [folk[0], folk.at(-1)];
  if (first !== undefined && last !== undefined) {
    const [mx, my] = [Math.round((first.x + last.x) / 2), Math.round((first.y + last.y) / 2)];
    burn(at(mx, my, first.z), HEARTH, 0.8, 7);
    for (const side of [-1, 1]) {
      put(at(mx + side * 3, my, first.z), { key: 'building:table', color: 'oak_brown', glyph: ['╤', 'oak_brown'] });
      for (const dy of [-1, 1]) put(at(mx + side * 3, my + dy, first.z), { key: 'building:chair', color: 'oak_brown', glyph: ['╥', 'oak_brown'] });
    }
    const who = grove ? 'creature:elf' : 'creature:human';
    const people = folk.filter((s) => free(at(s.x, s.y, s.z)) && Math.abs(s.x - mx) + Math.abs(s.y - my) > 1).sort((a, b) => chance(70, a.x, a.y) - chance(70, b.x, b.y));
    people.slice(0, 9).forEach((s, k) => {
      put(at(s.x, s.y, s.z), { key: who, facing: k % 4, dx: chance(71, s.x, s.y) % 9 - 4, glyph: ['☺', grove ? 'trader_wildwood' : 'trader_hillfolk'] });
    });
    const by = people[9];
    if (by !== undefined) put(at(by.x, by.y, by.z), { key: grove ? 'creature:cat' : 'creature:dog', glyph: grove ? ['c', 'cat_gray'] : ['d', 'dog_tan'] });
  }

  spots('store').forEach((s, k) => {
    const i = at(s.x, s.y, s.z);
    if (chance(72, s.x, s.y) < 620 && free(i)) put(i, STORES[(k * 5 + chance(73, 0, 0)) % STORES.length] as DressThing);
  });

  const beds = [...(ground.beds ?? []), ...(ground.spots['cage'] ?? [])].map(spotOf).sort((a, b) => a.y - b.y || a.x - b.x);
  beds.forEach((s, k) => {
    const i = at(s.x, s.y, s.z);
    if (s.x % 2 === 0 && s.y % 2 === 0) put(i, { key: grove ? 'building:bed' : 'building:straw_pallet', color: grove ? 'oak_brown' : 'flax_straw', facing: k % 4, flat: true, glyph: ['≈', 'flax_straw'] });
    else if (!grove && chance(74, s.x, s.y) < 380) put(i, STRAW);
  });
  const bed = beds.find((s) => free(at(s.x, s.y, s.z)));
  if (bed !== undefined) burn(at(bed.x, bed.y, bed.z), LANTERN, 0.5, 4);

  // The pens, with straw down and mud where the animals stand.
  const pens = spots('pens');
  pens.forEach((s) => {
    const i = at(s.x, s.y, s.z);
    map.flags[i] = map.flagsAt(i) & ~TileFlag.Grass;
    if (drift(75, s.x, s.y, 3) > 560) map.flags[i] = map.flagsAt(i) | TileFlag.Mud;
    if (chance(76, s.x, s.y) < 340) put(i, { ...STRAW, dx: chance(77, s.x, s.y) % 9 - 4 });
  });

  // A torch or a lantern on either side of each way in, by those who live there.
  const gaps = (ground.gaps ?? []).map(spotOf);
  for (const [k, s] of gaps.entries()) {
    const beside = k === 0 ? [[-3, -1], [3, -1]] : [[0, -2], [0, 2]];
    const inward = k === 0 ? 0 : s.x < kit.box.x + kit.box.w / 2 ? 1 : -1;
    for (const [dx, dy] of beside as [number, number][]) burn(at(s.x + dx + inward, s.y + dy, top), grove ? LANTERN : TORCH, 0.6, 5);
  }
  if (!grove) {
    // A few hens, who take no side; and the woodpile.
    let hens = 0;
    for (const p of ground.posts.slice(kit.input.holders.length)) {
      const s = spotOf(p);
      const i = at(s.x, s.y, s.z);
      if (hens >= 5 || !free(i) || chance(78, s.x, s.y) > 250) continue;
      put(i, { key: 'creature:chicken', facing: hens % 4, glyph: ['h', 'chicken_white'] });
      hens += 1;
    }
    if (first !== undefined && last !== undefined) for (let k = 0; k < 4; k += 1) if (free(at(first.x + k, last.y + 2, top))) put(at(first.x + k, last.y + 2, top), { key: 'pile:log', color: 'oak_brown', glyph: ['=', 'oak_brown'] });
  } else {
    for (const [k, s] of spots('store').slice(-2).entries()) burn(at(s.x, s.y + 2, s.z), LANTERN, 0.5, 4 + k);
  }
  const camp = spotOf(ground.camp);
  return { torches: [at(camp.x + 2, camp.y, top)], fires };
}
