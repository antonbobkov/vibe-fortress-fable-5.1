/**
 * T-849, the proximity wake (`18-threats-monsters-and-raids.md` § Cavern monsters): only a creature of
 * the spawn list (`wakesNear`: the roost's wyrm, the halls' stalker) wakes when a dwarf comes within
 * `MONSTER_WAKE_RADIUS`; a cavern's own sleepers wake by its breach or a blast. A cavern monster that
 * wakes before its cavern is breached makes no line then, and the breach announces it.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { CAVERN_1_Z_MAX } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CavernMonsterInfo } from '@systems/threats';
import { MONSTER_WAKE_RADIUS } from '@systems/threats/constants';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
/** A level of cavern 1's band, ten levels of rock under the surface. */
const CZ = CAVERN_1_Z_MAX - 1;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function monsterInfo(w: TestWorld): Map<EntityId, CavernMonsterInfo> {
  return (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo;
}

/** A sleeping monster of cavern `tier` (or a guardian of none, tier 0) on `tile`, known to 18. */
function sleeper(w: TestWorld, species: string, tile: TileIndex, tier: number, extra: { wakesNear?: boolean; home?: TileIndex } = {}): EntityId {
  const id = w.spawnCreature(species, tile, 'hostile:cavern');
  w.game.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false,
    breakingDoorId: 0, breakingSince: 0, ...extra,
  });
  monsterInfo(w).set(id, { tier, species, lairTile: tile, noTargetTicks: 0 });
  return id;
}

function state(w: TestWorld, id: EntityId): string | undefined {
  return w.game.world.entities.get(id, C.Hostile)?.behaviorState;
}

/** A sealed pocket of cavern 1's floor, x 10 … 10 + `length` - 1 on row 20. */
function pocket(w: TestWorld, length = 5): TileIndex[] {
  const tiles: TileIndex[] = [];
  for (let x = 10; x < 10 + length; x += 1) {
    const i = w.index(x, 20, CZ);
    w.carve(i, TileKind.Floor);
    tiles.push(i);
  }
  return tiles;
}

describe('T-849 a cavern\'s sleepers wake by its breach, not by a dwarf near', () => {
  it('a sleeper with a dwarf 11 tiles off through the rock sleeps on, and the breach announces it', () => {
    const w = world('t849-breach');
    const floor = pocket(w, 31);
    const crawler = sleeper(w, 'cave_crawler', floor[0]!, 1);
    // On the surface, 11 east and 11 up, through ten levels of rock: within `MONSTER_WAKE_RADIUS`.
    const miner = w.spawnDwarf({ at: w.index(21, 20, Z) });
    expect(Math.max(11, Z - CZ)).toBeLessThanOrEqual(MONSTER_WAKE_RADIUS);
    w.step(5);
    expect(state(w, crawler)).toBe('asleep');
    expect(w.events('MonsterSpawned')).toHaveLength(0);

    // The cavern is breached: the miner stands in it, 30 tiles off, and the crawler wakes with its line.
    w.game.world.entities.destroy(miner);
    w.spawnDwarf({ at: floor[30]! });
    w.step(1);
    expect(state(w, crawler)).toBe('asleep');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: floor[30]! });
    w.step(2);
    expect(state(w, crawler)).not.toBe('asleep');
    const events = w.events('MonsterSpawned');
    expect(events.map((e) => e['id'])).toEqual([crawler]);
    const said = log.announce(events[0]!, w.readers, w.tick);
    expect(lineText(said!.line, strings)).toBe('A cave crawler has appeared in cavern 1.');
  });

  it('a creature of the spawn list in an unbreached cavern wakes when a dwarf comes near, unheard, and its cavern\'s breach announces it once', () => {
    const w = world('t849-roost');
    const floor = pocket(w, 31);
    const wyrm = sleeper(w, 'magma_wyrm', floor[1]!, 1, { wakesNear: true });
    const crawler = sleeper(w, 'cave_crawler', floor[0]!, 1);
    w.spawnDwarf({ at: w.index(22, 20, Z) });
    w.step(2);
    expect(state(w, wyrm)).not.toBe('asleep');
    expect(w.game.world.entities.get(wyrm, C.Hostile)!.unheralded).toBe(true);
    expect(state(w, crawler)).toBe('asleep');
    expect(w.events('MonsterSpawned')).toHaveLength(0);
    // It is unheralded through a save.
    const loaded = new TestWorld({ seed: 't849-roost', world: 'empty', embark: 'none' });
    loaded.replaceGame(roundTrip(w.game).game);
    expect(loaded.game.world.entities.get(wyrm, C.Hostile)!.unheralded).toBe(true);

    // The cavern is breached: the miner stands in it, 29 tiles from the wyrm.
    loaded.spawnDwarf({ at: floor[30]! });
    loaded.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: floor[30]! });
    loaded.step(2);
    expect(loaded.events('MonsterSpawned').map((e) => e['id']).sort((a, b) => Number(a) - Number(b)))
      .toEqual([wyrm, crawler].sort((a, b) => a - b));
    expect(loaded.game.world.entities.get(wyrm, C.Hostile)!.unheralded).toBeUndefined();
    loaded.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: floor[4]! });
    loaded.step(2);
    expect(loaded.events('MonsterSpawned')).toHaveLength(2);
  });

  it('a blast before the breach wakes a cavern\'s sleepers unheard, and the breach announces them', () => {
    const w = world('t849-blast');
    const floor = pocket(w, 31);
    const crawler = sleeper(w, 'cave_crawler', floor[0]!, 1);
    w.game.world.emit({ type: 'Blasted', tile: w.index(15, 20, CZ), tiles: [], kegs: 0, cause: 'test', byId: 0 });
    w.step(2);
    expect(state(w, crawler)).not.toBe('asleep');
    expect(w.events('MonsterSpawned')).toHaveLength(0);
    // The cavern is breached: the miner stands in it, 30 tiles from the crawler.
    w.spawnDwarf({ at: floor[30]! });
    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: floor[30]! });
    w.step(2);
    expect(w.events('MonsterSpawned').map((e) => e['id'])).toEqual([crawler]);
  });

  it('a guardian wakes when a dwarf comes near, with no line; an older save\'s sleeping guardian still does', () => {
    const w = world('t849-guardian');
    const floor = pocket(w);
    const stalker = sleeper(w, 'blind_stalker', floor[2]!, 0, { home: floor[2]! });
    // An older save's: no `wakesNear` on it.
    expect(w.game.world.entities.get(stalker, C.Hostile)!.wakesNear).toBeUndefined();
    const loaded = new TestWorld({ seed: 't849-guardian', world: 'empty', embark: 'none' });
    loaded.replaceGame(roundTrip(w.game).game);
    expect(loaded.game.world.entities.get(stalker, C.Hostile)!.wakesNear).toBe(true);
    loaded.spawnDwarf({ at: loaded.index(23, 20, Z) });
    loaded.step(2);
    expect(state(loaded, stalker)).not.toBe('asleep');
    expect(loaded.game.world.entities.get(stalker, C.Hostile)!.unheralded).toBeUndefined();
    expect(loaded.events('MonsterSpawned')).toHaveLength(0);
  });
});
