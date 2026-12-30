/**
 * T-1566: `08` § Habits, § Fauna and § Vermin: each of the first twelve animals does its habit once,
 * and old and new share one quiet spell (T-1623).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import type { TickContext } from '@core/system';
import { killCreature } from '@systems/health/tick';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { type AnimalsReader, type BrainHost, perceivedThreats, dailyFauna, dailySpawn, infestCap, type SpawnHost } from '@systems/animals';
import { throughEnchantedArmor } from '@systems/combat';
import type { ThreatsReader } from '@systems/threats/reader';
import { eventPredicate, eventTargets, worldPredicate, type ThoughtDef } from '@systems/morale/thoughts';
import { AnnouncementLog } from '@ui/announcements';
import { animalFields } from '@ui/panels/look-animal';
import type { PanelContext } from '@ui/panels/context';
import { StocksPanel } from '@ui/panels/stocks';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

const registry = contentRegistry();
const creatures = registry.table<{ id: string; flags: { fauna?: boolean }; habit?: string }>('creatures');
const items = registry.table('items');
const materials = registry.table('materials');
const Z = FLAT_TEST_SURFACE_Z;
const strings = new Strings(registry);

const arena = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
/** Midday, when what sleeps by night is awake. */
function noon(w: TestWorld): void {
  w.until((t) => t.readers.calendar.hour === 12, 2 * TICKS_PER_DAY);
}
/** A room with a roof: its tiles are indoors. */
function hall(w: TestWorld, x: number, y: number, size: number): void {
  const granite = materials.index('granite');
  for (let dy = 0; dy < size; dy += 1) for (let dx = 0; dx < size; dx += 1) {
    w.carve(w.index(x + dx, y + dy, Z + 1), TileKind.Wall, granite);
    w.map.setFlag(w.index(x + dx, y + dy, Z), TileFlag.Outdoor, false);
  }
}
const item = (w: TestWorld, type: string, material: string, at: TileIndex, count = 1): EntityId =>
  w.game.world.services.spawn.item(items.index(type), materials.index(material), at, count);
const tileOf = (w: TestWorld, id: EntityId): TileIndex => w.readers.of<ItemsReader>('13').tileOf(id);
const reader = (w: TestWorld): AnimalsReader => w.readers.of<AnimalsReader>('08');
const wildOf = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Wild)!;
const acted = (w: TestWorld, id: EntityId): GameEvent | undefined => w.events('HabitActed').find((e) => e['id'] === id);
/** A log over the world: its lines are what the player reads. */
function logOf(w: TestWorld): AnnouncementLog {
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
  return log;
}
const said = (log: AnnouncementLog): string => log.lines.map((l) => `${l.severity}: ${l.text}`).join('\n');
const health = (w: TestWorld): TickContext => (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17'));
/** A dead creature's body at a tile. */
function body(w: TestWorld, species: string, at: TileIndex): EntityId {
  const id = species === 'dwarf' ? w.spawnDwarf({ at, name: 'Dagny Copperspark' }) : w.spawnCreature(species, at, 'wild');
  killCreature(health(w), id, 'killed');
  w.step(2);
  const corpse = w.readers.entities.at(at).find((c) => w.game.world.entities.has(c, C.Corpse));
  if (corpse === undefined) throw new Error(`no body of ${species}`);
  return corpse;
}

describe('T-1566 the later animals', () => {
  it('twelve rows, each with a habit whose line Look prints', () => {
    const rows = creatures.ids().map((id) => creatures.byId(id)!).filter((r) => r.flags.fauna === true);
    expect(rows.map((r) => r.id)).toEqual(expect.arrayContaining(['bone_vulture', 'dune_scorpion', 'goose', 'hyena', 'magpie', 'marmot', 'night_cat', 'rat', 'raven', 'rust_grub', 'slag_crab', 'wolverine']));
    const w = arena('t1566-look');
    const goose = w.spawnTame('goose', w.index(20, 20, Z));
    const deer = w.spawnCreature('deer', w.index(24, 20, Z), 'wild');
    const line = (id: EntityId) => animalFields({ readers: w.readers, registry, strings }, id).find((f) => f.name === 'habit')?.value[0]?.text;
    expect(line(goose)).toBe('Honks at strangers. All strangers.');
    expect(line(w.spawnCreature('marmot', w.index(22, 20, Z), 'wild'))).toBe('Whistles when something creeps on the slope.');
    expect(line(deer)).toBeUndefined();
  });
});

describe('08 § Habits, forage', () => {
  it('a magpie takes a silver ring from the yard to its nest tree, and gives it back when the tree falls', () => {
    const w = arena('t1566-magpie');
    noon(w);
    const log = logOf(w);
    const tree = w.index(30, 20, Z);
    w.carve(tree, TileKind.Tree, materials.index('oak'));
    const ring = item(w, 'ring', 'silver', w.index(22, 20, Z));
    const dull = item(w, 'raw_stone', 'granite', w.index(20, 21, Z));
    const magpie = w.spawnCreature('magpie', w.index(20, 20, Z), 'wild');
    w.until(() => (tileOf(w, ring) === tree), 1500);
    expect(tileOf(w, ring)).toBe(tree);
    expect(tileOf(w, dull)).toBe(w.index(20, 21, Z));
    expect(w.game.world.entities.get(ring, C.Item)!.flags & ItemFlag.Forbidden).not.toBe(0);
    expect(wildOf(w, magpie).nest).toBe(tree);
    expect(said(log)).toContain('note: A magpie has taken a silver ring to its nest.');
    // A click on the line goes to the tree, not to where the ring lay.
    expect(acted(w, magpie)).toMatchObject({ act: 'nest', nest: tree });
    // Its nest and its hoard are kept in a save.
    const again = roundTrip(w.game);
    expect(again.game.world.entities.get(magpie, C.Wild)?.nest).toBe(tree);
    w.carve(tree, TileKind.Floor, materials.index('oak'));
    w.animals.handle({ type: 'TilesChanged', tiles: [tree] } as never, health(w));
    w.step(3);
    expect(w.game.world.entities.get(ring, C.Item)!.flags & ItemFlag.Forbidden).toBe(0);
  });

  it('a magpie with three things in its nest is content, and says so (T-1780)', () => {
    const w = arena('t1780-full');
    noon(w);
    const log = logOf(w);
    const tree = w.index(30, 20, Z);
    w.carve(tree, TileKind.Tree, materials.index('oak'));
    const rings = [20, 21, 22, 23].map((x) => item(w, 'ring', 'silver', w.index(x, 22, Z)));
    const magpie = w.spawnCreature('magpie', w.index(20, 20, Z), 'wild');
    const there = (): number => rings.filter((id) => tileOf(w, id) === tree).length;
    // Its day's rest after each is waived: the bird would be on its way before the third.
    const steals = (ticks: number, done: () => boolean): void => {
      for (let t = 0; t < ticks && !done(); t += 10) { wildOf(w, magpie).forageAt = 0; w.step(10); }
    };
    steals(TICKS_PER_DAY, () => there() === 3);
    expect(said(log)).toContain('note: A magpie has taken a silver ring to its nest. It has three things there and is content.');
    steals(150, () => false);
    expect(there()).toBe(3);
    w.carve(tree, TileKind.Floor, materials.index('oak'));
    w.animals.handle({ type: 'TilesChanged', tiles: [tree] } as never, health(w));
    w.step(3);
    expect(rings.every((id) => (w.game.world.entities.get(id, C.Item)!.flags & ItemFlag.Forbidden) === 0)).toBe(true);
  });

  it('a wolverine drags the elk off the map and is still there; killed on the way, it leaves the body', () => {
    const w = arena('t1566-wolverine');
    noon(w);
    const log = logOf(w);
    const elk = body(w, 'elk', w.index(12, 20, Z));
    const wolverine = w.spawnCreature('wolverine', w.index(14, 20, Z), 'wild');
    w.until(() => w.game.world.entities.get(elk, C.Item) === undefined, 2500);
    expect(w.events('ItemDestroyed').some((e) => e['id'] === elk && e['reason'] === 'left_map')).toBe(true);
    expect(w.game.world.entities.alive(wolverine)).toBe(true);
    expect(said(log)).toContain('note: A wolverine is dragging off the elk carcass.');
    const second = body(w, 'elk', w.index(30, 20, Z));
    const other = w.spawnCreature('wolverine', w.index(28, 20, Z), 'wild');
    w.until(() => w.game.world.entities.get(second, C.Item)?.carriedBy === other, 3 * TICKS_PER_DAY);
    killCreature(health(w), other, 'killed');
    w.step(3);
    expect(w.game.world.entities.get(second, C.Item)?.carriedBy).toBe(0);
    expect(tileOf(w, second)).toBeGreaterThanOrEqual(0);
  });

  it('a magpie leaves a lavish meal where it lies, however fine it is (T-1601)', () => {
    const w = arena('t1601-magpie');
    noon(w);
    w.carve(w.index(30, 20, Z), TileKind.Tree, materials.index('oak'));
    const meal = item(w, 'lavish_meal', 'dimcap', w.index(22, 20, Z), 4);
    const magpie = w.spawnCreature('magpie', w.index(20, 20, Z), 'wild');
    w.step(1500);
    expect(tileOf(w, meal)).toBe(w.index(22, 20, Z));
    expect(acted(w, magpie)).toBeUndefined();
  });

  it('hyenas take the body of a dwarf, and that is an alert', () => {
    const w = arena('t1566-hyena');
    w.until((t) => t.readers.calendar.hour === 22, 2 * TICKS_PER_DAY);
    const log = logOf(w);
    const dagny = body(w, 'dwarf', w.index(20, 20, Z));
    w.spawnCreature('hyena', w.index(24, 20, Z), 'wild');
    w.until(() => w.events('HabitActed').length > 0, 2500);
    expect(w.events('HabitActed')[0]).toMatchObject({ species: 'hyena', act: 'carry_off', name: 'Dagny Copperspark', told: 'alert' });
    expect(said(log)).toContain('alert: A hyena is dragging off the body of Dagny Copperspark!');
    expect(w.game.world.entities.get(dagny, C.Item)?.carriedBy).not.toBe(0);
  });

  it('a vulture picks a goblin clean in a day: bones, and what it wore; a dwarf keeps its named skeleton', () => {
    // Where vultures live, so that it stays the day its work takes.
    const w = new TestWorld({ seed: 't1566-vulture', world: 'flat-test', embark: 'none', spec: { ...FLAT_TEST_SPEC, biome: 'savanna', traits: [] } });
    noon(w);
    const at = w.index(20, 20, Z);
    const goblin = body(w, 'gloam_warrior', at);
    const axe = item(w, 'axe', 'iron', at);
    w.items.attachToCarrier(axe, goblin);
    const vulture = w.spawnCreature('bone_vulture', w.index(22, 20, Z + 1), 'wild');
    w.until(() => acted(w, vulture) !== undefined, 4 * TICKS_PER_DAY);
    w.step(2);
    expect(acted(w, vulture)).toMatchObject({ act: 'strip', of: 'gloam_warrior', told: 'strip' });
    expect(w.game.world.entities.has(goblin, C.Item)).toBe(false);
    expect(tileOf(w, axe)).toBe(at);
    const bones = w.game.world.entities.with(C.Item).filter((i) => items.idOf(w.game.world.entities.get(i, C.Item)!.type) === 'bone_pile');
    expect(bones.map((b) => tileOf(w, b))).toContain(at);

    const dagny = body(w, 'dwarf', w.index(24, 20, Z));
    expect(w.items.stripBody?.(dagny)).toBe('skeleton');
    expect(items.idOf(w.game.world.entities.get(dagny, C.Item)!.type)).toBe('skeleton');
    expect(w.game.world.entities.get(dagny, C.Corpse)?.dwarfName).toBe('Dagny Copperspark');
  });

  it('a rust grub eats iron and leaves bronze, keeps every second bar, and eats a door', () => {
    const w = arena('t1566-grub');
    w.step(1);
    const bronze = item(w, 'bar', 'bronze', w.index(21, 20, Z), 3);
    const iron = item(w, 'bar', 'iron', w.index(23, 20, Z), 2);
    const grub = w.spawnCreature('rust_grub', w.index(20, 20, Z), 'wild');
    w.until(() => !w.game.world.entities.has(iron, C.Item) || w.game.world.entities.get(iron, C.Item)?.carriedBy === grub, 4 * TICKS_PER_DAY);
    expect(wildOf(w, grub).eaten).toBe(2);
    expect(w.game.world.entities.get(iron, C.Item)?.carriedBy).toBe(grub);
    expect(w.game.world.entities.get(bronze, C.Item)?.count).toBe(3);
    // Butchered, its body gives the bar back: it lies with the corpse.
    killCreature(health(w), grub, 'killed');
    w.step(3);
    expect(w.game.world.entities.has(iron, C.Item)).toBe(true);
    for (const y of [19, 21]) w.carve(w.index(30, y, Z), TileKind.Wall, materials.index('granite'));
    w.step(2);
    const door = w.build('door', w.index(30, 20, Z), 'iron');
    const second = w.spawnCreature('rust_grub', w.index(28, 20, Z), 'wild');
    w.until(() => acted(w, second) !== undefined, 2 * TICKS_PER_DAY);
    w.step(3);
    expect(w.game.world.entities.has(door, C.Building)).toBe(false);
    expect(w.events('DoorBroken')).toHaveLength(0);
  });
});

describe('08 § Habits, signal', () => {
  const hide = (w: TestWorld, species: string, at: TileIndex): EntityId => {
    const id = w.spawnCreature(species, at, 'hostile:gloam');
    w.game.world.entities.add(id, C.Hostile, { ...w.game.world.entities.get(id, C.Hostile)!, stealthed: true, spotted: false });
    return id;
  };

  it('geese honk at the hidden, once, and at strangers; a caravan wakes who sleeps beside them', () => {
    const w = arena('t1566-goose');
    const log = logOf(w);
    w.spawnTame('goose', w.index(20, 20, Z));
    const thief = hide(w, 'gloam_snatcher', w.index(27, 20, Z));
    w.until(() => w.events('SentryCalled').length > 0, 30);
    w.step(1);
    expect(w.events('SentryCalled')[0]).toMatchObject({ species: 'goose', cause: 'hidden', targetId: thief });
    expect(w.game.world.entities.get(thief, C.Hostile)?.spotted).toBe(true);
    expect(said(log)).toMatch(/alert: The grey geese are honking by .*: something hides there\./u);
    killCreature(health(w), thief, 'killed');
    w.step(620);
    const before = w.events('SentryCalled').length;
    w.animals.handle({ type: 'CaravanArrived', civ: 'hillfolk' } as never, health(w));
    w.step(1);
    const call = w.events('SentryCalled').slice(before).find((e) => e['cause'] === 'stranger')!;
    expect(call).toMatchObject({ who: 'caravan', civ: 'hillfolk' });
    expect(said(log)).toContain('note: The grey geese are honking. It is the Hillfolk caravan.');
    const woken = registry.table<ThoughtDef>('thoughts').byId('woken_by_geese') as ThoughtDef;
    expect(eventPredicate(woken, call, registry)).toBe(true);
    const sleeper = w.spawnDwarf({ at: w.index(22, 22, Z) });
    const awake = w.spawnDwarf({ at: w.index(18, 18, Z) });
    const brain = w.game.world.entities.get(sleeper, C.Brain)!;
    w.game.world.entities.add(sleeper, C.Brain, { ...brain, behavior: 'need', activity: 'sleep', targetTile: w.index(22, 22, Z) });
    const targets = eventTargets(woken, call, health(w));
    expect(targets).toContain(sleeper);
    expect(targets).not.toContain(awake);
  });

  it('a wild marmot whistles at a wolf on the slope, once a wolf, and at no caravan', () => {
    const w = arena('t1566-marmot');
    noon(w);
    const log = logOf(w);
    w.spawnCreature('marmot', w.index(20, 20, Z), 'wild');
    w.spawnCreature('wolf', w.index(30, 20, Z), 'wild');
    w.until(() => w.events('SentryCalled').length > 0, 30);
    expect(w.events('SentryCalled')[0]).toMatchObject({ species: 'marmot', cause: 'dangerous' });
    expect(said(log)).toMatch(/alert: The marmots are whistling by .*: they have seen a wolf\./u);
    w.animals.handle({ type: 'CaravanArrived', civ: 'hillfolk' } as never, health(w));
    w.step(5);
    expect(w.events('SentryCalled').filter((e) => e['cause'] === 'stranger')).toHaveLength(0);
  });

  it('a wolf killed in the moment it is called at is named all the same', () => {
    const w = arena('t1566-marmot-late');
    noon(w);
    w.spawnCreature('marmot', w.index(20, 20, Z), 'wild');
    const wolf = w.spawnCreature('wolf', w.index(30, 20, Z), 'wild');
    w.until(() => w.events('SentryCalled').length > 0, 30);
    w.game.world.entities.destroy(wolf);
    const log = logOf(w);
    log.announce(w.events('SentryCalled')[0]!, w.readers, w.tick);
    expect(said(log)).toContain('they have seen a wolf.');
  });

  it('ravens gather at the edge a war party is due at, once, a day ahead', () => {
    const w = arena('t1566-raven');
    w.step(1);
    const log = logOf(w);
    const raven = w.spawnCreature('raven', w.index(20, 20, Z + 1), 'wild');
    const threats = w.game.world.scheduler.byId('18') as unknown as { schedule: Map<string, { earliestTick: number; nextTick: number; pendingSpawnTick: number }> };
    expect(w.readers.of<ThreatsReader>('18').dueWithin(1)).toEqual([]);
    Object.assign(threats.schedule.get('ambush')!, { earliestTick: 1, nextTick: w.tick + TICKS_PER_DAY / 2, pendingSpawnTick: 0 });
    const due = w.readers.of<ThreatsReader>('18').dueWithin(1);
    expect(due).toHaveLength(1);
    const panel = (): string => { const s = surface(90, 40); drawThreatsPanel(s, { col: 0, row: 0, cols: 90, rows: 40 }, new ThreatsPanel(), { readers: w.readers, registry, strings, focusOn: () => undefined } as unknown as PanelContext); return s.lines().join(' ').replace(/\s+/g, ' '); };
    expect(panel()).not.toContain('Ravens');
    const home = wildOf(w, raven).homeChunk;
    w.step(200);
    expect(w.events('HeraldGathered')).toHaveLength(1);
    expect(wildOf(w, raven).homeChunk).not.toBe(home);
    expect(said(log)).toMatch(/alert: Ravens gather at the (northern|eastern|southern|western) edge\./u);
    // Threats says it too, until that day is past.
    expect(panel()).toContain('Ravens gather at the edge of the map. They know when a battle is near.');
    w.until(() => !reader(w).heralded(w.tick), 2 * TICKS_PER_DAY);
    expect(panel()).not.toContain('Ravens gather');
  });
});

describe('08 § Vermin', () => {
  it('the cap: one for a hundred and twenty units of loose food, eight at most', () => {
    const { perHead, max } = registry.table<{ id: string; params?: Record<string, number> }>('creatureHabits').byId('raids_stores')!.params as { perHead: number; max: number };
    expect([perHead, max]).toEqual([120, 8]);
    expect([0, 119, 120, 599, 960, 4000].map((n) => infestCap(n, perHead, max))).toEqual([0, 0, 1, 4, 8, 8]);
  });

  /** A roofed larder with loose meals on its floor. */
  function larder(seed: string, stacks: number): TestWorld {
    const w = arena(seed);
    hall(w, 18, 18, 8);
    for (let k = 0; k < stacks; k += 1) item(w, 'raw_meat', 'elk_meat', w.index(19 + (k % 6), 19 + Math.floor(k / 6), Z), 20);
    w.step(1);
    return w;
  }

  it('rats come one a day to a larder of loose food, eat it, and go when it is put away', () => {
    const w = larder('t1566-rats', 14);
    const log = logOf(w);
    expect(reader(w).looseFood()).toBe(280);
    // The stocks panel's food row, its first, counts it.
    const stocks = new StocksPanel();
    const ctx = { readers: w.readers, registry, strings } as unknown as PanelContext;
    expect(stocks.rotLine(ctx).text).toContain('280 lie loose, in no barrel');
    w.until(() => w.events('VerminSeen').length > 0, 2 * TICKS_PER_DAY);
    expect(reader(w).verminCount()).toBe(1);
    expect(said(log)).toContain('note: There are rats in the larder: 14 barrels would hold what lies loose.');
    // It looks round for four days before its first meal, so that a cat may have it first.
    w.step(4 * TICKS_PER_DAY - 200);
    expect(w.events('HabitActed')).toHaveLength(0);
    w.until(() => w.events('HabitActed').length > 0, 2 * TICKS_PER_DAY);
    expect(w.events('HabitActed')[0]).toMatchObject({ species: 'rat', act: 'eat', count: 1, told: 'none' });
    w.until(() => reader(w).verminCount() >= 2, 2 * TICKS_PER_DAY);
    expect(w.events('VerminSeen')).toHaveLength(1);
    for (const id of w.game.world.entities.with(C.Item)) if (items.idOf(w.game.world.entities.get(id, C.Item)!.type) === 'raw_meat') w.items.destroy(id, 'test');
    expect(reader(w).looseFood()).toBe(0);
    w.until(() => reader(w).verminCount() === 0, 6 * TICKS_PER_DAY);
    expect(reader(w).verminCount()).toBe(0);
  });

  it('a cat kills a rat, whose body is nobody\'s work, and the gift is its dwarf\'s thought', () => {
    const w = larder('t1566-cat', 4);
    const rat = w.spawnCreature('rat', w.index(20, 20, Z), 'wild');
    const cat = w.spawnTame('cat', w.index(24, 24, Z));
    w.until(() => !w.game.world.entities.alive(rat), 2 * TICKS_PER_DAY);
    w.step(2);
    expect(w.events('VerminKilled')).toContainEqual(expect.objectContaining({ species: 'rat', by: cat }));
    expect(w.game.world.entities.with(C.Corpse)).toHaveLength(0);
    const owner = w.spawnDwarf({ at: w.index(24, 22, Z) });
    const gift = registry.table<ThoughtDef>('thoughts').byId('cat_left_a_rat') as ThoughtDef;
    const event = { type: 'VerminKilled', species: 'rat', by: cat, gift: owner } as GameEvent;
    expect(eventPredicate(gift, event, registry)).toBe(true);
    expect(eventTargets(gift, event, health(w))).toEqual([owner]);
    expect(eventPredicate(gift, { type: 'VerminKilled', species: 'rat', by: cat }, registry)).toBe(false);
  });

  it('a meal beside six rats is a thought', () => {
    const w = larder('t1566-meal', 1);
    const eater = w.spawnDwarf({ at: w.index(24, 24, Z) });
    const def = registry.table<ThoughtDef>('thoughts').byId('rats_in_the_larder') as ThoughtDef;
    const meal = { type: 'MealEaten', id: eater } as unknown as GameEvent;
    expect(worldPredicate(def, meal, health(w), eater)).toBe(false);
    for (let k = 0; k < 6; k += 1) w.spawnCreature('rat', w.index(18 + k, 18, Z), 'wild');
    expect(worldPredicate(def, meal, health(w), eater)).toBe(true);
  });
});

describe('T-1566 the four that need no hook', () => {
  it('a deer sees a wolf at ten tiles and a night cat only near', () => {
    const w = arena('t1566-night-cat');
    w.step(1);
    const deer = w.spawnCreature('deer', w.index(20, 20, Z), 'wild');
    const cat = w.spawnCreature('night_cat', w.index(30, 20, Z), 'wild');
    const host = (w.animals as unknown as { brain: BrainHost }).brain;
    w.step(1);
    expect(perceivedThreats(host, deer)).toEqual([]);
    const wolf = w.spawnCreature('wolf', w.index(20, 30, Z), 'wild');
    w.step(1);
    expect(perceivedThreats(host, deer)).toEqual([wolf]);
    expect(w.game.world.entities.alive(cat)).toBe(true);
  });

  it('a night cat comes unseen, a scorpion stings with venom, a slag crab has a shell and is not hurt by fire', () => {
    const row = (id: string) => registry.table<{ id: string; habit?: string; flags: Record<string, unknown>; attacks: { venom?: unknown }[]; butcherParts?: unknown }>('creatures').byId(id)!;
    expect(row('night_cat').flags['stealth']).toBe(true);
    expect(JSON.stringify(row('dune_scorpion').attacks)).toContain('"onHit":{"kind":"pain"');
    expect(row('slag_crab').butcherParts).toEqual([{ item: 'shell_piece', material: 'cinder_shell', count: 2 }]);
  });

  it('cinder shell armour lets half of a fire hit through, and none of a blow', () => {
    const w = arena('t1566-cinder');
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const armor = registry.table<{ id: string; covers: { part: string; coverage: number }[] }>('armor');
    const piece = armor.ids().find((id) => id.includes('scale'))!;
    const mail = item(w, piece, 'cinder_shell', w.index(20, 20, Z));
    const equip = w.game.world.entities.get(dwarf, C.Equipment)!;
    w.game.world.entities.add(dwarf, C.Equipment, { ...equip, armor: { ...equip.armor, body: mail } });
    const part = armor.byId(piece)!.covers[0]!.part as never;
    expect(throughEnchantedArmor(w.game.world.entities, registry, dwarf, part, 'burn', 20)).toBe(10);
    expect(throughEnchantedArmor(w.game.world.entities, registry, dwarf, part, 'edge', 20)).toBe(20);
  });
});

describe('08 § Fauna: one quiet spell', () => {
  it('five years of one seed: the later animals come too, and no two dangerous groups, old or new, within the month', () => {
    const run = (biome: string): { day: number; dangerous: boolean; later: boolean }[] => {
      const w = new TestWorld({ seed: 't1566-old-days', world: 'flat-test', embark: 'none', spec: { ...FLAT_TEST_SPEC, biome, traits: [] } });
      w.step(1);
      const base = w.animals.spawner;
      let next = 1_000_000;
      const live: { species: number; day: number }[] = [];
      let today = 0;
      let last = -1;
      const host = Object.create(base, {
        countWild: { value: (s: number) => live.filter((a) => a.species === s).length },
        creatureCount: { value: () => live.length },
        dwarfTiles: { value: () => [] },
        spawn: { value: (s: number) => { live.push({ species: s, day: today }); return next++ as EntityId; } },
        lastDangerousTick: { get: () => last, set: (t: number) => { last = t; } },
      }) as SpawnHost;
      const stream = (): RngStream => w.game.world.rngFor('08.fauna');
      const out: { day: number; dangerous: boolean; later: boolean }[] = [];
      for (let day = 0; day < 5 * 112; day += 1) {
        today = day;
        const season = Math.floor(day / 28) % 4;
        const tick = day * TICKS_PER_DAY;
        const note = (later: boolean) => (g: { species: number }): void => { out.push({ day, dangerous: host.facts.isDangerous(g.species as never), later }); };
        dailySpawn(host, season, tick).forEach(note(false));
        dailyFauna(host, stream, season, tick).forEach(note(true));
        for (let k = live.length - 1; k >= 0; k -= 1) if (day - live[k]!.day >= 20) live.splice(k, 1);
      }
      return out;
    };
    const olds: number[] = [];
    const laters: number[] = [];
    for (const biome of ['temperate_hills', 'savanna']) {
      const all = run(biome);
      const dangerous = all.filter((a) => a.dangerous);
      expect(all.filter((a) => a.later).length).toBeGreaterThan(3);
      for (const a of dangerous) (a.later ? laters : olds).push(a.day);
      for (const [k, a] of dangerous.slice(1).entries()) expect(a.day - dangerous[k]!.day).toBeGreaterThanOrEqual(28);
    }
    expect(Math.min(olds.length, laters.length)).toBeGreaterThan(0);
  });
});
