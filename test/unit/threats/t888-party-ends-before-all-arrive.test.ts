/**
 * T-888: a goblin warrior outlived its party. On three-years-p4-5 at shift 150 an ambush ended before
 * all of it had come (its members trickle in over `ARRIVAL_TICKS`): the members already on the map
 * stood at the edge where they arrived, so a retreat took them off the map at once and the party was
 * `gone`. The members still to come then spawned into the ended party, which nobody thinks for, and
 * fought on alone; a day later the party's entity was destroyed under them (T-176
 * `hostile.party-missing`). A member still to come when its party has ended does not come (18 §
 * Arrival and warning), and a member left in a cage is nobody's once its ended party is forgotten
 * (18 § Party AI).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { FLAT_TEST_SPEC } from '@app/headless';
import { Registrations, type TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { ThreatsSystem } from '@systems/threats';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { ARRIVAL_TICKS, PARTY_HISTORY_DAYS } from '@systems/threats/constants';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('18'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain, spawn: w.game.world.services.spawn,
    emit: (event) => w.game.world.emit(event) };
}

function world(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, peril: 2, traits: [] } });
  for (let n = 0; n < 3; n += 1) w.spawnDwarf();
  w.step(1);
  return w;
}

/** A party of `kind` arriving at the north edge as 18's schedule brings it: its first member now, the rest trickling in. */
function arriving(w: TestWorld, kind: 'ambush' | 'raid', size: number): EntityId {
  const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
  const { partyId, pendingSpawns } = arriveParty(w.game.world as never, w.game.registry, w.game.world.rngFor('t888'), kind, 'gloam', size, 'n', w.tick, 15, 2, false);
  const state = threats.serialize();
  threats.deserialize({ ...state, pendingSpawns: [...(state.pendingSpawns ?? []), ...pendingSpawns] }, context(w));
  return partyId;
}

/** The party turns for home: its members stand at the edge they came in by, so they leave at once. */
function retreat(w: TestWorld, partyId: EntityId): void {
  const P = w.game.world.entities.get(partyId, C.Party)!;
  P.state = 'retreat';
  P.stateSince = w.tick;
}

/** The hostiles on the map that name `partyId`. */
function naming(w: TestWorld, partyId: EntityId): EntityId[] {
  const ent = w.game.world.entities;
  return ent.with(C.Hostile).filter((m) => ent.alive(m) && ent.get(m, C.Hostile)?.partyId === partyId);
}

/** Cages a creature as a cage trap does (19 § Traps): off the map, into the cage item. */
function cage(w: TestWorld, creatureId: EntityId): void {
  const entities = w.game.world.entities;
  const p = entities.get(creatureId, C.Position)!;
  const tile = w.index(p.x, p.y, p.z);
  const cageId = w.spawnItem('cage', 'oak', tile);
  w.game.world.services.movement?.stopWalking(creatureId);
  w.game.world.services.spatial?.remove(creatureId, tile);
  entities.remove(creatureId, C.Position);
  entities.add(creatureId, C.Creature, { ...entities.get(creatureId, C.Creature)!, cagedIn: cageId });
  w.game.world.services.items?.setOccupant?.(cageId, creatureId);
}

describe('T-888 a party that ends before all of it has come', () => {
  it('an ambush whose first member leaves before the rest arrive ends, and the rest never come', () => {
    const w = world('t888-ambush');
    const partyId = arriving(w, 'ambush', 6);
    const P = w.game.world.entities.get(partyId, C.Party)!;
    expect(P.members).toHaveLength(1);
    w.step(1);
    retreat(w, partyId);
    w.until(() => P.state === 'gone', 50);
    expect(P.state).toBe('gone');
    const ended = w.tick;
    w.step(ARRIVAL_TICKS + 10);
    // No member comes to a party that has ended: the old rule spawned the other five into it.
    expect(w.events('HostileSpawned').filter((e) => e['partyId'] === partyId)).toHaveLength(1);
    expect(naming(w, partyId)).toEqual([]);
    expect(w.events('RaidEnded').filter((e) => e['partyId'] === partyId)).toHaveLength(1);
    w.step(PARTY_HISTORY_DAYS * TICKS_PER_DAY + 100);
    expect(w.game.world.entities.has(partyId, C.Party)).toBe(false);
    expect(w.tick - ended).toBeGreaterThan(PARTY_HISTORY_DAYS * TICKS_PER_DAY);
    expect(checkInvariants(w.game).filter((f) => f.inv === 'hostile.party-missing')).toEqual([]);
  });

  it('a raid sent home once all of it has come leaves whole and ends', () => {
    const w = world('t888-raid');
    const partyId = arriving(w, 'raid', 4);
    const P = w.game.world.entities.get(partyId, C.Party)!;
    // All of it comes (four and its captain) before anything sends it home.
    w.step(ARRIVAL_TICKS + 1);
    expect(P.members).toHaveLength(5);
    expect(P.state).not.toBe('gone');
    retreat(w, partyId);
    w.until(() => P.state === 'gone', 400);
    expect(P.state).toBe('gone');
    expect(naming(w, partyId)).toEqual([]);
  });

  it('a member left in a cage is nobody\'s once its ended party is forgotten, and stays in its cage', () => {
    const w = world('t888-cage');
    const reg = w.game.registry;
    const rng = w.game.world.rngFor('t888-cage');
    const { partyId, pendingSpawns } = arriveParty(w.game.world as never, reg, rng, 'raid', 'gloam', 4, 'n', w.tick, 15, 2, false);
    for (const s of pendingSpawns) spawnHostileMember(w.game.world as never, reg, rng, s.partyId, s.species, s.role, s.tile, s.gearTier, s.isCaptain);
    const P = w.game.world.entities.get(partyId, C.Party)!;
    const caught = P.members[1]!;
    cage(w, caught);
    retreat(w, partyId);
    w.until(() => P.state === 'gone', 400);
    expect(P.state).toBe('gone');
    // While the ended party is kept, the caged member still names it (the raid lines count it as caught).
    expect(w.game.world.entities.get(caught, C.Hostile)?.partyId).toBe(partyId);
    w.step(PARTY_HISTORY_DAYS * TICKS_PER_DAY + 100);
    expect(w.game.world.entities.has(partyId, C.Party)).toBe(false);
    expect(w.game.world.entities.alive(caught)).toBe(true);
    expect(w.game.world.entities.get(caught, C.Creature)?.cagedIn).not.toBe(0);
    expect(w.game.world.entities.get(caught, C.Hostile)?.partyId).toBe(0);
    expect(checkInvariants(w.game).filter((f) => f.inv === 'hostile.party-missing')).toEqual([]);
  });
});
