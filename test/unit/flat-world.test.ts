import { describe, expect, it } from 'vitest';
import { buildFlatTestMap, HeadlessGame, type HeadlessOptions } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { Connectivity } from '@core/connectivity';
import { TileKind } from '@core/map3d';
import { flatMap } from '../scenarios/flat-world';
import { graphDiff } from '../scenarios/graph-diff';
import { TestWorld } from '../scenarios/test-world';
import { expectSameWorld, sameWorld } from '../same-world';

// A `TestWorld` on the flat map begins on a copy of the map and its path labels (`test/scenarios/flat-world.ts`), and a
// test that compares two games each tick does without hashing their grids (`test/same-world.ts`).
const options: HeadlessOptions = { seed: 'flat-copy', world: 'flat-test', embark: 'default' };

/** The labels of a game's map, as `Connectivity` holds them. */
const labelsOf = (game: HeadlessGame): unknown => {
  const inside = game.pathing.connectivity as unknown as Record<string, unknown>;
  return { revision: inside['revision'], labels: inside['labels'], globalRuns: inside['globalRuns'], lastDirty: inside['lastDirty'], dirty: game.map.chunks.map((c) => c.dirtyPath) };
};

describe('a flat test world begins on a copy', () => {
  it('the copied map is the built one, and every copy is its own', () => {
    const built = buildFlatTestMap();
    for (let k = 0; k < 2; k += 1) {
      const copy = flatMap();
      expect(graphDiff(copy, built, 'map')).toEqual([]);
      copy.kind.fill(0);
      copy.chunks.forEach((c) => { c.dirtyPath = false; });
    }
  });

  it('the copied labels are those of a full labelling, in the first world and the next', () => {
    const plain = new HeadlessGame(options);
    for (let k = 0; k < 3; k += 1) {
      const w = new TestWorld(options);
      expect(labelsOf(w.game)).toEqual(labelsOf(plain));
      // What one world digs is not in the next.
      w.digRoom(40, 40, 30, 5, 5);
      w.step(2);
    }
  });

  it('the heat of the magma is that of the first tick, in the first world and the next, and with the magma touched', () => {
    const heatOf = (game: HeadlessGame): unknown => {
      const inside = game.world.scheduler.byId('05') as unknown as Record<string, unknown>;
      return {
        sources: [...(inside['magmaSourceChunks'] as Set<number>)], signatures: [...(inside['magmaSignatures'] as Map<number, number>)], started: inside['started'], recomputes: inside['recomputes'],
        overrides: Buffer.from(game.map.tempOverride).toString('base64'), dirty: game.map.chunks.map((c) => c.dirtyRender),
      };
    };
    const changes: ((game: HeadlessGame) => void)[] = [
      () => undefined,
      () => undefined,
      // Magma elsewhere, the sea drained in one place, and rock dug out above it.
      (g) => { g.map.fluid[g.map.index(50, 50, 32)] = 15; },
      (g) => { g.map.fluid[g.map.fluid.findIndex((f) => (f & 7) > 0)] = 0; },
      (g) => { g.map.setKind(g.map.fluid.reduce((last, f, i) => ((f & 7) > 0 ? i : last), 0) + g.map.w * g.map.h, TileKind.Open, 0); },
      () => undefined,
    ];
    for (const change of changes) {
      const [plain, copied] = [new HeadlessGame(options), new TestWorld(options).game];
      for (const game of [plain, copied]) {
        game.map.chunks.forEach((c) => { c.dirtyRender = false; });
        change(game);
        game.step(40);
      }
      expect(heatOf(copied)).toEqual(heatOf(plain));
    }
  });

  it('a world on a copy plays as one the game builds', () => {
    const plain = new HeadlessGame(options);
    const w = new TestWorld(options);
    for (let k = 0; k < 6; k += 1) {
      expect(w.hash()).toBe(plain.hash());
      plain.step(50);
      w.step(50);
    }
  });

  it('a world with terrain hooks or a registry of its own is built and labelled as ever', () => {
    const at = (w: TestWorld): number => w.pathing.connectivity.label(w.index(50, 50, 32), 'walker');
    expect(at(new TestWorld({ ...options, hooks: { blocksMovementAt: () => true } }))).toBe(0);
    expect(at(new TestWorld({ ...options, registry: contentRegistry() }))).toBeGreaterThan(0);
    const w = new TestWorld(options);
    w.map.setKind(w.index(50, 50, 32), TileKind.Wall, 1);
    w.pathing.connectivity.rebuildAll();
    expect(w.pathing.connectivity).toBeInstanceOf(Connectivity);
    expect(at(w)).toBe(0);
  });
});

describe('two games compared without hashing their grids', () => {
  const pair = (): [HeadlessGame, HeadlessGame] => [new TestWorld(options).game, new TestWorld(options).game];

  it('are the same as long as their hashes are', () => {
    const [a, b] = pair();
    expect(sameWorld(a, b)).toBe(true);
    a.step(1);
    expect(a.hash()).not.toBe(b.hash());
    expect(sameWorld(a, b)).toBe(false);
    b.step(1);
    expect(sameWorld(a, b)).toBe(true);
    expect(() => { expectSameWorld(a, b); }).not.toThrow();
  });

  it.each(['kind', 'material', 'fluid', 'designation', 'flags', 'tempOverride'] as const)('differ by one tile of %s, as their hashes do', (grid) => {
    const [a, b] = pair();
    a.map[grid][123_456] = (a.map[grid][123_456] as number) + 1;
    expect(a.hash()).not.toBe(b.hash());
    expect(() => { expectSameWorld(a, b, 'tick 7'); }).toThrow(/tick 7/);
  });

  it('differ by a building on the map, an entity, the fortress and a random stream, as their hashes do', () => {
    const changes: ((g: HeadlessGame) => void)[] = [
      (g) => { g.map.buildingAt.set(5, 77); },
      (g) => { g.world.entities.create('item'); },
      (g) => { g.world.fortress.alert = 'hearth'; },
      (g) => { g.world.rngFor('16').int(0, 9); },
    ];
    for (const change of changes) {
      const [a, b] = pair();
      change(a);
      expect(a.hash()).not.toBe(b.hash());
      expect(sameWorld(a, b)).toBe(false);
    }
  });
});
