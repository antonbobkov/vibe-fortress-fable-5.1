import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, type FortressState } from '../scenarios/three_years_fortress';
import { barrelsForDrink, keepWoodcutter, raiseChopsWhileShort, ROUTINE } from '../scenarios/three_years_economy';

/**
 * T-1363: on `three-years-p4-6` at shift 50 the chops stood open for most of days 73 to 121 and 199 to
 * 283 with no log in stock: the woodcutter hauled at the chops' priority, nearer to hand, while the
 * founder's axe lay free, and later the two axes were with him and a cook at their nearer work while
 * the others left the chops to them; the forge's axe, ordered once at ROUTINE, waited 51 days behind
 * the orders put first after it; and the kiln burnt most of the few logs felled. While the logs run
 * short the player now raises the chops a step, keeps the axe order first at the forge a step ahead of
 * routine work, and holds the kiln.
 */
const z = HALL_Z;

function fortress(seed: string): { w: TestWorld; state: FortressState } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.digRoom(10, 10, z, 14, 10);
  for (let y = 9; y <= 20; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, z));
  w.step(1);
  const state = {
    cx: 10, cy: 10, z: z + 6, hallZ: z, placedIds: {}, economy: { phases: new Set<string>(), specialists: {} },
    bedroomPlans: [], dormitories: [], timberTiles: [],
  } as unknown as FortressState;
  return { w, state };
}

function chops(w: TestWorld): { w: TestWorld; jobs: JobsReader; trees: number[] } {
  const pine = w.game.registry.table('materials').index('pine');
  const trees = [20, 21, 22].map((x) => w.index(x, 18, z));
  for (const t of trees) w.carve(t, TileKind.Tree, pine);
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'chop', tiles: trees, priority: ROUTINE }).ok).toBe(true);
  w.step(2);
  return { w, jobs: w.readers.of<JobsReader>('11'), trees };
}

describe('T-1363 the three-year script keeps its chops worked while the logs run short', () => {
  it('raises every chop to ROUTINE - 1 while the logs run short, and the trees with them', () => {
    const { w } = fortress('t1363-raise');
    const { jobs, trees } = chops(w);
    const chopJobs = () => jobs.list().filter((j) => jobs.typeOf(j.id) === 'chop');
    expect(chopJobs().length).toBe(3);
    expect(chopJobs().every((j) => j.priority === ROUTINE)).toBe(true);
    raiseChopsWhileShort(w);
    w.step(1);
    expect(chopJobs().every((j) => j.priority === ROUTINE - 1)).toBe(true);
    for (const t of trees) expect(w.map.designationAt(t)).not.toBe(0);
  });

  it('leaves the chops at ROUTINE while ten logs or more are in stock', () => {
    const { w } = fortress('t1363-plenty');
    const { jobs } = chops(w);
    w.spawnItem('log', 'oak', w.index(12, 12, z), 10);
    w.step(1);
    raiseChopsWhileShort(w);
    w.step(1);
    const chopJobs = jobs.list().filter((j) => jobs.typeOf(j.id) === 'chop');
    expect(chopJobs.length).toBe(3);
    expect(chopJobs.every((j) => j.priority === ROUTINE)).toBe(true);
  });

  it('keeps the axe order first at the forge, a step ahead of routine work, until the woodcutter has an axe', () => {
    const { w, state } = fortress('t1363-axe-order');
    const forge = w.build('forge', w.index(14, 14, z));
    state.placedIds['forge'] = forge;
    w.step(1);
    const cutter = w.spawnDwarf({ at: w.index(12, 12, z), name: 'Modi' });
    state.economy.specialists['woodcutter'] = cutter;
    const ent = w.game.world.entities;
    const recipes = w.game.registry.table('recipes');
    const axe = recipes.index('forge_battle_axe');
    const orders = () => ent.get(forge, C.Workshop)?.orders ?? [];
    // The iron goods' axes stand at the tail: they are not the woodcutter's axe.
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: forge, order: { recipeId: 'forge_battle_axe', mode: 'once', remaining: 3, materialFilter: 'iron', priority: ROUTINE } }).ok).toBe(true);
    keepWoodcutter(w, state);
    expect(orders()[0]?.recipe).toBe(axe);
    expect(orders()[0]?.priority).toBe(ROUTINE - 1);
    expect(orders()[0]?.remaining).toBe(1);
    // Another order put first after it goes behind it again at the next look.
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: forge, order: { recipeId: 'forge_helm', mode: 'once', remaining: 1, materialFilter: 'iron', priority: ROUTINE } }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: forge, from: orders().length - 1, to: 0 }).ok).toBe(true);
    expect(orders()[0]?.recipe).not.toBe(axe);
    keepWoodcutter(w, state);
    expect(orders()[0]?.recipe).toBe(axe);
    expect(orders().filter((o) => o.recipe === axe && o.priority === ROUTINE - 1).length).toBe(1);
    // A study stands first (the player keeps it there, `keepStudies`): the axe goes right behind it.
    w.studies();
    const study = w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: forge, order: { studyId: 'forge_blades', priority: ROUTINE } });
    expect(study).toEqual({ ok: true });
    {
      expect(w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: forge, from: orders().length - 1, to: 0 }).ok).toBe(true);
      keepWoodcutter(w, state);
      expect(orders()[0]?.recipe).toBeLessThan(0);
      expect(orders()[1]?.recipe).toBe(axe);
    }
    // A free axe: nothing more is ordered or moved.
    w.spawnItem('axe', 'iron', w.index(13, 13, z));
    w.step(1);
    const at = orders().findIndex((o) => o.recipe === axe);
    expect(w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: forge, from: at, to: orders().length - 1 }).ok).toBe(true);
    keepWoodcutter(w, state);
    expect(orders()[orders().length - 1]?.recipe).toBe(axe);
  });

  it('holds the wood furnace while the logs run short, and lets it burn again with ten', () => {
    const { w, state } = fortress('t1363-kiln');
    const furnace = w.build('wood_furnace', w.index(14, 14, z));
    const carpenter = w.build('carpenter', w.index(19, 14, z));
    state.placedIds['wood_furnace'] = furnace;
    state.placedIds['carpenter'] = carpenter;
    // Drink enough: the barrels do not hold the furnace.
    w.spawnItem('drink', 'ale', w.index(12, 12, z), 60);
    w.step(1);
    const suspended = () => w.game.world.entities.get(furnace, C.Workshop)?.suspended;
    barrelsForDrink(w, state, carpenter);
    w.step(1);
    expect(suspended()).toBe(true);
    w.spawnItem('log', 'oak', w.index(12, 13, z), 10);
    w.step(1);
    barrelsForDrink(w, state, carpenter);
    w.step(1);
    expect(suspended()).toBe(false);
  });
});
