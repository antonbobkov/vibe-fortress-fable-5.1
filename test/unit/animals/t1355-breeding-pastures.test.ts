/**
 * T-1355: grazers breed only to what the pastures feed (08 § Breeding). The food probe's herd grew to 11
 * on a pasture that fed 4, because the breeding cap (12 a species) knew nothing of the pastures; the
 * Animals panel's line only said so. Now no grazer is conceived while the fortress's tame grazers, young
 * included, with the young they carry, are as many as every pasture feeds; a litter is cut to the room
 * left, but never below the one young its pregnancy counted; a fortress with no pasture breeds no grazer.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import { TestWorld } from '../../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** A pasture of `n` grass tiles in rows of 16 from (x, y). */
function pasture(w: TestWorld, x: number, y: number, n: number): EntityId {
  const tiles = Array.from({ length: n }, (_, k) => w.index(x + (k % 16), y + Math.floor(k / 16), z));
  for (const tile of tiles) w.map.setFlag(tile, TileFlag.Grass, true);
  return w.zone('pasture', tiles);
}

/** Goats beside (x, 4), on pasture `zoneId` (none with 0). */
function goats(w: TestWorld, sexes: readonly (0 | 1)[], zoneId: EntityId, species = 'goat', x = 4): EntityId[] {
  return sexes.map((sex, k) => {
    const id = w.spawnTame(species, w.index(x + k, 4, z), { sex });
    if (zoneId !== 0) expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: id, zoneId }).ok).toBe(true);
    return id;
  });
}

const alive = (w: TestWorld, ids: readonly EntityId[]): number => ids.filter((id) => w.game.world.entities.alive(id)).length;

const pregnant = (w: TestWorld, ids: readonly EntityId[]): number => ids.filter((id) => (w.game.world.entities.get(id, C.Tame)?.pregnantUntil ?? 0) > 0).length;

describe('T-1355 grazers breed only to what the pastures feed', () => {
  it('a pasture that feeds 3 and a ewe and a buck: she conceives, and the room is counted', () => {
    const w = world('t1355-room');
    const herd = goats(w, [0, 1], pasture(w, 2, 2, 192));
    expect(w.readers.of<AnimalsReader>('08').pastureRoom()).toEqual({ fed: 3, grazers: 2, carried: 0 });
    w.until(() => pregnant(w, herd) > 0, 120 * TICKS_PER_DAY);
    expect(w.readers.of<AnimalsReader>('08').pastureRoom()).toEqual({ fed: 3, grazers: 2, carried: 1 });
  });

  it('the same pasture with a sheep beside them: the three fill it, and no goat conceives in 120 days', () => {
    const w = world('t1355-room');
    const zoneId = pasture(w, 2, 2, 192);
    const herd = goats(w, [0, 1], zoneId);
    goats(w, [0], zoneId, 'sheep', 8);
    w.step(120 * TICKS_PER_DAY);
    expect(alive(w, herd)).toBe(2);
    expect(pregnant(w, herd)).toBe(0);
    expect(w.events('AnimalBorn')).toHaveLength(0);
  });

  it('no pasture, though grass all about: no goat conceives in 120 days', () => {
    const w = world('t1355-none');
    for (let y = 2; y < 14; y += 1) for (let x = 2; x < 18; x += 1) w.map.setFlag(w.index(x, y, z), TileFlag.Grass, true);
    const herd = goats(w, [0, 1], 0);
    w.step(120 * TICKS_PER_DAY);
    expect(alive(w, herd)).toBe(2);
    expect(pregnant(w, herd)).toBe(0);
  });

  it('four goats due on a pasture that feeds 2: one kid each, never a second', () => {
    const w = world('t1355-litter');
    const herd = goats(w, [0, 0, 0, 0, 1], pasture(w, 2, 2, 128));
    for (const id of herd.slice(0, 4)) {
      const t = w.game.world.entities.get(id, C.Tame)!;
      w.game.world.entities.add(id, C.Tame, { ...t, pregnantUntil: w.tick + TICKS_PER_DAY / 2 });
    }
    w.step(2 * TICKS_PER_DAY);
    expect(w.events('AnimalBorn')).toHaveLength(4);
  });
});
