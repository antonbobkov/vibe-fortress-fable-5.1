/**
 * The slow ticks of 2026-12-27: what a pass remembers must be what looking again would say.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Equipment } from '@core/components';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import { BODY_SLOTS, type EntityId } from '@core/types';
import { nearestClearTarget, otherFoes } from '@systems/combat/clear-shot';
import type { CombatReader } from '@systems/combat/reader';
import { heldByAll, removeLeavingEquipment } from '@systems/items/leaving';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const arena = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function squad(w: TestWorld, name: string, weaponClass: string, members: readonly EntityId[]): void {
  w.game.world.applyCommand({ type: 'CreateSquad', name });
  const all = w.readers.of<CombatReader>('16').squads();
  const squadId = all[all.length - 1]!.id;
  w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId, equipment: { weaponClass, armor: 'any' } });
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [...members] });
}

function hold(w: TestWorld, id: EntityId, itemId: EntityId): void {
  w.game.world.services.items?.attachToCarrier(itemId, id);
  w.game.world.services.items?.setOwner(itemId, id);
  const old = w.game.world.entities.get(id, C.Equipment);
  const eq: Equipment = {
    weapon: itemId, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: old?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0,
  };
  w.game.world.entities.add(id, C.Equipment, eq);
}

/** Dwarfs with no labor and nothing in hand. */
function idle(w: TestWorld, count: number): EntityId[] {
  return Array.from({ length: count }, (_, k) => {
    const id = w.spawnDwarf({ at: w.index(30 + k, 30, Z) });
    for (const labor of ['mining', 'woodcutting', 'hauling']) w.setLabor(id, labor, false);
    return id;
  });
}

const weapon = (w: TestWorld, id: EntityId): EntityId => w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0;

describe('a pass over the squads\' kit', () => {
  it('gives the second soldier the sword that the first puts down in the same pass', () => {
    const w = arena('slow-hand-down');
    const [first, second] = idle(w, 2) as [EntityId, EntityId];
    squad(w, 'Swords', 'sword', [first, second]);
    w.step(1);
    const old = w.spawnItem('short_sword', 'copper', w.index(30, 30, Z));
    hold(w, first, old);
    const better = w.spawnItem('short_sword', 'steel', w.index(20, 20, Z));
    w.step(1);
    expect(weapon(w, first)).toBe(better);
    expect(weapon(w, second)).toBe(old);
  });

  it('leaves a pick to the miner that has just put its own down for a sword', () => {
    const w = arena('slow-pick');
    const [armless, miner, last, later] = idle(w, 4) as [EntityId, EntityId, EntityId, EntityId];
    // The first looks at the free pick while no miner lacks one, and cannot hold it.
    const body = w.game.world.entities.get(armless, C.Body)!;
    for (const arm of ['left_arm', 'right_arm'] as const) { const part = body.parts[BODY_SLOTS.indexOf(arm)]!; part.hp = 0; part.destroyed = true; }
    squad(w, 'First', 'any', [armless]);
    squad(w, 'Second', 'sword', [miner]);
    squad(w, 'Third', 'any', [last]);
    squad(w, 'Fourth', 'any', [later]);
    w.step(1);
    w.setLabor(miner, 'mining', true);
    hold(w, miner, w.spawnItem('pick', 'iron', w.index(31, 30, Z)));
    w.spawnItem('pick', 'iron', w.index(20, 21, Z));
    const sword = w.spawnItem('short_sword', 'copper', w.index(20, 20, Z));
    w.step(1);
    expect(weapon(w, armless)).toBe(0);
    expect(weapon(w, miner)).toBe(sword);
    // Two lie free then, and one is kept for him.
    expect(weapon(w, last)).not.toBe(0);
    expect(weapon(w, later)).toBe(0);
  });
});

function context(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    world, registry: world.registry, rng: world.rngFor('16'), readers: world.readers, register: world.registrations,
    tick: world.calendar.tick, emit: (event) => world.emit(event), terrain: world.services.terrain, jobs: world.services.jobs, spawn: world.services.spawn,
  };
}

describe('T-1797: the foes gathered once', () => {
  it('name the same target from every tile a held shooter could step to as a search from that tile', () => {
    const w = arena('slow-foes');
    const shooter = w.spawnDwarf({ at: w.index(40, 40, Z) });
    const foes: EntityId[] = [];
    for (let k = 0; k < 24; k += 1) foes.push(w.spawnCreature('gloam_warrior', w.index(28 + (k * 7) % 25, 28 + (k * 11) % 25, Z), 'hostile:gloam'));
    w.spawnDwarf({ at: w.index(42, 42, Z) });
    for (let x = 36; x < 44; x += 2) w.carve(w.index(x, 37, Z), TileKind.Wall);
    const ctx = context(w);
    const held = foes[0] as EntityId;
    const hostile = (_: EntityId, b: EntityId): boolean => foes.includes(b);
    const range = 8;
    const among = otherFoes(ctx, shooter, held, w.index(40, 40, Z), range + 1, hostile);
    const seen = new Set<EntityId>();
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
      const from = w.index(40 + dx, 40 + dy, Z);
      const rayTo = (id: EntityId) => ({ tile: w.movement.tileOf(id), ray: [w.movement.tileOf(id)] });
      const ask = (list?: readonly EntityId[]): EntityId => nearestClearTarget(ctx, shooter, held, range, hostile, () => true, rayTo, true, from, list);
      expect(ask(among)).toBe(ask());
      seen.add(ask());
    }
    expect(seen.has(0)).toBe(false);
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('who leaves with a caravan', () => {
  it('takes what it carries and what it owns, and passes over what is gone or no longer its own', () => {
    const w = arena('slow-leaving');
    const [a, b] = idle(w, 2) as [EntityId, EntityId];
    const items = w.game.world.services.items!;
    const make = (): EntityId => w.spawnItem('short_sword', 'iron', w.index(10, 10, Z));
    const [carried, owned, gone, given, others] = [make(), make(), make(), make(), make()] as [EntityId, EntityId, EntityId, EntityId, EntityId];
    for (const id of [carried, gone, given]) items.attachToCarrier(id, a);
    items.setOwner(owned, a);
    items.attachToCarrier(others, b);
    const held = heldByAll(w.game.world);
    items.destroy(gone, 'test');
    items.attachToCarrier(given, b);
    removeLeavingEquipment(w.game.world, a, [], held);
    const alive = (id: EntityId): boolean => w.game.world.entities.has(id, C.Item);
    expect([carried, owned, gone, given, others].map(alive)).toEqual([false, false, false, true, true]);
  });
});
