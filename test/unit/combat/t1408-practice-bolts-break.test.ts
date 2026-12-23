/**
 * T-1408: 16 § Training: a practice shot breaks its missile at `TRAIN_BREAK_PERMILLE` (5%), not at
 * combat's `AMMO_BREAK_PERMILLE` (20%), so drill no longer drains a fortress's bolts.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import { TRAIN_SHOTS } from '@systems/combat/constants';
import { findAmmoForShooter } from '@systems/combat/ranged';
import { stepTraining } from '@systems/combat/training';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1408 archery practice breaks about one shot in twenty', () => {
  it('200 practice shots break about 5% of their bolts', () => {
    const w = new TestWorld({ seed: 't1408-practice', world: 'flat-test', embark: 'none' });
    const at = w.index(30, 30, 32);
    const soldier = w.spawnDwarf({ at, ageYears: 30 });
    const ctx: TickContext = { world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor('16'),
      terrain: w.game.world.services.terrain, jobs: w.game.world.services.jobs, spawn: w.game.world.services.spawn,
      tick: w.tick, readers: w.readers, emit: (event) => w.game.world.emit(event), register: {} as never };
    const targetTile = w.index(31, 30, 32);
    w.build('archery_target', targetTile, 'oak');
    const barracks = w.zone('barracks', [at, targetTile]);
    w.spawnItem('crossbow', 'oak', at);
    w.spawnItem('quiver', 'leather', at);
    w.spawnItem('bolt', 'iron', at, 25);
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Archers' })).toEqual({ ok: true });
    const squadId = w.game.world.entities.with(C.Squad)[0]!;
    w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId, equipment: { ranged: true } });
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier] });
    w.game.world.applyCommand({ type: 'SetZoneSetting', zoneId: barracks, key: 'squad', value: squadId });
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' });
    const e = w.game.world.entities;
    const ammo = findAmmoForShooter(e, w.game.registry, soldier, 'bolt');
    expect(ammo).not.toBe(0);
    // A deep quiver, so 40 sessions of TRAIN_SHOTS never run dry (the count only, for this test).
    e.get(ammo, C.Item)!.count = 1000;
    const sessions = 40;
    for (let s = 0; s < sessions; s += 1) stepTraining(ctx, w.game.world.rngFor('16'), new Map(), 'calm');
    const shots = 1000 - e.get(ammo, C.Item)!.count;
    expect(shots).toBe(sessions * TRAIN_SHOTS);
    let landed = 0;
    for (const id of e.with(C.Item)) {
      const p = e.get(id, C.Position);
      if (p !== undefined && w.index(p.x, p.y, p.z) === targetTile && e.get(id, C.Item)!.type === e.get(ammo, C.Item)!.type) landed += e.get(id, C.Item)!.count;
    }
    const broken = shots - landed;
    // 5% of 200 is 10; combat's 20% would be about 40.
    expect(broken).toBeGreaterThanOrEqual(3);
    expect(broken).toBeLessThanOrEqual(20);
  });
});
