/**
 * T-1920: Add order names the best hand at a thing of dear metal (`panels.md` § Add order, Who makes it). And two small mends of
 * play-test 72: a creature of the Deep in the hole of its vein is "at the vein" (16 § Combat log), and Stocks finds a lamp.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { DwarvesReader } from '@systems/dwarves';
import type { ThreatsReader } from '@systems/threats';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { drawOrdersPanel, OrdersPanel } from '@ui/panels/orders';
import { StocksPanel } from '@ui/panels/stocks';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const ctxOf = (w: TestWorld): PanelContext => ({ readers: w.readers, registry: w.game.registry, strings, submit: () => {}, notice: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false });

describe('T-1920 who makes the dear thing', () => {
  function setup() {
    const w = new TestWorld({ seed: 't1920', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const forge = w.build('forge', w.index(15, 15, Z));
    const names = ['Torfi Oakdelve', 'Asa Ironvein', 'Liv Stonesong'];
    const ids = names.map((name, k) => w.spawnDwarf({ at: w.index(10 + k, 10, Z), name }));
    w.step(1);
    const orders = new OrdersPanel();
    const ctx = ctxOf(w);
    orders.openPicker(ctx, { workshopId: forge });
    const recipe = orders.pickerRecipes(ctx).find((r) => r.quality && r.outputs[0]?.item === 'axe');
    if (recipe === undefined) throw new Error('no axe');
    const levels = [6, 2, 0];
    const dwarves = w.readers.of<DwarvesReader>('10');
    const real = dwarves.skill.bind(dwarves);
    vi.spyOn(dwarves, 'skill').mockImplementation((id, skill) => (skill === recipe.skill ? levels[ids.indexOf(id)] ?? 0 : real(id, skill)));
    const labor = w.game.registry.table<{ id: string; labor: string }>('skills').byId(recipe.skill)?.labor as string;
    for (const id of ids) w.setLabor(id, labor, true);
    orders.openPicker(ctx, { workshopId: forge, recipeId: recipe.id });
    return { w, forge, ids, orders, ctx, recipe, levels };
  }

  it('of steel it says who may make it and who is best, of iron nothing; with a worker set, who it is', () => {
    const { w, forge, ids, orders, ctx, recipe, levels } = setup();
    orders.picker.material = 'iron';
    expect(orders.pickerMaker(ctx, orders.pickerRecipe(ctx))).toBeNull();
    orders.picker.material = 'steel';
    const skill = w.game.registry.table<{ id: string; name: string }>('skills').byId(recipe.skill)?.name ?? '';
    const said = `Made by anyone, ${skill} 0 to 6. Best: Torfi Oakdelve, [w] at the workshop.`;
    expect(orders.pickerMaker(ctx, orders.pickerRecipe(ctx))).toBe(said);
    const on = surface(60, 44);
    drawOrdersPanel(on, { col: 0, row: 0, cols: 60, rows: 44 }, orders, ctx);
    expect(on.lines().map((line) => line.trim()).join(' ').replace(/ +/g, ' ')).toContain(said);
    levels[0] = 0;
    levels[1] = 0;
    expect(orders.pickerMaker(ctx, orders.pickerRecipe(ctx))).toBe(`Made by anyone, ${skill} 0.`);
    levels[1] = 2;
    expect(w.game.world.applyCommand({ type: 'SetWorkshopWorker', workshopId: forge, dwarfId: ids[1] } as never).ok).toBe(true);
    expect(orders.pickerMaker(ctx, orders.pickerRecipe(ctx))).toBe(`Asa Ironvein makes it, ${skill} 2.`);
  });
});

describe('a creature of the Deep in the hole of its vein', () => {
  it('is at the vein, and in the halls once it fights there', () => {
    const w = new TestWorld({ seed: 't1920-vein', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const log = new AnnouncementLog(strings, w.game.registry);
    const at = (x: number): number => w.index(x, 20, Z - 4);
    for (const x of [20, 21, 40, 41]) w.carve(at(x), TileKind.Floor);
    vi.spyOn(w.readers.of<ThreatsReader>('18'), 'emergenceBase').mockReturnValue(at(18));
    const crawler = w.spawnCreature('hollow_crawler', at(20), 'deep');
    const [near, far] = [21, 41].map((x) => w.spawnDwarf({ at: at(x) }));
    const name = (id: number | undefined): string => w.game.world.entities.get(id as number, C.Creature)?.name ?? '';
    const blow = (defenderId: number | undefined): GameEvent => ({ type: 'AttackResolved', attackerId: crawler, defenderId, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 5 }) as unknown as GameEvent;
    const first = log.engage(blow(near), w.readers, 10);
    expect(first?.severity).toBe('danger');
    expect(first?.line.text).toBe(`A hollow crawler is fighting ${name(near)} at the vein.`);
    w.movement.teleport(crawler, at(40));
    log.engage(blow(far), w.readers, 20);
    expect(log.lines.some((line) => line.text.startsWith('A hollow crawler is in the halls!'))).toBe(true);
  });
});

describe('Stocks finds a lamp', () => {
  it('by the word, among the statues', () => {
    const w = new TestWorld({ seed: 't1920-lamp', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnItem('statue', 'glowstone', w.index(12, 12, Z));
    w.spawnItem('statue', 'granite', w.index(13, 12, Z));
    w.step(1);
    const panel = new StocksPanel();
    panel.filter.value = 'lamp';
    const names = (nodes: readonly ReturnType<StocksPanel['visibleForest']>[number][]): string[] => nodes.flatMap((n) => [n.name, ...names(n.children)]);
    const found = names(panel.visibleForest(ctxOf(w)));
    expect(found).toContain('glowstone lamp ×1');
    expect(found.join()).not.toContain('granite');
  });
});
