/**
 * T-1400: 16 § Fleeing and morale in combat. A cornered or caught civilian fights until a critical need
 * or 10's civilian combat timeout ends it; the blood rule (`fleeBloodPercent`, else `FLEE_BLOOD_PERCENT`)
 * is for animals and hostiles. The combat loop ran it for every creature that is not a soldier on duty,
 * dwarves included, so below half its blood a caught dwarf dropped its target every tick and stood
 * while its attacker kept hitting it.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z, buildFlatTestMap } from '@app/headless';
import { C, type Attributes } from '@core/components';
import type { EntityId } from '@core/types';
import { FLEE_BLOOD_PERCENT } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;

function setBloodPercent(w: TestWorld, id: EntityId, percent: number): void {
  const e = w.game.world.entities;
  const body = e.get(id, C.Body)!;
  e.add(id, C.Body, { ...body, blood: Math.floor((body.maxBlood * percent) / 100) });
}

describe('T-1400 a caught civilian below half its blood keeps fighting', () => {
  it('keeps its target and strikes back; it does not flee by the blood rule', () => {
    const w = new TestWorld({ seed: 't1400-caught', registry, map: buildFlatTestMap(registry, 96, 96), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
    const at = w.index(41, 40, Z);
    const dwarf = w.spawnDwarf({ at, name: 'Norna Thunderstair' });
    const e = w.game.world.entities;
    const piece = (type: string, material = 'steel'): EntityId => {
      const id = w.spawnItem(type, material, at);
      e.add(id, C.Item, { ...e.get(id, C.Item)!, carriedBy: dwarf });
      return id;
    };
    const equip = e.get(dwarf, C.Equipment);
    e.add(dwarf, C.Equipment, {
      weapon: piece('short_sword', 'copper'), shield: 0, quiver: 0,
      clothing: equip?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 },
      armor: { head: piece('helm'), body: piece('breastplate'), arms: piece('gauntlets'), legs: piece('greaves'), feet: piece('metal_boots') },
    });
    // A weak cave crawler (as fast as she is or faster) that has caught her.
    const crawler = w.spawnCreature('cave_crawler', w.index(40, 40, Z), 'hostile:cavern');
    e.add(crawler, C.Attributes, { ...(e.get(dwarf, C.Attributes) as Attributes), str: 10 });
    e.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    const combat = w.game.world.services.combat!;
    combat.setTarget(crawler, dwarf);
    w.until(() => combat.targetOf(dwarf) === crawler, 400);
    expect(combat.targetOf(dwarf), 'she was caught and fights back').toBe(crawler);

    // Below FLEE_BLOOD_PERCENT, still conscious.
    setBloodPercent(w, dwarf, FLEE_BLOOD_PERCENT - 5);
    const since = w.tick;
    const blows: number[] = [];
    w.game.world.onEvents((events) => {
      for (const ev of events) if (ev.type === 'AttackResolved' && ev['attackerId'] === dwarf) blows.push(w.tick);
    });
    let held = true;
    for (let k = 0; k < 120 && e.alive(dwarf) && e.alive(crawler); k += 1) {
      w.step(1);
      if (e.get(dwarf, C.Body)?.conscious === true && combat.targetOf(dwarf) !== crawler) held = false;
    }
    expect(w.events('CreatureFled').filter((ev) => ev['id'] === dwarf && w.tick >= since), 'no blood-rule flight').toEqual([]);
    expect(held, 'she keeps her target').toBe(true);
    expect(blows.length, 'she strikes back').toBeGreaterThan(0);
  }, 60_000);

  /** A hostile beside a dwarf it fights, with less than `FLEE_BLOOD_PERCENT` of its blood left, or `percent`. */
  function wounded(species: string, faction: string, role: string, percent = FLEE_BLOOD_PERCENT - 5): { w: TestWorld; dwarf: EntityId; foe: EntityId } {
    const w = new TestWorld({ seed: 't1400-dead', registry, map: buildFlatTestMap(registry, 96, 96), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
    const dwarf = w.spawnDwarf({ at: w.index(41, 40, Z) });
    const foe = w.spawnCreature(species, w.index(40, 40, Z), faction);
    w.game.world.entities.add(foe, C.Hostile, { partyId: 0, role, behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    w.game.world.services.combat!.setTarget(foe, dwarf);
    setBloodPercent(w, foe, percent);
    return { w, dwarf, foe };
  }

  it.each([
    ['of no flee value of its own', 'elf', 'hostile:wildwood', FLEE_BLOOD_PERCENT - 5],
    ['below its own flee value', 'gloam_warrior', 'hostile:gloam', 35],
  ])('a hostile %s still flees', (_what, species, faction, percent) => {
    const { w, dwarf, foe } = wounded(species, faction, 'melee', percent);
    w.step(2);
    expect(w.events('CreatureFled').some((ev) => ev['id'] === foe && ev['from'] === dwarf)).toBe(true);
    expect(w.game.world.services.combat!.targetOf(foe)).toBe(0);
  });

  it('a mindless one, the restless dead, fights on (T-1486)', () => {
    const { w, foe } = wounded('restless_dead', 'hostile:undead', 'restless');
    w.until(() => w.events('AttackResolved').some((ev) => ev['attackerId'] === foe), 200);
    w.step(20);
    expect(w.events('CreatureFled').filter((ev) => ev['id'] === foe)).toEqual([]);
    expect(w.events('HostileFled').filter((ev) => ev['id'] === foe)).toEqual([]);
  });
});
