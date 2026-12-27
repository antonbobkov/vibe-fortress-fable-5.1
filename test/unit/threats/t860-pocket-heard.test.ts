/**
 * T-860, a sealed pocket's monsters (`18-threats-monsters-and-raids.md` § Cavern monsters): a cavern
 * monster whose `MonsterSpawned` came while it could not walk to the fortress (a pocket of its cavern
 * sealed by rock) is `unheralded`, and is announced once, when a changed tile first lets it walk there.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { CAVERN_1_Z_MAX } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CavernMonsterInfo } from '@systems/threats';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A level of cavern 1's band. */
const CZ = CAVERN_1_Z_MAX - 1;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function monsterInfo(w: TestWorld): Map<EntityId, CavernMonsterInfo> {
  return (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo;
}

function sleeper(w: TestWorld, species: string, tile: TileIndex): EntityId {
  const id = w.spawnCreature(species, tile, 'hostile:cavern');
  w.game.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false,
    breakingDoorId: 0, breakingSince: 0,
  });
  monsterInfo(w).set(id, { tier: 1, species, lairTile: tile, noTargetTicks: 0 });
  return id;
}

/**
 * Cavern 1's floor on row 20: the open cavern x 10 … 40, one tile of rock at x 41, and a sealed
 * pocket x 42 … 44 beyond it. Returns the rock tile that joins them.
 */
function cavern(w: TestWorld): { open: TileIndex[]; pocket: TileIndex[]; seam: TileIndex } {
  const open: TileIndex[] = [];
  const pocket: TileIndex[] = [];
  for (let x = 10; x <= 40; x += 1) { const i = w.index(x, 20, CZ); w.carve(i, TileKind.Floor); open.push(i); }
  for (let x = 42; x <= 44; x += 1) { const i = w.index(x, 20, CZ); w.carve(i, TileKind.Floor); pocket.push(i); }
  return { open, pocket, seam: w.index(41, 20, CZ) };
}

function ids(w: TestWorld): EntityId[] {
  return w.events('MonsterSpawned').map((e) => Number(e['id']));
}

describe('T-860 a sealed pocket\'s monsters are heard when the pocket is opened', () => {
  it('a sleeper in a sealed pocket makes no line at the breach, and one when a dug tile joins its pocket to the fortress', () => {
    const w = world('t860-pocket');
    const { open, pocket, seam } = cavern(w);
    const sealed = sleeper(w, 'cave_crawler', pocket[1]!);
    const inOpen = sleeper(w, 'cave_crawler', open[0]!);
    // The miner who breached it stands in the cavern's open region, 30 tiles from the open crawler.
    w.spawnDwarf({ at: open[30]! });
    w.step(1);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);

    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: open[30]! });
    w.step(2);
    expect(ids(w).sort((a, b) => a - b)).toEqual([sealed, inOpen].sort((a, b) => a - b));
    const lines = w.events('MonsterSpawned').map((e) => log.announce(e, w.readers, w.tick));
    // One line, for the crawler in the open region; the sealed one's is dropped.
    expect(lines.filter((l) => l !== null)).toHaveLength(1);
    expect(log.announce(w.events('MonsterSpawned').find((e) => e['id'] === sealed)!, w.readers, w.tick)).toBeNull();
    expect(w.game.world.entities.get(sealed, C.Hostile)!.unheralded).toBe(true);
    expect(w.game.world.entities.get(inOpen, C.Hostile)!.unheralded).toBeUndefined();

    // A change elsewhere does not open the pocket: no line.
    w.game.world.emit({ type: 'TilesChanged', tiles: [open[0]!] });
    w.step(2);
    expect(ids(w)).toHaveLength(2);

    // It stays unheralded through a save.
    const loaded = new TestWorld({ seed: 't860-pocket', world: 'empty', embark: 'none' });
    loaded.replaceGame(roundTrip(w.game).game);
    expect(loaded.game.world.entities.get(sealed, C.Hostile)!.unheralded).toBe(true);

    // The seam is dug: the pocket joins the fortress, and the sealed crawler is heard, once.
    loaded.carve(seam, TileKind.Floor);
    loaded.game.world.emit({ type: 'TilesChanged', tiles: [seam] });
    loaded.step(2);
    const after = loaded.events('MonsterSpawned');
    expect(after.map((e) => Number(e['id']))).toEqual([sealed]);
    const later = new AnnouncementLog(strings, loaded.game.registry);
    later.register(loaded.game.world.registrations.announcements);
    const said = later.announce(after[0]!, loaded.readers, loaded.tick);
    expect(lineText(said!.line, strings)).toContain('Something can now walk in from cavern 1: a cave crawler. The way is open at (41,20,z21).');
    expect(loaded.game.world.entities.get(sealed, C.Hostile)!.unheralded).toBeUndefined();

    loaded.game.world.emit({ type: 'TilesChanged', tiles: [seam] });
    loaded.step(2);
    expect(loaded.events('MonsterSpawned')).toHaveLength(1);
  });

  it('a monster woken unheard before the breach, in a pocket the breach does not open, waits for the pocket', () => {
    const w = world('t860-blast');
    const { open, pocket, seam } = cavern(w);
    const sealed = sleeper(w, 'cave_crawler', pocket[0]!);
    w.game.world.emit({ type: 'Blasted', tile: pocket[0]!, tiles: [], kegs: 0, cause: 'test', byId: 0 });
    w.step(2);
    expect(w.game.world.entities.get(sealed, C.Hostile)!.unheralded).toBe(true);
    w.spawnDwarf({ at: open[30]! });
    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: open[30]! });
    w.step(2);
    expect(w.game.world.entities.get(sealed, C.Hostile)!.unheralded).toBe(true);
    const before = w.events('MonsterSpawned').length;

    w.carve(seam, TileKind.Floor);
    w.game.world.emit({ type: 'TilesChanged', tiles: [seam] });
    w.step(2);
    expect(w.events('MonsterSpawned').slice(before).map((e) => Number(e['id']))).toEqual([sealed]);
    expect(w.game.world.entities.get(sealed, C.Hostile)!.unheralded).toBeUndefined();
  });
});
