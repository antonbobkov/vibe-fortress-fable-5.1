/** T-1778: `[w]` in Orders and in Jobs lets the one order or build that waits take the cloth kept for wounds, and both panels say so (12 § Cloth kept for dressings, Let go). */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.spawnDwarf({ at: w.index(17, 17, Z), skills: { carpentry: 6 } });
  w.spawnItem('cloth', 'flax_cloth', w.index(19, 17, Z), 5);
  const layout = computeLayout(80, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string => { const s = surface(80, 60); screen.draw(s); return s.lines().join('\n'); };
  return { w, screen, draw, cloth: () => w.readers.of<ItemsReader>('13').count('cloth') };
}

it('Orders: a bed that waits for the kept cloth takes it on [w], and leaves it on the next', () => {
  const f = setup('t1778-orders');
  const shop = f.w.build('carpenter', f.w.index(15, 15, Z));
  f.w.step(1);
  expect(f.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'make_bed', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
  f.w.spawnItem('log', 'oak', f.w.index(18, 17, Z), 2);
  f.w.step(1);
  f.screen.openPanel('orders');
  const kept = (): boolean => f.w.game.world.entities.get(shop, C.Workshop)?.orders[0]?.takesKept === true;
  expect(f.draw()).toContain('[w] use the kept cloth');
  f.screen.key(press('w'));
  f.w.step(1);
  expect(kept()).toBe(true);
  expect(f.draw()).toContain('[w] leave the cloth');
  f.screen.key(press('w'));
  f.w.step(1);
  expect(kept()).toBe(false);
});

it('Jobs: a pallet that waits for the kept cloth is laid after [w]', () => {
  const f = setup('t1778-jobs');
  expect(f.w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'pallet', origin: f.w.index(25, 20, Z) } as never)).toMatchObject({ ok: true });
  f.w.step(200);
  f.screen.openPanel('jobs');
  expect(f.draw()).toContain('[w] use the kept cloth');
  f.screen.key(press('w'));
  const buildings = f.w.readers.of<BuildingsReader>('14');
  f.w.until(() => buildings.byType('pallet').some((id) => buildings.get(id)?.state === 'built'), 1500);
  expect(f.cloth()).toBe(3);
});
