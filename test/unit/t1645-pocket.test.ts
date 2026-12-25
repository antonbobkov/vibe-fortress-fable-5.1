/**
 * T-1645: the small map of the hall's own raids (`src/app/pocket.ts`). A fight is a pure function of its record, whatever
 * runs beside it and however it is cut; it leaves no trace in the hall; and each dwarf and thing that went is somewhere.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, HeadlessGame } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { Pocket, partyOf, pocketSystems } from '@app/pocket';
import { C } from '@core/components';
import { entityIndex } from '@core/entities';
import { idsToStrings } from '@core/id-fields';
import { POCKET_MAX_TICKS, POCKET_TICKS_PER_HALL_TICK, POCKET_TURN_TICKS, type PocketInput, type PocketResult } from '@core/pocket';
import { serializeJson, serializeValue } from '@core/serialize';
import { FIGHTS, hallWith, inputFor, type PocketFight } from '../scenarios/pocket-fights';

const FIGHT_KINDS: readonly PocketFight[] = ['cave', 'camp', 'hold'];

/** A record as a save would hold it. */
const saved = (input: PocketInput): PocketInput => JSON.parse(serializeJson(input)) as PocketInput;


describe('T-1645 one fight, however it is worked out', () => {
  it.each(FIGHT_KINDS)('%s: whole, in slices of any size and from its saved record, the same to the last tile', (kind) => {
    const sending = hallWith(FIGHTS[kind].squads);
    const input = inputFor(sending, kind, 0);
    const whole = new Pocket(input);
    const result = whole.seal();
    for (const cut of [1, 7, 500]) {
      const pocket = new Pocket(saved(input));
      while (!pocket.runTo(pocket.ticks + cut));
      expect(pocket.result()).toEqual(result);
      expect(pocket.game.hash()).toBe(whole.game.hash());
    }
    expect(new Pocket({ ...input, seed: `${input.seed}'` }).seal().digest).not.toBe(result.digest);
  });

  it('is the same with every system of the game on the small map as with the few it loads, the job board at rest in both', () => {
    const have = new Set(pocketSystems().map((s) => s.id));
    for (const [squads, kind] of [[['iron5-skilled'], 'cave'], [['steel'], 'camp']] as const) {
      const input = inputFor(hallWith(squads), kind, 1);
      const rest = HeadlessGame.standardSystems(FLAT_TEST_SPEC, []).filter((s) => !have.has(s.id));
      expect(new Pocket(input, undefined, [...rest, ...pocketSystems()]).seal()).toEqual(new Pocket(input).seal());
    }
  });
});

describe('T-1645 the hall does not know of it', () => {
  it('keeps its hash and its streams with a fight beside it, and the fight its digest across a save and load of the hall', () => {
    const alone = hallWith(FIGHTS.camp.squads);
    const sender = hallWith(FIGHTS.camp.squads);
    const input = inputFor(sender, 'camp', 2);
    expect(sender.hall.hash()).toBe(alone.hall.hash());

    const pocket = new Pocket(input);
    for (let k = 0; k < 150; k += 1) {
      sender.hall.step(1);
      pocket.runTo(pocket.ticks + POCKET_TICKS_PER_HALL_TICK);
    }
    expect(pocket.done).toBe(false);
    alone.hall.step(150);
    expect(sender.hall.hash()).toBe(alone.hall.hash());

    // A save keeps the record alone; the loaded game works the fight out again as far as it had come, and goes on.
    const reached = pocket.ticks;
    const loaded = roundTrip(sender.hall.game).game;
    const again = new Pocket(saved(input));
    again.runTo(reached);
    expect(again.game.hash()).toBe(pocket.game.hash());
    while (!again.done) {
      loaded.step(1);
      alone.hall.step(1);
      again.runTo(again.ticks + POCKET_TICKS_PER_HALL_TICK);
    }
    expect(again.result()).toEqual(pocket.seal());
    expect(loaded.hash()).toBe(alone.hall.hash());
  });
});

describe('T-1645 who and what crosses', () => {
  const check = (input: PocketInput, r: PocketResult): void => {
    const went = input.party.rows;
    const people = went.filter((row) => row.kind === 'creature').map((row) => row.id);
    expect([...r.home, ...r.left.map((x) => x.id), ...r.taken.map((x) => x.id), ...r.dead.map((x) => x.id)].sort((a, b) => a - b)).toEqual(people);
    const back = r.back.filter((row) => entityIndex(row.id) < input.party.firstSlot).map((row) => row.id);
    const named = [...back, ...r.things.map((t) => t.id), ...r.taken.map((x) => x.id), ...r.left.map((x) => x.id), ...r.taken.map((x) => x.id), ...r.dead.map((x) => x.id)];
    expect(new Set(named).size).toBe(named.length);
    expect(named.sort((a, b) => a - b)).toEqual(went.map((row) => row.id).sort((a, b) => a - b));
    // No stack comes home larger than it went.
    const count = (rows: typeof went, id: number): number => (rows.find((row) => row.id === id)?.components[C.Item.name] as { count: number } | undefined)?.count ?? 0;
    for (const row of r.back) if (back.includes(row.id)) expect(count(r.back, row.id)).toBeLessThanOrEqual(count(went, row.id));
  };

  it('every component arrives as it left, under the same id, and the hall is not written to', () => {
    const sending = hallWith(['steel']);
    const hall = sending.hall.game;
    const before = hall.hash();
    const input = inputFor(sending, 'camp', 0);
    const pocket = new Pocket(input);
    expect(hall.hash()).toBe(before);
    const plain = (game: HeadlessGame, id: number, type: typeof C.Body | typeof C.Skills | typeof C.Equipment | typeof C.Item | typeof C.Rune): string => {
      const value = game.world.entities.get(id, type as typeof C.Body);
      return value === undefined ? '-' : serializeJson(serializeValue(idsToStrings(type.name, value, game.registry)));
    };
    for (const row of input.party.rows) {
      for (const type of [C.Body, C.Skills, C.Equipment, C.Item, C.Rune]) expect(plain(pocket.game, row.id, type)).toBe(plain(hall, row.id, type));
    }
    expect(pocket.game.world.entities.with(C.Rune).length).toBeGreaterThan(0);
  });

  it.each(FIGHT_KINDS)('%s: each dwarf and thing is home, left, dead, lying there or used up, and no two of them', (kind) => {
    const sending = hallWith(FIGHTS[kind].squads);
    for (let n = 0; n < 3; n += 1) {
      const input = inputFor(sending, kind, n);
      check(input, new Pocket(input).seal());
    }
  });
});

describe('T-1645 the order to turn back', () => {
  it('takes home who can walk once that many are down, and everybody at the turn tick', () => {
    const sending = hallWith(FIGHTS.hold.squads);
    const input = inputFor(sending, 'hold', 2);
    const turned = new Pocket(input).seal().moments;
    const at = turned.find((m) => m.kind === 'turned')?.at ?? 0;
    expect(new Set(turned.filter((m) => (m.kind === 'down' || m.kind === 'died') && m.at <= at).map((m) => m.who)).size).toBeGreaterThanOrEqual(input.turnBack);
    expect(new Pocket({ ...input, turnBack: 0 }).seal().moments.some((m) => m.kind === 'turned')).toBe(false);

    // Hands at the edge whom nobody troubles go home at the turn tick, and nobody comes to the place by 18's schedule.
    const people = input.party.rows.filter((row) => row.kind === 'creature').map((row) => row.id);
    const quiet = new Pocket({ ...input, party: partyOf(sending.hall.game, [], people.slice(0, 6)), holders: FIGHTS.cave.holders, ground: { kind: 'cave', seed: 'quiet' } });
    const r = quiet.seal();
    expect(r.outcome).toBe('turned_back');
    expect(r.ticks).toBeGreaterThanOrEqual(POCKET_TURN_TICKS);
    expect(r.ticks).toBeLessThan(POCKET_MAX_TICKS);
    expect(r.home).toHaveLength(6);
    expect(quiet.game.world.entities.with(C.Hostile)).toHaveLength(FIGHTS.cave.holders.length);
  });
});
