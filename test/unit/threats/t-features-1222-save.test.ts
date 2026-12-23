/**
 * The 2026-12-22 features check: a load taken mid-siege and mid-flight plays on as the unbroken
 * game (`testing-strategy.md` § A load plays on; `save-shadow.ts`). A siege with two ladder crews
 * and a catapult against a walled hearth is saved with its ladder carried, being raised, being
 * climbed, and with the catapult throwing; a crag eagle mid-dive and a cave bat colony startled
 * and flitting are saved in the air. Each load runs beside the unbroken game, the world hashes
 * equal every tick for 20 ticks and every 100 after.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, type Party } from '@core/components';
import type { EntityId } from '@core/types';
import { roostColony } from '@systems/animals/fliers';
import { spawnHostileMember } from '@systems/threats/parties';
import { describeShadow, runBeside, type ShadowResult } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const registry = contentRegistry();
const BESIDE = 400;

function walledHearth(w: TestWorld): void {
  w.build('hearth', w.index(24, 24, Z), 'granite');
  for (let x = 20; x <= 28; x++) {
    for (let y = 20; y <= 28; y++) {
      if (x === 20 || x === 28 || y === 20 || y === 28) w.build('wall', w.index(x, y, Z), 'granite');
    }
  }
}

function siege(w: TestWorld, members: readonly [string, string][]): EntityId {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 1 + members.length,
    breakers: [...new Set(members.map(([role]) => role))],
  });
  const rng = w.game.world.rngFor('18');
  spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', w.index(24, 8, Z), 2, true);
  members.forEach(([role, species], i) => spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(18 + i, 9, Z), 2, false));
  return partyId;
}

function beside(w: TestWorld, label: string, ticks = BESIDE): ShadowResult {
  const r = runBeside(w.game, () => w.step(1), { label, ticks });
  console.log(`t-features-1222-save: ${describeShadow(r)}`);
  return r;
}

function expectPlaysOn(r: ShadowResult): void {
  expect(r.divergedAt, describeShadow(r)).toBeNull();
  expect(r.commandMismatch, describeShadow(r)).toBeNull();
  expect(r.ticks, r.label).toBeGreaterThan(0);
}

describe('the 2026-12-22 features: a load plays on mid-siege', () => {
  it('ladders carried, raised, climbed, and a catapult throwing', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'features-1222-siege-save', embark: 'none' });
    walledHearth(w);
    // Two dwarves inside the ring, so the party has someone to come at.
    w.spawnDwarf({ at: w.index(23, 23, Z) });
    w.spawnDwarf({ at: w.index(25, 25, Z) });
    const partyId = siege(w, [
      ['ladder', 'gloam_warrior'], ['ladder', 'gloam_warrior'], ['ladder', 'gloam_warrior'], ['ladder', 'gloam_warrior'],
      ['engine', 'gloam_catapult'], ['engineer', 'gloam_warrior'], ['engineer', 'gloam_warrior'],
    ]);
    const party = (): Party => w.game.world.entities.get(partyId, C.Party) as Party;
    const results: ShadowResult[] = [];

    w.step(30);
    expect(party().breach?.['ladder']?.ladder).toBe('carried');
    results.push(beside(w, 'ladders carried', 40));

    const ladder = (): NonNullable<Party['breach']>[string] | undefined => party().breach?.['ladder'];
    w.until(() => (ladder()?.done ?? 0) > 10 && ladder()?.ladder === 'carried', 2000);
    results.push(beside(w, 'ladder going up', 20));

    w.until(() => Object.values(party().breach ?? {}).some((p) => p.climber !== undefined), 2000);
    results.push(beside(w, 'a raider on the ladder', 10));

    w.until(() => w.events('EngineSet').length > 0, 4000);
    w.step(40);
    results.push(beside(w, 'catapult throwing'));

    // The fortress's two inside meet the climbers; a long run beside once the party is over.
    results.push(beside(w, 'over the wall', 1200));

    for (const r of results) expectPlaysOn(r);
    expect(w.events('LadderRaised').length).toBeGreaterThan(0);
  }, 240_000);
});

describe('the 2026-12-22 features: a load plays on mid-flight', () => {
  it('a crag eagle diving and a bat colony startled from its roost', () => {
    const w = new TestWorld({ seed: 'features-1222-flight-save', world: 'flat-test', embark: 'none' });
    // A roost's colony (its ceiling is not needed for the colony to hang there), at night, asleep.
    w.until((t) => !t.readers.calendar.isDaylight, 3000);
    const drop = w.index(30, 30, Z);
    const animals = w.animals as unknown as { brain: Parameters<typeof roostColony>[0] };
    const ctx = { tick: w.tick, emit: () => undefined } as unknown as Parameters<typeof roostColony>[1];
    const bats: EntityId[] = [];
    roostColony(animals.brain, ctx, 0, drop, 1, 0, (species, at) => {
      const id = w.spawnCreature(registry.table('creatures').idOf(species), at, 'wild');
      bats.push(id);
      return id;
    });
    expect(bats.length).toBeGreaterThan(0);
    const results: ShadowResult[] = [];
    w.step(20);
    results.push(beside(w, 'bats flitting at night'));

    // A dwarf walks under them: they burst out.
    const d = w.spawnDwarf({ at: w.index(31, 30, Z) });
    w.until(() => bats.some((b) => w.game.world.entities.get(b, C.Wild)?.state === 'flee'), 200);
    results.push(beside(w, 'bats startled'));

    // By day an eagle dives at the dwarf in the open.
    w.until((t) => t.readers.calendar.isDaylight, 3000);
    const eagle = w.spawnCreature('crag_eagle', w.index(36, 30, Z + 2), 'wild');
    const wild = w.game.world.entities.get(eagle, C.Wild)!;
    w.game.world.entities.add(eagle, C.Wild, { ...wild, hungry: true, state: 'idle', stateUntil: 0 });
    w.until(() => w.game.world.entities.get(eagle, C.Wild)?.state === 'attack', 300);
    w.step(3);
    results.push(beside(w, 'eagle diving'));

    for (const r of results) expectPlaysOn(r);
    expect(w.game.world.entities.alive(d)).toBe(true);
  }, 240_000);
});
