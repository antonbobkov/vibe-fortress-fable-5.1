/**
 * T-1242: a click on a skill's `[+]` or `[-]` on the embark screen never moves the row under the
 * pointer (`ui-screens/embark.md`): the list holds its order while the pointer stays over it, and
 * sorts again when the pointer leaves it, at a key, or for another dwarf.
 */
import { describe, expect, it } from 'vitest';
import { EmbarkScreen } from '@ui/screens/embark';
import type { CellPointer } from '@ui/screen';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const COLS = 100;
const ROWS = 45;

function screen(): EmbarkScreen {
  const s = new EmbarkScreen(registry, 't1242-embark', { name: 'Greenhollow', peril: 0, tempC: 12 }, { embark: () => {}, back: () => {} }, keymap, strings);
  // The play-test's dwarf: Medicine 4 over Crafting 3, and nothing else.
  const d = s.session.party[0]!;
  for (const skill of Object.keys(d.skills)) s.session.apply({ type: 'SetSkill', dwarf: 0, skill, level: 0 });
  s.session.apply({ type: 'SetSkill', dwarf: 0, skill: 'medicine', level: 4 });
  s.session.apply({ type: 'SetSkill', dwarf: 0, skill: 'crafting', level: 3 });
  return s;
}

const at = (col: number, row: number): CellPointer => ({ col, row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
const level = (s: EmbarkScreen, id: string): number => s.session.party[0]?.skills[id] ?? 0;

/** The screen drawn, and the cell of the `[+]` (or `[-]`) on the row that names `name`. */
function plusOf(s: EmbarkScreen, name: string, control = '[+]'): CellPointer {
  const surf = surface(COLS, ROWS);
  s.draw(surf);
  const lines = surf.lines();
  const row = lines.findIndex((line) => new RegExp(`^(?:[▶►] | {2})${name}\\b`).test(line.slice(32)));
  expect(row, name).toBeGreaterThan(0);
  return at((lines[row] as string).indexOf(control, 32) + 1, row);
}

/** The skill names in the order drawn. */
function order(s: EmbarkScreen): string[] {
  const surf = surface(COLS, ROWS);
  s.draw(surf);
  return s.visibleSkills().slice(0, 3).map((row) => row.name);
}

describe('T-1242 the embark skill rows hold still under the pointer', () => {
  it('two clicks on Crafting\'s [+] at one spot raise Crafting to 5; Medicine stays at 4', () => {
    const s = screen();
    expect(order(s).slice(0, 2)).toEqual(['Medicine', 'Crafting']);
    const plus = plusOf(s, 'Crafting');
    s.pointerDown(plus);
    s.pointerMove(plus);
    s.draw(surface(COLS, ROWS));
    s.pointerDown(plus);
    expect(level(s, 'crafting')).toBe(5);
    expect(level(s, 'medicine')).toBe(4);
    // Still under the pointer, still in the clicked order, the cursor on Crafting.
    expect(order(s).slice(0, 2)).toEqual(['Medicine', 'Crafting']);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe('crafting');
  });

  it('the list sorts again when the pointer leaves it, and at a key', () => {
    const s = screen();
    const plus = plusOf(s, 'Crafting');
    s.pointerDown(plus);
    s.pointerDown(plus);
    expect(order(s).slice(0, 2)).toEqual(['Medicine', 'Crafting']);
    s.pointerMove(at(5, 2));
    expect(order(s).slice(0, 2)).toEqual(['Crafting', 'Medicine']);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe('crafting');
    // Held again by two clicks on [-], let go by a key; the cursor follows its skill.
    const minus = plusOf(s, 'Crafting', '[-]');
    s.pointerDown(minus);
    s.pointerDown(minus);
    expect(level(s, 'crafting')).toBe(3);
    expect(order(s).slice(0, 2)).toEqual(['Crafting', 'Medicine']);
    s.key(press('Tab'));
    expect(s.focus).toBe('skills');
    expect(order(s).slice(0, 2)).toEqual(['Medicine', 'Crafting']);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe('crafting');
  });

  it('a skill clicked down to 0 keeps its row until the pointer leaves', () => {
    const s = screen();
    const minus = plusOf(s, 'Crafting', '[-]');
    for (let k = 0; k < 3; k += 1) s.pointerDown(minus);
    expect(level(s, 'crafting')).toBe(0);
    expect(order(s).slice(0, 2)).toEqual(['Medicine', 'Crafting']);
    s.pointerMove(at(5, 2));
    expect(s.skillGroups().trained).toBe(1);
    expect(order(s)[0]).toBe('Medicine');
    expect(order(s)[1]).not.toBe('Crafting');
  });
});
