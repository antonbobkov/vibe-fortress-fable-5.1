/** T-1684: two of the hall's held at one place, each with a price of his own (27 § The taken; `ui-screens/panels.md` § Our raids, *Held*). */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import type { SortiesStateV1 } from '@systems/sorties';
import type { PanelContext } from '@ui/panels/context';
import { drawSortiesPanel, SortiesPanel } from '@ui/panels/sorties';
import { campHall } from './camp-hall';
import { surface } from '../ui/ui-fixture';

const LONG = 300_000;
const DOWN = { key: '↓', repeat: false, shift: false, ctrl: false, alt: false, meta: false };
const press = (key: string): typeof DOWN => ({ ...DOWN, key });

describe('T-1684 two held at one place', () => {
  it('the one the hall can pay for is paid for while the other waits, with the rest of his price to order; a second price is in another good', () => {
    const h = campHall();
    const [dear, cheap] = h.fighters as [EntityId, EntityId];
    h.ends({ taken: [dear, cheap], standing: 4 });
    h.raid('bandit_camp');
    const types = h.w.game.registry.table('items');
    const mats = h.w.game.registry.table('materials');
    const has = (): number => h.w.readers.of<ItemsReader>('13').countAvailable({ type: types.index('cloth'), materialId: mats.index('flax_cloth') });
    h.w.spawnItem('cloth', 'flax_cloth', h.w.index(42, 54, Z), 46 - has(), 1);
    h.w.step(1);
    expect(has()).toBe(46);
    const priced = (counts: readonly number[]): void => {
      const state = h.system().serialize() as SortiesStateV1;
      h.system().deserialize({ ...state, held: state.held!.map(({ ransom: _old, ...x }, k) => (counts[k] === undefined ? x : { ...x, ransom: { good: 'cloth', material: 'flax_cloth', count: counts[k], asked: h.w.tick } })) }, undefined as never);
    };
    priced([50, 45]);

    const sent: Command[] = [];
    const orders: unknown[] = [];
    const notices: string[] = [];
    const panel = new SortiesPanel();
    const ctx = { ...h.words(), submit: (c: Command) => { sent.push(c); }, notice: (text: string) => { notices.push(text); }, orderMore: (...order: unknown[]) => { orders.push(order); },
      ownKey: (key: string) => { panel.key(ctx, press(key)); } } as unknown as PanelContext;
    const s = surface(46, 70);
    drawSortiesPanel(s, { col: 0, row: 0, cols: 46, rows: 70 }, panel, ctx);
    const text = s.lines().join('\n');
    expect(text).toContain('4 bolts of linen short.');
    expect(text).toContain(' order 4 bolts of linen');
    expect(text).toContain('[p] pay for ');

    // With none chosen the key pays the one it can.
    panel.key(ctx, press('p'));
    expect(sent).toEqual([{ type: 'PayRansom', dwarfId: cheap }]);
    // Up from the first place stands the second of the held, and over him the first.
    panel.key(ctx, press('↑'));
    expect(panel.captive).toBe(cheap);
    panel.key(ctx, press('↑'));
    expect(panel.captive).toBe(dear);
    expect(panel.place(ctx)!.key).toBe(h.camp('bandit_camp'));
    panel.key(ctx, press('p'));
    expect(sent).toHaveLength(1);
    expect(notices.join()).toMatch(/^4 bolts of linen short to pay for /);
    panel.key(ctx, press('o'));
    expect(orders).toEqual([['weave_cloth', 4, 'flax_thread']]);

    expect(h.w.game.world.applyCommand(sent[0] as never)).toEqual({ ok: true });
    h.w.step(1);
    expect(h.reader().held().map((x) => x.due !== undefined)).toEqual([false, true]);

    // The first is asked for in cloth, all the hall has of it: the second is not.
    priced([50]);
    h.w.spawnItem('leather_piece', 'leather', h.w.index(43, 54, Z), 20, 1);
    h.w.spawnItem('cloth', 'flax_cloth', h.w.index(42, 54, Z), 50 - has(), 1);
    const state = h.system().serialize() as SortiesStateV1;
    h.system().deserialize({ ...state, held: state.held!.map((x, k) => (k === 0 ? x : { id: x.id, place: x.place, sortieId: x.sortieId, since: x.since })) }, undefined as never);
    h.pass(8);
    expect(h.reader().held().find((x) => x.id === dear)!.ransom).toMatchObject({ material: 'flax_cloth' });
    const second = h.reader().held().find((x) => x.id === cheap)!.ransom!;
    expect(second).toBeDefined();
    expect(second.material).not.toBe('flax_cloth');
  }, LONG);

  it('the chosen one is home or lost: [p] is for the other from then on, not for nobody', () => {
    const h = campHall();
    const [first, second] = h.fighters as [EntityId, EntityId];
    h.ends({ taken: [first, second], standing: 4 });
    h.raid('bandit_camp');
    h.w.spawnItem('cloth', 'flax_cloth', h.w.index(42, 54, Z), 50, 1);
    h.w.step(1);
    const keep = (those: readonly EntityId[]): void => {
      const state = h.system().serialize() as SortiesStateV1;
      h.system().deserialize({ ...state, held: state.held!.filter((x) => those.includes(x.id)).map((x) => ({ ...x, ransom: { good: 'cloth', material: 'flax_cloth', count: 5, asked: h.w.tick } })) }, undefined as never);
    };
    keep([first, second]);
    const sent: Command[] = [];
    const panel = new SortiesPanel();
    const ctx = { ...h.words(), submit: (c: Command) => { sent.push(c); }, notice: () => {}, ownKey: (key: string) => { panel.key(ctx, press(key)); } } as unknown as PanelContext;
    const s = surface(46, 70);
    drawSortiesPanel(s, { col: 0, row: 0, cols: 46, rows: 70 }, panel, ctx);
    panel.key(ctx, press('↑'));
    expect(panel.captive).toBe(second);
    keep([first]);
    panel.key(ctx, press('p'));
    expect(sent).toEqual([{ type: 'PayRansom', dwarfId: first }]);
  }, LONG);
});
