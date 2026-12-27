/**
 * T-1394 (play-test 28): a whim the Thane did not get last season is not wished again the next, if
 * another row is possible, and none is wished if none is; the line of a whim of a quality names the
 * skill that makes it and the best the fortress has (`10` § The Thane's whim).
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { whimFacts, whimPossible, whimRows } from '@systems/dwarves/whims';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { TestWorld } from '../scenarios/test-world';
import { strings } from './ui/ui-fixture';

const Z = 25;
const SEASON = TICKS_PER_DAY * DAYS_PER_SEASON;

function world(seed: string, skills: Record<string, number> = {}): { w: TestWorld; thane: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: SEASON - 5 });
  w.digRoom(10, 10, Z, 14, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z), skills });
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  w.build('hearth', w.index(14, 12, Z), 'granite');
  return { w, thane };
}

function possible(w: TestWorld, thane: EntityId): string[] {
  const facts = whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities);
  return whimRows(w.game.registry).filter((row) => whimPossible(w.readers, w.game.registry, row, facts, thane)).map((row) => row.id);
}

describe('T-1394 a whim not met is not wished the next season', () => {
  it('not met, with another row possible: the other is drawn', () => {
    const { w, thane } = world('t1394-other');
    w.spawnItem('statue', 'granite', w.index(20, 16, Z));
    expect(possible(w, thane).sort()).toEqual(['whim_hall_tier', 'whim_statue_hall']);
    w.dwarves.whim = { id: 'whim_hall_tier', setTick: 0, target: 5 };
    w.step(10 + TICKS_PER_DAY);
    expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_hall_tier', met: false })]);
    expect(w.events('WhimSet')).toEqual([expect.objectContaining({ whimId: 'whim_statue_hall' })]);
  });

  it('not met, and the only row possible: no whim this season, nor the season after while it is no nearer (T-1774)', () => {
    const { w, thane } = world('t1394-none');
    expect(possible(w, thane)).toEqual(['whim_hall_tier']);
    w.dwarves.whim = { id: 'whim_hall_tier', setTick: 0, target: 5 };
    w.step(10 + TICKS_PER_DAY);
    expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_hall_tier', met: false })]);
    expect(w.events('WhimSet')).toEqual([]);
    expect(w.readers.of<DwarvesReader>('10').whim()).toBeNull();
    w.newSeason(2);
    w.step(1);
    expect(w.events('WhimSet')).toEqual([]);
    expect(w.events('WhimNone')).toContainEqual(expect.objectContaining({ whimId: 'whim_hall_tier' }));
  });
});

describe('T-1394 the fine-work whim names the skill', () => {
  function ctxOf(w: TestWorld): PanelContext {
    return { readers: w.readers, registry: w.game.registry, strings,
      submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
      focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false } as PanelContext;
  }

  it('a fine table and chair: the skill that makes fine work half the time, and the fortress\'s best maker', () => {
    const { w } = world('t1394-line', { carpentry: 5 });
    w.spawnDwarf({ at: w.index(13, 16, Z), skills: { masonry: 3 } });
    w.dwarves.whim = { id: 'whim_fine_furniture', setTick: SEASON };
    const view = w.readers.of<DwarvesReader>('10').whim();
    expect(view).toMatchObject({ id: 'whim_fine_furniture', met: false });
    const line = whimLine(ctxOf(w), view!);
    expect(line).toMatch(/^The Thane wishes for a fine table and chair in the dining hall by the end of \w+: .*, not yet\. Made at .*\. /);
    expect(line).toMatch(/ Fine work comes half the time at skill 7; your best carpenter has 5\.$/);
  });

  it('a whim of no quality says nothing of skill', () => {
    const { w } = world('t1394-plain', { carpentry: 5 });
    w.dwarves.whim = { id: 'whim_lantern', setTick: SEASON };
    expect(whimLine(ctxOf(w), w.readers.of<DwarvesReader>('10').whim()!)).not.toContain('skill');
  });
});
