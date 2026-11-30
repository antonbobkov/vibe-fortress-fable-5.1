/**
 * T-847, the spawn list's creatures (`18-threats-monsters-and-raids.md` § Cavern monsters,
 * `03-terrain-and-mining.md` § Local map generation stage 10): `sunken_halls`' sleeping blind stalker
 * lies on its vault's floor, a guardian of no cavern whose home is its tile, and wakes when a dwarf
 * comes within 12; `wyrm_roost`'s wyrm sleeps in its roost, a monster of cavern three, and is the map's
 * only wyrm.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { CAVERN_3_Z_MIN } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import type { CavernMonsterInfo, ThreatsReader } from '@systems/threats';
import { TestWorld } from '../../scenarios/test-world';

function localWorld(seed: string, overrides: Partial<LocalMapSpec>): TestWorld {
  const spec: LocalMapSpec = { ...FLAT_TEST_SPEC, seed, ...overrides };
  return new TestWorld({ seed, world: 'local', spec, embark: 'none' });
}

/** The creature standing on `tile`, of `species`. */
function creatureAt(w: TestWorld, species: string, tile: TileIndex): EntityId {
  const index = w.game.registry.table('creatures').index(species);
  const entities = w.game.world.entities;
  const ids = entities.with(C.Creature, C.Position).filter((id) => {
    const p = entities.get(id, C.Position)!;
    return entities.get(id, C.Creature)!.species === index && w.index(p.x, p.y, p.z) === tile;
  });
  expect(ids).toHaveLength(1);
  return ids[0]!;
}

function infoOf(w: TestWorld, id: EntityId): CavernMonsterInfo | undefined {
  return (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo.get(id);
}

function speciesCount(w: TestWorld, species: string): number {
  const index = w.game.registry.table('creatures').index(species);
  return w.game.world.entities.with(C.Creature).filter((id) => w.game.world.entities.get(id, C.Creature)!.species === index).length;
}

describe('T-847 the sunken halls\' sleeping blind stalker', () => {
  const w = localWorld('t847-halls', { biome: 'temperate_hills', traits: ['sunken_halls'], relief: 1 });
  const entry = w.game.local!.spawns.find((s) => s.kind === 'creature' && s.source === 'sunken_halls')!;
  const map = w.map;
  // 03 stage 10: the stalker lies one row south of the vault's middle; the vault's middle is four
  // tiles east of the stair's foot, the stair at the corridor's end ten east of the entrance, and
  // the hall two levels above the vault, two below the surface.
  const vx = map.xOf(entry.tile);
  const vy = map.yOf(entry.tile) - 1;
  const vaultZ = map.zOf(entry.tile);
  const ax = vx - 14;
  const hallZ = vaultZ + 2;

  it('lies asleep on its vault\'s floor, a guardian of no cavern whose home is its tile', () => {
    expect(entry).toMatchObject({ type: 'blind_stalker', asleep: true });
    expect(map.kindAt(entry.tile)).toBe(TileKind.Floor);
    const stalker = creatureAt(w, 'blind_stalker', entry.tile);
    const H = w.game.world.entities.get(stalker, C.Hostile)!;
    expect(H).toMatchObject({ role: 'cavern_monster', behaviorState: 'asleep', home: entry.tile, stealthed: true });
    expect(w.game.world.entities.get(stalker, C.Creature)!.faction).toBe('hostile:cavern');
    expect(infoOf(w, stalker)).toMatchObject({ tier: 0, lairTile: entry.tile });
    // No cavern counts it.
    const threats = w.readers.of<ThreatsReader>('18');
    for (const n of [1, 2, 3]) expect(threats.cavernMonsters(n)).not.toContain(stalker);
    // Through a save it is the same sleeping guardian.
    const loaded = new TestWorld({ seed: 't847-halls', world: 'empty', embark: 'none' });
    loaded.replaceGame(roundTrip(w.game).game);
    expect(loaded.game.world.entities.get(stalker, C.Hostile)).toMatchObject({ behaviorState: 'asleep', home: entry.tile });
    expect(infoOf(loaded, stalker)).toMatchObject({ tier: 0, lairTile: entry.tile });
  });

  it('sleeps on while a dwarf stays 13 tiles away, wakes when one comes within 12, and keeps to its sealed vault', () => {
    const stalker = creatureAt(w, 'blind_stalker', entry.tile);
    // The halls' entrance on the surface, 14 tiles west of the stalker.
    const far = map.index(ax, vy, hallZ + 2);
    expect(map.kindAt(far)).toBe(TileKind.StairsDown);
    const first = w.spawnDwarf({ at: far });
    w.step(1);
    expect(w.game.world.entities.get(stalker, C.Hostile)!.behaviorState).toBe('asleep');
    w.game.world.entities.destroy(first);
    // In the corridor, 11 tiles west of it and two levels up: within 12, through the rock.
    const near = map.index(ax + 3, vy, hallZ);
    expect(map.kindAt(near)).toBe(TileKind.Floor);
    w.spawnDwarf({ at: near });
    w.step(1);
    expect(w.game.world.entities.get(stalker, C.Hostile)!.behaviorState).not.toBe('asleep');
    // The vault is sealed: it cannot walk to the dwarf, so it keeps its tile.
    w.step(50);
    const p = w.game.world.entities.get(stalker, C.Position)!;
    expect(w.index(p.x, p.y, p.z)).toBe(entry.tile);
    expect(w.game.world.entities.get(stalker, C.Hostile)!.behaviorState).toBe('wander');
  });
});

describe('T-847 the wyrm roost\'s wyrm', () => {
  it('sleeps in its roost, a monster of cavern three, the map\'s only wyrm', () => {
    const w = localWorld('t847-roost', { wealth: 3, traits: ['wyrm_roost'] });
    const entry = w.game.local!.spawns.find((s) => s.kind === 'creature' && s.source === 'wyrm_roost')!;
    expect(entry).toMatchObject({ type: 'magma_wyrm', asleep: true });
    expect(w.map.zOf(entry.tile)).toBe(CAVERN_3_Z_MIN);
    const wyrm = creatureAt(w, 'magma_wyrm', entry.tile);
    expect(speciesCount(w, 'magma_wyrm')).toBe(1);
    const H = w.game.world.entities.get(wyrm, C.Hostile)!;
    expect(H.behaviorState).toBe('asleep');
    expect(H.home).toBeUndefined();
    expect(infoOf(w, wyrm)).toMatchObject({ tier: 3, lairTile: entry.tile });
    expect(w.readers.of<ThreatsReader>('18').cavernMonsters(3)).toContain(wyrm);
  });

  it('a map without the trait has no creature in its spawn list and no wyrm', () => {
    const w = localWorld('t847-roost', { wealth: 3, traits: [] });
    expect(w.game.local!.spawns.filter((s) => s.kind === 'creature')).toEqual([]);
    expect(speciesCount(w, 'magma_wyrm')).toBe(0);
  });
});
