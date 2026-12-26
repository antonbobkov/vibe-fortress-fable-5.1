/** The review of daily life (2026-12-26): an arrow that comes down on furniture can be fetched. */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { dropOrBreakAmmo } from '@systems/combat/ranged';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

it('an arrow that flew over a chest lies beside it, one on open ground where it came down', () => {
  const w = new TestWorld({ seed: 'arrow-chest', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const chest = w.index(30, 30, Z);
  const open = w.index(40, 30, Z);
  w.build('chest', chest, 'oak');
  const { world } = w.game;
  const ctx = (world as unknown as { tickContext(s: unknown): TickContext }).tickContext(world.scheduler.byId('16'));
  const its = w.readers.of<ItemsReader>('13');
  const fly = (to: number): number[] => Array.from({ length: 8 }, () => {
    const id = w.spawnItem('arrow', 'oak', w.index(20, 20, Z));
    w.items.attachToCarrier(id, w.spawnDwarf({ at: w.index(20, 20, Z) }));
    dropOrBreakAmmo(ctx, world.rngFor('16'), id, to);
    return id;
  }).filter((id: EntityId) => world.entities.alive(id)).map((id) => its.tileOf(id));
  const beside = fly(chest);
  expect(beside.length).toBeGreaterThan(0);
  for (const t of beside) expect([w.readers.pathing.passable(t, 'walker'), w.map.neighbors8(chest).includes(t)]).toEqual([true, true]);
  for (const t of fly(open)) expect(t).toBe(open);
});
