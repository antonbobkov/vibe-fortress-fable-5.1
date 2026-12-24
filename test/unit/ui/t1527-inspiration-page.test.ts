/**
 * T-1527, `10` § Inspiration in the units panel: the section under the dwarves, the page of one idea
 * and its answers by key and by mouse, the mark after the name, and the dwarf's view in Look.
 */
import { describe, expect, it } from 'vitest';
import { IDEA, IDEA_Z as z, ideaFixture } from './idea-fixture';
import { fgOfText, hexOf, press, theme } from './ui-fixture';

type Fixture = ReturnType<typeof ideaFixture>;
const TICKS_A_DAY = 1200;
const COLDWARD = { ...IDEA.design, type: 'gauntlets', material: 'steel', name: 'Coldward' };

function open(f: Fixture): void {
  f.screen.openPanel('units');
  f.screen.key(press('v'));
  f.screen.key(press('Enter'));
}

/** A press of the left button on some text of the sidebar. */
function clickOn(f: Fixture, text: string): void {
  const lines = f.render().lines();
  const row = lines.findIndex((l) => l.includes(text, f.left));
  const col = (lines[row] ?? '').indexOf(text, f.left);
  expect(row, text).toBeGreaterThanOrEqual(0);
  f.screen.pointerDown({ col, row, x: 0, y: 0, button: 0, shift: false, ctrl: false } as never);
}

describe('T-1527 the page of an idea', () => {
  it('shows it whole, in the order of the pick, with every line it is short of and the bench among them', () => {
    const f = ideaFixture('t1527-page');
    f.have();
    open(f);
    const text = f.read();
    const at = text.indexOf('Brynja Coldhammer is inspired');
    expect(text.slice(at, at + 8)).toEqual(['Brynja Coldhammer is inspired', 'Expert weaponsmith', 'Stormfell, a bronze great axe', 'Exceptional or better',
      expect.stringMatching(/^Worth [\d,]+ ☼ or more$/), 'Strength  6', 'Old edge  3', 'Its blows do 50% more damage.']);
    for (const line of ['It takes  3 missing', '√ 6 bronze bars  have 9', 'x 1 totem  have 0, 1 short', '√ 2 oak logs *  have 31', 'x 2 fuel  have 0, 2 short', 'x a forge  none stands ready', 'Answer within 28 days.',
      '[n] Not now  asks once more', '[x] No  it is gone']) expect(text).toContain(line);
    expect(text.some((l) => /^\[y\] Yes  held for 25\d days$/.test(l))).toBe(true);
    f.w.build('forge', f.w.index(20, 12, z), 'granite');
    f.w.step(1);
    expect(f.read()).toContain('√ a forge  ready');
    expect(f.read()).toContain('It takes  2 missing');
  });

  it('takes not now once, then yes and stays, and a no asks once', () => {
    const f = ideaFixture('t1527-keys');
    const idea = f.have();
    open(f);
    expect(f.screen.keyContexts()).toContain('inspiration');
    f.screen.key(press('n'));
    f.w.step(1);
    expect(f.sent).toEqual([{ type: 'AnswerInspiration', inspirationId: 1, answer: 'later' }]);
    // Back at the list, the cursor on the idea.
    expect(f.read()).toContain('Inspirations: 1  [Enter] read');
    f.screen.key(press('Enter'));
    expect(f.read().join('\n')).not.toContain('Not now');
    f.screen.key(press('n'));
    expect(f.sent).toHaveLength(1);
    f.screen.key(press('y'));
    f.w.step(1);
    expect(idea.state).toBe('held');
    const text = f.read();
    expect(text).toContain('Brynja Coldhammer holds an idea');
    expect(text.some((l) => /^Held for 25\d more days\.$/.test(l))).toBe(true);
    expect(text).toContain('[x] Give it up  it is gone');
    f.screen.key(press('x'));
    expect(f.asked).toMatchObject([{ id: 'c_inspiration_no', params: { dwarf: 'Brynja Coldhammer', name: 'Stormfell' } }]);
    f.asked[0]?.answer(false);
    expect(f.sent).toHaveLength(2);
    f.asked[0]?.answer(true);
    f.w.step(1);
    expect(f.inspirations.all).toEqual([]);
    expect(f.asked).toHaveLength(1);
    expect(f.read().join('\n')).not.toContain('Inspirations');
  });

  it('the mouse does all of it: the row, the answers and the way back', () => {
    const f = ideaFixture('t1527-mouse');
    f.have();
    f.screen.openPanel('units');
    clickOn(f, 'Stormfell');
    clickOn(f, '[Esc]');
    expect(f.read().join('\n')).toContain('Inspirations: 1');
    clickOn(f, 'Stormfell');
    clickOn(f, '[y]');
    expect(f.sent).toEqual([{ type: 'AnswerInspiration', inspirationId: 1, answer: 'yes' }]);
  });
});

describe('T-1527 the section under the dwarves', () => {
  it('is not there without an idea, and [v] says why', () => {
    const f = ideaFixture('t1527-none');
    f.screen.openPanel('units');
    expect(f.read().join('\n')).not.toContain('Inspirations');
    f.screen.key(press('v'));
    expect(f.render().lines().join('\n')).toContain('Nobody is inspired.');
    expect(f.screen.units.ideas).toBeNull();
  });

  it('lists those that wait first, with what each is short of and its days, and who rests; Esc goes back a step at a time', () => {
    const f = ideaFixture('t1527-list');
    f.have({ id: 2, state: 'held', holdUntil: 160 * TICKS_A_DAY, design: COLDWARD, needs: [{ match: 'bar', material: 'bronze', count: 6, part: 'stuff' }] });
    f.have();
    f.inspirations.rest.set(f.smith, 40 * TICKS_A_DAY);
    f.screen.openPanel('units');
    const text = f.read();
    const at = text.indexOf('Inspirations: 2  [v] go');
    expect(text.slice(at + 1, at + 3)).toEqual(['Stormfell, a bronze great axe', 'Brynja Coldhammer  your answer?']);
    expect(text.slice(at + 3).join(' ')).toMatch(/^needs 1 totem, 2 fuel,\s+28 days a forge Coldward, a pair of steel gauntlets Brynja Coldhammer\s+held needs 2 fuel, a forge\s+160 days Resting: Brynja Coldhammer, 40 days/);
    f.screen.key(press('v'));
    f.screen.key(press('↓'));
    f.screen.key(press('Enter'));
    expect(f.read().join(' ')).toContain('Coldward, a pair of steel gauntlets');
    expect(f.screen.units.idea).toBe(2);
    f.screen.key(press('Esc'));
    expect([f.screen.units.idea, f.screen.units.ideas]).toEqual([null, { selected: 1 }]);
    f.screen.key(press('Esc'));
    expect([f.screen.ui.panel, f.screen.units.ideas]).toEqual(['units', null]);
  });

  it('marks the name of the one who has it', () => {
    const f = ideaFixture('t1527-mark');
    f.screen.openPanel('units');
    expect(f.read().join('\n')).not.toContain('Coldhammer *');
    f.have({ state: 'held', holdUntil: 160 * TICKS_A_DAY });
    expect(f.read().join('\n')).toContain('Coldhammer *');
  });
});

describe('T-1527 the dwarf in Look', () => {
  it('says what it has in mind, until when and what is missing, and its name opens the page', () => {
    const f = ideaFixture('t1527-look');
    f.have();
    f.screen.inspectCreature(f.smith);
    const text = f.read();
    const at = text.indexOf('Inspiration');
    expect(text.slice(at + 1, at + 3)).toEqual(['Stormfell, a bronze great axe', 'Answer within 28 days.']);
    expect(text.slice(at + 3, at + 5).join(' ')).toMatch(/^It still wants 1 totem, 2 fuel, a forge\./);
    const s = f.render();
    expect(fgOfText(s, s.lines().findIndex((l) => l.includes('It still wants')), 'It still wants')).toBe(hexOf(theme.bad));
    clickOn(f, 'Stormfell');
    expect(f.read()).toContain('Brynja Coldhammer is inspired');
    f.screen.key(press('Backspace'));
    expect(f.screen.ui.panel).toBe('look');
  });
});
