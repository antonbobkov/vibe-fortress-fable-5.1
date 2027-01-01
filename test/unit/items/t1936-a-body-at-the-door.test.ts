/**
 * T-1936: the body of a foe or beast that has lain for a day inside the hall or near a built door is hauled as ordinary
 * work is, before old hauls (13 § Corpses, a body in the way). One out on the moor keeps the priority of any haul.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { BODY_DOOR_RADIUS, BODY_HAUL_PRIORITY } from '@systems/items/constants';
import { HAUL_PRIORITY } from '@systems/jobs/constants';
import type { JobsReader } from '@systems/jobs';
import { roundTrip } from '@app/game-save';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const DOOR: [number, number] = [20, 20];
const PILE = [0, 1, 2, 3].map((k): [number, number] => [34 + k, 30]);

function world(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 400 });
  for (const dy of [-1, 1]) w.build('wall', w.index(DOOR[0], DOOR[1] + dy, Z));
  w.build('door', w.index(...DOOR, Z));
  const sp = w.zone('stockpile', PILE.map(([x, y]) => w.index(x, y, Z)));
  expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: sp, filter: 'corpses' } as never).ok).toBe(true);
  return w;
}

function body(w: TestWorld, x: number, y: number, species = 'gloam_warrior', dwarf = false): number {
  const id = dwarf ? w.spawnDwarf({ at: w.index(x, y, Z) }) : w.spawnCreature(species, w.index(x, y, Z), 'hostile:gloam');
  const c = w.game.world.entities.get(id, C.Creature)!;
  w.game.world.emit({ type: 'CreatureDied', id, cause: 'killed', killerId: 0, faction: c.faction, species: c.species, tile: w.index(x, y, Z), name: c.name });
  w.game.world.entities.destroy(id);
  w.step(20);
  return w.events('CorpseCreated').find((e) => e['creatureId'] === id)?.['id'] as number;
}

const jobs = (w: TestWorld): JobsReader => w.readers.of<JobsReader>('11');
const priority = (w: TestWorld, id: number): number | undefined => jobs(w).byKey(`haul:${id}`)?.priority;

describe('T-1936 a body in the way', () => {
  it('goes up after a day by a door, and one on the moor does not', () => {
    const w = world('t1936-priority');
    const door = body(w, DOOR[0] + BODY_DOOR_RADIUS, DOOR[1]);
    const moor = body(w, DOOR[0] + BODY_DOOR_RADIUS + 1, DOOR[1] + 8);
    expect([priority(w, door), priority(w, moor)]).toEqual([HAUL_PRIORITY, HAUL_PRIORITY]);
    w.step(TICKS_PER_DAY - 2 * TICKS_PER_HOUR);
    expect(priority(w, door)).toBe(HAUL_PRIORITY);
    // Saved before and loaded, the same.
    const back = roundTrip(w.game).game;
    w.step(3 * TICKS_PER_HOUR); back.step(3 * TICKS_PER_HOUR);
    expect([priority(w, door), priority(w, moor)]).toEqual([BODY_HAUL_PRIORITY, HAUL_PRIORITY]);
    expect(back.hash()).toBe(w.hash());
  });

  it('is fetched before an old haul of stone; one on the moor after it', () => {
    for (const near of [true, false]) {
      const w = world(`t1936-first-${near ? 'door' : 'moor'}`);
      const sp = w.zone('stockpile', [w.index(30, 24, Z)]);
      expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: sp, filter: 'stone' } as never).ok).toBe(true);
      // One hauler, beside the stone and with the labor off: the stone is the nearer and older haul.
      const hauler = w.spawnDwarf({ at: w.index(30, 21, Z) });
      const labor = (on: boolean): void => { expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: hauler, labor: 'hauling', on } as never).ok).toBe(true); };
      labor(false);
      const stone = w.spawnItem('raw_stone', 'granite', w.index(30, 20, Z));
      w.step(20);
      const fell = near ? body(w, DOOR[0] + 1, DOOR[1]) : body(w, 50, 50);
      w.step(TICKS_PER_DAY + 2 * TICKS_PER_HOUR);
      expect(jobs(w).byKey(`haul:${stone}`), 'the stone waits').toBeDefined();
      w.movement.teleport(hauler, w.index(30, 21, Z));
      w.step(60);
      labor(true);
      w.until(() => [stone, fell].some((id) => jobs(w).byKey(`haul:${id}`) === undefined), 3000);
      expect(jobs(w).byKey(`haul:${near ? fell : stone}`), near ? 'the body first' : 'the stone first').toBeUndefined();
    }
  });

  it('a dwarf\'s body, a priority the player gave its haul or its stockpile, and a pile under a roof are left alone', () => {
    const w = world('t1936-left');
    const order = body(w, DOOR[0] + 1, DOOR[1]);
    const dead = body(w, DOOR[0] + 2, DOOR[1], 'dwarf', true);
    expect(w.game.world.applyCommand({ type: 'SetJobPriority', jobId: jobs(w).byKey(`haul:${order}`)!.id, priority: 8 } as never).ok).toBe(true);
    w.step(TICKS_PER_DAY + 2 * TICKS_PER_HOUR);
    expect(priority(w, order)).toBe(8);
    expect(priority(w, dead) ?? HAUL_PRIORITY).toBe(HAUL_PRIORITY);

    const roof = world('t1936-roof');
    for (const [x, y] of PILE) roof.game.world.map.setFlag(roof.index(x, y, Z), TileFlag.Outdoor, false);
    const out = body(roof, DOOR[0] + 1, DOOR[1]);
    roof.step(TICKS_PER_DAY + 2 * TICKS_PER_HOUR);
    expect(priority(roof, out), 'from the open to a pile under a roof').toBe(HAUL_PRIORITY);
  });

  it('a body under a roof goes up wherever it lies', () => {
    const w = world('t1936-inside');
    const at = w.index(50, 50, Z);
    w.game.world.map.setFlag(at, TileFlag.Outdoor, false);
    const id = body(w, 50, 50);
    w.step(TICKS_PER_DAY + 2 * TICKS_PER_HOUR);
    expect(priority(w, id)).toBe(BODY_HAUL_PRIORITY);
  });
});
