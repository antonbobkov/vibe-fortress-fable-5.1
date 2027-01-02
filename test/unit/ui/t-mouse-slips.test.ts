/**
 * What one slip of the mouse does can be taken back, or is asked first: the heads of Labors' columns go round (on, off,
 * as it was), a line of Military names no key that changes the squad, and a button held down never goes on with the next
 * order's number.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { UI_STRINGS } from '@ui/strings';
import { Mouse } from './mouse-fixture';
import { press } from './ui-fixture';

let m: Mouse;
beforeEach(async () => { m = await Mouse.start('mouse-slips'); }, 60_000);

const adults = (): EntityId[] => m.g.host.readers.of<{ list(): readonly EntityId[] }>('10').list().slice();
const index = (labor: string): number => m.g.registry.table('labors').index(labor);
const column = (labor = 'brewing'): boolean[] => adults().map((d) => ((m.g.host.readers.entities.get(d, C.Labors)?.enabled[index(labor) >> 3] ?? 0) & (1 << (index(labor) & 7))) !== 0);
const left = (d: EntityId): readonly number[] => m.g.host.readers.entities.get(d, C.Labors)?.left ?? [];
const set = (d: EntityId, labor: string, on: boolean): void => { m.g.host.submit({ type: 'SetLabor', dwarfId: d, labor, on }); m.g.render(); };
const tip = (labor = 'Brewing'): string => m.surface.tooltips.find((t) => t.text.startsWith(`${labor}: click`))!.text;
const head = (labor = 'Brewing'): void => { const at = m.surface.tooltips.find((t) => t.text.startsWith(`${labor}: click`))!.rect; m.clickAt(at.col, at.row); };

/** Brewing on for the first two alone, and left to better hands by the third. */
function mixed(): boolean[] {
  adults().forEach((d, k) => set(d, 'brewing', k < 2));
  const third = adults()[2] as EntityId;
  m.g.host.submit({ type: 'SetLabor', dwarfId: third, labor: 'brewing', on: false, left: true });
  m.g.render();
  expect(left(third)).toContain(index('brewing'));
  return column();
}

describe('the heads of Labors’ columns go round', () => {
  for (const where of ['the panel', 'the labor manager']) {
    it(`on, off and as it was, in ${where}`, () => {
      const third = adults()[2] as EntityId;
      const was = mixed();
      m.click('[l] labors', 5);
      if (where !== 'the panel') m.click('labor manager', 3);
      expect(tip()).toBe('Brewing: click: on for everyone. Click again: off for everyone. Once more: as it was.');
      head();
      expect(new Set(column())).toEqual(new Set([true]));
      expect(tip()).toBe('Brewing: click: off for everyone. Click again: as it was.');
      // Another column between does not end it.
      head('Butchery');
      head();
      expect(new Set(column())).toEqual(new Set([false]));
      expect(tip()).toBe('Brewing: click again: as it was.');
      head();
      expect(column()).toEqual(was);
      expect(left(third)).toContain(index('brewing'));
      expect(tip()).toContain('Once more: as it was.');
    });
  }

  it('a box of the column changed by hand, or the panel closed, starts anew', () => {
    mixed();
    m.click('[l] labors', 5);
    head();
    set(adults()[0] as EntityId, 'brewing', false);
    expect(tip()).toContain('click: on for everyone');
    const now = column();
    head(); head(); head();
    expect(column()).toEqual(now);
    head();
    m.g.fortress.openPanel(null);
    m.g.fortress.openPanel('labors');
    m.g.render();
    expect(tip()).toBe('Brewing: click: off for everyone. Click again: as it was.');
    head(); head();
    expect(new Set(column())).toEqual(new Set([true]));
  });

  it('in glyph mode a labor that is off shows a dot to click, not a blank', () => {
    m.g.changeSettings({ display: 'glyphs' });
    m.g.render();
    mixed();
    m.click('[l] labors', 5);
    head(); head();
    const at = m.surface.tooltips.find((t) => t.text.startsWith('Brewing: click'))!.rect;
    for (let k = 1; k <= adults().length; k += 1) expect(Array.from(m.surface.lines()[at.row + k] ?? '')[at.col]).toBe('∙');
  });

  it('two quick clicks between two ticks of a running game are on and off', () => {
    const was = mixed();
    const { fortress, host } = m.g;
    const sent: { on: boolean }[] = [];
    const ctx = { ...fortress.ctx, readers: host.readers };
    for (let k = 0; k < 3; k += 1) sent.push(fortress.labors.toggleColumn(ctx, 'brewing')[2] as unknown as { on: boolean });
    expect(sent.map((c) => c.on)).toEqual([true, false, was[2]]);
  });
});

describe('a key in the words of Military', () => {
  it('is Military’s own: none of its lines says `[m]`, which changes the squad’s mode there', () => {
    const texts = Object.entries(UI_STRINGS).filter(([key]) => key.startsWith('ui.military.'));
    expect(texts.length).toBeGreaterThan(100);
    expect(texts.filter(([, text]) => /\[m\] \[/.test(text)).map(([key]) => key)).toEqual([]);
  });
});

describe('a button held down', () => {
  it('ends with its order, and does not go on with the next one', () => {
    const { host, fortress } = m.g;
    for (const recipeId of ['make_chair_wood', 'make_door_wood']) {
      host.submit({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId, mode: 'maintain', threshold: 5, remaining: 1, priority: 5 } } as never);
    }
    host.step(1);
    fortress.openPanel('orders');
    m.g.render();
    const ids = (): string[] => [...m.surface.hits].flatMap((h) => (h.repeat?.startsWith('order:') === true ? [h.repeat] : []));
    const first = ids();
    expect(first).toHaveLength(2);
    host.submit({ type: 'RemoveWorkOrder', workshopId: 0, index: 0 } as never);
    m.g.render();
    expect(ids()).toHaveLength(2);
    for (const id of first) expect(m.surface.stepOf(id)).toBeNull();
    m.g.handleKey(press('Esc'));
  });
});
