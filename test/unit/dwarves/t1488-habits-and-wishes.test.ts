import { describe, expect, it } from 'vitest';
import { C, ItemFlag, type Lingering } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { LINGER_HABIT_DAYS } from '@systems/dwarves/constants';
import { habitOf } from '@systems/dwarves/habits';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import { answerRaise } from '@systems/magic/raise';
import type { MoraleReader } from '@systems/morale';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog } from '@ui/announcements';
import { lingererRows } from '@ui/panels/look-lingerer';
import { Strings } from '@ui/strings';
import { runBeside } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';

/** `10` § The lingering, habits and wishes (T-1488). */
const Z = 32;
const GRANITE = 'granite';

/** `wild`: with its wildlife, for a world a load must play on beside (08's species list of `none` is the harness's own). */
function flat(seed: string, wild = false): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', ...(wild ? {} : { surfaceWildlife: 'none' as const }) });
  for (let k = 0; k < 4; k += 1) w.spawnItem(k % 2 === 0 ? 'drink' : 'fine_meal', k % 2 === 0 ? 'ale' : 'dimcap', w.index(8, 10 + k, Z), 200);
  return w;
}

const dwarves = (w: TestWorld): DwarvesReader => w.readers.of<DwarvesReader>('10');
const lingererOf = (w: TestWorld, dwarfId: EntityId): EntityId => dwarves(w).lingerers().find((id) => component(w, id).dwarfId === dwarfId) ?? 0;
const component = (w: TestWorld, id: EntityId): Lingering => w.game.world.entities.get(id, C.Lingering) as Lingering;
const held = (w: TestWorld, id: EntityId): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.id);
const light = (w: TestWorld): readonly [number, number] => w.readers.of<WeatherReader>('06').daylightHours();

function kill(w: TestWorld, id: EntityId, attackerId = 0): EntityId {
  const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId, part: 'torso', damageType: 'blunt', amount: hp * 3 });
  w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === id), 60);
  return w.events('CorpseCreated').find((e) => e['creatureId'] === id)!['id'] as EntityId;
}

/** Run to the first tick at which the clock shows `hour`, its events handled. */
function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
}

/** One dwarf of a trait that lingers, its body lost, standing where it died at (30,30) from the first sunset. */
function lingering(seed: string, trait: string, before: (w: TestWorld, dead: EntityId) => void = () => {}, wild = false): { w: TestWorld; id: EntityId; dead: EntityId } {
  const w = flat(seed, wild);
  const dead = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Orm Ashbrow' });
  w.game.world.entities.add(dead, C.Personality, { traits: [trait, 'stoic', 'patient'].map((t) => w.game.registry.table('personality').index(t)) as [number, number, number] });
  before(w, dead);
  w.step(2);
  w.game.world.services.items?.destroy(kill(w, dead), 'burned');
  toHour(w, light(w)[1]);
  w.step(2);
  return { w, id: lingererOf(w, dead), dead };
}

/** Hold dwarves where they are and awake, through `hours`. */
function hold(w: TestWorld, places: readonly (readonly [EntityId, number])[], until: () => boolean, asleep = false): void {
  w.until(() => {
    for (const [id, tile] of places) { w.setNeed(id, 'rest', asleep ? 90 : 0); w.game.world.services.movement?.teleport(id, tile); }
    return until();
  }, TICKS_PER_DAY);
}

describe('T-1488 habits', () => {
  it('ling_habit_ends: a tidy one puts away one loose thing a night, for a season of nights, and the log says it once', () => {
    const { w, id } = lingering('t1488-tidy', 'tidy');
    const items = w.readers.of<ItemsReader>('13');
    const zoneId = w.zone('stockpile', Array.from({ length: 49 }, (_, k) => w.index(40 + (k % 7), 40 + Math.floor(k / 7), Z)));
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: { categories: ['furniture'], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: true } } as never);
    const loose = Array.from({ length: LINGER_HABIT_DAYS + 4 }, (_, k) => w.spawnItem('statue', GRANITE, w.index(27 + (k % 7), 27 + Math.floor(k / 7), Z)));
    expect(habitOf(w.game.registry, component(w, id), w.tick)).toMatchObject({ row: { id: 'puts_away' }, left: LINGER_HABIT_DAYS });
    toHour(w, 0);
    const first = w.events('HabitDone')[0]!;
    expect(first).toMatchObject({ habit: 'puts_away', itemId: Math.min(...loose), tell: 'puts_away' });
    expect(items.stockpileAt(items.tileOf(first['itemId'] as EntityId))).toBeGreaterThan(0);
    for (let k = 0; k < LINGER_HABIT_DAYS + 2; k += 1) toHour(w, 0);
    const done = w.events('HabitDone');
    expect(done.length).toBe(LINGER_HABIT_DAYS);
    expect(done.filter((e) => e['tell'] !== undefined).length).toBe(1);
    expect(loose.filter((it) => items.stockpileAt(items.tileOf(it)) === 0).length).toBe(4);
    expect(habitOf(w.game.registry, component(w, id), w.tick)?.left).toBe(0);
  }, 120_000);

  it('a greedy one takes one mug of the cheapest drink a night, told once a season; a forbidden one it leaves', () => {
    const { w } = lingering('t1488-greedy', 'greedy');
    const items = w.readers.of<ItemsReader>('13');
    toHour(w, 0);
    const taken = w.events('HabitDone')[0]!;
    expect(taken).toMatchObject({ habit: 'takes_its_share', tell: 'takes_its_share' });
    expect(w.events('ItemDestroyed').filter((e) => e['reason'] === 'unaccounted').length).toBe(1);
    toHour(w, 0);
    expect(w.events('HabitDone').map((e) => e['tell'])).toEqual(['takes_its_share', undefined]);
    for (const it of items.ofTypes([w.game.registry.table('items').index('drink')])) w.game.world.services.items?.setFlag(it, ItemFlag.Forbidden, true);
    toHour(w, 0);
    expect(w.events('HabitDone').length).toBe(2);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(taken, w.readers, w.tick)?.line.text).toBe('One mug of ale is unaccounted for.');
    expect(log.announce(w.events('HabitDone')[1]!, w.readers, w.tick)).toBeNull();
  }, 60_000);

  it('company, its room, a door and weeping: each gives its thought to those it touches', () => {
    const cases: [string, string, boolean, number, (w: TestWorld) => void][] = [
      ['solitary', 'slept_by_the_dead', true, 1, () => {}],
      ['timid', 'heard_the_door', false, 1, (w) => {
        for (const dy of [-1, 1]) w.carve(w.index(34, 30 + dy, Z), TileKind.Wall);
        w.build('door', w.index(34, 30, Z), GRANITE);
      }],
      ['sensitive', 'heard_weeping', false, 1, () => {}],
    ];
    for (const [trait, thought, asleep, beside, before] of cases) {
      const { w } = lingering(`t1488-${trait}`, trait, before);
      const near = w.spawnDwarf({ at: w.index(30 + beside, 30, Z) });
      const far = w.spawnDwarf({ at: w.index(50, 50, Z) });
      hold(w, asleep ? [[far, w.index(50, 50, Z)]] : [[near, w.index(30 + beside, 30, Z)], [far, w.index(50, 50, Z)]], () => {
        if (asleep) {
          w.setNeed(near, 'rest', 90);
          w.game.world.services.movement?.teleport(near, w.index(30 + beside, 30, Z));
          const brain = w.game.world.entities.get(near, C.Brain)!;
          w.game.world.entities.add(near, C.Brain, { ...brain, behavior: 'need', activity: 'sleep', targetTile: w.index(30 + beside, 30, Z) });
        }
        return w.events('HabitDone').length > 0;
      });
      w.step(1);
      expect(held(w, near), trait).toContain(thought);
      expect(held(w, far), trait).not.toContain(thought);
    }
    const { w, id } = lingering('t1488-gregarious', 'gregarious');
    const near = w.spawnDwarf({ at: w.index(31, 30, Z) });
    w.setNeed(near, 'social', 60);
    w.game.world.emit({ type: 'Sat', id: near, roomTier: 0 });
    w.game.world.emit({ type: 'Sat', id: near, roomTier: 0 });
    w.step(3);
    expect(w.events('HabitDone').map((e) => e['habit'])).toEqual(['keeps_company']);
    expect(w.game.world.entities.get(near, C.Needs)!.social).toBeLessThan(25);
    expect(held(w, near)).toContain('talked_at_the_dead');
    expect(component(w, id).company).toBe(true);
    toHour(w, light(w)[0]);
    expect(component(w, id).company).toBeUndefined();
  }, 120_000);

  it('a messy one leaves a mug off its table, a restless one takes its places in turn, and both play on after a load', () => {
    const { w } = lingering('t1488-messy', 'messy', (world) => {
      world.build('table', world.index(33, 30, Z), GRANITE);
      world.build('chair', world.index(34, 30, Z), GRANITE);
      world.spawnItem('mug', GRANITE, world.index(33, 32, Z));
      // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
      world.spawnDwarf({ at: world.index(33, 33, Z) });
      world.spawnDwarf({ at: world.index(12, 12, Z) });
      const buildings = world.readers.of<BuildingsReader>('14');
      world.until(() => buildings.held(buildings.byType('table')[0]!).length > 0, 1200);
    });
    const table = w.readers.of<BuildingsReader>('14').byType('table')[0]!;
    expect(w.readers.of<BuildingsReader>('14').held(table).length).toBe(1);
    toHour(w, 0);
    const mug = w.events('HabitDone')[0]!;
    expect(mug).toMatchObject({ habit: 'moves_a_mug', tile: w.index(33, 30, Z) });
    // The table has let go of it, and wants one again.
    expect(w.game.world.entities.get(table, C.Building)!.held).toEqual([]);
    expect(w.readers.of<BuildingsReader>('14').wants(table)[0]).toMatchObject({ held: 0 });
    // Nor does a table hold one that lies about, in a save whose table was never told.
    const taken = mug['itemId'] as EntityId;
    w.game.world.entities.add(table, C.Building, { ...w.game.world.entities.get(table, C.Building)!, held: [taken] });
    expect(w.readers.of<BuildingsReader>('14').held(table)).toEqual([]);

    const r = lingering('t1488-restless', 'restless', (world, dead) => {
      world.build('mason', world.index(20, 20, Z), GRANITE);
      world.setSkill(dead, 'masonry', 5);
    }, true);
    const haunts: number[] = [component(r.w, r.id).haunt];
    // Beside its load across the next sunset, its places taken in turn in both.
    expect(runBeside(r.w.game, () => r.w.step(1), { label: 'restless', ticks: TICKS_PER_DAY }).divergedAt).toBeNull();
    haunts.push(component(r.w, r.id).haunt);
    for (let k = 0; k < 2; k += 1) { toHour(r.w, light(r.w)[1]); r.w.step(1); haunts.push(component(r.w, r.id).haunt); }
    expect(haunts).toEqual([0, 1, 0, 1]);
  }, 120_000);

  it('a brave one keeps watch: it sees a thief no one living is near, and the log names the watchman', () => {
    const { w, id } = lingering('t1488-brave', 'brave');
    expect(dwarves(w).nightWatch()).toEqual([id]);
    const thief = w.spawnCreature('gloam_snatcher', w.index(33, 30, Z), 'hostile:gloam');
    const ent = w.game.world.entities;
    const party = ent.create('party');
    ent.add(party, C.Party, { civ: 'gloam', purpose: 'thief', members: [thief], leader: thief, state: 'approach', stateSince: w.tick, entry: 'w', target: 0, loot: [], startSize: 1, casualties: 0 } as never);
    ent.add(thief, C.Hostile, { partyId: party, role: 'thief', behaviorState: 'approach', stealthed: true, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    w.until(() => w.events('ThiefSpotted').length > 0, 40);
    const seen = w.events('ThiefSpotted')[0]!;
    expect(seen).toMatchObject({ id: thief, byId: id });
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(seen, w.readers, w.tick)?.line.text).toBe('Orm Ashbrow has seen a thief at (30,30,z32). Orm Ashbrow has been dead since Spring.');
    toHour(w, light(w)[0]);
    expect(dwarves(w).nightWatch()).toEqual([]);
  }, 60_000);
});

describe('T-1488 wishes', () => {
  /** A lingerer whose wish is the row `wish`, set as `wishOf` sets it. */
  function wishing(seed: string, wish: string, fields: (w: TestWorld) => Partial<Lingering> = () => ({})): { w: TestWorld; id: EntityId; dead: EntityId } {
    const made = lingering(seed, 'patient');
    made.w.game.world.entities.add(made.id, C.Lingering, { ...component(made.w, made.id), wish, ...fields(made.w) });
    return made;
  }
  const words = (w: TestWorld, id: EntityId): string[] => lingererRows({ readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) }, id)
    .filter((r) => r.name === 'wish' || r.name === 'or' || r.name === 'habit').map((r) => r.text);
  const wolf = (w: TestWorld): number => w.game.registry.table('creatures').index('wolf');

  it('each dead dwarf wishes for something it is eligible for, by its id, and a grave when it is for nothing', () => {
    const drawn = new Set<string>();
    for (let k = 0; k < 6; k += 1) {
      const w = flat(`t1488-draw-${k}`);
      for (let j = 0; j < k; j += 1) w.spawnDwarf({ at: w.index(5, 5 + j, Z) });
      const friend = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Ketil Ironvein' });
      const dead = w.spawnDwarf({ at: w.index(30, 30, Z), skills: { masonry: 11 } });
      const ent = w.game.world.entities;
      ent.add(dead, C.Relationships, { ...ent.get(dead, C.Relationships)!, friends: [friend], grudges: [{ id: friend, untilTick: w.tick + TICKS_PER_DAY }] });
      w.step(2);
      w.game.world.services.items?.destroy(kill(w, dead), 'burned');
      toHour(w, light(w)[1]);
      w.step(2);
      const l = component(w, lingererOf(w, dead));
      drawn.add(l.wish);
      if (l.wish === 'my_work') expect(w.game.registry.table('skills').byIndex(l.wishSkill!)?.id).toBe('masonry');
      else expect(l).toMatchObject({ wishDwarf: friend, wishName: 'Ketil Ironvein' });
      expect(['my_work', 'my_friend', 'my_grudge']).toContain(l.wish);
    }
    expect(drawn.size).toBeGreaterThan(1);
    const { w, id } = lingering('t1488-none', 'patient');
    expect(component(w, id).wish).toBe('a_grave');
    expect(words(w, id)).toEqual(['Only stands.', 'A name on a slab.']);
  }, 120_000);

  it('ling_wish: my_killer: a wolf that starves grants nothing, one the hall kills does, and it goes at the next sunrise', () => {
    const { w, id, dead } = wishing('t1488-killer', 'my_killer', (world) => ({ killerSpecies: wolf(world) }));
    expect(words(w, id)).toEqual(['Only stands.', 'The hall kills a wolf.', 'A name on a slab.']);
    const soldier = w.spawnDwarf({ at: w.index(12, 12, Z) });
    const fields = { type: 'CreatureDied', species: wolf(w), name: 'wolf', faction: 'wild', ageTicks: 0, wornItems: [], tile: w.index(40, 40, Z), noCorpse: true } as const;
    w.game.world.emit({ ...fields, id: 0, cause: 'starvation', killerId: 0 } as never);
    w.step(2);
    expect(component(w, id).atRest).toBeUndefined();
    w.game.world.emit({ ...fields, id: 0, cause: 'killed', killerId: soldier } as never);
    w.step(2);
    expect(component(w, id)).toMatchObject({ atRest: 'wish', granted: 'wolf' });
    toHour(w, light(w)[0]);
    w.step(2);
    const gone = w.events('LaidToRest')[0]!;
    expect(gone).toMatchObject({ dwarfId: dead, by: 'wish', wish: 'my_killer', what: 'wolf' });
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(gone, w.readers, w.tick)?.line.text).toBe('Orm Ashbrow has gone. A wolf is dead.');
    w.step(2 * TICKS_PER_DAY);
    expect(w.events('Lingered').length).toBe(1);
  }, 60_000);

  it("T-1513: my_killer: one that bleeds out of the hall's blows grants the wish, of another beast's does not", () => {
    const { w, id } = wishing('t1513-bled', 'my_killer', (world) => ({ killerSpecies: wolf(world) }));
    const soldier = w.spawnDwarf({ at: w.index(12, 12, Z) });
    const beast = w.spawnCreature('bear', w.index(50, 50, Z), 'wild');
    const bled = (killerId: EntityId): void => {
      w.game.world.emit({ type: 'CreatureDied', id: 0, species: wolf(w), name: 'wolf', faction: 'wild', ageTicks: 0, wornItems: [], tile: w.index(40, 40, Z), noCorpse: true, cause: 'bled_out', killerId } as never);
      w.step(2);
    };
    bled(beast);
    expect(component(w, id).atRest).toBeUndefined();
    bled(soldier);
    expect(component(w, id)).toMatchObject({ atRest: 'wish', granted: 'wolf' });
  }, 60_000);

  it('my_work is granted by a masterwork of its craft only', () => {
    const { w, id } = wishing('t1488-work', 'my_work', (world) => ({ wishSkill: world.game.registry.table('skills').index('masonry') }));
    const statue = w.spawnItem('statue', GRANITE, w.index(12, 12, Z));
    const craft = (recipeId: string, quality: number): void => { w.game.world.emit({ type: 'ItemCrafted', itemId: statue, quality, crafterId: 0, workshopId: 0, recipeId } as never); w.step(2); };
    const recipes = w.game.registry.table<{ id: string; skill: string | null; quality?: boolean }>('recipes');
    const by = (skill: string): string => recipes.ids().find((r) => recipes.byId(r)?.skill === skill && recipes.byId(r)?.quality === true)!;
    craft(by('masonry'), 4);
    craft(by('carpentry'), 5);
    expect(component(w, id).atRest).toBeUndefined();
    craft(by('masonry'), 5);
    expect(component(w, id)).toMatchObject({ atRest: 'wish', granted: 'statue' });
  }, 60_000);

  it('my_grudge: the living one walks to the haunt by night, sits its hour and pours one out; dead, a grave must do', () => {
    const { w, id, dead } = wishing('t1488-grudge', 'my_grudge', (world) => {
      const other = world.spawnDwarf({ at: world.index(26, 30, Z), name: 'Sigrun Oakhand' });
      return { wishDwarf: other, wishName: 'Sigrun Oakhand' };
    });
    expect(words(w, id)[1]).toBe('Sigrun Oakhand pours one out. They had words.');
    const other = component(w, id).wishDwarf!;
    w.until(() => { w.setNeed(other, 'rest', 0); return w.events('SatWithTheDead').length > 0; }, 8 * TICKS_PER_HOUR);
    w.step(1);
    expect(w.events('SatWithTheDead')[0]).toMatchObject({ id: other, dwarfId: dead, name: 'Orm Ashbrow' });
    expect(w.events('ItemDestroyed').filter((e) => e['reason'] === 'poured_out').length).toBe(1);
    expect(component(w, id)).toMatchObject({ atRest: 'wish', granted: 'Sigrun Oakhand' });

    const lost = wishing('t1488-lost-friend', 'my_friend', (world) => ({ wishDwarf: world.spawnDwarf({ at: world.index(12, 12, Z), name: 'Ketil Ironvein' }), wishName: 'Ketil Ironvein' }));
    kill(lost.w, component(lost.w, lost.id).wishDwarf!);
    lost.w.step(2);
    expect(lost.w.events('WishChanged')[0]).toMatchObject({ id: lost.id, name: 'Orm Ashbrow', wish: 'a_grave' });
    expect(component(lost.w, lost.id).wish).toBe('a_grave');
  }, 60_000);

  it('ling_grave_always: whatever it wishes for, a burial lets it go', () => {
    for (const wish of ['my_killer', 'my_work', 'my_friend', 'my_grudge', 'a_grave']) {
      const { w, dead } = wishing(`t1488-grave-${wish}`, wish);
      w.game.world.emit({ type: 'Buried', dwarfId: dead, name: 'Orm Ashbrow', coffinId: 0, tombTier: 'none' });
      toHour(w, light(w)[0]);
      w.step(2);
      expect(w.events('LaidToRest').map((e) => e['by']), wish).toEqual(['grave']);
    }
  }, 60_000);
});

describe('T-1488 a body a bone-caller has raised', () => {
  it('ling_raised: no lingering while it walks; again by the same rules when the risen has fallen', () => {
    const w = flat('t1488-raised');
    const ent = w.game.world.entities;
    const ctx = (): TickContext => (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);
    const dead = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Orm Ashbrow' });
    w.step(2);
    let corpseId = kill(w, dead);
    const callerId = w.spawnCreature('gloam_hexer', w.index(60, 60, Z), 'hostile:gloam');
    const raise = (): EntityId => {
      const tile = w.index(30, 30, Z);
      const id = answerRaise(ctx(), callerId, { corpseId, species: w.game.registry.table('creatures').index('risen'), from: tile, tile, first: false });
      expect(id).toBeGreaterThan(0);
      return id;
    };
    const fall = (id: EntityId): void => {
      killCreature(ctx(), id, 'killed');
      w.step(2);
      corpseId = w.events('CorpseCreated').at(-1)!['id'] as EntityId;
      expect(ent.get(corpseId, C.Corpse)?.dwarfName).toBe('Orm Ashbrow');
    };
    const [, set] = light(w);
    // Three days it lies; on the day it would begin to linger, it is raised.
    for (let k = 0; k < 3; k += 1) toHour(w, set);
    toHour(w, set - 1);
    const first = raise();
    expect(dwarves(w).bodyState(dead)).toBe('walking');
    toHour(w, set);
    expect(ent.alive(first)).toBe(true);
    expect(dwarves(w).lingerers()).toEqual([]);
    fall(first);
    expect(dwarves(w).bodyState(dead)).toBe('present');
    toHour(w, set);
    const id = lingererOf(w, dead);
    expect(component(w, id)).toMatchObject({ dwarfId: dead, corpseId });
    expect(ent.has(id, C.Position)).toBe(true);
    // Raised in the night, it is gone from its haunt; the sunset after the fall it stands there again.
    const second = raise();
    toHour(w, set + 1);
    expect(ent.has(id, C.Position)).toBe(false);
    if (ent.alive(second)) fall(second);
    expect(component(w, id).corpseId).toBe(corpseId);
    toHour(w, set);
    expect(ent.has(id, C.Position)).toBe(true);
    expect(w.events('Lingered').length).toBe(1);
  }, 60_000);
});
