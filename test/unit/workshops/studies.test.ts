/**
 * Four Benches (`12-workshops-and-professions.md` § Studies; `workshops-and-recipes.md` § Studies):
 * the studies table, what a fortress knows, ordering a study, its trials, the level-5 rule, saves.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { contentRegistry, loadContent } from '@content/loader';
import { C } from '@core/components';
import { EMBARK_SKILL_MAX_PER_SKILL } from '@core/constants';
import type { EntityId } from '@core/types';
import { COVERAGE_SKILL } from '@systems/immigration/constants';
import type { WorkshopsReader, StudyRow } from '@systems/workshops';
import * as constants from '@systems/workshops/constants';
import { whimFacts, whimPossible, whimRows } from '@systems/dwarves/whims';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import type { GameEvent } from '@core/events';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { tuningConstants } from '../system-constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const studies = registry.table<StudyRow>('studies');
const rows = studies.ids().map((id) => studies.byId(id) as StudyRow);
const recipes = registry.table<{ id: string; workshop: string }>('recipes');
const Z = 32;

function world(seed: string, on = true): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  if (on) w.studies();
  return w;
}

/** A workshop built at once, with its workshop record (given the tick after it is built). */
function built(w: TestWorld, type: string, at: number): EntityId {
  const id = w.build(type, at);
  w.step(1);
  return id;
}

function reader(w: TestWorld): WorkshopsReader {
  return w.readers.of<WorkshopsReader>('12');
}

function place(w: TestWorld, type: string, x: number): { ok: boolean } {
  return w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: type, origin: w.index(x, 10, Z), orientation: 0, materialChoice: 0 });
}

function order(w: TestWorld, workshopId: EntityId, order: Record<string, unknown>): { ok: boolean; reason?: string } {
  return w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId, order }) as { ok: boolean; reason?: string };
}

describe('Four Benches: the studies table', () => {
  it('opens 18 workshops from the four starting ones and 173 of the 279 recipes in 48 studies', () => {
    const workshopStudies = rows.filter((row) => row.workshop !== undefined);
    const recipeStudies = rows.filter((row) => row.recipes !== undefined);
    expect(rows).toHaveLength(66);
    expect(workshopStudies).toHaveLength(18);
    expect(recipeStudies).toHaveLength(48);
    const hosts = new Map<string, number>();
    for (const row of workshopStudies) hosts.set(row.at, (hosts.get(row.at) ?? 0) + 1);
    expect(Object.fromEntries(hosts)).toEqual({ carpenter: 4, mason: 7, kitchen: 6, still: 1 });
    // The kitchen opens the butcher's and the kennel; the mason's the craftsdwarf's; the carpenter's the wood furnace.
    const host = (workshop: string): string | undefined => workshopStudies.find((row) => row.workshop === workshop)?.at;
    expect([host('butcher'), host('kennel'), host('craftdwarf'), host('wood_furnace')]).toEqual(['kitchen', 'kitchen', 'mason', 'carpenter']);
    const studied = recipeStudies.flatMap((row) => row.recipes ?? []);
    expect(new Set(studied).size).toBe(studied.length);
    expect(studied).toHaveLength(173);
    expect(recipes.size - studied.length).toBe(106);
    for (const row of recipeStudies) for (const id of row.recipes ?? []) expect(recipes.byId(id)?.workshop, id).toBe(row.at);
    // Five are never brought: the bowyer, the farmer's workshop, the smokehouse, the laboratory, the runeforge.
    expect(workshopStudies.filter((row) => row.broughtBy === undefined).map((row) => row.workshop).sort())
      .toEqual(['alchemist', 'bowyer', 'farmers_workshop', 'runeforge', 'smokehouse']);
    expect([60, 30, 100, 150].every((size) => rows.some((row) => row.size === size))).toBe(true);
    expect(rows.every((row) => [30, 60, 100, 150].includes(row.size))).toBe(true);
  });

  it('refuses a study that breaks the flat tree, names a recipe twice or of another workshop, or opens both', () => {
    const table = loadContent().table<StudyRow>('studies');
    const all = table.ids().map((id) => ({ ...(table.byId(id) as StudyRow) }));
    const swap = (id: string, patch: Partial<StudyRow>): unknown[] => all.map((row) => (row.id === id ? { ...row, ...patch } : row));
    const fails = (studiesRows: unknown[], pattern: RegExp): void => {
      expect(() => loadContent({ overrides: { studies: studiesRows } })).toThrow(pattern);
    };
    fails(swap('ws_loom', { at: 'craftdwarf' }), /a workshop study is done at a workshop no study opens/);
    fails(swap('carp_fittings', { recipes: ['make_hatch_wood', 'make_table_stone'] }), /"make_table_stone" is not made at carpenter/);
    fails(swap('carp_animals', { recipes: ['make_cage_wood', 'make_hatch_wood'] }), /"make_hatch_wood" is opened by carp_fittings too/);
    fails(swap('ws_kiln', { recipes: ['make_bed'] }), /never both/);
    fails(swap('kit_feast', { after: 'carp_fittings' }), /after names a recipe study at the same workshop/);
    fails(swap('carp_fittings', { broughtBy: ['carpentry'] }), /only a workshop study names bringing crafts/);
  });

  it('keeps its constants with the spec, and the bringing level is the embark cap and the migrants\' cover', () => {
    const doc = new Map(tuningConstants('02-systems/12-workshops-and-professions.md').map((row) => [row.name, row.value]));
    for (const name of ['STUDY_POINTS_BASE', 'STUDY_POINTS_PER_LEVEL', 'STUDY_TRIAL_TICKS', 'STUDY_TRIAL_XP', 'CRAFT_KNOWN_LEVEL'] as const) {
      expect(doc.get(name), name).toBe(constants[name]);
    }
    expect(constants.CRAFT_KNOWN_LEVEL).toBe(EMBARK_SKILL_MAX_PER_SKILL);
    expect(constants.CRAFT_KNOWN_LEVEL).toBe(COVERAGE_SKILL);
    // The switch for new games is the spec's tuning row, `on` or `off`.
    const spec = readFileSync(fileURLToPath(new URL('../../../docs/02-systems/12-workshops-and-professions.md', import.meta.url)), 'utf8');
    expect(/\| `STUDIES_AT_EMBARK` \| (on|off) \|/.exec(spec)?.[1]).toBe(constants.STUDIES_AT_EMBARK ? 'on' : 'off');
  });
});

describe('Four Benches: what a fortress knows', () => {
  it('knows everything with no study state, and saves none', () => {
    const w = world('benches-none', false);
    const r = reader(w);
    expect(r.studying()).toBe(false);
    for (const row of rows) {
      if (row.workshop !== undefined) expect(r.knowsWorkshop(row.workshop)).toBe(true);
      for (const id of row.recipes ?? []) expect(r.knowsRecipe(id)).toBe(true);
    }
    expect(place(w, 'forge', 10).ok).toBe(true);
    expect('studies' in w.workshops.serialize()).toBe(false);
    const loaded = roundTrip(w.game).game;
    expect(loaded.world.readers.of<WorkshopsReader>('12').studying()).toBe(false);
  });

  it('no bed waits on a study: a new hall processes flax into fiber at the kitchen (T-1229)', () => {
    const w = world('benches-flax');
    const kitchen = built(w, 'kitchen', w.index(10, 10, Z));
    for (const [id, at] of [['process_flax', 'kitchen'], ['process_sporecloth', 'kitchen'], ['make_bed_straw', 'carpenter']] as const) {
      expect(recipes.byId(id)?.workshop, id).toBe(at);
      expect(reader(w).knowsRecipe(id), id).toBe(true);
    }
    expect(order(w, kitchen, { recipeId: 'process_flax', mode: 'once', remaining: 1 })).toEqual({ ok: true });
  });

  it('a new hall knows the four starting workshops and refuses the rest, a magma variant with its base', () => {
    const w = world('benches-four');
    const r = reader(w);
    expect(r.studying()).toBe(true);
    for (const type of ['carpenter', 'mason', 'kitchen', 'still']) expect(r.knowsWorkshop(type), type).toBe(true);
    for (const row of rows.filter((s) => s.workshop !== undefined)) expect(r.knowsWorkshop(row.workshop as string), row.workshop).toBe(false);
    expect(r.knowsWorkshop('magma_forge')).toBe(false);
    expect(place(w, 'mason', 10).ok).toBe(true);
    expect(place(w, 'smelter', 20)).toEqual({ ok: false, reason: 'not_known' });
    expect(r.knowsRecipe('make_stone_block')).toBe(true);
    expect(r.knowsRecipe('make_statue')).toBe(false);
    w.completeStudy('ws_forge');
    expect(r.knowsWorkshop('forge')).toBe(true);
    expect(r.knowsWorkshop('magma_forge')).toBe(true);
    expect(r.studiesAt('magma_forge')).toEqual(rows.filter((s) => s.at === 'forge').map((s) => s.id));
  });

  it('an order of a recipe not worked out is refused, and a study opens exactly its recipes', () => {
    const w = world('benches-recipe');
    const mason = built(w, 'mason', w.index(10, 10, Z));
    expect(order(w, mason, { recipeId: 'make_statue' })).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(order(w, mason, { recipeId: 'make_stone_block' })).toEqual({ ok: true });
    // A trial is ordered by its study, never by its trial recipe.
    expect(order(w, mason, { recipeId: 'study:mason_statuary' }).ok).toBe(false);
    w.completeStudy('mason_statuary');
    expect(order(w, mason, { recipeId: 'make_statue' })).toEqual({ ok: true });
    expect(reader(w).knowsRecipe('make_hatch_stone')).toBe(false);
  });

  it('orders a study once, at its own workshop or globally, after its first study, and never when all is known', () => {
    const w = world('benches-order');
    const kitchen = built(w, 'kitchen', w.index(10, 10, Z));
    const mason = built(w, 'mason', w.index(20, 10, Z));
    expect(order(w, kitchen, { studyId: 'kit_feast' }).ok).toBe(false);
    expect(order(w, mason, { studyId: 'kit_fine' }).ok).toBe(false);
    expect(order(w, kitchen, { studyId: 'kit_fine' })).toEqual({ ok: true });
    expect(order(w, 0, { studyId: 'kit_fine' }).ok).toBe(false);
    expect(order(w, 0, { studyId: 'ws_butcher' })).toEqual({ ok: true });
    expect(reader(w).study('kit_fine')).toEqual({ points: 0, size: 60, done: false, orderedAt: kitchen });
    expect(reader(w).study('ws_butcher')?.orderedAt).toBe(0);
    expect(reader(w).ordersOf(kitchen)[0]).toMatchObject({ remaining: 1, mode: 'once' });
    // A study order changes its priority only.
    expect(w.game.world.applyCommand({ type: 'EditWorkOrder', workshopId: kitchen, index: 0, patch: { priority: 7 } })).toEqual({ ok: true });
    expect(reader(w).ordersOf(kitchen)[0]?.priority).toBe(7);
    expect(w.game.world.applyCommand({ type: 'EditWorkOrder', workshopId: kitchen, index: 0, patch: { recipeId: 'cook_easy_meal' } }).ok).toBe(false);
    // T-1229: a game saved with study orders standing (a workshop's and a global one) loads with them.
    const loaded = roundTrip(w.game).game.world.readers.of<WorkshopsReader>('12');
    expect(loaded.study('kit_fine')).toEqual({ points: 0, size: 60, done: false, orderedAt: kitchen });
    expect(loaded.study('ws_butcher')?.orderedAt).toBe(0);
    const all = world('benches-order-all', false);
    const k2 = built(all, 'kitchen', all.index(10, 10, Z));
    expect(order(all, k2, { studyId: 'kit_fine' }).ok).toBe(false);
  });
});

describe('Four Benches: trials', () => {
  it('three trials of stone at a mason\'s by an unskilled dwarf work out the craftsdwarf\'s; the order goes, the stones are gone', () => {
    const w = world('benches-trials');
    const mason = built(w, 'mason', w.index(10, 10, Z));
    const dwarf = w.spawnDwarf({ at: w.index(14, 14, Z) });
    w.spawnItem('raw_stone', 'granite', w.index(15, 14, Z), 3);
    w.spawnItem('raw_stone', 'granite', w.index(16, 14, Z), 2);
    expect(place(w, 'craftdwarf', 30).ok).toBe(false);
    expect(reader(w).trialsLeft('ws_craftdwarf', dwarf)).toBe(3);
    expect(order(w, mason, { studyId: 'ws_craftdwarf' })).toEqual({ ok: true });
    w.until(() => w.events('StudyCompleted').length > 0, 6000);
    const advanced = w.events('StudyAdvanced');
    expect(advanced.map((e) => e['added'])).toEqual([10, 10, 10]);
    expect(advanced.map((e) => e['points'])).toEqual([10, 20, 30]);
    expect(w.events('StudyCompleted')[0]).toMatchObject({ studyId: 'ws_craftdwarf', workshopId: mason, dwarfId: dwarf, opens: 'workshop', workshopType: 'craftdwarf' });
    expect(reader(w).knowsWorkshop('craftdwarf')).toBe(true);
    expect(reader(w).study('ws_craftdwarf')).toMatchObject({ done: true, orderedAt: null });
    expect(reader(w).ordersOf(mason)).toHaveLength(0);
    expect(w.readers.of<ItemsReader>('13').countAvailable({ type: registry.table('items').index('raw_stone') })).toBe(2);
    expect(place(w, 'craftdwarf', 30).ok).toBe(true);
    // The dwarf of the last trial is glad of it, and has learnt some crafting.
    w.step(2);
    expect(w.readers.of<MoraleReader>('15').thoughts(dwarf).some((t) => t.id === 'worked_out_craft')).toBe(true);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const name = w.game.world.entities.get(dwarf, C.Creature)?.name ?? '';
    // T-1662: this hall has the stone for one and no wood.
    expect(log.announce(w.events('StudyCompleted')[0] as GameEvent, w.readers, w.tick)?.line.text)
      .toBe(`${name} has worked out the craftsdwarf's workshop at the mason's workshop. The hall can build one once it has a log.`);
    expect(w.game.world.entities.get(dwarf, C.Skills)?.xp[registry.table('skills').index('crafting')]).toBeGreaterThan(0);
    // The study state survives a save.
    const loaded = roundTrip(w.game).game.world.readers.of<WorkshopsReader>('12');
    expect(loaded.knowsWorkshop('craftdwarf')).toBe(true);
    expect(loaded.knowsWorkshop('kiln')).toBe(false);
  });

  it('a skilled dwarf needs fewer trials, and the points belong to the hall', () => {
    const w = world('benches-skill');
    const mason = built(w, 'mason', w.index(10, 10, Z));
    const mechanic = w.spawnDwarf({ at: w.index(14, 14, Z), skills: { mechanics: 3 } });
    expect(reader(w).trialsLeft('ws_mechanic', mechanic)).toBe(4);
    const novice = w.spawnDwarf({ at: w.index(15, 14, Z) });
    expect(reader(w).trialsLeft('ws_mechanic', novice)).toBe(6);
    w.spawnItem('raw_stone', 'granite', w.index(16, 14, Z), 1);
    expect(order(w, mason, { studyId: 'ws_mechanic' })).toEqual({ ok: true });
    w.until(() => w.events('StudyAdvanced').length > 0, 3000);
    expect(w.events('StudyAdvanced')[0]).toMatchObject({ added: 16, points: 16 });
    // The order removed, the workshop taken apart and the worker dead: the points stay.
    w.game.world.applyCommand({ type: 'RemoveWorkOrder', workshopId: mason, index: 0 });
    w.game.world.applyCommand({ type: 'DeconstructBuilding', id: mason });
    w.game.world.emit({ type: 'CreatureDied', id: mechanic, cause: 'test', killerId: 0 });
    w.step(5);
    expect(w.studyPoints('ws_mechanic')).toBe(16);
    expect(reader(w).study('ws_mechanic')).toMatchObject({ points: 16, done: false, orderedAt: null });
  });
});

describe('Four Benches: a dwarf who knows the craft brings the workshop', () => {
  it('a dwarf at level 5 brings it when the study state begins; below 5 brings nothing', () => {
    const w = world('benches-bring', false);
    w.spawnDwarf({ skills: { mechanics: 5, masonry: 5 } });
    w.spawnDwarf({ skills: { weaving: 4 } });
    w.studies();
    w.step(1);
    expect(reader(w).knowsWorkshop('mechanic')).toBe(true);
    expect(reader(w).knowsWorkshop('loom')).toBe(false);
    expect(w.events('WorkshopBrought').map((e) => [e['workshopType'], e['skill']])).toEqual([['mechanic', 'mechanics']]);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const line = log.announce(w.events('WorkshopBrought')[0] as GameEvent, w.readers, w.tick)?.line.text ?? '';
    expect(line).toMatch(/ knows mechanics\. The hall can now build a mechanic's workshop\.$/);
    // Smelting brings both furnaces; any smithing craft the forge.
    expect(reader(w).bringsOf('smelting', 5)).toEqual(['wood_furnace', 'smelter']);
    expect(reader(w).bringsOf('armorsmithing', 7)).toEqual(['forge']);
    expect(reader(w).bringsOf('smelting', 4)).toEqual([]);
    expect(reader(w).bringsOf('carpentry', 9)).toEqual([]);
  });

  it('a migrant at 6 brings the loom on arrival, once, and the loom\'s study in progress is removed', () => {
    const w = world('benches-migrant');
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    expect(order(w, carpenter, { studyId: 'ws_loom' })).toEqual({ ok: true });
    const weaver = w.spawnDwarf({ skills: { weaving: 6 } });
    w.game.world.emit({ type: 'ImmigrantsArrived', ids: [weaver], count: 1, children: 0, guaranteed: false });
    w.step(1);
    expect(reader(w).knowsWorkshop('loom')).toBe(true);
    expect(reader(w).ordersOf(carpenter)).toHaveLength(0);
    expect(reader(w).study('ws_loom')).toMatchObject({ done: true, orderedAt: null });
    expect(order(w, carpenter, { studyId: 'ws_loom' }).ok).toBe(false);
    w.game.world.emit({ type: 'ImmigrantsArrived', ids: [weaver], count: 1, children: 0, guaranteed: false });
    w.step(1);
    expect(w.events('WorkshopBrought')).toHaveLength(1);
  });

  it('a level gained brings it, and stays known when the dwarf dies', () => {
    const w = world('benches-levelup');
    const butcher = w.spawnDwarf({ skills: { butchery: 4 } });
    w.setSkill(butcher, 'butchery', 5);
    w.game.world.emit({ type: 'SkillLevelUp', id: butcher, skill: 'butchery', level: 5 });
    w.step(1);
    expect(reader(w).knowsWorkshop('butcher')).toBe(true);
    w.game.world.emit({ type: 'CreatureDied', id: butcher, cause: 'test', killerId: 0 });
    w.step(2);
    expect(reader(w).knowsWorkshop('butcher')).toBe(true);
  });
});

describe('Four Benches: the Thane wishes among known recipes', () => {
  it('a statue in the hall is no whim while the statuary is not worked out', () => {
    const w = world('benches-whim');
    w.build('mason', w.index(10, 10, Z));
    w.spawnItem('raw_stone', 'granite', w.index(14, 14, Z), 5);
    const thane = w.spawnDwarf({ at: w.index(14, 15, Z) });
    w.step(1);
    const row = whimRows(registry).find((r) => r.id === 'whim_statue_hall');
    expect(row).toBeDefined();
    const facts = whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities);
    expect(whimPossible(w.game.world.readers, registry, row as NonNullable<typeof row>, facts, thane)).toBe(false);
    w.completeStudy('mason_statuary');
    expect(whimPossible(w.game.world.readers, registry, row as NonNullable<typeof row>, facts, thane)).toBe(true);
  });
});
