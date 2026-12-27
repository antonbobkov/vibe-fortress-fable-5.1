/**
 * Play-test 13's study findings (12 § Studies; `panels.md` §§ Workshop, Add order; `fortress-screen.md`
 * § Build tool; 24 § Hints): `[t]` in a workshop panel goes to the studies; a study is counted in points
 * everywhere, with its trials named as trials; a hint or a recipe's note that names a workshop the hall
 * has not worked out says where it is worked out.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { RecipeRow, StudyRow, WorkshopsReader } from '@systems/workshops';
import { buildStudyLines } from '@ui/panels/build';
import { chainNote, studyExplain, studyName } from '@ui/panels/orders';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const hour = { type: 'HourPassed' } as unknown as GameEvent;
/** The panel's side of a drawn screen as one line: its wrapped rows joined, spaces collapsed. */
const flat = (text: string): string => text.split('\n').map((line) => line.split('│').slice(1).join(' ')).join(' ').replace(/\s+/g, ' ');

function setup(seed: string, opts: { studies?: boolean; logs?: number; rows?: number } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  if (opts.studies !== false) w.studies();
  const carpenter = w.build('carpenter', w.index(15, 15, z));
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Urist' });
  w.setLabor(dwarf, 'carpentry');
  if ((opts.logs ?? 5) > 0) w.spawnItem('log', 'oak', w.index(22, 22, z), opts.logs ?? 5);
  w.step(1);
  const rows = opts.rows ?? 40;
  const layout = computeLayout(80, rows, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string => { const s = surface(80, rows); screen.draw(s); return s.lines().join('\n'); };
  const reader = (): WorkshopsReader => w.readers.of<WorkshopsReader>('12');
  const workshop = (id: EntityId = carpenter): void => { screen.workshopId = id; screen.openPanel('workshop'); };
  const log = (): string => screen.log.lines.map((line) => line.text).join('\n');
  return { w, screen, draw, reader, workshop, log, carpenter, dwarf };
}

describe('T-1235 [t] in a workshop panel goes to the studies', () => {
  it('with the cursor on a recipe, [t] moves to the first study that can start, in view; [t] again orders it', () => {
    const f = setup('t1235-t');
    f.workshop();
    f.draw();
    const list = f.screen.orders.workshopList(f.carpenter);
    expect(list.selected).toBe(0);
    f.screen.key(press('t'));
    const recipes = f.screen.orders.workshopRecipes(f.screen.ctx, f.carpenter).length;
    const studies = f.screen.orders.workshopStudies(f.screen.ctx, f.carpenter);
    const first = studies.find((s) => s.runnable);
    expect(first).toBeDefined();
    expect(list.selected).toBe(recipes + studies.indexOf(first as never));
    expect(f.screen.statusRow2()).toBe(`[t] again researches ${studyName(f.screen.ctx, first?.row as StudyRow)}.`);
    // Nothing is ordered yet, and the list has scrolled the study into view, its rows under the orders.
    f.w.step(1);
    expect(f.reader().study(first?.row.id ?? '')?.orderedAt).toBeNull();
    const text = f.draw();
    expect(text).toMatch(new RegExp(`[●•] ${first?.row.name}`));
    expect(text).toMatch(/Lets the hall build a|Opens /);
    f.screen.key(press('t'));
    f.w.step(1);
    expect(f.reader().study(first?.row.id ?? '')?.orderedAt).toBe(f.carpenter);
  });

  it('a workshop with nothing left to work out has no [t]', () => {
    const f = setup('t1235-none');
    let text = f.draw();
    f.workshop();
    text = f.draw();
    expect(text).toContain('[t] research');
    const table = registry.table<StudyRow>('studies');
    for (const id of table.ids()) if (table.byId(id)?.at === 'carpenter') f.w.completeStudy(id);
    f.w.step(1);
    text = f.draw();
    expect(text).not.toContain('[t] research');
    f.screen.key(press('t'));
    expect(f.screen.statusRow2()).toBe(strings.get('ui.workshop.no_studies'));
  });
});

describe('T-1236 a study is counted in points, its trials named as trials', () => {
  it('the Build list row before and after ordering, and the lines that count the rest', () => {
    const f = setup('t1236-build', { rows: 60 });
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    const text = flat(f.draw());
    const listed = f.screen.build.studies(f.screen.ctx);
    const bowyer = listed.listed.find((s) => s.row.id === 'ws_bowyer');
    expect(bowyer).toBeDefined();
    const before = buildStudyLines(f.screen.ctx, f.screen.build, bowyer as never, 200, 0).join(' ');
    expect(before).toMatch(/60 points: \d trials? of 1 log, 5 in stock/);
    // The others: their hosts are not built (the mason's, the kitchen, the still), or no trial's stuff is in stock.
    expect(listed.unbuilt).toBeGreaterThan(0);
    expect(text).toContain(`${listed.unbuilt} more at workshops not built yet`);
    expect(listed.more - listed.unbuilt).toBeGreaterThan(0);
    expect(text).toContain(`${listed.more - listed.unbuilt} more with nothing in stock for a trial`);
    expect(text).not.toContain('nothing to try them with');
    f.w.submit({ type: 'AddWorkOrder', workshopId: f.carpenter, order: { studyId: 'ws_bowyer', priority: 4 } });
    f.w.step(1);
    const ordered = f.screen.build.studies(f.screen.ctx).listed.find((s) => s.row.id === 'ws_bowyer');
    expect(buildStudyLines(f.screen.ctx, f.screen.build, ordered as never, 200, 0).join(' ')).toMatch(/being researched · \d+\/60 points/);
  });

  it('the Workshop panel row, its foot and the Orders row say points, and the foot counts trials', () => {
    const f = setup('t1236-panel');
    f.workshop();
    const studies = f.screen.orders.workshopStudies(f.screen.ctx, f.carpenter);
    const bowyer = studies.find((s) => s.row.id === 'ws_bowyer');
    f.screen.orders.workshopList(f.carpenter).selected = f.screen.orders.workshopRecipes(f.screen.ctx, f.carpenter).length + studies.indexOf(bowyer as never);
    expect(f.draw()).toMatch(/[●•] Bowyer's workshop +60 points/);
    const foot = studyExplain(f.screen.ctx, bowyer as never);
    expect(foot).toMatch(/A trial uses 1 log and adds \d+ points\. Urist[^.]* would need \d+ more trials\./);
    f.w.submit({ type: 'AddWorkOrder', workshopId: f.carpenter, order: { studyId: 'ws_bowyer', priority: 4 } });
    f.w.step(1);
    f.screen.openPanel('orders');
    expect(flat(f.draw())).toMatch(/Research: Bowyer's workshop \d+\/60 points/);
  });
});

describe('T-1237 a workshop not worked out is named with where it is worked out', () => {
  /** A seed stockpile with no bag: `hint_containers` shows at the next hour. */
  const containers = (f: ReturnType<typeof setup>): void => {
    const pile = f.w.zone('stockpile', [f.w.index(30, 30, z), f.w.index(31, 30, z)]);
    expect(f.w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'seeds' }).ok).toBe(true);
    f.w.step(1);
    f.screen.onEvents([hour]);
    expect(f.screen.ui.hintsShown).toContain('hint_containers');
  };
  const plain = strings.get('hint.hint_containers');

  it('hint_containers says where the clothier\'s shop is worked out', () => {
    const f = setup('t1237-hint');
    containers(f);
    expect(f.log()).toContain(`${plain} The hall researches the clothier's shop at the carpenter's workshop before it can build one.`);
  });

  it('with the clothier\'s shop known, or no studies, the hint is as before', () => {
    const f = setup('t1237-hint-known');
    f.w.completeStudy('ws_clothier');
    containers(f);
    expect(f.log()).toContain(plain);
    expect(f.log()).not.toContain('The hall researches');
    const g = setup('t1237-hint-off', { studies: false });
    containers(g);
    expect(g.log()).toContain(plain);
    expect(g.log()).not.toContain('The hall researches');
  });

  // T-1229: a straw bed's fiber is processed at the kitchen, known from the start, so the cloth bed's
  // loom stands for a workshop not worked out.
  it('the cloth bed\'s note names the loom with where it is worked out; known, plain', () => {
    const f = setup('t1237-bed');
    const recipe = f.reader().recipe('make_bed') as RecipeRow;
    const note = (): string => chainNote(f.screen.ctx, recipe, f.reader().isRunnable(recipe.id, f.carpenter).reason);
    expect(note()).toContain("weave cloth at a loom (researched at the carpenter's workshop)");
    f.w.completeStudy('ws_loom');
    f.w.step(1);
    expect(note()).toContain('weave cloth at a loom');
    expect(note()).not.toContain('researched at');
  });
});
