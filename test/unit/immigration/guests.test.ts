/** 28 (guests): each kind from the door to the way home, what the answer costs and pays, their surprises, how often they come, and a save in the middle. */
import { describe, expect, it } from 'vitest';
import type { KeptArtifact } from '@core/artifacts';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { EventType } from '@core/event-types';
import { RngStream } from '@core/rng';
import type { ItemsApi, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { GuestView, ImmigrationReader } from '@systems/immigration';
import { drawGuest, drawKind, type GuestKind, type GuestSelf } from '@systems/immigration/guest-kinds';
import { GUEST_REST_DAYS, GUEST_WEIGHTS, THANE_PARTY, THANE_WARN_DAYS } from '@systems/immigration/constants';
import { guestPermille } from '@systems/immigration/guests';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import type { ThreatsSystem } from '@systems/threats';
import { hall, immigration, roundTrip, say, wait, type Hall } from './snowed-in-hall';

const guestOf = (h: Hall): GuestView | null => h.w.readers.of<ImmigrationReader>('21').guest();
const answer = (h: Hall, is: string): unknown => h.w.game.world.applyCommand({ type: 'AnswerGuest', answer: is } as never);
const ctxOf = (h: Hall): TickContext => (h.w.game.world as unknown as { tickContext(of: unknown): TickContext }).tickContext(h.w.game.world.scheduler.byId('21'));
const last = (h: Hall, type: EventType): Record<string, unknown> => h.w.events(type).at(-1) as unknown as Record<string, unknown>;
const said = (h: Hall, type: EventType): string => say(h.w, h.w.events(type).at(-1)!);
const thoughts = (h: Hall): string[] => h.w.readers.of<MoraleReader>('15').thoughts(h.ids[0]!).map((t) => t.id);
/** What our guests' people think of us for it. */
const rep = (h: Hall): number => { h.w.step(2); return (h.w.events('ReputationChanged') as unknown as { reason: string; delta: number }[]).reduce((n, e) => n + (e.reason.startsWith('guest_') ? e.delta : 0), 0); };
const gone = (h: Hall, days = 12): boolean => wait(h, () => h.w.events('GuestGone').length > 0, days);
/** A hall in the autumn of Year 2, stocked, with somebody of the test's own making at its door. */
function autumn(seed: string, year = 2, stock = 90): Hall {
  const h = hall(seed, { meals: stock, drinks: stock }, year, -20);
  h.w.step(3);
  return h;
}
function comes(h: Hall, who: Partial<GuestSelf> & Pick<GuestSelf, 'kind'>): GuestView {
  const self: GuestSelf = { name: 'Orm Coldvein', civ: 'mountainhome', sex: 0, ...who };
  expect(immigration(h.w).guests.comes(ctxOf(h), self)).toBe(true);
  h.w.step(1);
  return guestOf(h)!;
}
function hammer(h: Hall, tile = h.under(32, 28), quirk: { quirk?: string } = {}): EntityId {
  const items = h.w.game.world.services.items as ItemsApi;
  const id = items.layArtifact!({ type: 'warhammer', material: 'iron', traits: ['old_edge'], name: 'Grimhammer', ...quirk } as KeptArtifact['design'], 5, tile, { road: 'inspired', how: 'made' } as never);
  items.gainArtifact!(id, 'made' as never);
  return id;
}
const maker = (h: Hall, over: Partial<GuestSelf> = {}): GuestView => comes(h, { kind: 'maker', skill: 'weaponsmithing', level: 10, itemId: hammer(h), item: 'Grimhammer', ...over });
/** A dwarf of the hall, dead some while: the id. */
function lost(h: Hall): EntityId {
  const id = h.w.spawnDwarf({ at: h.under(30, 29), ageYears: 40, name: 'Tova Coldvein' });
  killCreature(ctxOf(h), id, 'bled');
  h.w.step(2);
  return id;
}
const kin = (h: Hall, dead: EntityId): GuestView => comes(h, { kind: 'kin', dead, deadName: 'Tova Coldvein', relation: 'brother' });

describe('28: the maker', () => {
  it('stands inside the door, looks, teaches, and goes home', () => {
    const h = autumn('guests-maker');
    const who = maker(h);
    expect(who).toMatchObject({ kind: 'maker', phase: 'door', hours: 24, foundIt: false });
    expect(said(h, 'GuestCame')).toMatch(/^! Orm Coldvein, a weaponsmith of the Mountainhome, stands at the door\. They have walked for nine days to look at Grimhammer\. Your answer: \[u\] \[h\]\.$/);
    expect(answer(h, 'yes')).toMatchObject({ ok: true });
    expect(gone(h)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ kind: 'maker', end: 'lesson', skill: 'weaponsmithing' });
    expect(h.ids).toContain(last(h, 'GuestGone')['pupil']);
    expect(said(h, 'GuestGone')).toContain('has looked at Grimhammer for three days');
    expect(rep(h)).toBe(1);
    expect(wait(h, () => guestOf(h) === null, 4)).toBe(true);
    expect(h.w.game.world.entities.alive(who.id)).toBe(false);
  });

  it('buys the piece while it lies free, in gold', () => {
    const h = autumn('guests-sold');
    maker(h);
    expect(answer(h, 'sell')).toMatchObject({ ok: false });
    answer(h, 'yes');
    const { bars, free } = guestOf(h)!.offer!;
    expect(free).toBe(true);
    expect(answer(h, 'sell')).toMatchObject({ ok: true });
    h.w.step(1);
    expect(h.w.readers.of<ItemsReader>('13').count('bar')).toBe(bars);
    expect(last(h, 'ArtifactLost')).toMatchObject({ name: 'Grimhammer', how: 'sold' });
    expect(said(h, 'GuestGone')).toBe(`Orm Coldvein pays ${bars} gold bars for Grimhammer, and does not wait for supper.`);
  });

  it('may be a thief, who asks first, and is gone before breakfast with it', () => {
    const h = autumn('guests-thief');
    maker(h, { thief: true });
    answer(h, 'yes');
    expect(gone(h)).toBe(true);
    expect(last(h, 'GuestLine')).toMatchObject({ line: 'asks' });
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'robbed' });
    expect(said(h, 'GuestGone')).toMatch(/was gone before breakfast\. So was Grimhammer\.$/);
    expect(last(h, 'ArtifactLost')).toMatchObject({ name: 'Grimhammer', how: 'stolen' });
    h.w.step(1);
    expect(thoughts(h)).toContain('guest_robbed_us');
  });

  it('is met by a dog, and leaves the piece', () => {
    const h = autumn('guests-dog');
    h.w.spawnTame('dog', h.under(31, 27));
    maker(h, { thief: true });
    answer(h, 'yes');
    expect(gone(h)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'caught' });
    expect(h.w.events('ArtifactLost')).toHaveLength(0);
  });
});

describe('28: kin', () => {
  it('sit by the grave, and leave their mug or stay', () => {
    const h = autumn('guests-kin');
    const dead = lost(h);
    h.w.build('coffin', h.under(31, 29), 'granite');
    expect(wait(h, () => h.w.events('Buried').length > 0, 3)).toBe(true);
    expect(kin(h, dead)).toMatchObject({ grave: true });
    answer(h, 'yes');
    expect(gone(h)).toBe(true);
    expect(['sat', 'stayed']).toContain(last(h, 'GuestGone')['end']);
    h.w.step(1);
    expect(thoughts(h)).toContain('guest_at_the_grave');
  });

  it('take the body home where there is no grave, and the dead is at rest', () => {
    const h = autumn('guests-took');
    const dead = lost(h);
    expect(kin(h, dead)).toMatchObject({ grave: false, body: true });
    answer(h, 'yes');
    expect(gone(h)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'took', dead });
    h.w.step(2);
    expect(last(h, 'Buried')).toMatchObject({ dwarfId: dead, home: true });
    expect(said(h, 'Buried')).toBe('');
    expect(rep(h)).toBe(-2);
  });
});

describe('28: kin and a ghost', () => {
  it('sit up a night with one of the dead who has not left, and in the morning it has', () => {
    const h = autumn('guests-vigil');
    const dead = lost(h);
    const items = h.w.game.world.services.items as ItemsApi;
    items.destroy(h.w.game.world.entities.with(C.Corpse)[0]!, 'burned');
    const lingerers = (): readonly EntityId[] => h.w.readers.of<DwarvesReader>('10').lingerers();
    expect(wait(h, () => lingerers().length > 0, 9)).toBe(true);
    kin(h, dead);
    answer(h, 'yes');
    expect(wait(h, () => h.w.events('LaidToRest').length > 0, 4)).toBe(true);
    expect(last(h, 'GuestLine')).toMatchObject({ line: 'sat_up', dead });
    expect(last(h, 'LaidToRest')).toMatchObject({ dwarfId: dead, by: 'kin' });
    expect(lingerers()).toHaveLength(0);
    // There is no grave yet, and no body: they wait as others do, and go as they came.
    expect(gone(h)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'without' });
  });
});

describe('28: the captain\'s mother', () => {
  it('takes his bones, puts the raids off, and has seen the gate', () => {
    const h = autumn('guests-mother');
    const captain = h.w.spawnCreature('gloam_captain', h.under(29, 28), 'hostile:gloam');
    killCreature(ctxOf(h), captain, 'bled');
    h.w.step(1);
    const corpse = h.w.game.world.entities.with(C.Corpse)[0]!;
    const who = comes(h, { kind: 'mother', name: 'Grub\'s mother', civ: 'gloam', sex: 1, dead: corpse, deadName: 'Grub', relation: 'mother' });
    expect(h.w.game.world.entities.get(who.id, C.Creature)?.faction).toBe('trader:gloam');
    answer(h, 'yes');
    const threats = h.w.game.world.scheduler.byId('18') as ThreatsSystem;
    const raid = (): number => new Map((threats.serialize() as unknown as { schedule: [string, { nextTick: number; earliestTick: number }][] }).schedule).get('raid')!.nextTick;
    expect(gone(h)).toBe(true);
    h.w.step(1);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'bones' });
    expect(h.w.game.world.entities.alive(corpse)).toBe(false);
    expect(raid() < 0 || raid() >= h.w.tick + 27 * TICKS_PER_DAY || (threats.serialize() as unknown as { schedule: [string, { earliestTick: number }][] }).schedule.every(([kind, e]) => kind !== 'raid' || e.earliestTick < 0)).toBe(true);
    expect(rep(h)).toBe(0);
  });
});

describe('28: the Thane next door', () => {
  const thane = (h: Hall): GuestView => comes(h, { kind: 'thane', hall: 'Coldhold' });

  it('the rider says that he waits, says it again, and goes home without a word, which costs nothing; a no does', () => {
    const h = autumn('guests-rider');
    thane(h);
    expect(said(h, 'GuestCame')).toMatch(/hears that one eats well here, and would come on \w+ \d+, five in all\. The rider waits a day for your answer: \[u\] \[h\]\.$/);
    expect(wait(h, () => h.w.events('GuestLine').length > 0, 1)).toBe(true);
    expect(said(h, 'GuestLine')).toMatch(/^! The rider of Thane Orm Coldvein of Coldhold still waits, and goes in 6 hours if nobody answers: \[u\] \[h\]\.$/);
    expect(gone(h, 1)).toBe(true);
    expect(h.w.events('GuestLine')).toHaveLength(1);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'no_word' });
    expect(said(h, 'GuestGone')).toContain('goes home without one. Thane Orm Coldvein of Coldhold will eat somewhere else.');
    expect(rep(h)).toBe(0);
    const other = autumn('guests-rider-no');
    thane(other);
    answer(other, 'no');
    expect(gone(other, 1)).toBe(true);
    expect(last(other, 'GuestGone')).toMatchObject({ end: 'declined' });
    expect(rep(other)).toBe(-2);
  });

  it('sends word, comes with company, is feasted, and says what they think', () => {
    const h = autumn('guests-thane');
    expect(thane(h)).toMatchObject({ phase: 'word', id: 0, days: 18 });
    expect(answer(h, 'yes')).toMatchObject({ ok: true });
    // Nobody eats lavish meals of last month.
    expect(wait(h, () => h.w.events('GuestLine').length > 1, 20)).toBe(true);
    h.w.spawnItem('lavish_meal', 'boar_meat', h.under(33, 21), 30);
    const drinks = h.w.readers.of<ItemsReader>('13').count('drink');
    expect(wait(h, () => h.w.events('GuestFeast').length > 0, 1)).toBe(true);
    expect(guestOf(h)!.ids).toHaveLength(THANE_PARTY);
    expect(h.w.events('GuestLine').map((e) => (e as unknown as { line: string }).line)).toEqual(['soon', 'arrived']);
    // Five drinks for each of the eight at the table.
    expect(drinks - h.w.readers.of<ItemsReader>('13').count('drink')).toBeGreaterThanOrEqual(40);
    expect(gone(h, 2)).toBe(true);
    // No beds and no dining hall to show, and enough to eat and drink.
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'fair' });
    expect(rep(h)).toBe(3);
    expect(wait(h, () => guestOf(h) === null, 4)).toBe(true);
  });

  it('takes a no as a no', () => {
    const h = autumn('guests-no');
    thane(h);
    expect(answer(h, 'no')).toMatchObject({ ok: true });
    h.w.step(1);
    expect(guestOf(h)).toBeNull();
    expect(rep(h)).toBe(-2);
    expect(answer(h, 'no')).toMatchObject({ ok: false, reason: 'no_guest' });
  });

  it('goes home hungry from an empty table', () => {
    const h = autumn('guests-poor', 2, 0);
    thane(h);
    answer(h, 'yes');
    expect(wait(h, () => h.w.events('GuestGone').length > 0, 22)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'poor' });
    expect(rep(h)).toBe(-5);
  });
});

describe('28: a Thane in the hall', () => {
  /** A hall whose guests came this morning. */
  function arrived(seed: string): Hall {
    const h = autumn(seed);
    comes(h, { kind: 'thane', hall: 'Coldhold' });
    answer(h, 'yes');
    expect(wait(h, () => h.w.events('GuestLine').length > 1, 20)).toBe(true);
    return h;
  }

  it('stands by it against a goblin, and speaks well of that', () => {
    const h = arrived('guests-fight');
    expect(wait(h, () => { const at = h.w.game.world.services.movement!.tileOf(guestOf(h)!.id); return h.w.game.world.map.zOf(at) === h.w.game.world.map.zOf(h.under(25, 21)); }, 1)).toBe(true);
    const goblin = h.w.spawnCreature('gloam_warrior', h.under(31, 27), 'hostile:gloam');
    h.w.game.world.entities.add(goblin, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    expect(wait(h, () => !h.w.game.world.entities.alive(goblin) || h.w.game.world.entities.get(goblin, C.Body)?.conscious === false, 1)).toBe(true);
    if (h.w.game.world.entities.alive(goblin)) killCreature(ctxOf(h), goblin, 'bled');
    expect(gone(h, 4)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'fought' });
    expect(rep(h)).toBe(8);
  });

  it('may count four on the way home: the fifth is a dwarf of the hall', () => {
    for (let k = 0; ; k += 1) {
      const h = arrived(`guests-left-${k}`);
      const before = h.w.readers.of<DwarvesReader>('10').adults().length;
      expect(gone(h, 3)).toBe(true);
      h.w.step(2);
      if (last(h, 'GuestLine')['line'] !== 'left') continue;
      expect(h.w.readers.of<DwarvesReader>('10').adults()).toHaveLength(before + 1);
      expect(said(h, 'ImmigrantsArrived')).not.toBe('');
      expect(guestOf(h)!.ids).toHaveLength(THANE_PARTY - 1);
      return;
    }
  });
});

describe('28: the door, the road and the save', () => {
  it('no answer is a no, and an alarm keeps a guest in', () => {
    const h = autumn('guests-wait');
    maker(h);
    expect(gone(h, 2)).toBe(true);
    expect(last(h, 'GuestGone')).toMatchObject({ end: 'unanswered' });
    const shut = autumn('guests-alarm');
    maker(shut);
    answer(shut, 'yes');
    shut.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    expect(gone(shut, 7)).toBe(false);
    expect(guestOf(shut)).not.toBeNull();
  });

  it('one who dies here is told of, and is one of the dead whose kin may come', () => {
    const h = autumn('guests-died');
    const { id } = maker(h);
    answer(h, 'yes');
    killCreature(ctxOf(h), id, 'bled');
    h.w.step(2);
    expect(said(h, 'GuestDied')).toBe('! Orm Coldvein came here as a guest, and is dead. Their people will want to know how.');
    expect(rep(h)).toBe(-5);
    expect(guestOf(h)).toBeNull();
    const who = drawGuest(ctxOf(h), h.w.tick + 20 * TICKS_PER_DAY, RngStream.forStream('guests', 'kin'), [], [], undefined);
    expect(who).toMatchObject({ kind: 'kin', deadName: 'Orm Coldvein' });
  });

  it('nobody of a hall that has nothing to show comes, and none before the autumn of Year 1', () => {
    const h = autumn('guests-none');
    const rng = (): RngStream => RngStream.forStream('guests', 'none');
    expect(drawGuest(ctxOf(h), h.w.tick, rng(), [], [], undefined)).toBeNull();
    lost(h);
    expect(drawGuest(ctxOf(h), h.w.tick + 30 * TICKS_PER_DAY, rng(), [], [], undefined)).toMatchObject({ kind: 'kin' });
    const first = autumn('guests-first', 1);
    hammer(first);
    expect(drawGuest(ctxOf(first), first.w.tick, rng(), [], [], undefined)).toBeNull();
  });

  it('a maker comes for what can be walked up to, and not for what no trader would touch', () => {
    const h = autumn('guests-piece');
    const drawn = (): GuestSelf | null => drawGuest(ctxOf(h), h.w.tick, RngStream.forStream('guests', 'piece'), [], [], undefined);
    hammer(h, h.under(2, 2));
    hammer(h, h.under(32, 27), { quirk: 'ill_omened' });
    expect(drawn()).toBeNull();
    const id = hammer(h);
    expect(drawn()).toMatchObject({ kind: 'maker', itemId: id });
  });

  it('come once or twice a year, whether much is asked of the player or nothing, and sooner in quiet weeks', () => {
    /** The guests a year, and the days from the rest's end to the next, of a hall that something is asked of every so many days. */
    const count = (every: number): { came: number; waited: number } => {
      const [years, rng] = [400, RngStream.forStream('guests-count', `${every}`)];
      let [came, waited, free, busy] = [0, 0, 0, 0];
      for (let day = 0; day < years * DAYS_PER_YEAR; day += 1) {
        if (day % every === 0) busy = day;
        if (day < free || !rng.chance(guestPermille(day - busy))) continue;
        came += 1;
        waited += day - free;
        free = day + GUEST_REST_DAYS + 5;
        busy = day;
      }
      return { came: came / years, waited: waited / came };
    };
    // Something on ten days a year is the middle of the measured halls, 7 to 18 (T-1800).
    expect(count(11).came).toBeGreaterThan(1.5);
    expect(count(11).came).toBeLessThan(2.2);
    expect(count(5).waited).toBeGreaterThan(2 * count(28).waited);
    expect([0, 1, 5, 15, 40].map(guestPermille)).toEqual([0, 6, 30, 90, 90]);
  });

  it('a Thane\'s rider comes rather in summer, and as many Thanes and guests in a year as if no season were likelier', () => {
    /** Guests a year, Thanes a year, and Thanes whose rider came in summer, of a hall with these reasons, by the game's draw or by even weights. */
    const count = (can: readonly GuestKind[], even: boolean): { guests: number; thanes: number; summer: number } => {
      const [years, rng] = [3_000, RngStream.forStream('guests-thane', can.join())];
      let [guests, thanes, summer, free, busy, last] = [0, 0, 0, 0, 0, undefined as GuestKind | undefined];
      for (let day = 0; day < years * DAYS_PER_YEAR; day += 1) {
        const inYear = day % DAYS_PER_YEAR;
        if (inYear % 11 === 0) busy = day;
        if (day < free || !rng.chance(guestPermille(day - busy))) continue;
        // In winter only kin, and a Thane only while the feast would be over before it.
        const now = can.filter((k) => (k === 'thane' ? inYear <= 56 : k === 'kin' || inYear < 84));
        const rest = now.filter((k) => k !== last);
        const from = rest.length > 0 ? rest : now;
        const kind = !even ? drawKind(rng, now, last, day * TICKS_PER_DAY) : from.length === 0 ? null : rng.weighted(from.map((k) => [k, k === 'thane' ? 4 : GUEST_WEIGHTS[k]] as const));
        if (kind === null) continue;
        guests += 1;
        if (kind === 'thane') { thanes += 1; if (inYear >= 28 && inYear < 56) summer += 1; }
        last = kind;
        busy = day;
        free = day + GUEST_REST_DAYS + (kind === 'thane' ? THANE_WARN_DAYS + 1 : 4);
      }
      return { guests: guests / years, thanes: thanes / years, summer: summer / thanes };
    };
    // With two reasons they come by turns, whatever the season.
    for (const can of [['maker', 'mother', 'thane'], ['kin', 'maker', 'thane'], ['kin', 'mother', 'maker', 'thane']] as const) {
      const [now, before] = [count(can, false), count(can, true)];
      expect(Math.abs(now.guests / before.guests - 1)).toBeLessThan(0.05);
      expect(Math.abs(now.thanes / before.thanes - 1)).toBeLessThan(0.1);
      expect(now.summer).toBeGreaterThan(before.summer + 0.1);
    }
  });

  it('whatever asks something of the player puts them off', () => {
    const h = autumn('guests-busy');
    const { guests } = immigration(h.w);
    const busy = (): number | undefined => (guests.serialize().guests as { busy?: number } | undefined)?.busy;
    const before = busy();
    h.w.game.world.emit({ type: 'CaravanArrived', civ: 'hillfolk' } as never);
    h.w.step(1);
    expect(before ?? 0).toBeLessThan(h.w.tick - 1);
    expect(busy()).toBeGreaterThanOrEqual(h.w.tick - 1);
  });

  it('a save in the middle is the same hall', () => {
    const h = autumn('guests-save');
    maker(h, { thief: true });
    answer(h, 'yes');
    wait(h, () => false, 1);
    const saved = roundTrip(h.w.game).game;
    expect(saved.world.scheduler.byId('21')?.serialize?.()).toEqual(immigration(h.w).serialize());
    const bare = autumn('guests-old').w.game.world.scheduler.byId('21') as ReturnType<typeof immigration>;
    expect(bare.serialize()).not.toHaveProperty('guests');
  });
});
