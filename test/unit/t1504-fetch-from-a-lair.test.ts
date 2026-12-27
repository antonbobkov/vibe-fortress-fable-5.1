/**
 * T-1504: the tile an input lies on counts as a tile the job is worked from (11 § Assignment step 1 and
 * step 4, § Job steps' interruptions, § Blocking and retry): a haul or a burial is not passed from dwarf to
 * dwarf while a hostile stands by what it fetches.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag, type Motion } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import type { TerrainSystem } from '@systems/terrain';
import { jobBlockText } from '@ui/messages';
import { TestWorld } from '../scenarios/test-world';
import { strings } from './ui/ui-fixture';

const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const board = (w: TestWorld): JobsSystem['board'] => (w.game.world.scheduler.byId('11') as JobsSystem).board;
const jobs = (w: TestWorld): Job[] => [...board(w).jobs.values()];
const at = (w: TestWorld, id: EntityId): TileIndex => w.movement.tileOf(id);
const lies = (w: TestWorld, item: EntityId): TileIndex => w.readers.of<ItemsReader>('13').tileOf(item);
const apart = (w: TestWorld, a: TileIndex, b: TileIndex): number => Math.max(Math.abs(w.map.xOf(a) - w.map.xOf(b)), Math.abs(w.map.yOf(a) - w.map.yOf(b)));
const kill = (w: TestWorld, id: EntityId, by: EntityId): void => {
  killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), id, 'killed', by);
};

/** A crawler that never leaves its tile, and three dwarves at home 40 tiles off. */
function lair(seed: string): { w: TestWorld; monster: EntityId; dwarves: EntityId[]; den: TileIndex } {
  const w = flat(seed);
  const den = w.index(20, 40, Z);
  const monster = w.spawnCreature('cave_crawler', den, 'hostile:cavern');
  w.game.world.entities.add(monster, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
  w.game.world.entities.add(monster, C.Motion, { ...(w.game.world.entities.get(monster, C.Motion) as Motion), speed: 0 });
  const dwarves = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(60, 38 + k * 2, Z) }));
  return { w, monster, dwarves, den };
}

/** Steps `ticks`, the monster held to its den, and returns the dwarves that came within 8 tiles of it. */
function visitors(w: TestWorld, dwarves: readonly EntityId[], monster: EntityId, den: TileIndex, ticks: number): Set<EntityId> {
  const seen = new Set<EntityId>();
  for (let t = 0; t < ticks; t += 1) {
    if (at(w, monster) !== den) w.movement.teleport(monster, den);
    w.step(1);
    for (const d of dwarves) if (w.game.world.entities.alive(d) && apart(w, at(w, d), den) <= 8) seen.add(d);
  }
  return seen;
}

const pile = (w: TestWorld): void => {
  const zoneId = w.zone('stockpile', Array.from({ length: 24 }, (_, k) => w.index(62 + (k % 6), 44 + Math.floor(k / 6), Z)));
  expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: { categories: ['armor', 'tool'] } })).toEqual({ ok: true });
};

describe('T-1504 a haul from beside a hostile', () => {
  it('one flight from it holds every piece of the gear `threatened`, and all are fetched when it is dead', () => {
    const { w, monster, dwarves, den } = lair('t1504-gear');
    const gear = ['axe', 'helm', 'mail_shirt'].map((type, k) => w.spawnItem(type, 'iron', w.index(21, 39 + k, Z)));
    pile(w);
    expect(visitors(w, dwarves, monster, den, 1500).size).toBeGreaterThan(0);
    // Those on their way when the first one fled have turned back; nobody sets out again.
    expect([...visitors(w, dwarves, monster, den, 1500)]).toEqual([]);
    const hauls = jobs(w).filter((j) => gear.includes(j.target.ref));
    expect(hauls).toHaveLength(3);
    for (const j of hauls) expect([j.state, j.blockedReason, j.data['threatHostile']]).toEqual(['blocked', 'threatened', monster]);
    const text = jobBlockText({ readers: w.game.world.readers, registry: w.game.registry, strings }, hauls[0]!);
    expect(text.long).toBe(`Threatened: a cave crawler at (20,40,z${Z}). Nobody goes to fetch from there until it is gone.`);
    // (The board alone: 18 counts a monster put on the map by hand only on a load.)
    const state = (g: TestWorld['game']): unknown => (g.world.scheduler.byId('11') as JobsSystem).serialize();
    expect(state(roundTrip(w.game).game)).toEqual(state(w.game));

    kill(w, monster, 0);
    const home = (): boolean => gear.every((id) => w.map.xOf(lies(w, id)) >= 62);
    for (let t = 0; t < 3000 && !home(); t += 1) w.step(1);
    expect(home()).toBe(true);
  });

  it('a body beside a hostile is left where it lies', () => {
    const { w, monster, dwarves, den } = lair('t1504-body');
    const dead = w.spawnDwarf({ at: w.index(22, 40, Z), name: 'Egil' });
    w.build('coffin', w.index(66, 36, Z), 'granite');
    kill(w, dead, monster);
    w.step(5);
    const bury = (): Job | undefined => jobs(w).find((j) => j.data['dwarfId'] === dead);
    expect(bury()).toBeDefined();
    // T-1824: nobody goes at all while the one that killed him is about there.
    expect([...visitors(w, dwarves, monster, den, 3000)]).toEqual([]);
    expect(bury()).toMatchObject({ state: 'blocked', blockedReason: 'death_place' });
  });
});

describe('T-1504 a job that takes any item of a kind', () => {
  it('passes by the one beside the hostile for one farther off, and waits `threatened` when there is no other', () => {
    const { w, monster, dwarves } = lair('t1504-any');
    const b = board(w);
    const type = w.game.registry.table('items').index('axe');
    const near = w.spawnItem('axe', 'iron', w.index(22, 40, Z));
    const far = w.spawnItem('axe', 'iron', w.index(70, 60, Z));
    w.step(1);
    const spot = w.index(34, 40, Z);
    const id = b.create('t1504', { type: 'haul_to_stockpile', target: { kind: 'tile', ref: spot }, workTile: spot, inputs: [{ filter: { type }, count: 1 }] });
    const job = b.jobs.get(id)!;
    expect(b.claim(dwarves[0]!, job)).toBe(true);
    expect(job.inputs[0]!.reserved, 'nobody has met it: the nearest').toEqual([near]);
    b.threatInterrupt(dwarves[0]!, monster);
    expect([job.state, job.inputs[0]!.reserved.length], 'let go, and open to all').toEqual(['open', 0]);
    expect(b.claim(dwarves[1]!, job)).toBe(true);
    expect(job.inputs[0]!.reserved).toEqual([far]);
    b.interrupt(dwarves[1]!, true);
    b.releaseReservations(job);
    w.game.world.services.items!.consume(far, 1);
    expect(b.claim(dwarves[1]!, job)).toBe(false);
    expect(job).toMatchObject({ state: 'blocked', blockedReason: 'threatened' });
    expect(b.threatHolds(job)).toBe(true);
    w.spawnItem('axe', 'iron', w.index(70, 60, Z));
    expect(b.threatHolds(job), 'another axe is enough').toBe(false);
  });
});

describe('T-1504 the bearer\'s truce', () => {
  it('a good of a barrow at home is hauled back into it by day, past its waking keeper, and not by night', () => {
    const w = flat('t1504-truce');
    const middle = w.index(40, 40, Z);
    const { barrows } = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
    barrows.push({
      centre: middle, stone: w.index(40, 40, Z + 1), openAt: -1, byId: 0, opened: false,
      goods: [{ type: 'short_sword', material: 'bronze', quality: 2, tile: w.index(39, 40, Z) }],
    });
    const dwarf = w.spawnDwarf({ at: w.index(70, 40, Z) });
    w.until((v) => v.readers.calendar.hour === 9, 3000);
    barrows[0]!.openAt = middle;
    barrows[0]!.byId = dwarf;
    w.step(2);
    const wight = barrows[0]!.keeperId!;
    const [sword] = barrows[0]!.laid as [EntityId];
    w.items.dropAt(sword, w.index(66, 40, Z));
    w.items.setFlag(sword, ItemFlag.Forbidden, false);
    const b = board(w);
    const end = w.index(41, 40, Z);
    const back = (key: string): Job => b.jobs.get(b.create(key, { type: 'haul_to_stockpile', target: { kind: 'entity', ref: sword }, workTile: end, inputs: [{ filter: { itemId: sword }, count: 1 }] }))!;
    const job = back('t1504-back');
    // Even a dwarf that has met the keeper may bring it back by day.
    expect([b.avoidsThreat(job, middle, wight), b.avoidsThreat(job, middle)]).toEqual([false, true]);
    job.data['threatHostile'] = wight;
    expect(b.threatHolds(job)).toBe(false);
    for (let t = 0; t < 700 && lies(w, sword) !== end; t += 1) w.step(1);
    expect(lies(w, sword)).toBe(end);
    expect(w.events('AttackResolved')).toHaveLength(0);

    // To take it out of there is no truce, by day or night; to bring it, none by night.
    const out = b.jobs.get(b.create('t1504-out', { type: 'haul_to_stockpile', target: { kind: 'entity', ref: sword }, workTile: w.index(70, 40, Z), inputs: [{ filter: { itemId: sword }, count: 1 }] }))!;
    expect(b.avoidsThreat(out, middle, wight)).toBe(true);
    b.cancel(out.id, 'test');
    w.items.dropAt(sword, w.index(66, 40, Z));
    w.items.setFlag(sword, ItemFlag.Forbidden, true);
    w.until((v) => v.readers.calendar.hour === 22, 3000);
    expect(b.avoidsThreat(back('t1504-night'), middle, wight)).toBe(true);
  });
});
