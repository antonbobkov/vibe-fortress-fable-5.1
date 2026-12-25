/**
 * T-1638, 21 § Evaluation and § Player-facing behavior: word of a great feast lifts the wealth that spring's newcomers
 * ask; a hall fallen below the mark it stood at is told in late winter; the hint about hall spirit follows a skip for spirit only.
 */
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { DwarvesSystem } from '@systems/dwarves';
import type { ImmigrationSystem } from '@systems/immigration';
import type { ImmigrationReader } from '@systems/immigration/reader';
import type { ItemsReader } from '@systems/items';
import type { MoraleSystem } from '@systems/morale';
import { AnnouncementLog } from '@ui/announcements';
import { WEALTH_FELL_DAYS } from '@ui/constants';
import { HintEngine } from '@ui/hints';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

function initCtx(w: TestWorld, id: string) {
  return { world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor(id), readers: w.readers, register: w.game.world.registrations };
}

/** Seven content dwarves after two waves (the mark is 4,000 ☼), in the last winter days of year 1. */
function hall(seed: string, great: boolean): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR - 4 });
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  w.step(1);
  const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
  morale.deserialize({ ...morale.serialize(), hallSpirit: 60, hallSpiritTier: 2 }, initCtx(w, '15'));
  const im = w.game.world.scheduler.byId('21') as ImmigrationSystem;
  im.deserialize({ ...im.serialize(), wavesSoFar: 2, guaranteedDone: [true, true] }, initCtx(w, '21'));
  if (great) (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'held', great: 1 });
  return w;
}

function setWealth(w: TestWorld, to: number): void {
  w.game.world.emit({ type: 'BuildingCompleted', id: 0, value: to - w.readers.of<ItemsReader>('13').wealth() } as unknown as GameEvent);
  w.step(1);
}

describe('T-1638 a great feast and the hall\'s wealth', () => {
  it('word of a great feast lifts the wealth asked in that spring', () => {
    const plain = hall('t1638-word', false);
    setWealth(plain, 3626);
    expect(plain.readers.of<ImmigrationReader>('21').wealthBar()).toEqual({ wealth: 3626, need: 4000 });
    plain.until(() => plain.events('ImmigrationSkipped').length > 0, 10);
    expect(plain.events('ImmigrationSkipped')[0]).toMatchObject({ reason: 'wealth' });

    const heard = hall('t1638-word', true);
    setWealth(heard, 3626);
    const im = heard.readers.of<ImmigrationReader>('21');
    expect(im.wealthBar().need).toBe(0);
    expect(im.eligibility()).toMatchObject({ eligible: true, reasons: [] });
    // Summer asks again.
    expect(im.eligibility({ season: 1, year: 2 }).reasons).toEqual(['wealth']);
  });

  it('late in winter the log tells once that the hall fell below the mark it stood at', () => {
    const w = hall('t1638-fell', false);
    const log = new AnnouncementLog(strings, w.game.registry);
    const ui = defaultUiState(0);
    const day = (n: number): number => (3 * DAYS_PER_SEASON + n - 1) * TICKS_PER_DAY;
    const late = DAYS_PER_SEASON - WEALTH_FELL_DAYS + 1;
    setWealth(w, 3626);
    // It never stood there: nothing to tell.
    expect(log.wealthFellAlert(w.readers, day(late), ui)).toBeNull();
    setWealth(w, 4682);
    expect(log.wealthFellAlert(w.readers, day(3), ui)).toBeNull();
    setWealth(w, 3626);
    expect(log.wealthFellAlert(w.readers, day(late - 1), ui)).toBeNull();
    const loaded = defaultUiState(0);
    fromSaved(loaded, toSaved(ui, []));
    expect(log.wealthFellAlert(w.readers, day(late), loaded)?.line.text)
      .toBe('The hall is worth 3,626 ☼ now, and newcomers ask 4,000 ☼: none will set out in spring unless it rises.');
    expect(log.wealthFellAlert(w.readers, day(late + 1), loaded)).toBeNull();
  });

  it('the hint about hall spirit follows a skip for spirit, not for luck or wealth', () => {
    const w = hall('t1638-hint', false);
    const ui = defaultUiState(0);
    const hints = new HintEngine(registry, ui, new AnnouncementLog(strings, w.game.registry));
    for (const reason of ['luck', 'wealth', 'cap']) hints.onEvents([{ type: 'ImmigrationSkipped', reason } as unknown as GameEvent], w.readers, true);
    expect([...ui.hintPending, ...ui.hintsShown]).not.toContain('hint_immigration');
    hints.onEvents([{ type: 'ImmigrationSkipped', reason: 'spirit' } as unknown as GameEvent], w.readers, true);
    expect([...ui.hintPending, ...ui.hintsShown]).toContain('hint_immigration');
  });
});
