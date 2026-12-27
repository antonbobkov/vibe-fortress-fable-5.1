/** T-1784: those who drill go to one of the hall who is fought near by, and to nobody farther off; and nobody gathers before a beast that can hurt none. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { DRILL_COMRADE_TILES, PERCEPTION_RADIUS } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';
import { equip } from '../../scenarios/wild-squad-arena';

/** Three soldiers in a guard room round (20, 20) with a door in its east wall, and east of a wall a crawler at an unarmed dwarf, `off` tiles from the door. */
function guardRoom(seed: string, off: number) {
  const w = new TestWorld({ seed: `t1784-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  for (let y = 17; y <= 23; y += 1) for (const x of [16, 23]) if (!(x === 23 && y === 20)) w.carve(w.index(x, y, Z), TileKind.Wall);
  for (let x = 16; x <= 23; x += 1) for (const y of [17, 23]) w.carve(w.index(x, y, Z), TileKind.Wall);
  for (let y = 10; y <= 30; y += 1) if (y !== 21) w.carve(w.index(25, y, Z), TileKind.Wall);
  w.zone('barracks', Array.from({ length: 30 }, (_, k) => w.index(17 + (k % 6), 18 + Math.floor(k / 6), Z)));
  const guards = [18, 19, 20].map((x) => w.spawnDwarf({ at: w.index(x, 20, Z), skills: { axe: 10, dodge: 10 } }));
  for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'] });
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: guards });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' });
  w.step(20);
  const at = w.index(23 + off, 24, Z);
  const victim = w.spawnDwarf({ at });
  const den = w.index(24 + off, 24, Z);
  const crawler = w.spawnCreature('cave_crawler', den, 'hostile:cavern');
  ent.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  const whole = [victim, crawler].map((id): [EntityId, unknown] => [id, structuredClone(ent.get(id, C.Body)!)]);
  const step = (ticks: number): void => {
    for (let k = 0; k < ticks && ent.alive(crawler); k += 1) {
      for (const [id, body] of whole) ent.add(id, C.Body, structuredClone(body) as never);
      w.movement.teleport(victim, at);
      w.movement.teleport(crawler, den);
      w.game.world.services.combat!.setTarget(crawler, victim);
      w.step(1);
    }
  };
  return { w, ent, guards, victim, crawler, step, combat: w.readers.of<CombatReader>('16') };
}

describe('T-1784 a squad that drills', () => {
  it('goes to one of the hall who is fought behind the wall, and is back at the drill when it is over', () => {
    const s = guardRoom('near', 3);
    s.step(3);
    expect(s.guards.filter((id) => s.combat.aidOf(id)?.who === s.victim).length).toBeGreaterThan(0);
    s.step(60);
    expect(s.guards.some((id) => s.combat.targetOf(id) === s.crawler)).toBe(true);
    if (s.ent.alive(s.crawler)) s.ent.destroy(s.crawler);
    s.w.step(80);
    expect(s.guards.map((id) => s.w.map.xOf(s.w.movement.tileOf(id)) < 23)).toEqual([true, true, true]);
  }, 60_000);

  it('stays at the drill while the fight is more than DRILL_COMRADE_TILES of walk away', () => {
    const s = guardRoom('far', DRILL_COMRADE_TILES + 6);
    s.step(40);
    expect(s.guards.map((id) => s.combat.aidOf(id))).toEqual([null, null, null]);
    expect(s.guards.every((id) => s.w.map.xOf(s.w.movement.tileOf(id)) < 23)).toBe(true);
  }, 60_000);
});

describe('T-1784 a kill order on a crawler that lies senseless', () => {
  it('waits for nobody: the first soldier within sight strikes', () => {
    const w = new TestWorld({ seed: 't1784-senseless', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const members = [50, 12].map((x) => w.spawnDwarf({ at: w.index(x, 20, Z), skills: { axe: 5 } }));
    for (const id of members) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'] });
    const crawler = w.spawnCreature('cave_crawler', w.index(70, 20, Z), 'hostile:cavern');
    ent.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    const down = { ...structuredClone(ent.get(crawler, C.Body)!), conscious: false, pain: 130 };
    ent.add(crawler, C.Body, down);
    w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' });
    const combat = w.readers.of<CombatReader>('16');
    const squadId = combat.squads()[0]!.id;
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: crawler } }).ok).toBe(true);
    const off = (id: EntityId): number => Math.abs(w.map.xOf(w.movement.tileOf(id)) - 70);
    for (let k = 0; k < 400 && off(members[0]!) > PERCEPTION_RADIUS; k += 1) { ent.add(crawler, C.Body, structuredClone(down)); w.step(1); }
    ent.add(crawler, C.Body, structuredClone(down));
    w.step(2);
    expect(combat.targetOf(members[0]!)).toBe(crawler);
    expect(off(members[1]!)).toBeGreaterThan(PERCEPTION_RADIUS);
  }, 60_000);
});
