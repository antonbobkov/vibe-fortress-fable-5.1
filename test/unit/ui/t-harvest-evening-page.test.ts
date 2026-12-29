/** 10 § The harvest evening in the units panel: its line, its page by key and from the log, and the answer. */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { FLAT_TEST_SPEC } from '@app/headless';
import { IDEA_Z as Z, ideaFixture } from './idea-fixture';
import { press } from './ui-fixture';

function summer(seed: string): ReturnType<typeof ideaFixture> {
  const f = ideaFixture(seed, FLAT_TEST_SPEC, (28 + 14) * TICKS_PER_DAY - 2);
  f.w.build('hearth', f.w.index(20, 20, Z), 'granite');
  f.w.build('still', f.w.index(8, 20, Z), 'granite');
  f.w.zone('farm_plot', [f.w.index(4, 4, Z), f.w.index(5, 4, Z)]);
  for (const [k, seedOf] of ['turnip', 'rye'].entries()) f.w.spawnItem('seed', seedOf, f.w.index(6 + k, 6, Z), 3);
  f.w.spawnItem('plant_food', 'barley', f.w.index(8, 6, Z), 4);
  f.w.until(() => f.w.events('HarvestOffered').length > 0, 2 * TICKS_PER_DAY);
  return f;
}

describe('the page of the harvest evening', () => {
  it('counts what is in, names what there is time for, and takes the answer', () => {
    const f = summer('harvest-page');
    f.screen.openPanel('units');
    expect(f.read().join(' ')).toContain('A harvest evening in 32 days? Your answer: [f]. Still wanted: rye, turnips and a drink of a new kind.');
    f.screen.key(press('f'));
    expect(f.screen.keyContexts()).toContain('midwinter');
    f.w.spawnItem('plant_food', 'turnip', f.w.index(9, 6, Z), 5);
    f.w.step(1);
    const page = f.read();
    for (const row of ['The harvest evening', 'At sunset, in 32 days.', 'It asks for:  2 missing', 'x 4 rye  0 of 4', '√ 4 turnips  4 of 4', 'x 2 drinks of a new kind  0 of 2',
      '[y] Call it', '[x] Let it go  costs nothing', '[Esc] Back']) expect(page).toContain(row);
    f.screen.key(press('y'));
    f.w.step(1);
    expect(f.sent).toEqual([{ type: 'AnswerHarvest', answer: 'yes' }]);
    expect(f.read()).toContain('[x] Call it off  costs nothing');
    f.screen.key(press('Esc'));
    expect(f.read().join(' ')).toContain('The harvest evening is in 32 days: [f]. Still wanted: rye and a drink of a new kind.');
    f.screen.key(press('f'));
    f.screen.key(press('x'));
    f.w.step(1);
    expect(f.sent.at(-1)).toEqual({ type: 'AnswerHarvest', answer: 'no' });
    expect(f.read().join(' ')).toContain('No harvest evening this year. [f] calls one after all.');
  });

  it('opens from the offer\'s line in the log', () => {
    const f = summer('harvest-log');
    f.told(f.w.events('HarvestOffered')[0]!);
    f.screen.openPanel('log');
    f.render();
    f.screen.key(press('ArrowUp'));
    f.screen.key(press('Enter'));
    expect(f.read()).toContain('[y] Call it');
  });
});
