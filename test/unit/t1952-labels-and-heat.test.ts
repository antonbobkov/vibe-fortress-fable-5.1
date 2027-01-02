/**
 * T-1952: the path labels of a whole map pass over the chunks nobody can enter, and a chunk's heat is summed along its
 * rows. Both must come out as the plain way gives them: the flood fill of every chunk, and `overrideAt` of every tile.
 */
import { expect, it } from 'vitest';
import { generatedSpec, HeadlessGame } from '@app/headless';
import { Connectivity } from '@core/connectivity';
import { FLUID_TYPE_BIT, type Map3D } from '@core/map3d';
import { chunkTiles, overrideAt, recomputeChunk, type OverrideSources } from '@systems/materials/temperature';
import { graphDiff } from '../scenarios/graph-diff';

const game = new HeadlessGame({ seed: 't1952', world: 'local', spec: generatedSpec('t1952') });
const map = game.map;
const labels = (c: Connectivity): unknown => (c as unknown as { labels: unknown }).labels;

it('the labels of a generated map are those of a flood fill of every chunk', () => {
  const graph = game.pathing.graph;
  const plain = new Connectivity(map, {
    passable: (i, cls) => graph.passable(i, cls),
    closedToAll: () => false,
    cornerBlocks: (i, cls) => graph.cornerBlocks(i, cls),
    forEachVerticalLink: (i, cls, fn) => graph.forEachVerticalLink(i, cls, fn),
    doorAt: (i) => graph.doorAt(i),
  });
  const quick = new Connectivity(map, graph);
  plain.rebuildAll();
  quick.rebuildAll();
  expect(graphDiff(labels(quick), labels(plain), 'labels')).toEqual([]);
  // And again, over what the last time left.
  quick.rebuildAll();
  expect(graphDiff(labels(quick), labels(plain), 'labels')).toEqual([]);
});

/** Every chunk's overrides against those of its tiles one by one; what stood there before must not matter. */
function compare(sources: OverrideSources, on: Map3D): void {
  for (let c = 0; c < on.chunkCount; c += 1) {
    const tiles = chunkTiles(on, c);
    const want = tiles.map((i) => overrideAt(on, i, sources));
    for (const i of tiles) on.tempOverride[i] = 3;
    recomputeChunk(on, c, sources);
    const got = tiles.map((i) => on.tempOverride[i]);
    if (want.some((v, k) => v !== got[k])) expect(got, `chunk ${c}`).toEqual(want);
  }
}

it('the heat of magma in any place, at the map\'s edges too, with springs, snow, cold, fire and ice', () => {
  const quiet: OverrideSources = { isBurning: () => false, isWarmSpring: (i) => i % 97 === 0, colds: [{ tile: map.index(40, 40, 32), radius: 6 }] };
  compare(quiet, map);
  // Magma strewn over the map, every ninth tile or so.
  for (let i = 0; i < map.tileCount; i += 1) if (Math.imul(i + 1, 0x9e3779b1) >>> 0 < 0x1c000000) map.fluid[i] = FLUID_TYPE_BIT | 7;
  compare(quiet, map);
  compare({ ...quiet, isBurning: (i) => i % 5003 === 0, isIce: (i) => i % 7001 === 0 }, map);
});
