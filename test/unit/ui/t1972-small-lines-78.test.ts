/**
 * T-1972: the small things of play-test 78. What a crop is brewed into, and which would do for the harvest evening; beds that
 * wait for a bed; what the monkeys took; how many labors were changed; and the plain table first.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { JobBoard } from '@systems/jobs/board';
import type { HarvestView } from '@systems/dwarves';
import { habitParams } from '@ui/habits';
import { materialOptionText, orderMaterials } from '@ui/order-materials';
import { type PanelContext } from '@ui/panels/context';
import { OrdersPanel } from '@ui/panels/orders';
import { harvestRows } from '@ui/panels/units-harvest';
import { placedWait } from '@ui/placed-wait';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';
import { press, strings } from './ui-fixture';

const world = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
const envOf = (w: TestWorld) => ({ readers: w.readers, registry: w.game.registry, strings });
const ctxOf = (w: TestWorld): PanelContext => ({ ...envOf(w), submit: (c: never) => w.submit(c), z: Z }) as unknown as PanelContext;

describe('T-1972 which crop makes which drink', () => {
  it('a brew names the drink beside each crop, and on the order that names one', () => {
    const w = world('t1972-brew');
    w.spawnItem('plant_food', 'sunfruit', w.index(20, 20, Z), 105);
    w.step(1);
    const recipe = w.readers.of<WorkshopsReader>('12').recipe('brew')!;
    const rows = orderMaterials(envOf(w), recipe).map((o) => materialOptionText(strings, o));
    expect(rows).toContain('sunfruit (105): strawberry wine');
    expect(rows).toContain('barley: ale');
    const panel = new OrdersPanel();
    const order = { recipe: w.game.registry.table('recipes').index('brew'), remaining: 1, mode: 'once' as const, threshold: 0, priority: 5 as const };
    expect(panel.orderMaterialText(ctxOf(w), { ...order, materialFilter: w.game.registry.table('materials').index('sunfruit') })).toBe('sunfruit: strawberry wine');
    expect(panel.orderMaterialText(ctxOf(w), { ...order, materialFilter: null })).not.toContain(':');
  });

  it('the harvest evening names the crops in the store that would do, else those there is seed for', () => {
    const w = world('t1972-harvest');
    w.step(1);
    const harvest = { state: 'offered', days: 30, wants: [{ id: 'brew', need: 42, have: 0, met: false }], cellar: ['strawberry_wine'], drinks: 42, logs: 4, full: false } as unknown as HarvestView;
    const page = (): string => harvestRows(ctxOf(w) as never, harvest).flat().map((row) => row.text).join('\n');
    expect(page()).toContain('No crop in the store makes another, nor is there seed for one.');
    w.spawnItem('seed', 'rye', w.index(22, 20, Z), 5);
    w.step(1);
    expect(page()).toContain('There is seed for rye (black ale).');
    w.spawnItem('plant_food', 'sunfruit', w.index(20, 20, Z), 9);
    w.spawnItem('plant_food', 'barley', w.index(21, 20, Z), 9);
    w.step(1);
    expect(page()).toContain('The store has barley (ale).');
  });
});

it('T-1972 one chair in stock: the three that wait for a chair are not behind other work', () => {
  const w = world('t1972-placed', 8 * TICKS_PER_DAY);
  const urist = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Urist' });
  w.setLabor(urist, 'construction');
  const chair = w.spawnItem('chair', 'granite', w.index(40, 42, Z), 1);
  for (const x of [40, 42, 44]) w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'chair', origin: w.index(x, 40, Z), orientation: 0, materialChoice: 0 });
  w.step(1);
  const board = (w.game.world.scheduler.byId('11') as unknown as { board: JobBoard }).board;
  const haul = board.create('t1972-haul', { type: 'plant', target: { kind: 'tile', ref: w.index(11, 10, Z) }, workTile: 'at', data: { labor: 'hauling' } });
  Object.assign(board.jobs.get(haul)!, { state: 'working', workerId: urist });
  board.setWorker(urist, { jobId: haul });
  const builds = Array.from(board.jobs.values()).filter((job) => job.target.kind === 'building');
  expect(builds).toHaveLength(3);
  for (const job of builds) Object.assign(job, { state: 'open', blockedReason: null, workerId: 0, createdTick: job.createdTick - 5 * TICKS_PER_DAY });
  for (const job of builds) for (const input of job.inputs) input.reserved = [];
  w.game.world.services.items!.release?.(chair);
  expect(placedWait(envOf(w))?.text).toMatch(/^A chair has waited 5 days/);
  w.game.world.services.items!.destroy(chair, 'left_map');
  w.step(1);
  for (const job of builds) Object.assign(job, { state: 'open', blockedReason: null, workerId: 0 });
  expect(placedWait(envOf(w))).toBeNull();
});

it('T-1972 the monkeys\' line says what is gone, and whence', () => {
  const w = world('t1972-monkeys');
  w.step(1);
  const took = { type: 'HabitActed', id: 1, species: 'troop_monkey', habit: 'pilfers', act: 'pilfer', count: 1, tile: w.index(20, 20, Z), itemType: 'plant_food', material: 'sunfruit', told: 'pilfer' };
  expect(strings.get('announce.animal_habit.pilfer', habitParams(envOf(w), took))).toMatch(/^Troop monkeys have taken .*sunfruit.* left outdoors\.$/);
});

it('T-1972 "table" in Add order finds the table before the bone table, with no workshop standing', () => {
  const w = world('t1972-orders');
  w.step(1);
  for (const word of ['table', 'door', 'chair']) {
    const panel = new OrdersPanel();
    const ctx = ctxOf(w);
    panel.openPicker(ctx);
    for (const letter of word) panel.pickerKey(ctx, press(letter));
    expect(panel.pickerRecipe(ctx)?.name.toLowerCase()).toBe(word);
    expect(panel.pickerRecipes(ctx).some((r) => r.name.toLowerCase().startsWith(`bone ${word}`))).toBe(true);
  }
});
