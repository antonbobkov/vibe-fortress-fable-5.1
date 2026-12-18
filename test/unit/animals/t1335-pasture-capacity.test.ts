/**
 * T-1335 (play-test 24): a pasture's "Feeds N" holds. A shared surface pasture at its stated
 * capacity, `floor(grass / GRASS_PER_GRAZER)` grazers on it, keeps every one of them from starving
 * from Spring 1 to Autumn 28, the growing seasons the allowance is for (08 § Pastures and feeding).
 * A seed whose weather starts no grass fire: a burnt meadow is ash, and ash grows no grass for a while.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import { GRASS_PER_GRAZER } from '@systems/animals/constants';
import { pastureFeed } from '@ui/pasture';
import { TestWorld } from '../../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;

describe('T-1335 a pasture at its stated capacity feeds its grazers through the growing seasons', () => {
  it(`${4 * GRASS_PER_GRAZER} grass feeds 4 goats from Spring 1 to Autumn 28 with none starving`, () => {
    const w = new TestWorld({ seed: 't1335-pasture', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 0 });
    const cols = 16;
    const n = 4 * GRASS_PER_GRAZER;
    const tiles = Array.from({ length: n }, (_, k) => w.index(20 + (k % cols), 20 + Math.floor(k / cols), z));
    // Loam, so that a grazed tile regrows (07 § Grass: soil floors only).
    const loam = w.game.registry.table<{ id: string }>('materials').index('loam');
    for (const tile of tiles) {
      w.carve(tile, TileKind.Floor, loam);
      w.map.setFlag(tile, TileFlag.Grass, true);
    }
    const zoneId = w.zone('pasture', tiles);
    const goats = Array.from({ length: 4 }, (_, k) => w.spawnTame('goat', w.index(21 + k, 21, z)));
    for (const id of goats) expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: id, zoneId }).ok).toBe(true);
    expect(pastureFeed(w.readers, zoneId)?.supported).toBe(4);
    let starving = 0;
    w.game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'AnimalStarving') starving += 1; });
    w.step(3 * DAYS_PER_SEASON * TICKS_PER_DAY - 1);
    expect([w.readers.calendar.season, w.readers.calendar.dayOfSeason]).toEqual([2, DAYS_PER_SEASON]);
    expect(starving).toBe(0);
    for (const id of goats) expect(w.readers.entities.get(id, C.Creature)).toBeDefined();
  });
});
