/**
 * T-NEW orders Esc to workshop (play-test 8, noted): Orders opened from a workshop's panel (`[n]`,
 * a recipe, `[o]`) goes back to that panel on `Esc`, not to the map; an Add order the workshop
 * opened goes straight back when closed without ordering (panels.md § Workshop, § Add order).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string): { w: TestWorld; screen: FortressScreen; menus: number[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const menus: number[] = [];
  const host: FortressHost = {
    readers: w.readers,
    registry: w.game.registry,
    ui: defaultUiState(z),
    submit: (cmd) => { w.submit(cmd); },
    speed: () => 1,
    setSpeed: () => {},
    pan: () => {},
    changeZ: () => {},
    centerOn: () => {},
    home: () => {},
    zoom: () => {},
    layout: () => computeLayout(80, 42, true),
    precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements,
    now: () => 1000,
    gameMenu: () => { menus.push(1); },
  };
  return { w, screen: new FortressScreen(host, keymap, strings), menus };
}

/** A carpenter's workshop with its panel open. */
function carpenter(f: ReturnType<typeof setup>): number {
  const shop = f.w.build('carpenter', f.w.index(15, 15, z));
  f.w.step(1);
  f.screen.openBuilding(shop);
  expect(f.screen.ui.panel).toBe('workshop');
  return shop;
}

describe('T-NEW orders Esc to workshop: Esc from Orders opened by a workshop goes back to its panel', () => {
  it('after Add order from the workshop, Enter is the workshop panel again (T-1169), its [o] list goes back to it on Esc', () => {
    const f = setup('tnew-esc-ws-add');
    const shop = carpenter(f);
    f.screen.key(press('N', { shift: true }));
    expect(f.screen.ui.panel).toBe('orders');
    for (const ch of 'door') f.screen.key(press(ch));
    f.screen.key(press('Enter'));
    f.w.step(1);
    expect(f.screen.orders.picker.open).toBe(false);
    expect(f.screen.ui.panel).toBe('workshop');
    expect(f.screen.ui.sidebar).toBe(true);
    expect(f.screen.workshopId).toBe(shop);
    expect(f.screen.orders.added).toMatchObject({ workshopId: shop });
    // `[o]` from there, and Esc back to the workshop.
    f.screen.key(press('O', { shift: true }));
    expect(f.screen.ui.panel).toBe('orders');
    f.screen.key(press('Esc'));
    expect(f.screen.ui.panel).toBe('workshop');
    expect(f.screen.workshopId).toBe(shop);
    // From the workshop, Esc closes the panel as before.
    f.screen.key(press('Esc'));
    expect(f.screen.ui.panel).toBe(null);
    expect(f.menus).toHaveLength(0);
    // Opened afresh, the workshop lights no order.
    f.screen.openBuilding(shop);
    expect(f.screen.orders.added).toBe(null);
  });

  it('Add order opened by the workshop and closed without ordering goes straight back to the workshop', () => {
    const f = setup('tnew-esc-ws-picker');
    const shop = carpenter(f);
    f.screen.key(press('N', { shift: true }));
    expect(f.screen.orders.picker.open).toBe(true);
    f.screen.key(press('Esc'));
    expect(f.screen.orders.picker.open).toBe(false);
    expect(f.screen.ui.panel).toBe('workshop');
    expect(f.screen.workshopId).toBe(shop);
  });

  it('[o] its orders goes back to the workshop; [n] inside that list backs out to the list first', () => {
    const f = setup('tnew-esc-ws-orders');
    carpenter(f);
    f.screen.key(press('O', { shift: true }));
    expect(f.screen.ui.panel).toBe('orders');
    // A picker opened from the Orders list closes back to the list.
    f.screen.key(press('N', { shift: true }));
    expect(f.screen.orders.picker.open).toBe(true);
    f.screen.key(press('Esc'));
    expect(f.screen.orders.picker.open).toBe(false);
    expect(f.screen.ui.panel).toBe('orders');
    f.screen.key(press('Esc'));
    expect(f.screen.ui.panel).toBe('workshop');
  });

  it('Orders opened any other way still closes to the map', () => {
    const f = setup('tnew-esc-ws-hotkey');
    carpenter(f);
    f.screen.openPanel('units');
    f.screen.openPanel('orders');
    f.screen.key(press('Esc'));
    expect(f.screen.ui.panel).toBe(null);
  });

  it('a workshop taken apart while its orders show: Esc closes to the map', () => {
    const f = setup('tnew-esc-ws-gone');
    const shop = carpenter(f);
    f.screen.key(press('O', { shift: true }));
    expect(f.screen.ui.panel).toBe('orders');
    f.w.game.world.entities.destroy(shop);
    f.screen.key(press('Esc'));
    expect(f.screen.ui.panel).toBe(null);
  });
});
