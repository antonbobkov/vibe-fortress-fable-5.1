/**
 * Four Benches step 3 (12 § Studies; `fortress-screen.md` § Build tool; `panels.md` §§ Workshop, Orders,
 * Add order): the Build list's "Research", the Workshop panel's studies and `[t]`, a study's order in
 * Orders, and the studies and the recipes not worked out yet in Add order.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { WorkshopsReader } from '@systems/workshops';
import { blockedText, rejectionText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
/** The panel's side of a drawn screen as one line: its wrapped rows joined, spaces collapsed. */
const flat = (text: string): string => text.split('\n').map((line) => line.split('│').slice(1).join(' ')).join(' ').replace(/\s+/g, ' ');

function setup(seed: string, opts: { studies?: boolean; stone?: number } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  if (opts.studies !== false) w.studies();
  const mason = w.build('mason', w.index(15, 15, z));
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Urist' });
  w.setLabor(dwarf, 'masonry');
  w.setLabor(dwarf, 'crafts');
  w.setLabor(dwarf, 'mechanics');
  if ((opts.stone ?? 3) > 0) w.spawnItem('raw_stone', 'granite', w.index(22, 22, z), opts.stone ?? 3);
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
  const type = (text: string): void => { for (const ch of text) screen.key(press(ch)); };
  const reader = (): WorkshopsReader => w.readers.of<WorkshopsReader>('12');
  const workshop = (id: EntityId = mason): void => { screen.workshopId = id; screen.openPanel('workshop'); };
  return { w, screen, draw, type, reader, mason, dwarf, workshop };
}

describe('T-1226 the Build list', () => {
  it('lists the workshops worked out, and under "Research" those a trial could be made for', () => {
    const f = setup('t1226-build');
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    const text = f.draw();
    expect(text).toContain('Mason');
    expect(text).not.toMatch(/^.*Smelter \(/m);
    expect(text).toContain('Research');
    expect(text).toContain("Craftsdwarf's workshop");
    expect(text).toContain('at the mason');
    expect(flat(text)).toMatch(/30 points: \d trials? of 1 stone, 3 in stock/);
    expect(flat(text)).toMatch(/\d+ more at workshops not built yet/);
  });

  it('Enter on a study orders it at its host, and the row then says it is being researched', () => {
    const f = setup('t1226-build-order');
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    const ids = f.screen.build.studies(f.screen.ctx).listed.map((s) => s.row.id);
    const at = f.screen.build.rows(f.screen.ctx).length + ids.indexOf('ws_craftdwarf');
    f.screen.build.list.selected = at;
    f.draw();
    expect(f.draw()).toContain('[Enter] research');
    f.screen.key(press('Enter'));
    f.w.step(1);
    expect(f.reader().study('ws_craftdwarf')?.orderedAt).toBe(f.mason);
    expect(f.screen.statusRow2()).toContain("Ordered: research the craftsdwarf's workshop at");
    // T-1704: what it will take is said in the line that confirms, whatever is in stock.
    expect(f.screen.statusRow2()).toMatch(/Takes about \d+ .+; \d+ in stock\./);
    expect(f.screen.build.active).toBe(false);
    expect(flat(f.draw())).toContain('being researched · 0/30 points');
  });

  it('without studies the list is as before: every workshop, no "Research"', () => {
    const f = setup('t1226-build-off', { studies: false });
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    const text = f.draw();
    expect(text).toContain('Smelter');
    expect(text).not.toContain('Research');
  });

  it('a workshop not worked out ghosts red, saying where it is studied', () => {
    const f = setup('t1226-ghost');
    const origin = f.w.index(30, 30, z);
    // The ghost gives the reason of its own, so the whole ghost is red, and the status names the host.
    const ghost = f.w.readers.of<BuildingsReader>('14').ghost('craftdwarf', origin, 0);
    expect(ghost.reason).toBe('not_known');
    expect(ghost.bad).toEqual([]);
    expect(blockedText(f.screen.ctx, 'craftdwarf', ghost)).toBe("not researched yet: that is done at the mason's workshop");
    const result = f.w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'craftdwarf', origin, orientation: 0, materialChoice: 0 });
    expect(result).toEqual({ ok: false, reason: 'not_known' });
    expect(rejectionText(f.screen.ctx, { type: 'PlaceBuilding', buildingType: 'craftdwarf', origin, orientation: 0, materialChoice: 0 }, 'not_known'))
      .toBe("Craftsdwarf's workshop is not researched yet: that is done at the mason's workshop.");
    // A workshop it knows ghosts as before.
    expect(f.w.readers.of<BuildingsReader>('14').ghost('carpenter', origin, 0).reason).toBeNull();
  });
});

describe('T-1226 the Workshop panel', () => {
  it('lists its studies under "Research", explains the chosen one, and [t] orders it here', () => {
    const f = setup('t1226-workshop');
    f.workshop();
    let text = f.draw();
    expect(text).toContain('Research');
    expect(flat(text)).toMatch(/[●•] Craftsdwarf's workshop 30 points/);
    expect(text).toContain('[t] research');
    const recipes = f.screen.orders.workshopRecipes(f.screen.ctx, f.mason).length;
    const studies = f.screen.orders.workshopStudies(f.screen.ctx, f.mason);
    f.screen.orders.workshopList(f.mason).selected = recipes + studies.findIndex((s) => s.row.id === 'ws_craftdwarf');
    text = f.draw();
    expect(text).toContain('Lets the hall build a');
    expect(flat(text)).toMatch(/adds 10 points\./);
    expect(text).toContain('Urist');
    f.screen.key(press('t'));
    f.w.step(1);
    expect(f.reader().study('ws_craftdwarf')?.orderedAt).toBe(f.mason);
    // Ordered once: a second [t] says where it is ordered and adds nothing.
    f.screen.key(press('t'));
    expect(f.screen.statusRow2()).toContain('Already being researched at');
  });

  it('a study waiting for another says so, and [t] does not order it', () => {
    const f = setup('t1226-after');
    const kitchen = f.w.build('kitchen', f.w.index(30, 15, z));
    f.w.step(1);
    f.workshop(kitchen);
    const studies = f.screen.orders.workshopStudies(f.screen.ctx, kitchen);
    const feast = studies.find((s) => s.row.id === 'kit_feast');
    expect(feast?.after?.id).toBe('kit_fine');
    expect(feast?.runnable).toBe(false);
    expect(f.draw()).toMatch(/○ Feasts? · after/);
    f.screen.orders.workshopList(kitchen).selected = f.screen.orders.workshopRecipes(f.screen.ctx, kitchen).length + studies.indexOf(feast as never);
    f.screen.key(press('t'));
    expect(f.screen.statusRow2()).toBe(`${feast?.after?.name} must be researched first.`);
    expect(f.reader().study('kit_feast')?.orderedAt).toBeNull();
  });

  it('without studies [t] is not a key of the panel, and no study is listed', () => {
    const f = setup('t1226-workshop-off', { studies: false });
    f.workshop();
    expect(f.draw()).not.toContain('Research');
    expect(f.screen.orders.workshopStudies(f.screen.ctx, f.mason)).toEqual([]);
  });
});

describe('T-1226 Orders and Add order', () => {
  it('a study order reads "Research: …", keeps its count, and its points show when chosen', () => {
    const f = setup('t1226-orders');
    f.w.submit({ type: 'AddWorkOrder', workshopId: f.mason, order: { studyId: 'ws_craftdwarf' } });
    f.w.step(1);
    f.screen.openPanel('orders');
    f.screen.key(press('Down'));
    const text = f.draw();
    expect(text).toContain("Research: Craftsdwarf's workshop");
    expect(flat(text)).toContain('0/30 points · in progress');
    expect(text).toContain('A trial uses 1 stone.');
    f.screen.key(press('+'));
    expect(f.screen.statusRow2()).toBe('Research is ordered once, for all its trials: only its priority and place change.');
  });

  it('Add order lists the studies under "Research" and orders one with Enter', () => {
    const f = setup('t1226-picker');
    f.workshop();
    f.screen.key(press('n'));
    f.type('craftsdwarf');
    const text = f.draw();
    expect(text).toContain('Research');
    f.screen.key(press('Enter'));
    f.w.step(1);
    expect(f.reader().study('ws_craftdwarf')?.orderedAt).toBe(f.mason);
  });

  it('"research" typed in Find lists every study, which no study is named for (play-test 67)', () => {
    const f = setup('t1226-find-research');
    f.workshop();
    f.screen.key(press('n'));
    const studies = (): string[] => f.screen.orders.pickerRecipes(f.screen.ctx).map((r) => r.id).filter((id) => id.startsWith('study:'));
    const all = studies();
    expect(all.length).toBeGreaterThan(1);
    f.type('research');
    expect(studies().sort()).toEqual([...all].sort());
    expect(f.draw()).not.toContain('No recipe matches');
  });

  it('a filter names the recipes not worked out yet and the study that opens each, and they cannot be chosen', () => {
    const f = setup('t1226-unknown');
    f.screen.openPanel('orders');
    f.screen.key(press('N', { shift: true }));
    f.type('floodgate');
    expect(f.reader().knowsRecipe('make_floodgate')).toBe(false);
    const text = f.draw();
    expect(text).toContain('Not researched yet');
    expect(text).toContain('Floodgate · opens with Fittings');
    expect(f.screen.orders.pickerRecipes(f.screen.ctx).some((r) => r.id === 'make_floodgate')).toBe(false);
    // Read, never chosen: Enter adds nothing.
    f.screen.key(press('Enter'));
    f.w.step(1);
    expect(f.reader().ordersOf(f.mason)).toEqual([]);
    expect(f.screen.statusRow2()).toContain('Floodgate · opens with Fittings');
  });
});
