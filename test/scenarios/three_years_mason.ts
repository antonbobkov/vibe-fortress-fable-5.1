/**
 * T-902: the three-year script keeps its mason in stone, as a player does. The fortress's raw stone
 * comes from its digging (03: a dug stone tile drops a stone three times in ten), and once the halls
 * stand the script digs little: on `three-years-p4-2` at peril 4 (master `78ee8b71`) some 70 stones
 * lay within the mason's reach from day 40 to day 330, the craftdwarf's standing stone crafts
 * (`craft_stone`, kept at 120 or more for the caravans) and the mason's own orders took them faster
 * than the digging brought new ones from day 330 (about 30 of the 70 went to crafts), and from day
 * 450 to the end of Year 6 the mason had none it could reach: no blocks, no stone furniture, coffins
 * and memorial slabs piling up in its list, while the carpenter had logs. The workshop said
 * `out_of_reach` rather than `missing_input` because three stones lay shut in under a chest, a coffin
 * and a memorial slab built over them, and were still counted in stock (T-910).
 *
 * So, looked at once a day while no alert is up (under an alert the stone on the surface stockpile
 * lies behind the locked gate, and the count would read short):
 * - the stone within the mason's reach is counted (`stoneInReach`: as a job's claim looks, from the
 *   workshop's work tile);
 * - the mason is starved once, on STARVED_LOOKS looks in a row, no order of it could start (its
 *   `missing_input` or `out_of_reach`) with fewer than MASON_STONE_LOW stones in its reach: a mason
 *   still at work on its last few stones is not (a first version dug a quarry whenever fewer than
 *   MASON_STONE_LOW lay in reach, so every fortress dug one in its first days, and the defence seeds
 *   turned back fewer raids);
 * - starved, a quarry is dug: a block of rock QUARRY_W by QUARRY_H on the hall level
 *   nearest the mason, off a corridor of the halls (`hallBlockSite`), a step ahead of routine work,
 *   one at a time; once dug it is made a stockpile of raw stone, so the stone it drops stays beside
 *   the mason and the drifts' stone below is carried there rather than to the surface by the gate;
 * - the craftdwarf's stone crafts wait (its workshop suspended) from the mason's starving until
 *   twice MASON_STONE_LOW stones are in its reach;
 * - coffins ordered of stone go to the carpenter, of wood, once the mason has waited with fewer than
 *   two stones in reach on COFFIN_WAIT_DAYS looks (the bodies weigh on the living while they wait).
 */

import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';
import { command } from './script-commands';
import { ROUTINE } from './three_years_priorities';
import { designateDig, hallBlockSite, type FortressState } from './three_years_fortress';
import { note } from './three_years_measurements';
import type { TestWorld } from './test-world';

/** Raw stone within the mason's reach below which a quarry is dug and the stone crafts wait (*unmeasured*). */
export const MASON_STONE_LOW = 10;
/** The quarry's block of rock: 20 tiles, about six stones (*unmeasured*). */
export const QUARRY_W = 5;
export const QUARRY_H = 4;
/** The quarry is dug a step ahead of routine work, as the tombs are. */
export const QUARRY_PRIORITY = ROUTINE - 1;
/** Calm looks in a row on which the mason waits for stone before a quarry is dug and the stone crafts wait (*unmeasured*). */
export const STARVED_LOOKS = 3;
/** Calm looks in a row on which the mason waits with fewer than two stones in reach before its stone coffins go to the carpenter (*unmeasured*). */
export const COFFIN_WAIT_DAYS = 2;
/** The most stones counted: enough to tell the marks apart. */
const COUNT_CAP = 60;

/** A quarry: its tiles, and its stockpile once dug (0 before, -1 when none could be made). */
export interface Quarry { readonly tiles: readonly number[]; zoneId: number }
export interface MasonStone { day: number; quarries: Quarry[]; craftsHeld: boolean; starvedLooks: number }

const KEPT = new WeakMap<FortressState, MasonStone>();

/** T-902: the script's record of the mason's stone for this fortress (its quarries, whether the crafts wait). */
export function masonStone(state: FortressState): MasonStone {
  let ms = KEPT.get(state);
  if (ms === undefined) { ms = { day: -1, quarries: [], craftsHeld: false, starvedLooks: 0 }; KEPT.set(state, ms); }
  return ms;
}

/** Units of raw stone a job at the workshop could claim now, up to COUNT_CAP: within the walker's reach of its work tile (12 § Operation 2). */
export function stoneInReach(w: TestWorld, workshopId: number): number {
  const b = w.readers.of<BuildingsReader>('14').get(workshopId);
  if (b === undefined || b.state !== 'built') return 0;
  const from = b.footprint[4] ?? b.origin;
  const type = w.game.registry.table('items').index('raw_stone');
  let units = 0;
  for (const id of w.readers.of<ItemsReader>('13').findItems({ type }, COUNT_CAP, from, 'walker')) units += w.game.world.entities.get(id, C.Item)?.count ?? 1;
  return units;
}

/** The share of a block's tiles that are stone (the rock that drops a stone when dug). */
function stoneShare(w: TestWorld, tiles: readonly number[]): number {
  const materials = w.game.registry.table<{ id: string; class: string }>('materials');
  return tiles.filter((t) => materials.byIndex(w.map.materialAt(t))?.class === 'stone').length / Math.max(1, tiles.length);
}

export function keepMasonStone(w: TestWorld, state: FortressState): void {
  const day = Math.floor(w.tick / TICKS_PER_DAY);
  const ms = masonStone(state);
  if (ms.day === day) return;
  ms.day = day;
  const buildings = w.readers.of<BuildingsReader>('14');
  const built = (id: number): boolean => id !== 0 && buildings.get(id)?.state === 'built';
  const mason = state.placedIds['mason'] ?? 0;
  if (!built(mason)) return;

  // The quarries dug are made stockpiles of raw stone; a designation lost before it was dug is asked for again.
  for (const q of ms.quarries) {
    if (q.zoneId !== 0) continue;
    if (!q.tiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
      const rock = q.tiles.filter((t) => w.map.kindAt(t) === TileKind.Wall && w.map.designationAt(t) === 0);
      if (rock.length > 0) designateDig(w, rock, QUARRY_PRIORITY);
      continue;
    }
    const free = q.tiles.filter((t) => buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('stockpile', t));
    if (free.length === 0 || !command(w, { type: 'CreateZone', zoneType: 'stockpile', tiles: free }, ['bad_zone_tiles']).ok) { q.zoneId = -1; continue; }
    q.zoneId = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastCreatedZone;
    command(w, { type: 'SetStockpileFilter', zoneId: q.zoneId, filter: { categories: ['stone/raw'] } });
  }

  // Under an alert the surface stockpile is behind the locked gate: the count is read only while calm.
  if (w.game.world.fortress.alert !== 'calm') return;
  const reach = stoneInReach(w, mason);
  // The mason waits for stone: no order of it could start, and little stone is in its reach.
  const waiting = ['missing_input', 'out_of_reach'].includes(w.game.world.entities.get(mason, C.Workshop)?.lastBlockedReason ?? '');
  ms.starvedLooks = waiting && reach < MASON_STONE_LOW ? ms.starvedLooks + 1 : 0;
  const starved = ms.starvedLooks >= STARVED_LOOKS;

  if (starved && ms.quarries.every((q) => q.zoneId !== 0)) {
    const work = buildings.get(mason)!.footprint[4] ?? buildings.get(mason)!.origin;
    const tiles = hallBlockSite(w, state, QUARRY_W, QUARRY_H, { x: w.map.xOf(work), y: w.map.yOf(work) });
    if (tiles !== null && stoneShare(w, tiles) >= 0.5) {
      ms.quarries.push({ tiles, zoneId: 0 });
      note('three_years_mason', { day: day + 1, quarry: ms.quarries.length, reach });
      designateDig(w, tiles, QUARRY_PRIORITY);
    }
  }

  const craftdwarf = state.placedIds['craftdwarf'] ?? 0;
  if (built(craftdwarf)) {
    const hold = starved || (ms.craftsHeld && reach < 2 * MASON_STONE_LOW);
    const ws = w.game.world.entities.get(craftdwarf, C.Workshop);
    if (hold !== ms.craftsHeld && ws !== undefined && ws.suspended === ms.craftsHeld) {
      command(w, { type: 'SuspendWorkshop', workshopId: craftdwarf, on: hold });
      note('three_years_mason', { day: day + 1, crafts: hold ? 'held' : 'back', reach });
      ms.craftsHeld = hold;
    }
  }

  const carpenter = state.placedIds['carpenter'] ?? 0;
  if (ms.starvedLooks >= COFFIN_WAIT_DAYS && reach < 2 && built(carpenter) && w.readers.of<WorkshopsReader>('12').isRunnable('make_coffin_wood', carpenter).runnable) {
    const recipe = w.game.registry.table('recipes').index('make_coffin_stone');
    const orders = w.readers.of<WorkshopsReader>('12').ordersOf(mason);
    let remaining = 0;
    for (let i = orders.length - 1; i >= 0; i -= 1) {
      if (orders[i]!.recipe !== recipe) continue;
      remaining += orders[i]!.remaining;
      command(w, { type: 'RemoveWorkOrder', workshopId: mason, index: i });
    }
    if (remaining > 0) note('three_years_mason', { day: day + 1, coffins: remaining, reach });
    if (remaining > 0 && command(w, { type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_coffin_wood', mode: 'once', remaining, priority: ROUTINE } }).ok) {
      const last = w.readers.of<WorkshopsReader>('12').ordersOf(carpenter).length - 1;
      if (last > 0) command(w, { type: 'ReorderWorkOrder', workshopId: carpenter, from: last, to: 0 });
    }
  }
}
