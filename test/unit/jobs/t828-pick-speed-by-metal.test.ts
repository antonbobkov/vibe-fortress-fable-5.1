/**
 * T-828: better metals make better picks. 11 § Job steps: a job that needs a pick or an axe adds
 * its work at the `toolMult` of the tool's metal (`minerals-and-metals.md` § Metals): an iron pick
 * digs at the documented times, a copper one at 0.85 of iron's pace, a deepsilver one at 1.3; the
 * axe chops the same way. The item's view says it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { RngStream, seedFor } from '@core/rng';
import { contentRegistry } from '@content/loader';
import { IMMIGRANT_TOOL_METAL } from '@systems/immigration/constants';
import { guaranteedSize, planWave } from '@systems/immigration/waves';
import type { EntityId } from '@core/types';
import { IRON_TOOL_PERMILLE, toolPermilleOf } from '@systems/jobs';
import { toolPaceLine } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

function only(w: TestWorld, dwarf: EntityId, on: string[]): void {
  for (const name of w.game.world.registry.table('labors').ids()) w.setLabor(dwarf, name, on.includes(name));
}

/** The ticks a novice spends working one designation with a tool of `metal` in hand. */
function workTicks(tool: 'pick' | 'axe', metal: string): number {
  const w = new TestWorld({ seed: 't828-pace', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const dwarf = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Urist' });
  only(w, dwarf, [tool === 'pick' ? 'mining' : 'woodcutting']);
  w.setSkill(dwarf, tool === 'pick' ? 'mining' : 'woodcutting', 0);
  const item = w.spawnItem(tool, metal, w.index(12, 10, Z));
  world.services.items!.attachToCarrier(item, dwarf);
  world.entities.add(dwarf, C.Worker, { ...world.entities.get(dwarf, C.Worker)!, toolId: item });
  const target = w.index(14, 10, Z);
  const materials = w.game.registry.table('materials');
  w.map.setKind(target, tool === 'pick' ? TileKind.Wall : TileKind.Tree, materials.index(tool === 'pick' ? 'granite' : 'pine'));
  w.step(2);
  expect(world.applyCommand({ type: 'Designate', kind: tool === 'pick' ? 'dig' : 'chop', tiles: [target], priority: 5 })).toEqual({ ok: true });
  let started = -1;
  w.until(() => {
    if (started < 0 && w.events('JobStarted').length > 0) started = w.tick;
    return w.events('JobCompleted').length > 0;
  }, 2000);
  expect(started, 'the job started').toBeGreaterThan(0);
  expect(w.events('JobCompleted').length, 'the job completed').toBe(1);
  return w.tick - started;
}

describe('T-828 a pick or an axe works at its metal\'s pace', () => {
  it('reads each metal\'s toolMult: iron 1000, copper 850, bronze 950, steel 1150, deepsilver 1300', () => {
    const registry = new TestWorld({ seed: 't828-rows', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' }).game.registry;
    const materials = registry.table('materials');
    const pace = (id: string): number => toolPermilleOf(registry, materials.index(id));
    expect(pace('iron')).toBe(IRON_TOOL_PERMILLE);
    expect(pace('copper')).toBe(850);
    expect(pace('bronze')).toBe(950);
    expect(pace('steel')).toBe(1150);
    expect(pace('deepsilver')).toBe(1300);
    // A material with no metal row (a stone) works at iron's pace.
    expect(pace('granite')).toBe(IRON_TOOL_PERMILLE);
  });

  it('a copper pick digs slower and a deepsilver one faster than an iron one, by their toolMult', () => {
    const iron = workTicks('pick', 'iron');
    const copper = workTicks('pick', 'copper');
    const steel = workTicks('pick', 'steel');
    const deepsilver = workTicks('pick', 'deepsilver');
    // A novice digs granite (hardness 150) in DIG_BASE_TICKS × 1.5 = 90 ticks with an iron pick, as before.
    expect(iron).toBe(90);
    // The others take iron's time over their pace, to within the tick that completes the work.
    for (const [ticks, mult] of [[copper, 0.85], [steel, 1.15], [deepsilver, 1.3]] as const) {
      expect(Math.abs(ticks - iron / mult), `${ticks} ticks at ×${mult}`).toBeLessThanOrEqual(1);
    }
    expect(copper).toBeGreaterThan(iron);
    expect(deepsilver).toBeLessThan(steel);
    expect(steel).toBeLessThan(iron);
  });

  it('the axe chops at its metal\'s pace too', () => {
    const iron = workTicks('axe', 'iron');
    const copper = workTicks('axe', 'copper');
    expect(Math.abs(copper - iron / 0.85)).toBeLessThanOrEqual(1);
  });

  it('the item view says it: "Digs 15% slower than an iron pick." and nothing for iron', () => {
    const w = new TestWorld({ seed: 't828-ui', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = w.index(12, 10, Z);
    const line = (type: string, metal: string): string | null => toolPaceLine(w.readers, w.game.registry, strings, w.spawnItem(type, metal, at));
    expect(line('pick', 'copper')).toBe('Digs 15% slower than an iron pick.');
    expect(line('pick', 'deepsilver')).toBe('Digs 30% faster than an iron pick.');
    expect(line('pick', 'iron')).toBeNull();
    expect(line('axe', 'steel')).toBe('Chops 15% faster than an iron axe.');
    expect(line('helm', 'copper')).toBeNull();
  });
});

describe('T-828 an immigrant brings an iron pick or axe', () => {
  it('a miner or woodcutter arriving while the fortress is short of the tool carries an iron one (IMMIGRANT_TOOL_METAL)', () => {
    const registry = contentRegistry();
    let seed = '';
    for (let n = 1; n <= 300 && seed === ''; n += 1) {
      const candidate = `t828-tool-${n}`;
      const rng = new RngStream(seedFor(candidate, '21'));
      const size = guaranteedSize(rng, 80);
      if (planWave(registry, rng, size, new Set(), new Set()).some((m) => m.profession === 'miner' || m.profession === 'woodcutter_carpenter')) seed = candidate;
    }
    expect(seed).not.toBe('');
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: 28 * TICKS_PER_DAY - 2 });
    for (let n = 0; n < 7; n += 1) w.spawnDwarf();
    w.until((world) => world.events('ImmigrantsArrived').length > 0, 200);
    w.step(12 * 20);
    const ent = w.game.world.entities;
    const items = w.game.registry.table<{ id: string }>('items');
    const tools = ent.with(C.Item).filter((id) => ['pick', 'axe'].includes(items.byIndex(ent.get(id, C.Item)!.type)?.id ?? ''));
    expect(tools.length, 'an immigrant brought a pick or an axe').toBeGreaterThan(0);
    expect(IMMIGRANT_TOOL_METAL).toBe('iron');
    const iron = w.game.registry.table('materials').index(IMMIGRANT_TOOL_METAL);
    for (const id of tools) expect(ent.get(id, C.Item)!.material).toBe(iron);
  });
});
