/** What an order may name to be taken first (`ui-screens/menus-and-world.md` § Sending a raid): those of ours in the cage, and goods without a name of their own. */

import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import { sortieRecord } from '@app/sortie-record';
import { TICKS_PER_DAY } from '@core/constants';
import type { PlaceView } from '@systems/sorties';
import { placeBare } from '@ui/place-lines';
import { SortieDraft } from '@ui/sorties/draft';
import { answerLines, offerNote, offerText } from '@ui/sorties/send-words';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';
import { campHall } from './camp-hall';

describe('what they take first', () => {
  it('one of ours in the cage stands first and is chosen, and a sneak sent so lets him out', () => {
    const h = campHall();
    const who = h.fighters[0]!;
    const key = h.camp('goblin_camp');
    h.ends({ taken: [who], standing: 5, seen: false });
    h.raid('goblin_camp', { way: 'sneak' });
    expect(h.reader().held().map((x) => x.id)).toEqual([who]);
    const words = h.words();
    const place = h.reader().seenPlace(key)!;
    const choice = h.reader().choices();
    const draft = new SortieDraft(words, place, choice, [], false);
    const [first] = draft.offers();
    expect(first).toMatchObject({ id: 'captive', kin: [who] });
    expect(offerText(words, first!, false)).toMatch(/^\S+, (in the cage|and whoever else is in the cage)$/);
    expect(draft.first).toEqual(['captive']);
    draft.goIn('sneak');
    const order = draft.order(choice);
    expect(order).toMatchObject({ way: 'sneak', first: ['captive'] });
    expect(answerLines(words, order)[0]).toMatch(/is held there\. They go to the cage first\.$/);
    expect(answerLines(words, { ...order, first: [] })[0]).toContain('will pass it by');
    expect(answerLines(words, { ...order, way: 'storm' })[0]).toContain('If they win');
    // The real fight of that order: whoever is not made out has him with them.
    const { game } = h.w;
    const record = sortieRecord(game, order, game.tick + place.days * TICKS_PER_DAY, 2)!;
    const unseen = Array.from({ length: 24 }, (_, n) => new Pocket({ ...record, seed: `${record.seed}|${n}` }).seal()).filter((r) => !r.seen);
    expect(unseen.length).toBeGreaterThan(0);
    for (const r of unseen) expect(r.freed.map((f) => f.who)).toContain(who);
  }, 240_000);

  it('names what has no name of its own, not what they have on them to a sneak, and says why where there is nothing', () => {
    const h = campHall();
    const words = h.words();
    const seen = h.reader().seenPlace(h.camp('goblin_camp'))!;
    const goods = (['arms', 'wand'] as const).map((what) => ({ what, count: 1, on: 'holder' }));
    const place = { ...seen, known: 'scouted', goods: [...goods, { what: 'stolen', count: 300, on: 'hoard' }, { what: 'captive', count: 1, on: 'cage' }] } as PlaceView;
    const draft = new SortieDraft(words, place, h.reader().choices(), [], false);
    draft.goIn('storm');
    expect(draft.offers().map((o) => offerText(words, o, true))).toEqual(['their weapons', 'a wand', 'stolen goods', 'whoever is in the cage']);
    for (const id of ['arms', 'stolen']) draft.toggleFirst(id);
    draft.goIn('sneak');
    expect(draft.offers().map((o) => o.id)).toEqual(['stolen', 'captive']);
    expect(draft.first).toEqual(['stolen']);
    expect(offerNote(words, place, 'sneak', 2)).toBe('Only a storm brings their weapons and a wand.');
    const none = (over: Partial<PlaceView>): string => offerNote(words, { ...place, ...over }, 'storm', 0);
    expect(none({ goods: [] })).toBe('Nothing is left there to take.');
    // Something of the hall's own lies there still: it is not said that nothing does.
    const ours: PlaceView['ours'] = [{ kind: 'item', type: 'mail_shirt', material: 'iron', quality: 2, worth: 337, count: 1 }];
    expect(none({ goods: [], ours })).toBe('Nothing else is left there to take.');
    expect(placeBare(words.strings, { ...place, goods: [], ours })).toBe('Nothing else is left there.');
    expect(placeBare(words.strings, { ...place, goods: [] })).toBe('Nothing is left there.');
    expect(none({ goods: [{ what: 'products', count: 1, on: 'beast' }] })).toContain('taken last');
    expect(none({ known: 'known', goods: [] })).toBe('Nobody has said what lies there.');
  }, 60_000);

  it('a party that wins loads the arms of the fallen before the wares, or the wares before the arms, as it is told', () => {
    const party = sortieParty({ size: 7, skill: 'trained', armour: 'iron' });
    const bars = (first: string): number => Array.from({ length: 6 }, (_, n) => new Pocket(sortieOnCamp(party, { kind: 'goblin_camp', strength: 8 }, n, { first: [first] })).seal())
      .flatMap((r) => r.takings.filter((t) => t.good === 'bar' && t.material === 'bronze')).reduce((sum, t) => sum + t.count, 0);
    expect(bars('arms')).toBeGreaterThan(bars('stolen'));
  }, 240_000);
});
