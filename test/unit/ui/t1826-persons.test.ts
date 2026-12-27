/**
 * T-1826: the card of a dwarf tells what the hall knows of it (24 § Inspection, What the hall tells of him); so do its
 * epitaph (14 § Burial, The remembered) and the Night of Names; and the harvest's tales end differently each year.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { BuildingsReader, Remembered } from '@systems/buildings';
import type { HallMoment } from '@systems/legend';
import { PERSON_DEEDS } from '@ui/constants';
import { AnnouncementLog } from '@ui/announcements';
import { epitaph } from '@ui/epitaph';
import { harvestParams } from '@ui/harvest-lines';
import { calledDead, freshPersons, lastSentences, personLines, Persons, readPersons } from '@ui/persons';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { freshVoices, Voices } from '@ui/voices';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const event = (fields: Record<string, unknown>): GameEvent => fields as unknown as GameEvent;
const Z = FLAT_TEST_SURFACE_Z;
const TICKS_PER_SEASON = DAYS_PER_SEASON * TICKS_PER_DAY;

function hall(seed: string, names: readonly string[], startTick = 2 * TICKS_PER_YEAR + 5) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  const ids = names.map((name, k) => {
    const id = w.spawnDwarf({ at: w.index(10 + k, 10, Z), name });
    w.game.world.entities.get(id, C.Creature)!.name = name;
    return id;
  });
  w.step(1);
  let memory = freshPersons();
  const persons = new Persons(w.game.registry, () => memory, () => ids.slice(0, 2));
  persons.attach(w.readers);
  const env = { readers: w.readers, registry: w.game.registry, strings };
  const lines = (id: EntityId): string[] => personLines(env, id);
  const tell = (...events: Record<string, unknown>[]): string | null => persons.onEvents(events.map(event), w.readers);
  return { w, ids, env, persons, lines, tell, memory: () => memory, load: (m: unknown) => { memory = readPersons(m); } };
}

const creature = (w: TestWorld, id: string): number => w.game.registry.table('creatures').index(id);

describe('the card', () => {
  it('tells the weightiest of what he did, the newest first, and last how he came', () => {
    const { ids: [leif = 0, frida = 0, katla = 0], lines, tell, w } = hall('t1826-card', ['Leif', 'Frida', 'Katla']);
    expect(lines(leif)).toEqual(['Came with the first wagon.']);
    expect(lines(katla)).toEqual([]);
    tell({ type: 'ImmigrantsArrived', ids: [katla], count: 1, children: 0, guaranteed: false, guest: 'thane' });
    expect(lines(katla)).toEqual(['Was found under the table this spring, after the guests had gone home, and stayed.']);

    tell({ type: 'JobCompleted', jobId: 1, jobType: 'bury', workerId: frida, target: 90 }, { type: 'Buried', dwarfId: 8, name: 'Dagr', coffinId: 90, tombTier: 'none' });
    expect(lines(frida)[0]).toBe('Carried Dagr to the grave this spring.');
    tell({ type: 'Buried', dwarfId: 9, name: 'Orm', coffinId: 91, tombTier: 'none' }, { type: 'JobCompleted', jobId: 2, jobType: 'bury', workerId: frida, target: 91 });
    expect(lines(frida)[0]).toBe('Carried Dagr to the grave, and Orm after.');

    w.game.world.calendar.setTick(w.tick + TICKS_PER_SEASON);
    const kill = (id: EntityId, victim: string): Record<string, unknown> => ({ type: 'KillRecorded', killerId: id, victimId: 5, hostile: true, hunted: false, killerName: 'x', killerSpecies: 1, victimName: victim, victimSpecies: creature(w, victim) });
    tell(kill(leif, 'giant_cave_spider'));
    expect(lines(leif)).toEqual(['Slew a giant cave spider this summer.', 'Came with the first wagon.']);
    tell(kill(leif, 'wolf'), { type: 'TitleAssigned', dwarfId: leif, title: 'thane', previousId: 0 }, { type: 'Sat', id: leif, roomTier: 0, wake: 'Dagr' }, { type: 'DwarfBecameAdult', id: leif },
      { type: 'TreatmentDone', patientId: frida, medicId: leif, kind: 'stop_bleeding' }, { type: 'Fell', id: leif, levels: 3, landedOn: 0 });
    const told = lines(leif);
    // Five lines, how he came among them: the wake and the fall are the least of it.
    expect(told).toHaveLength(5);
    expect(told).toContain('Has slain 2 enemies, a giant cave spider among them.');
    expect(told).toContain('Was made Thane this summer, and is no longer.');
    expect(told).toContain('Stopped the bleeding of Frida this summer.');
    expect(told.at(-1)).toBe('Came with the first wagon.');
    expect(told.join(' ')).not.toMatch(/wake|Fell/);
  });

  it('who has him for a pet; no more is kept of anybody than a few words, and the save gives them back', () => {
    const { ids: [leif = 0], lines, tell, w, memory, load } = hall('t1826-save', ['Leif', 'Frida']);
    const cat = w.spawnCreature('cat', w.index(20, 20, Z), 'fortress');
    const entities = w.game.world.entities;
    entities.add(leif, C.Relationships, { ...entities.get(leif, C.Relationships)!, pets: [cat] });
    expect(lines(leif)[0]).toMatch(/has (him|her)\. S?[Hh]e was not asked\.$/);
    for (let k = 0; k < 4 * PERSON_DEEDS; k += 1) tell({ type: 'VeinFound', material: 'x', tile: 1, finderId: leif }, { type: 'CaptiveReturned', dwarfId: leif, place: `p${k}`, how: 'walked', days: k });
    expect(memory().of[leif]?.deeds).toHaveLength(PERSON_DEEDS);
    const before = lines(leif);
    const ui = defaultUiState(0);
    expect(toSaved(ui, []).persons).toBeUndefined();
    ui.persons = memory();
    const back = defaultUiState(0);
    fromSaved(back, JSON.parse(JSON.stringify(toSaved(ui, []))));
    expect(back.persons).toEqual(memory());
    load(JSON.parse(JSON.stringify(memory())));
    expect(lines(leif)).toEqual(before);
    expect(readPersons({ of: { 1: { deeds: [['nonsense', 2], 7] } }, dead: { 2: 5 } })).toEqual({ of: { 1: { deeds: [] } }, dead: { 2: {} }, begun: false });
  });

  it('in a hall older than this memory it tells what the hall\'s moments know, and no more: its tallies count game too', () => {
    const w = new TestWorld({ seed: 't1826-old', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR + 5 });
    const [leif, late] = ['Leif', 'Late'].map((name, k) => { const id = w.spawnDwarf({ at: w.index(10 + k, 10, Z), name }); w.game.world.entities.get(id, C.Creature)!.name = name; return id; }) as [EntityId, EntityId];
    w.step(1);
    const legend = w.game.world.scheduler.byId('24') as unknown as { journal: HallMoment[]; came: Map<EntityId, number>; killCounts: Map<string, unknown> };
    legend.journal = [{ k: 'kill', t: 10, who: 'Leif', what: 'wolf' }, { k: 'names', t: TICKS_PER_DAY, who: 'Late', n: 14 }];
    legend.killCounts.set('Leif', { name: 'Leif', count: 3 });
    legend.came.set(late, TICKS_PER_SEASON);
    const memory = freshPersons();
    new Persons(w.game.registry, () => memory, () => [leif]).attach(w.readers);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(personLines(env, leif)).toEqual(['Slew a wolf in the spring of Year 1.', 'Came with the first wagon.']);
    expect(personLines(env, late)).toEqual(['Read the names on the Night of Names in the spring of Year 1.', 'Came to the hall in the summer of Year 1.']);
  });
});

describe('the dead', () => {
  const grave = (dwarfId: number, name: string, trait: string, profession = 'Recruit'): Remembered => ({ dwarfId, name, coffinId: dwarfId, buildingId: dwarfId, tick: 5, facts: { tick: 5, cause: 'bled_out', trait, profession } });

  it('lie under what they were in life, Thane and craft, and no last sentence comes twice; the last of the first has its own', () => {
    const { w, ids: [dagr = 0, unn = 0], tell, env, persons } = hall('t1826-dead', ['Dagr', 'Unn', 'Frida']);
    const entities = w.game.world.entities;
    const level = entities.get(dagr, C.Skills)!.level.slice();
    level[w.game.registry.table('skills').index('cooking')] = 3;
    level[w.game.registry.table('skills').index('axe')] = 9;
    entities.add(dagr, C.Skills, { ...entities.get(dagr, C.Skills)!, level });
    tell({ type: 'TitleAssigned', dwarfId: dagr, title: 'thane', previousId: 0 });
    const died = (id: EntityId, name: string): Record<string, unknown> => ({ type: 'CreatureDied', id, name, species: creature(w, 'dwarf'), faction: 'fortress', cause: 'bled_out' });
    const list = w.readers.of<{ list(): EntityId[] }>('10');
    expect(tell(died(unn, 'Unn'))).toBeNull();
    const was = list.list.bind(list);
    list.list = () => was().filter((id) => id !== unn);
    expect(tell(died(dagr, 'Dagr'))).toBe('Dagr');
    list.list = was;
    expect(persons.dead(dagr)).toMatchObject({ craft: 'Cook', thane: true, last: true });

    const graves = [grave(dagr, 'Dagr', 'brave'), ...Array.from({ length: 5 }, (_, k) => grave(900 + k, `Other ${k}`, 'brave', 'Mason'))];
    const last = lastSentences(env, graves);
    expect(epitaph(strings, w.game.registry, graves[0] as Remembered, w.readers, last.get(dagr))).toBe('Dagr. Cook and Thane. Bled to death, Year 1. The last of the first seven.');
    expect(new Set(last.values()).size).toBe(last.size);
    expect(last.size).toBe(4);
    // A recruit of whom no more is known is no recruit for all time.
    expect(epitaph(strings, w.game.registry, grave(950, 'Rurik', 'tidy'))).toBe('Rurik. Bled to death, Year 1. Kept a clean bench.');
    const b = w.readers.of<BuildingsReader>('14') as { remembered(): readonly Remembered[] };
    b.remembered = () => graves;
    expect(calledDead(env, 'Dagr')).toBe('Dagr the cook and Thane');
    expect(calledDead(env, 'Other 1')).toBe('Other 1 the mason');
    expect(calledDead(env, 'Nobody')).toBe('Nobody');
    const log = new AnnouncementLog(strings, w.game.registry, defaultUiState(0));
    log.register(w.game.world.registrations.announcements);
    const read = (): string | undefined => log.announce(event({ type: 'NamesRead', readerId: 0, count: 6, names: ['Other 1', 'Dagr'] }), w.readers, w.tick)?.line.text;
    expect(read()).toMatch(/Other 1 the mason, Dagr the cook and Thane.*With Dagr the first seven are all gone\.$/);
    expect(read()).not.toContain('first seven');
  });
});

it('a tale of the harvest ends otherwise four years running, and nobody answers who is not there', () => {
  const { w, ids: [leif = 0], env } = hall('t1826-tale', ['Leif', 'Frida']);
  const memory = freshVoices();
  const voices = new Voices(() => memory);
  const say = (): string => String(harvestParams({ ...env, voice: (key, params) => voices.say(key, strings.get(key), params ?? {}) }, { type: 'HarvestLine', line: 'tale', by: leif, k: 'kill', who: 'Frida', what: 'wolf' })['tale']);
  const told = Array.from({ length: 4 }, say);
  expect(new Set(told).size).toBe(4);
  expect(told[0]).toBe('Leif told how Frida slew a wolf. Frida was not there to correct the size of it, so it was left as it was.');
  const dwarves = w.readers.of<{ feasting(): unknown }>('10');
  dwarves.feasting = () => ({ until: 0, guests: [leif, w.readers.of<{ list(): EntityId[] }>('10').list()[1]] });
  expect(say()).toBe('Leif told how Frida slew a wolf. Frida corrected the size of it, upward.');
});
