/**
 * T-850: a loitering party spreads around its loiter tile, `CROWD_FREE` to a tile while there are
 * places enough and evenly over them when there are not (18 § Party AI, Loiter). Before, every
 * member but the leader waited on one tile `FOLLOW_RADIUS` behind it.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { CROWD_FREE } from '@core/path-constants';
import type { EntityId, TileIndex } from '@core/types';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { chebyshevDist, loiterSpots } from '@systems/threats/ai';
import { FOLLOW_RADIUS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A walled yard round a hearth, its one gate locked at (24,20); `corridor` adds walls either side of the gate's approach. */
function lockedYard(seed: string, corridor: boolean): TestWorld {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.build('hearth', w.index(24, 24, Z), 'granite');
  for (let x = 20; x <= 28; x++) {
    for (let y = 20; y <= 28; y++) {
      if (x !== 20 && x !== 28 && y !== 20 && y !== 28) continue;
      if (x === 24 && y === 20) continue;
      w.carve(w.index(x, y, Z), TileKind.Wall);
    }
  }
  if (corridor) {
    for (let y = 8; y <= 19; y++) {
      w.carve(w.index(23, y, Z), TileKind.Wall);
      w.carve(w.index(25, y, Z), TileKind.Wall);
    }
  }
  const door = w.build('door', w.index(24, 20, Z), 'iron');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  w.step(1);
  return w;
}

function raid(w: TestWorld, size: number): { partyId: EntityId; members: EntityId[] } {
  const ent = w.game.world.entities;
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size,
  });
  const members: EntityId[] = [];
  for (let i = 0; i < size; i++) {
    members.push(spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', w.index(18 + i, 2, Z), 2, false));
  }
  ent.get(partyId, C.Party)!.leaderId = members[0] as EntityId;
  return { partyId, members };
}

/** Members standing on each tile. */
function crowds(w: TestWorld, members: readonly EntityId[]): Map<TileIndex, number> {
  const out = new Map<TileIndex, number>();
  for (const id of members) {
    const p = w.game.world.entities.get(id, C.Position);
    if (p === undefined) continue;
    const t = w.index(p.x, p.y, p.z);
    out.set(t, (out.get(t) ?? 0) + 1);
  }
  return out;
}

function makeCtx(w: TestWorld): TickContext {
  return {
    world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    emit: (e: GameEvent) => w.game.world.emit(e),
  } as unknown as TickContext;
}

describe('T-850 a loitering party spreads around its loiter tile', () => {
  it('in the open it stands as a clump, at most CROWD_FREE to a tile, within FOLLOW_RADIUS of the loiter tile', () => {
    const w = lockedYard('t850-open', false);
    const { partyId, members } = raid(w, 12);
    const ent = w.game.world.entities;
    w.until((tw) => tw.game.world.entities.get(partyId, C.Party)?.state === 'loiter', 2000);
    w.step(300);
    const P = ent.get(partyId, C.Party)!;
    expect(P.state).toBe('loiter');
    expect(chebyshevDist(P.goalTile, w.index(24, 20, Z), w.map)).toBe(1);
    const at = crowds(w, members);
    expect(Math.max(...at.values())).toBeLessThanOrEqual(CROWD_FREE);
    expect(at.size).toBeGreaterThanOrEqual(Math.ceil(members.length / CROWD_FREE));
    for (const t of at.keys()) expect(chebyshevDist(t, P.goalTile, w.map)).toBeLessThanOrEqual(FOLLOW_RADIUS);
  });

  it('in a corridor one wide it fills the corridor from the gate back, evenly, and never goes through the locked gate', () => {
    const w = lockedYard('t850-corridor', true);
    const { partyId, members } = raid(w, 12);
    const ent = w.game.world.entities;
    w.until((tw) => tw.game.world.entities.get(partyId, C.Party)?.state === 'loiter', 2500);
    const P = ent.get(partyId, C.Party)!;
    // The places: the corridor's five tiles within FOLLOW_RADIUS of the tile before the gate, the gate's first.
    const spots = loiterSpots(P, makeCtx(w));
    expect(spots).toEqual([19, 18, 17, 16, 15].map((y) => w.index(24, y, Z)));
    w.step(300);
    const at = crowds(w, members);
    // The leader keeps its own tile; the other eleven share the four places left, three to a place,
    // never the old stack of eleven.
    expect(Math.max(...at.values())).toBeLessThanOrEqual(3);
    expect(at.size).toBe(5);
    for (const t of at.keys()) expect(spots).toContain(t);
  });

  it('a door is no place, and the walk outward does not pass it: a raider in a doorway would hold it open against its lock', () => {
    const w = lockedYard('t850-door', false);
    // A door in a stub of wall out in front of the gate, open, within FOLLOW_RADIUS of the loiter tile.
    w.carve(w.index(21, 17, Z), TileKind.Wall);
    w.carve(w.index(23, 17, Z), TileKind.Wall);
    const doorTile = w.index(22, 17, Z);
    w.build('door', doorTile, 'oak');
    w.step(1);
    const { partyId, members } = raid(w, 12);
    const ent = w.game.world.entities;
    w.until((tw) => tw.game.world.entities.get(partyId, C.Party)?.state === 'loiter', 2000);
    const P = ent.get(partyId, C.Party)!;
    expect(w.readers.pathing.passable(doorTile, 'walker')).toBe(true);
    expect(chebyshevDist(doorTile, P.goalTile, w.map)).toBeLessThanOrEqual(FOLLOW_RADIUS);
    const spots = loiterSpots(P, makeCtx(w));
    expect(spots.length).toBeGreaterThan(20);
    expect(spots).not.toContain(doorTile);
    w.step(300);
    expect(crowds(w, members).has(doorTile)).toBe(false);
  });
});
