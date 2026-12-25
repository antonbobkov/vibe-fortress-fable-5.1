/**
 * 18 § Great beasts: a hall on `flat-test` for one beast's visit. A stone hall 13 by 11 with a roof and one oak
 * door to the north, the dwarves and a larder inside it; before the door a yard with food, ale and two pastured
 * goats; the beast comes over the north edge as a warned one does.
 */
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { ThreatsSystem } from '@systems/threats';
import type { BeastState } from '@systems/threats/beast-schedule';
import { TestWorld } from './test-world';

export const Z = FLAT_TEST_SURFACE_Z;
export const HALL = { x: 42, y: 50, w: 13, h: 11 } as const;
export const DOOR = { x: 48, y: HALL.y } as const;
export const YARD = { x: 44, y: 38 } as const;
export const POOL = { x: 54, y: 42 } as const;
export const FIELD = { x: 24, y: 34 } as const;

export interface BeastHallOptions {
  readonly seed: string;
  readonly dwarves?: number;
  /** Units of food, and of ale, in the yard (0: none). */
  readonly yard?: number;
  /** The same in the hall. */
  readonly larder?: number;
  readonly goats?: number;
  /** Tiles of barley under the open sky west of the yard, young and ripe by turns. */
  readonly crops?: number;
  /** Silver bars in the yard, and in the hall (0: none). */
  readonly silver?: readonly [number, number];
  /** Oak logs in the yard. */
  readonly logs?: number;
  /** A pool of three by three east of the yard, a level down. */
  readonly pool?: boolean;
  readonly locked?: boolean;
  readonly startTick?: number;
  /** The map's own wild animals come too (a save plays on only with them). */
  readonly wildlife?: boolean;
}

export interface BeastHall {
  readonly w: TestWorld;
  readonly door: EntityId;
  readonly dwarves: readonly EntityId[];
  readonly goats: readonly EntityId[];
}

/** `count` units laid in stacks of ten, one to a tile, in a row from (`x`, `y`). */
function lay(w: TestWorld, type: string, material: string, count: number, x: number, y: number): void {
  for (let k = 0; k * 10 < count; k += 1) w.spawnItem(type, material, w.index(x + (k % 9), y + Math.floor(k / 9), Z), Math.min(10, count - k * 10));
}

/** A field of `count` barley, ten to a row, from (24, 34). */
function sow(w: TestWorld, count: number): void {
  if (count === 0) return;
  const tiles = Array.from({ length: count }, (_, k) => w.index(FIELD.x + (k % 10), FIELD.y + Math.floor(k / 10), Z));
  w.zone('farm_plot', tiles);
  tiles.forEach((tile, k) => w.plantCrop(tile, 'barley', k % 2 === 1 ? 3 : 0));
}

export function beastHall(o: BeastHallOptions): BeastHall {
  const w = new TestWorld({ seed: o.seed, world: 'flat-test', embark: 'none', ...(o.wildlife === true ? {} : { surfaceWildlife: 'none' as const }), ...(o.startTick === undefined ? {} : { startTick: o.startTick }) });
  for (let dy = 0; dy < HALL.h; dy += 1) {
    for (let dx = 0; dx < HALL.w; dx += 1) {
      const x = HALL.x + dx;
      const y = HALL.y + dy;
      const edge = dx === 0 || dy === 0 || dx === HALL.w - 1 || dy === HALL.h - 1;
      if (edge && !(x === DOOR.x && y === DOOR.y)) w.carve(w.index(x, y, Z), TileKind.Wall);
      w.placeFloorSlab(x, y, Z + 1, 1, 1);
      // The slab is laid by hand: 03 has not taken the sky from what is under it.
      w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
    }
  }
  w.step(1);
  const door = w.build('door', w.index(DOOR.x, DOOR.y, Z), 'oak');
  w.build('hearth', w.index(HALL.x + 6, HALL.y + 7, Z), 'granite');
  const dwarves: EntityId[] = [];
  for (let k = 0; k < (o.dwarves ?? 3); k += 1) dwarves.push(w.spawnDwarf({ at: w.index(HALL.x + 1 + (k % 11), HALL.y + 4 + Math.floor(k / 11), Z) }));
  const yard = o.yard ?? 0;
  lay(w, 'easy_meal', 'dimcap', yard, YARD.x, YARD.y);
  lay(w, 'drink', 'ale', yard, YARD.x, YARD.y + 4);
  const larder = o.larder ?? 0;
  lay(w, 'easy_meal', 'dimcap', larder, HALL.x + 1, HALL.y + 1);
  lay(w, 'drink', 'ale', larder, HALL.x + 1, HALL.y + 2);
  lay(w, 'bar', 'silver', o.silver?.[0] ?? 0, YARD.x, YARD.y - 3);
  lay(w, 'bar', 'silver', o.silver?.[1] ?? 0, HALL.x + 1, HALL.y + 3);
  lay(w, 'log', 'oak', o.logs ?? 0, YARD.x - 4, YARD.y - 5);
  if (o.pool === true) {
    for (let k = 0; k < 9; k += 1) {
      const t = w.index(POOL.x + (k % 3), POOL.y + Math.floor(k / 3), Z);
      const below = w.map.offset(t, 0, 0, -1);
      w.carve(below, TileKind.Floor);
      w.carve(t, TileKind.Open);
      w.map.setFlag(below, TileFlag.Outdoor, true);
      w.setFluid(below, 7);
    }
  }
  sow(w, o.crops ?? 0);
  const goats: EntityId[] = [];
  if ((o.goats ?? 0) > 0) {
    const tiles: TileIndex[] = [];
    for (let y = 0; y < 6; y += 1) for (let x = 0; x < 6; x += 1) tiles.push(w.index(58 + x, 38 + y, Z));
    const zoneId = w.zone('pasture', tiles);
    for (let k = 0; k < (o.goats ?? 0); k += 1) {
      const animalId = w.spawnTame('goat', tiles[k * 7] as TileIndex);
      w.game.world.applyCommand({ type: 'AssignPasture', animalId, zoneId });
      goats.push(animalId);
    }
  }
  if (o.locked !== false) w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  w.step(1);
  return { w, door, dwarves, goats };
}

/** 18's great-beast state, as its save holds it. */
export function beastState(w: TestWorld): { beasts: BeastState | null } {
  return w.game.world.scheduler.byId('18') as unknown as ThreatsSystem & { beasts: BeastState | null };
}

/** A warned beast that comes at the next tick over `edge`; steps to it and gives it and its party. */
export function beastComes(w: TestWorld, species: string, edge: 'n' | 'e' | 's' | 'w' = 'n'): { id: EntityId; partyId: EntityId; party: () => Party } {
  beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species, edge, arrivalTick: w.tick } };
  w.step(1);
  const come = w.events('BeastArrived').at(-1);
  if (come === undefined) throw new Error('beastComes: no beast came');
  const partyId = Number(come['partyId']);
  return { id: Number(come['id']), partyId, party: () => w.game.world.entities.get(partyId, C.Party)! };
}
