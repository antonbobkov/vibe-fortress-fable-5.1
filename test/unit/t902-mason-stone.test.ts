import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../scenarios/test-world';
import { fortressWitnesses, GATE_WALL_REBUILD_TICKS, GATE_WITNESS_POPULATION, HALL_Z, type FortressState } from '../scenarios/three_years_fortress';
import { COFFIN_WAIT_DAYS, keepMasonStone, MASON_STONE_LOW, masonStone, QUARRY_H, QUARRY_PRIORITY, QUARRY_W, STARVED_LOOKS, stoneInReach } from '../scenarios/three_years_mason';

/**
 * T-902: on `three-years-p4-2` at peril 4 the three-year script's mason had no raw stone in reach
 * from day 450 to the end of Year 6: the digging had all but stopped once the halls stood, and the
 * craftdwarf's stone crafts took the last of it. Its coffins, memorial slabs, blocks and furniture
 * waited, `out_of_reach` because three stones lay shut in under furniture built over them. The script
 * now digs a quarry beside the mason when its stone runs low and makes it a stone stockpile, holds the
 * stone crafts back while the mason is short, and sends the stone coffins to the carpenter.
 */
const z = HALL_Z;

function fortress(seed: string): { w: TestWorld; state: FortressState; mason: number; craftdwarf: number; carpenter: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  // The halls' corridor: the tile behind the second line (cx + 6, cy + 8) is in it.
  w.digRoom(10, 16, z, 20, 5);
  for (let y = 6; y <= 30; y += 1) for (let x = 2; x <= 40; x += 1) w.discover(w.index(x, y, z));
  const mason = w.build('mason', w.index(12, 17, z));
  const craftdwarf = w.build('craftdwarf', w.index(20, 17, z));
  const carpenter = w.build('carpenter', w.index(26, 17, z));
  w.spawnItem('log', 'oak', w.index(16, 19, z), 4);
  w.step(1);
  // The mason's standing blocks, which wait for stone (12 § Operation: `missing_input`).
  const added = w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_block', mode: 'maintain', threshold: 30, priority: 5 } });
  expect(added).toEqual({ ok: true });
  w.step(5);
  const state = {
    cx: 10, cy: 10, z: z + 6, hallZ: z, placedIds: { mason, craftdwarf, carpenter }, economy: { phases: new Set<string>(), specialists: {}, workings: new Set<number>() },
    bedroomPlans: [], dormitories: [], timberTiles: [],
  } as unknown as FortressState;
  return { w, state, mason, craftdwarf, carpenter };
}

/** The next daily look. */
const look = (w: TestWorld, state: FortressState): void => { masonStone(state).day = -1; keepMasonStone(w, state); };

describe('T-902 the three-year script keeps its mason in stone', () => {
  it('digs a quarry beside the mason when its stone runs low, makes it a stone stockpile, and holds the stone crafts back meanwhile', () => {
    const { w, state, mason, craftdwarf } = fortress('t902-quarry');
    const ent = w.game.world.entities;
    expect(ent.get(mason, C.Workshop)?.lastBlockedReason).toBe('missing_input');
    const ms = masonStone(state);
    // Not until the mason has waited for stone on STARVED_LOOKS looks.
    for (let i = 1; i < STARVED_LOOKS; i += 1) look(w, state);
    expect(ms.quarries).toHaveLength(0);
    expect(ent.get(craftdwarf, C.Workshop)?.suspended).toBe(false);
    look(w, state);
    expect(ms.quarries).toHaveLength(1);
    const tiles = ms.quarries[0]!.tiles;
    expect(tiles).toHaveLength(QUARRY_W * QUARRY_H);
    expect(tiles.every((t) => w.map.kindAt(t) === TileKind.Wall && w.map.designationAt(t) !== 0)).toBe(true);
    // Beside the mason's corridor, on its level.
    expect(tiles.every((t) => w.map.zOf(t) === z && Math.abs(w.map.xOf(t) - 13) <= 8)).toBe(true);
    expect(ent.get(craftdwarf, C.Workshop)?.suspended).toBe(true);
    // One quarry at a time.
    look(w, state);
    expect(ms.quarries).toHaveLength(1);
    // Dug, with the stones it dropped, it becomes a stockpile of raw stone, and no quarry follows.
    for (const t of tiles) w.map.setKind(t, TileKind.Floor, w.map.materialAt(t));
    w.spawnItem('raw_stone', 'granite', tiles[0]!, MASON_STONE_LOW + 2);
    w.step(1);
    for (let i = 0; i < STARVED_LOOKS; i += 1) look(w, state);
    look(w, state);
    const zone = ms.quarries[0]!.zoneId;
    expect(zone).toBeGreaterThan(0);
    expect(w.readers.of<BuildingsReader>('14').zone(zone)?.type).toBe('stockpile');
    expect(ms.quarries).toHaveLength(1);
    // The crafts wait until the stone in reach is twice the low mark.
    expect(stoneInReach(w, state.placedIds['mason']!)).toBe(MASON_STONE_LOW + 2);
    expect(ent.get(craftdwarf, C.Workshop)?.suspended).toBe(true);
    w.spawnItem('raw_stone', 'granite', w.index(15, 19, z), MASON_STONE_LOW);
    look(w, state);
    expect(ent.get(craftdwarf, C.Workshop)?.suspended).toBe(false);
    expect(ms.quarries).toHaveLength(1);
  });

  it('sends the stone coffins to the carpenter once the mason has had no stone for days', () => {
    const { w, state, mason, carpenter } = fortress('t902-coffins');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_coffin_stone', mode: 'once', remaining: 3, priority: 5 } }).ok).toBe(true);
    const recipes = w.game.registry.table('recipes');
    for (let i = 1; i < COFFIN_WAIT_DAYS; i += 1) look(w, state);
    expect((w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).some((o) => o.recipe === recipes.index('make_coffin_stone'))).toBe(true);
    look(w, state);
    expect((w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).some((o) => o.recipe === recipes.index('make_coffin_stone'))).toBe(false);
    const first = w.game.world.entities.get(carpenter, C.Workshop)?.orders[0];
    expect(first?.recipe).toBe(recipes.index('make_coffin_wood'));
    expect(first?.remaining).toBe(3);
  });

  it('digs no quarry while the mason has stone to work, however little', () => {
    const { w, state } = fortress('t902-working');
    w.spawnItem('raw_stone', 'granite', w.index(14, 19, z), 3);
    w.step(5);
    for (let i = 0; i < STARVED_LOOKS + 2; i += 1) look(w, state);
    expect(masonStone(state).quarries).toHaveLength(0);
  });

  it('counts only the stone a job at the mason could claim, not a stone shut in under furniture', () => {
    const { w, mason } = fortress('t902-shut-in');
    // T-910: a chest built over a stone moves it off first, so the stone is dropped on the chest's tile after.
    w.build('chest', w.index(16, 20, z));
    w.spawnItem('raw_stone', 'granite', w.index(16, 20, z), 1);
    w.step(1);
    expect(w.readers.of<ItemsReader>('13').available('raw_stone')).toBe(1);
    expect(stoneInReach(w, mason)).toBe(0);
    expect(QUARRY_PRIORITY).toBeLessThan(5);
  });

  it('excuses a gate door the script took down to hang again for GATE_WALL_REBUILD_TICKS, and no longer', () => {
    // On `three-years-p4-3` at shift 50 the iron swap took a gate door down on Year 3's last day.
    const w = new TestWorld({ seed: 't902-gate-swap', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    // T-918: the gate is asked only of a fortress of GATE_WITNESS_POPULATION adults.
    for (let k = 0; k < GATE_WITNESS_POPULATION; k += 1) w.spawnDwarf();
    w.step(10);
    const state = { cx: 20, cy: 20, z: z + 6, hallZ: z, placedIds: {}, economy: { phases: new Set<string>(), specialists: {} },
      gateDoorId: 0, gateDoorId2: 0, gateWallLostTick: 0, squadId: 0 } as unknown as FortressState;
    const doors = (): boolean => fortressWitnesses(w, state, 0).includes('gate doors built');
    expect(doors()).toBe(true);
    state.gateDoorSwapTick = w.tick - GATE_WALL_REBUILD_TICKS + 1;
    expect(doors()).toBe(false);
    state.gateDoorSwapTick = w.tick - GATE_WALL_REBUILD_TICKS;
    expect(doors()).toBe(true);
  });
});
