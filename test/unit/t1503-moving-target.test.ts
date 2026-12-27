/**
 * T-1503: a walk after a target that moves (22 § Movement helper, A target that moves): the mover goes on
 * along the path it has while the new one is found, and keeps the part of the step it has taken.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, createEntityStore, type Creature, type Motion, type Position } from '@core/components';
import { Map3D, TileKind } from '@core/map3d';
import { MovementHelper, type MovementContext } from '@core/movement';
import { STEP_COST } from '@core/path-constants';
import { PathingCore } from '@core/pathfinding';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, TileIndex } from '@core/types';
import { TestWorld } from '../scenarios/test-world';
import { fillRect, solidMap } from './path-fixtures';

class Chase {
  readonly map: Map3D;
  readonly entities = createEntityStore();
  readonly pathing: PathingCore;
  readonly movement: MovementHelper;
  readonly id: EntityId;
  tick = 0;
  readonly steps: number[] = [];
  private readonly ctx: MovementContext;

  constructor(speed: number, from: [number, number], map: Map3D = Chase.hall()) {
    this.map = map;
    const spatial = new SpatialIndex(map, this.entities);
    this.pathing = new PathingCore(map, {});
    this.movement = new MovementHelper(map, this.entities, spatial, this.pathing);
    this.ctx = { tick: 0, emit: () => {} };
    this.id = this.entities.create('creature');
    const tile = map.index(from[0], from[1], 0);
    this.entities.add<Position>(this.id, C.Position, map.unpack(tile));
    this.entities.add<Creature>(this.id, C.Creature, { species: 1, name: 'hunter', sex: 0, ageTicks: 0, faction: 'hostile', sizeClass: 60, bodyPlan: 1 });
    this.entities.add<Motion>(this.id, C.Motion, { pathId: 0, stepIndex: 0, progress: 0, speed: Math.round(speed * STEP_COST), movementClass: 'walker', repathCount: 0, waitUntil: 0 });
    spatial.insert(this.id, tile);
  }

  static hall(): Map3D {
    const map = solidMap(120, 12, 2);
    fillRect(map, 1, 1, 118, 10, 0, TileKind.Floor);
    return map;
  }

  get motion(): Motion {
    return this.entities.get<Motion>(this.id, C.Motion) as Motion;
  }

  get x(): number {
    return this.map.xOf(this.movement.tileOf(this.id));
  }

  /** One tick: the brain's `walkTo`, then the core pathing pass (skipped when `served` is false). */
  step(x: number, y: number, served = true): string {
    const before = this.movement.tileOf(this.id);
    const r = this.movement.walkTo(this.id, this.map.index(x, y, 0) as TileIndex, 'combat', { ...this.ctx, tick: this.tick });
    if (this.movement.tileOf(this.id) !== before) this.steps.push(this.tick);
    if (served) this.pathing.pathfinder.tick();
    this.tick += 1;
    return r;
  }
}

describe('T-1503 a walk after a target that moves', () => {
  for (const [name, speed] of [['the restless dead', 0.09], ['the revenant', 0.12], ['a goblin', 0.16], ['a wolf', 0.2]] as const) {
    it(`${name} at ${speed} keeps its own rate behind a quarry that steps every 8 ticks`, () => {
      const c = new Chase(speed, [1, 5]);
      for (let t = 0; t < 400; t += 1) c.step(40 + Math.floor(t / 8), 5);
      const rate = (c.x - 1) / 400;
      expect(rate / speed, `${c.x - 1} tiles in 400 ticks`).toBeGreaterThan(0.96);
      expect(rate / speed, 'and gains nothing').toBeLessThanOrEqual(1);
    });
  }

  it('goes on along the path it has while the new one waits to be served, and takes it from where it stands', () => {
    const c = new Chase(0.25, [1, 5]);
    c.step(20, 5);
    for (let t = 0; t < 8; t += 1) c.step(20, 5);
    expect(c.x).toBe(3);
    for (let t = 0; t < 12; t += 1) c.step(21 + Math.floor(t / 4), 5, false);
    expect(c.x, 'three more steps with no path served').toBe(6);
    for (let t = 0; t < 8; t += 1) c.step(24, 5);
    expect(c.x).toBe(8);
    for (let t = 0; t < 80 && c.step(24, 5) !== 'arrived'; t += 1);
    expect(c.x).toBe(24);
  });

  it('begins its step afresh when the new path turns it round, and when the target is another place', () => {
    // Two ways round a block to the far side: the quarry crosses the middle, and the short way changes.
    const map = solidMap(12, 12, 2);
    fillRect(map, 1, 1, 10, 10, 0, TileKind.Floor);
    fillRect(map, 2, 2, 9, 9, 0, TileKind.Wall);
    const c = new Chase(0.09, [5, 1], map);
    for (let t = 0; t < 8; t += 1) c.step(5, 10);
    const heading = c.pathing.pathfinder.path(c.motion.pathId)![0]!;
    const west = map.xOf(heading) < 5;
    expect(c.motion.progress).toBeGreaterThan(500);
    const far = west ? 6 : 4;
    c.step(far, 10);
    for (let x = far; x !== (west ? 9 : 1); x += west ? 1 : -1) c.step(x, 10);
    c.step(west ? 9 : 1, 10);
    expect(map.xOf(c.pathing.pathfinder.path(c.motion.pathId)![c.motion.stepIndex]!) < 5, 'turned round').toBe(!west);
    expect(c.motion.progress).toBeLessThan(500);

    const d = new Chase(0.09, [20, 5]);
    for (let t = 0; t < 8; t += 1) d.step(40, 5);
    expect(d.motion.progress).toBeGreaterThan(500);
    expect(d.step(10, 5)).toBe('pending');
    expect(d.motion).toMatchObject({ pathId: 0, progress: 0 });
  });

  it('a next tile walled up under it: it drops the old path and takes the new one', () => {
    const c = new Chase(0.25, [1, 5]);
    for (let t = 0; t < 5; t += 1) c.step(20, 5);
    expect(c.x).toBe(2);
    for (let y = 2; y <= 10; y += 1) c.map.setKind(c.map.index(3, y, 0), TileKind.Wall, 1);
    for (let t = 0; t < 200 && c.step(21, 5) !== 'arrived'; t += 1);
    expect(c.x).toBe(21);
  });

  it('gives up when the quarry steps where no path leads', () => {
    const map = Chase.hall();
    map.setKind(map.index(41, 0, 0), TileKind.Wall, 1);
    const c = new Chase(0.25, [1, 5], map);
    for (let t = 0; t < 5; t += 1) c.step(40, 1);
    c.step(41, 0);
    expect(c.step(41, 0)).toBe('unreachable');
    expect(c.motion.pathId).toBe(0);
  });

  it('a quarry that steps away and back: saved in between, the hunter goes the same way as one that was not', () => {
    const c = new Chase(0.2, [1, 5]);
    for (let t = 0; t < 6; t += 1) c.step(20, 5);
    c.step(20, 6);
    c.step(20, 5);
    const state = c.movement.saveState();
    // Nothing the helper goes by is left out: the path asked for toward the step it took back is in the save.
    const ahead = state.walks[0]![5]!;
    expect(ahead).toEqual([c.map.index(20, 5, 0), expect.any(Number), c.map.index(20, 6, 0), expect.any(Number)]);
    expect(c.pathing.pathfinder.pathResult(ahead[1]!).state).toBe('ready');
    const pathfinder = c.pathing.pathfinder.saveState();
    const went = (): unknown[] => {
      const out: unknown[] = [];
      for (let t = 0; t < 40; t += 1) { c.step(20, 6); out.push([c.x, c.motion.pathId, c.motion.stepIndex, c.motion.progress]); }
      return out;
    };
    const at = c.movement.tileOf(c.id);
    const motion = { ...c.motion };
    const first = went();
    c.movement.teleport(c.id, at);
    c.entities.add<Motion>(c.id, C.Motion, motion);
    c.pathing.pathfinder.loadState(pathfinder);
    c.movement.loadState(state);
    expect(c.movement.saveState().walks).toEqual(state.walks);
    expect(went()).toEqual(first);
  });

  it('leaves no path request behind', () => {
    const c = new Chase(0.2, [1, 5]);
    for (let t = 0; t < 400; t += 1) c.step(40 + Math.floor(t / 7), 5 + (Math.floor(t / 7) % 3), t % 3 !== 0);
    c.movement.stopWalking(c.id);
    expect((c.pathing.pathfinder as unknown as { byId: Map<number, unknown> }).byId.size).toBe(0);
  });
});

describe('T-1503 the drowned dead', () => {
  const world = (): { w: TestWorld; dead: EntityId; at: (id: EntityId) => TileIndex; walk: () => void } => {
    const w = new TestWorld({ seed: 't1503-drowned', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const dead = w.spawnCreature('drowned_dead', w.index(10, 30, Z), 'hostile:undead');
    w.game.world.entities.add(dead, C.Hostile, { partyId: 0, role: 'drowned', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    const at = (id: EntityId): TileIndex => w.game.movement.tileOf(id);
    let y = 20;
    // The dwarf walks past by hand, a tile every 7 ticks (0.15): its own brain would run or fight.
    const walk = (): void => {
      if (w.tick % 7 === 0) y += 1;
      w.game.movement.stopWalking(dwarf);
      w.game.movement.teleport(dwarf, w.index(20, y, Z));
      w.step(1);
    };
    return { w, dead, at, walk };
  };

  it('follows a dwarf that walks past, and never stands for two of its own steps', () => {
    const { dead, at, walk } = world();
    let since = 0;
    let longest = 0;
    let steps = 0;
    // Fifteen tiles of the dwarf's walk, past it at ten tiles' distance.
    for (let t = 0; t < 105; t += 1) {
      const last = at(dead);
      walk();
      since = at(dead) === last ? since + 1 : 0;
      if (since === 0) steps += 1;
      longest = Math.max(longest, since);
    }
    expect(longest).toBeLessThan(24);
    // 0.09 a tick, less the ticks before it has seen the dwarf.
    expect(steps).toBeGreaterThanOrEqual(8);
  });

  it('goes on after a load as it would have', () => {
    const { w, dead, at, walk } = world();
    // To a tick with a path asked for ahead of the one it follows.
    const ahead = (): boolean => w.game.movement.saveState().walks.some((k) => k[0] === dead && k.length > 5);
    for (let t = 0; t < 200 && !(t > 40 && ahead()); t += 1) walk();
    expect(ahead()).toBe(true);
    const again = roundTrip(w.game).game;
    expect(again.hash()).toBe(w.hash());
    for (let t = 0; t < 30; t += 1) {
      w.step(1);
      again.step();
    }
    expect(again.movement.tileOf(dead)).toBe(at(dead));
    expect(again.hash()).toBe(w.hash());
  });
});
