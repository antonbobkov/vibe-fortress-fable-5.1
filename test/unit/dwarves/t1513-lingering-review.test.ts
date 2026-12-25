import { describe, expect, it } from 'vitest';
import { C, type Lingering } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { WeatherReader } from '@systems/weather';
import { TestWorld } from '../../scenarios/test-world';

/** Code review of the unquiet dead: what a lingerer must not do to the map, and which of two ends is told. */
const Z = 32;
const lingerers = (w: TestWorld): EntityId[] => w.readers.of<DwarvesReader>('10').lingerers() as EntityId[];
function kill(w: TestWorld, id: EntityId): EntityId {
  const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === id), 60);
  return w.events('CorpseCreated').find((e) => e['creatureId'] === id)!['id'] as EntityId;
}
function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
}
const daylight = (w: TestWorld): readonly [number, number] => w.readers.of<WeatherReader>('06').daylightHours();

/** A dwarf dead with its body lost, who lingers at the next sunset. */
function lost(w: TestWorld, x: number, y: number, z: number): EntityId {
  const dead = w.spawnDwarf({ at: w.index(x, y, z), name: 'Orm Ashbrow' });
  w.step(2);
  w.game.world.services.items?.destroy(kill(w, dead), 'burned');
  return dead;
}

describe('review: the lingering', () => {
  it('a haunt walled up does not stand its dead in ground no one has seen, nor show it', () => {
    const w = new TestWorld({ seed: 'review-unseen', world: 'flat-test', embark: 'none' });
    // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
    w.spawnDwarf({ at: w.index(4, 4, Z) });
    w.spawnDwarf({ at: w.index(5, 4, Z) });
    const z = Z - 6;
    const at = w.index(30, 30, z);
    w.carve(at, TileKind.Floor);
    const pocket = w.index(32, 30, z);
    lost(w, 30, 30, z);
    w.carve(at, TileKind.Wall);
    w.carve(pocket, TileKind.Floor);
    const { map } = w.game;
    map.setFlag(pocket, TileFlag.Discovered, false);
    map.setFlag(w.index(33, 30, z), TileFlag.Discovered, false);
    toHour(w, daylight(w)[1]);
    w.step(3);
    expect(lingerers(w)).toHaveLength(1);
    expect(w.game.world.entities.get(lingerers(w)[0]!, C.Position)).toBeUndefined();
    expect(map.hasFlag(pocket, TileFlag.Discovered)).toBe(false);
  }, 60_000);

  it('discovers nothing round where it stands', () => {
    const w = new TestWorld({ seed: 'review-shows', world: 'flat-test', embark: 'none' });
    // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
    w.spawnDwarf({ at: w.index(4, 4, Z) });
    w.spawnDwarf({ at: w.index(5, 4, Z) });
    lost(w, 30, 30, Z);
    const beside = w.index(31, 30, Z);
    w.game.map.setFlag(beside, TileFlag.Discovered, false);
    toHour(w, daylight(w)[1]);
    w.step(3);
    expect(w.game.world.entities.get(lingerers(w)[0]!, C.Position)).toMatchObject({ x: 30, y: 30 });
    expect(w.game.map.hasFlag(beside, TileFlag.Discovered)).toBe(false);
  }, 60_000);

  it('a wish granted stays the reason it goes, though a grave is dug the same day', () => {
    const w = new TestWorld({ seed: 'review-wish', world: 'flat-test', embark: 'none' });
    // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
    w.spawnDwarf({ at: w.index(4, 4, Z) });
    w.spawnDwarf({ at: w.index(5, 4, Z) });
    const dead = lost(w, 30, 30, Z);
    toHour(w, daylight(w)[1]);
    w.step(3);
    const id = lingerers(w)[0]!;
    const e = w.game.world.entities;
    e.add(id, C.Lingering, { ...(e.get(id, C.Lingering) as Lingering), atRest: 'wish', granted: 'gloam_warrior' });
    w.game.world.emit({ type: 'Buried', dwarfId: dead, name: 'Orm Ashbrow', coffinId: 0, tombTier: 'none' });
    w.step(2);
    toHour(w, daylight(w)[0]);
    w.step(2);
    expect(w.events('LaidToRest')).toHaveLength(1);
    expect(w.events('LaidToRest')[0]).toMatchObject({ by: 'wish', what: 'gloam_warrior' });
  }, 60_000);
});
