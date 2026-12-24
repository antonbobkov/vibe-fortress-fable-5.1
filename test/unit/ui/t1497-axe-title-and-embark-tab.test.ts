/**
 * T-1497: a profession's title holds no note of the document's, and `Tab` on the embark screen's
 * Dwarves tab goes round the dwarves, the skills and the find field (`ui-screens/embark.md` § Finding things).
 */
import { describe, expect, it } from 'vitest';
import { EmbarkScreen } from '@ui/screens/embark';
import { keymap, press, registry, strings } from './ui-fixture';

describe('T-1497', () => {
  it('no title of a skill holds a bracket, a colon or a note, and an axe fighter is an Axedwarf', () => {
    const skills = registry.table<{ id: string; profession: string | null; military: string | null }>('skills');
    for (const id of skills.ids()) {
      const row = skills.byId(id);
      for (const title of [row?.profession, row?.military]) if (title !== null) expect(title, id).toMatch(/^[A-Z][a-z]+( [a-z]+)?$/);
    }
    expect(skills.byId('axe')?.profession).toBe('Axedwarf');
    expect(skills.byId('pick')?.profession).toBe('Miner');
  });

  it('Tab reaches the dwarves from the find field, the find kept; Shift+Tab goes back to the skills', () => {
    const s = new EmbarkScreen(registry, 't1497-embark', { name: 'Greenhollow', peril: 0, tempC: 12 }, { embark: () => {}, back: () => {} }, keymap, strings);
    const at: string[] = [s.focus];
    for (let k = 0; k < 3; k += 1) {
      s.key(press('Tab'));
      at.push(s.focus);
      if (s.focus === 'filter') for (const letter of 'min') s.key(press(letter));
    }
    expect(at).toEqual(['party', 'skills', 'filter', 'party']);
    expect(s.skillFind.value).toBe('min');
    s.key(press('Tab'));
    s.key(press('Tab'));
    expect(s.focus).toBe('filter');
    s.key(press('Tab', { shift: true }));
    expect(s.focus).toBe('skills');
    s.key(press('Tab', { shift: true }));
    expect(s.focus).toBe('party');
  });
});
