/** Play-test 73: what a calm hall in a desert was told wrongly, or was not told. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { WeatherReader } from '@systems/weather';
import type { RecipeRow, WorkshopsReader } from '@systems/workshops';
import { workshopBlockText } from '@ui/messages';
import { chainNote } from '@ui/panels/orders';
import { harvestRows } from '@ui/panels/units-harvest';
import { calmRow } from '@ui/panels/units-midwinter';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { hallOverCavern, G, TOP } from '../threats/hall-over-cavern';
import { keymap, strings } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function screenOf(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => w.submit(cmd),
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => false, registeredPanels: () => [], announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return new FortressScreen(host, keymap, strings);
}

/** A hall below the ground with one passage to its stairs, and a harvest evening called for the day after this morning. */
function evening(seed: string, day: number): { w: TestWorld; z: number; rows: () => string[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (day - 1) * TICKS_PER_DAY - 2 });
  const z = w.game.world.map.columnSurfaceZ(48, 48);
  w.digRoom(44, 44, z - 1, 9, 9);
  w.digRoom(53, 48, z - 1, 4, 1);
  w.carve(w.index(57, 48, z - 1), TileKind.StairsUp);
  w.carve(w.index(57, 48, z), TileKind.StairsDown);
  for (let x = 42; x <= 58; x += 1) for (let y = 43; y <= 53; y += 1) w.discover(w.index(x, y, z - 1));
  w.build('hearth', w.index(48, 48, z - 1), 'granite');
  for (let k = 0; k < 6; k += 1) w.spawnDwarf({ at: w.index(45 + k, 46, z - 1), ageYears: 40 });
  w.zone('farm_plot', Array.from({ length: 4 }, (_, k) => w.index(30 + k, 30, z)));
  w.spawnItem('log', 'oak', w.index(50, 50, z - 1), 20);
  (w.game.world.scheduler.byId('10') as DwarvesSystem).harvest.restore({ year: 1, state: 'called', brought: [], hands: [], cellar: [], wants: [{ id: 'crop', kind: 'turnip', need: 4 }, { id: 'brew', need: 12 }] });
  return { w, z, rows: () => harvestRows({ readers: w.readers, registry: w.game.registry, strings }, w.readers.of<DwarvesReader>('10').harvest()!).flat().map((r) => r.text) };
}

describe('play-test 73', () => {
  it('a crop that the heat stops all summer and autumn is not asked to be sown for the harvest evening', () => {
    const { w } = evening('p73-heat', 28 + 16);
    w.step(5);
    const sow = (): number | undefined => w.readers.of<DwarvesReader>('10').harvest()?.wants[0]?.sow?.by;
    expect(sow()).toBeGreaterThan(w.tick);
    const weather = w.readers.of<WeatherReader>('06') as { seasonDayTempsC: WeatherReader['seasonDayTempsC'] };
    weather.seasonDayTempsC = () => [24, 40];
    expect(sow()).toBe(-1);
    // Noons over its 28 degrees with cool nights do not stop it: the day's mean counts.
    weather.seasonDayTempsC = () => [14, 34];
    expect(sow()).toBeGreaterThan(w.tick);
  });

  it('it is the locked door that shuts the hall in, not a window that is nearer to the hearth', () => {
    const { w, z } = evening('p73-door', 56 + 18);
    // West of the hall a shaft open to the sky, behind a wall of glass.
    w.carve(w.index(42, 48, z - 1), TileKind.Floor);
    w.carve(w.index(42, 48, z), TileKind.Open);
    w.carve(w.index(43, 48, z - 1), TileKind.Floor);
    w.build('statue', w.index(43, 48, z - 1), 'granite');
    const door = w.build('door', w.index(56, 48, z - 1), 'oak');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' } as never)).toMatchObject({ ok: true });
    w.until(() => w.events('HarvestPlace').length > 0, TICKS_PER_DAY);
    expect(w.events('HarvestPlace')[0]).toMatchObject({ indoors: 'shut', blocker: door });
  });

  it('a feast that is due under an alert says that it waits for Calm, and until when', () => {
    const { w, rows } = evening('p73-alert', 56 + 18);
    w.step(5);
    const line = 'Nobody sits down to it under an alert: it waits for Calm, [m] [1], until Autumn 21.';
    expect(rows()).not.toContain(line);
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
    w.step(1);
    expect(rows()).toContain(line);
    const ctx = { readers: w.readers, registry: w.game.registry, strings };
    expect(calmRow(ctx, true, 0, { season: 'winter', day: 18 }).map((r) => r.text)).toEqual(['Nobody sits down to it under an alert: it waits for Calm, [m] [1], until Winter 18.']);
    expect(calmRow(ctx, true, 5, { season: 'winter', day: 18 })).toEqual([]);
    expect(calmRow(ctx, false, 0, { season: 'winter', day: 18 })).toEqual([]);
  });

  it('a lantern without glass is told of the kiln, not of the mason', () => {
    const w = world('p73-glass');
    const env = { readers: w.readers, registry: w.game.registry, strings };
    w.build('mason', w.index(20, 20, Z));
    const kiln = w.build('kiln', w.index(30, 20, Z));
    w.step(1);
    const recipe = w.game.registry.table<RecipeRow>('recipes').byId('make_lantern') as RecipeRow;
    const reason = w.readers.of<WorkshopsReader>('12').isRunnable('make_lantern', kiln).reason;
    expect(reason).toBe('waiting for stone_block');
    expect(workshopBlockText(env, reason, recipe)).toMatch(/order at a kiln$/);
    const note = chainNote(screenOf(w).ctx, recipe, reason);
    expect(note).toContain('kiln');
    expect(note).not.toMatch(/mason|forge/);
  });

  it('"amulet" finds the crafts, which may turn out to be one', () => {
    const w = world('p73-amulet');
    w.build('craftdwarf', w.index(20, 20, Z));
    w.step(1);
    const screen = screenOf(w);
    const found = (word: string): string[] => {
      screen.orders.picker.filter = word;
      return screen.orders.pickerRows(screen.ctx).flatMap((row) => ('recipe' in row ? [row.recipe.id] : []));
    };
    for (const word of ['amulet', 'figurine', 'ring']) expect(found(word)).toContain('craft_stone');
    expect(found('totem')).not.toContain('craft_stone');
  });

  it('a depot placed behind the locked gate names the gate', () => {
    const w = world('p73-depot');
    w.digRoom(20, 20, Z - 1, 5, 5);
    w.digRoom(25, 22, Z - 1, 3, 1);
    w.carve(w.index(28, 22, Z - 1), TileKind.StairsUp);
    w.carve(w.index(28, 22, Z), TileKind.StairsDown);
    for (let y = 19; y <= 25; y += 1) for (let x = 19; x <= 29; x += 1) w.discover(w.index(x, y, Z - 1));
    w.spawnDwarf({ at: w.index(21, 21, Z - 1) });
    const door = w.build('door', w.index(26, 22, Z - 1), 'oak');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' } as never);
    w.step(2);
    const screen = screenOf(w);
    screen.openPanel('build');
    screen.build.choose('s');
    screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === 'trade_depot');
    screen.build.arm();
    screen.place({ x: 45, y: 25, z: Z });
    expect(screen.statusRow2()).toMatch(new RegExp(`^Trade depot placed where no dwarf can reach it now\\. The .*door.* at \\(26,22,z${Z - 1}\\) is locked\\. Unlock it to open the way\\.`));
  });

  it('a trial whose wood lies in a cavern nobody goes to takes another wood, and until then Orders does not say that it is in progress', () => {
    const { w, beast } = hallOverCavern();
    w.studies();
    const bench = w.build('carpenter', w.index(20, 11, TOP));
    const worker = w.spawnDwarf({ at: w.index(8, 12, TOP), skills: { smelting: 3, carpentry: 3 } });
    for (const labor of ['smelting', 'carpentry']) w.setLabor(worker, labor);
    // The cheapest wood lies below.
    w.spawnItem('log', 'tower_shroom', w.index(40, 12, G), 3);
    w.step(1);
    beast(14);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: bench, order: { priority: 5, studyId: 'ws_wood_furnace' } } as never)).toMatchObject({ ok: true });
    const jobs = w.readers.of<JobsReader>('11');
    const job = () => jobs.get(w.game.world.entities.get(bench, C.Workshop)?.currentJobId ?? (0 as EntityId));
    w.until(() => job() !== undefined, 500);
    expect(w.game.world.applyCommand({ type: 'KeepOutOfCavern', cavern: 1, on: true } as never)).toMatchObject({ ok: true });
    w.until(() => job()?.blockedReason === 'kept_out', 500);
    const screen = screenOf(w);
    const status = () => screen.orders.status(screen.ctx, screen.orders.rows(screen.ctx).find((row) => row.kind !== 'done')!);
    expect(status()).toMatchObject({ kind: 'waiting', short: 'set aside' });
    expect(status().long).toMatch(/^Set aside: .*cave crawler/);
    w.step(300);
    expect(job()?.blockedReason).toBe('kept_out');
    // Oak in the hall: the trial is asked for afresh.
    w.spawnItem('log', 'oak', w.index(22, 12, TOP), 2);
    w.until(() => w.readers.of<ItemsReader>('13').count('log') < 5, 4000);
    expect(w.allEvents().some((e) => e.type === 'StudyAdvanced')).toBe(true);
  });
});
