/** T-1962: a click on a column's head of the labor manager switches the labor for everyone, or for the marked dwarves. */
import { beforeAll, describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { Mouse } from './mouse-fixture';

describe('T-1962 the heads of the labor columns', () => {
  let m: Mouse;
  beforeAll(async () => { m = await Mouse.start('t1962'); }, 60_000);
  const on = (): boolean[] => {
    const { readers } = m.g.host;
    const index = m.g.registry.table('labors').index('mining');
    return readers.of<{ list(): readonly EntityId[]; isChild(id: EntityId): boolean }>('10').list().map((d) => ((readers.entities.get(d, C.Labors)?.enabled[index >> 3] ?? 0) & (1 << (index & 7))) !== 0);
  };
  /** The rect whose tooltip names a labor's head. */
  const head = (): { col: number; row: number } => m.surface.tooltips.find((t) => t.text.startsWith('Mining: click'))!.rect;

  it('in the full window, without the Shift key', () => {
    m.click('[l] labors', 5);
    m.click('labor manager', 3);
    expect(m.text).toContain('Labor manager');
    expect(head()).toBeDefined();
    // All on, all off: everyone alike, one way and the other.
    m.clickAt(head().col, head().row);
    const first = on()[0] as boolean;
    expect(new Set(on())).toEqual(new Set([first]));
    m.clickAt(head().col, head().row);
    expect(new Set(on())).toEqual(new Set([!first]));
    for (let k = 0; k < 3 && on().some((x) => x); k += 1) m.clickAt(head().col, head().row);
    expect(new Set(on())).toEqual(new Set([false]));
    // With one dwarf marked, for him alone, and the tip says so.
    m.click('[Space] mark', 9);
    expect(m.surface.tooltips.map((t) => t.text)).toContain('Mining: click: on for 1 marked dwarf. Click again: as it was.');
    m.clickAt(head().col, head().row);
    expect(on().filter((x) => x)).toHaveLength(1);
  });
});
