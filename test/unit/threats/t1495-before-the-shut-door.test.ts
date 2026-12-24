/**
 * T-1495: the dead who cannot open a door come up to one that is shut and not locked and stand before it
 * (18 § Party AI, A mindless party; § The revenant), and the dwarves inside go on with their night.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { handleRevenantHour, type RevenantState } from '@systems/threats/revenant';
import { TestWorld } from '../../scenarios/test-world';

const Y = 30;
const DOOR = 50;
const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 56 * TICKS_PER_DAY + 18 * TICKS_PER_HOUR });
const system = (w: TestWorld): GameSystem => w.game.world.scheduler.byId('18') as GameSystem;
const xOf = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Position)?.x ?? -1;
const yOf = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Position)?.y ?? -1;

/** A roofed granite passage from the door at 50 to 58, and a dwarf at its far end. */
function shutIn(w: TestWorld): EntityId {
  const granite = w.game.registry.table('materials').index('granite');
  const dwarf = w.spawnDwarf({ at: w.index(58, Y, Z) });
  for (let x = DOOR; x <= 59; x++) {
    for (let y = Y - 1; y <= Y + 1; y++) {
      for (const z of [Z, Z + 1]) {
        if (z === Z && y === Y && x <= 58) continue;
        w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
      }
    }
  }
  w.build('door', w.index(DOOR, Y, Z), 'granite');
  return dwarf;
}

/** The drowned as a mist night brings them: one party of purpose `restless`, on its way. */
function drownedParty(w: TestWorld, xs: readonly number[]): EntityId[] {
  const e = w.game.world.entities;
  const id = e.create('party');
  const members = xs.map((x) => w.spawnCreature('drowned_dead', w.index(x, Y, Z), 'hostile:undead'));
  for (const m of members) {
    e.add(m, C.Hostile, { partyId: id, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
  }
  e.add(id, C.Party, { civ: 'none', purpose: 'restless', members, leaderId: members[0]!, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: members.length, morale: 0 });
  return members;
}

describe('T-1495 the dead before a shut door', () => {
  it('the drowned come up to a door that is shut and not locked, and no farther; the dwarf inside stays in', () => {
    const w = flat('t1495-drowned-door');
    const dwarf = shutIn(w);
    const drowned = drownedParty(w, [35, 36]);
    w.until(() => xOf(w, drowned[0]!) >= DOOR - 2, 8 * TICKS_PER_HOUR);
    for (let i = 0; i < 6 * TICKS_PER_HOUR; i++) {
      w.step(1);
      for (const d of drowned) expect(xOf(w, d) > DOOR - 1 && yOf(w, d) === Y, `the drowned inside at ${xOf(w, d)}`).toBe(false);
      expect(w.game.world.entities.get(dwarf, C.Brain)?.behavior, 'calm inside').not.toBe('flee');
      expect(xOf(w, dwarf)).toBeGreaterThan(DOOR);
    }
    expect(w.events('AttackResolved')).toEqual([]);
  });

  it('so does the revenant', () => {
    const w = flat('t1495-revenant-door');
    const dwarf = shutIn(w);
    const home = w.index(35, Y, Z);
    const r: RevenantState = { name: 'Hrolf Notchbrow', skullId: w.spawnItem('skull', 'bone', home), home, state: 'unburied', risen: 0, felled: 0, risenYear: 0 };
    (system(w) as unknown as { revenant: RevenantState }).revenant = r;
    w.step(1);
    handleRevenantHour((w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(system(w)), r, true, false);
    w.until(() => xOf(w, r.walks!) === DOOR - 1, 8 * TICKS_PER_HOUR);
    for (let i = 0; i < 6 * TICKS_PER_HOUR; i++) {
      w.step(1);
      expect(Math.abs(xOf(w, r.walks!) - (DOOR - 1))).toBeLessThanOrEqual(1);
      expect(xOf(w, dwarf)).toBeGreaterThan(DOOR);
    }
  });
});
