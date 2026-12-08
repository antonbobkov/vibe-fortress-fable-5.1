/**
 * T-923: the three-year script keeps picks for the miners who dig: one for every MINERS_PER_PICK
 * dwarves with the mining labor outside the squads, at least PICKS_KEPT, never more than such miners.
 * A pick a squad member holds does not count. Short of that, a once order of picks for the shortfall
 * stands first at the forge. On `three-years-p4-2` the standing pick order stood last behind the
 * strong squad's kit orders and the forge made no pick from day 250 to day 670, with 2 picks among up
 * to 41 miners.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { CombatReader } from '@systems/combat';
import { keepPicks, MINERS_PER_PICK, type EconomyState } from '../scenarios/three_years_economy';
import { Z, type FortressState } from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';

function ground(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let y = 10; y <= 30; y += 1) for (let x = 10; x <= 30; x += 1) {
    const t = w.index(x, y, Z);
    w.carve(t, TileKind.Floor, granite);
    w.map.setFlag(t, TileFlag.Grass, false);
  }
  return w;
}

/**
 * `miners` dwarves with the mining labor, the first `soldiers` of them in a squad and each of the
 * first `picks` holding a pick; a built forge with the kit orders of the strong squad, the standing
 * pick order last.
 */
function fort(seed: string, miners: number, soldiers: number, picks: number): { w: TestWorld; state: FortressState; forge: number } {
  const w = ground(seed);
  const dwarves = Array.from({ length: miners }, (_, k) => w.spawnDwarf({ at: w.index(11 + (k % 18), 12 + Math.floor(k / 18), Z) }));
  for (const id of dwarves) w.setLabor(id, 'mining');
  for (const id of dwarves.slice(0, picks)) {
    const pick = w.spawnItem('pick', 'iron', w.movement.tileOf(id));
    w.items.attachToCarrier(pick, id);
    w.game.world.entities.add(id, C.Worker, { jobId: 0, phase: 0, carrying: 0, toolId: pick });
  }
  if (soldiers > 0) {
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: dwarves.slice(0, soldiers) }).ok).toBe(true);
  }
  const forge = w.build('forge', w.index(20, 20, Z), 'granite');
  w.step(1);
  for (const order of [
    { recipeId: 'forge_crossbow', mode: 'once', remaining: 1, materialFilter: 'iron' },
    { recipeId: 'forge_mail_shirt', mode: 'once', remaining: 4, materialFilter: 'steel' },
    { recipeId: 'forge_pick', mode: 'maintain', threshold: 2, materialFilter: 'iron' },
  ]) expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: forge, order: { priority: 5, ...order } }).ok).toBe(true);
  const state = { cx: 20, cy: 20, z: Z, hallZ: Z - 5, placedIds: { forge },
    economy: { phases: new Set<string>(['iron goods']), specialists: {} } as unknown as EconomyState } as unknown as FortressState;
  return { w, state, forge };
}

const orders = (w: TestWorld, forge: number): string[] => {
  const recipes = w.game.registry.table<{ id: string }>('recipes');
  return (w.game.world.entities.get(forge, C.Workshop)?.orders ?? []).map((o) => `${recipes.byIndex(o.recipe)?.id}:${o.mode}:${o.mode === 'once' ? o.remaining : o.threshold}`);
};

describe('T-923 the script keeps picks for its miners', () => {
  it('orders the shortfall first at the forge, ahead of the kit', () => {
    // 24 miners, 2 picks: 24 / MINERS_PER_PICK picks are wanted.
    const { w, state, forge } = fort('t923-short', 24, 0, 2);
    keepPicks(w, state);
    w.step(1);
    const wanted = Math.ceil(24 / MINERS_PER_PICK);
    expect(orders(w, forge)[0]).toBe(`forge_pick:once:${wanted - 2}`);
    expect(orders(w, forge).slice(1)).toEqual(['forge_crossbow:once:1', 'forge_mail_shirt:once:4', 'forge_pick:maintain:2']);
    // Asked again, nothing is added; a kit order put first since is put behind the picks again.
    expect(w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: forge, from: 1, to: 0 }).ok).toBe(true);
    keepPicks(w, state);
    w.step(1);
    expect(orders(w, forge)).toEqual([`forge_pick:once:${wanted - 2}`, 'forge_crossbow:once:1', 'forge_mail_shirt:once:4', 'forge_pick:maintain:2']);
  });

  it('a pick a squad member holds does not count', () => {
    // 14 miners, the first 2 in the squad with the fortress's only 2 picks: 12 miners dig, and want 2.
    const { w, state, forge } = fort('t923-squad', 14, 2, 2);
    keepPicks(w, state);
    w.step(1);
    expect(orders(w, forge)[0]).toBe('forge_pick:once:2');
  });

  it('enough picks: no order', () => {
    const { w, state, forge } = fort('t923-enough', 12, 0, 2);
    keepPicks(w, state);
    w.step(1);
    expect(orders(w, forge)).toEqual(['forge_crossbow:once:1', 'forge_mail_shirt:once:4', 'forge_pick:maintain:2']);
  });
});
