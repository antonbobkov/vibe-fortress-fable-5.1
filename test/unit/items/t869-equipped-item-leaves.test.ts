/**
 * T-869: an item leaves its wearer's `Equipment` whenever it is dropped, put away or taken by another
 * creature (16 § Equipment, 13 § Placement and pickup). Before, only the paths that knew they held
 * worn gear cleared the slot; on `three-years-p4-1` a soldier's shield and another's sword lay on the
 * floor still equipped, and a second soldier fought with the sword.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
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

  it('is kept when its own wearer takes it up again', () => {
    const { w, soldier, sword } = armedSoldier('t869-keeps');
    w.items.attachToCarrier(sword, soldier);
    expect(w.game.world.entities.get(soldier, C.Equipment)?.weapon).toBe(sword);
    expect(equipFindings(w)).toEqual([]);
  });
});
