/** T-1651: the written tale of a raid, and what a save keeps of its fight. */

import { describe, expect, it } from 'vitest';
import type { TickContext } from '@core/system';
import type { SortiesReader, SortiesSystem } from '@systems/sorties';
import { packed, unpacked } from '@systems/sorties/record';
import { TALE_LINES_MOST, writeTale, type TaleFacts } from '@systems/sorties/tale';
import { registry } from '../ui/ui-fixture';
import { fightOf, LOST, taleHall, TURNED, WON } from './tale-hall';

const FACTS: TaleFacts = { place: 'Cinder Pit', days: 3, way: 'ne', left: 0, went: 6, beasts: ['mule'], lost: false, nth: 0, seed: 'hall' };
const fights = { won: fightOf(WON), turned: fightOf(TURNED), lost: fightOf(LOST) };
const told = (which: keyof typeof fights, more: Partial<TaleFacts> = {}) => writeTale(fights[which].input, fights[which].result, { ...FACTS, ...(which === 'lost' ? { went: 4, beasts: [], lost: true } : {}), ...more }, registry);
const nameOf = (which: keyof typeof fights, id: number): string => (fights[which].input.party.rows.find((r) => r.id === id)?.components['Creature'] as { name: string }).name;

describe('T-1651: the tale', () => {
  it('has six to ten short lines in the order of the fight, with no word left to fill in', () => {
    for (const which of ['won', 'turned', 'lost'] as const) {
      const lines = told(which);
      expect(lines.length).toBeGreaterThanOrEqual(6);
      expect(lines.length).toBeLessThanOrEqual(TALE_LINES_MOST);
      expect(lines.map((l) => l.at)).toEqual([...lines.map((l) => l.at)].sort((a, b) => a - b));
      for (const { text } of lines) expect(text).toMatch(/^[A-Z][^{}]{8,110}\.$/);
      expect(told(which)).toEqual(lines);
    }
  });

  it('names every one of the dead, and counts those who came home', () => {
    for (const which of ['won', 'turned', 'lost'] as const) {
      const text = told(which).map((l) => l.text).join(' ');
      const { dead, home } = fights[which].result;
      for (const { id } of dead) expect(text).toContain(nameOf(which, id));
      expect(told(which).at(-1)?.beat).toBe(home.length === 0 ? 'home.none' : 'home.some');
    }
  });

  it('is told in other words the next time', () => {
    const [first, second] = [told('won', { nth: 0 }), told('won', { nth: 1 })];
    const said = new Set(first.map((l) => l.text));
    const same = second.filter((l) => said.has(l.text));
    expect(same.map((l) => l.beat)).toEqual([]);
  });
});

describe('T-1651: what a save keeps', () => {
  it('packs a record to less than half and gives the same back', () => {
    for (const { input } of Object.values(fights)) {
      const small = JSON.parse(JSON.stringify(packed(input))) as ReturnType<typeof packed>;
      expect(unpacked(small)).toEqual(input);
      expect(JSON.stringify(small).length).toBeLessThan(JSON.stringify(input).length / 2);
    }
  });

  it('packs the same record whatever order a load left the fields in', () => {
    const { input } = fights.won;
    const turned = (o: object) => Object.fromEntries(Object.entries(o).reverse());
    const loaded = { ...input, party: { ...input.party, rows: input.party.rows.map((r) => ({ ...r, components: Object.fromEntries(Object.entries(r.components).reverse().map(([name, c]) => [name, turned(c as object)])) })) } };
    expect(JSON.stringify(packed(loaded as typeof input).rows)).toBe(JSON.stringify(packed(input).rows));
  });

  it('forgets the fight of the thirteenth tale back, never one that is kept, and no tale', () => {
    const { h, tell } = taleHall();
    const { input, result } = fights.won;
    const system = h.system() as SortiesSystem;
    const ctx = { world: h.w.game.world, readers: h.w.readers, registry: h.w.game.registry, tick: h.w.game.tick, emit: () => {} } as unknown as TickContext;
    const keep = (sortieId: number, on: boolean) => system.applyCommand({ type: 'KeepTale', sortieId, on } as never, ctx);
    const sorties = h.w.readers.of<SortiesReader>('27');
    for (let k = 0; k < 2; k += 1) tell(input, result);
    expect(keep(1, true).ok).toBe(true);
    for (let k = 0; k < 13; k += 1) tell(input, result);
    // 15 told: the first is kept, the second and third forgotten.
    expect(sorties.sent().filter((s) => s.tale?.watch !== true).map((s) => s.id)).toEqual([2, 3]);
    expect(sorties.sent().every((s) => (s.tale?.lines.length ?? 0) >= 6)).toBe(true);
    expect(sorties.taleFight(1)?.input).toEqual(input);
    expect(sorties.taleFight(2)).toBeUndefined();
    expect(keep(2, true)).toMatchObject({ ok: false, reason: 'precondition_failed' });
    expect(keep(99, true)).toMatchObject({ ok: false, reason: 'not_found' });
    // Let go, it is one of the last twelve or none: it goes with the next that is told.
    expect(keep(1, false).ok).toBe(true);
    tell(input, result);
    expect(sorties.taleFight(1)).toBeUndefined();
  });

  it('keeps no more than TALES_PINNED_MOST', () => {
    const { h, tell } = taleHall();
    const { input, result } = fights.lost;
    const system = h.system() as SortiesSystem;
    const ctx = { world: h.w.game.world, readers: h.w.readers, registry: h.w.game.registry, tick: h.w.game.tick, emit: () => {} } as unknown as TickContext;
    const answers = Array.from({ length: 25 }, () => system.applyCommand({ type: 'KeepTale', sortieId: tell(input, result), on: true } as never, ctx));
    expect(answers.map((a) => a.ok).lastIndexOf(true)).toBe(23);
    expect(answers[24]).toMatchObject({ ok: false, reason: 'tale_limit' });
  });
});
