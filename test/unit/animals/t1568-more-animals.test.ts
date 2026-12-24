/**
 * T-1568: `08` § Habits, the hooks of the second wave, and its ten animals: each does its habit once.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const materials = registry.table('materials');
const Z = FLAT_TEST_SURFACE_Z;

const arena = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
/** Midday, when what sleeps by night is awake. */
function noon(w: TestWorld): void {
  w.until((t) => t.readers.calendar.hour === 12, 2 * TICKS_PER_DAY);
}
const xOf = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Position)!.x;
/** A dwarf that stands where it is put and strikes nobody: a target for a charge. */
function post(w: TestWorld, at: TileIndex): EntityId {
  const id = w.spawnDwarf({ at });
  const brain = w.game.world.entities.get(id, C.Brain)!;
  w.game.world.entities.add(id, C.Brain, { ...brain, behavior: 'idle' });
  return id;
}

describe('16 § Melee resolution, The charge', () => {
  /** A nosehorn in the west and what it goes for in the east, on one row. */
  function field(seed: string, gap: number): { w: TestWorld; horn: EntityId; ox: EntityId } {
    const w = arena(seed);
    noon(w);
    const horn = w.spawnCreature('nosehorn', w.index(20, 20, Z), 'wild');
    const ox = w.spawnTame('yak', w.index(20 + gap, 20, Z));
    w.game.world.entities.add(horn, C.Wild, { ...w.game.world.entities.get(horn, C.Wild)!, state: 'attack', defendFrom: w.index(20 + gap, 20, Z) });
    w.game.world.services.combat!.setTarget(horn, ox);
    return { w, horn, ox };
  }
  const blows = (w: TestWorld, horn: EntityId) => w.events('AttackResolved').filter((e) => e['attackerId'] === horn);

  it('a run of four tiles or more ends in the horn, at twice its damage, and knocks its target down', () => {
    let hits = 0;
    for (let k = 0; k < 12 && hits < 2; k += 1) {
      const { w, horn, ox } = field(`t1568-charge-${k}`, 8);
      w.until(() => blows(w, horn).length > 0, 200);
      const blow = blows(w, horn)[0]!;
      expect(blow['damageType']).toBe('pierce');
      if (blow['outcome'] !== 'hit') continue;
      hits += 1;
      expect(blow['amount']).toBeGreaterThan(26);
      w.step(1);
      expect(w.events('CreatureStunned').some((e) => e['id'] === ox)).toBe(true);
    }
    expect(hits).toBe(2);
  });

  it('three tiles are no charge, and who steps aside is run past', () => {
    const near = field('t1568-near', 3);
    near.w.until(() => blows(near.w, near.horn).length > 0, 200);
    near.w.step(1);
    expect(near.w.events('CreatureStunned')).toHaveLength(0);

    const { w, horn, ox } = field('t1568-aside', 8);
    w.until(() => xOf(w, horn) === 24, 200);
    // Its run is kept in a save.
    const again = roundTrip(w.game);
    expect(JSON.stringify(again.game.world.scheduler.byId('16')?.serialize())).toContain('"charges"');
    w.game.world.services.movement!.teleport(ox, w.index(28, 23, Z));
    w.until(() => xOf(w, horn) >= 29, 200);
    expect(xOf(w, horn)).toBeGreaterThanOrEqual(29);
    expect(blows(w, horn)).toHaveLength(0);
  });

  it('a wall at the end of its line stuns it', () => {
    const { w, horn, ox } = field('t1568-wall', 8);
    w.carve(w.index(29, 20, Z), TileKind.Wall, materials.index('granite'));
    w.until(() => xOf(w, horn) === 24, 200);
    w.game.world.services.movement!.teleport(ox, w.index(28, 23, Z));
    w.until(() => w.events('CreatureStunned').length > 0, 200);
    expect(w.events('CreatureStunned')[0]).toMatchObject({ id: horn });
    expect(xOf(w, horn)).toBe(28);
    w.step(1);
    expect(w.game.world.entities.get(horn, C.Body)?.conscious).toBe(false);
  });

  it('a nosehorn lets a dwarf come no nearer than nine tiles', () => {
    const w = arena('t1568-ground');
    noon(w);
    const horn = w.spawnCreature('nosehorn', w.index(20, 20, Z), 'wild');
    const dwarf = post(w, w.index(28, 20, Z));
    w.until(() => w.game.world.entities.get(horn, C.Wild)?.state === 'attack', 300);
    expect(w.game.world.entities.get(horn, C.Wild)?.state).toBe('attack');
    expect(w.game.world.services.combat).not.toBeNull();
    expect(w.game.world.entities.alive(dwarf)).toBe(true);
  });
});
