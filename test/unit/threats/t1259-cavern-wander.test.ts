/**
 * T-1259: cavern monsters stood on one tile for ever. 18 § Cavern monsters: "Monsters wander their
 * cavern", within the walkable region they stand on. The wander began a walk and never called
 * `walkTo` again, so the walk stayed pending and the monster stood still; and it picked its wander
 * tiles from any floor within ten tiles, most of them, in a cavern broken into pockets, in another
 * pocket it could not walk to.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SPEC, buildFlatTestMap } from '@app/headless';
import { C } from '@core/components';
import { CAVERN_1_Z_MAX } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { JobsSystem } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = CAVERN_1_Z_MAX;

/**
 * A cavern floor of 70 tiles (10 × 7) with a crawler in it, and beside it, behind one wall of rock,
 * pockets it cannot walk to: a long one of 45 tiles, and small ones of 1, 2 and 4 tiles.
 */
function pocketed(seed: string): { w: TestWorld; monster: EntityId; label: number } {
  const w = new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 64, 64), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
  w.digRoom(10, 20, Z, 10, 7);
  w.digRoom(8, 28, Z, 15, 3);
  w.digRoom(21, 20, Z, 1, 1);
  w.digRoom(21, 22, Z, 2, 1);
  w.digRoom(21, 24, Z, 2, 2);
  w.digRoom(10, 13, Z, 10, 6);
  // 22 labels the new rooms at the end of a tick: a monster there before that stands in no pocket yet, and may pick any floor.
  w.step(1);
  const at = w.index(14, 23, Z);
  const monster = w.spawnCreature('cave_crawler', at, 'hostile:cavern');
  w.game.world.entities.add(monster, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, unknown> }).monsterInfo
    .set(monster, { tier: 1, species: 'cave_crawler', lairTile: at, noTargetTicks: 0 });
  w.step(1);
  return { w, monster, label: w.readers.pathing.labelOf(at, 'walker') };
}

function tileOf(w: TestWorld, id: EntityId): TileIndex {
  const p = w.game.world.entities.get(id, C.Position)!;
  return w.index(p.x, p.y, p.z);
}

describe('T-1259 cavern monsters wander their pocket', () => {
  it('a monster in a pocket of 70 tiles beside other pockets moves within 600 ticks, and keeps moving', () => {
    const { w, monster } = pocketed('t1259-moves');
    const start = tileOf(w, monster);
    const seen = new Set<TileIndex>([start]);
    for (let t = 0; t < 600; t += 1) {
      w.step(1);
      seen.add(tileOf(w, monster));
    }
    expect(tileOf(w, monster) !== start || seen.size > 1, 'it left its first tile').toBe(true);
    expect(seen.size, 'it walked over many tiles, not one step').toBeGreaterThan(5);
    expect(w.game.world.entities.get(monster, C.Hostile)?.behaviorState).toBe('wander');
  });

  it('every wander tile it picks lies in its own walkable pocket', () => {
    const { w, monster, label } = pocketed('t1259-label');
    expect(label).not.toBe(0);
    const targets = new Set<TileIndex>();
    for (let t = 0; t < 1200; t += 1) {
      const target = w.game.world.services.movement?.walkTarget(monster) ?? -1;
      if (target >= 0) targets.add(target);
      w.step(1);
    }
    expect(targets.size, 'it picked several wander tiles').toBeGreaterThan(2);
    for (const target of targets) {
      expect(w.readers.pathing.labelOf(target, 'walker'), `wander tile ${target} is in its own pocket`).toBe(label);
    }
  });

  it('a dig a crawler threatens from its pocket opens again once the crawler wanders off', () => {
    // Play-test 17: a corridor dug to the cavern's wall; the last tile, (20,23), stayed "threatened"
    // for ever. The cavern's tile (20,22) lies beside the corridor's end (21,23), so the crawler can
    // come at every stand tile of the dig (past a slit in the corner between them: two walls there keep it off, T-1789); standing still within THREAT_RADIUS of them, it held the
    // job blocked for good. Wandering its pocket of 70 tiles, it goes out of THREAT_RADIUS of them.
    const w = new TestWorld({ seed: 't1259-stalemate', registry, map: buildFlatTestMap(registry, 64, 64), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
    w.digRoom(10, 20, Z, 10, 7);
    w.digRoom(20, 22, Z, 1, 1);
    w.digRoom(21, 23, Z, 8, 1);
    w.carve(w.index(21, 22, Z), TileKind.Fortification);
    const rock = w.index(20, 23, Z);
    w.discover(rock);
    const miner = w.spawnDwarf({ at: w.index(27, 23, Z) });
    const at = w.index(14, 23, Z);
    const crawler = w.spawnCreature('cave_crawler', at, 'hostile:cavern');
    w.game.world.entities.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, unknown> }).monsterInfo
      .set(crawler, { tier: 1, species: 'cave_crawler', lairTile: at, noTargetTicks: 0 });
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 5 }).ok).toBe(true);
    w.step(1);
    const b = (w.game.world.scheduler.byId('11') as JobsSystem).board;
    const job = [...b.jobs.values()].find((j) => j.target.ref === rock) as Job;
    expect(job).toBeDefined();
    b.setWorker(miner, { jobId: job.id });
    job.state = 'working';
    job.workerId = miner;
    b.threatInterrupt(miner, crawler);
    expect(job.blockedReason, 'the crawler threatens every stand tile').toBe('threatened');
    const reopened = w.until(() => job.state !== 'blocked', 3 * 1200);
    expect(reopened, 'the dig is offered again within three days').toBeGreaterThanOrEqual(0);
  });
});
