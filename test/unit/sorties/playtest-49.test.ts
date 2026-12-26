/** What play-test 49 found of the hall's own raids (T-1717, T-1718, T-1722, T-1723, T-1725, T-1726). */

import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { reckon, type Reckoning, type TrialEnd } from '@core/reckoning';
import type { ReaderSet } from '@core/readers';
import { TICKS_PER_DAY } from '@core/constants';
import type { PocketInput, PocketMoment, PocketResult } from '@core/pocket';
import { oursWords, type HeldDwarf, type LostThing, type SortieOrder, type SortiesReader } from '@systems/sorties';
import { SendSortieScreen } from '@ui/screens/send_sortie';
import { endOf } from '@ui/sorties/tale-show';
import { TaleScreen, type TaleHost } from '@ui/screens/tale';
import { writeTale, type TaleFacts } from '@systems/sorties/tale';
import { materialItemName } from '@ui/messages';
import { placeTitle } from '@ui/place-lines';
import { musterPlace } from '@ui/sorties/muster-words';
import { tripDays } from '@systems/sorties/rules';
import { lastPickText } from '@ui/sorties/owed-words';
import { larderLines, turnedText } from '@ui/sorties/send-words';
import { Strings } from '@ui/strings';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { equip } from '../../scenarios/wild-squad-arena';
import { press, registry, surface } from '../ui/ui-fixture';
import { campHall, type CampHall, type CampKind } from './camp-hall';
import { raidHall } from './raid-hall';
import { fightOf, WON } from './tale-hall';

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

describe('T-1725 the end of a rescue', () => {
  const { input, result } = fightOf(WON);
  const who = result.home[0] as number;
  const by = result.home[1] as number;
  const moments = [
    ...result.moments.filter((m) => !['held', 'took', 'away'].includes(m.kind)).map((m) => ({ ...m, at: Math.min(m.at, 90) })),
    { at: 100, kind: 'taken', who, by: 9001 }, { at: 200, kind: 'freed', who }, { at: 200, kind: 'held' },
    { at: 300, kind: 'freed', by, who: 9002, what: 'dwarf' }, { at: 310, kind: 'freed', by, what: 'human' }, { at: 900, kind: 'took' },
  ] as PocketMoment[];
  const rescue: PocketResult = { ...result, ticks: 1000, going: 950, moments, freed: [{ who: 9002, species: 'dwarf' }, { species: 'human' }, { species: 'human' }] as never };
  const facts: TaleFacts = { place: 'Cinder Pit', days: 3, way: 'ne', left: 0, went: 6, beasts: [], lost: false, nth: 0, seed: 'hall', name: () => 'Skarde Marbleborn' };
  const lines = writeTale(input, rescue, facts, registry);

  it('tells of those dragged off and let go, and of all who came out of the cage, as it happens', () => {
    expect(lines.find((l) => l.beat === 'loose.one')).toMatchObject({ at: 200 });
    const out = lines.find((l) => l.beat === 'out.both');
    expect(out?.at).toBe(300);
    expect(out?.text).toMatch(/Skarde Marbleborn.*two humans/);
  });

  it('ends at the open cage with its line, and a caption goes after five seconds of watching', () => {
    expect(endOf(rescue)).toBeGreaterThan(310);
    expect(endOf(rescue)).toBeLessThan(400);
    const show = { state: 'ready', result: rescue, tick: 0, cage: null, play(n: number) { this.tick += n; }, seek(at: number) { this.tick = at; } };
    const host = { readers: { of: () => ({ sent: () => [{ id: 1, tale: { lines } }] }) }, show, picture: null } as unknown as TaleHost;
    const screen = new TaleScreen(host, 1);
    const at = screen as unknown as { line: number; lineFor: number };
    let ms = 0;
    const watch = (seconds: number): void => { for (let k = 0; k < seconds * 20; k += 1) screen.advance(ms += 50); };
    screen.pace = 1;
    screen.seek(100);
    screen.advance(ms);
    screen.paused = true;
    watch(9);
    expect(at.lineFor).toBeLessThan(100);
    screen.paused = false;
    watch(4.9);
    expect(at.lineFor).toBeLessThan(5000);
    screen.seek(195);
    watch(30);
    expect(lines[at.line]?.beat).toBe('out.both');
  });
});

describe('T-1726 who the raid is for', () => {
  it('names the dead on the send screen and in the tale, marks their friends, and weighs no goods against them', () => {
    const h = campHall({ peril: 2 });
    const key = h.camp('goblin_camp');
    const screenText = (): string => {
      const screen = new SendSortieScreen({ ...h.words(), submit: () => undefined, back: () => undefined, sent: () => undefined, confirm: () => undefined, reckoner: { look: () => trials(48, h), onChange: () => () => {}, close: () => {} } }, key);
      screen.draft.hands.miner = h.home[1] as number;
      const s = surface(137, 77);
      screen.draw(s);
      return s.lines().join('\n').replace(/[│ \n]+/g, ' ');
    };
    expect(screenText()).toContain('A poor trade for the days');
    const { book } = h.system() as unknown as { book: { heldThere: unknown; line(kind: string, place: string, tick: number, things: [], more: number, dead: readonly object[]): void } };
    book.line('kin_killed', key, h.w.game.tick, [], 0, [{ id: 99_001, name: 'Dain Pinehammer', friends: [h.fighters[0]] }, { id: 99_002, name: 'Wilrun Hollowroot', friends: [h.home[1]] }]);
    const said = screenText();
    expect(said).toMatch(/Those who killed Dain Pinehammer and/);
    expect(said).toContain("Dain's friend");
    expect(said).toContain("Wilrun's friend");
    expect(said).not.toContain('A poor trade');
    h.ends({ outcome: 'won' });
    h.raid('goblin_camp');
    expect(h.reader().sent().at(-1)?.tale?.lines.find((l) => l.beat === 'owed.paid')?.text).toContain('Dain Pinehammer and Wilrun Hollowroot');
    expect(h.reader().grudges().at(-1)?.closed?.how).toBe('avenged');
  }, LONG);
});

describe('T-1720 the last pick', () => {
  it('is said beside the miner who takes it, and not while another lies free', () => {
    const { w, home, order } = raidHall();
    const miner = home[1] as number;
    const words = { readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) };
    const said = (): string => lastPickText(words, miner, order({ hands: [miner] }));
    expect(said()).toBe('');
    equip(w, miner, w.index(41, 50, FLAT_TEST_SURFACE_Z), { weapon: ['pick', 'iron'] });
    expect(said()).toBe('takes our only free pick');
    w.spawnItem('pick', 'iron', w.index(41, 58, FLAT_TEST_SURFACE_Z), 1, 1);
    expect(said()).toBe('');
  }, LONG);
});

describe('T-1722 small lines of raids', () => {
  const strings = new Strings(registry);
  const item = (id: string): { name: string } => registry.table<{ id: string; name: string }>('items').byId(id)!;

  it('says no word of a thing twice, and counts the like things of ours together', () => {
    expect(materialItemName('troll heartstone', item('troll_heartstone'))).toBe("troll's heartstone");
    expect(oursWords(registry, { key: '1:0', what: 'item', good: 'leather_jerkin', material: 'leather', count: 1 } as never, 1)).toBe('our leather jerkin');
    const { input, result } = fightOf(WON);
    const bags = [0, 1, 2].map((k) => ({ key: `1:${k}`, what: 'item', good: 'bag', material: 'flax_cloth', count: 1, on: 'heap' })) as unknown as NonNullable<PocketInput['ours']>;
    const facts: TaleFacts = { place: 'Cinder Pit', days: 3, way: 'ne', left: 0, went: 6, beasts: [], lost: false, nth: 0, seed: 'hall' };
    const told = writeTale({ ...input, ours: bags }, { ...result, ours: bags.map(({ key }) => ({ key, count: 1 })) }, facts, registry).find((l) => l.beat === 'took.ours');
    expect(told?.text).toMatch(/[Oo]ur three linen bags/);
    expect(told?.text).not.toMatch(/bag,/);
    // A band of goblins is all who are in it.
    const band = ['gloam_warrior', 'gloam_warrior', 'gloam_archer', 'gloam_captain'].map((species) => ({ ...input.holders[0]!, species, kind: 'raider' }) as never);
    expect(writeTale({ ...input, holders: band }, result, facts, registry).find((l) => l.beat.startsWith('in.'))?.text).toMatch(/[Ff]our goblins/);
  });

  it('names a lair once, and tells where they gather', () => {
    const h = campHall({ kinds: ['beast_lair'], peril: 2 });
    const place = { ...h.reader().seenPlace(h.camp('beast_lair'))!, name: "The rime wyrm's lair" };
    expect(placeTitle(strings, registry, place)).toBe("The rime wyrm's lair");
    expect(musterPlace(h.words())).toBe('at the depot');
    expect(h.send({ place: h.camp('beast_lair'), confirmed: h.reader().check(h.order({ place: h.camp('beast_lair') })).confirmations.map((c) => c.id) })).toBe('ok');
    // Whoever stands his watch has no foe in sight.
    expect(h.reader().current()!.muster!.missing.map((m) => m.why)).not.toContain('foe');
  }, LONG);

  it('brings nothing more to a camp our raid has emptied, before the hall has heard of it', () => {
    const h = campHall({ peril: 2 });
    const key = h.camp('goblin_camp');
    const { book } = h.system() as unknown as { book: { host: { nearest(kinds: readonly string[], tick: number): string | undefined } } };
    const goesTo = (): string | undefined => book.host.nearest(['goblin_camp'], h.w.game.tick);
    expect(goesTo()).toBe(key);
    h.ends({ outcome: 'won' });
    expect(h.send({ place: key })).toBe('ok');
    const days = tripDays(h.reader().place(key)!.travel).out;
    for (let k = 0; k < 24 * 40 && h.reader().current()?.left === undefined; k += 1) h.w.step(50);
    const { left } = h.reader().current()!;
    while (h.w.game.tick < left! + days * TICKS_PER_DAY + 50) h.w.step(50);
    expect(h.reader().current()?.told).toBeUndefined();
    expect(goesTo()).not.toBe(key);
  }, LONG);
});
