/**
 * T-1229: the long scripts' player keeps its studies going (`keepStudies`, `script-studies.ts`).
 * Traced on the three-year fortress: a global study order stood behind the carpenter's own orders
 * for three years; a study order behind the script's own orders waited; a study order that went
 * with a workshop the script moved was never given again; and an order waiting on a study, given
 * again once it was done, went to the forge the script had moved since, so the squad's kit was
 * never forged.
 */
import { describe, expect, it } from 'vitest';
import type { EntityId } from '@core/types';
import type { WorkshopsReader, WorkshopsSystem } from '@systems/workshops';
import { command } from '../scenarios/script-commands';
import { keepStudies } from '../scenarios/script-studies';
import { TestWorld } from '../scenarios/test-world';

const Z = 32;

function world(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.studies();
  return w;
}

function built(w: TestWorld, type: string, at: number): EntityId {
  const id = w.build(type, at);
  w.step(1);
  return id;
}

const apply = (w: TestWorld) => (cmd: Parameters<typeof command>[1]) => w.game.world.applyCommand(cmd);

describe('T-1229 the script keeps its studies going', () => {
  it('finds a global study order at the head of a built workshop of its kind (the game moves it, T-1246)', () => {
    const w = world('t1229-keep-global');
    const reader = w.readers.of<WorkshopsReader>('12');
    // The wood furnace is worked out at the carpenter's; none stands, so the order is global.
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { studyId: 'ws_wood_furnace' } }).ok).toBe(true);
    expect(reader.study('ws_wood_furnace')?.orderedAt).toBe(0);
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_bed_straw', mode: 'maintain', threshold: 3 } }).ok).toBe(true);
    keepStudies(w, apply(w));
    expect(reader.study('ws_wood_furnace')?.orderedAt).toBe(carpenter);
    expect(reader.ordersOf(carpenter)[0]?.recipe).toBeLessThan(0);
    expect(reader.globalOrders()).toHaveLength(0);
  });

  it('puts a workshop study order back before the script\'s own orders, once', () => {
    const w = world('t1229-keep-local');
    const reader = w.readers.of<WorkshopsReader>('12');
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_bed_straw', mode: 'maintain', threshold: 3 } }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: carpenter, order: { studyId: 'ws_wood_furnace' } }).ok).toBe(true);
    expect(reader.ordersOf(carpenter)[1]?.recipe).toBeLessThan(0);
    keepStudies(w, apply(w));
    expect(reader.ordersOf(carpenter)[0]?.recipe).toBeLessThan(0);
    expect(reader.ordersOf(carpenter)[1]?.recipe).toBeGreaterThanOrEqual(0);
  });

  it('orders again a study an order waits on, when its order went with its workshop', () => {
    const w = world('t1229-keep-lost');
    const reader = w.readers.of<WorkshopsReader>('12');
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    // A recipe not worked out: `command` orders its study at the carpenter's, and the order waits.
    const recipe = reader.studiesAt('carpenter').map((id) => w.game.registry.table<{ id: string; recipes?: string[] }>('studies').byId(id))
      .find((row) => row?.recipes !== undefined)!;
    const recipeId = recipe.recipes![0]!;
    expect(reader.knowsRecipe(recipeId)).toBe(false);
    command(w, { type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId, mode: 'once', remaining: 1 } }, ['precondition_failed']);
    expect(reader.study(recipe.id)?.orderedAt).toBe(carpenter);
    // The carpenter's is taken down: its orders go with it.
    const index = reader.ordersOf(carpenter).findIndex((o) => o.recipe < 0);
    expect(w.game.world.applyCommand({ type: 'RemoveWorkOrder', workshopId: carpenter, index }).ok).toBe(true);
    expect(reader.study(recipe.id)?.orderedAt).toBeNull();
    w.step(100);
    keepStudies(w, apply(w));
    expect(reader.study(recipe.id)?.orderedAt).toBe(carpenter);
  });

  it('gives an order waiting on a study to the workshop that stands now, once the study is done', () => {
    const w = world('t1229-keep-moved');
    const reader = w.readers.of<WorkshopsReader>('12');
    const studies = (w.game.world.scheduler.byId('12') as WorkshopsSystem).operator.studies;
    studies.complete('ws_forge');
    const old = built(w, 'forge', w.index(10, 10, Z));
    const kit = { type: 'AddWorkOrder' as const, workshopId: old, order: { recipeId: 'forge_short_sword', mode: 'maintain', threshold: 3, materialFilter: 'iron', priority: 2 } };
    expect(command(w, kit, ['precondition_failed']).ok).toBe(false);
    // The script moves the forge: the old one goes, a new one stands.
    w.game.world.entities.destroy(old);
    const moved = built(w, 'forge', w.index(20, 10, Z));
    studies.complete('forge_blades');
    command(w, { type: 'SetTraffic', tiles: [w.index(1, 1, Z)], mode: 'normal' });
    command(w, { type: 'SetTraffic', tiles: [w.index(1, 1, Z)], mode: 'normal' });
    expect(reader.ordersOf(moved).filter((o) => o.recipe === w.game.registry.table('recipes').index('forge_short_sword'))).toHaveLength(1);
  });

  it('gives an order waiting on a study in the place it was asked for, ahead of orders given since', () => {
    const w = world('t1229-keep-place');
    const reader = w.readers.of<WorkshopsReader>('12');
    const studies = (w.game.world.scheduler.byId('12') as WorkshopsSystem).operator.studies;
    const recipes = w.game.registry.table('recipes');
    studies.complete('ws_forge');
    const forge = built(w, 'forge', w.index(10, 10, Z));
    const add = (recipeId: string) => command(w, { type: 'AddWorkOrder', workshopId: forge, order: { recipeId, mode: 'maintain', threshold: 3, materialFilter: 'iron' } }, ['precondition_failed']);
    expect(reader.knowsRecipe('forge_helm')).toBe(true);
    expect(add('forge_helm').ok).toBe(true);
    expect(add('forge_short_sword').ok).toBe(false);
    expect(add('forge_pick').ok).toBe(true);
    studies.complete('forge_blades');
    command(w, { type: 'SetTraffic', tiles: [w.index(1, 1, Z)], mode: 'normal' });
    const names = reader.ordersOf(forge).filter((o) => o.recipe >= 0).map((o) => recipes.idOf(o.recipe));
    expect(names).toEqual(['forge_helm', 'forge_short_sword', 'forge_pick']);
  });
});
