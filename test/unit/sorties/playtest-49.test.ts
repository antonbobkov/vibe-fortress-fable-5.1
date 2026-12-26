/** What play-test 49 found of the hall's own raids (T-1717, T-1718, T-1722, T-1723, T-1725, T-1726). */

import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { reckon, type Reckoning, type TrialEnd } from '@core/reckoning';
import type { ReaderSet } from '@core/readers';
import type { HeldDwarf, LostThing, SortieOrder, SortiesReader } from '@systems/sorties';
import { SendSortieScreen } from '@ui/screens/send_sortie';
import { larderLines, turnedText } from '@ui/sorties/send-words';
import { Strings } from '@ui/strings';
import { press, surface } from '../ui/ui-fixture';
import { campHall, type CampHall, type CampKind } from './camp-hall';
import { raidHall } from './raid-hall';

const LONG = 300_000;

describe('T-1717 a troll the sun caught', () => {
  it('is not at home in its lair, and one that walked home is', () => {
    const h = campHall({ kinds: ['beast_lair'], peril: 2 });
    const key = h.camp('beast_lair');
    const species = h.system().reader().place(key)!.beast!;
    const left = (outcome: string): void => {
      h.w.game.world.emit({ type: 'BeastLeft', partyId: 0, species, outcome, took: [] });
      h.w.step(1);
    };
    left('sated');
    expect(h.reader().seenPlace(key)!.empty).toBeUndefined();
    left('dawn');
    expect(h.reader().seenPlace(key)!.empty).toBeDefined();
  }, LONG);
});

/** The hall's readers with the raids' reader changed. */
function readersWith(h: CampHall, over: (real: SortiesReader) => Partial<SortiesReader>): ReaderSet {
  const real = h.w.readers as ReaderSet;
  return new Proxy(real, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '27' ? { ...target.of<SortiesReader>('27'), ...over(target.of<SortiesReader>('27')) } : target.of(id));
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** Trials of which `turned` of 48 went home early, the others with a dozen sorts of goods. */
function trials(turned: number, h: CampHall): Reckoning {
  const goods = ['bar', 'axe', 'sword', 'shield', 'mail_shirt', 'figurine', 'cloth', 'bone', 'horn', 'brimstone', 'amulet', 'ring'].filter((id) => h.w.game.registry.table('items').byId(id) !== undefined);
  const takings = goods.map((good) => ({ what: 'item', good, count: 7 })) as unknown as TrialEnd['takings'];
  const ends = Array.from({ length: 48 }, (_, k): TrialEnd => ({ outcome: k < turned ? 'turned_back' : 'won', ticks: 1, down: k % 5, gone: k % 3, taken: k % 2, takings }));
  return reckon(ends, true, { dwarves: 5, beasts: 2, marks: 1, stay: 8 });
}

describe('T-1718 the foot of the send screen', () => {
  const kinds: readonly CampKind[] = ['bandit_camp', 'goblin_camp', 'old_hall', 'barrow_field', 'beast_lair', 'settlement', 'goblin_hold'];

  it('stays in its box at every kind of place, with all there may be to say', () => {
    for (const some of [kinds.slice(0, 2), kinds.slice(2, 5), kinds.slice(5, 6), kinds.slice(6)]) {
      const h = campHall({ kinds: some, peril: 2 });
      const things = ['pine door', 'iron bar', 'gold ring', 'steel axe'].map((_, k) => ({ kind: 'item', type: ['door', 'bar', 'ring', 'axe'][k], material: ['pine', 'iron', 'gold', 'steel'][k], count: k + 1, worth: 100 })) as LostThing[];
      const held = h.home.slice(4, 7).map((id) => ({ id, place: '', since: 0 })) as unknown as HeldDwarf[];
      for (const kind of some) {
        const key = h.camp(kind);
        const readers = readersWith(h, (real) => ({
          held: () => held.map((x) => ({ ...x, place: key })),
          seenPlace: (k) => { const place = real.seenPlace(k); return place === undefined ? undefined : { ...place, ours: things, wary: true, fewer: 6, ...(kind === 'goblin_hold' ? { carries: 'The Long Patience of Boarvault' } : {}) }; },
        }));
        const screen = new SendSortieScreen({ ...h.words(), readers, submit: () => undefined, back: () => undefined, sent: () => undefined, confirm: () => undefined, reckoner: { look: () => trials(30, h), onChange: () => () => {}, close: () => {} } }, key);
        for (const way of ['storm', 'sneak'] as const) for (const mode of ['glyphs', 'graphics'] as const) for (const rows of [77, 50]) {
          screen.draft.goIn(way);
          const s = surface(137, rows);
          s.mode = mode;
          screen.draw(s);
          const what = `${kind} ${way} ${mode} ${rows}`;
          const lines = s.lines();
          const foot = lines.findIndex((l) => l.includes('[↑↓→←] choose'));
          expect(lines[foot - 2], what).toContain('Send them');
          const box = mode === 'glyphs' ? { row: lines.findIndex((l) => l.includes('┌')), end: lines.map((l) => /^ *└/.test(l)).lastIndexOf(true) } : (() => { const m = s.marks.find((x) => x.kind === 'panel')!; return { row: m.rect.row, end: m.rect.row + m.rect.rows - 1 }; })();
          expect(foot, what).toBeLessThan(box.end);
          expect(box.row, what).toBeGreaterThanOrEqual(0);
          expect(box.end, what).toBeLessThan(rows);
          for (const hit of [...s.hits.map((x) => x.rect), ...s.marks.map((x) => x.rect)]) expect(hit.row + hit.rows - 1, what).toBeLessThanOrEqual(box.end);
          // At the screen's own size all of it is in view; in a low window the third column scrolls under keys that stay.
          expect(lines.join(' ').includes(' grown '), what).toBe(rows === 77);
          if (rows === 77) continue;
          for (let k = 0; k < 9; k += 1) screen.key(press('PageDown'));
          const low = surface(137, rows);
          low.mode = mode;
          screen.draw(low);
          expect(low.lines().join(' '), what).toContain(' grown ');
          expect(low.lines()[foot - 2], what).toContain('Send them');
        }
      }
    }
  }, LONG);

  it('says why they turned for home, and speaks of a runner only where one can come', () => {
    const h = campHall({ kinds: ['beast_lair', 'goblin_hold'], peril: 2 });
    const said = (order: Pick<SortieOrder, 'place' | 'way' | 'turnBack'>): string => turnedText(h.words(), trials(27, h), order);
    expect(said({ place: h.camp('beast_lair'), way: 'sneak', turnBack: 'never' })).toBe('In 27 of 48 they were seen, and ran for home.');
    expect(said({ place: h.camp('goblin_hold'), way: 'storm', turnBack: 'never' })).toBe('In 27 of 48 the day was over before the fight was, and they came home.');
    expect(said({ place: h.camp('goblin_hold'), way: 'storm', turnBack: 'third' })).toContain('when told to');
    expect(turnedText(h.words(), trials(3, h), { place: h.camp('goblin_hold'), way: 'storm', turnBack: 'third' })).toBe('');
  }, LONG);
});

describe('T-1723 supplies', () => {
  it('refuse only a party whose packs the larder cannot fill, and say what is left to those at home', () => {
    const h = raidHall({ larder: 60 });
    const check = h.reader().check(h.order());
    expect(check.supplies.drinks.has).toBe(60);
    expect(check.refusals).toEqual([]);
    const { left } = check.supplies.drinks;
    expect(left).toBeGreaterThan(0);
    const strings = new Strings(h.w.game.registry);
    expect(larderLines(strings, check)).toContain(`The hall has ${left} days of drink left.`);
    expect(larderLines(strings, raidHall().reader().check(h.order()))).toEqual([]);
    const poor = raidHall({ larder: 4 });
    expect(poor.reader().check(poor.order()).refusals.map((r) => r.reason)).toEqual(['short_supplies', 'short_supplies']);
  }, LONG);
});
