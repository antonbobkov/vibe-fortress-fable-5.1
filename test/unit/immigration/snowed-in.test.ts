/** 21 § The traveller snowed in: the knock, a yes and a no, each payment, a death, and a save in the middle. */
import { describe, expect, it } from 'vitest';
import { dayOfSeasonOf, seasonOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { killCreature } from '@systems/health/tick';
import { drawTraveller, type TravellerState } from '@systems/immigration/traveller';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import { stepOff, stepOn } from '@systems/sorties/away';
import type { TerrainSystem } from '@systems/terrain';
import type { ThreatsSystem } from '@systems/threats';
import { HALL_Z, answer, guest, hall, immigration, roundTrip, say, seedOf, travellerOf, wait, type Hall } from './snowed-in-hall';

const { registry } = hall('snowed-in-registry').w.game;
const SEED = seedOf(registry, (who) => who.civ === 'hillfolk' && who.flaw === undefined);
const stock = (h: Hall, type: string): number => h.w.readers.of<ItemsReader>('13').count(type);
const thoughts = (h: Hall, id: EntityId): string[] => h.w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.id);
const last = (h: Hall, type: 'TravellerPaid' | 'TravellerLeft' | 'TravellerWord' | 'TravellerDied' | 'TravellerFlaw' | 'TravellerOffered'): Record<string, unknown> => h.w.events(type).at(-1) as unknown as Record<string, unknown>;
const state = (h: Hall): TravellerState => immigration(h.w).traveller.serialize().traveller as TravellerState;
const ctxOf = (h: Hall, system: string): TickContext => (h.w.game.world as unknown as { tickContext(of: unknown): TickContext }).tickContext(h.w.game.world.scheduler.byId(system));
const paid = (h: Hall): boolean => wait(h, () => h.w.events('TravellerPaid').length > 0, 40);

describe('21 § The traveller snowed in: the knock', () => {
  it('comes in the snow of a later winter, stands inside the door, and is somebody', () => {
    const h = hall(SEED);
    h.w.forceWeather('clear');
    expect(wait(h, () => h.w.events('TravellerOffered').length > 0, 9)).toBe(false);
    h.w.forceWeather('snow');
    expect(wait(h, () => h.w.events('TravellerOffered').length > 0, 2)).toBe(true);
    const who = travellerOf(h.w)!;
    const drawn = drawTraveller(SEED, 2, registry, new Set())!;
    expect(who).toMatchObject({ phase: 'door', name: drawn.name, civ: 'hillfolk', skill: drawn.skill, level: drawn.level, hours: 24, known: null });
    expect(h.w.game.world.entities.get(who.id, C.Creature)).toMatchObject({ name: drawn.name, faction: 'trader:hillfolk' });
    const at = h.w.game.world.services.movement!.tileOf(who.id);
    expect(at).toBe(h.under(25, 21));
    expect(h.w.map.hasFlag(at, TileFlag.Outdoor)).toBe(false);
    expect(say(h.w, h.w.events('TravellerOffered')[0]!)).toMatch(new RegExp(`^! A stranger stands at the door in the snow: ${drawn.name}, a .+ of the Hillfolk\\. Shall they come in\\?$`));
  });

  it('never in the first winter, nor under an alarm, nor within three years of the last', () => {
    const first = hall(seedOf(registry, () => true), {}, 1);
    expect(wait(first, () => first.w.events('TravellerOffered').length > 0, 18)).toBe(false);
    const alarm = hall(SEED, {}, 2, 9);
    alarm.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    expect(wait(alarm, () => alarm.w.events('TravellerOffered').length > 0, 3)).toBe(false);
    const again = hall(SEED, {}, 2, 9);
    immigration(again.w).traveller.restore({ year: 0, phase: 'gone', id: 1, name: 'Wat', civ: 'hillfolk', sex: 0, skill: 'brewing', level: 7, why: 'songs', pay: 'tale' });
    expect(wait(again, () => again.w.events('TravellerOffered').length > 0, 3)).toBe(false);
  });

  it('is one winter in three at the most, by the seed and the year alone', () => {
    let came = 0;
    let before = -9;
    for (let year = 2; year < 602; year += 1) if (year - before >= 3 && drawTraveller('snowed-in-count', year, registry, new Set()) !== null) { came += 1; before = year; }
    expect(came).toBeGreaterThan(110);
    expect(came).toBeLessThanOrEqual(200);
  });
});

describe('21 § The traveller snowed in: the answer', () => {
  it('a yes: a place by the hearth, a meal and a drink an evening, and a lesson', () => {
    const h = hall(SEED);
    const id = guest(h, { skill: 'brewing', level: 8 });
    const meals = stock(h, 'lavish_meal');
    const pupil = h.ids[2]!;
    expect(travellerOf(h.w)).toMatchObject({ phase: 'guest', pupil });
    const xp = h.w.game.world.entities.get(pupil, C.Skills)!.xp.reduce((a, b) => a + b, 0);
    wait(h, () => (state(h).evenings ?? 0) === 3, 5);
    expect(stock(h, 'lavish_meal')).toBeLessThanOrEqual(meals - 3);
    expect(state(h)).toMatchObject({ ate: 3, drank: 3 });
    expect(h.w.game.world.entities.get(pupil, C.Skills)!.xp.reduce((a, b) => a + b, 0)).toBe(xp + 60);
    const p = h.w.map.unpack(h.w.game.world.services.movement!.tileOf(id));
    expect(Math.max(Math.abs(p.x - 28), Math.abs(p.y - 26))).toBeLessThanOrEqual(3);
    expect(p.z).toBe(HALL_Z);
  });

  it('a no costs nothing: they walk off the map, and in spring there is word of them', () => {
    const h = hall(SEED);
    wait(h, () => travellerOf(h.w) !== null, 15);
    const { id, name } = travellerOf(h.w)!;
    expect(answer(h.w, 'maybe')).toMatchObject({ ok: false, reason: 'bad_setting' });
    expect(answer(h.w, 'no')).toMatchObject({ ok: true });
    expect(answer(h.w, 'yes')).toMatchObject({ ok: false, reason: 'no_traveller' });
    h.w.step(1);
    expect(say(h.w, h.w.events('TravellerLeft')[0]!)).toBe(`${name} is turned away, and goes on into the snow.`);
    expect(wait(h, () => !h.w.game.world.entities.alive(id), 3)).toBe(true);
    expect(h.ids.flatMap((d) => thoughts(h, d)).filter((t) => t.startsWith('traveller'))).toEqual([]);
    expect(wait(h, () => h.w.events('TravellerWord').length > 0, 40)).toBe(true);
    expect(last(h, 'TravellerWord')).toMatchObject({ name, refused: true });
    expect(seasonOf(h.w.tick)).toBe(0);
    if (last(h, 'TravellerWord')['fate'] === 'home') expect(state(h).told).toBe('shut');
    expect(say(h.w, { ...h.w.events('TravellerWord')[0]!, fate: 'home' })).toBe(`Word from the road: ${name} got home. They tell everyone there how our door looks from outside.`);
    expect(say(h.w, { ...h.w.events('TravellerWord')[0]!, fate: 'snow' })).toBe(`The snow is off the road, and ${name} was under it. It had been a long way to the next door.`);
  });

  it('no answer in a day is a no; a guest can be sent on; three empty tables and they go', () => {
    const silent = hall(SEED);
    expect(wait(silent, () => silent.w.events('TravellerLeft').length > 0, 15)).toBe(true);
    expect(last(silent, 'TravellerLeft')['reason']).toBe('unanswered');
    const sent = hall(SEED);
    guest(sent);
    wait(sent, () => false, 1);
    expect(answer(sent.w, 'no')).toMatchObject({ ok: true });
    sent.w.step(1);
    expect(last(sent, 'TravellerLeft')['reason']).toBe('sent');
    const bare = hall(SEED, { meals: 0, drinks: 9 });
    guest(bare);
    expect(wait(bare, () => bare.w.events('TravellerLeft').length > 0, 5)).toBe(true);
    expect(last(bare, 'TravellerLeft')['reason']).toBe('hungry');
    expect(state(bare).refused).toBeUndefined();
  });
});

describe('21 § The traveller snowed in: spring', () => {
  it('a tale: something true of this world, and everyone is the better for it', () => {
    const h = hall(SEED, {}, 2, 14);
    const id = guest(h, { pay: 'tale', why: 'songs' });
    const { name } = state(h);
    expect(paid(h)).toBe(true);
    expect(seasonOf(h.w.tick)).toBe(0);
    expect(dayOfSeasonOf(h.w.tick)).toBe(1);
    const tale = last(h, 'TravellerPaid');
    expect(tale).toMatchObject({ pay: 'tale', name });
    expect(say(h.w, h.w.events('TravellerPaid')[0]!)).toMatch(new RegExp(`^! The road is open\\. For \\d+ meals and \\d+ drinks ${name} pays with a tale, and goes home\\. It is about `));
    wait(h, () => false, 1);
    for (const d of h.ids) expect(thoughts(h, d)).toContain('traveller_tale');
    expect(wait(h, () => !h.w.game.world.entities.alive(id), 3)).toBe(true);
    expect(state(h)).toMatchObject({ phase: 'gone', told: 'fire' });
    wait(h, () => false, 5);
    expect(h.w.events('TravellerWord')).toHaveLength(0);
  });

  it('a mark: a vein nobody had seen is on the map, whole', () => {
    const h = hall(SEED, {}, 2, 14);
    const gold = registry.table('materials').index('native_gold');
    const vein = Array.from({ length: 8 }, (_, k) => h.w.index(40 + k, 40, HALL_Z - 6));
    for (const t of vein) h.w.map.setMaterial(t, gold);
    guest(h, { pay: 'mark', why: 'surveyor' });
    expect(paid(h)).toBe(true);
    expect(last(h, 'TravellerPaid')).toMatchObject({ pay: 'mark', what: 'vein', of: 'native_gold', tile: vein[0] });
    expect(vein.every((t) => h.w.map.hasFlag(t, TileFlag.Discovered))).toBe(true);
    expect(h.w.map.hasFlag(h.w.index(40, 41, HALL_Z - 6), TileFlag.Discovered)).toBe(false);
    expect(say(h.w, h.w.events('TravellerPaid')[0]!)).toContain(`pays with a mark on the map, and goes home. Native gold at (40,40,z${HALL_Z - 6}), which nobody here knew of.`);
  });

  it('a mark of who looked for something: a sealed vault\'s walls, not its chamber', () => {
    const h = hall(SEED, {}, 2, 14);
    const { core } = h.w.game.world.scheduler.byId('03') as TerrainSystem;
    const ward = registry.table('materials').index('wardstone');
    const [x0, y0, z0, x1, y1, z1] = [40, 40, 10, 44, 44, 13];
    for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) h.w.map.setMaterial(h.w.index(x, y, z), ward);
    core.vaults.push({ kind: 'tomb', x0, y0, z0, x1, y1, z1, contents: [], seenAt: -1, read: false, openAt: -1, opened: false } as unknown as (typeof core.vaults)[number]);
    guest(h, { pay: 'mark', why: 'map' });
    expect(paid(h)).toBe(true);
    expect(last(h, 'TravellerPaid')).toMatchObject({ pay: 'mark', what: 'vault', of: 'tomb', tile: h.w.index(42, 42, 13) });
    h.w.step(1);
    expect(h.w.events('VaultFound')).toHaveLength(1);
    expect(h.w.map.hasFlag(h.w.index(42, 42, 11), TileFlag.Discovered)).toBe(false);
    expect(core.vaults[0]).toMatchObject({ opened: false, openAt: -1 });
  });

  it('themselves: a dwarf of the hall from then on, by the same name and with their trade', () => {
    const h = hall(seedOf(registry, (who) => who.civ === 'mountainhome' && who.pay === 'stay'), {}, 2, 14);
    const id = guest(h);
    const { name, skill, level, sex } = state(h);
    expect(paid(h)).toBe(true);
    const dwarves = h.w.readers.of<DwarvesReader>('10');
    expect(h.w.game.world.entities.alive(id)).toBe(false);
    const now = last(h, 'TravellerPaid')['id'] as EntityId;
    expect(h.w.game.world.entities.get(now, C.Creature)).toMatchObject({ name, sex, faction: 'fortress' });
    expect(dwarves.list()).toContain(now);
    expect(dwarves.skill(now, skill)).toBe(level);
    expect(say(h.w, h.w.events('ImmigrantsArrived').at(-1)!)).toMatch(new RegExp(`^! ${name} \\(.+ ${level}\\) has come to join the hall\\. They came in out of the snow, and mean to stay\\.$`));
    expect(say(h.w, h.w.events('TravellerPaid')[0]!)).toBe('');
    expect(travellerOf(h.w)).toBeNull();
  });
});

describe('21 § The traveller snowed in: in a hall at war, and one that goes raiding', () => {
  it('nobody knocks while a raid is warned of; once it is off they do', () => {
    const h = hall(SEED, {}, 2, 9);
    const threats = h.w.game.world.scheduler.byId('18') as ThreatsSystem;
    const warn = (arrivals: readonly unknown[]): void => threats.deserialize({ ...threats.serialize(), pendingArrivals: arrivals } as never, ctxOf(h, '18'));
    // One the hall has brought on itself, which comes to a peaceful map too.
    warn([{ kind: 'raid', civ: 'gloam', size: 3, arrivalTick: h.w.tick + 20 * TICKS_PER_DAY, edge: 'w', warningEmitted: true, cause: 'camp' }]);
    expect(wait(h, () => h.w.events('TravellerOffered').length > 0, 2)).toBe(false);
    warn([]);
    expect(wait(h, () => h.w.events('TravellerOffered').length > 0, 3)).toBe(true);
  });

  it('who is away with a raid is taught nothing', () => {
    const h = hall(SEED);
    guest(h, { skill: 'brewing', level: 8 });
    const [, second, best] = h.ids as [EntityId, EntityId, EntityId];
    expect(travellerOf(h.w)!.pupil).toBe(best);
    stepOff(ctxOf(h, '27'), best, 1);
    expect(travellerOf(h.w)!.pupil).toBe(second);
    stepOn(ctxOf(h, '27'), best, h.under(26, 24));
    expect(travellerOf(h.w)!.pupil).toBe(best);
  });

  it('a larder out of reach under an alarm sends nobody out; the first quiet evening without a meal does', () => {
    const h = hall(SEED, { meals: 0, drinks: 9 });
    guest(h);
    h.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    expect(wait(h, () => h.w.events('TravellerLeft').length > 0, 5)).toBe(false);
    expect(state(h).hungry).toBeGreaterThanOrEqual(3);
    h.w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' });
    expect(wait(h, () => h.w.events('TravellerLeft').length > 0, 1)).toBe(true);
    expect(last(h, 'TravellerLeft')['reason']).toBe('hungry');
  });

  it('a tale may be of an artifact that a raid of the hall left behind', () => {
    const h = hall(SEED, {}, 2, 14);
    const { core } = h.w.game.world.scheduler.byId('13') as ItemsSystem;
    const mace = core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Mirebrow' }, 2, h.under(33, 23), { road: 'inspired', how: 'made', crafterId: h.ids[0]! });
    core.loseArtifact(mace, 'left_abroad');
    core.destroy(mace, 'left_abroad');
    guest(h, { pay: 'tale', why: 'songs' });
    expect(paid(h)).toBe(true);
    expect(last(h, 'TravellerPaid')).toMatchObject({ pay: 'tale', what: 'artifact', of: 'Mirebrow' });
    expect(say(h.w, h.w.events('TravellerPaid')[0]!)).toContain('It is about Mirebrow, and how we lost it.');
  });
});

describe('21 § The traveller snowed in: what else may be', () => {
  it('a flaw is noticed on the fourth evening: one drinks for two, one has one tale', () => {
    const h = hall(SEED, {}, 2, 14);
    guest(h, { flaw: 'thirsty' });
    expect(travellerOf(h.w)!.flaw).toBeNull();
    expect(wait(h, () => h.w.events('TravellerFlaw').length > 0, 6)).toBe(true);
    expect(state(h)).toMatchObject({ ate: 4, drank: 8 });
    expect(travellerOf(h.w)!.flaw).toBe('thirsty');
    expect(say(h.w, { ...h.w.events('TravellerFlaw')[0]!, flaw: 'same_tale' })).toMatch(/has told the tale of the goose again/);
  });

  it('a guest who dies is told of and missed; nothing waits for them', () => {
    const h = hall(SEED, {}, 2, 14);
    const id = guest(h);
    const { name } = state(h);
    killCreature((h.w.game.world as unknown as { tickContext(of: unknown): TickContext }).tickContext(h.w.game.world.scheduler.byId('17')), id, 'killed', 0);
    h.w.step(2);
    expect(last(h, 'TravellerDied')).toMatchObject({ name, guest: true });
    expect(say(h.w, h.w.events('TravellerDied')[0]!)).toBe(`${name}, who came in out of the snow, is dead. The hall had got used to them.`);
    expect(say(h.w, h.w.events('CreatureDied').find((e) => e['id'] === id)!)).toContain(name);
    expect(travellerOf(h.w)).toBeNull();
    wait(h, () => false, 1);
    for (const d of h.ids) expect(thoughts(h, d)).toContain('traveller_died');
    expect(paid(h)).toBe(false);
  });

  it('is saved and loaded in the middle, and goes the same way after', () => {
    const h = hall(SEED, {}, 2, 14);
    guest(h);
    wait(h, () => (state(h).evenings ?? 0) === 2, 5);
    const saved = roundTrip(h.w.game).game;
    expect(saved.hash()).toBe(h.w.hash());
    expect(paid(h)).toBe(true);
    const [tick, then, paidWith] = [h.w.tick, state(h), last(h, 'TravellerPaid')];
    h.w.replaceGame(saved);
    h.w.forceWeather('snow');
    // The loaded world draws its own animals, which the test's has none of: what is compared is theirs.
    expect(wait(h, () => h.w.events('TravellerPaid').length === 2, 40)).toBe(true);
    expect(h.w.tick).toBe(tick);
    expect(state(h)).toEqual(then);
    expect(last(h, 'TravellerPaid')).toEqual(paidWith);
  });

  it('leaves no trace in the state of a hall that never had one', () => {
    expect(immigration(hall('snowed-in-registry').w).serialize()).not.toHaveProperty('traveller');
  });
});
