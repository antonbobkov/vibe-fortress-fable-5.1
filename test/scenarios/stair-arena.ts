/**
 * T-1836: a squad in the hall and a sprung Gloam ambush on the stair above it, on a stepped `flat-test` map: the crowded stair
 * of the bot halls' gatehouses. A shaft of up/down stairs `DEPTH` levels deep, its foot in one of three landings:
 *
 * - `cross`: four ways out with solid corners, as under the script's gatehouse;
 * - `passage`: a corridor that runs past the foot, two ways out;
 * - `room`: the foot in the middle of a hall, eight tiles round it.
 *
 * The squad stands ten tiles east of the foot; the ambush comes down from two levels under the surface. `kill`: the squad is
 * sent after every goblin, the nearest first, as the script sends it; `post`: its station is at the stair's head.
 */
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { calculateGearTier, calculatePartyComposition, spawnHostileMember } from '@systems/threats';
import { MORALE_START } from '@systems/threats/constants';
import { TestWorld } from './test-world';
import { fieldSquad, standing, type ArenaSquad } from './wild-squad-arena';

export type Landing = 'cross' | 'passage' | 'room';
export type StairOrder = 'kill' | 'post';

const TOP = FLAT_TEST_SURFACE_Z;
export const DEPTH = 6;
export const FOOT = { x: 40, y: 60, z: TOP - DEPTH };

export function digStair(w: TestWorld, landing: Landing): void {
  const { x, y, z } = FOOT;
  if (landing === 'room') w.digRoom(x - 4, y - 4, z, 9, 9);
  else {
    w.digRoom(x - 4, y, z, 9, 1);
    if (landing === 'cross') { w.digRoom(x, y - 2, z, 1, 5); w.digRoom(x - 2, y - 2, z, 5, 1); w.digRoom(x - 2, y + 2, z, 5, 1); w.digRoom(x - 2, y - 2, z, 1, 5); w.digRoom(x + 2, y - 2, z, 1, 5); }
  }
  w.digRoom(x + 5, y - 3, z, 12, 7);
  for (let k = 0; k <= DEPTH; k += 1) w.carve(w.index(x, y, z + k), k === 0 ? TileKind.StairsUp : k === DEPTH ? TileKind.StairsDown : TileKind.StairsUpDown);
  for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 16; dx += 1) w.discover(w.index(x + dx, y + dy, z));
}

export interface StairResult {
  readonly squad: ArenaSquad; readonly landing: Landing; readonly order: StairOrder; readonly size: number; readonly peril: number; readonly seed: number;
  readonly outcome: 'won' | 'lost' | 'timeout'; readonly ticks: number; readonly fighters: number;
  /** Fighters and goblins dead a day after the fight. */
  readonly dead: number; readonly killed: number;
  /** Whether the squad held the stair's end, and whether a fighter stood on a stair above the foot with a goblin on his tile. */
  readonly held: boolean; readonly onStair: number;
}

export function stairTrial(squad: ArenaSquad, landing: Landing, order: StairOrder, size: number, peril: number, seed: number, log?: (line: string) => void): StairResult {
  const w = new TestWorld({ seed: `t1836-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  digStair(w, landing);
  const { soldiers, casters, marks, guard, bolts } = fieldSquad(w, squad, FOOT.x + 10, FOOT.y, FOOT.z);
  const fighters = [...soldiers, ...casters, ...marks];
  const partyId = ent.create('party');
  const party: Party = {
    civ: 'gloam', purpose: 'ambush', members: [], leaderId: 0, state: 'engage', goalTile: w.index(FOOT.x + 10, FOOT.y, FOOT.z), goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size, morale: MORALE_START['ambush']!, ambushSprung: true,
  };
  ent.add(partyId, C.Party, party);
  const rng = w.game.world.rngFor('18');
  const foes: EntityId[] = [];
  calculatePartyComposition('ambush', size, 0, peril).forEach((m, k) => {
    const id = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, m.species, m.role, w.index(FOOT.x, FOOT.y, TOP - 2 + Math.min(2, k >> 2)), calculateGearTier(peril, 'ambush', false), false);
    if (id !== 0) foes.push(id);
  });
  w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
  for (const squadId of [guard, bolts].filter((id) => id !== 0)) {
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'pursue' });
    if (order === 'kill') for (const targetId of foes) w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } });
    else w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'station', tile: w.index(FOOT.x, FOOT.y + 1, TOP) } });
  }
  let outcome: StairResult['outcome'] = 'timeout';
  let ticks = 2 * TICKS_PER_DAY;
  let held = false;
  let onStair = 0;
  const at = (id: EntityId): number => (ent.alive(id) && ent.has(id, C.Position) ? w.movement.tileOf(id) : -1);
  for (let t = 1; t <= 2 * TICKS_PER_DAY; t += 1) {
    w.step(1);
    if (ent.get(guard, C.Squad)?.stairEnd !== undefined) held = true;
    const theirs = new Set(foes.map(at));
    if (fighters.some((id) => theirs.has(at(id)) && w.map.zOf(at(id)) > FOOT.z)) onStair += 1;
    if (log !== undefined && t % 20 === 0) {
      const say = (id: EntityId): string => { const i = at(id); return i < 0 ? 'dead' : `${w.map.xOf(i) - FOOT.x},${w.map.yOf(i) - FOOT.y},${w.map.zOf(i) - FOOT.z}${standing(w, id) ? '' : 'U'}`; };
      log(`${t} S ${fighters.map(say).join(' ')} F ${foes.map(say).join(' ')} ${ent.get(partyId, C.Party)?.state ?? 'gone'} ${JSON.stringify(ent.get(guard, C.Squad)?.stairEnd ?? null)}`);
    }
    const state = ent.get(partyId, C.Party)?.state ?? 'gone';
    if (fighters.every((id) => !standing(w, id))) { outcome = 'lost'; ticks = t; break; }
    if (state === 'retreat' || state === 'gone') { outcome = 'won'; ticks = t; break; }
  }
  w.step(TICKS_PER_DAY);
  return { squad, landing, order, size, peril, seed, outcome, ticks, fighters: fighters.length, dead: fighters.filter((id) => !ent.alive(id)).length, killed: foes.filter((id) => !ent.alive(id)).length, held, onStair };
}
