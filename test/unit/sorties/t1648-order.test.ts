/** T-1648: what `SendSortie` refuses, and in what order (27 § The order). */

import { describe, expect, it } from 'vitest';
import { C, type Item } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import { MARCH_DAYS, MUSTER_DAYS } from '@systems/sorties/constants';
import { raidHall, type RaidHall } from './raid-hall';

const LONG = 60_000;
const reasons = (h: RaidHall, more = {}): string[] => h.reader().check(h.order(more)).refusals.map((r) => r.reason);

describe('T-1648 the order for a raid', () => {
  it('is refused for each reason of its own', () => {
    const h = raidHall({ minDays: 1 });
    const [a, b, c] = h.home as [number, number, number];
    expect(reasons(h)).toEqual([]);
    expect(h.send({ place: 'beast_cave:0' })).toBe('not_found');
    expect(h.send({ squads: [999] })).toBe('not_found');
    expect(h.send({ hands: [h.fighters[0]!] })).toBe('not_found');
    expect(h.send({ beasts: [a] })).toBe('not_found');
    expect(h.send({ hands: [a, b, c] })).toBe('bad_setting');
    expect(h.send({ way: 'scout', squads: [], members: [a], beasts: [h.mules[0]!] })).toBe('bad_setting');
    expect(h.send({ first: ['a', 'b', 'c', 'd'] })).toBe('bad_setting');
    // Eight at home: one hand leaves seven, two leave six.
    expect(h.send({ hands: [a, b] })).toBe('home_floor');
    expect(reasons(h, { hands: [a] })).toEqual([]);

    // A rumour is only for scouts, and nobody walks farther than the hall hears of.
    const place = h.system().reader().place(h.place) as unknown as { known: string; travel: number };
    const was = { ...place };
    place.known = 'rumoured';
    expect(h.send()).toBe('not_known');
    expect(reasons(h, { way: 'scout', squads: [], members: [a] })).toEqual([]);
    place.known = was.known;
    place.travel = 13;
    expect(h.send()).toBe('out_of_reach');
    place.travel = was.travel;

    // One of five who can go is no party.
    const { entities } = h.w.game.world;
    const bodies = h.fighters.slice(1).map((id) => entities.get(id, C.Body)!);
    for (const body of bodies) body.conscious = false;
    expect(h.send()).toBe('too_few');
    expect(h.reader().check(h.order()).stays.map((s) => s.why)).toEqual(bodies.map(() => 'hurt'));
    for (const body of bodies) body.conscious = true;

    const threats = h.w.readers.of<{ coming(): unknown[] }>('18');
    threats.coming = () => [{ kind: 'raid' }];
    expect(h.send()).toBe('threat_near');
    threats.coming = () => [];

    // An artifact goes with who bears it, on a second yes.
    const itemId = entities.get(h.fighters[0]!, C.Equipment)!.weapon;
    entities.add<Item>(itemId, C.Item, { ...entities.get(itemId, C.Item)!, name: 'Dawnbiter', art: { traits: [] } as never });
    expect(h.send()).toBe('unconfirmed');
    expect(h.reader().check(h.order()).confirmations).toEqual([{ id: `artifact:${itemId}`, kind: 'artifact', itemId, dwarfId: h.fighters[0], given: false }]);
    expect(h.send({ confirmed: [`artifact:${itemId}`] })).toBe('ok');
    expect(h.send({ confirmed: [`artifact:${itemId}`] })).toBe('one_out');

    // Called off at the muster, and free to be sent again.
    const cancel = (sortieId: number): unknown => h.w.game.world.applyCommand({ type: 'CancelSortie', sortieId });
    expect(cancel(7)).toEqual({ ok: false, reason: 'not_found' });
    expect(cancel(1)).toEqual({ ok: true });
    expect(cancel(1)).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(reasons(h, { confirmed: [`artifact:${itemId}`] })).toEqual([]);
  }, LONG);

  it('is refused when the larder is short, and in winter', () => {
    const poor = raidHall({ minDays: 1, larder: 4 });
    expect(reasons(poor)).toEqual(['short_supplies', 'short_supplies']);
    const winter = raidHall({ minDays: 1, startTick: 84 * TICKS_PER_DAY });
    expect(winter.send()).toBe('winter_closed');
    // Two days before it, a trip of three days would end in it.
    const late = raidHall({ minDays: 1, startTick: 82 * TICKS_PER_DAY });
    expect(late.send()).toBe('winter_closed');
  }, LONG);

  it('names the day they are back at the latest: the muster, the way to the edge and the trip (T-1951)', () => {
    const h = raidHall();
    const { days, due } = h.reader().check(h.order());
    expect(due - h.w.tick).toBe((MUSTER_DAYS + MARCH_DAYS + days.total) * TICKS_PER_DAY);
  });

  it('is of no use against a place the hall has just won', () => {
    const h = raidHall({ minDays: 1 });
    const place = h.system().reader().place(h.place) as unknown as { emptyUntil?: number };
    expect(h.reader().holders(h.place).length).toBeGreaterThan(0);
    place.emptyUntil = h.w.game.tick + 100;
    expect(h.reader().holders(h.place)).toEqual([]);
    h.system().learn(h.reader().place(h.place)!, 'scouted', 'scouts', { ...({} as TickContext), tick: h.w.game.tick, emit: (e: never) => h.w.game.world.events.emit(e) } as TickContext);
    h.w.step(1);
    expect(h.lines[h.lines.length - 1]).toContain('nobody holds it');
  }, LONG);
});
