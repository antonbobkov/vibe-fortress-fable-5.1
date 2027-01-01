/** T-1682: what was stolen from the hall lies in the fight, and comes home when somebody carries it out (27 § The grudge book, § The fight). */

import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import { C } from '@core/components';
import type { PocketInput } from '@core/pocket';
import { writeTale } from '@systems/sorties';
import { SortieDraft } from '@ui/sorties/draft';
import { answerLines } from '@ui/sorties/send-words';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';
import { campHall } from './camp-hall';
import { robbedHall } from './robbed-hall';

const OURS: NonNullable<PocketInput['ours']> = [
  { key: '1:0', what: 'item', good: 'bar', material: 'iron', count: 5 },
  { key: '2:0', what: 'body', good: 'skeleton', count: 1, name: 'Gorm Golddelve' },
  { key: '3:0', what: 'animal', good: 'mule', count: 1, name: 'Bess' },
];

describe('T-1682 what is ours in their hoard', () => {
  it('goes home with a sneak that reached it, before their own goods and by its name in the tale, and not with one that did not', () => {
    const party = sortieParty({ size: 7, skill: 'trained', armour: 'leather' });
    const ends = Array.from({ length: 16 }, (_, n) => {
      const input: PocketInput = { ...sortieOnCamp(party, { kind: 'goblin_camp', strength: 6 }, n, { way: 'sneak', turnBack: 1 }), ours: OURS };
      return { input, r: new Pocket(input).seal() };
    });
    const away = ends.filter(({ r }) => r.outcome === 'slipped_out');
    const back = ends.filter(({ r }) => r.outcome === 'turned_back');
    expect(away.length).toBeGreaterThan(0);
    expect(back.length).toBeGreaterThan(0);
    const facts = { place: 'Wind', days: 3, way: 'ne', left: 0, went: 7, beasts: [], lost: false, nth: 0, seed: 'x' };
    const { registry } = party.hall.game;
    for (const { input, r } of away) {
      expect(r.ours).toEqual(expect.arrayContaining(OURS.map(({ key, count }) => ({ key, count }))));
      const tale = writeTale(input, r, facts, registry).map((l) => l.text).join(' ');
      expect(tale).toMatch(/[Oo]ur five iron bars/);
      expect(tale).toMatch(/[Tt]he body of Gorm Golddelve/);
    }
    for (const { input, r } of back) {
      // One who had her rope already may still lead the mule out with him.
      expect((r.ours ?? []).filter((o) => o.key !== '3:0')).toEqual([]);
      if ((r.ours ?? []).length === 0) expect(writeTale(input, r, facts, registry).some((l) => l.beat === 'took.ours')).toBe(false);
    }
  }, 240_000);

  it('is off the book as far as it came home, and the rest lies there still', () => {
    const h = robbedHall({ minDays: 1 });
    h.rob('thief', [h.thing('bar', 'iron', {}, 5)]);
    const place = h.reader().grudges()[0]!.place;
    const before = h.w.game.world.entities.with(C.Item).length;
    h.system().settleGrudges(place, { things: [{ key: '1:0', count: 3 }], won: false, at: h.w.index(56, 48, 32) }, h.ctx());
    h.w.step(1);
    expect(h.w.game.world.entities.with(C.Item).length).toBe(before + 1);
    expect(h.reader().lostAt(place)).toMatchObject([{ key: '1:0', thing: { count: 2 } }]);
    expect(h.lines.at(-1)).toContain(': 3 iron bars. The grudge book stays open for the rest.');
    h.system().settleGrudges(place, { things: 'all', won: false, at: h.w.index(56, 48, 32) }, h.ctx());
    h.w.step(1);
    // Play-test 76: the three that came before have been told.
    expect(h.lines.at(-1)).toContain('Home again: 2 iron bars.');
  }, 120_000);

  it('a sneak with nothing to go for is told so before it goes', () => {
    const h = campHall();
    const words = h.words();
    const seen = h.reader().seenPlace(h.camp('goblin_camp'))!;
    const draft = new SortieDraft(words, seen, h.reader().choices(), [], false);
    draft.goIn('sneak');
    const order = draft.order(h.reader().choices());
    const lies = (seen.goods ?? []).some((g) => g.on === 'hoard' || g.on === 'cage');
    expect(answerLines(words, order).some((l) => l.includes('sneak could go for'))).toBe(!lies);
    expect(answerLines(words, { ...order, way: 'storm' }).some((l) => l.includes('sneak could go for'))).toBe(false);
  }, 60_000);
});
