/**
 * T-NEW visitors removed (21 § State, Saves with a visitor; `decisions.md` D-258): a save of a build in which somebody
 * could come to the door, with a traveller by the hearth and a guest on the way out, loads, and they are gone on the
 * first tick. The fields are as that build wrote them (`ImmigrationState.traveller` and `.guests`, a log line's `guest`,
 * `persons` and `voices` of the UI, a lingerer's `atRest: 'kin'`, an evening with `guests`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { gameHeader, gameSections, inMemorySave, restoreGame, roundTrip, type LoadedGame } from '@app/game-save';
import { jsonSection, readJsonSection, type SaveHeader } from '@app/save-manager';
import { lastWords } from '@app/legend';
import { C, type Lingering } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { ImmigrationSystem } from '@systems/immigration';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import type { WeatherReader } from '@systems/weather';
import { lineText } from '@ui/announcements';
import { freshPersons, personLines, Persons, readPersons } from '@ui/persons';
import { Strings } from '@ui/strings';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 1;
const WINTER = 3 * DAYS_PER_SEASON * TICKS_PER_DAY;
const SEASON = DAYS_PER_SEASON * TICKS_PER_DAY;
/** The thoughts of the visitors: their rows stay for a save's sake, and nobody is given one. */
const THEIRS = /^(traveller_|guest_|goblin_said_thanks)/;
type Systems = Record<string, { stateVersion: number; state: Record<string, unknown> }>;

/** A hall of three under the grass in the winter of Year 2, with food, drink, a hearth and a door. */
function hall(seed: string): { w: TestWorld; ids: EntityId[]; under: (x: number, y: number) => TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR + WINTER + 5 * TICKS_PER_DAY - 2 });
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z);
  w.digRoom(25, 21, Z, 9, 9);
  w.carve(w.index(25, 18, FLAT_TEST_SURFACE_Z), TileKind.StairsDown);
  w.carve(under(25, 18), TileKind.StairsUp);
  w.carve(under(25, 19), TileKind.Floor);
  w.carve(under(25, 20), TileKind.Floor);
  for (let x = 23; x <= 35; x += 1) for (let y = 17; y <= 31; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  w.build('door', under(25, 20), 'granite');
  w.zone('hearth_hall', Array.from({ length: 81 }, (_, k) => under(25 + (k % 9), 21 + Math.floor(k / 9))));
  const ids = ['Leif Ashbrow', 'Frida Coalborn', 'Katla Brightmark'].map((name, k) => w.spawnDwarf({ at: under(26 + k, 23), ageYears: 40, name }));
  w.spawnItem('lavish_meal', 'boar_meat', under(33, 21), 200);
  w.spawnItem('drink', 'cavewheat', under(33, 22), 200);
  w.step(2);
  return { w, ids, under };
}

/** The game as a build with visitors would have saved it: `old` changes the systems' states. */
function loadOld(w: TestWorld, old: (systems: Systems) => void, ui?: unknown): LoadedGame {
  const sections = gameSections(w.game).map((section) => {
    if (section.name !== 'systems') return section;
    const systems = readJsonSection(section) as Systems;
    old(systems);
    return jsonSection('systems', systems);
  });
  if (ui !== undefined) sections.push(jsonSection('ui', ui));
  const header: SaveHeader = { ...gameHeader(w.game, 'manual'), formatVersion: 1, compressed: false };
  return restoreGame(inMemorySave(header, sections), w.game.registry);
}

const state21 = (game: LoadedGame['game']): Record<string, unknown> => (game.world.scheduler.byId('21') as ImmigrationSystem).serialize() as unknown as Record<string, unknown>;

describe('T-NEW visitors removed: an old save with a traveller and a guest', () => {
  it('they are gone on the first tick, with no body and no word; what was the hall\'s lies where they stood; the hall plays on for a season', () => {
    const { w, ids, under } = hall('visitors-old-save');
    const { entities, services } = w.game.world;
    // The traveller by the hearth, a maker on the way out with a piece of the hall's under the coat, and a mug of the maker's own.
    const traveller = w.spawnCreature('human', under(29, 27), 'trader:hillfolk');
    const maker = w.spawnCreature('dwarf', under(30, 24), 'trader:mountainhome');
    const piece = w.spawnItem('crown', 'gold', under(30, 24), 1, 5);
    const own = w.spawnItem('mug', 'silver', under(30, 24), 1, 3);
    services.items!.attachToCarrier(piece, maker);
    services.items!.attachToCarrier(own, maker);
    // One who stayed in an earlier year is a dwarf of the hall, and the save still names him.
    const stayed = ids[2]!;
    const before = { dwarves: w.readers.of<DwarvesReader>('10').list().slice(), corpses: entities.with(C.Corpse).length };

    const loaded = loadOld(w, (systems) => {
      Object.assign(systems['21']!.state, {
        traveller: { year: 2, phase: 'guest', id: traveller, name: 'Wat', civ: 'hillfolk', sex: 0, skill: 'brewing', level: 8, why: 'songs', pay: 'tale', evenings: 3, ate: 3, drank: 3 },
        guests: {
          now: { kind: 'maker', name: 'Orm Coldvein', civ: 'mountainhome', sex: 0, skill: 'metalcrafting', level: 12, itemId: piece, item: 'gold crown', thief: true, phase: 'leaving',
            ids: [maker, stayed], until: w.tick + 3 * TICKS_PER_DAY, took: piece, walks: [[maker, under(25, 19)]] },
          last: w.tick - TICKS_PER_DAY, lastKind: 'maker', asked: [piece], seen: [], stirred: w.tick - 40 * TICKS_PER_DAY, busy: w.tick - 5 * TICKS_PER_DAY,
        },
      });
    });
    const game = loaded.game;
    const world = game.world;
    const told: GameEvent[] = [];
    world.onEvents((batch) => { told.push(...batch); });
    expect(state21(game)['visitors']).toEqual({ ids: [traveller, maker, stayed], took: piece });
    expect(world.entities.alive(traveller) && world.entities.alive(maker)).toBe(true);

    game.step(1);
    expect([world.entities.alive(traveller), world.entities.alive(maker), world.entities.alive(own)]).toEqual([false, false, false]);
    // The dwarf whose id the old list held is of the fortress, and stays.
    expect(world.entities.alive(stayed)).toBe(true);
    expect(world.readers.of<DwarvesReader>('10').list()).toEqual(before.dwarves);
    const items = world.readers.of<ItemsReader>('13');
    expect(world.entities.get(piece, C.Item)).toMatchObject({ carriedBy: 0 });
    expect(items.tileOf(piece)).toBe(under(30, 24));
    expect(world.entities.with(C.Corpse)).toHaveLength(before.corpses);
    for (const key of ['visitors', 'traveller', 'guests']) expect(state21(game)[key], key).toBeUndefined();

    game.step(SEASON);
    const gone = new Set([traveller, maker]);
    expect(told.filter((e) => /^(Guest|Traveller)/.test(e.type) || ((e.type === 'CreatureDied' || e.type === 'CorpseCreated') && gone.has(Number(e['id']))))).toEqual([]);
    expect(told.filter((e) => e.type === 'ThoughtGained' && THEIRS.test(String(e['thoughtId'])))).toEqual([]);
    // The season went on as any other: the three are there, and spring brought newcomers.
    expect(world.readers.of<DwarvesReader>('10').list()).toEqual(expect.arrayContaining(before.dwarves));
    expect(told.some((e) => e.type === 'SeasonChanged')).toBe(true);
    for (const id of before.dwarves) expect(world.entities.get(id, C.Body)?.conscious, String(id)).toBe(true);
    // Nothing of the hall's is kept for them, and the piece is stock like any other.
    expect(world.entities.with(C.Item).filter((id) => gone.has(world.entities.get(id, C.Item)?.reservedBy ?? 0) || gone.has(world.entities.get(id, C.Item)?.carriedBy ?? 0))).toEqual([]);
    expect(world.entities.alive(piece)).toBe(true);

    const again = roundTrip(game).game;
    for (const key of ['visitors', 'traveller', 'guests']) expect(state21(again)[key], key).toBeUndefined();
    again.step(TICKS_PER_DAY);
    expect(again.world.readers.of<DwarvesReader>('10').list()).toEqual(expect.arrayContaining(before.dwarves));
  });

  it('a save made between the load and the first tick still sends them off; one on the road never comes; nobody at all is nothing', () => {
    const { w, under } = hall('visitors-old-save-twice');
    const kin = w.spawnCreature('dwarf', under(27, 22), 'trader:mountainhome');
    const game = loadOld(w, (systems) => {
      Object.assign(systems['21']!.state, { guests: { now: { kind: 'kin', name: 'Orm Coldvein', civ: 'mountainhome', sex: 0, dead: 1, deadName: 'Tova Coldvein', relation: 'brother', phase: 'door', ids: [kin], until: w.tick + TICKS_PER_DAY } } });
    }).game;
    const once = roundTrip(game).game;
    expect(state21(once)['visitors']).toEqual({ ids: [kin] });
    once.step(1);
    expect(once.world.entities.alive(kin)).toBe(false);
    expect(state21(once)['visitors']).toBeUndefined();

    const road = loadOld(w, (systems) => {
      Object.assign(systems['21']!.state, {
        traveller: { year: 1, phase: 'gone', id: kin, name: 'Hodge', civ: 'hillfolk', sex: 0, skill: 'brewing', level: 8, why: 'songs', pay: 'tale' },
        guests: { now: { kind: 'thane', name: 'Saga Coalborn', civ: 'mountainhome', sex: 1, hall: 'Stonewell', phase: 'road', ids: [], due: w.tick + 2 * TICKS_PER_DAY }, last: w.tick, lastKind: 'thane' },
      });
    }).game;
    expect(state21(road)['visitors']).toBeUndefined();
    road.step(4 * TICKS_PER_DAY);
    // The one the save calls `gone` is whoever has that id now, and is left alone; no party of five rides in.
    expect(road.world.entities.alive(kin)).toBe(true);
    expect(road.world.entities.with(C.Creature).filter((id) => road.world.entities.get(id, C.Creature)?.faction === 'trader:mountainhome')).toEqual([kin]);

    const plain = roundTrip(w.game).game;
    expect(state21(plain)['visitors']).toBeUndefined();
    expect(plain.hash()).toBe(w.game.hash());
  });

  it('an evening the hall sat down to with a Thane is sat out, and is no midwinter feast', () => {
    const { w } = hall('visitors-old-evening');
    const game = loadOld(w, (systems) => {
      Object.assign(systems['10']!.state, {
        midwinter: { year: 0, state: 'passed', evening: { since: w.tick - TICKS_PER_HOUR, grade: 'fair', again: false, ale: 6, meals: 3, short: '', tipsy: true, came: [], guests: true } },
      });
    }).game;
    const told: GameEvent[] = [];
    game.world.onEvents((batch) => { told.push(...batch); });
    const dwarves = game.world.scheduler.byId('10') as DwarvesSystem;
    expect((dwarves.serialize() as unknown as { midwinter: { evening?: Record<string, unknown> } }).midwinter.evening).toMatchObject({ told: true });
    expect((dwarves.serialize() as unknown as { midwinter: { evening?: Record<string, unknown> } }).midwinter.evening?.['guests']).toBeUndefined();
    expect(game.world.readers.of<DwarvesReader>('10').feasting()).not.toBeNull();
    game.step(TICKS_PER_DAY);
    expect(game.world.readers.of<DwarvesReader>('10').feasting()).toBeNull();
    expect(told.filter((e) => e.type === 'MidwinterFeast' || /^Guest/.test(e.type))).toEqual([]);
  });

  it('one of the dead whose kin sat up with it goes at sunrise as one with a grave does', () => {
    const w = new TestWorld({ seed: 'visitors-old-kin', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = w.index(30, 30, FLAT_TEST_SURFACE_Z);
    for (let k = 0; k < 2; k += 1) w.spawnItem(k === 0 ? 'drink' : 'fine_meal', k === 0 ? 'ale' : 'dimcap', w.index(8, 10 + k, FLAT_TEST_SURFACE_Z), 200);
    w.spawnDwarf({ at: w.index(20, 20, FLAT_TEST_SURFACE_Z), name: 'Frida Coalborn' });
    const dead = w.spawnDwarf({ at, name: 'Orm Ashbrow' });
    w.step(2);
    const hp = w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 3 });
    w.until(() => w.events('CorpseCreated').length > 0, 60);
    w.game.world.services.items?.destroy(w.events('CorpseCreated')[0]!['id'] as EntityId, 'burned');
    const lingerers = (): EntityId[] => w.readers.of<DwarvesReader>('10').lingerers();
    w.until(() => lingerers().length > 0, 2 * TICKS_PER_DAY);
    const id = lingerers()[0]!;
    // As the old build wrote it on the night kin sat up with it.
    w.game.world.entities.add(id, C.Lingering, { ...(w.game.world.entities.get(id, C.Lingering) as Lingering), atRest: 'kin' as never });
    const game = roundTrip(w.game).game;
    const told: GameEvent[] = [];
    game.world.onEvents((batch) => { told.push(...batch); });
    const sunrise = game.world.readers.of<WeatherReader>('06').daylightHours()[0];
    game.step(TICKS_PER_DAY + sunrise * TICKS_PER_HOUR);
    expect(told.filter((e) => e.type === 'LaidToRest').map((e) => [e['id'], e['by']])).toEqual([[id, 'grave']]);
    expect(game.world.entities.alive(id)).toBe(false);
  });
});

describe('T-NEW visitors removed: what the screen had kept of them', () => {
  it('a line of the log keeps its words and opens nothing; the card says no more than that he came; nothing of them is remembered for a wording', () => {
    const { w, ids } = hall('visitors-old-ui');
    const strings = new Strings(w.game.registry);
    const [leif = 0, frida = 0, katla = 0] = ids;
    const day = Math.floor(w.tick / TICKS_PER_DAY);
    const ui = defaultUiState(0);
    const lines = [
      { tick: w.tick - 900, severity: 'alert' as const, text: 'Orm Coldvein, brother of Tova Coldvein, stands at the door. Your answer: [u] [h].', count: 1, key: 'announce.guest.came.kin', guest: 77 },
      { tick: w.tick - 300, severity: 'alert' as const, text: 'A stranger stands at the door in the snow: Wat, a brewer of the Hillfolk. Your answer: [u] [h].', count: 1, key: 'announce.traveller.offered', traveller: 78 },
    ];
    const saved = JSON.parse(JSON.stringify(toSaved(ui, lines))) as Record<string, unknown>;
    Object.assign(saved, {
      persons: { begun: true, of: { [leif]: { came: ['guest', day - 60, 'thane'], deeds: [] }, [frida]: { came: ['traveller', day - 30], deeds: [] }, [katla]: { came: ['guest', day - 90, 'kin', 4], deeds: [] } }, dead: {} },
      voices: { told: { 'announce.guest.came.mother': ['1', 'took0'], 'ui.guest.wants.mother': ['1'], 'announce.traveller.offered': ['2'], 'announce.lingerer_seen': ['1'] }, last: { 'guest.mother': 'bones', 'guest.thane': 'well', traveller: 'home', names: '3' } },
    });
    const back = defaultUiState(0);
    const log = fromSaved(back, saved as never);
    expect(log.map((l) => lineText(l, strings))).toEqual(lines.map((l) => `! ${l.text}`));
    for (const l of log) expect(Object.keys(l).filter((k) => k === 'guest' || k === 'traveller'), l.text).toEqual([]);
    const words = lastWords(log, strings);
    expect(words).toHaveLength(2);
    for (const text of [...words, ...log.map((l) => l.text)]) expect(text).not.toMatch(/announce\.|ui\./);
    expect(back.voices).toEqual({ told: { 'announce.lingerer_seen': ['1'] }, last: { names: '3' } });

    const memory = readPersons(saved['persons']);
    for (const id of ids) expect(memory.of[id]?.came?.[0], String(id)).toBe('known');
    expect(readPersons(undefined)).toEqual(freshPersons());
    const env = { readers: w.readers, registry: w.game.registry, strings };
    new Persons(w.game.registry, () => memory).attach(w.readers);
    const morale = w.readers.of<MoraleReader>('15');
    for (const id of ids) {
      expect(personLines(env, id).at(-1), String(id)).toMatch(/^Came to the hall /);
      for (const text of personLines(env, id)) expect(text, text).not.toMatch(/guest|snow|table|ui\.|\{/);
      expect(morale.thoughts(id).filter((t) => THEIRS.test(t.id))).toEqual([]);
    }
  });
});
