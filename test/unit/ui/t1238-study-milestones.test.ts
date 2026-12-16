/**
 * T-1238 (24 § The legend record; `ui-keymap-and-screens.md` § Milestones; 12 § Studies): the two
 * study milestones. `m_study`, "The hall first worked out a craft.", on the fortress's first
 * `StudyCompleted`; `m_benches`, "The hall knew every workshop.", once every workshop type is known,
 * by a study done or a workshop brought. A fortress that knows everything earns neither.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { composeLegend } from '@app/legend';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { LegendReader } from '@systems/legend';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import { legendLines } from '@ui/screens/legend';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const studies = registry.table<StudyRow>('studies');
const workshopStudies = studies.ids().map((id) => studies.byId(id) as StudyRow).filter((row) => row.workshop !== undefined);

/** A flat world with a mason's workshop, a crafter and stone; studying unless `studies` is false. */
function setup(seed: string, opts: { studies?: boolean } = {}): { w: TestWorld; mason: EntityId; dwarf: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  if (opts.studies !== false) w.studies();
  const mason = w.build('mason', w.index(15, 15, z));
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Urist' });
  w.setLabor(dwarf, 'masonry');
  w.setLabor(dwarf, 'crafts');
  w.spawnItem('raw_stone', 'granite', w.index(22, 22, z), 6);
  w.step(1);
  return { w, mason, dwarf };
}

const ids = (w: TestWorld): string[] => w.game.world.fortress.milestones.map((m) => m.id);
const workshops = (w: TestWorld): WorkshopsReader => w.readers.of<WorkshopsReader>('12');

/** Every workshop study done at once, as setup does it (no events), but the one opening `except`. */
function knowAllBut(w: TestWorld, except: string): void {
  for (const row of workshopStudies) if (row.workshop !== except) w.completeStudy(row.id);
}

/** The craftsdwarf's study ordered at the mason's and run to its end. */
function workOutCraftdwarf(w: TestWorld, mason: EntityId): number {
  expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { studyId: 'ws_craftdwarf', priority: 4 } })).toMatchObject({ ok: true });
  w.until((world) => world.events('StudyCompleted').length > 0, 20_000);
  return w.tick;
}

describe('T-1238 the study milestones', () => {
  it('the first study done gives m_study, dated then, and the record reads "The hall first worked out a craft."', () => {
    const { w, mason } = setup('t1238-first-study');
    expect(ids(w)).not.toContain('m_study');
    workOutCraftdwarf(w, mason);
    const done = w.events('StudyCompleted')[0] as GameEvent;
    expect(done['studyId']).toBe('ws_craftdwarf');
    const entry = w.game.world.fortress.milestones.find((m) => m.id === 'm_study');
    expect(entry).toBeDefined();
    // The hall still lacks most workshops: no m_benches.
    expect(ids(w)).not.toContain('m_benches');
    const record = composeLegend(w.game, null, registry, w.readers.of<LegendReader>('24'), [], { kind: 'retired' });
    expect(record.milestones.find((m) => m.id === 'm_study')?.text).toBe('The hall first worked out a craft.');
    expect(legendLines(record, strings).some((line) => line.includes('The hall first worked out a craft.'))).toBe(true);
    // Once: a second study done adds none.
    w.completeStudy('mason_fittings');
    w.game.world.emit({ type: 'StudyCompleted', studyId: 'mason_fittings', workshopId: mason, dwarfId: 0, opens: 'recipes', workshopType: 'mason' });
    w.step(1);
    expect(ids(w).filter((id) => id === 'm_study')).toHaveLength(1);
  });

  it('the study that makes the last workshop known gives m_study and m_benches together', () => {
    const { w, mason } = setup('t1238-last-by-study');
    knowAllBut(w, 'craftdwarf');
    expect(workshops(w).knowsWorkshop('craftdwarf')).toBe(false);
    workOutCraftdwarf(w, mason);
    const study = w.game.world.fortress.milestones.find((m) => m.id === 'm_study');
    const benches = w.game.world.fortress.milestones.find((m) => m.id === 'm_benches');
    expect(benches).toBeDefined();
    expect(benches?.tick).toBe(study?.tick);
    const record = composeLegend(w.game, null, registry, w.readers.of<LegendReader>('24'), [], { kind: 'retired' });
    expect(record.milestones.find((m) => m.id === 'm_benches')?.text).toBe('The hall knew every workshop.');
  });

  it('a dwarf who brings the last workshop gives m_benches, and no m_study', () => {
    const { w } = setup('t1238-last-brought');
    knowAllBut(w, 'mechanic');
    // A workshop brought while one is still unknown gives nothing.
    const smith = w.spawnDwarf({ skills: { weaving: 4 } });
    w.game.world.emit({ type: 'WorkshopBrought', workshopType: 'loom', dwarfId: smith, skill: 'weaving' });
    w.step(1);
    expect(ids(w)).not.toContain('m_benches');
    const mechanic = w.spawnDwarf({ skills: { mechanics: 4 } });
    w.setSkill(mechanic, 'mechanics', 5);
    w.game.world.emit({ type: 'SkillLevelUp', id: mechanic, skill: 'mechanics', level: 5 });
    w.step(2);
    expect(w.events('WorkshopBrought').map((e) => e['workshopType'])).toContain('mechanic');
    expect(ids(w)).toContain('m_benches');
    expect(ids(w)).not.toContain('m_study');
  });

  it('a fortress that knows everything earns neither', () => {
    const { w, mason, dwarf } = setup('t1238-knows-all', { studies: false });
    expect(workshops(w).studying()).toBe(false);
    // Every workshop type is known here; a study done or a workshop brought still awards nothing.
    w.game.world.emit({ type: 'StudyCompleted', studyId: 'ws_craftdwarf', workshopId: mason, dwarfId: dwarf, opens: 'workshop', workshopType: 'craftdwarf' });
    w.game.world.emit({ type: 'WorkshopBrought', workshopType: 'mechanic', dwarfId: dwarf, skill: 'mechanics' });
    w.step(2);
    expect(ids(w)).not.toContain('m_study');
    expect(ids(w)).not.toContain('m_benches');
  });
});
