/**
 * T-1496: choosing on the embark screen (`ui-screens/embark.md` § Choosing). The skills and the
 * catalog keep one order whatever is chosen; what is not chosen is grey (name, number, price and
 * picture); a press anywhere on a row adds one, a right press takes one away, a held press repeats;
 * a skill's box sets its level; Start over empties the party and the wagon.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import type { CellPointer } from '@ui/screen';
import { ALL_VIEW, CHOSEN_VIEW, EmbarkScreen, START_OVER_OPTION } from '@ui/screens/embark';
import { offColour } from '@ui/screens/embark_lists';
import type { Surface } from '@ui/surface';
import { keymap, press, registry, strings, surface } from './ui-fixture';

function screen(clock: { now: number } = { now: 0 }): EmbarkScreen {
  return new EmbarkScreen(registry, 't1496-embark', { name: 'Greenhollow', peril: 1, tempC: 12 }, { embark: () => {}, back: () => {}, now: () => clock.now }, keymap, strings);
}

function draw(s: EmbarkScreen, mode: 'glyphs' | 'graphics' = 'glyphs'): Surface {
  const surf = surface(135, 66);
  surf.mode = mode;
  s.draw(surf);
  return surf;
}

const at = (col: number, row: number, button = 0): CellPointer => ({ col, row, button, shift: false, ctrl: false, alt: false, meta: false });

/** The row whose detail (from `from`) names `name`, and the column of `text` on it. */
function cell(surf: Surface, name: string, text = name, from = 0): { col: number; row: number } {
  const lines = surf.lines();
  const row = lines.findIndex((l) => l.slice(from).includes(`${name} `) && l.includes('[-]'));
  expect(row, name).toBeGreaterThan(0);
  const col = lines[row]!.indexOf(text, from);
  expect(col, text).toBeGreaterThanOrEqual(0);
  return { col, row };
}
const fg = (surf: Surface, p: { col: number; row: number }): number => surf.cells.get(p.col, p.row).fg;
const level = (s: EmbarkScreen, id: string, dwarf = 0): number => s.session.party[dwarf]?.skills[id] ?? 0;
const SKILLS_FROM = 32;

describe('T-1496 nothing moves', () => {
  it('the skills are A to Z for every dwarf, before and after points are set; the cursor keeps its skill', () => {
    const s = screen();
    const order = s.visibleSkills().map((r) => r.id);
    expect(s.visibleSkills().map((r) => r.name)).toEqual(s.visibleSkills().map((r) => r.name).sort((a, b) => a.localeCompare(b)));
    s.setSkill(0, 'mining', -1);
    s.skills.selected = order.indexOf('weaving');
    s.setFocus('skills');
    s.key(press('+'));
    expect(level(s, 'weaving')).toBe(1);
    s.key(press('PageDown'));
    expect(s.party.selected).toBe(1);
    expect(s.visibleSkills().map((r) => r.id)).toEqual(order);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe('weaving');
    s.key(press('PageUp'));
    s.key(press('PageUp'));
    expect(s.party.selected).toBe(s.session.party.length - 1);
    expect(draw(s).lines().join('\n')).not.toContain('Untrained');
  });

  it('Supplies opens on the whole catalog, animals too, in the catalog\'s order whatever is chosen', () => {
    const s = screen();
    s.setTab(1);
    expect(s.category).toBe(ALL_VIEW);
    const order = s.rows().map((r) => r.id);
    expect(order).toHaveLength(registry.table('embarkCatalog').ids().length);
    s.key(press('+'));
    s.key(press('End'));
    expect(s.rows().map((r) => r.id)).toEqual(order);
  });

  it('a line taken to 0 in Chosen stays, grey, until the pointer leaves the list or another key is pressed', () => {
    for (const leave of ['pointer', 'key'] as const) {
      const s = screen();
      s.setTab(1);
      s.setCategory(CHOSEN_VIEW);
      const ids = s.rows().map((r) => r.id);
      s.key(press('0'));
      expect(s.count(ids[0]!)).toBe(0);
      expect(s.rows().map((r) => r.id)).toEqual(ids);
      draw(s);
      s.pointerMove(at(5, 6));
      expect(s.rows()).toHaveLength(ids.length);
      if (leave === 'pointer') s.pointerMove(at(5, 0));
      else s.key(press('Tab'));
      expect(s.rows().map((r) => r.id)).toEqual(ids.slice(1));
    }
  });

  it('a find that ends leaves the cursor on the row it found', () => {
    const s = screen();
    s.setTab(1);
    s.key(press('/'));
    for (const ch of 'war dog') s.key(press(ch));
    s.key(press('Enter'));
    s.key(press('Esc'));
    expect(s.rows()[s.items.selected]?.id).toBe('e_war_dog');
  });
});

describe('T-1496 what is not chosen is grey', () => {
  it('names and numbers of skills, and names, prices and numbers of supplies; what is chosen is bright', () => {
    const s = screen();
    const skills = draw(s);
    const { dim, text, value } = skills.theme;
    const n = (name: string, digit: string): number => fg(skills, { ...cell(skills, name, '[-]', SKILLS_FROM), col: cell(skills, name, ` ${digit} `, SKILLS_FROM).col + 1 });
    expect(fg(skills, cell(skills, 'Mining', 'Mining', SKILLS_FROM))).toBe(text);
    expect(n('Mining', '5')).toBe(value);
    expect(fg(skills, cell(skills, 'Weaving', 'Weaving', SKILLS_FROM))).toBe(dim);
    expect(n('Weaving', '0')).toBe(dim);
    s.setTab(1);
    s.setFocus('name');
    const items = draw(s);
    expect(fg(items, cell(items, 'Iron pick'))).toBe(text);
    expect(fg(items, cell(items, 'Iron pick', '108'))).toBe(value);
    expect(fg(items, cell(items, 'Copper pick'))).toBe(dim);
    expect(fg(items, cell(items, 'Copper pick', '72'))).toBe(dim);
  });

  it('graphics mode fades the pictures, and the grey on a focused row\'s brass is lighter but not white', () => {
    const s = screen();
    s.setFocus('skills');
    s.skills.selected = 0;
    const surf = draw(s, 'graphics');
    const icon = (id: string): unknown => surf.marks.find((m) => m.kind === 'icon' && m.sprite === `icon:skill/${id}`);
    expect(icon('weaving')).toMatchObject({ faded: true });
    expect(icon('mining')).not.toHaveProperty('faded');
    const grey = offColour(surf, true) & 255;
    expect(grey).toBeGreaterThan(surf.theme.dim & 255);
    expect(grey).toBeLessThan(surf.theme.text & 255);
  });
});

describe('T-1496 one press', () => {
  it('on a row adds one, a right press takes one away, and [-] never adds', () => {
    const s = screen();
    s.setSkill(0, 'mining', -1);
    let surf = draw(s);
    const name = cell(surf, 'Weaving', 'Weaving', SKILLS_FROM);
    s.pointerDown(at(name.col, name.row));
    expect(level(s, 'weaving')).toBe(1);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe('weaving');
    s.pointerDown(at(name.col, name.row, 2));
    expect(level(s, 'weaving')).toBe(0);
    const minus = cell(surf, 'Weaving', '[-]', SKILLS_FROM);
    s.pointerDown(at(minus.col + 1, minus.row));
    expect(level(s, 'weaving')).toBe(0);
    s.setTab(1);
    surf = draw(s, 'graphics');
    const line = cell(surf, 'Copper pick');
    // The line's second row is the line too, and under the [-] it is the [-].
    s.pointerDown(at(line.col, line.row + 1));
    expect(s.count('e_pick_copper')).toBe(1);
    s.pointerDown(at(cell(surf, 'Copper pick', '[-]').col + 1, line.row + 1));
    expect(s.count('e_pick_copper')).toBe(0);
  });

  it('on a box sets that level, again one lower, and as far as the points reach', () => {
    const s = screen();
    s.session.apply({ type: 'SetSkill', dwarf: 0, skill: 'mining', level: 1 });
    const surf = draw(s);
    const first = cell(surf, 'Weaving', '·', SKILLS_FROM);
    s.pointerDown(at(first.col + 2, first.row));
    expect(level(s, 'weaving')).toBe(3);
    draw(s);
    s.pointerDown(at(first.col + 2, first.row));
    expect(level(s, 'weaving')).toBe(2);
    // Two points are left: the fifth box gets as far as 4.
    draw(s);
    s.pointerDown(at(first.col + 4, first.row));
    expect(level(s, 'weaving')).toBe(4);
    expect(s.flash).toBe(`${s.session.party[0]!.name} had only 2 points left.`);
  });

  it('held repeats until it is let go, leaves the row, or can add no more', () => {
    const clock = { now: 0 };
    const s = screen(clock);
    s.setTab(1);
    s.setFocus('items');
    const p = cell(draw(s), 'Bucket');
    const id = 'e_bucket';
    const had = s.count(id);
    s.pointerDown(at(p.col, p.row));
    clock.now = 200;
    draw(s);
    expect(s.count(id)).toBe(had + 1);
    clock.now = 400;
    draw(s);
    expect(s.count(id)).toBe(had + 2);
    s.pointerUp();
    clock.now = 2000;
    draw(s);
    expect(s.count(id)).toBe(had + 2);
  });
});

describe('T-1496 Start over', () => {
  it('empties the party and the wagon from the presets menu, asking first when there are edits', () => {
    const s = screen();
    s.setSkill(0, 'mining', -1);
    s.choosePreset(START_OVER_OPTION);
    expect(draw(s).lines().join('\n')).toContain('Start over with no skills and an empty wagon?');
    s.key(press('y'));
    expect(s.session.party.every((d) => Object.values(d.skills).every((n) => n === 0))).toBe(true);
    expect(s.session.supplies.every((l) => l.count === 0)).toBe(true);
    s.choosePreset('balanced');
    expect(s.session.total()).toBe(1478);
  });
});
