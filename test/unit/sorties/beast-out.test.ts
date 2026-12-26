/** T-1707: while a great beast is at the hall its lair lies open to a party that dares to go (27 § The lair, *While the beast is out*). */

import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { PocketInput } from '@core/pocket';
import { answerLines } from '@ui/sorties/send-words';
import { beastComes } from '../../scenarios/beast-arena';
import { campHall, type CampHall } from './camp-hall';

const LONG = 300_000;

/** The beast of the hall's lair comes to it and stays so many days; the party that is sent to the lair the same hour. */
function sent(stays: number): { readonly h: CampHall; readonly says: string; readonly input: () => PocketInput; readonly far: number } {
  const h = campHall({ kinds: ['beast_lair'], peril: 2 });
  h.ends(null);
  const key = h.camp('beast_lair');
  const place = h.system().reader().place(key)!;
  const { party } = beastComes(h.w, place.beast!, 's');
  party().beast!.stayUntil = h.w.game.tick + Math.round(stays * TICKS_PER_DAY);
  h.w.step(20);
  const says = answerLines(h.words(), { place: key, way: 'sneak', first: [] }).join(' ');
  expect(h.send({ place: key, way: 'sneak' })).toBe('ok');
  for (let k = 0; k < 72 && h.reader().current()?.state !== 'away'; k += 1) h.pass(1 / 24);
  expect(h.reader().current()?.state).toBe('away');
  const sorties = (h.system() as unknown as { sorties: { input?: PocketInput }[] }).sorties;
  let input: PocketInput | undefined;
  return { h, says, far: place.travel, input: () => { input = sorties[0]!.input ?? input; return input!; } };
}

describe('T-1707 a lair whose beast is at our gate', () => {
  it('is robbed by those who come there before it, and it comes for what is gone', () => {
    const { h, says, input } = sent(9);
    expect(says).toContain('It is here, so it is not there. It leaves in 9 days');
    expect(says).toContain('We would come to the heap before it.');
    for (let k = 0; k < 16 * 24 && !(h.reader().sent()[0]?.told !== undefined); k += 1) { input(); h.pass(1 / 24); }
    expect(input().holders).toEqual([]);
    expect(h.reader().sent()[0]!.told).toMatchObject({ outcome: 'empty', dead: [] });
    expect(h.reader().sent()[0]!.tale!.lines.map((l) => l.beat)).toContain('in.nobody');
    expect(h.reader().sent()[0]!.told!.takings!.length).toBeGreaterThan(0);
    expect(h.events.filter((e) => (e.type as string) === 'BeastRobbed')).toMatchObject([{ out: true }]);
  }, LONG);

  it('is held again where the beast was home before them, and it is awake', () => {
    const { h, says, input, far } = sent(1);
    expect(far).toBeGreaterThanOrEqual(2);
    expect(says).toContain('It would be home just before us, and awake.');
    for (let k = 0; k < 30 * 24 && !(h.reader().sent()[0]?.told !== undefined || h.reader().sent()[0]?.state === 'lost' || h.reader().sent()[0]?.overdue === true); k += 1) { input(); h.pass(1 / 24); }
    expect(input().holders).toMatchObject([{ kind: 'beast', asleep: false }]);
  }, LONG);
});
