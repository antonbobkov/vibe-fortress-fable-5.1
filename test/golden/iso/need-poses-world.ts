/**
 * T-1180: a flat world round a built hearth with a dwarf at each need pose the graphical map draws
 * (23 § Graphical mode › Creatures › Need poses), its errand staged on its `Brain` (the world is not
 * ticked after, so nothing changes them): two warming their hands at the hearth (`comfort`), one
 * sheltering by it (`retreat`), one on a chair by the fire with no table (`comfort`, seated), two
 * talking to each other (`social`), one drinking and one eating where they stand (`thirst`,
 * `hunger`), and one on a `comfort` errand far from the fire (idle). Shared by the poses' unit test
 * (`t1180-need-poses.test.ts`) and their golden scene (`creatures-needs`).
 */

import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { type Brain, C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

export const Z = FLAT_TEST_SURFACE_Z;
const EVENING = 19 * TICKS_PER_HOUR;

/** Who stands where, at what. */
export interface Needs {
  readonly w: TestWorld;
  readonly hearth: TileIndex;
  readonly warmer: EntityId;
  readonly warmer2: EntityId;
  readonly huddler: EntityId;
  readonly sitter: EntityId;
  readonly chair: TileIndex;
  readonly talker: EntityId;
  readonly talker2: EntityId;
  readonly drinker: EntityId;
  readonly eater: EntityId;
  readonly far: EntityId;
}

/** The camera's centre for the scene. */
export const NEEDS_CENTRE: readonly [number, number, number] = [20, 14, Z];

/** Stage an errand on a dwarf's brain: `behavior` with `activity`, its errand's tile where it stands. */
export function stage(w: TestWorld, id: EntityId, behavior: Brain['behavior'], activity: string, target?: TileIndex): void {
  const entities = w.game.world.entities;
  const b = entities.get(id, C.Brain) as Brain;
  const p = entities.get(id, C.Position);
  const at = target ?? w.index(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0);
  entities.add(id, C.Brain, { ...b, behavior, activity, targetTile: at });
}

/** The world, every dwarf placed and staged; not ticked after the staging. */
export function needsWorld(seed: string): Needs {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: EVENING });
  const at = (x: number, y: number): TileIndex => w.index(x, y, Z);
  const hearth = at(20, 14);
  w.build('hearth', hearth, 'granite');
  const chair = at(20, 16);
  w.build('chair', chair, 'oak');
  const dwarf = (x: number, y: number, name: string): EntityId => w.spawnDwarf({ at: at(x, y), name });
  const warmer = dwarf(18, 14, 'Thurid Emberhand');
  const warmer2 = dwarf(21, 12, 'Ulfhild Coalbrow');
  const huddler = dwarf(22, 15, 'Ottar Shiverbeard');
  const sitter = dwarf(20, 16, 'Gefjun Hearthsit');
  const talker = dwarf(16, 12, 'Revna Chatterbeard');
  const talker2 = dwarf(17, 12, 'Hrolf Longtale');
  const drinker = dwarf(23, 13, 'Sigrid Alemug');
  const eater = dwarf(17, 16, 'Brand Crustbiter');
  const far = dwarf(24, 18, 'Asa Farhall');
  w.pathing.connectivity.rebuildDirty();
  w.step(1);
  stage(w, warmer, 'need', 'comfort');
  stage(w, warmer2, 'need', 'comfort');
  stage(w, huddler, 'retreat', 'Retreating');
  stage(w, sitter, 'need', 'comfort');
  stage(w, talker, 'need', 'social');
  stage(w, talker2, 'need', 'social');
  stage(w, drinker, 'need', 'thirst');
  stage(w, eater, 'need', 'hunger');
  stage(w, far, 'need', 'comfort');
  return { w, hearth, warmer, warmer2, huddler, sitter, chair, talker, talker2, drinker, eater, far };
}
