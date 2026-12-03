/**
 * T-871's sweep, seed `three-years-p4-2` at shift 100: a civilian, Norna, sheltering under the hearth
 * alert, was caught by a cave crawler. Her blunt tool did no damage through its shell in 85 hits; its
 * bites mostly glanced off her armour, but a light cut to an arm every few hundred ticks kept the fight
 * from counting as one that harms no one (T-648), and the cut healed at once. She stood in that fight,
 * starving, for five days (`dwarf.frozen-2d`) until she bled out. 16 § Targeting now counts, apart, the
 * ticks since a blow by the creature did damage (`toothlessFor`): a fight it cannot win. A civilian
 * leaves such a fight after `HARMLESS_FIGHT_TICKS` and gives up on that hostile for `GIVE_UP_TICKS`
 * (10 § Behavior selection): it is not caught by it, and does not flee or fight it again, until then.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z, buildFlatTestMap } from '@app/headless';
import { C, type Attributes } from '@core/components';
import type { EntityId } from '@core/types';
import { HARMLESS_FIGHT_TICKS } from '@systems/combat/constants';
import { TargetManager } from '@systems/combat/targets';
import { GIVE_UP_TICKS } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;

/**
 * A civilian in steel holding a maple training sword, which cannot hurt a cave crawler, and a weak crawler
 * that has caught her: its bites glance off the steel but for a light cut to an arm now and then.
 */
function caught(seed: string) {
  const w = new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 96, 96), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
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
    weapon: piece('training_sword', 'maple'), shield: 0, quiver: 0,
    clothing: equip?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 },
    armor: { head: piece('helm'), body: piece('breastplate'), arms: piece('gauntlets'), legs: piece('greaves'), feet: piece('metal_boots') },
  });
  const crawler = w.spawnCreature('cave_crawler', w.index(40, 40, Z), 'hostile:cavern');
  e.add(crawler, C.Attributes, { ...(e.get(dwarf, C.Attributes) as Attributes), str: 20 });
  e.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  w.game.world.services.combat?.setTarget(crawler, dwarf);
  const blows: { attacker: EntityId; amount: number; tick: number }[] = [];
  w.game.world.onEvents((events) => {
    for (const ev of events) {
      if (ev.type === 'AttackResolved' && (ev['attackerId'] === dwarf || ev['attackerId'] === crawler)) {
        blows.push({ attacker: ev['attackerId'] as EntityId, amount: Number(ev['amount'] ?? 0), tick: w.tick });
      }
    }
  });
  return { w, dwarf, crawler, blows };
}

describe('T-871 a civilian gives up a fight it cannot win', () => {
  it('the caught civilian leaves the fight, and does not take it up again for GIVE_UP_TICKS', () => {
    const { w, dwarf, crawler, blows } = caught('t871-crawler');
    const e = w.game.world.entities;
    const fighting = (): boolean => e.get(dwarf, C.Brain)?.activity === 'Fighting';
    w.until(() => fighting(), 400);
    const began = w.tick;
    w.until(() => !fighting() || !e.alive(dwarf), 4 * HARMLESS_FIGHT_TICKS);
    const ended = w.tick;
    expect(e.alive(dwarf), 'she lives').toBe(true);
    const mine = blows.filter((b) => b.attacker === dwarf);
    expect(mine.length, 'she struck back').toBeGreaterThan(5);
    expect(mine.every((b) => b.amount === 0), 'and did no harm').toBe(true);
    // The crawler's bites to her arms did harm, so the fight was not one that harms no one.
    const hurt = blows.filter((b) => b.attacker === crawler && b.amount > 0 && b.tick > began);
    expect(hurt.length, 'the crawler drew blood').toBeGreaterThan(0);
    expect(ended - began, 'she fought until her blows had done nothing for the span').toBeGreaterThanOrEqual(HARMLESS_FIGHT_TICKS - 20);
    expect(ended - began).toBeLessThan(HARMLESS_FIGHT_TICKS + 100);
    expect(w.events('FightGivenUp').some((ev) => ev['id'] === dwarf && ev['hostileId'] === crawler)).toBe(true);
    // The crawler still bites her; she neither fights it nor runs from it while she has given up.
    const since = w.tick;
    let refought = false;
    while (w.tick < since + GIVE_UP_TICKS - 50 && e.alive(dwarf)) {
      w.step(10);
      if (fighting() || e.get(dwarf, C.Brain)?.behavior === 'flee') refought = true;
    }
    expect(refought, 'she does not take the fight up again').toBe(false);
  }, 60_000);

  it('the count of a fight it cannot win starts at the target and again at each harmful blow it strikes', () => {
    const w = new TestWorld({ seed: 't871-count', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const a = w.spawnDwarf({ at: w.index(30, 30, Z) });
    const b = w.spawnCreature('badger', w.index(31, 30, Z), 'wild');
    const targets = new TargetManager(w.game.world.entities);
    targets.setTarget(a, b);
    targets.refreshHarmless(100);
    targets.harmed(a, 200, false);
    expect(targets.harmlessFor(a, 400), 'a blow on it').toBe(200);
    expect(targets.toothlessFor(a, 400), 'is not a blow by it').toBe(300);
    targets.harmed(a, 450, true);
    expect(targets.toothlessFor(a, 500)).toBe(50);
    expect(targets.harmlessFor(a, 500)).toBe(50);
    targets.setTarget(a, 0);
    expect(targets.toothlessFor(a, 600)).toBe(0);
  });
});
