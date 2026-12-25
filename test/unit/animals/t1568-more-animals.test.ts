/**
 * T-1568: `08` § Habits, the hooks of the second wave, and its ten animals: each does its habit once.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { dailyFauna, findHuntTarget, Passages, type SpawnHost } from '@systems/animals';
import type { ForagingReader } from '@systems/foraging';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { eventPredicate, worldPredicate, type ThoughtDef } from '@systems/morale/thoughts';
import { resolveOutputMaterial, type RecipeRow } from '@systems/workshops/operate';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const materials = registry.table('materials');
const Z = FLAT_TEST_SURFACE_Z;

const arena = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
/** Midday, when what sleeps by night is awake. */
function noon(w: TestWorld): void {
  w.until((t) => t.readers.calendar.hour === 12, 2 * TICKS_PER_DAY);
}
const xOf = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Position)!.x;
/** A dwarf that stands where it is put and strikes nobody: a target for a charge. */
function post(w: TestWorld, at: TileIndex): EntityId {
  const id = w.spawnDwarf({ at });
  const brain = w.game.world.entities.get(id, C.Brain)!;
  w.game.world.entities.add(id, C.Brain, { ...brain, behavior: 'idle' });
  return id;
}

const items = registry.table('items');
const strings = new Strings(registry);
const wildOf = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Wild)!;
const item = (w: TestWorld, type: string, material: string, at: TileIndex, count = 1): EntityId =>
  w.game.world.services.spawn.item(items.index(type), materials.index(material), at, count);
const tickOf = (w: TestWorld): TickContext => (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('08'));
const acted = (w: TestWorld, act: string): GameEvent | undefined => w.events('HabitActed').find((e) => e['act'] === act);
/** A log over the world: its lines are what the player reads. */
function logOf(w: TestWorld): AnnouncementLog {
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
  return log;
}
const said = (log: AnnouncementLog): string => log.lines.map((l) => `${l.severity}: ${l.text}`).join('\n');
/** A herd that came together. */
function herd(w: TestWorld, species: string, spots: readonly (readonly [number, number])[]): EntityId[] {
  return spots.map(([x, y]) => w.spawnCreature(species, w.index(x, y, Z), 'wild'));
}
const hide = (w: TestWorld, species: string, at: TileIndex): EntityId => {
  const id = w.spawnCreature(species, at, 'hostile:gloam');
  w.game.world.entities.add(id, C.Hostile, { ...w.game.world.entities.get(id, C.Hostile)!, stealthed: true, spotted: false });
  return id;
};
const struck = (w: TestWorld, target: EntityId, by: EntityId): void =>
  w.animals.handle({ type: 'AttackResolved', targetId: target, defenderId: target, attackerId: by, outcome: 'hit', amount: 1 } as never, tickOf(w));
/** A pool one level down with its banks, of `n` tiles along x. */
function pool(w: TestWorld, x: number, y: number, n: number, wide = 1): TileIndex[] {
  const beds: TileIndex[] = [];
  for (let dy = 0; dy < wide; dy += 1) for (let dx = 0; dx < n; dx += 1) {
    w.carve(w.index(x + dx, y + dy, Z), TileKind.Open, 0);
    const bed = w.index(x + dx, y + dy, Z - 1);
    w.carve(bed, TileKind.Floor, materials.index('granite'));
    w.setFluid(bed, 7);
    beds.push(bed);
  }
  return beds;
}

describe('16 § Melee resolution, The charge', () => {
  /** A nosehorn in the west and what it goes for in the east, on one row. */
  function field(seed: string, gap: number): { w: TestWorld; horn: EntityId; ox: EntityId } {
    const w = arena(seed);
    noon(w);
    const horn = w.spawnCreature('nosehorn', w.index(20, 20, Z), 'wild');
    const ox = w.spawnTame('yak', w.index(20 + gap, 20, Z));
    w.game.world.entities.add(horn, C.Wild, { ...w.game.world.entities.get(horn, C.Wild)!, state: 'attack', defendFrom: w.index(20 + gap, 20, Z) });
    w.game.world.services.combat!.setTarget(horn, ox);
    return { w, horn, ox };
  }
  const blows = (w: TestWorld, horn: EntityId) => w.events('AttackResolved').filter((e) => e['attackerId'] === horn);

  it('a run of four tiles or more ends in the horn, at twice its damage, and knocks its target down', () => {
    let hits = 0;
    for (let k = 0; k < 12 && hits < 2; k += 1) {
      const { w, horn, ox } = field(`t1568-charge-${k}`, 8);
      w.until(() => blows(w, horn).length > 0, 200);
      const blow = blows(w, horn)[0]!;
      expect(blow['damageType']).toBe('pierce');
      if (blow['outcome'] !== 'hit') continue;
      hits += 1;
      expect(blow['amount']).toBeGreaterThan(26);
      w.step(1);
      expect(w.events('CreatureStunned').some((e) => e['id'] === ox)).toBe(true);
    }
    expect(hits).toBe(2);
  });

  it('three tiles are no charge, and who steps aside is run past', () => {
    const near = field('t1568-near', 3);
    near.w.until(() => blows(near.w, near.horn).length > 0, 200);
    near.w.step(1);
    expect(near.w.events('CreatureStunned')).toHaveLength(0);

    const { w, horn, ox } = field('t1568-aside', 8);
    w.until(() => xOf(w, horn) === 24, 200);
    // Its run is kept in a save.
    const again = roundTrip(w.game);
    expect(JSON.stringify(again.game.world.scheduler.byId('16')?.serialize())).toContain('"charges"');
    w.game.world.services.movement!.teleport(ox, w.index(28, 23, Z));
    w.until(() => xOf(w, horn) >= 29, 200);
    expect(xOf(w, horn)).toBeGreaterThanOrEqual(29);
    expect(blows(w, horn)).toHaveLength(0);
  });

  it('a wall at the end of its line stuns it', () => {
    const { w, horn, ox } = field('t1568-wall', 8);
    w.carve(w.index(29, 20, Z), TileKind.Wall, materials.index('granite'));
    w.until(() => xOf(w, horn) === 24, 200);
    w.game.world.services.movement!.teleport(ox, w.index(28, 23, Z));
    w.until(() => w.events('CreatureStunned').length > 0, 200);
    expect(w.events('CreatureStunned')[0]).toMatchObject({ id: horn });
    expect(xOf(w, horn)).toBe(28);
    w.step(1);
    expect(w.game.world.entities.get(horn, C.Body)?.conscious).toBe(false);
  });

  it('a nosehorn lets a dwarf come no nearer than nine tiles', () => {
    const w = arena('t1568-ground');
    noon(w);
    const horn = w.spawnCreature('nosehorn', w.index(20, 20, Z), 'wild');
    const dwarf = post(w, w.index(28, 20, Z));
    w.until(() => w.game.world.entities.get(horn, C.Wild)?.state === 'attack', 300);
    expect(w.game.world.entities.get(horn, C.Wild)?.state).toBe('attack');
    expect(w.game.world.services.combat).not.toBeNull();
    expect(w.game.world.entities.alive(dwarf)).toBe(true);
  });
});

describe('08 § Habits, herd_response', () => {
  it('one aurochs struck, the whole herd runs, over whoever is in the way', () => {
    const w = arena('t1568-stampede');
    noon(w);
    const log = logOf(w);
    const oxen = herd(w, 'aurochs', [[30, 20], [31, 21], [32, 20], [31, 19]]);
    const hunter = post(w, w.index(26, 20, Z));
    const bystander = post(w, w.index(38, 20, Z));
    struck(w, oxen[0]!, hunter);
    w.step(2);
    expect(JSON.stringify(roundTrip(w.game).game.world.scheduler.byId('08')?.serialize())).toContain('"herds"');
    w.until(() => xOf(w, oxen[0]!) >= 48, 400);
    for (const ox of oxen) expect(xOf(w, ox)).toBeGreaterThan(44);
    expect(w.events('HerdMoved')).toHaveLength(1);
    expect(w.events('DamageDealt').filter((e) => e['defenderId'] === bystander)).toHaveLength(1);
    expect(w.events('DamageDealt').some((e) => e['defenderId'] === hunter)).toBe(false);
    expect(said(log)).toContain('alert: The aurochs are running, west to east.');
  });

  it('musk oxen close up and stand, and all go for the one that strikes', () => {
    const w = arena('t1568-ring');
    noon(w);
    const log = logOf(w);
    const oxen = herd(w, 'musk_ox', [[30, 20], [34, 22], [36, 18], [32, 26]]);
    const wolf = w.spawnCreature('wolf', w.index(40, 21, Z), 'wild');
    w.game.world.entities.add(wolf, C.Wild, { ...wildOf(w, wolf), state: 'hunt', hungry: true });
    w.game.world.services.combat!.setTarget(wolf, oxen[1]!);
    struck(w, oxen[1]!, wolf);
    w.step(5);
    expect(w.events('HerdMoved')[0]).toMatchObject({ how: 'ring', count: 4 });
    expect(oxen.every((o) => wildOf(w, o).state === 'attack')).toBe(true);
    expect(oxen.every((o) => w.game.world.services.combat!.targetOf(o) === wolf)).toBe(true);
    w.until(() => w.events('AttackResolved').some((e) => e['targetId'] === wolf), 200);
    expect(w.events('AttackResolved').some((e) => e['targetId'] === wolf)).toBe(true);
    expect(oxen.some((o) => ['flee', 'leave'].includes(wildOf(w, o)?.state ?? ''))).toBe(false);
    expect(said(log)).toContain('alert: The musk oxen have made their ring.');
  });
});

describe('08 § Habits, quarry_order', () => {
  it('a hungry warg passes a near marmot for a dwarf further off; a wolf does not', () => {
    const w = arena('t1568-warg');
    noon(w);
    const warg = w.spawnCreature('warg', w.index(20, 20, Z), 'wild');
    const game = w.spawnCreature('marmot', w.index(22, 20, Z), 'wild');
    const dwarf = post(w, w.index(28, 20, Z));
    expect(findHuntTarget(w.animals.brain, warg)).toBe(dwarf);
    const wolf = w.spawnCreature('wolf', w.index(20, 21, Z), 'wild');
    expect(findHuntTarget(w.animals.brain, wolf)).toBe(game);
  });
});

describe('08 § Habits, works_terrain', () => {
  it('beavers fell a tree by the brook and lay a dam, which the player takes down for a log', () => {
    const w = arena('t1568-dam');
    noon(w);
    const log = logOf(w);
    // Longer than the way round it: a pond is no brook to cross.
    const brook = pool(w, 14, 30, 34);
    const tree = w.index(30, 27, Z);
    w.carve(tree, TileKind.Tree, materials.index('oak'));
    const beaver = w.spawnCreature('beaver', w.index(30, 24, Z), 'wild');
    w.game.world.entities.add(beaver, C.Wild, { ...wildOf(w, beaver), arrivedTick: w.tick - 4 * TICKS_PER_DAY });
    w.until(() => acted(w, 'dam') !== undefined, 2000);
    expect(w.map.kindAt(tree)).toBe(TileKind.Floor);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    const dam = brook.find((t) => w.map.kindAt(t) === TileKind.Wall)!;
    expect(dam).toBeDefined();
    expect(w.map.hasFlag(dam, TileFlag.Constructed)).toBe(true);
    expect(said(log)).toMatch(/note: Beavers have dammed the brook by the .* side\./);
    w.step(3);
    expect(w.map.fluidLevelAt(dam)).toBe(0);
    // The next is three days off.
    w.step(TICKS_PER_DAY);
    expect(brook.filter((t) => w.map.kindAt(t) === TileKind.Wall)).toHaveLength(1);
    expect(w.game.world.services.terrain.breakConstruction!(dam)).toBe(true);
    // The floor on it goes with the wall, for the one log.
    w.step(2);
    expect(w.map.kindAt(w.map.above(dam))).toBe(TileKind.Open);
    expect(w.readers.entities.at(dam).some((id) => w.game.world.entities.get(id, C.Item)?.type === items.index('log'))).toBe(true);
  });

  it('no dam within eight tiles of what the fortress built, a moat under a wall least of all', () => {
    for (const what of ['table', 'wall'] as const) {
      const w = arena(`t1568-dam-${what}`);
      noon(w);
      pool(w, 14, 30, 34);
      w.carve(w.index(30, 27, Z), TileKind.Tree, materials.index('oak'));
      const by = w.index(30, 34, Z);
      if (what === 'table') w.build('table', by);
      else {
        w.carve(by, TileKind.Wall, materials.index('granite'));
        w.map.setFlag(by, TileFlag.Constructed, true);
      }
      const beaver = w.spawnCreature('beaver', w.index(30, 24, Z), 'wild');
      w.game.world.entities.add(beaver, C.Wild, { ...wildOf(w, beaver), arrivedTick: w.tick - 4 * TICKS_PER_DAY });
      w.step(500);
      expect(wildOf(w, beaver).work).toBeUndefined();
      expect(w.map.kindAt(w.index(30, 27, Z))).toBe(TileKind.Tree);
    }
  });
});

describe('08 § Habits, passage', () => {
  it('the saiga come in at one edge, cross, and leave at the other', () => {
    const w = arena('t1568-saiga');
    const log = logOf(w);
    const passages: Passages = w.animals.passages;
    const saiga = registry.table('creatures').index('saiga');
    w.until((t) => t.readers.calendar.hour === 1, TICKS_PER_DAY);
    const start = Math.floor(w.tick / TICKS_PER_DAY);
    passages.due.push({ species: saiga, day: start + 2, from: 'w' });
    const herdNow = (): EntityId[] => w.game.world.entities.with(C.Wild).filter((id) => w.game.world.entities.get(id, C.Creature)?.species === saiga);
    w.until(() => herdNow().length > 0, 3 * TICKS_PER_DAY);
    expect(said(log)).toContain('note: Dust in the west: the saiga are coming, tomorrow.');
    expect(said(log)).toMatch(/note: The saiga are crossing, some (twenty|thirty|forty) of them\./);
    const n = herdNow().length;
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    expect(n).toBeGreaterThanOrEqual(20);
    // Half way through its three days it is about half way over.
    w.step(Math.floor(1.6 * TICKS_PER_DAY));
    const mean = herdNow().reduce((sum, id) => sum + xOf(w, id), 0) / herdNow().length;
    expect(mean).toBeGreaterThan(w.map.w * 0.25);
    expect(mean).toBeLessThan(w.map.w * 0.75);
    w.until(() => herdNow().length === 0, 3 * TICKS_PER_DAY);
    expect(herdNow()).toHaveLength(0);
    expect(w.events('CreatureDied')).toHaveLength(0);
  });

  it('a region with a set of its own has no other later animal', () => {
    const has = (fauna?: readonly string[]): boolean => {
      const spec = { ...FLAT_TEST_SPEC, biome: 'cold_steppe', ...(fauna === undefined ? {} : { fauna }) };
      return new TestWorld({ seed: 't1568-own-set', world: 'flat-test', embark: 'none', spec }).animals.spawner.hasFauna!(registry.table('creatures').index('saiga'));
    };
    expect(has()).toBe(true);
    expect(has(['saiga'])).toBe(true);
    expect(has(['marmot'])).toBe(false);
  });

  it('they come in no other way, and only where the land has them', () => {
    const w = arena('t1568-saiga-day');
    const host = (biome: string): SpawnHost => Object.create(w.animals.spawner, { biome: { value: biome } }) as SpawnHost;
    const saiga = registry.table('creatures').index('saiga');
    const sure = { chance: () => true, int: (lo: number) => lo } as unknown as RngStream;
    expect(dailyFauna(host('cold_steppe'), () => sure, 0, w.tick).some((g) => g.species === saiga)).toBe(false);
    for (const [biome, n] of [['cold_steppe', 1], ['desert', 0]] as const) {
      const p = new Passages();
      p.seasonal(host(biome), () => sure, 0, 0);
      expect(p.due).toHaveLength(n);
      p.seasonal(host(biome), () => sure, 1, 0);
      expect(p.due).toHaveLength(n);
    }
  });
});

describe('08 § Habits, forage: fish, smells and pilfering', () => {
  it('a tame otter takes a fish from its water and brings it to the hall', () => {
    const w = arena('t1568-otter');
    noon(w);
    pool(w, 25, 30, 6, 4);
    w.step(5);
    const hearth = w.index(40, 24, Z);
    w.zone('hearth_hall', [hearth]);
    const otter = w.spawnTame('otter', w.index(30, 26, Z));
    const waters = w.readers.of<ForagingReader>('09');
    const before = waters.waterBodyAt(w.index(26, 31, Z - 1))!.fishPool;
    w.until(() => acted(w, 'fish') !== undefined, 1500);
    expect(acted(w, 'fish')).toMatchObject({ id: otter, species: 'otter' });
    w.step(2);
    expect(waters.waterBodyAt(w.index(26, 31, Z - 1))!.fishPool).toBeLessThan(before);
    const fish = (): EntityId | undefined => w.readers.entities.at(hearth).find((id) => w.game.world.entities.get(id, C.Item)?.type === items.index('raw_fish'));
    w.until(() => fish() !== undefined, 600);
    expect(fish()).toBeDefined();
  });

  it('an ice bear walks to the smokehouse and eats what lies by it', () => {
    const w = arena('t1568-bear');
    noon(w);
    const log = logOf(w);
    w.build('smokehouse', w.index(40, 20, Z));
    const meat = item(w, 'raw_meat', 'deer_meat', w.index(39, 22, Z), 1);
    w.spawnCreature('ice_bear', w.index(15, 20, Z), 'wild');
    w.until(() => !w.game.world.entities.has(meat, C.Item), 1200);
    expect(w.game.world.entities.has(meat, C.Item)).toBe(false);
    expect(said(log)).toContain('alert: An ice bear has smelled the smokehouse, and is coming.');
  });

  it('a monkey goes in at a door that is not locked, and what it took lies in the open', () => {
    for (const locked of [false, true]) {
      const w = arena(`t1568-monkey-${String(locked)}`);
      noon(w);
      const granite = materials.index('granite');
      for (let y = 18; y <= 24; y += 1) for (let x = 28; x <= 34; x += 1) {
        if (x === 28 || x === 34 || y === 18 || y === 24) w.carve(w.index(x, y, Z), TileKind.Wall, granite);
        w.carve(w.index(x, y, Z + 1), TileKind.Wall, granite);
        w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
      }
      w.carve(w.index(28, 21, Z), TileKind.Floor, granite);
      const door = w.build('door', w.index(28, 21, Z));
      if (locked) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' }).ok).toBe(true);
      const ring = item(w, 'ring', 'silver', w.index(32, 21, Z));
      w.spawnCreature('troop_monkey', w.index(24, 21, Z), 'wild');
      const at = (): TileIndex => { const p = w.game.world.entities.get(ring, C.Position); return p === undefined ? -1 : w.index(p.x, p.y, p.z); };
      if (locked) w.step(1500);
      else w.until(() => at() >= 0 && w.map.hasFlag(at(), TileFlag.Outdoor), 1500);
      expect(at() >= 0 && w.map.hasFlag(at(), TileFlag.Outdoor)).toBe(!locked);
    }
  });
});

describe('08 § Habits, signal: the cave cricket', () => {
  it('sings in a built cage, and stops when something hides near', () => {
    const w = arena('t1568-cricket');
    noon(w);
    const log = logOf(w);
    const cage = w.build('cage_building', w.index(20, 20, Z));
    const cricket = w.spawnCreature('cave_cricket', w.index(20, 20, Z), 'wild');
    const e = w.game.world.entities;
    const cageItem = e.get(cage, C.Building)!.itemId;
    e.add(cricket, C.Creature, { ...e.get(cricket, C.Creature)!, cagedIn: cageItem });
    const thief = hide(w, 'gloam_snatcher', w.index(26, 20, Z));
    w.until(() => w.events('SentryCalled').length > 0, 60);
    expect(w.events('SentryCalled')[0]).toMatchObject({ species: 'cave_cricket', cause: 'hidden', targetId: thief });
    expect(said(log)).toContain('The cave crickets are silent by');
  });
});

describe('03 materials: qiviut and the nosehorn\'s hide', () => {
  it('who wears qiviut is warm in a cold snap; who does not is bitterly cold', () => {
    const w = arena('t1568-qiviut');
    const row = (id: string): ThoughtDef => registry.table<ThoughtDef>('thoughts').byId(id) as ThoughtDef;
    const snap = { type: 'DwarfOutdoorsIn', weather: 'cold_snap' } as never;
    const plain = post(w, w.index(20, 20, Z));
    const warm = post(w, w.index(22, 20, Z));
    const tunic = item(w, 'tunic', 'qiviut_cloth', w.index(22, 20, Z));
    const worn = w.game.world.entities.get(warm, C.Equipment)!;
    w.game.world.entities.add(warm, C.Equipment, { ...worn, clothing: { ...worn.clothing, body: tunic } });
    for (const [id, dwarf, has] of [['bitter_cold', plain, true], ['warm_in_qiviut', plain, false], ['bitter_cold', warm, false], ['warm_in_qiviut', warm, true]] as const) {
      expect(eventPredicate(row(id), snap, registry) && worldPredicate(row(id), snap, tickOf(w), dwarf)).toBe(has);
    }
  });

  it('nosehorn hide tans to its own leather, whose armour is a point better', () => {
    const output = (registry.table('recipes').byId('tan_hide') as unknown as RecipeRow).outputs[0]!;
    const tanned = (hide: string): string | undefined => materials.byIndex(resolveOutputMaterial(registry, output, [materials.index(hide)]))?.id;
    expect(tanned('nosehorn_hide')).toBe('nosehorn_leather');
    expect(tanned('leather')).toBe('leather');
    expect(materials.byId('nosehorn_leather')).toMatchObject({ armorBonus: 1 });
  });
});
