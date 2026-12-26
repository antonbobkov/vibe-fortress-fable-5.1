import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { WeatherReader } from '@systems/weather';
import { checkInvariants, watchInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

/** 10 § The lingering, Its haunt: a tile that can no longer be stood on in the night is left within the hour. */
const Z = 32;

function lingering(seed: string): { w: TestWorld; id: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
  w.spawnDwarf({ at: w.index(4, 4, Z) });
  w.spawnDwarf({ at: w.index(5, 4, Z) });
  const dead = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Orm Ashbrow' });
  w.step(2);
  const hp = w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === dead), 60);
  w.game.world.services.items?.destroy(w.events('CorpseCreated').find((e) => e['creatureId'] === dead)!['id'] as EntityId, 'burned');
  const set = w.readers.of<WeatherReader>('06').daylightHours()[1];
  w.step(1);
  w.until(() => w.game.world.calendar.hour === set && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
  const ids = w.readers.of<DwarvesReader>('10').lingerers() as EntityId[];
  expect(ids).toHaveLength(1);
  return { w, id: ids[0]! };
}

describe('T-1495: a lingerer leaves a tile that is walled in the night', () => {
  it('stands beside it within the hour, and stays where nothing changed', () => {
    const { w, id } = lingering('t1495-gives-way');
    const at = () => w.game.world.entities.get(id, C.Position);
    expect(at()).toMatchObject({ x: 30, y: 30, z: Z });
    w.step(TICKS_PER_HOUR);
    expect(at()).toMatchObject({ x: 30, y: 30, z: Z });
    w.carve(w.index(30, 30, Z), TileKind.Wall);
    w.step(TICKS_PER_HOUR);
    const p = at()!;
    expect(Math.max(Math.abs(p.x - 30), Math.abs(p.y - 30))).toBe(1);
    expect(w.readers.pathing.passable(w.index(p.x, p.y, p.z), 'walker')).toBe(true);
  }, 60_000);

  it('the check of a played fortress gives it that hour, and no longer', () => {
    const run = (held: boolean): string[] => {
      const { w, id } = lingering('t1495-check');
      const { world } = w.game;
      const step = world.step.bind(world);
      // Held in the wall by the test, it is one that does not leave.
      if (held) world.step = () => { step(); world.entities.add(id, C.Position, { x: 30, y: 30, z: Z }); };
      watchInvariants(w.game, () => {});
      w.carve(w.index(30, 30, Z), TileKind.Wall);
      w.step(1);
      const found = () => checkInvariants(w.game).filter((f) => /impassable|inside-wall/.test(f.inv)).map((f) => `${f.inv} ${f.cls}`);
      expect(found()).toEqual([]);
      w.step(TICKS_PER_HOUR + 5);
      return found();
    };
    expect(run(false)).toEqual([]);
    expect(run(true)).toEqual(['creature.on-impassable lingerer/kind1']);
  }, 60_000);

  it('is not seen for the rest of the night when no place is left', () => {
    const { w, id } = lingering('t1495-no-place');
    for (let y = 27; y <= 33; y += 1) for (let x = 27; x <= 33; x += 1) w.carve(w.index(x, y, Z), TileKind.Wall);
    w.step(TICKS_PER_HOUR);
    expect(w.game.world.entities.alive(id)).toBe(true);
    expect(w.game.world.entities.get(id, C.Position)).toBeUndefined();
  }, 60_000);
});
