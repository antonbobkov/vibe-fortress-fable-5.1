/**
 * T-1762 (`18` § Cavern monsters): what lives in a cavern lies on its ground and not on a shelf, so that it can come up;
 * at the breach it lies on the far shore; it goes for whoever is near it and not for a hall across the map; a shut door holds it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, regionSpec } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { CAVERN_BANDS, cavernOver } from '@systems/terrain/api';
import { cavernGround } from '@systems/terrain/cavern-way';
import type { CavernMonsterInfo } from '@systems/threats/caverns';
import { CAVE_FAR_SHORE, CAVE_SEEK_RADIUS } from '@systems/threats/constants';
import { TestWorld } from '../../scenarios/test-world';
import { cavernRoom } from '../terrain/cavern-room';

const monsters = (w: TestWorld): Map<EntityId, CavernMonsterInfo> => (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo;
const tileOf = (w: TestWorld, id: EntityId): TileIndex => { const p = w.game.world.entities.get(id, C.Position)!; return w.index(p.x, p.y, p.z); };
const apart = (w: TestWorld, a: TileIndex, b: TileIndex): number => Math.max(Math.abs(w.map.xOf(a) - w.map.xOf(b)), Math.abs(w.map.yOf(a) - w.map.yOf(b)), Math.abs(w.map.zOf(a) - w.map.zOf(b)));

describe('T-1762 on a map as worldgen makes it', () => {
  const w = new TestWorld({ seed: 'descent', world: 'local', embark: 'none', spec: regionSpec('descent', { wealth: 3, peril: 1, geology: 'igneous' }) });

  it('lays all but the spider on the ground of its cavern, where a stair comes down', () => {
    const seen = new Set<string>();
    const third = new Set([...monsters(w).values()].filter((i) => i.tier === 3).map((i) => i.species));
    expect(third.has('blind_stalker') && third.has('troll')).toBe(true);
    for (const [id, info] of monsters(w)) {
      if (info.tier === 0 || info.species === 'magma_wyrm') continue;
      const at = tileOf(w, id);
      const [low] = CAVERN_BANDS[info.tier]!;
      seen.add(info.species);
      if (info.species === 'giant_cave_spider') { expect(w.map.zOf(at)).toBeGreaterThanOrEqual(low); continue; }
      expect(w.map.zOf(at), info.species).toBeLessThan(low);
      expect(cavernOver(w.map, at)).toBe(info.tier);
      expect(cavernGround(w.map, w.readers.pathing, info.tier).has(w.readers.pathing.labelOf(at, 'walker'))).toBe(true);
    }
    expect([...seen].sort()).toEqual(['blind_stalker', 'cave_crawler', 'giant_cave_spider', 'troll']);
  });

  it('has them on the far shore at the breach', () => {
    const near = [...monsters(w)].find(([, info]) => info.species === 'cave_crawler')!;
    const breach = near[1].lairTile;
    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: breach, open: true });
    w.step(1);
    for (const [id, info] of monsters(w)) if (info.species === 'cave_crawler') expect(apart(w, tileOf(w, id), breach), info.species).toBeGreaterThanOrEqual(CAVE_FAR_SHORE - 1);
  });
});

/** Cavern one, 40 long, a stair up from its west end to a room of the hall, and a crawler `far` tiles east of the stair's foot. */
function opened(far: number): { w: TestWorld; crawler: EntityId; dwarf: EntityId; way: TileIndex } {
  const w = new TestWorld({ seed: 't1762', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
  const [low] = CAVERN_BANDS[1]!;
  const Z = low - 1;
  cavernRoom(w, 1, 12, 52, 10, 14);
  const top = Z + 8;
  w.carve(w.index(10, 12, Z), TileKind.StairsUp);
  w.carve(w.index(11, 12, Z), TileKind.Floor);
  for (let z = Z + 1; z < top; z += 1) w.carve(w.index(10, 12, z), TileKind.StairsUpDown);
  w.carve(w.index(10, 12, top), TileKind.StairsDown);
  w.digRoom(4, 11, top, 4, 3);
  const way = w.index(8, 12, top);
  w.carve(way, TileKind.Floor);
  w.carve(w.index(9, 12, top), TileKind.Floor);
  w.step(1);
  for (const id of [...monsters(w).keys()]) { w.game.world.entities.destroy(id); monsters(w).delete(id); }
  const at = w.index(11 + far, 12, Z);
  const crawler = w.spawnCreature('cave_crawler', at, 'hostile:cavern');
  w.game.world.entities.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  monsters(w).set(crawler, { tier: 1, species: 'cave_crawler', lairTile: at, noTargetTicks: 0 });
  const dwarf = w.spawnDwarf({ at: w.index(5, 12, top) });
  w.step(1);
  return { w, crawler, dwarf, way };
}

const state = (w: TestWorld, id: EntityId): string | undefined => w.game.world.entities.get(id, C.Hostile)?.behaviorState;

describe('T-1762 what comes up', () => {
  it('goes for a dwarf within CAVE_SEEK_RADIUS tiles of it, up the stair, and for nobody farther off', () => {
    const near = opened(4);
    near.w.step(3);
    expect(state(near.w, near.crawler)).toBe('seek');
    near.w.until(() => near.w.game.world.entities.alive(near.crawler) && near.w.map.zOf(tileOf(near.w, near.crawler)) > CAVERN_BANDS[1]![0] + 2, TICKS_PER_DAY);
    const far = opened(CAVE_SEEK_RADIUS + 12);
    far.w.step(3);
    expect(state(far.w, far.crawler)).toBe('wander');
  });

  it('is held by a shut door: it tries it, goes home, and tries again', () => {
    const { w, crawler, dwarf, way } = opened(4);
    for (let y = 11; y <= 13; y += 1) for (let x = 4; x <= 10; x += 1) w.discover(w.index(x, y, w.map.zOf(way)));
    w.build('door', way, 'oak');
    w.step(1);
    let home = 0;
    for (let t = 0; t < TICKS_PER_DAY; t += 1) {
      w.step(1);
      if (cavernOver(w.map, tileOf(w, crawler)) === 1) home = t;
      expect(w.map.xOf(tileOf(w, crawler)) >= 9 || w.map.zOf(tileOf(w, crawler)) < w.map.zOf(way)).toBe(true);
    }
    // It tried the door and went home again.
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(home).toBeGreaterThan(TICKS_PER_DAY / 2);
    expect(w.game.world.entities.alive(dwarf)).toBe(true);
  });

  it('goes home when nobody is left to go for', () => {
    const { w, crawler, dwarf, way } = opened(4);
    w.game.world.services.movement!.teleport(crawler, way);
    w.game.world.entities.destroy(dwarf);
    w.until(() => cavernOver(w.map, tileOf(w, crawler)) === 1, 3 * TICKS_PER_DAY);
    expect(cavernOver(w.map, tileOf(w, crawler))).toBe(1);
  });
});
