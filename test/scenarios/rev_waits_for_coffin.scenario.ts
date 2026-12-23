/** T-1485: a stranger's remains ordered buried wait for a coffin that no dwarf's body needs (14 § Burial, Remains). */
import { expect } from 'vitest';
import { C } from '@core/components';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'rev_waits_for_coffin', milestone: 8, seed: 'rev-waits', world: 'flat-test', embark: 'none', surfaceWildlife: 'none',
  run: (w) => {
    const world = w.game.world;
    const buildings = w.readers.of<BuildingsReader>('14');
    const victim = w.spawnDwarf({ at: w.index(40, 40, 32) });
    const hauler = w.spawnDwarf({ at: w.index(41, 40, 32) });
    const skull = w.spawnItem('skull', 'skull_bone', w.index(46, 40, 32));
    world.services.items?.setName?.(skull, 'Hrolf Notchbrow');
    w.step(2);
    for (const id of [victim, hauler]) expect(world.applyCommand({ type: 'SetLabor', dwarfId: id, labor: 'hauling', on: false }).ok).toBe(true);
    expect(world.applyCommand({ type: 'BuryRemains', itemId: skull })).toEqual({ ok: true });
    w.step(30);
    expect(buildings.remainsOrdered(skull)).toBe('waiting');
    // A coffin stands: the skull's, until a dwarf dies before anyone has begun.
    const first = w.build('coffin', w.index(43, 40, 32), 'granite');
    w.until(() => buildings.remainsOrdered(skull) === 'ready', 60);
    const hp = world.entities.get(victim, C.Body)!.parts[1]!.maxHp;
    world.emit({ type: 'DamageDealt', defenderId: victim, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === victim), 30);
    w.until(() => buildings.remainsOrdered(skull) === 'waiting', 60);
    expect(world.applyCommand({ type: 'SetLabor', dwarfId: hauler, labor: 'hauling', on: true }).ok).toBe(true);
    w.until(() => w.events('Buried').some((e) => e['dwarfId'] === victim), 1500);
    expect(buildings.get(first)?.settings['occupantId']).toBe(victim);
    expect(w.events('RemainsBuried')).toEqual([]);
    expect(buildings.remainsOrdered(skull)).toBe('waiting');
    const second = w.build('coffin', w.index(44, 40, 32), 'granite');
    w.until(() => w.events('RemainsBuried').length > 0, 1500);
    expect(w.events('RemainsBuried')[0]).toMatchObject({ itemId: skull, kind: 'skull', name: 'Hrolf Notchbrow', coffinId: second, tombTier: 'none', byId: hauler });
    expect(buildings.strangerIn(second)).toEqual({ kind: 'skull', name: 'Hrolf Notchbrow' });
    expect(buildings.strangerIn(first)).toBeNull();
    expect(buildings.freeCoffins()).toEqual([]);
    expect(buildings.remainsOrdered(skull)).toBeNull();
    expect(w.readers.of<ItemsReader>('13').get(skull)).toBeUndefined();
  },
};
export default scenario;
