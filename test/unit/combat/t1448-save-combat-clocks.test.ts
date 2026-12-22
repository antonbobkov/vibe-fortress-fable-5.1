/**
 * T-1448 (save audit 2026-12-22, finding 2): 16 kept two clocks outside its saved state, so a load
 * reset them. The sparring sessions (§ Training: when each member may start its next `SPAR_TICKS`
 * session) restarted, and every soldier at drill began a session on the first tick after a load; the
 * day count of the `REEQUIP_CHECK_DAYS` refresh (§ Equipment) restarted at 0, so the refresh came on
 * other days. Both are now in `CombatState` (`sessionEnds`, `reequipPhase`), and a loaded game drills
 * and re-equips on the same ticks as the unbroken one.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import type { CombatStateV1 } from '@systems/combat/state';
import { TestWorld } from '../../scenarios/test-world';
import { describeShadow, runBeside } from '../../scenarios/save-shadow';

const Z = 25;

/** Two dwarves in a squad at drill on a two-tile barracks (as T-615's). */
function sparringPair(seed: string): { w: TestWorld; members: EntityId[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const tiles = [0, 1].map((k) => w.index(10 + k, 10, FLAT_TEST_SURFACE_Z));
  expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'barracks', tiles }).ok).toBe(true);
  const zoneId = w.readers.of<BuildingsReader>('14').zonesOfType('barracks')[0] as number;
  const members = tiles.map((t) => w.spawnDwarf({ at: t }));
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Drill' }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetZoneSetting', zoneId, key: 'squad', value: squadId }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' }).ok).toBe(true);
  return { w, members };
}

/** The ticks of `game`'s `TrainingSession` events from now on. */
function sessions(game: HeadlessGame): number[] {
  const at: number[] = [];
  game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'TrainingSession') at.push(game.tick); });
  return at;
}

function combatOf(game: HeadlessGame): { serialize(): CombatStateV1; deserialize(s: CombatStateV1): void } {
  return game.world.scheduler.inOrder().find((s) => s.id === '16') as unknown as { serialize(): CombatStateV1; deserialize(s: CombatStateV1): void };
}

/** One soldier, and an iron spear lying forbidden when the squad is made, unforbidden after `wait` ticks. */
function reequipWorld(seed: string, startTick: number, wait: number): { w: TestWorld; soldier: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick });
  w.digRoom(30, 30, Z, 8, 6);
  for (let x = 29; x < 39; x += 1) for (let y = 29; y < 37; y += 1) w.discover(w.index(x, y, Z));
  const soldier = w.spawnDwarf({ at: w.index(31, 31, Z) });
  // Unforbidding sends no ItemCreated, so only the day refresh (16 § Equipment) takes the spear up.
  const spear = w.spawnItem('spear', 'iron', w.index(36, 34, Z));
  expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: spear, on: true }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Kit' }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier] }).ok).toBe(true);
  w.step(wait);
  expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: spear, on: false }).ok).toBe(true);
  return { w, soldier };
}

const weapon = (g: HeadlessGame, soldier: EntityId): EntityId => g.world.entities.get(soldier, C.Equipment)?.weapon ?? 0;

describe('T-1448 combat clocks across a load', () => {
  it('a sparring pair saved mid-session spars on the same ticks after the load', () => {
    const { w } = sparringPair('t1448-spar');
    const a = sessions(w.game);
    w.until(() => a.length > 0, TICKS_PER_DAY);
    w.step(10);
    // Saved 10 ticks into a session of SPAR_TICKS (300): the next is due 290 ticks on, in both games.
    expect(combatOf(w.game).serialize().sessionEnds?.length).toBe(2);
    const b = roundTrip(w.game).game;
    const loaded = sessions(b);
    a.length = 0;
    w.step(400);
    b.step(400);
    expect(a.length).toBeGreaterThan(0);
    expect(loaded).toEqual(a);
    expect(b.hash()).toBe(w.hash());
  });

  it('only session ends still to come are saved, by id', () => {
    const { w, members } = sparringPair('t1448-saved');
    const a = sessions(w.game);
    w.until(() => a.length > 0, TICKS_PER_DAY);
    const saved = combatOf(w.game).serialize().sessionEnds ?? [];
    expect(saved.map(([id]) => id)).toEqual([...members].sort((x, y) => x - y));
    for (const [, end] of saved) expect(end).toBeGreaterThan(w.tick);
    // Off drill, the pair starts no session: past its end the entries are no longer saved.
    expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId: w.readers.of<CombatReader>('16').squads()[0]!.id, mode: 'off' }).ok).toBe(true);
    w.step(301);
    expect(combatOf(w.game).serialize().sessionEnds).toBeUndefined();
  });

  it('a soldier saved on day 2 re-equips on the same tick as the unbroken game', () => {
    const { w, soldier } = reequipWorld('t1448-reequip', 0, TICKS_PER_DAY + 10);
    // Saved on day 2: both games refresh at the third DayPassed (tick 3600).
    const r = runBeside(w.game, () => w.step(1), { label: 'reequip', ticks: 3 * TICKS_PER_DAY });
    expect(r.divergedAt, describeShadow(r)).toBeNull();
    expect(weapon(w.game, soldier)).not.toBe(0);
  });

  it('the refresh days count from the first day of the game, as the day counter did, and keep across a load', () => {
    // Begun on day 1: the refreshes come on days 4, 7, … (the third DayPassed of the game, and every third after).
    const { w, soldier } = reequipWorld('t1448-phase', TICKS_PER_DAY + 500, 10);
    expect(combatOf(w.game).serialize().reequipPhase).toBe(2);
    const b = roundTrip(w.game).game;
    for (const g of [w.game, b]) {
      g.step(4 * TICKS_PER_DAY - g.tick - 1);
      expect(weapon(g, soldier)).toBe(0);
      g.step(20);
      expect(weapon(g, soldier)).not.toBe(0);
    }
    expect(b.hash()).toBe(w.hash());
  });

  it('a game begun on day 0 saves neither clock while no squad drills (the world hash is as before)', () => {
    const w = new TestWorld({ seed: 't1448-none', world: 'flat-test', embark: 'none' });
    w.step(3 * TICKS_PER_DAY + 5);
    const state = combatOf(w.game).serialize();
    expect(state.sessionEnds).toBeUndefined();
    expect(state.reequipPhase).toBeUndefined();
  });

  it('an older save without the clocks loads with no session waiting and the refresh days on the calendar', () => {
    const { w } = sparringPair('t1448-old');
    const a = sessions(w.game);
    w.until(() => a.length > 0, TICKS_PER_DAY);
    w.step(10);
    const b = roundTrip(w.game).game;
    const combat = combatOf(b);
    const { sessionEnds: _ends, reequipPhase: _phase, ...older } = combat.serialize();
    combat.deserialize({ ...older, reequipPhase: 1 } as CombatStateV1);
    expect(combat.serialize().reequipPhase).toBe(1);
    combat.deserialize(older as CombatStateV1);
    expect(combat.serialize().sessionEnds).toBeUndefined();
    expect(combat.serialize().reequipPhase).toBeUndefined();
    // Today's behaviour for such a save: the pair starts a session on the first tick.
    const loaded = sessions(b);
    b.step(1);
    expect(loaded).toHaveLength(1);
  });
});
