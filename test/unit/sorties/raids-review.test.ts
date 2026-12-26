/** The review of the hall's own raids (reports/audits/2026-12-26-raids-review.md): what went wrong where two parts of it touch, a test for each. */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import type { ItemsReader } from '@systems/items/reader';
import { CAPTIVE_DAYS, type HeardPlace, type SortiesStateV1 } from '@systems/sorties';
import { gravesHour, type GraveDebt } from '@systems/threats/grave-walk';
import { awayRoll, partyText, stillWith } from '@ui/sorties/words';
import { campHall, type CampHall, type CampKind } from './camp-hall';
import { goblinsAt } from './raid-hall';
import { playRaids } from './raids-fuzz';
import { robbedHall } from './robbed-hall';

const LONG = 300_000;
const last = (h: CampHall) => h.reader().sent().at(-1)!;
const place = (h: CampHall, kind: CampKind): HeardPlace => h.reader().place(h.camp(kind))!;
const until = (h: CampHall, done: () => boolean, days = 40): void => { for (let k = 0; k < days * 24 && !done(); k += 1) h.pass(1 / 24); expect(done()).toBe(true); };
/** They are off the map, on their way there. */
const away = (h: CampHall, kind: CampKind, more: Parameters<CampHall['send']>[0] = {}): void => {
  expect(h.send({ place: h.camp(kind), ...more })).toBe('ok');
  until(h, () => last(h).state === 'away', 4);
};
const home = (h: CampHall): void => until(h, () => last(h).told !== undefined);
/** The held, as if they had been there so many days, or with other words changed. */
const held = (h: CampHall, more: (x: NonNullable<SortiesStateV1['held']>[number]) => object): void => {
  const state = h.system().serialize() as SortiesStateV1;
  h.system().deserialize({ ...state, held: state.held!.map((x) => ({ ...x, ...more(x) })) }, undefined as never);
};

describe('what is in the hall stays there while they are away', () => {
  it('no spare armour of the armoury flies to a soldier on the road', () => {
    const h = campHall();
    away(h, 'goblin_camp');
    const { entities } = h.w.game.world;
    const spare = ['shield', 'helm', 'mail_shirt'].map((type) => h.w.spawnItem(type, 'steel', h.w.index(30, 30, Z), 1, 5));
    h.pass(4);
    for (const id of h.fighters) expect(entities.has(id, C.Equipment)).toBe(false);
    for (const id of spare) expect(h.fighters).not.toContain(entities.get(id, C.Item)?.carriedBy);
  }, LONG);
});

describe('what a place has', () => {
  it('a raid that is lost with the last of the holders leaves it empty, and opened as they opened it', () => {
    const h = campHall({ kinds: ['barrow_field'] });
    h.ends({ outcome: 'lost', taken: h.fighters, standing: 0, marks: { dug: [0, 1], quiet: [1] } });
    h.raid('barrow_field');
    expect(last(h).told!.outcome).toBe('lost');
    expect(place(h, 'barrow_field').marks).toEqual({ dug: [0, 1], quiet: [1] });
    expect(place(h, 'barrow_field').emptyUntil).toBeGreaterThan(h.w.tick);
    expect(h.reader().holders(h.camp('barrow_field'))).toEqual([]);
  }, LONG);

  it('a ransom paid while a raid is on its way there lies in the hoard when that raid is told of', () => {
    const h = campHall();
    h.ends({ taken: [h.fighters[0]!], standing: 4 });
    h.raid('bandit_camp');
    h.ends({ outcome: 'turned_back', standing: 4 });
    away(h, 'bandit_camp');
    held(h, () => ({ ransom: { good: 'cloth', material: 'flax_cloth', count: 50, asked: h.w.tick } }));
    h.w.spawnItem('cloth', 'flax_cloth', h.w.index(42, 54, Z), 50, 1);
    h.w.step(1);
    const linen = (): number => place(h, 'bandit_camp').goods.filter((g) => g.good === 'cloth' && g.material === 'flax_cloth').reduce((sum, g) => sum + g.count, 0);
    const before = linen();
    expect(h.w.game.world.applyCommand({ type: 'PayRansom', dwarfId: h.fighters[0]! } as never)).toEqual({ ok: true });
    home(h);
    expect(linen()).toBe(before + 50);
  }, LONG);
});

describe('one who is held, and the raid that comes for him', () => {
  it('is not given up, nor walks in by himself, while they are on their way home with him', () => {
    const h = campHall();
    const who = h.fighters[0]!;
    h.ends({ taken: [who], standing: 5 });
    h.raid('goblin_camp');
    h.ends({ outcome: 'won', standing: 0, freed: [{ species: 'dwarf', who }] });
    away(h, 'goblin_camp');
    held(h, () => ({ since: h.w.tick - (CAPTIVE_DAYS - 1) * TICKS_PER_DAY }));
    home(h);
    expect(h.events.filter((e) => e.type === 'CaptiveLost')).toEqual([]);
    expect(h.w.game.world.entities.has(who, C.Position)).toBe(true);
    expect(h.events.filter((e) => e.type === 'CaptiveReturned').map((e) => e['how'])).toEqual(['freed']);
  }, LONG);

  it('steps on with them where they are called in to, and not among the enemy at the gate they left by', () => {
    const h = campHall();
    const who = h.fighters[0]!;
    h.ends({ taken: [who], standing: 5 });
    h.raid('goblin_camp');
    h.ends({ outcome: 'won', standing: 0, freed: [{ species: 'dwarf', who }] });
    away(h, 'goblin_camp');
    const gate = (h.system() as unknown as { sorties: { gate: number }[] }).sorties.at(-1)!.gate;
    until(h, () => h.w.tick >= last(h).due! - 100);
    const { map } = h.w.game.world;
    const [x, y] = [map.xOf(gate), map.yOf(gate)];
    goblinsAt(h.w, Math.min(x, map.w - 4), Math.max(1, Math.min(y, map.h - 2)));
    h.w.until(() => last(h).state === 'waiting', 300);
    const { tile } = h.reader().callIn()!;
    expect(tile).not.toBe(gate);
    expect(h.w.game.world.applyCommand({ type: 'CallInSortie', sortieId: last(h).id } as never)).toMatchObject({ ok: true });
    expect(h.w.game.world.services.movement!.tileOf(who)).toBe(tile);
  }, LONG);

  it('counts once among those who are away, and the dead and the lost mules of a raid no more in its party', () => {
    const h = campHall();
    const who = h.fighters[0]!;
    h.ends({ taken: [who], standing: 5 });
    expect(h.send({ place: h.camp('goblin_camp') })).toBe('ok');
    until(h, () => last(h).told !== undefined);
    expect(last(h).state).toBe('returning');
    expect(awayRoll(h.words()).rows.map((r) => r.id)).toEqual([who]);
    expect(awayRoll(h.words()).n).toBe(1);
    const sortie = last(h);
    const told = { ...sortie, beasts: [999_999], told: { ...sortie.told!, beasts: [] } };
    expect(partyText(h.words(), { ...told, ...stillWith(told) })).not.toMatch(/\ba $|\ba,|and a $/);
    expect(stillWith(told).members).not.toContain(who);
  }, LONG);
});

describe('things with a name', () => {
  const sword = (h: CampHall, name: string): EntityId => h.w.game.world.services.items!.layArtifact!({ type: 'short_sword', material: 'steel', name, traits: [] } as never, 5, h.w.index(30, 30, Z), { road: 'inspired', how: 'made', flags: ItemFlag.Forbidden } as never);
  const items = (h: CampHall): ItemsReader => h.w.readers.of<ItemsReader>('13');

  it('one that a captain lost at the gate while they took it from the captain at home is there once', () => {
    const h = campHall({ kinds: ['goblin_hold'], peril: 4 });
    const id = sword(h, 'Grimsong');
    h.w.step(1);
    const art = h.w.game.world.services.items!.artifactOf!(id)!;
    // Nobody takes it with him.
    h.w.game.world.services.items!.setFlag(id, ItemFlag.Forbidden, true);
    h.ends({ outcome: 'won', standing: 0, takings: [{ what: 'artifact', good: 'short_sword', material: 'steel', count: 1, quality: 5, art }] });
    h.raid('goblin_hold');
    expect(items(h).artifacts().filter((r) => r.name === 'Grimsong')).toHaveLength(1);
    expect(h.w.game.world.entities.with(C.Item).filter((x) => h.w.game.world.entities.get(x, C.Item)?.name === 'Grimsong')).toEqual([id]);
    expect(last(h).told!.takings ?? []).toEqual([]);
  }, LONG);

  it('another that bears the name of one at home comes in all the same', () => {
    const h = campHall({ kinds: ['goblin_hold'], peril: 4 });
    const id = sword(h, 'Grimsong');
    h.w.step(1);
    const art = h.w.game.world.services.items!.artifactOf!(id)!;
    h.w.game.world.services.items!.setFlag(id, ItemFlag.Forbidden, true);
    const other = { ...art, design: { ...art.design, type: 'axe' } };
    h.ends({ outcome: 'won', standing: 0, takings: [{ what: 'artifact', good: 'axe', material: 'steel', count: 1, quality: 5, art: other }] });
    h.raid('goblin_hold');
    expect(items(h).artifacts().filter((r) => r.name === 'Grimsong')).toHaveLength(2);
    expect(last(h).told!.takings ?? []).toHaveLength(1);
  }, LONG);
});

describe('the grudge book', () => {
  it('closes a line when the last thing of it that is not home is the one with a name, and a captain brings that', () => {
    const h = robbedHall();
    const core = (h.w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const named = core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Grimsong' }, 2, h.w.index(30, 30, Z), { road: 'inspired', how: 'made', crafterId: h.home[0]! });
    h.rob('bandits', [named, h.thing('helm', 'steel')]);
    const line = () => h.reader().grudges()[0]!;
    // As a raid that fell writes it: one line for all that was left there.
    const book = (h.system() as unknown as { book: { lines: { kind: string; things: object[] }[] } }).book;
    const [art, helm] = [true, false].map((named) => book.lines.find((l) => (l.kind === 'artifact') === named)!.things[0]!);
    book.lines.splice(0, 9, { id: 1, kind: 'kit_left', place: line().place, tick: line().tick, things: [art, helm] } as never);
    h.system().settleGrudges(line().place, { things: [{ key: '1:1' }], won: false, at: h.w.index(56, 48, Z) }, h.ctx());
    h.w.step(2);
    expect(line().closed).toBeUndefined();
    const kept = h.w.readers.of<ItemsReader>('13').artifacts().find((r) => r.name === 'Grimsong')!.away!.item;
    core.gainArtifact(core.layArtifact(kept.design, kept.quality, h.w.index(20, 20, Z), { ...kept, flags: 256 }), 'taken');
    h.w.step(2);
    expect(line().closed?.how).toBe('home');
  }, LONG);

  it('has bandits sell nothing that a raid on its way home may have with it', () => {
    const h = robbedHall();
    h.rob('bandits', [h.thing('helm', 'steel')]);
    const line = () => h.reader().grudges()[0]!;
    const key = `${line().id}:0`;
    const over = { ...h.ctx(), tick: line().tick + 2 * TICKS_PER_YEAR };
    const sorties = (h.system() as unknown as { sorties: object[] }).sorties;
    sorties.push({ id: 99, place: line().place, state: 'away', members: [], hands: [], beasts: [], squads: [], input: { ours: [{ key }] } });
    h.system().handle({ type: 'DayPassed' } as never, over);
    expect(line().closed).toBeUndefined();
    sorties.pop();
    h.system().handle({ type: 'DayPassed' } as never, over);
    expect(line().closed?.how).toBe('sold');
  }, LONG);
});

describe('what a grave wants back', () => {
  it('waits for the thing that somebody has with him on a raid', () => {
    const h = campHall({ kinds: ['goblin_camp', 'barrow_field'] });
    const blade = h.w.game.world.entities.get(h.fighters[0]!, C.Equipment)!.weapon;
    away(h, 'goblin_camp');
    const ctx = { world: h.w.game.world, tick: h.w.tick, registry: h.w.game.registry, readers: h.w.readers, emit: () => {} } as never;
    const debt: GraveDebt = { place: h.camp('barrow_field'), grave: 1, things: [blade], due: 0 };
    expect(gravesHour(ctx, [debt], true, false)).toEqual([{ ...debt, things: [blade] }]);
    home(h);
    h.w.step(2);
    const now = { world: h.w.game.world, tick: h.w.tick, registry: h.w.game.registry, readers: h.w.readers, emit: () => {} } as never;
    const [walks] = gravesHour(now, [debt], true, false);
    expect(walks?.walks).toBeDefined();
  }, LONG);
});

describe('an order', () => {
  it('counts nobody twice, and takes no soldier for a hand', () => {
    const h = campHall();
    const [one] = h.home as [EntityId];
    expect(h.send({ place: h.camp('goblin_camp'), hands: [one, one], beasts: [h.mules[0]!, h.mules[0]!] })).toBe('ok');
    expect(last(h).hands).toEqual([one]);
    expect(last(h).beasts).toEqual([h.mules[0]!]);
    h.w.game.world.applyCommand({ type: 'CancelSortie', sortieId: last(h).id } as never);
    h.w.game.world.applyCommand({ type: 'CreateSquad', name: 'Others' } as never);
    const squads = h.w.game.world.entities.with(C.Squad);
    expect(h.w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squads.at(-1)!, members: [one] } as never)).toEqual({ ok: true });
    expect(h.send({ place: h.camp('goblin_camp'), hands: [one] })).toBe('not_found');
  }, LONG);
});

describe('raids by chance', () => {
  // Many seeds and longer: test/perf/t_review_raids_probe.test.ts.
  it('leave each dwarf and each thing in one place on every day, and a save that is the game', () => {
    const run = playRaids({ seed: 1, days: 20 });
    expect(run.faults).toEqual([]);
    expect(run.counts['send.ok']).toBeGreaterThan(0);
  }, LONG);
});
