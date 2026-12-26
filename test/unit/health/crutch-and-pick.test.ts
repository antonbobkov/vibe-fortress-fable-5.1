/** The review of daily life (2026-12-26): a crutch and a tool are not one or the other. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { HealthReader } from '@systems/health/reader';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

/** A dwarf who lost a leg and lies in his bed until a crutch is brought. */
function oneLegged(seed: string): { w: TestWorld; id: EntityId; crutch: EntityId; speed: () => number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const id = w.spawnDwarf({ at: w.index(20, 20, Z), skills: { mining: 5 } });
  const medic = w.spawnDwarf({ at: w.index(24, 20, Z), skills: { medicine: 8 } });
  for (const labor of ['mining', 'woodcutting', 'hauling']) w.setLabor(medic, labor, false);
  const { entities } = w.game.world;
  entities.get(id, C.Body)!.permanent.push('lost_left_leg');
  const crutch = w.spawnItem('crutch', 'oak', w.index(26, 20, Z));
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'right_leg', damageType: 'blunt', amount: 13 });
  w.spawnItem('splint', 'oak', w.index(26, 21, Z));
  return { w, id, crutch, speed: () => w.readers.of<HealthReader>('17').speedModifier(id) };
}

describe('a crutch and a tool', () => {
  it('a one-legged miner walks on his crutch with the pick in his hand', () => {
    const { w, id, crutch, speed } = oneLegged('crutch-miner');
    expect(speed()).toBe(50);
    const its = w.readers.of<ItemsReader>('13');
    w.until(() => w.events('TreatmentDone').some((e) => e['kind'] === 'give_crutch'), 4 * TICKS_PER_DAY);
    expect(its.get(crutch)?.carriedBy).toBe(id);
    expect(speed()).toBe(75);
    const pick = w.spawnItem('pick', 'iron', w.index(22, 22, Z));
    for (const part of w.game.world.entities.get(id, C.Body)!.parts) part.wounds.length = 0;
    for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 0);
    w.until(() => !w.game.world.entities.has(id, C.Patient), TICKS_PER_DAY);
    const rock = w.index(18, 18, Z);
    w.carve(rock, TileKind.Wall);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 5 }).ok).toBe(true);
    w.until(() => w.game.world.entities.get(id, C.Worker)?.toolId === pick, 2 * TICKS_PER_DAY);
    expect(its.get(crutch)?.carriedBy).toBe(id);
    expect(speed()).toBe(75);
  });

  it('who is given a crutch keeps the tool he holds', () => {
    const { w, id, crutch, speed } = oneLegged('crutch-tool');
    const pick = w.spawnItem('pick', 'iron', w.index(20, 20, Z));
    const { entities, services } = w.game.world;
    services.items!.attachToCarrier(pick, id);
    entities.add(id, C.Worker, { ...entities.get(id, C.Worker)!, toolId: pick });
    // A soldier with nothing else in his hands: the pick is what he fights with, and no rule takes it from him.
    entities.add(id, C.Soldier, { squadId: 0, onDuty: false } as never);
    w.until(() => w.events('TreatmentDone').some((e) => e['kind'] === 'give_crutch'), 4 * TICKS_PER_DAY);
    expect(entities.get(id, C.Worker)?.toolId).toBe(pick);
    expect(w.readers.of<ItemsReader>('13').get(crutch)?.carriedBy).toBe(id);
    expect(speed()).toBe(75);
  });
});
