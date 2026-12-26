/** T-1688 and T-1691: a camp struck and left standing has fewer in it; what one taken buys, and how the hall is told (27, 18 § The answer). */

import { describe, expect, it } from 'vitest';
import { SortieTrials } from '@app/sortie-record';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { PocketInput } from '@core/pocket';
import { FALLEN_DAYS } from '@systems/sorties/constants';
import { withoutFallen, type Holders } from '@systems/sorties/holders';
import { writeTale, type TaleFacts } from '@systems/sorties/tale';
import { quietUntil } from '@systems/threats/answer';
import type { ThreatsReader } from '@systems/threats/reader';
import type { ThreatsStateV1, ThreatsSystem } from '@systems/threats';
import { answerLines, raidsMeanwhile, truceLine } from '@ui/sorties/send-words';
import { Pocket } from '@app/pocket';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';
import { campHall, type CampHall } from './camp-hall';

const registry = contentRegistry();
const LONG = 200_000;
const day = (n: number): number => n * TICKS_PER_DAY;
const total = (holders: readonly Holders[] | undefined): number => (holders ?? []).reduce((sum, h) => sum + h.n, 0);
const threats = (h: CampHall): ThreatsReader => h.w.readers.of<ThreatsReader>('18');

describe('T-1688 a camp struck and left standing', () => {
  it('has fewer in it, the same in the panel, the trials and the next fight, and the send screen says how many', () => {
    const h = campHall({ peril: 2 });
    const camp = h.camp('goblin_camp');
    const before = h.reader().holders(camp);
    h.ends({ outcome: 'turned_back', seen: true, standing: total(before) - 2, slain: [{ species: 'gloam_warrior', n: 1 }, { species: 'gloam_captain', n: 1 }] });
    h.raid('goblin_camp');
    const after = h.reader().holders(camp);
    expect(after.some((x) => x.species === 'gloam_captain')).toBe(false);
    expect(total(after)).toBe(total(before) - 2);
    const view = h.reader().seenPlace(camp)!;
    expect(view.holders).toEqual(after);
    expect(view.fewer).toBe(2);
    expect(answerLines(h.words(), { place: camp, way: 'storm', first: [] }).join(' ')).toContain('2 fewer than last time.');
    const trials = new SortieTrials(h.w.game);
    const order = h.order({ place: camp });
    for (let k = 0; k < 3; k += 1) {
      const tried = trials.patch(order, k).holders.map((x) => x.species).sort();
      expect(tried).toEqual(after.flatMap((x) => Array.from({ length: x.n }, () => x.species)).sort());
    }
    h.reload();
    expect(h.reader().holders(camp)).toEqual(after);
    // The next party finds these, and once the camp is taken there is nothing to make up for.
    let came: PocketInput['holders'] = [];
    h.ends({ outcome: 'won', standing: 0, slain: after });
    const send = h.send({ place: camp });
    expect(send).toBe('ok');
    h.w.until(() => (came = h.system().serialize().sorties!.at(-1)!.input?.holders ?? []).length > 0, 3 * TICKS_PER_DAY);
    expect(came.map((x) => x.species).sort()).toEqual(after.flatMap((x) => Array.from({ length: x.n }, () => x.species)).sort());
    h.w.until(() => h.reader().current() === undefined, 40 * TICKS_PER_DAY);
    expect(h.reader().place(camp)!.fallen).toBeUndefined();
  }, LONG);

  it('has its full count again after two seasons, and never nobody', () => {
    const camp: Holders[] = [{ species: 'gloam_captain', n: 1 }, { species: 'gloam_warrior', n: 5 }];
    const fallen = [{ from: 100, until: 100 + day(FALLEN_DAYS), slain: [{ species: 'gloam_warrior', n: 2 }] }];
    expect(withoutFallen(camp, fallen, 99)).toEqual(camp);
    expect(withoutFallen(camp, fallen, 100)).toEqual([{ species: 'gloam_captain', n: 1 }, { species: 'gloam_warrior', n: 3 }]);
    expect(withoutFallen(camp, fallen, 100 + day(56))).toEqual(camp);
    expect(withoutFallen(camp, [{ ...fallen[0]!, slain: [{ species: 'gloam_warrior', n: 9 }, { species: 'gloam_captain', n: 1 }] }], 100)).toEqual([{ species: 'gloam_warrior', n: 1 }]);
  });

  it('is not said to have slept when it knew of us', () => {
    const party = sortieParty({ size: 4, skill: 'green', armour: 'leather' });
    const facts: TaleFacts = { place: 'Gallows Camp', days: 3, way: 'ne', left: 0, went: 4, beasts: [], lost: false, nth: 0, seed: 'hall', name: () => 'Dorin' };
    const beats = new Set<string>();
    for (let n = 0; n < 8; n += 1) {
      const input = sortieOnCamp(party, { kind: 'goblin_camp', strength: 6, wary: true }, n, { way: 'sneak', turnBack: 2 });
      const lines = writeTale(input, new Pocket(input).seal(), facts, registry);
      lines.forEach((l) => beats.add(l.beat));
      expect(lines.map((l) => l.text).join(' ').replace(/none of the [a-z ]+ slept/, '')).not.toMatch(/\bsle[pe]|asleep|woke/);
    }
    expect(beats).toContain('in.wary.many');
  }, LONG);
});

describe('T-1691 what the truce covers', () => {
  it('the first camp in a year buys two seasons, the second one more, the third nothing, and a year after the first it starts again', () => {
    expect(quietUntil([], undefined, day(200))).toBe(day(256));
    expect(quietUntil([day(200)], day(256), day(210))).toBe(day(284));
    expect(quietUntil([day(200)], day(256), day(290))).toBe(day(318));
    expect(quietUntil([day(200), day(210)], day(284), day(280))).toBeNull();
    expect(quietUntil([day(200), day(210)], day(284), day(200) + TICKS_PER_YEAR)).toBe(day(340));
  });

  it('stands on the send screen by its last day, and raiders are not warned of while it holds', () => {
    const h = campHall({ peril: 2 });
    const words = h.words();
    const camp = h.camp('goblin_camp');
    expect(truceLine(words, h.camp('bandit_camp'), h.w.tick)).toBeNull();
    // Day 9 of Spring of Year 4: the raids have long begun.
    const at = 3 * TICKS_PER_YEAR + day(8);
    expect(truceLine(words, camp, at)).toEqual({ text: 'If we take it: no goblin raid until 9 Autumn.', bought: true });
    expect(raidsMeanwhile(words, at)).not.toBe('');
    h.ends({ outcome: 'won', standing: 0 });
    h.raid('goblin_camp');
    const { lull } = threats(h).answer();
    expect(raidsMeanwhile(words, lull!.until)).toBe('');
    expect(raidsMeanwhile(words, at)).not.toBe('');
    const system = h.w.game.world.scheduler.byId('18') as ThreatsSystem;
    const state = system.serialize() as ThreatsStateV1;
    expect(state.taken).toHaveLength(1);
    h.reload();
    expect(threats(h).answer().ifTaken(h.w.tick)).toBe(lull!.until + day(28));
    const line = h.lines.find((l) => l.includes('goes round the hills'));
    expect(line).toMatch(/No goblin raid will come here before .+\. An ambush, a siege, thieves or bandits still may\.$/);
  }, LONG);
});
