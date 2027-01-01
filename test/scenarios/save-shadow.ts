/**
 * A loaded game run beside the unbroken one (the save audit of 2026-12-22; a CI test since T-1455).
 *
 * `startShadow(a)` saves and loads `a` in memory (`roundTrip`, the same sections and restore as a
 * file) and hooks `a`'s world so that each tick `a` steps, the load steps too, and each command the
 * script applies to `a` from outside a tick is applied to the load as well. Every `every` ticks the
 * two world hashes are compared; at the first difference, what differs is named section by section
 * (`stateDiff`) and the shadow stops. The unbroken game is never touched, so a long script keeps its
 * own timeline. Right after the load, and again after one tick, every object the two games hold is
 * walked (`graphDiff`): what the load did not give back.
 */
import { roundTrip } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { entityIndex, type ComponentType } from '@core/entities';
import type { Command, CommandResult } from '@core/commands';
import { foldPath, graphDiff, graphDiffRoots, type GraphDiff } from './graph-diff';
import { sameWorld } from '../same-world';

export interface ShadowResult {
  readonly label: string;
  readonly savedAt: number;
  /** Ticks the two ran side by side. */
  readonly ticks: number;
  /** The tick of the first hash difference seen (checked every `every` ticks), or null. */
  readonly divergedAt: number | null;
  /** The last tick at which the hashes were seen equal. */
  readonly lastEqual: number;
  /** What differs at `divergedAt`, section by section. */
  readonly diff: GraphDiff[];
  /** The hash right after the load differed from the unbroken game's. */
  readonly loadHashDiffers: boolean;
  /** A command the script applied gave another result in the load. */
  readonly commandMismatch: string | null;
  /** Objects that differ right after the load, and still after the first tick (folded paths). */
  readonly unrestored: GraphDiff[];
  readonly unrestoredAfterTick: GraphDiff[];
  /** Save and load, milliseconds (in memory, uncompressed). */
  readonly roundTripMs: number;
}

/** Paths the object walk leaves out: timing, listeners and the test harness's own hooks. */
const SKIP: readonly RegExp[] = [
  /\.listeners\b/, /\.tickTimings\b/, /\.lastTickMs$/, /\.now$/, /Timing/i, /\.timings?\b/i,
  /\.instrument\b/, /\.measurements?\b/,
];

/** A per-section view of a game's state, for naming what differs. */
export function stateView(game: HeadlessGame): Record<string, unknown> {
  const map = game.map;
  const entities = game.world.entities;
  const types = entities.componentTypes();
  const byId = new Map<number, Record<string, unknown>>();
  for (const id of entities.allIds()) {
    const index = entityIndex(id);
    const row: Record<string, unknown> = { kind: entities.kind(id) };
    for (const type of types as ComponentType<unknown>[]) {
      const store = entities.store(type);
      if (store.has(index)) row[type.name] = store.get(index);
    }
    byId.set(id, row);
  }
  const systems: Record<string, unknown> = {};
  for (const system of game.world.scheduler.inOrder()) systems[system.id] = system.serialize();
  return {
    map: { kind: map.kind, material: map.material, fluid: map.fluid, designation: map.designation, flags: map.flags, tempOverride: map.tempOverride, buildingAt: map.buildingEntries() },
    entities: byId,
    calendar: game.world.calendar.tick,
    fortress: game.world.fortress,
    rng: game.world.rngState(),
    systems,
  };
}

/** What differs between two games' states, section by section. */
export function stateDiff(a: HeadlessGame, b: HeadlessGame, limit = 60): GraphDiff[] {
  return graphDiff(stateView(a), stateView(b), 'state', { limit });
}

/** Every object of the two games, walked side by side. */
export function objectDiff(a: HeadlessGame, b: HeadlessGame, limit = 2000): GraphDiff[] {
  const leaves = new Set<object>([a.registry as object, b.registry as object]);
  const roots: [unknown, unknown, string][] = [];
  const sa = a.world.scheduler.inOrder();
  const sb = b.world.scheduler.inOrder();
  for (let k = 0; k < sa.length; k += 1) roots.push([sa[k], sb[k], `sys${sa[k]?.id}`]);
  roots.push([a.world.services, b.world.services, 'services'], [a.pathing, b.pathing, 'pathing'], [a.spatial, b.spatial, 'spatial'],
    [a.movement, b.movement, 'movement'], [a.world.entities, b.world.entities, 'entities'], [a.map, b.map, 'map'], [a.world, b.world, 'world'], [a, b, 'game']);
  return graphDiffRoots(roots, { limit, skip: SKIP, leaves, depth: 18 });
}

export interface ShadowOptions {
  readonly label: string;
  readonly ticks: number;
  readonly every?: number;
  /** Compare every tick for this many ticks first (default 20). */
  readonly closeTicks?: number;
  /** Walk the objects of both games after the load and after one tick (default true). */
  readonly objects?: boolean;
  readonly onDone?: (result: ShadowResult) => void;
  /** Called with the loaded game before it runs (to listen to its events). */
  readonly onStart?: (b: HeadlessGame) => void;
}

export interface Shadow {
  readonly done: boolean;
  /** Stop now (the result is reported through `onDone`). */
  stop(): void;
}

/** Start a loaded game beside `a`; see the file's comment. */
export function startShadow(a: HeadlessGame, options: ShadowOptions): Shadow {
  const every = options.every ?? 100;
  const closeTicks = options.closeTicks ?? 20;
  const savedAt = a.tick;
  const t0 = process.hrtime.bigint();
  const b = roundTrip(a).game;
  const roundTripMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const loadHashDiffers = b.hash() !== a.hash();
  options.onStart?.(b);
  const objects = options.objects ?? true;
  const unrestored = objects ? objectDiff(a, b) : [];
  let unrestoredAfterTick: GraphDiff[] = [];
  let commandMismatch: string | null = null;
  let divergedAt: number | null = loadHashDiffers ? savedAt : null;
  let lastEqual = loadHashDiffers ? -1 : savedAt;
  let diff: GraphDiff[] = loadHashDiffers ? stateDiff(a, b) : [];
  let ran = 0;
  let inTick = false;
  let done = false;

  const worldA = a.world;
  const originalStep = worldA.step;
  const originalApply = worldA.applyCommand;
  const originalSubmit = worldA.submit;

  const finish = (): void => {
    if (done) return;
    done = true;
    worldA.step = originalStep;
    worldA.applyCommand = originalApply;
    worldA.submit = originalSubmit;
    options.onDone?.({
      label: options.label, savedAt, ticks: ran, divergedAt, lastEqual, diff, loadHashDiffers, commandMismatch,
      unrestored, unrestoredAfterTick, roundTripMs,
    });
  };

  worldA.applyCommand = function hooked(this: typeof worldA, command: Command): CommandResult {
    if (inTick) return originalApply.call(worldA, command);
    const copy = structuredClone(command);
    const ra = originalApply.call(worldA, command);
    const rb = b.world.applyCommand(copy);
    if (commandMismatch === null && (ra.ok !== rb.ok || (!ra.ok && !rb.ok && ra.reason !== rb.reason))) {
      commandMismatch = `tick ${a.tick}: ${command.type} ${JSON.stringify(ra)} vs ${JSON.stringify(rb)}`;
    }
    return ra;
  };
  worldA.submit = function hooked(this: typeof worldA, command: Command): void {
    const copy = structuredClone(command);
    originalSubmit.call(worldA, command);
    b.world.submit(copy);
  };
  worldA.step = function hooked(this: typeof worldA): void {
    inTick = true;
    try {
      originalStep.call(worldA);
    } finally {
      inTick = false;
    }
    if (done) return;
    b.world.step();
    ran += 1;
    if (ran === 1 && objects) unrestoredAfterTick = objectDiff(a, b);
    if (divergedAt === null && (ran <= closeTicks || ran % every === 0 || ran === options.ticks)) {
      if (sameWorld(a, b)) lastEqual = a.tick;
      else {
        divergedAt = a.tick;
        diff = stateDiff(a, b);
        finish();
        return;
      }
    }
    if (ran >= options.ticks || divergedAt !== null) finish();
  };

  return {
    get done() { return done; },
    stop: finish,
  };
}

/** Group object differences by folded path, with a count and one example. */
export function groupDiffs(diffs: readonly GraphDiff[]): { path: string; count: number; example: string }[] {
  const groups = new Map<string, { path: string; count: number; example: string }>();
  for (const d of diffs) {
    const key = foldPath(d.path);
    const g = groups.get(key);
    if (g === undefined) groups.set(key, { path: key, count: 1, example: `${d.path}: ${d.what}` });
    else g.count += 1;
  }
  return [...groups.values()];
}

/**
 * Run a load of `game` beside it for `options.ticks` ticks, stepping the unbroken game with `step`
 * (a `TestWorld`'s, so that its event capture runs), and return the result (T-1455). The object walk
 * is off unless asked for.
 */
export function runBeside(game: HeadlessGame, step: () => void, options: ShadowOptions): ShadowResult {
  let result: ShadowResult | null = null;
  const shadow = startShadow(game, { objects: false, ...options, onDone: (r) => { result = r; options.onDone?.(r); } });
  while (!shadow.done) step();
  if (result === null) throw new Error(`${options.label}: the shadow gave no result`);
  return result;
}

/** One line for a test's log: where the load parted from the unbroken game, and what differed. */
export function describeShadow(r: ShadowResult): string {
  const head = `${r.label} saved@${r.savedAt} ran ${r.ticks}`;
  if (r.divergedAt === null && r.commandMismatch === null) return `${head}: equal`;
  const parted = r.divergedAt === null ? '' : ` parted at ${r.divergedAt}${r.loadHashDiffers ? ' (at the load)' : ''}`;
  const cmd = r.commandMismatch === null ? '' : ` command ${r.commandMismatch}`;
  return `${head}:${parted}${cmd}\n${r.diff.map((d) => `    ${d.path}: ${d.what}`).join('\n')}`;
}
