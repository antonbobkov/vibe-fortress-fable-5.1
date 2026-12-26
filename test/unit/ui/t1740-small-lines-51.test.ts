/** T-1740 (play-test 51): the lines that say what they left out: an order for deepfire, coffins behind a coffin, an arm nobody takes up. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { ItemsSystem } from '@systems/items';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { OrdersPanel } from '@ui/panels/orders';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  return { w, log };
}

describe('T-1740 small lines', () => {
  it('"deepfire" in Add order finds the recipe that makes it', () => {
    const { w } = world('t1740-deepfire');
    w.build('still', w.index(15, 15, Z), 'granite');
    const orders = new OrdersPanel();
    const ctx = { readers: w.readers, registry, strings, submit: () => {}, notice: () => {} } as unknown as PanelContext;
    orders.openPicker(ctx, {});
    orders.picker.filter = 'deepfire';
    expect(orders.pickerRecipes(ctx).map((r) => r.id)).toContain('distill');
    orders.picker.filter = 'de';
    expect(orders.pickerRecipes(ctx).map((r) => r.id)).not.toContain('distill');
  });

  it('an arm of old work that no kit look claims says that somebody must be told, and how', () => {
    const { w, log } = world('t1740-arm');
    const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const lay = (name: string, quirk?: string) => core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], ...(quirk === undefined ? {} : { quirk }), name } as never, 2, w.index(5, 5, Z), { road: 'trader', how: 'bought' });
    const line = (itemId: number, name: string) => log.announce({ type: 'ArtifactGained', itemId, name, how: 'bought' } as never, w.readers, w.tick)?.line.text;
    expect(line(lay('Mirebrow', 'gloam_forged'), 'Mirebrow')).toMatch(/ is ours, bought at the depot\. No one takes it up unasked: tell somebody to bear it, \[s\] \[2\]\.$/);
    expect(line(lay('Plainbrow'), 'Plainbrow')).toMatch(/ is ours, bought at the depot\.$/);
  });

  it('coffins shut in by a coffin are told with that coffin, once in a season', () => {
    const { w, log } = world('t1740-coffins');
    // A niche of two tiles off a room: the outer coffin shuts in the inner one.
    w.digRoom(10, 10, Z - 6, 5, 5);
    w.digRoom(15, 12, Z - 6, 2, 1);
    for (let y = 8; y <= 16; y += 1) for (let x = 8; x <= 19; x += 1) w.discover(w.index(x, y, Z - 6));
    w.pathing.connectivity.rebuildDirty();
    w.spawnDwarf({ at: w.index(10, 10, Z - 6) });
    w.build('coffin', w.index(16, 12, Z - 6), 'granite');
    const outer = w.build('coffin', w.index(15, 12, Z - 6), 'granite');
    // The outer one has its dead.
    const ent = w.game.world.entities;
    ent.add(outer, C.Building, { ...ent.get(outer, C.Building)!, ownerId: 0 });
    for (const x of [11, 12, 13]) {
      const id = w.spawnItem('corpse', 'bone', w.index(x, 13, Z - 6));
      ent.add(id, C.Corpse, { species: 0, dwarfName: `Dead ${x}`, diedTick: 0, memorialized: false } as never);
    }
    const said = (day: number): string => log.unburiedAlert(w.readers, day * TICKS_PER_DAY)?.line.text ?? '';
    const tail = /1 coffin stands empty where no one can reach, at \(16,12,z\d+\): the coffin at \(15,12,z\d+\) stands in the way\.$/;
    expect(said(1)).toMatch(tail);
    expect(said(2)).not.toMatch(/no one can reach/);
    expect(said(DAYS_PER_SEASON + 1)).toMatch(tail);
  });
});
