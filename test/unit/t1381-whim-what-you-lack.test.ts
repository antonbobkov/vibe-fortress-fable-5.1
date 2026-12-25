/**
 * T-1381: the Thane's whim asks for what the fortress is short of (`10` § The Thane's whim, the draw).
 * A `stock` row is not drawn when its units lying in the fortress reach its count: those in stock, and
 * those held there for the moment (forbidden, reserved by a job, at the trade depot). A dwarf's own
 * do not count. With every row already had, nothing is drawn that season.
 */
import { describe, expect, it } from 'vitest';
import { ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { whimFacts, whimHad, whimMet, whimPossible, whimRows } from '@systems/dwarves/whims';
import { TestWorld } from '../scenarios/test-world';

const Z = 25;
const SEASON = TICKS_PER_DAY * DAYS_PER_SEASON;

/** A dug room with a Thane (no hearth, so no hall whim), and cheese: `loose` units in stock and `held` more in a second stack. */
function hall(seed: string, loose: number, held: number): { w: TestWorld; thane: EntityId; stack: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: SEASON + 5 });
  w.digRoom(10, 10, Z, 8, 8);
  for (let y = 10; y < 18; y += 1) for (let x = 10; x < 18; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 12, Z) });
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  // The hall can make cheese: a wish for ten is not drawn on the strength of a few in stock (T-1611).
  w.build('farmers_workshop', w.index(13, 15, Z), 'oak');
  w.spawnItem('milk', 'milk', w.index(16, 13, Z), 3);
  w.spawnItem('cheese', 'milk', w.index(16, 11, Z), loose);
  const stack = w.spawnItem('cheese', 'milk', w.index(16, 16, Z), held);
  return { w, thane, stack };
}

/** The whims drawn over four seasons. */
function drawn(w: TestWorld): string[] {
  for (let season = 0; season < 4; season += 1) {
    w.newSeason(season);
  }
  return w.events('WhimSet').map((e) => String(e['whimId']));
}

function cheeseRow(w: TestWorld) {
  const row = whimRows(w.game.registry).find((r) => r.id === 'whim_cheese');
  expect(row).toMatchObject({ kind: 'stock', count: 10 });
  return row!;
}

describe('T-1381 the Thane\'s whim asks for what the fortress lacks', () => {
  it('4 cheese in stock and 6 forbidden: a store of 10 cheese is had, so no whim is drawn all year', () => {
    const { w, thane, stack } = hall('t1381-forbidden', 4, 6);
    w.items.setFlag(stack, ItemFlag.Forbidden, true);
    const row = cheeseRow(w);
    const facts = whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities);
    // Possible, and not met by the judgement's count (4 of 10 in stock): drawn before.
    expect(whimPossible(w.readers, w.game.registry, row, facts, thane)).toBe(true);
    expect(whimMet(w.readers, w.game.registry, row, thane)).toBe(false);
    expect(whimHad(w.readers, w.game.registry, row, thane, facts)).toBe(true);
    expect(drawn(w)).toEqual([]);
    expect(w.readers.of<DwarvesReader>('10').whim()).toBeNull();
  });

  it('cheese reserved by a job counts as the fortress\'s too', () => {
    const { w, stack } = hall('t1381-reserved', 4, 6);
    w.items.reserve(stack, 999);
    expect(drawn(w)).toEqual([]);
  });

  it('9 of 10 lying in the fortress: the whim is drawn, and its line counts the cheese in stock as before', () => {
    const { w, stack } = hall('t1381-short', 4, 5);
    w.items.setFlag(stack, ItemFlag.Forbidden, true);
    w.newSeason(0);
    expect(w.readers.of<DwarvesReader>('10').whim()).toMatchObject({ id: 'whim_cheese', have: 4, count: 10, met: false });
    // T-1394: not met, it is not wished the season after, then it is again: every other season.
    const judged = (): boolean[] => w.events('WhimJudged').map((e) => e['met'] === true);
    expect(drawn(w)).toEqual(['whim_cheese', 'whim_cheese']);
    expect(judged()).toEqual([false, false]);
    w.step(1);
    expect(w.events('WhimSet')).toHaveLength(3);
  });

  it('a dwarf\'s own cheese is not the fortress\'s: 4 in stock and 6 owned, the whim is drawn', () => {
    const { w, thane, stack } = hall('t1381-owned', 4, 6);
    w.items.setOwner(stack, thane);
    expect(drawn(w)).toContain('whim_cheese');
  });
});
