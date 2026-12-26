/** T-1712: the small lines about the new places, each as it was found untrue in play-test 47. */

import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import { SortieTrials } from '@app/sortie-record';
import { C } from '@core/components';
import { TRIAL_FIGHTS_HOLD, TRIAL_FIGHTS_MOST } from '@core/reckoning';
import { takingWords, writeTale } from '@systems/sorties/tale';
import { hostileStateWords } from '@ui/panels/units-all';
import { placeGoods, takingsText } from '@ui/place-lines';
import { refusalText } from '@ui/sorties/send-words';
import { Strings } from '@ui/strings';
import { sortieParty } from '../../scenarios/sortie-caves';
import { sortieOnSteading } from '../../scenarios/sortie-steading';
import { registry } from '../ui/ui-fixture';
import { campHall } from './camp-hall';

const LONG = 300_000;

describe('T-1712 the small lines', () => {
  it('cloth comes in bolts, in the log as in the tale, and what lies in several mounds is one lot', () => {
    const cloth = { what: 'item', good: 'cloth', material: 'sporecloth_cloth', count: 4, quality: 1 } as const;
    expect(takingsText(new Strings(registry), registry, [cloth])).toBe('4 bolts of sporecloth');
    expect(takingWords(registry, cloth)).toBe('four bolts of sporecloth');
    expect(takingWords(registry, { ...cloth, material: 'flax_cloth', count: 1 })).toBe('a bolt of linen');
    const axe = { what: 'grave', good: 'axe', material: 'bronze', count: 1, quality: 1, on: 'grave' };
    const goods = placeGoods(new Strings(registry), registry, { known: 'scouted', goods: [{ ...axe, grave: 0 }, { ...axe, grave: 1 }] } as never);
    expect(goods).toBe('2 bronze axes');
  });

  it('a steading that knows us is not told as asleep', () => {
    const sending = sortieParty({ size: 4, skill: 'trained', armour: 'iron' });
    const beats = (wary: boolean): string[] => {
      const input = sortieOnSteading(sending, { people: 'hillfolk', grain: 300, wary }, 1, { way: 'sneak' });
      return writeTale(input, new Pocket(input).seal(), { place: 'Reed Garth', days: 1, way: 'n', left: 0, went: 4, beasts: [], lost: false, nth: 0, seed: 't' }, registry).map((l) => l.beat);
    };
    expect(beats(false)).toContain('in.yard_steal.many');
    expect(beats(true)).toContain('in.yard_wary.many');
  }, LONG);

  it('a party that lays down its loads is home; a hold has fewer trials; a wight that is let by attacks nobody', () => {
    const h = campHall({ kinds: ['goblin_camp', 'goblin_hold'] });
    const trials = new SortieTrials(h.w.game);
    expect(trials.most(h.order({ place: h.camp('goblin_hold') }))).toBe(TRIAL_FIGHTS_HOLD);
    expect(trials.most(h.order({ place: h.camp('goblin_camp') }))).toBe(TRIAL_FIGHTS_MOST);
    h.ends({ outcome: 'turned_back', standing: 8 });
    expect(h.send({ place: h.camp('goblin_camp') })).toBe('ok');
    const order = h.order({ place: h.camp('goblin_camp') });
    const said = (): string => refusalText(h.words(), order, { reason: 'one_out', place: order.place });
    for (let k = 0; k < 24 * 3 && h.reader().current()?.state !== 'away'; k += 1) h.w.step(50);
    expect(said()).toMatch(/is still out\. One at a time\.$/);
    for (let k = 0; k < 24 * 40 && h.reader().current()?.state !== 'returning'; k += 1) h.w.step(50);
    expect(said()).toMatch(/is home, and still unpacking\.$/);
    const { entities } = h.w.game.world;
    entities.add(h.home[0]!, C.Hostile, { partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, quiet: true });
    expect(hostileStateWords(h.w.readers, h.words().strings, h.home[0]!)).toBe('looking for what is its own');
  }, LONG);
});
