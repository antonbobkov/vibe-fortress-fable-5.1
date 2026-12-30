/** T-1584, 10 § The midwinter feast in the units panel: its line, its page by key, by mouse and from the log, and the answer. */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { FLAT_TEST_SPEC } from '@app/headless';
import { IDEA_Z as Z, ideaFixture } from './idea-fixture';
import { press } from './ui-fixture';

type Fixture = ReturnType<typeof ideaFixture>;

function winter(seed: string): Fixture {
  const f = ideaFixture(seed, FLAT_TEST_SPEC, (84 + 3) * TICKS_PER_DAY - 2);
  f.w.build('hearth', f.w.index(20, 20, Z), 'granite');
  f.w.spawnItem('drink', 'cavewheat', f.w.index(6, 6, Z), 7);
  return f;
}

describe('T-1584 the page of the midwinter feast', () => {
  it('is there from the offer on, shows what is wanting and how to come by it, and takes the answer', () => {
    const f = winter('t1584-page');
    f.screen.openPanel('units');
    // Before the offer [f] is no key of the panel's.
    expect(f.read().join(' ')).not.toContain('midwinter');
    f.w.until(() => f.w.events('MidwinterOffered').length > 0, 2 * TICKS_PER_DAY);
    f.screen.openPanel('units');
    expect(f.read().join(' ')).toContain('A midwinter feast in 10 days? Your answer: [f]. Short of 1 good meal and 1 table seat.');
    f.screen.key(press('f'));
    expect(f.screen.keyContexts()).toContain('midwinter');
    const page = f.read();
    for (const row of ['The midwinter feast', 'At sunset, in 10 days.', 'It takes, for 1:  2 missing', '√ 5 drinks  have 7', 'x 1 good meal  have 0, 1 short', 'x 1 table seat  have 0, 1 short',
      'A chair beside a table, in', 'As things stand: a poor feast,', '[y] Call it', '[x] Let it go  costs nothing', '[Esc] Back']) expect(page).toContain(row);
    expect(page.join(' ')).toContain('It uses them up, and would leave 0 good meals and 2 drinks, about 6 days for 1 dwarf.');
    expect(page.join(' ')).toMatch(/Made at a kitchen/i);

    f.screen.key(press('y'));
    f.w.step(1);
    expect(f.sent).toEqual([{ type: 'AnswerMidwinter', answer: 'yes' }]);
    expect(f.read()).toContain('[x] Call it off  costs nothing');
    f.screen.key(press('Esc'));
    expect(f.read().join(' ')).toContain('The midwinter feast is in 10 days [f].');
    f.screen.key(press('f'));
    f.screen.key(press('x'));
    f.w.step(1);
    expect(f.sent.at(-1)).toEqual({ type: 'AnswerMidwinter', answer: 'no' });
    expect(f.read()).toContain('No midwinter feast this year [f].');
  });

  it('opens from the offer\'s line in the log while it may be answered', () => {
    const f = winter('t1584-log');
    f.w.until(() => f.w.events('MidwinterOffered').length > 0, 2 * TICKS_PER_DAY);
    f.told(f.w.events('MidwinterOffered')[0]!);
    f.screen.openPanel('log');
    f.render();
    f.screen.key(press('ArrowUp'));
    f.screen.key(press('Enter'));
    expect(f.screen.keyContexts()).toContain('midwinter');
    expect(f.read()).toContain('[y] Call it');
  });
});
