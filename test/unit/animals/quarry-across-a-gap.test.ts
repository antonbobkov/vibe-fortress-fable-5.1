/**
 * `08` § Wild behavior, the quarry: a predator hunts what it can come at. A hungry wolf that saw a hen across a
 * chasm stood in `hunt` as long as the hen was there; and since a hunting animal keeps its quarry when it is
 * struck, whoever came up to it could kill it without being bitten once.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { findHuntTarget, type BrainHost } from '@systems/animals/brain';
import { TestWorld } from '../../scenarios/test-world';

/** A hungry wolf by day, and a hen on a plot of ground four tiles off; with `chasm`, a shaft two wide runs round the plot. */
function field(seed: string, chasm: boolean): { w: TestWorld; wolf: EntityId; hen: EntityId; host: BrainHost } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 500 });
  if (chasm) {
    for (let y = 45; y <= 53; y += 1) for (let x = 45; x <= 53; x += 1) {
      const ring = Math.max(Math.abs(x - 49), Math.abs(y - 49));
      if (ring === 3 || ring === 4) for (let k = 0; k < 3; k += 1) w.carve(w.index(x, y, Z - k), k < 2 ? TileKind.Open : TileKind.Floor);
    }
  }
  w.step(1);
  const hen = w.spawnTame('chicken', w.index(49, 49, Z));
  const wolf = w.spawnCreature('wolf', w.index(55, 49, Z), 'wild');
  const { entities } = w.game.world;
  entities.add(wolf, C.Wild, { ...entities.get(wolf, C.Wild)!, hungry: true, state: 'idle', stateUntil: 0 });
  const { brain } = w.game.world.scheduler.byId('08') as unknown as { brain: BrainHost };
  return { w, wolf, hen, host: brain };
}

describe('a predator and what it cannot come at', () => {
  it('hunts a hen it can walk to', () => {
    const { wolf, hen, host } = field('quarry-near', false);
    expect(findHuntTarget(host, wolf)).toBe(hen);
  });

  it('does not hunt one across a chasm, and goes for the dwarf on its own side', () => {
    const { w, wolf, host } = field('quarry-across', true);
    expect(findHuntTarget(host, wolf)).toBe(0);
    const dwarf = w.spawnDwarf({ at: w.index(58, 49, Z), ageYears: 60 });
    expect(findHuntTarget(host, wolf)).toBe(dwarf);
  });

  it('strikes back when it is struck there', () => {
    const { w, wolf } = field('quarry-struck', true);
    const { entities } = w.game.world;
    w.step(60);
    const p = entities.get(wolf, C.Position)!;
    const dwarf = w.spawnDwarf({ at: w.index(p.x + 1, p.y, p.z), ageYears: 60 });
    let bites = 0;
    w.game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'AttackResolved' && e['attackerId'] === wolf) bites += 1; });
    for (let k = 0; k < 10; k += 1) {
      w.game.world.emit({ type: 'AttackResolved', attackerId: dwarf, defenderId: wolf, outcome: 'miss' } as never);
      w.step(20);
    }
    expect(bites).toBeGreaterThan(0);
  });
});
