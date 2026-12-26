/** T-1655, the second half: what becomes of those a people takes, and what each people does about a raid of the hall's (27 § The taken, 18 § The answer). */

import { describe, expect, it } from 'vitest';
import { C, type Item } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { RngStream, seedFor } from '@core/rng';
import type { EntityId } from '@core/types';
import { CAPTIVE_DAYS, goodWorth, lostAt, type SortiesStateV1 } from '@systems/sorties';
import type { ItemsReader } from '@systems/items/reader';
import { answerTo } from '@systems/threats/answer';
import type { ThreatsReader } from '@systems/threats/reader';
import { answerLines } from '@ui/sorties/send-words';
import { campHall, type CampHall } from './camp-hall';

const threats = (h: CampHall): ThreatsReader => h.w.readers.of<ThreatsReader>('18');
const of = (h: CampHall, type: string): Record<string, unknown>[] => h.events.filter((e) => e.type === type) as never;
const pay = (h: CampHall, id: EntityId): unknown => h.w.game.world.applyCommand({ type: 'PayRansom', dwarfId: id } as never);

const LONG = 300_000;

describe('the taken', () => {
  it('bandits ask a price; paid, he is home in the clothes he had, whole, in his squad, and his line is struck', () => {
    const h = campHall();
    const who = h.fighters[0]!;
    const { entities } = h.w.game.world;
    const worn = Object.values(entities.get(who, C.Equipment)!.clothing).filter((id) => id !== 0);
    const weapon = entities.get(who, C.Equipment)!.weapon;
    h.ends({ taken: [who], standing: 4, slain: [{ species: 'hillfolk_bandit', n: 2 }] });
    const standing = h.w.game.world.fortress.reputation.hillfolk ?? 0;
    h.raid('bandit_camp');
    expect(h.reader().held().map((x) => x.id)).toEqual([who]);
    expect(h.reader().awayAt(who)).toMatchObject({ place: h.camp('bandit_camp'), held: true });
    expect(h.reader().sent()[0]!.told!.taken).toEqual([who]);
    expect(entities.get(h.squad, C.Squad)!.members).not.toContain(who);
    expect(entities.alive(weapon)).toBe(false);
    expect(worn.every((id) => entities.alive(id))).toBe(true);
    // Two bandits killed: the Hillfolk mind.
    expect(h.w.game.world.fortress.reputation.hillfolk).toBe(standing - 2);
    expect(pay(h, who)).toMatchObject({ ok: false });
    h.reload();
    h.pass(8);
    const { ransom } = h.reader().held()[0]!;
    expect(ransom).toBeDefined();
    const price = goodWorth({ what: 'item', good: ransom!.good, material: ransom!.material }, h.w.game.registry) * ransom!.count;
    expect(price).toBeGreaterThanOrEqual(300);
    expect(price).toBeLessThan(700);
    const filter = { type: h.w.game.registry.table('items').index(ransom!.good), materialId: h.w.game.registry.table('materials').index(ransom!.material) };
    const short = ransom!.count - h.w.readers.of<ItemsReader>('13').countAvailable(filter);
    if (short > 0) h.w.spawnItem(ransom!.good, ransom!.material, h.w.index(42, 54, 1), short, 1);
    h.w.step(1);
    const had = h.w.readers.of<ItemsReader>('13').countAvailable(filter);
    expect(pay(h, who)).toEqual({ ok: true });
    h.w.step(1);
    expect(h.w.readers.of<ItemsReader>('13').countAvailable(filter)).toBeLessThanOrEqual(had - ransom!.count);
    for (let day = 0; day < 30 && h.reader().held().length > 0; day += 1) h.pass(1);
    expect(h.reader().held()).toEqual([]);
    const now = h.w.game.world.entities;
    expect(now.has(who, C.Away)).toBe(false);
    expect(now.has(who, C.Position)).toBe(true);
    expect(now.get(who, C.Body)!.parts.every((p) => p.wounds.length === 0)).toBe(true);
    expect(now.get(h.squad, C.Squad)!.members).toContain(who);
    expect(now.has(who, C.Soldier)).toBe(true);
    expect(h.reader().grudges().filter((l) => l.kind === 'kin_held').map((l) => l.closed?.how)).toEqual(['home']);
    expect(h.lines.some((l) => l.includes('have kept their word'))).toBe(true);
  }, LONG);

  it('goblins sell nobody: a second raid brings him home; one nobody comes for is given up after a year', () => {
    const h = campHall();
    const [who, other] = h.fighters as [EntityId, EntityId];
    h.ends({ taken: [who, other], standing: 5 });
    h.raid('goblin_camp');
    h.pass(10);
    expect(h.reader().held().map((x) => x.ransom)).toEqual([undefined, undefined]);
    h.ends({ outcome: 'slipped_out', seen: false, standing: 5, freed: [{ species: 'dwarf', who }] });
    h.raid('goblin_camp', { way: 'sneak' });
    expect(h.reader().held().map((x) => x.id)).toEqual([other]);
    expect(h.w.game.world.entities.has(who, C.Position)).toBe(true);
    expect(h.reader().sent()[1]!.told!.freed).toEqual([who]);
    expect(lostAt(h.reader().held()[0]!) - h.w.tick).toBeLessThanOrEqual(CAPTIVE_DAYS * TICKS_PER_DAY);
    // A year is over, on a day that is no season's first: nobody walks in on it.
    const state = h.system().serialize() as SortiesStateV1;
    h.system().deserialize({ ...state, held: state.held!.map((x) => ({ ...x, since: h.w.tick - CAPTIVE_DAYS * TICKS_PER_DAY })) }, undefined as never);
    h.pass(1);
    expect(h.reader().held()).toEqual([]);
    expect(of(h, 'CaptiveLost').map((e) => e['dwarfId'])).toEqual([other]);
    expect(h.w.game.world.entities.alive(other)).toBe(false);
    expect(h.reader().grudges().filter((l) => l.kind === 'kin_killed' && l.closed === undefined)).toHaveLength(1);
  }, LONG);
});

describe('what each people does', () => {
  it('goblins left standing send one raid for what was taken, warned of three days before and told why; a camp taken first is a debt that is off, and two quiet seasons', () => {
    const h = campHall();
    h.w.game.world.fortress.reputation.gloam = 0;
    h.ends({ outcome: 'slipped_out', seen: true, standing: 5, slain: [{ species: 'gloam_warrior', n: 1 }], takings: [{ what: 'item', good: 'bar', material: 'iron', count: 4 }] });
    h.raid('goblin_camp', { way: 'sneak' });
    const [owed] = threats(h).answer().owed;
    expect(owed!.place).toBe(h.camp('goblin_camp'));
    expect(owed!.notBefore - h.w.tick).toBeGreaterThan(19 * TICKS_PER_DAY);
    expect(h.lines.some((l) => l.includes('know who did this'))).toBe(true);
    expect(answerLines(h.words(), h.order({ place: h.camp('goblin_camp') })).join(' ')).toContain('They know us there');
    h.reload();
    expect(threats(h).answer().owed).toEqual([owed]);

    // The day has come: told of, and why.
    h.owedNow();
    h.pass(1);
    const [coming] = threats(h).coming();
    expect(coming).toMatchObject({ kind: 'raid', civ: 'gloam', cause: h.camp('goblin_camp') });
    expect(coming!.arrivalTick - h.w.tick).toBeGreaterThan(2 * TICKS_PER_DAY);
    expect(threats(h).answer().owed).toEqual([]);
    expect(h.lines.some((l) => l.includes('want back what was taken. A '))).toBe(true);
    // A quiet hall's one raid: saved and loaded it still comes.
    h.reload();
    expect(threats(h).coming()).toHaveLength(1);
  }, LONG);

  it('a camp taken: two seasons with no goblin raid by the schedule, and what it owed is off', () => {
    const h = campHall();
    h.ends({ outcome: 'slipped_out', seen: true, standing: 5, slain: [{ species: 'gloam_warrior', n: 1 }] });
    h.raid('goblin_camp', { way: 'sneak' });
    expect(threats(h).answer().owed).toHaveLength(1);
    h.ends({ outcome: 'won', standing: 0, slain: [{ species: 'gloam_warrior', n: 8 }], freed: [{ species: 'human' }],
      takings: [{ what: 'item', good: 'short_sword', material: 'steel', count: 1, quality: 3 }, { what: 'item', good: 'wand', material: 'oak', count: 1, stone: 'ruby' }] });
    const standing = h.w.game.world.fortress.reputation.hillfolk ?? 0;
    h.raid('goblin_camp');
    // The captain's sword is as fine as it was on him, and a wand has its stone.
    const { entities } = h.w.game.world;
    const [items, materials] = [h.w.game.registry.table('items'), h.w.game.registry.table('materials')];
    const got = (good: string): Item => entities.with(C.Item).map((id) => entities.get(id, C.Item)!).find((x) => x.type === items.index(good))!;
    expect(got('short_sword').quality).toBe(3);
    expect(got('wand').stone).toBe(materials.index('ruby'));
    expect(threats(h).answer().owed).toEqual([]);
    expect(h.w.game.world.fortress.reputation.hillfolk).toBe(standing + 10);
    expect(of(h, 'GoblinsQuiet')).toHaveLength(1);
    if ((threats(h).schedulePreview()['raid'] ?? null) === null) expect(h.lines.some((l) => l.includes('Nobody is left at'))).toBe(true);
    else expect(threats(h).answer().lull!.until - h.w.tick).toBeGreaterThan(55 * TICKS_PER_DAY);
    expect(h.reader().seenPlace(h.camp('goblin_camp'))!.wary).toBeUndefined();
  }, LONG);
});

describe('the answer', () => {
  const sacking = (more: Record<string, unknown>): GameEvent => ({ type: 'PlaceSacked', place: 'goblin_camp:7', kind: 'goblin_camp', civ: 'gloam', outcome: 'slipped_out', seen: true, standing: 4, slain: [], loot: 0, ...more }) as never;
  const answer = (more: Record<string, unknown>, day = 30, peril = 2): ReturnType<typeof answerTo> => answerTo(sacking(more), day * TICKS_PER_DAY, { peril, most: 12 }, new RngStream(seedFor('t1655', 'answer')));

  it('nobody saw, nothing was taken and nobody killed, or nobody came back to boast: nothing is owed', () => {
    expect(answer({ seen: false, loot: 900 })).toBeNull();
    expect(answer({})).toBeNull();
    expect(answer({ outcome: 'lost', slain: [{ species: 'gloam_warrior', n: 3 }] })).toBeNull();
  });

  it('the more was taken the more come, never fewer than still stand there nor more than a raid has', () => {
    const size = (more: Record<string, unknown>): number => (answer(more) as { owed: { size: number } }).owed.size;
    expect(size({ loot: 100 })).toBe(6);
    expect(size({ loot: 1100 })).toBe(8);
    expect(size({ loot: 100, standing: 9 })).toBe(9);
    expect(size({ loot: 9000 })).toBe(12);
  });

  it('winter puts it off to the first days of spring where the passes close', () => {
    const day = (from: number, peril: number): number => (answer({ loot: 100 }, from, peril) as { owed: { notBefore: number } }).owed.notBefore / TICKS_PER_DAY;
    expect(day(80, 2)).toBeGreaterThanOrEqual(112);
    expect(day(80, 2)).toBeLessThanOrEqual(121);
    expect(day(80, 3)).toBeLessThan(121);
    expect(answer({ outcome: 'won', standing: 0 }, 30)).toEqual({ until: 86 * TICKS_PER_DAY });
  });
});
