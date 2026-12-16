/**
 * T-1253: with one nettle, one wool and one flax thread, a weave order (2 thread of one material)
 * read "waiting for thread (3)", its full status "Waiting for thread (3 available) — order at a loom",
 * and the keep order that spins thread "stocked (3)" (play-test 16, finding 1). The order now names
 * the one-material shortfall and the materials there are, and the workshop panel says the same
 * (`panels.md` § Orders, § Jobs); a keep order spinning past its level is not "stocked".
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { C, type Workshop } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { WorkshopsReader } from '@systems/workshops';
import { workshopBlockText } from '@ui/messages';
import type { PanelContext } from '@ui/panels/context';
import { OrdersPanel, workshopWaitingOrder } from '@ui/panels/orders';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = 25;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  w.digRoom(10, 10, Z, 20, 12);
  for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 30; x += 1) w.discover(w.index(x, y, Z));
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false, notice: () => {},
  };
  const loom = w.build('loom', w.index(11, 11, Z), 'granite');
  w.step(1);
  w.spawnItem('thread', 'nettle_thread', w.index(20, 15, Z), 1);
  w.spawnItem('thread', 'wool_thread', w.index(21, 15, Z), 1);
  w.spawnItem('thread', 'flax_thread', w.index(22, 15, Z), 1);
  const orders = new OrdersPanel();
  const statuses = (): { row: string; long: string }[] => orders.rows(ctx).map((row) => ({ row: orders.rowText(ctx, row), long: orders.status(ctx, row).long }));
  return { w, ctx, loom, statuses };
}

const MIXED = '2 thread of one material (1 flax, 1 wool, 1 nettle)';

describe('T-1253 a weave order says it waits for thread of one material', () => {
  it('the order row, its full status and the workshop panel name the one-material shortfall', () => {
    const { w, ctx, loom, statuses } = setup('t1253-words');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: loom, order: { recipeId: 'weave_cloth', mode: 'maintain', threshold: 14 } }).ok).toBe(true);
    w.step(1);
    const [weave] = statuses();
    expect(weave?.row).toBe(`≥14 Weave cloth · needs ${MIXED}`);
    expect(weave?.long).toBe(`Waiting for ${MIXED} — order at a loom`);
    // The workshop panel's block line, as drawn under its action rows.
    const reader = w.readers.of<WorkshopsReader>('12');
    const waiting = workshopWaitingOrder(reader, loom, w.game.world.entities.get(loom, C.Workshop) as Workshop);
    expect(workshopBlockText(ctx, waiting.reason, waiting.recipe, waiting.order)).toBe(`Waiting for ${MIXED} — order at a loom`);
  });

  it('two thread of one material: the weave order no longer waits for thread', () => {
    const { w, loom, statuses } = setup('t1253-pair');
    w.spawnItem('thread', 'wool_thread', w.index(23, 15, Z), 1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: loom, order: { recipeId: 'weave_cloth', mode: 'once', count: 1 } }).ok).toBe(true);
    expect(statuses()[0]?.row).toBe('×1 Weave cloth · queued');
  });

  it('the spin order beside it is not "stocked (3)" while the weave waits: it waits for fiber of its own', () => {
    const { w, loom, statuses } = setup('t1253-spin');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: loom, order: { recipeId: 'spin_coarse_thread', mode: 'maintain', threshold: 2 } }).ok).toBe(true);
    expect(statuses()[0]?.row).toBe('≥2 Spin coarse thread · stocked (3)');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: loom, order: { recipeId: 'weave_cloth', mode: 'maintain', threshold: 14 } }).ok).toBe(true);
    expect(statuses()[0]?.row).toMatch(/^≥2 Spin coarse thread · (no|waiting for) (fiber|reed)/);
  });
});
