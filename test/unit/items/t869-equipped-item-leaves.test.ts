/**
 * T-869: an item leaves its wearer's `Equipment` whenever it is dropped, put away or taken by another
 * creature (16 § Equipment, 13 § Placement and pickup). Before, only the paths that knew they held
 * worn gear cleared the slot. On `three-years-p4-1` (day 305) a soldier crushed to death lost both arms;
 * the squads' look in the same tick dropped his sword and shield and two others took them up, then the
 * corpse, made from the death event's list, dropped both again from their new wearers, whose slots
 * still named them.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { BODY_SLOTS, type EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { CombatReader } from '@systems/combat/reader';
import type { ItemsReader } from '@systems/items';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function armedSoldier(seed: string): { w: TestWorld; soldier: EntityId; sword: EntityId; shield: EntityId; helm: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const soldier = w.spawnDwarf({ at: w.index(30, 30, Z) });
  w.setLabor(soldier, 'hauling', false);
  const sword = w.spawnItem('short_sword', 'iron', w.index(20, 20, Z));
  const shield = w.spawnItem('shield', 'iron', w.index(20, 21, Z));
  const helm = w.spawnItem('helm', 'iron', w.index(20, 22, Z));
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier] });
  w.step(2);
  const eq = w.game.world.entities.get(soldier, C.Equipment);
  expect([eq?.weapon, eq?.shield, eq?.armor.head]).toEqual([sword, shield, helm]);
  return { w, soldier, sword, shield, helm };
}

function context(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    world,
    registry: world.registry,
    rng: world.rngFor('16'),
    readers: world.readers,
    register: world.registrations,
    tick: world.calendar.tick,
    emit: (event: GameEvent) => world.emit(event),
    terrain: world.services.terrain,
    jobs: world.services.jobs,
    spawn: world.services.spawn,
  };
}

function equipFindings(w: TestWorld): string[] {
  return checkInvariants(w.game).filter((f) => f.inv.startsWith('equip.')).map((f) => `${f.inv} ${f.cls}`);
}

describe('T-869 an item leaves its wearer\'s equipment', () => {
  it('when it is dropped, put in a container or taken by another creature', () => {
    const { w, soldier, sword, shield, helm } = armedSoldier('t869-leaves');
    const entities = w.game.world.entities;
    const items = w.readers.of<ItemsReader>('13');
    const other = w.spawnDwarf({ at: w.index(31, 30, Z) });
    const bin = w.spawnItem('bin', 'oak', w.index(32, 30, Z));

    // Dropped where the soldier stands: the weapon slot is empty, the shield and helm still worn.
    w.items.dropAt(sword, w.index(30, 30, Z));
    expect(entities.get(soldier, C.Equipment)?.weapon).toBe(0);
    expect(entities.get(soldier, C.Equipment)?.shield).toBe(shield);
    // Taken up by another creature.
    w.items.attachToCarrier(shield, other);
    expect(items.get(shield)?.carriedBy).toBe(other);
    expect(entities.get(soldier, C.Equipment)?.shield).toBe(0);
    // Put away in a container.
    expect(w.items.putIn(helm, bin)).toBe(true);
    expect(entities.get(soldier, C.Equipment)?.armor.head).toBe(0);
    expect(equipFindings(w)).toEqual([]);
  });

  it('is claimed by one soldier only: a slot an older save left naming a loose item gives it up', () => {
    const { w, soldier, sword } = armedSoldier('t869-stale');
    const entities = w.game.world.entities;
    const recruit = w.spawnDwarf({ at: w.index(31, 30, Z) });
    w.setLabor(recruit, 'hauling', false);
    // The sword lies loose and unowned while the soldier's slot still names it, as an older save had it.
    w.items.dropAt(sword, w.index(30, 30, Z));
    w.items.setOwner(sword, 0);
    entities.get(soldier, C.Equipment)!.weapon = sword;
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier, recruit] });
    w.step(2);
    expect(entities.get(recruit, C.Equipment)?.weapon).toBe(sword);
    expect(w.readers.of<ItemsReader>('13').get(sword)?.carriedBy).toBe(recruit);
    expect(entities.get(soldier, C.Equipment)?.weapon).toBe(0);
    expect(equipFindings(w)).toEqual([]);
  });

  it('is cleared on load from a slot an older save left naming gear its wearer no longer holds', () => {
    const { w, soldier, sword, shield, helm } = armedSoldier('t869-load');
    const thief = w.spawnDwarf({ at: w.index(31, 30, Z) });
    const bin = w.spawnItem('bin', 'oak', w.index(32, 30, Z));
    // An older save: the sword on the ground, the shield carried off by another, the helm in a bin,
    // and the soldier's slots still naming all three.
    w.items.dropAt(sword, w.index(30, 30, Z));
    w.items.attachToCarrier(shield, thief);
    w.items.putIn(helm, bin);
    const eq = w.game.world.entities.get(soldier, C.Equipment)!;
    Object.assign(eq, { weapon: sword, shield });
    eq.armor.head = helm;
    expect(equipFindings(w).length).toBe(3);
    const loaded = roundTrip(w.game).game;
    const after = loaded.world.entities.get(soldier, C.Equipment);
    expect([after?.weapon, after?.shield, after?.armor.head]).toEqual([0, 0, 0]);
    expect(checkInvariants(loaded).filter((f) => f.inv.startsWith('equip.'))).toEqual([]);
  });

  it('stays with the soldier that took it up from the lost arms of a dying soldier, when the corpse is made', () => {
    const { w, soldier, sword, shield } = armedSoldier('t869-corpse');
    const entities = w.game.world.entities;
    const items = w.readers.of<ItemsReader>('13');
    const recruit = w.spawnDwarf({ at: w.index(31, 30, Z) });
    w.setLabor(recruit, 'hauling', false);
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier, recruit] });
    w.step(2);
    expect(entities.get(recruit, C.Equipment)?.weapon ?? 0).toBe(0);
    // The soldier is crushed: both arms gone and dead in one blow. An item made in the same tick
    // (rubble) has the squads look at their kit before the corpse is made from the death's list.
    const body = entities.get(soldier, C.Body)!;
    for (const arm of ['left_arm', 'right_arm'] as const) {
      const part = body.parts[BODY_SLOTS.indexOf(arm)]!;
      part.hp = 0;
      part.destroyed = true;
    }
    w.spawnItem('stone_block', 'granite', w.index(25, 25, Z));
    killCreature(context(w), soldier, 'killed');
    w.step(2);
    expect(w.events('CreatureDied').some((e) => e['id'] === soldier)).toBe(true);
    // The recruit took up the sword and the shield and keeps them; the corpse did not take them back.
    expect(entities.get(recruit, C.Equipment)?.weapon).toBe(sword);
    expect(entities.get(recruit, C.Equipment)?.shield).toBe(shield);
    expect(items.get(sword)?.carriedBy).toBe(recruit);
    expect(items.get(shield)?.carriedBy).toBe(recruit);
    expect(equipFindings(w)).toEqual([]);
  });

  it('is kept when its own wearer takes it up again', () => {
    const { w, soldier, sword } = armedSoldier('t869-keeps');
    w.items.attachToCarrier(sword, soldier);
    expect(w.game.world.entities.get(soldier, C.Equipment)?.weapon).toBe(sword);
    expect(equipFindings(w)).toEqual([]);
  });
});
