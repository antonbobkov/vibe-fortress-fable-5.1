/**
 * Four Benches step 5 (12 § Studies; `ui-keymap-and-screens.md` §§ Hints, Tutorial; `fortress-screen.md`
 * § Build tool; `panels.md` § Add order): the four study hints, the tutorial's study step and its
 * checks, the status row on a study row, and Add order without quantity, mode and material for a study.
 */
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { WorkshopsReader } from '@systems/workshops';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { readTutorialFacts, tutorialCheck, type TutorialStep } from '@ui/tutorial';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string, opts: { studies?: boolean } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  if (opts.studies !== false) w.studies();
  const mason = w.build('mason', w.index(15, 15, z));
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Urist' });
  w.setLabor(dwarf, 'masonry');
  w.setLabor(dwarf, 'crafts');
  w.spawnItem('raw_stone', 'granite', w.index(22, 22, z), 6);
  w.step(1);
  const layout = computeLayout(80, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string => { const s = surface(80, 60); screen.draw(s); return s.lines().join('\n'); };
  const log = (): string => screen.log.lines.map((line) => line.text).join('\n');
  const reader = (): WorkshopsReader => w.readers.of<WorkshopsReader>('12');
  return { w, screen, draw, log, reader, mason, dwarf };
}

const hint = (id: string): string => strings.get(`hint.${id}`);

describe('T-1228 the study hints', () => {
  it('hint_study shows the first time Build › Workshops lists a workshop not known, and only then', () => {
    const f = setup('t1228-hint-study');
    f.screen.openPanel('build');
    f.screen.build.choose('f');
    f.draw();
    expect(f.screen.ui.hintsShown).not.toContain('hint_study');
    f.screen.build.choose('w');
    f.draw();
    expect(f.screen.ui.hintsShown).toContain('hint_study');
    expect(f.log()).toContain('A workshop the hall does not know is researched at one it has.');
    f.draw();
    expect(f.log().split(hint('hint_study').slice(0, 30)).length).toBe(2);
  });

  it('a fortress that knows everything has no hint_study', () => {
    const f = setup('t1228-hint-study-off', { studies: false });
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    f.draw();
    expect(f.screen.ui.hintsShown).not.toContain('hint_study');
  });

  it('hint_study_done follows the first StudyCompleted\'s line, once', () => {
    const f = setup('t1228-hint-done');
    f.w.submit({ type: 'AddWorkOrder', workshopId: f.mason, order: { studyId: 'ws_craftdwarf', priority: 4 } });
    f.w.until((w) => w.events('StudyCompleted').length > 0, 20_000);
    expect(f.reader().study('ws_craftdwarf')?.done).toBe(true);
    f.screen.onEvents(f.w.events('StudyCompleted'));
    const lines = f.screen.log.lines.map((line) => line.text);
    const at = lines.findIndex((line) => line.includes('Trials go faster'));
    expect(at).toBeGreaterThan(0);
    expect(lines[at - 1]).toContain("has worked out the craftsdwarf's workshop");
    expect(f.screen.ui.hintsShown).toContain('hint_study_done');
    f.screen.onEvents(f.w.events('StudyCompleted'));
    expect(f.screen.log.lines.filter((line) => line.text.includes('Trials go faster'))).toHaveLength(1);
  });

  it('hint_brought follows the first WorkshopBrought', () => {
    const f = setup('t1228-hint-brought');
    const brought = { type: 'WorkshopBrought', workshopType: 'mechanic', dwarfId: f.dwarf, skill: 'mechanics' } as unknown as GameEvent;
    f.screen.onEvents([brought]);
    expect(f.log()).toContain('A dwarf with a workshop\'s craft at level 5 brings that workshop');
    expect(f.screen.ui.hintsShown).toContain('hint_brought');
  });

  it('hint_butcher_unknown: a fresh kill of a butcherable beast lies while the butcher\'s shop is not known', () => {
    /** A corpse lying at a tile as 13 makes one. */
    const corpse = (w: TestWorld, species: string, at: TileIndex): void => {
      const id = w.spawnItem('corpse', 'skull_bone', at, 1);
      w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index(species), diedTick: 0, wornItems: [], dwarfName: null, weight: 1 });
    };
    const hour = { type: 'HourPassed' } as unknown as GameEvent;
    // A dwarf's corpse is not butchered: no hint.
    const f = setup('t1228-hint-butcher');
    corpse(f.w, 'dwarf', f.w.index(30, 30, z));
    f.screen.onEvents([hour]);
    expect(f.screen.ui.hintsShown).not.toContain('hint_butcher_unknown');
    corpse(f.w, 'boar', f.w.index(31, 30, z));
    f.screen.onEvents([hour]);
    expect(f.screen.ui.hintsShown).toContain('hint_butcher_unknown');
    expect(f.log()).toContain('A kill lies unbutchered');
    // Nor in a fortress that knows everything, where the butcher's shop is known.
    const g = setup('t1228-hint-butcher-off', { studies: false });
    corpse(g.w, 'boar', g.w.index(31, 30, z));
    g.screen.onEvents([hour]);
    expect(g.screen.ui.hintsShown).not.toContain('hint_butcher_unknown');
  });
});

describe('T-1228 the Build list and Add order with a study', () => {
  it('on a study row status row 2 says what Enter does; on a building, Enter picks', () => {
    const f = setup('t1228-status');
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    f.draw();
    expect(f.screen.statusRow2()).toBe(strings.get('ui.status.build_choose'));
    const rows = f.screen.build.rows(f.screen.ctx).length;
    const ids = f.screen.build.studies(f.screen.ctx).listed.map((s) => s.row.id);
    f.screen.build.list.selected = rows + ids.indexOf('ws_craftdwarf');
    f.draw();
    expect(f.screen.statusRow2()).toBe('Click it again to research it, or [Enter] · [Esc] back');
    f.screen.key(press('Enter'));
    f.w.step(1);
    f.draw();
    expect(f.screen.statusRow2()).toContain('Ordered: research');
    f.screen.clearNotice();
    expect(f.screen.statusRow2()).toBe('Being researched · [Esc] back');
  });

  it('Add order: a study chosen hides quantity, mode and material, and Tab steps only to Where', () => {
    const f = setup('t1228-picker');
    f.screen.openPanel('orders');
    f.screen.key(press('n'));
    for (const ch of 'craftsdwarf') f.screen.key(press(ch));
    let text = f.draw();
    expect(f.screen.orders.pickerRecipe(f.screen.ctx)?.study).toBe('ws_craftdwarf');
    expect(text).toContain('Research is ordered once');
    expect(text).not.toMatch(/Quantity|Material/);
    expect(text).toContain('Where');
    f.screen.key(press('Tab'));
    expect(f.screen.orders.picker.field).toBe('where');
    f.screen.key(press('Tab'));
    expect(f.screen.orders.picker.field).toBe('recipe');
    // A recipe chosen again shows its fields.
    for (let k = 0; k < 11; k += 1) f.screen.key(press('Backspace'));
    for (const ch of 'table') f.screen.key(press(ch));
    text = f.draw();
    expect(text).toMatch(/Quantity/);
    expect(text).toMatch(/Material/);
    expect(text).not.toContain('Research is ordered once');
  });
});

describe('T-1228 the tutorial: the mason\'s workshop, then the craftsdwarf\'s study', () => {
  const steps = registry.derived<readonly TutorialStep[]>('tutorial');

  it('the workshop step names the mason\'s workshop, and the study step comes before the order step', () => {
    const ids = steps.map((s) => s.id);
    expect(ids.indexOf('study')).toBe(ids.indexOf('workshop') + 1);
    expect(ids.indexOf('order')).toBe(ids.indexOf('study') + 1);
    expect(strings.get('tutorial.workshop')).toContain("the mason's workshop");
    expect(strings.get('tutorial.study')).toContain('craftsdwarf');
    expect(steps.find((s) => s.id === 'study')).toMatchObject({ check: 'study_ordered', highlight: 'orders' });
  });

  it('a study\'s order passes study_ordered and not order_queued; a recipe\'s order passes order_queued', () => {
    const f = setup('t1228-tutorial-facts');
    const view = () => readTutorialFacts({ readers: f.w.readers, registry: f.w.game.registry, camX: 0, camY: 0, z, viewCols: 10, viewRows: 10, lookTile: null, speed: 0, saves: 0 });
    expect(tutorialCheck('study_ordered', view(), {})).toBe(false);
    f.w.submit({ type: 'AddWorkOrder', workshopId: 0, order: { studyId: 'ws_craftdwarf', priority: 4 } });
    f.w.step(1);
    expect(view().studyOrders()).toBe(1);
    expect(view().orders()).toBe(0);
    expect(tutorialCheck('study_ordered', view(), {})).toBe(true);
    expect(tutorialCheck('order_queued', view(), {})).toBe(false);
    f.w.submit({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId: 'make_table_stone', mode: 'once', remaining: 1, threshold: 0, priority: 4, materialFilter: null } });
    f.w.step(1);
    expect(tutorialCheck('order_queued', view(), {})).toBe(true);
  });
});
