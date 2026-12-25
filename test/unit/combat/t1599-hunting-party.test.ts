/**
 * T-1599 (play-test 39, finding 4): five archers sent to a wolf at the Calm alert went home one by one for a chat, a
 * seat and a bed, and the one who came to it fought it alone. A kill order holds whom it sent for one watch, as an
 * order at Watch does (10 § Behavior selection, step 5), and the squad gathers within sight of the creature
 * (16 § Squads, Going together).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { MUSTER_WAIT_TICKS, PERCEPTION_RADIUS } from '@systems/combat/constants';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

/** Spearmen at the given columns, a sleeping boar at column 70, and the order to kill it, at Calm. */
function hunt(seed: string, columns: readonly number[], before?: (w: TestWorld, members: EntityId[]) => void) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.zone('stockpile', [w.index(8, 20, Z), w.index(9, 20, Z)]);
  w.spawnItem('easy_meal', 'dimcap', w.index(8, 20, Z), 20);
  const members = columns.map((x) => w.spawnDwarf({ at: w.index(x, 20, Z) }));
  for (const m of members) {
    const spear = w.spawnItem('spear', 'iron', w.index(20, 20, Z), 1, 1);
    w.items.attachToCarrier(spear, m);
    w.items.setOwner(spear, m);
    ent.add(m, C.Equipment, { weapon: spear, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
  }
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Hearthguard' });
  const combat = w.game.world.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  const boar = w.spawnCreature('boar', w.index(70, 20, Z), 'wild');
  ent.add(boar, C.Wild, { ...ent.get(boar, C.Wild)!, state: 'sleep', stateUntil: w.tick + 1_000_000, hungry: false });
  w.step(1);
  before?.(w, members);
  expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: boar } }).ok).toBe(true);
  w.step(3);
  const far = (m: EntityId): number => Math.abs(ent.get(m, C.Position)!.x - ent.get(boar, C.Position)!.x);
  return { w, ent, combat, members, boar, far, squad: (): SquadWithId => combat.squads()[0] as SquadWithId };
}

describe('T-1599 a hunting party goes together', () => {
  it('the first within sight waits for the others, and they fall on the boar together', () => {
    const s = hunt('t1599-together', [50, 40, 30]);
    const [first, , last] = s.members as [EntityId, EntityId, EntityId];
    s.w.until(() => s.far(first) <= PERCEPTION_RADIUS, 400);
    s.w.step(40);
    expect(s.far(first)).toBe(PERCEPTION_RADIUS);
    expect(s.combat.targetOf(first)).toBe(0);
    s.w.until(() => s.combat.targetOf(first) === s.boar, 400);
    expect(s.far(last)).toBeLessThanOrEqual(PERCEPTION_RADIUS);
    expect(s.squad().muster?.closed).toBe(true);
  });

  it('it waits no longer once a foe goes for one of the hall, nor past MUSTER_WAIT_TICKS, twice that for one on the way', () => {
    const struck = hunt('t1599-struck', [57, 20]);
    struck.w.step(10);
    const [first] = struck.members as [EntityId, EntityId];
    expect(struck.combat.targetOf(first)).toBe(0);
    struck.ent.add(struck.boar, C.Position, { ...struck.ent.get(struck.boar, C.Position)!, x: 60 });
    struck.ent.add(struck.boar, C.Wild, { ...struck.ent.get(struck.boar, C.Wild)!, state: 'attack' });
    struck.w.game.world.services.combat?.setTarget(struck.boar, first);
    struck.w.step(1);
    expect(struck.combat.targetOf(first)).toBe(struck.boar);

    // Another beast at a dwarf who is no soldier, far from the boar.
    const other = hunt('t1599-civilian', [57, 20]);
    const civilian = other.w.spawnDwarf({ at: other.w.index(20, 60, Z) });
    const wolf = other.w.spawnCreature('wolf', other.w.index(22, 60, Z), 'wild');
    other.w.step(5);
    other.ent.add(wolf, C.Wild, { ...other.ent.get(wolf, C.Wild)!, state: 'attack' });
    other.w.game.world.services.combat?.setTarget(wolf, civilian);
    other.w.step(1);
    expect(other.squad().muster?.closed).toBe(true);

    // The second is kept where it is, and the first goes in alone in the end: later while the second is on its way.
    const waits = (seed: string, errand: boolean): number => {
      const late = hunt(seed, [57, 20]);
      const [first1, second] = late.members as [EntityId, EntityId];
      const home = { ...late.ent.get(second, C.Position)! };
      let waited = 0;
      while (late.combat.targetOf(first1) === 0 && waited < 3 * MUSTER_WAIT_TICKS) {
        late.ent.add(second, C.Position, { ...home });
        if (errand) late.w.setNeed(second, 'hunger', 90);
        late.w.step(1);
        waited += 1;
      }
      return waited;
    };
    for (const [errand, limit] of [[true, MUSTER_WAIT_TICKS], [false, 2 * MUSTER_WAIT_TICKS]] as const) {
      const waited = waits(`t1599-late-${errand}`, errand);
      expect(waited).toBeGreaterThan(limit - 10);
      expect(waited).toBeLessThanOrEqual(limit + 1);
    }
  });

  it('hungry when the order comes, a soldier eats first; hungry on the way it goes on, until its hold mark', () => {
    const s = hunt('t1599-meal', [20, 21], (w, members) => w.setNeed(members[0] as EntityId, 'hunger', 55));
    const [hungry, fed] = s.members as [EntityId, EntityId];
    const brain = (m: EntityId): string | undefined => s.ent.get(m, C.Brain)?.behavior;
    expect(brain(hungry)).toBe('need');
    expect(brain(fed)).toBe('duty');
    s.w.until(() => s.w.events('MealEaten').some((e) => e['id'] === hungry), 300);
    s.w.step(5);
    expect(brain(hungry)).toBe('duty');
    s.w.setNeed(fed, 'social', 80);
    s.w.setNeed(fed, 'hunger', 55);
    s.w.step(2);
    expect(brain(fed)).toBe('duty');
    s.w.setNeed(fed, 'hunger', 80);
    s.w.until(() => brain(fed) === 'need', 60);
    expect(s.ent.get(fed, C.Brain)?.activity).toBe('hunger');
  });
});
