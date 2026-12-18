/**
 * T-1317 (play-test 22, finding 8): "Barrel ≥30 · stocked (39)" while the still waited for an empty
 * barrel: the food piles' barrels (T-1291: food piles want barrels) all held something, and the order
 * counted full barrels with the empty. A container's keep order counts only the empty ones (12 §
 * Work orders), so it makes more when they run out, and its line says how many of all are empty.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { WorkshopsReader } from '@systems/workshops';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from '../ui/ui-fixture';

function carpenter(seed: string, empty: number, full: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const id = w.build('carpenter', w.index(15, 15, Z));
  w.spawnDwarf({ at: w.index(17, 17, Z), skills: { carpentry: 6 } });
  w.spawnItem('log', 'oak', w.index(18, 17, Z), 10);
  for (let k = 0; k < empty + full; k += 1) {
    const barrel = w.spawnItem('barrel', 'oak', w.index(30 + k, 30, Z));
    if (k >= empty) w.spawnItem('plant_food', 'sweetroot', { containerId: barrel }, 5);
  }
  w.step(1);
  const reader = w.readers.of<WorkshopsReader>('12');
  const made = (): number => w.events('ItemCrafted').filter((e) => e['recipeId'] === 'make_barrel').length;
  return { w, id, reader, made };
}

describe('T-1317 a barrel order counts the empty barrels', () => {
  it('ten barrels, eight holding food: keep 5 counts 2 and makes 3', () => {
    const c = carpenter('t1317-count', 2, 8);
    expect(c.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: c.id, order: { recipeId: 'make_barrel', mode: 'maintain', threshold: 5 } })).toMatchObject({ ok: true });
    const order = c.reader.ordersOf(c.id)[0]!;
    expect(c.reader.orderStock(order)).toBe(2);
    c.w.until(() => c.made() >= 3, 6000);
    c.w.step(600);
    expect(c.made()).toBe(3);
    expect(c.reader.orderStock(order)).toBe(5);
  });

  it('the order line says how many of all are empty', () => {
    const c = carpenter('t1317-line', 5, 4);
    expect(c.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: c.id, order: { recipeId: 'make_barrel', mode: 'maintain', threshold: 5 } })).toMatchObject({ ok: true });
    c.w.step(2);
    const host: FortressHost = {
      readers: c.w.readers, registry: c.w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { c.w.submit(cmd); }, speed: () => 1,
      setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => c.w.game.world.registrations.panels, announcements: () => c.w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    screen.openPanel('orders');
    const row = screen.orders.rows(screen.ctx)[0]!;
    expect(screen.orders.status(screen.ctx, row).short).toBe('stocked (5 empty of 9)');
  });
});
