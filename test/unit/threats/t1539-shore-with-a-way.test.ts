/** T-1539: the drowned come out, and the mere's dead come up, on shore from which the wagon can be walked to (18 § Mist nights). */
import { describe, expect, it } from 'vitest';
import { regionSpec } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { TerrainReader } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats';
import type { MistState } from '@systems/threats/mist';
import { TestWorld } from '../../scenarios/test-world';

const mistOf = (w: TestWorld): MistState => (w.game.world.scheduler.byId('18') as unknown as { mist: MistState }).mist;
const shoreOf = (w: TestWorld): TileIndex[] => w.readers.of<TerrainReader>('03').mereShore();
const walk = (w: TestWorld, from: TileIndex, to: TileIndex): boolean => w.readers.pathing.reachable(from, to, 'walker');

/** Every tile about `at` that can be stood on becomes a wall, but for `door`. */
function shutOff(w: TestWorld, at: TileIndex, door = -1): void {
  for (const n of w.game.world.map.neighbors26(at)) if (n !== door && w.readers.pathing.passable(n, 'walker')) w.carve(n, TileKind.Wall);
}

/** A mere whose first bank tile is shut off, the wagon by the map's middle, and as many announced for tonight as the shore has tiles. */
function pocketed(seed: string): { w: TestWorld; pocket: TileIndex; wagon: TileIndex } {
  const spec = regionSpec(seed, { biome: 'taiga', relief: 1, traits: ['black_mere'] });
  const w = new TestWorld({ seed, world: 'local', spec, embark: 'none', startTick: 40 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR });
  w.step(TICKS_PER_HOUR + 1);
  const pocket = mistOf(w).queue[0]!.tile;
  const { map } = w.game.world;
  const mid = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - (map.w >> 1)), Math.abs(map.yOf(t) - (map.h >> 1)));
  const other = shoreOf(w).find((t) => t !== pocket && walk(w, t, pocket))!;
  let wagon = other;
  for (let y = 2; y < map.h - 2; y += 1) for (let x = 2; x < map.w - 2; x += 1) {
    const t = map.index(x, y, map.columnSurfaceZ(x, y));
    if (mid(t) < mid(wagon) && walk(w, t, other)) wagon = t;
  }
  shutOff(w, pocket);
  (w.game.world.scheduler.byId('10') as unknown as { wagonTile: TileIndex }).wagonTile = wagon;
  w.step(2);
  expect(shoreOf(w)).toContain(pocket);
  mistOf(w).nextDay = Math.floor(w.game.world.calendar.tick / TICKS_PER_DAY) + 1;
  w.until(() => w.events('MistGathering').length === 1, TICKS_PER_DAY);
  mistOf(w).count = 1000;
  return { w, pocket, wagon };
}

/** The tiles the drowned stand up on this night. */
function risers(w: TestWorld): TileIndex[] {
  w.until(() => w.events('RestlessRose').length === 1, TICKS_PER_DAY + 2);
  const kind = w.game.registry.table('creatures').index('drowned_dead');
  const { entities, map } = w.game.world;
  return entities.with(C.Creature).filter((id) => entities.get(id, C.Creature)?.species === kind)
    .map((id) => { const p = entities.get(id, C.Position)!; return map.index(p.x, p.y, p.z); });
}

describe('T-1539 the shore the drowned come out on', () => {
  it('is that with a way to the wagon, asked on the night; and the body that comes up lies where it can be fetched', () => {
    const { w, pocket, wagon } = pocketed('t1539-pocket');
    const shore = shoreOf(w);
    const at = risers(w);
    expect(at).not.toContain(pocket);
    expect(at.length).toBeGreaterThan(1);
    expect([...at].sort((a, b) => a - b)).toEqual(shore.filter((t) => walk(w, t, wagon)));
    w.until(() => w.events('BogBodySurfaced').length === 1, TICKS_PER_DAY);
    const [body] = w.readers.of<ThreatsReader>('18').mist()!.bodies;
    expect(walk(w, w.readers.of<ItemsReader>('13').tileOf(body!), wagon)).toBe(true);
  }, 60_000);

  it('is the same with the wagon behind a locked door', () => {
    const { w, pocket, wagon } = pocketed('t1539-locked');
    const outside = shoreOf(w).filter((t) => walk(w, t, wagon));
    const { map } = w.game.world;
    const door = map.offset(wagon, 0, 1, 0);
    shutOff(w, wagon, door);
    w.carve(door, TileKind.Floor);
    for (const dx of [-1, 1]) w.carve(map.offset(door, dx, 0, 0), TileKind.Wall);
    w.step(1);
    const id = w.build('door', door, 'granite');
    w.step(2);
    expect(walk(w, outside[0]!, wagon), 'a shut door is a way').toBe(true);
    w.submit({ type: 'SetDoorMode', buildingId: id, mode: 'locked' });
    w.step(3);
    expect(walk(w, outside[0]!, wagon), 'locked in').toBe(false);
    const at = risers(w);
    expect(at).not.toContain(pocket);
    expect(at.length).toBeGreaterThan(1);
  }, 60_000);

  it('is all of it when nothing leads to the wagon', () => {
    const { w, pocket, wagon } = pocketed('t1539-walled');
    shutOff(w, wagon);
    w.step(3);
    expect(risers(w)).toContain(pocket);
  }, 60_000);
});
