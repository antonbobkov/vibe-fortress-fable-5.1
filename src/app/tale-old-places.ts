/**
 * What stands and lies about in the places of wave 3 as a tale shows them (`02-systems/27-sorties.md` § The tale, *The
 * place*): an old hall's furniture and rubble, a barrow field's stones and mist, the bed and the heap of a great beast.
 * `tale-place.ts` has laid the land round them; all of this is of the picture alone.
 */

import { type Map3D, TileFlag, TileKind } from '@core/map3d';
import type { PocketInput } from '@core/pocket';
import type { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import type { DressThing } from '@render/scene/dress';
import type { Ground } from '@systems/sorties/ground-cave';

interface Spot { readonly x: number; readonly y: number }

/** What `tale-place.ts` hands on: tiles are the picture's. */
export interface PlaceKit {
  readonly input: PocketInput;
  readonly ground: Ground;
  readonly map: Map3D;
  readonly rng: RngStream;
  /** The level of the open ground. */
  readonly top: number;
  /** The small map's corner and its size in the picture. */
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly things: ReadonlyMap<TileIndex, readonly DressThing[]>;
  put(i: TileIndex, thing: DressThing, alive?: boolean): void;
  bones(s: Spot, z: number, k: number): void;
  toPlace(i: TileIndex): TileIndex;
  chance(what: number, x: number, y: number): number;
  drift(what: number, x: number, y: number, period: number): number;
  readonly loam: number;
}

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const apart = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** What a hall leaves in its corners. */
const FURNITURE: readonly DressThing[] = [
  { key: 'building:bed', color: 'oak_brown', glyph: ['=', 'oak_brown'] }, { key: 'building:cabinet', color: 'oak_brown', glyph: ['π', 'oak_brown'] },
  { key: 'item:barrel', color: 'oak_brown', glyph: ['o', 'oak_brown'] }, { key: 'building:table', color: 'gray', glyph: ['╤', 'gray'] },
  { key: 'building:chair', color: 'gray', glyph: ['╥', 'gray'] }, { key: 'building:weapon_rack', color: 'brown', glyph: ['/', 'brown'] },
];
/** What a great beast drags home and has no use for. */
const HEAP: readonly DressThing[] = [
  { key: 'building:chest', color: 'oak_brown', glyph: ['■', 'oak_brown'] }, { key: 'item:shield', color: 'brown', glyph: ['[', 'brown'] },
  { key: 'item:bag', color: 'flax_straw', glyph: ['δ', 'flax_straw'] }, { key: 'item:helm', color: 'gray', glyph: ['[', 'gray'] },
  { key: 'item:barrel', color: 'oak_brown', glyph: ['o', 'oak_brown'] }, { key: 'item:basket', color: 'flax_straw', glyph: ['u', 'flax_straw'] },
];

/** Dress the place, and say where the party may leave a torch, in its order. */
export function dressOldPlace(kit: PlaceKit): readonly TileIndex[] {
  const { input, ground, map, rng, top, box, put, chance, drift } = kit;
  const spotOf = (i: TileIndex): Spot & { readonly z: number } => map.unpack(kit.toPlace(i));
  const at = (s: Spot, z: number): TileIndex => map.index(s.x, s.y, z);
  const isFloor = (i: TileIndex): boolean => map.kindAt(i) === TileKind.Floor;
  const walls = (s: Spot, z: number): number => N8.filter(([dx, dy]) => map.kindAt(map.index(s.x + dx, s.y + dy, z)) === TileKind.Wall).length;
  const floorsOf = (z: number): Spot[] => {
    const out: Spot[] = [];
    for (let y = box.y; y < box.y + box.h; y += 1) for (let x = box.x; x < box.x + box.w; x += 1) if (isFloor(map.index(x, y, z)) && !map.hasFlag(map.index(x, y, z), TileFlag.Outdoor)) out.push({ x, y });
    return out;
  };
  const torches: TileIndex[] = [];
  /** A torch near a place, against a wall if there is one, and on nothing that lies there. */
  const torch = (near: Spot, z: number, reach: number): void => {
    let best: { i: TileIndex; s: Spot } | undefined;
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        const s = { x: near.x + dx, y: near.y + dy };
        const i = at(s, z);
        if ((dx === 0 && dy === 0) || !isFloor(i) || kit.things.has(i) || torches.some((o) => map.zOf(o) === z && apart(map.unpack(o), s) <= 3)) continue;
        if (best === undefined || walls(s, z) - apart(s, near) / 10 > walls(best.s, z) - apart(best.s, near) / 10) best = { i, s };
      }
    }
    if (best !== undefined) torches.push(best.i);
  };
  const rubble = (s: Spot, z: number, k: number): void => { put(at(s, z), { key: `fx:wreck/${k % 2}`, anim: 'stain', color: 'gray', flat: true }); };
  const fallen = (s: Spot, z: number): void => {
    put(at(s, z), { key: 'skeleton:humanoid', color: 'bone_white', glyph: ['%', 'bone_white'] });
    put(at(s, z), { key: 'item:helm', color: 'brown', dx: 9, dy: 4 });
  };
  const camp = spotOf(ground.camp);
  const goal = spotOf(ground.goal);
  torch({ x: camp.x + 1, y: camp.y }, top, 2);

  if (input.ground.kind === 'ruin') {
    const [gate, hall] = ground.way.map(spotOf) as unknown as [Spot, Spot];
    const z = top - 1;
    const busy = [...ground.posts.slice(0, input.holders.length), ...Object.values(ground.spots).flat()].map(spotOf);
    const taken = (s: Spot, on: number): boolean => kit.things.has(at(s, on)) || busy.some((b) => b.z === on && b.x === s.x && b.y === s.y);
    const dead = input.holders.some((h) => h.kind === 'beast' && h.species === 'restless_dead');
    // Those who cut the gate stand on either side of it still.
    for (const side of [-2, 2]) {
      const i = at({ x: gate.x + side, y: gate.y - 1 }, top);
      if (isFloor(i)) put(i, { key: 'building:statue', color: 'gray', glyph: ['Ω', 'gray'] });
    }
    put(at({ x: goal.x, y: goal.y - 1 }, z), { key: 'building:hearth', anim: 'off', color: 'gray', glyph: ['☼', 'dark_gray'] });
    const mid = (s: Spot): number => Math.min(Math.abs(s.x - gate.x), Math.abs(s.x - goal.x));
    for (const on of [z, z - 1]) {
      for (const s of floorsOf(on)) {
        const i = at(s, on);
        const [w, roll] = [walls(s, on), chance(60, s.x, s.y)];
        if (drift(61, s.x, s.y, 5) > 640) map.material[i] = kit.loam;
        if (taken(s, on)) continue;
        if (on === z && w >= 3 && mid(s) > 3 && roll < 300) put(i, FURNITURE[roll % FURNITURE.length] as DressThing);
        else if (w >= 4 && mid(s) > 1 && roll < 700) map.flags[i] = map.flagsAt(i) | TileFlag.Web;
        else if (w > 0 && roll < 260) rubble(s, on, roll);
      }
    }
    (ground.spots['vault'] ?? []).slice(0, 3).forEach((v) => { put(kit.toPlace(v), { key: 'building:chest', color: 'oak_brown', glyph: ['■', 'oak_brown'] }); });
    // The dead who still walk lie where they fell until they get up: the rest of them do not.
    const lie = (ground.spots['bones'] ?? []).map(spotOf).filter((s) => !kit.things.has(at(s, s.z)));
    for (const s of lie.slice(0, dead ? 5 : 2)) fallen(s, s.z);
    if (!dead) {
      ground.posts.slice(0, input.holders.length).forEach((p, k) => { put(kit.toPlace(p), { key: 'place:nest', variant: k % 3, flat: true, glyph: ['≈', 'flax_straw'] }); });
      for (let k = 0; k < 6; k += 1) kit.bones({ x: goal.x + rng.int(-5, 5), y: goal.y + rng.int(-4, 3) }, z, k);
    }
    torch(gate, top, 3);
    torch({ x: gate.x, y: hall.y + 2 }, z, 2);
    torch(goal, z, 4);
    for (const f of ground.falls ?? []) torch(spotOf(f.stand[0] as TileIndex), z, 2);
    const vault = ground.spots['vault']?.[0];
    if (vault !== undefined) torch(spotOf(vault), z - 1, 4);
  } else if (input.ground.kind === 'mounds') {
    for (const [k, chamber] of (ground.chambers ?? []).entries()) {
      const mid = spotOf(chamber[0] as TileIndex);
      put(at(mid, top), { key: 'building:coffin', color: 'gray', flat: true, glyph: ['=', 'gray'] });
      // The stone of whoever lies here, across from the boulder.
      for (const side of [-2, 2]) {
        const i = at({ x: mid.x + side, y: mid.y + 3 }, top);
        if (isFloor(i)) put(i, { key: 'building:memorial_slab', color: 'gray', glyph: ['┼', 'gray'] });
      }
      const [dx, dy] = N8[chance(62, k, 0) % 8] as readonly [number, number];
      const low = at({ x: mid.x + dx * 4, y: mid.y + dy * 4 }, top);
      if (isFloor(low)) put(low, { key: 'fx:veil/mist', anim: 'drift', moves: true, dy: -6, alpha: 0.6 }, true);
      torch({ x: mid.x, y: mid.y + 4 }, top, 2);
    }
    // Somebody fought here once, before there were mounds.
    const old = [{ key: 'item:spear', color: 'brown' }, { key: 'item:shield', color: 'brown' }, { key: 'item:helm', color: 'brown' }, { key: 'item:axe', color: 'brown' }] as const;
    for (let k = 0; k < 9; k += 1) {
      const s = { x: box.x + rng.int(3, box.w - 4), y: box.y + rng.int(4, box.h - 10) };
      const i = at(s, top);
      if (isFloor(i) && map.hasFlag(i, TileFlag.Grass) && !kit.things.has(i)) put(i, { ...(old[k % old.length] as DressThing), flat: true, facing: k % 4 });
    }
  } else {
    const sky = input.ground.sky === true;
    const z = sky ? top : top - 1;
    const [mouth, door] = ground.way.map(spotOf) as unknown as [Spot, Spot];
    const floors: Spot[] = [];
    for (let y = box.y + 1; y < mouth.y - 3; y += 1) for (let x = box.x + 1; x < box.x + box.w - 1; x += 1) if (isFloor(map.index(x, y, z)) && !map.hasFlag(map.index(x, y, z), TileFlag.Grass)) floors.push({ x, y });
    const heap = (ground.spots['heap'] ?? []).map(spotOf);
    const drake = input.holders.some((h) => h.kind === 'beast' && h.species === 'hoard_drake');
    // Its bed: as wide as it is. A drake lies on something better, and has burnt the rest.
    for (const [k, [dx, dy]] of ([[0, 0], ...N8] as const).entries()) {
      const i = at({ x: goal.x + dx, y: goal.y + dy }, z);
      if (isFloor(i) && !drake) put(i, { key: 'place:nest', variant: k % 3, flat: true, ...(k === 0 ? { glyph: ['≈', 'flax_straw'] as const } : {}) });
    }
    for (const s of floors) {
      const i = at(s, z);
      const [w, roll] = [walls(s, z), chance(63, s.x, s.y)];
      if (drake && drift(64, s.x, s.y, 4) > 600) map.flags[i] = map.flagsAt(i) | TileFlag.Ash;
      else if (!sky) {
        map.material[i] = kit.loam;
        if (!drake && drift(65, s.x, s.y, 4) + w * 50 > 820) map.flags[i] = map.flagsAt(i) | TileFlag.Grass;
      }
      if (w > 0 && roll < 330) rubble(s, z, roll);
    }
    heap.forEach((s, k) => {
      if (drake) put(at(s, z), { key: 'item:bar', color: k % 3 === 2 ? 'silver_white' : 'gold_yellow', dx: (k % 3) * 5 - 5, dy: 3, glyph: ['■', 'gold_yellow'] });
      put(at(s, z), HEAP[(k + chance(66, 0, 0)) % HEAP.length] as DressThing);
    });
    for (let k = 0; k < 24; k += 1) {
      const s = { x: goal.x + rng.int(-8, 8), y: goal.y + rng.int(-6, 7) };
      if (apart(s, goal) > 1 && !heap.some((h) => apart(h, s) < 1)) kit.bones(s, z, k);
    }
    for (const s of floors.filter((t) => apart(t, door) <= 4 && walls(t, z) > 0 && !kit.things.has(at(t, z))).slice(0, 1)) fallen(s, z);
    for (let k = 0; k < 6; k += 1) kit.bones({ x: mouth.x + rng.int(-6, 6), y: mouth.y + rng.int(0, 5) }, top, 30 + k);
    torch(mouth, top, 3);
    torch(door, z, 3);
    torch(goal, z, 5);
    torch(goal, z, 5);
  }
  return torches;
}
