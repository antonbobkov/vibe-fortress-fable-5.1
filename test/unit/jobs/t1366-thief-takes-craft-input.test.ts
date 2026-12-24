/**
 * T-1366: a craft job held an item that no longer lived. In the three-year sweep (`three-years-p2-4`,
 * shift 100) a goblin raider took three steel bars a forge's job had delivered and kept while the smith
 * sheltered; the job kept them as delivered and reserved for the six days the raider carried them, and
 * when the raider left the map with them (13 destroys escaped loot as `stolen`, in the dispatch, so the
 * jobs hear of it a tick later) the day's invariant check found `job.delivered-item-missing`. An input
 * a creature not of the fortress carries off leaves the job at once (11 § Job steps).
 */
import { describe, expect, it } from 'vitest';
import { C, type Party } from '@core/components';
import { Registrations, type TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import { memberThink, pickUpLoot } from '@systems/threats/ai';
import { spawnHostileMember } from '@systems/threats/parties';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('18'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain, spawn: w.game.world.services.spawn,
    emit: (event) => w.game.world.emit(event) };
}

/** A craftdwarf's job with its stone delivered, its worker gone from it, and a thief beside the workshop. */
function setup() {
  const w = new TestWorld({ seed: 't1366-thief-craft-input', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const shop = w.build('craftdwarf', w.index(12, 12, 32));
  const dwarf = w.spawnDwarf({ at: w.index(16, 16, 32) });
  const stone = w.spawnItem('raw_stone', 'granite', w.index(18, 16, 32));
  w.step(1);
  expect(world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'craft_stone', remaining: 1, mode: 'once' } })).toEqual({ ok: true });
  const board = (world.scheduler.byId('11') as JobsSystem).board;
  const jobAt = () => [...board.jobs.values()].find((job) => job.target.ref === shop);
  w.until(() => jobAt()?.inputs[0]?.delivered.includes(stone) === true, 3000);
  const job = jobAt()!;
  board.interrupt(dwarf, true);
  w.setLabor(dwarf, 'crafts', false);
  const items = w.readers.of<ItemsReader>('13');
  expect(items.get(stone)?.reservedBy, 'a delivered workshop input stays the job\'s').toBe(job.id);

  const partyId = world.entities.create('party');
  world.entities.add(partyId, C.Party, { civ: 'gloam', purpose: 'thief', members: [], leaderId: 0,
    state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 1 });
  const thief = spawnHostileMember(world, w.game.registry, world.rngFor('18'), partyId, 'gloam_snatcher', 'thief', items.tileOf(stone), 1, false);
  const party = world.entities.get(partyId, C.Party)!;
  return { w, board, job, jobAt, items, dwarf, stone, thief, partyId, party };
}

function leave(w: TestWorld, party: Party, thief: EntityId): void {
  party.state = 'retreat';
  w.game.world.entities.add(thief, C.Position, w.map.unpack(w.index(12, 0, 32)));
  memberThink(thief, w.game.world.entities.get(thief, C.Hostile)!, party, context(w));
  expect(w.game.world.entities.alive(thief)).toBe(false);
}

const jobFindings = (w: TestWorld) => checkInvariants(w.game).filter((f) => f.inv.startsWith('job.'));

describe('T-1366 a craft input a thief carries off leaves its job', () => {
  it('the job lets the stone go when the thief takes it, so the thief leaving with it leaves no dead id in the job', () => {
    const { w, job, items, stone, thief, party } = setup();
    pickUpLoot(thief, stone, party, context(w));
    expect(items.get(stone)?.carriedBy).toBe(thief);
    expect(job.inputs[0]!.delivered, 'no longer delivered').toEqual([]);
    expect(job.inputs[0]!.reserved, 'nor reserved').toEqual([]);
    expect(items.get(stone)?.reservedBy, 'the reservation is released').toBe(0);
    expect(jobFindings(w)).toEqual([]);

    // The thief leaves the map with the stone: 13 destroys it as `stolen` in the dispatch of the next step.
    leave(w, party, thief);
    w.step(1);
    expect(w.game.world.entities.alive(stone)).toBe(false);
    expect(w.events('ThiefEscaped').filter((e) => e['itemId'] === stone)).toHaveLength(1);
    expect(jobFindings(w), 'the tick the stone ends, before 11 hears of it').toEqual([]);
  });

  it('the crafter, back at work while the thief still holds the stone, fetches another and the thief keeps its loot', () => {
    const { w, jobAt, items, dwarf, stone, thief, party } = setup();
    pickUpLoot(thief, stone, party, context(w));
    // Knocked out where it stands, the thief keeps the stone and goes nowhere.
    w.game.world.entities.add(thief, C.Body, { ...w.game.world.entities.get(thief, C.Body)!, conscious: false });
    const other = w.spawnItem('raw_stone', 'granite', w.index(20, 16, 32));
    w.setLabor(dwarf, 'crafts', true);
    w.until(() => jobAt() === undefined, 3000);
    expect(w.game.world.entities.alive(other), 'the job used the other stone').toBe(false);
    expect(w.game.world.entities.alive(stone), 'not the one in the thief\'s hands').toBe(true);
    expect(items.get(stone)?.carriedBy).toBe(thief);
    expect(party.loot).toContain(stone);
  });
});
