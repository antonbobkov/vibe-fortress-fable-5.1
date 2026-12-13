/**
 * T-1172: the labor manager's row 2 names the dwarf and the cell under the cursor. On a grid of 60
 * columns or fewer it was cut at its end, so the priority and the skill went first; and the name
 * column could cut "N of M marked". Now the profession, then the dwarf's name, give way (the name
 * cut with `»`), the cell's facts stay whole, the whole line is in the row's tooltip, and the name
 * column is wide enough for the count at its widest (`ui-screens/panels.md` § Labor manager).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { infoLine, LaborManagerScreen } from '@ui/screens/labor_manager';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function screen(count: number): LaborManagerScreen {
  const w = new TestWorld({ seed: 't1172', world: 'flat-test', embark: 'none' });
  for (let k = 0; k < count; k += 1) {
    w.spawnDwarf({ at: w.index(10 + (k % 40), 10 + Math.floor(k / 40), z), name: `Vera${String(k).padStart(2, '0')} Deepmarkovna`, ageYears: 30 });
  }
  return new LaborManagerScreen({ readers: w.readers, registry: w.game.registry, strings, submit: (c) => w.submit(c), back: () => {} });
}

describe('T-1172 the labor manager keeps the cursor cell\'s facts on a narrow grid', () => {
  for (const mode of ['glyphs', 'graphics'] as const) {
    for (const [cols, rows] of [[53, 33], [56, 32], [60, 33]] as const) {
      it(`${mode}, ${cols} × ${rows}: row 2 has the labor, its state, priority and skill whole; "N of M marked" is whole`, () => {
        const m = screen(20);
        const s = surface(cols, rows);
        s.mode = mode;
        m.draw(s);
        const lines = s.lines();
        const info = (lines[1] ?? '').trimEnd();
        expect(info, info).toMatch(/: (on|off) · priority \d · (no skill|skill \d+ \([A-Za-z]+\))$/u);
        expect(info).toContain('Vera00');
        expect(Array.from(info).length).toBeLessThanOrEqual(cols - 1);
        // The whole line is the row's tooltip.
        expect(s.tooltips.some((tip) => tip.rect.row === 1 && tip.text.includes('Vera00 Deepmarkovna'))).toBe(true);
        expect(lines[2]).toContain('0 of 20 marked');
      });
    }
  }

  it('at 80 columns row 2 is as written, with no tooltip of it', () => {
    const m = screen(20);
    const s = surface(80, 42);
    m.draw(s);
    const info = (s.lines()[1] ?? '').trim();
    expect(info).toMatch(/^Vera00 Deepmarkovna, \S.* · .*: (on|off) · priority \d · /u);
    expect(info).not.toContain('»');
    expect(s.tooltips.some((tip) => tip.rect.row === 1 && tip.rect.col === 1)).toBe(false);
  });

  it('the profession goes first, then the name is cut, then the line is the cell alone', () => {
    const who = ['Vera Deepmark, Miner', 'Vera Deepmark'];
    const cell = 'Animal care: on · priority 5 · no skill';
    expect(infoLine(strings, who, cell, 80)).toBe(`Vera Deepmark, Miner · ${cell}`);
    expect(infoLine(strings, who, cell, 56)).toBe(`Vera Deepmark · ${cell}`);
    expect(infoLine(strings, who, cell, 51)).toBe(`Vera Dee» · ${cell}`);
    expect(infoLine(strings, who, cell, 44)).toBe(cell);
    expect(infoLine(strings, who, cell, 30)).toBe('Animal care: on · priority 5 »');
  });
});
