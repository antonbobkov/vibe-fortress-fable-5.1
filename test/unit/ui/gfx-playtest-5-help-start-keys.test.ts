/**
 * Graphics play-test 5: Help's Start tab names each key as its binding has it now (24 § Settings:
 * "Wherever a key is named (Help, …) it is shown as its binding has it now"). With Designate
 * rebound to `g` it said "Dig in: [d]" and "Wood: [d] Chop tree".
 */

import { describe, expect, it } from 'vitest';
import { helpStartRows } from '@ui/panels/help';
import { Keymap } from '@ui/keymap';
import { keymap, strings } from './ui-fixture';

describe('graphics play-test 5: Help › Start after a rebinding', () => {
  it('names the rebound panel key and keeps the others', () => {
    const keys = new Keymap(keymap.bindings);
    const index = keys.bindings.findIndex((b) => b.context === 'fortress_panel' && b.id === 'designate');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(keys.rebind(index, { key: 'g', ctrl: false, shift: false })).toBeNull();
    const rows = helpStartRows(strings, keys).map((r) => r.text);
    expect(rows[0]).toBe('1. Dig in: [g], drag over a rock face. Dwarves dig from the side.');
    expect(rows[2]).toBe('3. Wood: [g] Chop tree.');
    expect(rows[1]).toContain('[z] Stockpile');
    // With no rebinding the rows are the strings as written.
    expect(helpStartRows(strings, new Keymap(keymap.bindings)).map((r) => r.text)).toEqual(helpStartRows(strings).map((r) => r.text));
  });
});
