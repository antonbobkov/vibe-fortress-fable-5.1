/** 16 § Squads, Going together, and 18 § Party AI, Loiter (T-1849): a squad gathers for a raider whose party stands and waits, and the Threats panel says that such a party goes home by itself. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type BreachPlan, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { gathersFor } from '@systems/combat/muster';
import type { CombatReader } from '@systems/combat/reader';
import { LOITER_DAYS_RAID } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import type { PanelContext } from '@ui/panels/context';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { Strings } from '@ui/strings';
import { waitLines } from '@ui/wreck-lines';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';
import { surface } from '../ui/ui-fixture';

/** Two bandits who lie in wait at column 70, and three soldiers sent to kill one of them, from the given columns. */
function scene(state: Party['state'], columns: readonly number[]) {
  const w = new TestWorld({ seed: 'one-by-one', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const partyId = ent.create('party');
  const goal = w.index(70, 20, Z);
  ent.add(partyId, C.Party, { civ: 'hillfolk', purpose: 'bandits', members: [], leaderId: 0, state, goalTile: goal, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 2 });
  for (let k = 0; k < 2; k += 1) spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'hillfolk_bandit', 'warriors', w.index(70, 20 + k, Z), 1, false);
  const party = ent.get(partyId, C.Party) as Party;
  party.leaderId = party.members[0] as EntityId;
  const [prey] = party.members as [EntityId];
  const members = columns.map((x) => w.spawnDwarf({ at: w.index(x, 20, Z) }));
  for (const id of members) equip(w, id, w.movement.tileOf(id), { weapon: ['spear', 'iron'] });
  const squadId = makeSquad(w, 'The Cold Bolts', members, false, w.movement.tileOf(members[0] as EntityId));
  expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: prey } }).ok).toBe(true);
  const combat = w.game.world.readers.of<CombatReader>('16');
  /** One tick in which the bandits stay where they are, in the state they are in, and look at nobody. */
  const still = (n: number): void => { for (let k = 0; k < n; k += 1) {
    party.state = state;
    party.members.forEach((id, m) => { w.game.world.services.combat!.setTarget(id, 0); w.movement.teleport(id, w.index(70, 20 + m, Z)); });
    w.step(1);
  } };
  const far = (id: EntityId): number => 70 - ent.get(id, C.Position)!.x;
  return { w, ent, party, prey, members, squadId, combat, still, far };
}

describe('T-1849 one by one against a raid that waits', () => {
  it('a squad gathers for a raider only while his party stands and waits', () => {
    const { ent, party, prey } = scene('loiter', [20]);
    const says = (state: Party['state'], purpose: Party['purpose'] = 'bandits'): boolean => { Object.assign(party, { state, purpose }); return gathersFor(ent, prey); };
    expect((['approach', 'engage', 'loiter', 'retreat'] as const).map((s) => says(s))).toEqual([false, false, true, false]);
    expect(says('loiter', 'siege')).toBe(true);
    // A great beast has its own rule: only one that is let be is gathered for.
    expect(says('loiter', 'beast')).toBe(false);
  });

  it('the first within sight of them waits for the others', () => {
    const s = scene('loiter', [50, 30, 25]);
    const [first, , last] = s.members as [EntityId, EntityId, EntityId];
    for (let k = 0; k < 300 && s.far(last) > PERCEPTION_RADIUS; k += 1) {
      s.still(1);
      expect(s.far(first)).toBeGreaterThanOrEqual(PERCEPTION_RADIUS - 1);
    }
    expect(s.far(last)).toBeLessThanOrEqual(PERCEPTION_RADIUS);
    s.still(3);
    expect(s.members.map((id) => s.combat.targetOf(id))).toEqual([s.prey, s.prey, s.prey]);
  }, 60_000);

  it('and goes at once for one of a party that is on its way', () => {
    const s = scene('approach', [50, 30, 25]);
    s.still(100);
    expect(s.ent.get(s.squadId, C.Squad)?.muster).toBeUndefined();
    expect(s.far(s.members[0] as EntityId)).toBeLessThan(PERCEPTION_RADIUS - 1);
  }, 60_000);

  it('the Threats panel says when a party that waits goes home', () => {
    const { w, party } = scene('loiter', [20]);
    const strings = new Strings(w.game.registry);
    const at = (days: number): string[] => waitLines(strings, party, party.stateSince + days * TICKS_PER_DAY);
    expect(at(0)).toEqual([`They wait, and hope that somebody comes out. Left alone, they go home by themselves within ${LOITER_DAYS_RAID} days.`]);
    expect(at(LOITER_DAYS_RAID - 0.5)).toEqual(['They wait, and hope that somebody comes out. Left alone, they go home by themselves within a day.']);
    party.state = 'engage';
    expect(at(0)).toEqual([]);
  });

  it('and still says it when the party has a breaker that is out of it, and not while one is at work', () => {
    const { w, party } = scene('loiter', [20]);
    const strings = new Strings(w.game.registry);
    const ctx = { readers: w.readers, registry: w.game.registry, strings, focusOn: () => {} } as unknown as PanelContext;
    const shown = (): string => {
      const s = surface(36, 60);
      drawThreatsPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, new ThreatsPanel(), ctx, true);
      return s.lines().map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
    };
    party.breakers = ['ram'];
    party.breach = { ram: { kind: 'door', tile: -1, targetId: 0, working: false, dropped: true } as BreachPlan };
    expect(shown()).toContain('Ram dropped');
    expect(shown()).toContain('They wait, and hope that somebody comes out.');
    // A ladder on its way to a wall is work.
    party.breakers = ['ladder'];
    party.breach = { ladder: { kind: 'wall', tile: w.index(60, 20, Z), targetId: 0, working: false } as BreachPlan };
    expect(shown()).toContain('Ladder crew making for');
    expect(shown()).not.toContain('They wait, and hope');
  });
});
