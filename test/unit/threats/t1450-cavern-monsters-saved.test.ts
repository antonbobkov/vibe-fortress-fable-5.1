/**
 * T-1450: 18 saved nothing of its cavern monsters and rebuilt them at a load from the `Hostile`
 * components: in entity-slot order, not the order they spawned (and wander, drawing on 18's
 * stream); their cavern from the level they stand on; their return clock at 0. A monster of cavern 2
 * up on cavern 1's level, 500 ticks without a target, loaded as one of cavern 1 that had just begun
 * to wait. 18 § State: `cavernMonsters` keeps each one's cavern, lair and clock in spawn order.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SPEC, buildFlatTestMap } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { CAVERN_1_Z_MAX } from '@core/constants';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = CAVERN_1_Z_MAX;

type Info = { tier: number; species: string; lairTile: number; noTargetTicks: number };
const infoOf = (system: unknown): Map<EntityId, Info> => (system as { monsterInfo: Map<EntityId, Info> }).monsterInfo;

describe('T-1450 the cavern monsters are saved as they are', () => {
  it('two crawlers spawned against their slot order, one of cavern 2 out of its band: the same after a load, and 200 ticks on', () => {
    const w = new TestWorld({ seed: 't1450', registry, map: buildFlatTestMap(registry, 64, 64), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
    w.digRoom(10, 20, Z, 12, 8);
    const early = w.index(12, 22, Z);
    const late = w.index(18, 25, Z);
    const lowSlot = w.spawnCreature('cave_crawler', late, 'hostile:cavern');
    const highSlot = w.spawnCreature('cave_crawler', early, 'hostile:cavern');
    expect(highSlot).toBeGreaterThan(lowSlot);
    for (const id of [lowSlot, highSlot]) {
      w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    }
    // The monster in the higher slot spawned first, a monster of cavern 2 that came up and has waited 500 ticks.
    const info = infoOf(w.game.world.scheduler.byId('18'));
    info.set(highSlot, { tier: 2, species: 'cave_crawler', lairTile: early, noTargetTicks: 500 });
    info.set(lowSlot, { tier: 1, species: 'cave_crawler', lairTile: late, noTargetTicks: 40 });
    w.step(1);

    const loaded = roundTrip(w.game).game;
    const before = [...info];
    expect([...infoOf(loaded.world.scheduler.byId('18'))]).toEqual(before);
    expect(before[0]?.[1].tier).toBe(2);
    expect(loaded.hash()).toBe(w.hash());
    w.step(200);
    loaded.step(200);
    expect(loaded.hash()).toBe(w.hash());
  });
});
