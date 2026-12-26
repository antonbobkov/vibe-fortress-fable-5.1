/** T-1650: what a raid brings home is laid down at the depot, once, and is gone from where it lay (27 § Coming home). */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { PocketTaking } from '@core/pocket';
import type { EntityId } from '@core/types';
import { drawHolds, goodAnswers, placeKey, type HeldGood } from '@systems/sorties';
import { raidHall, type RaidHall } from './raid-hall';
import { robbedHall } from './robbed-hall';

const LONG = 240_000;
const last = (h: RaidHall) => h.reader().sent()[h.reader().sent().length - 1]!;
const until = (h: RaidHall, state: string, days: number): void => { h.w.until(() => last(h).state === state, days * TICKS_PER_DAY); expect(last(h).state).toBe(state); };

/** Units of an item of a material in the hall, whoever has them. */
function units(h: RaidHall, good: string, material?: string): number {
  const { entities } = h.w.game.world;
  const items = h.w.game.registry.table('items');
  const materials = h.w.game.registry.table('materials');
  return entities.with(C.Item).map((id) => entities.get(id, C.Item)!)
    .filter((it) => it.type === items.index(good) && (material === undefined || it.material === materials.index(material))).reduce((n, it) => n + it.count, 0);
}
const lies = (goods: readonly HeldGood[], t: PocketTaking): number => goods.filter((g) => g.what === t.what && g.good === t.good && g.material === t.material).reduce((n, g) => n + g.count, 0);
/** Put goods in the cave the hall knows of. */
const stock = (h: RaidHall, goods: readonly HeldGood[]): void => { (h.reader().place(h.place) as { goods: readonly HeldGood[] }).goods = goods; };

describe('T-1650 the takings', () => {
  it('lays down what they brought, leaves what they left, and the second raid finds no more than that', () => {
    const h = raidHall({ squad: 'iron5-skilled', minDays: 1 });
    stock(h, [
      { what: 'item', good: 'rough_gem', material: 'emerald', count: 6, on: 'rock' }, { what: 'item', good: 'ore', material: 'brimstone', count: 40, on: 'pool' },
      { what: 'item', good: 'bar', material: 'silver', count: 5, on: 'heap' }, { what: 'products', count: 1, on: 'holders' },
    ]);
    const before = h.reader().place(h.place)!.goods;
    const had = { emerald: units(h, 'rough_gem', 'emerald'), silver: units(h, 'bar', 'silver'), brimstone: units(h, 'ore', 'brimstone') };
    expect(h.send({ beasts: [...h.mules], first: ['silver'] })).toBe('ok');
    until(h, 'returning', 8);
    const takings = last(h).told!.takings!;
    expect(takings[0]).toEqual({ what: 'item', good: 'bar', material: 'silver', count: 5 });
    const after = h.reader().place(h.place)!.goods;
    for (const t of takings.filter((g) => ['bar', 'rough_gem'].includes(g.good) || g.material === 'brimstone')) {
      const { [t.material as keyof typeof had]: old } = had;
      expect(units(h, t.good, t.material) - old, t.material).toBe(t.count);
      expect(lies(before, t) - lies(after, t), t.material).toBe(t.count);
    }
    expect(after.every((g) => g.count > 0)).toBe(true);
    expect(lies(after, { what: 'item', good: 'ore', material: 'brimstone', count: 0 })).toBeGreaterThan(0);
    // What the beasts themselves gave is no part of what lay there.
    expect(takings.some((t) => ['skull', 'raw_hide'].includes(t.good))).toBe(true);
    // How much they could carry hangs on who was hurt, so the line is held to what they took.
    const brimstone = takings.find((g) => g.material === 'brimstone')!.count;
    const said = h.lines.find((l) => l.includes('It brings '));
    expect(said).toMatch(/It brings .* ☼\./);
    expect(said).toContain('5 silver bars, ');
    expect(said).toContain(`${brimstone} brimstone`);
    expect(said).toContain('rough emerald');
    expect(h.w.events('SortieReturned')[0]!['takings']).toEqual(takings);
    // They lie at the depot and may be hauled.
    const { entities } = h.w.game.world;
    const silver = entities.with(C.Item).find((id) => entities.get(id, C.Item)!.material === h.w.game.registry.table('materials').index('silver'))!;
    expect(entities.get(silver, C.Item)).toMatchObject({ carriedBy: 0, containerId: 0, reservedBy: 0 });
    until(h, 'home', 2);
    h.reload();
    expect(h.reader().place(h.place)!.goods).toEqual(after);
    expect(last(h).told!.takings).toEqual(takings);

    expect(h.send({ beasts: [...h.mules] })).toBe('ok');
    until(h, 'returning', 8);
    expect(last(h).told!.outcome).toMatch(/won|empty/);
    const again = last(h).told!.takings ?? [];
    expect(again.some((t) => t.material === 'silver')).toBe(false);
    for (const t of again) expect(t.count).toBeLessThanOrEqual(lies(after, t));
  }, LONG);

  it('keeps hands free for what the order names and the miner has still to break out', () => {
    const h = raidHall({ squad: 'iron5-skilled', minDays: 1 });
    stock(h, [{ what: 'item', good: 'ore', material: 'brimstone', count: 5, on: 'rock' }, { what: 'item', good: 'horn', material: 'horn', count: 40, on: 'heap' }]);
    expect(h.send({ hands: [h.home[1]!], first: ['brimstone'] })).toBe('ok');
    until(h, 'returning', 8);
    // One of the five lies loose, and there are horns enough for every hand.
    expect(last(h).told!.takings!.find((t) => t.material === 'brimstone')!.count).toBeGreaterThan(2);
  }, LONG);

  it('takes the hall\'s own cages along for what is to come alive, and brings them home full or empty', () => {
    const h = raidHall({ squad: 'iron5-skilled', minDays: 1 });
    stock(h, [{ what: 'animal', good: 'ember_newt', count: 2, on: 'pool' }]);
    const cages = [0, 1, 2].map((k) => h.w.spawnItem('cage', 'copper', h.w.index(44 + k, 54, Z), 1, 1)) as EntityId[];
    expect(h.send({ beasts: [h.mules[0]!], hands: [h.home[0]!] })).toBe('ok');
    until(h, 'away', 2);
    const { entities } = h.w.game.world;
    expect(cages.filter((id) => entities.get(id, C.Item)!.carriedBy === h.mules[0])).toHaveLength(2);
    until(h, 'returning', 8);
    const newts = last(h).told!.takings!.find((t) => t.good === 'ember_newt')!;
    expect(newts.count).toBeGreaterThan(0);
    const full = cages.filter((id) => (entities.get(id, C.Item)!.occupantId ?? 0) !== 0);
    expect(full).toHaveLength(newts.count);
    for (const id of full) expect(entities.get(entities.get(id, C.Item)!.occupantId!, C.Creature)).toMatchObject({ cagedIn: id });
    for (const id of cages) expect(entities.get(id, C.Item)!.carriedBy).toBe(0);
    expect(entities.with(C.Away)).toEqual([]);
  }, LONG);
});

describe('T-1650 what the hall lacks', () => {
  it('hears of a place that holds what it has none of before a nearer one, but for its first cave', () => {
    const h = raidHall({ minDays: 3 });
    const system = h.system();
    const map = h.world;
    const talk = (): void => { system.handle({ type: 'CaravanAtDepot', civ: 'hillfolk', partyId: 1, depotId: 1 }, { world: h.w.game.world, tick: h.w.game.tick, readers: h.w.readers, emit: (e: never) => h.w.game.world.events.emit(e) } as never); h.w.step(1); };
    const lacks = h.reader().lacks();
    expect(lacks[0]).toBe('brimstone');
    const all = system.inReach().map((p) => ({ key: placeKey(p), goods: drawHolds(map, p, h.w.game.registry) }));
    const wanted = lacks.find((l) => all.some(({ key, goods }) => key !== h.place && goods.some((g) => goodAnswers(l, g, h.w.game.registry))) && !(h.reader().seenPlace(h.place)!.goods!).some((g) => goodAnswers(l, g, h.w.game.registry)))!;
    expect(wanted).toBeDefined();
    talk();
    const first = system.inReach().find((p) => p.first === true)!;
    expect(h.reader().seen().filter((p) => p.known !== 'rumoured').map((p) => p.key).sort()).toEqual([h.place, placeKey(first)].sort());
    if (h.reader().seenPlace(placeKey(first))?.said !== wanted) talk();
    const told = h.reader().seen().find((p) => p.said === wanted)!;
    expect(told).toMatchObject({ said: wanted, known: 'known' });
    expect(goodAnswers(wanted, told.goods![0]!, h.w.game.registry)).toBe(true);
    expect(h.lines.filter((l) => l.includes('tell of')).join('\n')).toMatch(/^day [\d.]+: The Hillfolk traders tell of .+ in .+, a beast cave, \d+ days? to the /m);
    // With some of it in the hall, it is no lack.
    h.w.spawnItem('ore', 'brimstone', h.w.index(44, 58, Z), 1, 1);
    expect(h.reader().lacks()).not.toContain('brimstone');
  }, LONG);

  it('gives the party a thought of the road, and the ones at home an empty chair', () => {
    const h = raidHall({ squad: 'iron5-skilled', minDays: 1 });
    stock(h, [{ what: 'item', good: 'bar', material: 'silver', count: 5, on: 'heap' }]);
    const { entities } = h.w.game.world;
    const [friend, spouse] = [h.home[0]!, h.home[1]!];
    const goes = h.fighters[0]!;
    entities.add(friend, C.Relationships, { ...entities.get(friend, C.Relationships)!, friends: [goes] });
    entities.add(spouse, C.Relationships, { ...entities.get(spouse, C.Relationships)!, spouse: goes });
    const thinks = (id: EntityId): string[] => h.w.readers.of<{ thoughts(id: EntityId): { id: string; text: string }[] }>('15').thoughts(id).map((t) => t.text);
    expect(h.send({ first: ['silver'] })).toBe('ok');
    until(h, 'away', 2);
    h.w.step(2);
    expect(thinks(friend)).toContain('There is an empty chair at supper. I know whose.');
    expect(thinks(spouse)).toContain('The other side of the bed is cold.');
    until(h, 'returning', 8);
    h.w.step(2);
    expect(last(h).told!.home).toHaveLength(h.fighters.length);
    expect(thinks(goes)).toEqual(expect.arrayContaining(['Saw another valley. Ours is better.', 'We went for silver. We have it.']));
    expect(thinks(friend)).toContain('They are back. I counted them twice.');
  }, LONG);
});

describe('T-1650 what is ours in a place they only stole out of', () => {
  it('comes home as far as they have room beside the goods, the dead first, and answers for nobody', () => {
    for (const [ore, home] of [[1, 5], [40, 1]] as const) {
      const h = robbedHall({ wave: 1, minDays: 1 });
      const who = { id: h.home[2]!, name: 'Odd Fellow', friends: [] };
      const book = (h.system() as unknown as { book: { leftThere: (p: string, t: unknown[], d: unknown[], c: unknown) => void } }).book;
      const kit = Array.from({ length: 4 }, () => ({ ...h.system()['book'].leaving(h.thing('helm', 'iron'), h.ctx()) }));
      book.leftThere(h.place, [...kit, { kind: 'body', type: 'skeleton', count: 1, worth: 0, name: who.name, who: who.id }], [who], h.ctx());
      h.fated((r) => ({ ...r, outcome: 'slipped_out', takings: [{ what: 'item', good: 'ore', material: 'brimstone', count: ore }] }));
      expect(h.send({ way: 'sneak' })).toBe('ok');
      until(h, 'returning', 8);
      const back = h.reader().grudges()[0]!.things!.filter((t) => t.home !== undefined);
      expect(back).toHaveLength(home);
      expect(back.some((t) => t.kind === 'body')).toBe(true);
      expect(h.reader().grudges()[0]!.closed?.how).toBe(home === 5 ? 'home' : undefined);
    }
  }, LONG);
});
