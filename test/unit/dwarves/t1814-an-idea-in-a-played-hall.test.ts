/**
 * T-1814: an idea comes to a hand of level 7 from Year 3 on, to a master at any time (`10` § Inspiration), and a hall in
 * which nobody is on the way there is told of it in the autumn of Year 2 (`hint_master`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import { INSPIRE_BASE_PERMILLE, INSPIRE_FROM_YEAR, INSPIRE_LEVEL_PERMILLE, INSPIRE_MASTER_LEVEL, INSPIRE_MIN_LEVEL } from '@systems/dwarves/constants';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const YEAR = 112 * TICKS_PER_DAY;

function hall(seed: string, level: number, folk = 1): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < folk; k += 1) w.spawnDwarf({ at: w.index(10 + (k % 8), 10 + Math.floor(k / 8), Z), ageYears: 40, skills: { masonry: k === 0 || folk < 12 ? level : 1 } });
  w.spawnItem('raw_stone', 'granite', w.index(20, 10, Z), 30);
  w.step(1);
  return w;
}
const ideas = (w: TestWorld): number => w.readers.of<DwarvesReader>('10').inspirations().length;
/** So many seasons turn, in the year the calendar stands at. */
const seasons = (w: TestWorld, n: number): number => { for (let k = 0; k < n && ideas(w) === 0; k += 1) w.newSeason(); return ideas(w); };

describe('T-1814 an idea in a played hall', () => {
  it('comes to a hand of level 7 from Year 3 on, and to a master before it', () => {
    expect([INSPIRE_MIN_LEVEL, INSPIRE_MASTER_LEVEL, INSPIRE_FROM_YEAR]).toEqual([7, 12, 3]);
    expect(INSPIRE_BASE_PERMILLE + INSPIRE_LEVEL_PERMILLE * (INSPIRE_MASTER_LEVEL - INSPIRE_MIN_LEVEL)).toBe(400);
    const w = hall('t1814-idea', 7);
    expect(seasons(w, 40)).toBe(0);
    w.game.world.calendar.setTick((INSPIRE_FROM_YEAR - 1) * YEAR + 100);
    expect(seasons(w, 40)).toBe(1);
    expect(seasons(hall('t1814-master', 12), 40)).toBe(1);
    const low = hall('t1814-low', 6);
    low.game.world.calendar.setTick((INSPIRE_FROM_YEAR - 1) * YEAR + 100);
    expect(seasons(low, 40)).toBe(0);
  });

  it('of a hall with many good hands comes every other season at most, but for its masters', () => {
    const w = hall('t1814-many', 7, 6);
    const { inspirations } = w.game.world.scheduler.byId('10') as DwarvesSystem;
    const came: number[] = [];
    w.game.world.calendar.setTick(2 * YEAR + 100);
    for (let k = 0; k < 24; k += 1) {
      w.game.world.calendar.setTick(2 * YEAR + 28 * k * TICKS_PER_DAY + 100);
      const was = inspirations.all.length;
      w.newSeason();
      if (inspirations.all.length > was) { came.push(k); inspirations.all.length = 0; }
    }
    expect(came.length).toBeGreaterThan(2);
    for (let k = 1; k < came.length; k += 1) expect((came[k] as number) - (came[k - 1] as number)).toBeGreaterThanOrEqual(2);
  });

  it('a hall with nobody on the way is told once, in the autumn of Year 2; one with a hand at a craft never', () => {
    const told = (level: number, day: number, folk = 12): boolean => {
      const w = hall(`t1814-hint-${level}`, level, folk);
      const ui = defaultUiState(Z);
      w.game.world.calendar.setTick(day * TICKS_PER_DAY);
      new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry)).onEvents([{ type: 'HourPassed' } as unknown as GameEvent], w.readers);
      return ui.hintsShown.includes('hint_master');
    };
    expect(told(4, 167)).toBe(false);
    expect(told(4, 168)).toBe(true);
    expect(told(4, 230)).toBe(true);
    expect(told(5, 168)).toBe(false);
    expect(told(4, 168, 11)).toBe(false);
  });
});
