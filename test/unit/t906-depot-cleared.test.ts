/**
 * T-906: the goods a caravan left at the trade depot (bought, taken back or unsold) were hauled at the
 * general haul priority, behind a backlog of a hundred and more hauls of the same priority nearer to
 * every hauler (11 § Assignment: a job does not age), and lay outdoors by the caravan road for months,
 * where the parties carried them off. The three-year script now clears the depot as a player does: the
 * hauls of the goods lying loose on its tiles go at DEADLINE, all but the crafts, the next caravan's.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { CombatReader, SquadWithId } from '@systems/combat';
import type { JobsReader } from '@systems/jobs';
import { HAUL_PRIORITY } from '@systems/jobs/constants';
import { clearDepot } from '../scenarios/three_years_economy';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

describe('T-906 the three-year script clears the trade depot', () => {
  it('raises the hauls of the goods lying on the depot to DEADLINE, the crafts and the goods elsewhere left as they are', () => {
    const w = new TestWorld({ seed: 't906-depot', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const depot = w.build('trade_depot', w.index(20, 20, Z), 'granite');
    const pile: number[] = [];
    for (let y = 40; y < 44; y += 1) for (let x = 40; x < 44; x += 1) pile.push(w.index(x, y, Z));
    const zone = w.zone('stockpile', pile);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: zone, filter: 'everything' }).ok).toBe(true);
    const at = w.game.world.entities.get(depot, C.Building)!.footprint[0]!;
    const bandage = w.spawnItem('bandage', 'flax_cloth', at, 5);
    const bar = w.spawnItem('bar', 'steel', at, 2);
    const figurine = w.spawnItem('figurine', 'granite', at, 1);
    const elsewhere = w.spawnItem('bar', 'iron', w.index(30, 30, Z), 1);
    // The one hauler stands in a squad on duty (as in T-570's test): the hauls stand open, none taken.
    const hauler = w.spawnDwarf({ at: w.index(10, 10, Z) });
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
    const squad = w.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [hauler] }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' }).ok).toBe(true);
    w.step(5);
    const jobs = w.readers.of<JobsReader>('11');
    const haul = (id: number) => jobs.byKey(`haul:${id}`);
    for (const id of [bandage, bar, figurine, elsewhere]) {
      expect(haul(id)?.state, 'its hauler on duty: the job stands open').toBe('open');
      expect(haul(id)?.priority, 'at the general haul priority').toBe(HAUL_PRIORITY);
    }

    clearDepot(w);
    expect(haul(bandage)?.priority, 'a good bought and put down at the depot').toBe(4);
    expect(haul(bar)?.priority).toBe(4);
    expect(haul(figurine)?.priority, 'the crafts stay for the next caravan').toBe(HAUL_PRIORITY);
    expect(haul(elsewhere)?.priority, 'a good lying elsewhere waits as before').toBe(HAUL_PRIORITY);
  });
});
