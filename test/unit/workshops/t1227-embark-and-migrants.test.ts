/**
 * T-1227, Four Benches step 4 (`12` § Studies; `21` § Composition): the six craft professions that
 * bring their workshops in waves, and bone splints and crutches at the mason's.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { RngStream, seedFor } from '@core/rng';
import { COVERAGE_SKILL, KEY_PROFESSIONS, SECONDARY_MAX } from '@systems/immigration/constants';
import { coverage, planWave } from '@systems/immigration/waves';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import { CRAFT_KNOWN_LEVEL } from '@systems/workshops/constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const studies = registry.table<StudyRow>('studies');
const rows = studies.ids().map((id) => studies.byId(id) as StudyRow);
/** The workshops a skill brings at `CRAFT_KNOWN_LEVEL`, from the studies table. */
const brings = (skill: string): string[] => rows.filter((r) => r.broughtBy?.includes(skill) === true).map((r) => r.workshop as string).sort();

describe('T-1227 the six craft professions of 21 § Composition', () => {
  it('each brings its workshop by its main skill and nothing by its second', () => {
    const six = Object.fromEntries(KEY_PROFESSIONS.slice(12).map((p) => [p.id, [p.primary, p.secondary]]));
    expect(six).toEqual({
      crafter: ['crafting', 'masonry'], potter: ['pottery', 'crafting'], gem_cutter: ['gem_cutting', 'crafting'],
      butcher: ['butchery', 'tanning'], animal_trainer: ['animal_training', 'animal_care'], leatherworker: ['leatherworking', 'tanning'],
    });
    expect(Object.fromEntries(KEY_PROFESSIONS.slice(12).map((p) => [p.id, brings(p.primary)]))).toEqual({
      crafter: ['craftdwarf'], potter: ['kiln'], gem_cutter: ['jeweler'], butcher: ['butcher'], animal_trainer: ['kennel'], leatherworker: ['leatherworks'],
    });
    // A second skill is at most SECONDARY_MAX, never the level that brings a workshop.
    expect(SECONDARY_MAX).toBeLessThan(CRAFT_KNOWN_LEVEL);
    expect(COVERAGE_SKILL).toBe(CRAFT_KNOWN_LEVEL);
    // With the smith, the mechanic and the weaver, nine workshops can come with a migrant.
    expect(KEY_PROFESSIONS.flatMap((p) => brings(p.primary)).sort()).toEqual(
      ['butcher', 'craftdwarf', 'forge', 'jeweler', 'kennel', 'kiln', 'leatherworks', 'loom', 'mechanic']);
  });

  it('a hall that lacks the six crafts draws them, and some of them at a level that brings a workshop', () => {
    const balanced = coverage(registry, [{ mining: 5 }, { mining: 5 }, { woodcutting: 5 }, { masonry: 5 }, { farming: 5 }, { cooking: 5 }, { medicine: 5 }]);
    const drawn = new Map<string, number>();
    let bringing = 0;
    let adults = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const wave = planWave(registry, new RngStream(seedFor(`t1227-${seed}`, '21')), 8, balanced, new Set());
      for (const member of wave) {
        if (member.parentIndex >= 0 || member.profession === '') continue;
        adults += 1;
        drawn.set(member.profession, (drawn.get(member.profession) ?? 0) + 1);
        const p = KEY_PROFESSIONS.find((k) => k.id === member.profession);
        if (p !== undefined && brings(p.primary).length > 0 && (member.record.skills[p.primary] ?? 0) >= CRAFT_KNOWN_LEVEL) bringing += 1;
      }
    }
    for (const id of ['crafter', 'potter', 'gem_cutter', 'butcher', 'animal_trainer', 'leatherworker']) expect(drawn.get(id) ?? 0, id).toBeGreaterThan(0);
    // Nine of the eighteen professions bring a workshop, all uncovered here; half of those drawn are at 5 or more.
    expect(bringing / adults).toBeGreaterThan(0.15);
  });
});

describe('T-1227 bone splints and crutches at the mason\'s', () => {
  it('are open recipes of a starting workshop, so a hall that studies splints a break from its first days', () => {
    const w = new TestWorld({ seed: 't1227-splints', world: 'flat-test', embark: 'none' });
    w.studies();
    const reader = w.readers.of<WorkshopsReader>('12');
    for (const id of ['make_splint_bone', 'make_crutch_bone']) {
      expect(reader.recipe(id), id).toMatchObject({ workshop: 'mason', skill: 'masonry' });
      expect(reader.knowsRecipe(id), id).toBe(true);
    }
    expect(reader.knowsWorkshop('mason')).toBe(true);
    expect(reader.knowsWorkshop('craftdwarf')).toBe(false);
  });
});
