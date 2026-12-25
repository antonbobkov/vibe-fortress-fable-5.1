/**
 * Play-test 35: the Thane's wish for fine meals read "met" at 25 of 20, was eaten down, and was judged
 * missed at the season's end. A wish once met is judged then, once, and stays met for its season
 * (`10` § The Thane's whim).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { TestWorld } from '../scenarios/test-world';
import { strings } from './ui/ui-fixture';

const Z = 25;
const SEASON = TICKS_PER_DAY * DAYS_PER_SEASON;

function wished(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: SEASON - TICKS_PER_DAY });
  w.digRoom(10, 10, Z, 14, 8);
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z) });
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  w.dwarves.whim = { id: 'whim_fine_meal', setTick: 0 };
  return w;
}

describe('T-1552 wish-stays-met: a wish once met stays met', () => {
  it('the hour the store holds enough it is judged met, once, and eating it down does not undo it', () => {
    const w = wished('wish-met');
    w.step(TICKS_PER_HOUR);
    expect(w.events('WhimJudged')).toEqual([]);
    const meals = w.spawnItem('fine_meal', 'boar_meat', w.index(14, 12, Z), 25);
    w.step(TICKS_PER_HOUR + 1);
    expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_fine_meal', met: true })]);
    w.items.destroy(meals, 'eaten');
    // Saved with the whim: a load does not judge it again.
    w.replaceGame(roundTrip(w.game).game);
    const view = w.readers.of<DwarvesReader>('10').whim()!;
    expect(view).toMatchObject({ met: true, done: true, have: 15 });
    expect(whimLine({ readers: w.readers, registry: w.game.registry, strings } as PanelContext, view))
      .toBe('The Thane wished for fine meals for everyone: met, and it stays met. The next wish comes with the next season.');
    w.step(TICKS_PER_DAY);
    expect(w.events('SeasonChanged').length).toBe(1);
    expect(w.events('WhimJudged').length).toBeLessThanOrEqual(1);
    expect(w.events('WhimJudged').some((e) => e['met'] === false)).toBe(false);
  });

  it('never met, it is judged missed at the turn of the season as before', () => {
    const w = wished('wish-missed');
    w.step(2 * TICKS_PER_DAY + 2);
    expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ met: false })]);
  });
});
