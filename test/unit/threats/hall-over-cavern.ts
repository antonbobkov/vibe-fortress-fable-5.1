/** A hall over cavern one with a stair down at each end of it, for 18 § Cavern monsters, Keep out. */
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { CAVERN_BANDS } from '@systems/terrain/api';
import type { CavernMonsterInfo } from '@systems/threats/caverns';
import { TestWorld } from '../../scenarios/test-world';
import { cavernRoom } from '../terrain/cavern-room';

export const G = CAVERN_BANDS[1]![0] - 1;
export const TOP = G + 9;

/** Cavern one, columns 12 to 58, with a stair up at each end to the hall over it, where the hearth stands. */
export function hallOverCavern() {
  const w = new TestWorld({ seed: 't1810', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
  const ground = cavernRoom(w, 1, 12, 58, 10, 14);
  for (const x of [11, 59]) {
    w.carve(w.index(x, 12, G), TileKind.StairsUp);
    for (let z = G + 1; z < TOP; z += 1) w.carve(w.index(x, 12, z), TileKind.StairsUpDown);
    w.carve(w.index(x, 12, TOP), TileKind.StairsDown);
  }
  w.digRoom(4, 10, TOP, 7, 5);
  w.digRoom(12, 11, TOP, 47, 3);
  // Beyond the cavern: a gallery dug from its south side.
  w.digRoom(48, 15, G, 2, 4);
  w.digRoom(30, 15, G, 2, 4);
  for (const t of ground) w.discover(t);
  for (let y = 10; y <= 14; y += 1) for (let x = 4; x <= 58; x += 1) w.discover(w.index(x, y, TOP));
  for (let y = 15; y <= 18; y += 1) for (let x = 48; x <= 51; x += 1) w.discover(w.index(x, y, G));
  w.build('hearth', w.index(5, 11, TOP), 'granite');
  w.step(1);
  const info = (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo;
  for (const id of [...info.keys()]) { w.game.world.entities.destroy(id); info.delete(id); }
  (w.game.world.scheduler.byId('03') as unknown as { core: { cavernBreached: boolean[] } }).core.cavernBreached[0] = true;
  const beast = (x: number): EntityId => {
    const at = w.index(x, 12, G);
    const id = w.spawnCreature('cave_crawler', at, 'hostile:cavern');
    w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'lair', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    info.set(id, { tier: 1, species: 'cave_crawler', lairTile: at, noTargetTicks: 0 });
    return id;
  };
  return { w, beast };
}
