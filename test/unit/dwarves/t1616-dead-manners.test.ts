/**
 * The dead after play-test 41 (`10` § The lingering, § Mourning): the friend in training comes to sit
 * (T-1616), a ghost left alone (T-1619), the hall round the hearth on the Night of Names (T-1620) and the
 * words of its page (T-1621).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, type Lingering } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import type { EventType } from '@core/event-types';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog } from '@ui/announcements';
import { lineOfTheWeek } from '@systems/dwarves/second-act';
import { lingererRows } from '@ui/panels/look-lingerer';
import { Strings } from '@ui/strings';
import { runBeside } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function flat(seed: string, startTick?: number): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', ...(startTick === undefined ? {} : { startTick }) });
  for (let k = 0; k < 4; k += 1) w.spawnItem(k % 2 === 0 ? 'drink' : 'fine_meal', k % 2 === 0 ? 'ale' : 'dimcap', w.index(8, 10 + k, Z), 200);
  return w;
}

const component = (w: TestWorld, id: EntityId): Lingering => w.game.world.entities.get(id, C.Lingering) as Lingering;
const light = (w: TestWorld): readonly [number, number] => w.readers.of<WeatherReader>('06').daylightHours();
const rowOf = (w: TestWorld, id: EntityId, name: string): string =>
  lingererRows({ readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) }, id).find((r) => r.name === name)?.text ?? '';

/** Run to the first tick at which the clock shows `hour`, its events handled. */
function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
}

/** Orm Ashbrow dies at (30,30) and his body is lost: he stands there from the first sunset. */
function haunted(seed: string, before: (w: TestWorld, dead: EntityId) => void = () => {}, trait = 'patient', startTick?: number, how = 'burned'): { w: TestWorld; id: EntityId; dead: EntityId } {
  const w = flat(seed, startTick);
  const dead = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Orm Ashbrow' });
  w.game.world.entities.add(dead, C.Personality, { traits: [trait, 'stoic', 'patient'].map((t) => w.game.registry.table('personality').index(t)) as [number, number, number] });
  before(w, dead);
  w.step(2);
  const hp = w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 3 });
  w.until(() => w.events('CorpseCreated').length > 0, 60);
  w.game.world.services.items?.destroy(w.events('CorpseCreated')[0]!['id'] as EntityId, how);
  toHour(w, light(w)[1]);
  w.step(2);
  return { w, id: w.readers.of<DwarvesReader>('10').lingerers()[0]!, dead };
}

describe('T-1616 the friend it waits for is a soldier', () => {
  function awaited(seed: string, mode: 'train' | 'active'): { w: TestWorld; id: EntityId; friend: EntityId } {
    let friend = 0;
    const { w, id } = haunted(seed, (world) => {
      friend = world.spawnDwarf({ at: world.index(14, 14, Z), name: 'Signe Deepfist' });
      world.zone('barracks', [14, 15, 16].flatMap((x) => [14, 15, 16].map((y) => world.index(x, y, Z))));
      expect(world.game.world.applyCommand({ type: 'CreateSquad', name: 'Cold Bolts', leaderId: friend }).ok).toBe(true);
      const squadId = world.readers.of<CombatReader>('16').squads()[0]!.id;
      expect(world.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode }).ok).toBe(true);
    });
    w.game.world.entities.add(friend, C.Creature, { ...w.game.world.entities.get(friend, C.Creature)!, sex: 1 });
    w.game.world.entities.add(id, C.Lingering, { ...component(w, id), wish: 'my_friend', wishDwarf: friend, wishName: 'Signe Deepfist' });
    return { w, id, friend };
  }

  it('one in training comes within two nights, and goes back to its training', () => {
    const { w, id, friend } = awaited('t1616-train', 'train');
    expect(w.readers.of<CombatReader>('16').onDuty(friend)).toBe(true);
    expect(rowOf(w, id, 'wish')).toBe('Signe Deepfist comes to sit a while.');
    w.until(() => w.events('SatWithTheDead').length > 0, 2 * TICKS_PER_DAY);
    w.step(2);
    expect(component(w, id)).toMatchObject({ atRest: 'wish', granted: 'Signe Deepfist' });
    w.until(() => w.game.world.entities.get(friend, C.Brain)?.behavior === 'duty', TICKS_PER_DAY);
  }, 60_000);

  it('one whose squad is active stays at its duty, and the page says so', () => {
    const { w, id } = awaited('t1616-active', 'active');
    expect(rowOf(w, id, 'wish')).toBe('Signe Deepfist comes to sit a while. She is on duty.');
    w.step(TICKS_PER_DAY);
    expect(w.events('SatWithTheDead')).toHaveLength(0);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
    w.step(1);
    expect(rowOf(w, id, 'wish')).toContain('She waits for a calm night.');
  }, 60_000);
});

/** The lines the log would have for the events of these types so far. */
function linesOf(w: TestWorld, ...types: EventType[]): string[] {
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return types.flatMap((type) => w.events(type).flatMap((e) => log.announce(e, w.readers, w.tick)?.line.text ?? []));
}

describe('T-1619 a ghost left alone', () => {
  /** The lingerer as after a season: its habit's nights are over. */
  const aged = (w: TestWorld, id: EntityId, over: Partial<Lingering> = {}): void => {
    w.game.world.entities.add(id, C.Lingering, { ...component(w, id), since: w.tick - 29 * TICKS_PER_DAY, ...over });
  };
  const at = (w: TestWorld, id: EntityId): [number, number] => { const p = w.game.world.entities.get(id, C.Position)!; return [p.x, p.y]; };
  const beside = (w: TestWorld, id: EntityId, x: number, y: number): boolean => { const [a, b] = at(w, id); return Math.max(Math.abs(a - x), Math.abs(b - y)) === 1; };

  it('after its habit it stands by what it wishes for, and its page says so', () => {
    let friend = 0;
    const { w, id } = haunted('t1619-seek', (world) => { friend = world.spawnDwarf({ at: world.index(14, 14, Z), name: 'Signe Deepfist' }); world.spawnDwarf({ at: world.index(15, 14, Z) }); }, 'patient', TICKS_PER_YEAR);
    expect(rowOf(w, id, 'habit')).toBe('Only stands.');
    const skill = w.game.registry.table('skills').index('masonry');
    // Nothing to stand by: its haunt still.
    aged(w, id, { wish: 'my_killer', killerSpecies: w.game.registry.table('creatures').index('wolf') });
    toHour(w, light(w)[1]);
    expect(at(w, id)).toEqual([30, 30]);
    expect(rowOf(w, id, 'habit')).toBe('Only stands.');
    w.build('weapon_rack', w.index(40, 20, Z), 'granite');
    w.build('mason', w.index(20, 40, Z), 'granite');
    w.build('coffin', w.index(44, 44, Z), 'granite');
    w.build('bed', w.index(50, 10, Z), 'oak');
    w.zone('bedroom', [w.index(50, 10, Z), w.index(51, 10, Z)]);
    toHour(w, light(w)[1]);
    expect(beside(w, id, 40, 20)).toBe(true);
    expect([rowOf(w, id, 'haunt'), rowOf(w, id, 'habit')]).toEqual(['by the weapon rack', 'Stands there and waits.']);
    aged(w, id, { wish: 'my_work', wishSkill: skill });
    toHour(w, light(w)[1]);
    expect(beside(w, id, 20, 40) || beside(w, id, 21, 41) || beside(w, id, 22, 42)).toBe(true);
    expect(rowOf(w, id, 'haunt')).toContain("Mason's workshop #1");
    aged(w, id, { wish: 'a_grave' });
    toHour(w, light(w)[1]);
    expect(beside(w, id, 44, 44)).toBe(true);
    // By day the page keeps the place; an owned bed is where it waits for a friend.
    toHour(w, 12);
    expect(rowOf(w, id, 'haunt')).toBe('by the graves of the others');
    const room = w.readers.of<BuildingsReader>('14').zonesOfType('bedroom')[0]!;
    expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId: room, dwarfId: friend }).ok).toBe(true);
    aged(w, id, { wish: 'my_friend', wishDwarf: friend, wishName: 'Signe Deepfist' });
    toHour(w, light(w)[1]);
    expect(beside(w, id, 50, 10)).toBe(true);
    expect(rowOf(w, id, 'haunt')).toBe('by the bed of Signe Deepfist');
  }, 120_000);

  it('one that stood by a dwarf who has died since stands by nobody, in the log and on its page', () => {
    let friend = 0;
    const { w, id } = haunted('wider-seek-dead', (world) => { friend = world.spawnDwarf({ at: world.index(14, 14, Z), name: 'Signe Deepfist' }); world.spawnDwarf({ at: world.index(15, 14, Z) }); }, 'patient', TICKS_PER_YEAR);
    aged(w, id, { wish: 'my_friend', wishDwarf: friend, wishName: 'Signe Deepfist', seek: { kind: 'dwarf', tile: w.index(14, 15, Z), who: friend } });
    expect(rowOf(w, id, 'haunt')).toBe('near Signe Deepfist');
    const hp = w.game.world.entities.get(friend, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: friend, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 3 });
    w.until(() => w.events('CorpseCreated').length > 1, 60);
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('10'));
    aged(w, id, { seek: { kind: 'dwarf', tile: w.index(14, 15, Z), who: friend } });
    expect(lineOfTheWeek(ctx, [id], -TICKS_PER_YEAR)).toBe(true);
    w.step(1);
    expect(linesOf(w, 'LingererWeek')).toEqual([expect.stringMatching(/^Orm Ashbrow is still here, \d+ nights now\./)]);
    expect([rowOf(w, id, 'haunt'), rowOf(w, id, 'habit')]).toEqual([expect.not.stringContaining('near'), 'Only stands.']);
  }, 60_000);

  it('a quiet week gives one line for all of them, under a calm alert only, and the next week another ghost', () => {
    const { w, id } = haunted('t1619-week', (world) => { world.spawnDwarf({ at: world.index(12, 12, Z) }); world.spawnDwarf({ at: world.index(13, 12, Z) }); }, 'sensitive', TICKS_PER_YEAR);
    // Three more, as they would be after a season.
    const others = ['Dagny Slate', 'Ulf Ember', 'Kol Hearth'].map((name, k) => {
      const other = w.game.world.services.spawn.creature(w.game.registry.table('creatures').index('lingerer'), w.index(34 + k, 30, Z), 'fortress', { name, sex: 0 });
      w.game.world.entities.add(other, C.Lingering, { ...component(w, id), dwarfId: 900_000 + k, traits: [], places: [{ kind: 'death', tile: w.index(34 + k, 30, Z) }], wish: 'a_grave', since: w.tick - 40 * TICKS_PER_DAY });
      return other;
    });
    w.until(() => w.events('LingererWeek').length > 0, 10 * TICKS_PER_DAY);
    w.step(8 * TICKS_PER_DAY);
    const told = w.events('LingererWeek');
    expect(told).toHaveLength(2);
    expect(told[0]).toMatchObject({ id });
    expect(others).toContain(told[1]!['id']);
    expect(component(w, told[1]!['id'] as EntityId).weekTick! - component(w, id).weekTick!).toBe(7 * TICKS_PER_DAY);
    const [first, second] = linesOf(w, 'LingererWeek');
    expect(first).toMatch(/^Orm Ashbrow has wept again, \d nights this week\. Nobody has asked why\.$/);
    expect(second).toMatch(/ is still here, \d+ nights now\. The hall has grown used to it\.$/);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
    w.step(9 * TICKS_PER_DAY);
    expect(w.events('LingererWeek')).toHaveLength(2);
  }, 240_000);

  it('the line of no newcomers names the dead', () => {
    const { w } = haunted('t1619-newcomers', (world) => { world.spawnDwarf({ at: world.index(12, 12, Z) }); });
    w.game.world.emit({ type: 'ImmigrationSkipped', reason: 'spirit', spirit: 48 });
    w.step(1);
    expect(linesOf(w, 'ImmigrationSkipped')).toEqual(['No immigrants this season: hall spirit must reach 55 (now 48, Fine), and they have heard who still walks here: Orm Ashbrow.']);
  }, 60_000);

  it('the last dwarf of a hall has company: it comes to her, once a night she has had a talk, and the log says it once', () => {
    let last = 0;
    const { w, id } = haunted('t1619-last', (world) => { last = world.spawnDwarf({ at: world.index(12, 12, Z), name: 'Liv Emberroot' }); });
    w.until(() => w.events('HabitDone').length > 0, TICKS_PER_DAY);
    expect(w.events('HabitDone')[0]).toMatchObject({ id, byId: last, habit: 'keeps_company', tell: 'sits_with_the_last' });
    const p = w.game.world.entities.get(last, C.Position)!;
    const [x, y] = at(w, id);
    expect(Math.max(Math.abs(p.x - x), Math.abs(p.y - y))).toBeLessThanOrEqual(3);
    w.until(() => w.events('HabitDone').length > 1, 2 * TICKS_PER_DAY);
    expect(linesOf(w, 'HabitDone')).toEqual(['Orm Ashbrow has come to sit with Liv Emberroot. There is nobody else left to.']);
  }, 60_000);
});

describe('T-1620 the Night of Names', () => {
  const LAST_DAY = TICKS_PER_YEAR + (3 * DAYS_PER_SEASON - 1) * TICKS_PER_DAY;
  /** Autumn's last afternoon: a hearth in the middle of its hall, two in their graves, one that lingers, and the living about. */
  function hall(seed: string): { w: TestWorld; at: (id: EntityId) => readonly [number, number]; fire: readonly [number, number]; thane: EntityId; guests: EntityId[]; farmer: EntityId; soldier: EntityId; id: EntityId } {
    let living: EntityId[] = [];
    const { w, id } = haunted(seed, (world) => {
      const tiles = Array.from({ length: 11 }, (_, x) => Array.from({ length: 9 }, (_v, y) => world.index(10 + x, 10 + y, Z))).flat();
      world.build('hearth', world.index(15, 14, Z), 'granite');
      world.zone('hearth_hall', tiles);
      living = ['Dain Pinehammer', 'Signe Deepfist', 'Ulf Ember', 'Kol Hearth', 'Bera Slate', 'Hild Oakhand'].map((name, k) => world.spawnDwarf({ at: world.index(22 + 2 * k, 24, Z), name }));
      const gregarious = world.game.registry.table('personality').index('gregarious');
      for (const g of living) world.game.world.entities.add(g, C.Personality, { traits: [gregarious, gregarious + 1, gregarious + 2] });
      expect(world.game.world.applyCommand({ type: 'AssignTitle', title: 'thane', dwarfId: living[0]! }).ok).toBe(true);
      expect(world.game.world.applyCommand({ type: 'CreateSquad', name: 'Cold Bolts', leaderId: living[5]! }).ok).toBe(true);
    }, 'patient', LAST_DAY - TICKS_PER_DAY + 12 * TICKS_PER_HOUR);
    const entries = ['Una', 'Orvar'].map((name, k) => ({ dwarfId: 900 + k, name, coffinId: 1, buildingId: 1, tick: k }));
    (w.game.world.scheduler.byId('14') as BuildingsSystem).remembered.restore(entries, []);
    const at = (who: EntityId): readonly [number, number] => { const p = w.game.world.entities.get(who, C.Position)!; return [p.x, p.y]; };
    return { w, id, at, fire: [15, 14], thane: living[0]!, guests: living.slice(1, 4), farmer: living[4]!, soldier: living[5]! };
  }
  const far = (a: readonly [number, number], b: readonly [number, number]): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

  it('the reader is at the hearth within the hour, the hall stands round it, and the one that lingers hears and is not named', () => {
    const { w, id, at, fire, thane, guests, farmer, soldier } = hall('t1620-calm');
    toHour(w, light(w)[1] - 1);
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' }).ok).toBe(true);
    // One at work that will not wait: 11 does not let a harvest go half done.
    expect(w.game.registry.table<{ id: string; interruptible?: boolean }>('jobTypes').byId('harvest')?.interruptible).toBe(false);
    toHour(w, light(w)[1]);
    expect(w.events('NamesRead')).toHaveLength(0);
    w.until(() => w.events('NamesRead').length > 0, 3 * TICKS_PER_HOUR);
    const read = w.events('NamesRead')[0]!;
    expect(read).toMatchObject({ readerId: thane, count: 2, names: ['Orvar', 'Una'], unread: ['Orm Ashbrow'] });
    expect(far(at(thane), fire)).toBeLessThanOrEqual(2);
    for (const guest of [...guests, farmer]) expect(far(at(guest), fire)).toBeLessThanOrEqual(3);
    // Each on a tile of its own, the dead one too.
    const standing = [thane, ...guests, farmer, id].map((who) => at(who).join());
    expect(new Set(standing).size).toBe(standing.length);
    expect(far(at(id), fire)).toBeLessThanOrEqual(3);
    expect(w.game.world.entities.get(thane, C.Brain)?.activity).toBe('names');
    expect(w.game.world.entities.get(soldier, C.Brain)?.activity).not.toBe('names');
    expect(rowOf(w, id, 'haunt')).toBe('by the hearth, to hear the names');
    expect(linesOf(w, 'NamesRead')).toEqual(['The Night of Names. Dain Pinehammer read 2 names at the hearth: Orvar and Una. Orm Ashbrow stood by the fire too, and was not named.']);
    w.until(() => w.game.world.entities.get(thane, C.Brain)?.activity !== 'names', 2 * TICKS_PER_HOUR);
    expect(w.events('NamesRead')).toHaveLength(1);
  }, 120_000);

  it('under any other alert the names are read there and then, and nobody walks', () => {
    const { w, guests, thane } = hall('t1620-alert');
    toHour(w, light(w)[1] - 1);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
    toHour(w, light(w)[1]);
    expect(w.events('NamesRead')).toHaveLength(1);
    expect(w.events('NamesRead')[0]).not.toHaveProperty('unread');
    for (const id of [thane, ...guests]) expect(w.game.world.entities.get(id, C.Brain)?.activity).not.toBe('names');
  }, 120_000);

  it('an alarm on the way ends the gathering, and the names are read all the same; a save in the middle plays on', () => {
    const { w } = hall('t1620-alarm');
    toHour(w, light(w)[1]);
    expect(runBeside(w.game, () => w.step(1), { label: 'names', ticks: 10 }).divergedAt).toBeNull();
    expect(w.events('NamesRead')).toHaveLength(0);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('NamesRead')).toHaveLength(1);
  }, 120_000);
});

describe('T-1621 the page of one that lingers', () => {
  it.each([
    ['blasted', 'lost: gone in the blast'], ['burned', 'lost: burned to ash'], ['eaten', 'lost: eaten'],
    ['stolen', 'lost: carried off the map'], ['melted', 'lost: the magma has it'], ['rotted', 'lost: nothing left to bury'],
  ])('a body that went with %s: "%s", and then only a slab is its grave', (reason, words) => {
    const { w, id } = haunted(`t1621-${reason}`, (world) => { world.spawnDwarf({ at: world.index(14, 14, Z), name: 'Dain Pinehammer' }); }, 'patient', TICKS_PER_YEAR, reason);
    expect(rowOf(w, id, 'body')).toBe(words);
    const rows = lingererRows({ readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) }, id);
    expect(rows.filter((r) => r.name === null).map((r) => r.text)).toEqual([expect.stringMatching(/Died of wounds on Day 1 of Spring, Year \d\.$/)]);
    expect(rows.find((r) => r.name === 'or' || (r.name === 'wish' && /slab/.test(r.text)))?.text).toBe('A name on a slab.');
    const again = roundTrip(w.game).game;
    expect(again.world.entities.get(id, C.Lingering)).toEqual(component(w, id));
  }, 60_000);

  it('every death a dwarf can have has its sentence on the page', () => {
    const strings = new Strings(flat('t1621-words').game.registry);
    const causes = strings.templates('announce.died.').map(([k]) => k.slice('announce.died.'.length))
      .filter((k) => !k.includes('.') && !['slaughter', 'dawn'].includes(k));
    expect(causes.length).toBeGreaterThan(10);
    expect(causes.filter((k) => !strings.has(`ui.look.lingerer.died.${k}`))).toEqual([]);
  });
});
