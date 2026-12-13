/**
 * T-1161 pass 2: a caravan's arrival reads less. Its goods are the merchants' from their creation (13 never looks at
 * one as a fortress good), and the Hillfolk take the caged bandits from the items that hold a creature (13's
 * `occupiedCages`, kept as the items change), not from a scan of every item.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { Registrations, type TickContext } from '@core/system';
import type { ItemsReader } from '@systems/items';
import type { ItemChange } from '@systems/items/api';
import type { TradeSystem } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}

type Core = { listen(listener: (id: EntityId, change: ItemChange) => void): void };

/** A cage on the ground at `x` holding a new creature of `species` (as a cage trap leaves it), or empty. */
function cage(w: TestWorld, x: number, species: string | null, faction = 'bandit'): { cage: EntityId; creature: EntityId } {
  const id = w.spawnItem('cage', 'pine', w.index(x, 30, Z));
  if (species === null) return { cage: id, creature: 0 };
  const creature = w.spawnCreature(species, w.index(x, 31, Z), faction);
  const ent = w.game.world.entities;
  ent.add(creature, C.Creature, { ...ent.get(creature, C.Creature)!, cagedIn: id });
  w.items.setOccupant?.(id, creature);
  return { cage: id, creature };
}

describe('T-1161 a caravan arrival reads less', () => {
  it('creates every good flagged the merchants\', and takes the caged bandits in entity order', () => {
    const w = new TestWorld({ seed: 't1161-arrival', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
    const core = (w.game.world.scheduler.byId('13') as unknown as { core: Core }).core;
    const items = w.readers.of<ItemsReader>('13');
    // Two caged bandits, a caged dog, an empty cage, and a bandit let out again.
    const first = cage(w, 20, 'hillfolk_bandit');
    const dog = cage(w, 22, 'dog', 'wild');
    const empty = cage(w, 24, null);
    const second = cage(w, 26, 'hillfolk_bandit');
    const freed = cage(w, 28, 'hillfolk_bandit');
    w.items.setOccupant?.(freed.cage, 0);
    expect(items.occupiedCages()).toEqual([first.cage, dog.cage, second.cage]);
    expect(items.occupiedCages()).not.toContain(empty.cage);

    const flagsAtCreation = new Map<EntityId, number>();
    core.listen((id, change) => {
      if (change === 'created') flagsAtCreation.set(id, w.game.world.entities.get(id, C.Item)?.flags ?? 0);
    });
    const before = w.game.world.fortress.reputation['hillfolk'] ?? 0;
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    (trade as unknown as { arrive(ctx: TickContext, civ: string): void }).arrive(context(w), 'hillfolk');
    const caravan = trade.serialize().activeCaravan!;

    // Every item the arrival made (goods, packages, cages, the guards' gear) was the merchants' from its creation.
    expect(flagsAtCreation.size).toBeGreaterThan(10);
    for (const [id, flags] of flagsAtCreation) expect([id, flags & ItemFlag.Merchant]).toEqual([id, ItemFlag.Merchant]);
    // The two caged bandits went to the first pack animal, in entity order, the merchants' now; the dog stays.
    const taken = caravan.goods.filter((id) => id === first.cage || id === second.cage);
    expect(taken).toEqual([first.cage, second.cage]);
    for (const id of taken) {
      expect(w.game.world.entities.get(id, C.Item)?.containerId).toBe(caravan.animals[0]);
      expect((w.game.world.entities.get(id, C.Item)?.flags ?? 0) & ItemFlag.Merchant).toBe(ItemFlag.Merchant);
    }
    expect(caravan.goods).not.toContain(dog.cage);
    expect(caravan.goods).not.toContain(freed.cage);
    expect((w.game.world.fortress.reputation['hillfolk'] ?? 0) - before).toBeGreaterThan(0);
  });

  it('keeps the occupied cages through a release, a destruction and a load', () => {
    const w = new TestWorld({ seed: 't1161-occupied', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const a = cage(w, 20, 'hillfolk_bandit');
    const b = cage(w, 22, 'dog', 'wild');
    const c = cage(w, 24, 'hillfolk_bandit');
    const items = (): EntityId[] => w.readers.of<ItemsReader>('13').occupiedCages();
    expect(items()).toEqual([a.cage, b.cage, c.cage]);
    w.items.setOccupant?.(b.cage, 0);
    w.items.destroy(c.cage, 'test');
    expect(items()).toEqual([a.cage]);
    w.items.setOccupant?.(b.cage, b.creature);
    w.step(5);
    const listed = items();
    w.replaceGame(roundTrip(w.game).game);
    expect(items()).toEqual(listed);
    expect(listed).toEqual([a.cage, b.cage]);
  });
});
