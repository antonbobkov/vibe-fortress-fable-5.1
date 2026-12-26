/**
 * T-1606 (the replay of play-test 39's wolves with T-1603 in): two hunters were down; the comrades went home with the one
 * who could walk, the other had no free bed and lay where he fell, alone, and the dwarves sent to him walked into the last wolf.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { STAND_BY_TILES } from '@systems/combat/constants';
import type { CombatReader } from '@systems/combat/reader';
import type { JobsSystem } from '@systems/jobs';
import type { PanelContext } from '@ui/panels/context';
import { activityLabel } from '@ui/panels/units';
import { beastHall, HALL, Z } from '../../scenarios/beast-arena';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A roofed hall, a medic with cloth in it, and four spearmen of an active squad out in the open north of it. `beds` stand in the hall. */
function out(seed: string, beds: number) {
  const { w, door, dwarves: [medic] } = beastHall({ seed, dwarves: 1, locked: false }) as unknown as { w: ReturnType<typeof beastHall>['w']; door: EntityId; dwarves: [EntityId] };
  const world = w.game.world;
  const ent = world.entities;
  const at = (id: EntityId): TileIndex => w.movement.tileOf(id);
  for (let k = 0; k < beds; k += 1) w.build('bed', w.index(HALL.x + 1 + k, HALL.y + 9, Z), 'oak');
  const members = Array.from({ length: 4 }, (_, k) => w.spawnDwarf({ at: w.index(46 + k, 12, Z) })) as [EntityId, EntityId, EntityId, EntityId];
  for (const m of members) {
    const spear = w.spawnItem('spear', 'iron', at(m), 1, 1);
    w.items.attachToCarrier(spear, m);
    w.items.setOwner(spear, m);
    ent.add(m, C.Equipment, { weapon: spear, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
  }
  for (const l of w.game.registry.table<{ id: string }>('labors').ids()) {
    for (const m of members) w.setLabor(m, l, l === 'hauling');
    w.setLabor(medic, l, l === 'medicine');
  }
  w.spawnItem('cloth', 'flax_cloth', w.index(HALL.x + 2, HALL.y + 2, Z), 5);
  world.applyCommand({ type: 'CreateSquad', name: 'The Cold Bolts' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  world.applyCommand({ type: 'SetSquadMembers', squadId, members });
  world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(47, 12, Z) });
  world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  const cold = new Set<EntityId>();
  const step = (n = 1): void => {
    for (let k = 0; k < n; k += 1) {
      for (const id of [...members, medic]) if (ent.alive(id)) for (const need of NEEDS) w.setNeed(id, need, 0);
      for (const id of cold) { const b = ent.get(id, C.Body); if (b !== undefined) b.blood = Math.floor(b.maxBlood * 0.3); }
      w.step(1);
    }
  };
  const until = (done: () => boolean, max: number): void => {
    for (let n = 0; n < max && !done(); n += 1) step();
    expect(done()).toBe(true);
  };
  const hurt = (id: EntityId): void => { world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 21 }); };
  const far = (a: EntityId, b: EntityId): number => Math.max(Math.abs(w.map.xOf(at(a)) - w.map.xOf(at(b))), Math.abs(w.map.yOf(at(a)) - w.map.yOf(at(b))));
  const board = (world.scheduler.byId('11') as JobsSystem).board;
  const standBy = () => ent.get(squadId, C.Squad)!.standBy;
  step(3);
  return { w, world, ent, door, medic, members, squadId, cold, step, until, hurt, far, board, standBy, at };
}

describe('T-1606 two hunters down', () => {
  it('the squad stands by the one who lies still, not by the one who walks home', () => {
    const s = out('t1606-still', 1);
    const [walks, lies, third, fourth] = s.members;
    s.hurt(walks);
    s.until(() => s.standBy()?.memberId === walks, 10);
    const since = s.standBy()!.since;
    s.step(20);
    s.cold.add(lies);
    s.hurt(lies);
    // No bearer: he lies there for as long as the test looks.
    for (const m of [third, fourth]) s.w.setLabor(m, 'hauling', false);
    s.until(() => s.standBy()?.memberId === lies, 10);
    // It is one watch for the two of them.
    expect(s.standBy()!.since).toBe(since);
    s.step(60);
    expect(s.standBy()?.memberId).toBe(lies);
    for (const m of [third, fourth]) expect(s.far(m, lies)).toBeLessThanOrEqual(STAND_BY_TILES);
    expect(s.far(walks, lies)).toBeGreaterThan(10);
  });

  it('with no bed free one who can walk goes under the roof of the hall, and lies there', () => {
    const s = out('t1606-roof', 0);
    const hurt = s.members[0];
    // No medic comes to meet him on the way.
    s.w.setLabor(s.medic, 'medicine', false);
    s.hurt(hurt);
    s.until(() => s.ent.get(hurt, C.Brain)?.activity === 'Going to the hearth hall', 20);
    expect(s.ent.get(hurt, C.Patient)?.bedId).toBe(0);
    s.until(() => !s.w.readers.map.isOutdoor(s.at(hurt)) && s.ent.get(hurt, C.Brain)?.activity === 'Resting where it lies', 900);
    expect(s.w.map.yOf(s.at(hurt))).toBeGreaterThan(HALL.y);
  });

  it('with no bed free one out cold is carried under it by a comrade, once', () => {
    const s = out('t1606-carried', 0);
    const hurt = s.members[0];
    // Nobody could bandage him: he is carried at once.
    s.w.setLabor(s.medic, 'medicine', false);
    s.cold.add(hurt);
    s.hurt(hurt);
    s.until(() => s.board.carrierOf(hurt) !== 0, 100);
    expect(s.members).toContain(s.board.carrierOf(hurt));
    // The panels say where to: there is no hospital he is carried to.
    expect(activityLabel({ readers: s.w.readers, registry: s.w.game.registry, strings } as PanelContext, hurt)).toBe('Carried to the hearth hall');
    expect(roundTrip(s.w.game).game.hash()).toBe(s.w.game.hash());
    s.until(() => s.board.carrierOf(hurt) === 0, 900);
    const laid = s.at(hurt);
    expect(s.w.readers.map.isOutdoor(laid)).toBe(false);
    s.step(50);
    expect(s.at(hurt)).toBe(laid);
    expect(s.board.byKey(`carry_patient:${hurt}`)).toBeUndefined();
  });

  it('with the hall shut and no other roof to reach, one out cold and one awake lie where they are', () => {
    const s = out('t1606-shut', 0);
    s.w.setLabor(s.medic, 'medicine', false);
    expect(s.world.applyCommand({ type: 'SetDoorMode', buildingId: s.door, mode: 'locked' })).toEqual({ ok: true });
    s.step(5);
    const [lies, walks] = s.members;
    s.cold.add(lies);
    s.hurt(lies);
    s.hurt(walks);
    s.until(() => s.ent.has(lies, C.Patient) && s.ent.get(walks, C.Brain)?.activity === 'Resting where it lies', 50);
    const where = [s.at(lies), s.at(walks)];
    for (let n = 0; n < 200; n += 1) {
      s.step();
      expect(s.board.byKey(`carry_patient:${lies}`)).toBeUndefined();
    }
    expect([s.at(lies), s.at(walks)]).toEqual(where);
    expect(s.w.readers.map.isOutdoor(where[0]!)).toBe(true);
    expect(activityLabel({ readers: s.w.readers, registry: s.w.game.registry, strings } as PanelContext, lies)).toBe('Unconscious');
  });
});
