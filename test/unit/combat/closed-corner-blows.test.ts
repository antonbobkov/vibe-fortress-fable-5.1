/** T-1789, blows (16 § Targeting, 22 § Line of sight, at arm's length): nobody strikes or takes anything past a corner that two walls close; he goes round, or lets go. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import type { EntityId, TileIndex } from '@core/types';
import { hostileReaches } from '@systems/combat/threats';
import { findUnattendedItemWithinRadius } from '@systems/threats/ai';
import { spawnHostileMember } from '@systems/threats/parties';
import { heldBack } from '@ui/held-back';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const Y = 28;

/** Two rooms in the rock that touch at one corner: `near` in the one, `far` in the other; `way`: a passage of a few steps joins them. */
function rooms(seed: string, way: boolean) {
  const w = new TestWorld({ seed: `corner-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, Y, 5, 5);
  w.digRoom(25, 25, Y, 5, 5);
  if (way) { w.digRoom(25, 20, Y, 7, 1); w.digRoom(31, 21, Y, 1, 7); w.digRoom(30, 27, Y, 1, 1); }
  w.pathing.connectivity.rebuildDirty();
  return { w, near: w.index(24, 24, Y), far: w.index(25, 25, Y), side: w.index(25, 24, Y) };
}

/** `who` after `prey`, who stays whole where he stands, for `ticks`: the tiles `who` struck from. */
function fight(w: TestWorld, who: EntityId, prey: EntityId, ticks: number, again = true): Set<TileIndex> {
  const ent = w.game.world.entities;
  const combat = w.game.world.services.combat!;
  const at = w.movement.tileOf(prey);
  const whole = structuredClone(ent.get(prey, C.Body)!);
  const from = new Set<TileIndex>();
  const blows = (): number => w.events('AttackResolved').filter((e) => e['attackerId'] === who).length;
  let struck = blows();
  combat.setTarget(who, prey);
  for (let k = 0; k < ticks; k += 1) {
    ent.add(prey, C.Body, structuredClone(whole));
    w.movement.stopWalking(prey);
    w.movement.teleport(prey, at);
    if (again) combat.setTarget(who, prey);
    const stood = w.movement.tileOf(who);
    w.step(1);
    const now = blows();
    if (now > struck) from.add(stood);
    struck = now;
  }
  return from;
}

describe('a corner that two walls close', () => {
  it('is out of reach of a hand, and within it with one of the two out', () => {
    const { w, near, far, side } = rooms('reach', false);
    const map = w.game.world.map;
    const reach = (): boolean => atArmsLength(map, w.readers.pathing, near, far);
    expect(reach()).toBe(false);
    expect(atArmsLength(map, w.readers.pathing, near, w.index(23, 23, Y))).toBe(true);
    w.carve(side, TileKind.Floor);
    expect(reach()).toBe(true);
  });

  it.each(['gloam_warrior', 'cave_crawler'])('a %s goes round to strike', (species) => {
    const { w, near, far } = rooms(species, true);
    const dwarf = w.spawnDwarf({ at: far });
    const foe = w.spawnCreature(species, near, species === 'cave_crawler' ? 'hostile:cavern' : 'hostile:gloam');
    const from = fight(w, foe, dwarf, 400);
    expect(from.size).toBeGreaterThan(0);
    expect(from.has(near)).toBe(false);
  });

  it('with no way round he lets go, frightens nobody, and does not stand there for ever', () => {
    const { w, near, far } = rooms('shut', false);
    const dwarf = w.spawnDwarf({ at: far });
    const foe = w.spawnCreature('gloam_warrior', near, 'hostile:gloam');
    expect(hostileReaches(w.readers, w.game.world.entities, w.game.registry, foe, near, far)).toBe(false);
    expect(fight(w, foe, dwarf, 400, false).size).toBe(0);
    expect(w.game.world.services.combat!.targetOf(foe)).toBe(0);
  });

  it('a soldier goes round as well, and one on hold is told to be held', () => {
    const { w, near, far } = rooms('soldier', true);
    const soldier = w.spawnDwarf({ at: near, skills: { axe: 10 } });
    equip(w, soldier, near, { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'] });
    const squadId = makeSquad(w, 'Guard', [soldier], false, near);
    const foe = w.spawnCreature('gloam_warrior', far, 'hostile:gloam');
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
    expect(heldBack(w.readers, w.game.registry, soldier, foe)?.by).toBe('hold');
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'pursue' });
    const from = fight(w, soldier, foe, 400);
    expect(from.size).toBeGreaterThan(0);
    expect(from.has(near)).toBe(false);
  });

  it('the restless dead, who go for the nearest, walk round and do not wait at the corner', () => {
    const { w, near, far } = rooms('dead', true);
    const ent = w.game.world.entities;
    const dwarf = w.spawnDwarf({ at: far });
    const partyId = ent.create('party');
    ent.add(partyId, C.Party, { civ: 'gloam', purpose: 'restless', members: [], leaderId: 0, state: 'approach', stateSince: w.tick, arrivedTick: w.tick,
      goalTile: 0, goalEntity: 0, loot: [], edge: 'n', size: 1 });
    const dead = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'restless_dead', 'restless_dead', near, 1, false);
    const whole = structuredClone(ent.get(dwarf, C.Body)!);
    let struck = -1;
    for (let k = 0; k < 600 && struck < 0; k += 1) {
      ent.add(dwarf, C.Body, structuredClone(whole));
      w.movement.stopWalking(dwarf);
      w.movement.teleport(dwarf, far);
      w.step(1);
      if (w.events('AttackResolved').some((e) => e['attackerId'] === dead)) struck = w.movement.tileOf(dead);
    }
    expect(struck).toBeGreaterThanOrEqual(0);
    expect(struck).not.toBe(near);
  });

  it('a thief and a bandit take nothing through it, and a thief goes round for it', () => {
    const { w, near, far } = rooms('thief', true);
    const ent = w.game.world.entities;
    const item = w.spawnItem('bar', 'gold', far, 1, 1);
    const ctx = { world: w.game.world, readers: w.readers } as never;
    expect(findUnattendedItemWithinRadius(near, 6, ctx)).toBe(item);
    expect(findUnattendedItemWithinRadius(near, 6, ctx, undefined, true)).toBe(0);
    expect(findUnattendedItemWithinRadius(w.index(26, 26, Y), 6, ctx, undefined, true)).toBe(item);
    const partyId = ent.create('party');
    ent.add(partyId, C.Party, { civ: 'gloam', purpose: 'thief', members: [], leaderId: 0, state: 'approach', stateSince: w.tick, arrivedTick: w.tick,
      goalTile: far, goalEntity: item, loot: [], edge: 'n', size: 1 });
    const id = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_snatcher', 'thief', near, 1, false);
    let took = -1;
    for (let k = 0; k < 600 && took < 0; k += 1) {
      w.step(1);
      if (ent.get(item, C.Item)?.carriedBy === id) took = w.movement.tileOf(id);
    }
    expect(took).toBeGreaterThanOrEqual(0);
    expect(took).not.toBe(near);
    expect(atArmsLength(w.game.world.map, w.readers.pathing, took, far)).toBe(true);
  });
});
