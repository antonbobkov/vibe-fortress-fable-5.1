/**
 * T-968: the graphical map's frame, measured (performance-budget.md § Rendering budget; 23 §
 * Graphical mode › Performance). Shared by the Node measurement (`graphics_frame.test.ts`) and the
 * browser one (`graphics-frame.spec.ts`), which draws the lists onto a real canvas.
 *
 * A fixture's camera at 1920 × 1080 and zoom 3; each case builds the frame's draw list `FRAMES`
 * times from one renderer, the presentation clock a 60 Hz frame further each time, and takes the
 * median of the last `KEPT` (the first frames build the cache):
 *
 * - `still`: nothing changes between frames;
 * - `moved`: one item moved a tile each frame (the first loose item in the 7 × 7 square round the
 *   centre, row by row, to the floor tile beside it and back), so its chunk's layer on its level is
 *   built again every frame;
 * - `turn` and `level`: the frames right after a quarter turn and after a level down, each of the
 *   `AFTER` first frames timed on its own (the static layers in view are all new, none kept for
 *   their place: the renderer holds the view last drawn while it builds them), and the first frame
 *   that shows the new view; `levelStill` and `levelUpStill` (T-NEW level-ahead): the same after a
 *   level down and a level up from a view still for `STILL_BEFORE` frames, in which the game's
 *   renderer builds the levels next to it ahead;
 * - `season`: the same after a new season marks every layer dirty (each has an older layer of its
 *   place to stand in while it is built again, as after a lighting step: each part of a step at dusk
 *   and dawn, T-1059), and the first frame whose layers are all built again;
 * - `snowfall` (T-1075): the game at 4× in a snowfall, the world stepped a tick at a time as the
 *   frames pass (80 ticks a second at 60 frames), 06's cover changing `SNOW_CHUNKS_PER_HOUR`
 *   chunks an hour, each the next of the 5 × 5 chunks round the centre on the view's level, covered
 *   then melted in turn (every floor of it), with the events 06 and 03 send, so the renderer's
 *   staggered snow builds each chunk's level again at its stages; `played` the same with no snow, its
 *   reference (at 4× the creatures move every frame); T-1115: `played` at zoom 1 too, where the whole
 *   fortress is in view.
 *
 * The budget is judged on each frame normalised to its run's still frame ({@link normalisedMs}).
 */

import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { CHUNK_SIZE, SIM_TICKS_PER_SECOND, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import { SNOW_CHUNKS_PER_HOUR } from '@systems/weather/constants';
import type { EntityId, TileIndex } from '@core/types';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import type { Palette } from '@render/palette';
import type { Registry } from '@core/registry';
import type { SpriteAtlas } from '@render/sprites/atlas';

/** A fixture's view to measure. */
export interface FrameCase {
  readonly name: string;
  readonly centre: readonly [number, number];
  readonly z: number;
}

/** The reference fortress at its stockpile, and the played fixture at its wagon (T-1005's views). */
export const FRAME_CASES: Readonly<Record<string, FrameCase>> = {
  'reference-fortress.deepholm': { name: 'reference fortress', centre: [48, 77], z: 27 },
  'played-fortress.deepholm': { name: 'played fixture', centre: [45, 93], z: 27 },
};

/** T-1194: the played halls on their land's level, a hill over it ghosted on its cut: the browser half's with `GRAPHICS_HALLS` set. */
export const HILL_CASES: Readonly<Record<string, FrameCase>> = {
  'played-halls.deepholm': { name: 'played halls', centre: [24, 24], z: 32 },
};

export const VIEW_W = 1920;
export const VIEW_H = 1080;
export const ZOOM = 3;
export const FRAMES = 60;
export const KEPT = 40;
export const AFTER = 60;
/** The frames a view is still before the level changes in the `levelStill` cases: 3 s at 60 Hz. */
export const STILL_BEFORE = 180;
const FRAME_MS = 1000 / 60;

/**
 * The graphical frame's budget, ms (performance-budget.md § Rendering budget). Since 2026-12-14 it is
 * judged on the normalised frame ({@link normalisedMs}), not on the raw time, on two runs.
 */
export const FRAME_BUDGET_MS = 8;
/** The still frame of the runner the budget is set for, ms: a frame is normalised to a run whose still frame takes this. */
export const STILL_REFERENCE_MS = 4.0;

/**
 * A frame's time normalised to the runner (the orchestrator's decision of 2026-12-14): `ms × (4.0 / still)`,
 * `still` the median still frame of the reference fortress in the same run. GitHub's runners differ by
 * about a quarter in speed and a frame moves with its run's still frame, so this is what the frame would
 * take on a runner whose still frame takes {@link STILL_REFERENCE_MS}.
 */
export function normalisedMs(ms: number, stillMs: number): number {
  if (!(stillMs > 0)) throw new Error(`no still frame to normalise by: ${stillMs}`);
  return (ms * STILL_REFERENCE_MS) / stillMs;
}

/**
 * A case the budget is judged on: a steady case by its median frame, a run of frames after a change
 * (a turn, a level change, a new season) by every frame of it.
 */
export type BudgetCase = { readonly name: string; readonly median: number } | { readonly name: string; readonly frames: readonly number[] };

/** A case's verdict: its raw and normalised figure (the median, or the longest frame and which), and the frames over budget normalised. */
export interface BudgetRow {
  readonly name: string;
  readonly raw: number;
  readonly normalised: number;
  /** The longest frame's number (1 is the first) for a run of frames; 0 for a median. */
  readonly at: number;
  /** For a run of frames: how many are over the budget normalised, of how many, and the longest after the first. */
  readonly over: number;
  readonly of: number;
  readonly restNormalised: number;
  /** The frames over the budget normalised: their number (0: the median) and normalised time. */
  readonly overFrames: readonly { readonly at: number; readonly normalised: number }[];
  /** Within the budget on this run alone. */
  readonly within: boolean;
}

/** Each case against {@link FRAME_BUDGET_MS} on the normalised frame. */
export function budgetRows(cases: readonly BudgetCase[], stillMs: number): BudgetRow[] {
  return cases.map((c) => {
    if ('median' in c) {
      const n = normalisedMs(c.median, stillMs);
      const over = n > FRAME_BUDGET_MS;
      return { name: c.name, raw: c.median, normalised: n, at: 0, over: over ? 1 : 0, of: 1, restNormalised: n, overFrames: over ? [{ at: 0, normalised: n }] : [], within: !over };
    }
    let at = 0;
    c.frames.forEach((t, k) => {
      if (t > (c.frames[at] as number)) at = k;
    });
    const ns = c.frames.map((t) => normalisedMs(t, stillMs));
    const overFrames = ns.flatMap((n, k) => (n > FRAME_BUDGET_MS ? [{ at: k + 1, normalised: n }] : []));
    const rest = ns.slice(1).reduce((a, n) => Math.max(a, n), 0);
    return { name: c.name, raw: c.frames[at] ?? 0, normalised: ns[at] ?? 0, at: at + 1, over: overFrames.length, of: ns.length, restNormalised: rest, overFrames, within: overFrames.length === 0 };
  });
}

/** What {@link budgetCases} reads of a fixture's browser result (`graphics-frame-page.ts`'s `PageResult`). */
export interface BudgetSource {
  readonly still: { readonly frame: readonly number[] };
  readonly moved: { readonly frame: readonly number[] } | null;
  readonly played: { readonly frame: readonly number[] };
  readonly snowfall: { readonly frame: readonly number[] };
  readonly playedZoom1: { readonly frame: readonly number[] };
  readonly playedZoom4: { readonly frame: readonly number[] };
  readonly turn: readonly number[];
  readonly level: readonly number[];
  readonly levelStill: readonly number[];
  readonly levelUpStill: readonly number[];
  readonly season: readonly number[];
}

/** The budget's cases of one fixture's browser result: the steady ones by their median, the runs of frames after a change by every frame. */
export function budgetCases(r: BudgetSource): BudgetCase[] {
  return [
    { name: 'still', median: r.still.frame[0] as number },
    ...(r.moved === null ? [] : [{ name: 'one item moved a tile each frame', median: r.moved.frame[0] as number }]),
    { name: 'at 4×', median: r.played.frame[0] as number },
    { name: 'at 4× in a snowfall', median: r.snowfall.frame[0] as number },
    { name: 'at 4× at zoom 1', median: r.playedZoom1.frame[0] as number },
    { name: 'at 4× at zoom 4', median: r.playedZoom4.frame[0] as number },
    { name: 'after a turn', frames: r.turn },
    { name: 'after a level down', frames: r.level },
    { name: 'after a level down from a still view', frames: r.levelStill },
    { name: 'after a level up from a still view', frames: r.levelUpStill },
    { name: 'after a new season', frames: r.season },
  ];
}

/**
 * How near two runs' frames over the budget must lie to be the same frame come again: a frame's number
 * moves by a frame or two from run to run where the work is weighed by time on the game's clock.
 */
export const RECUR_FRAMES = 2;

/** A case judged over two runs: the frames over the budget on both (each run's), those on one run alone, and its verdict. */
export interface TwoRunRow {
  readonly name: string;
  /** The frames over on both runs, run 1's number with run 2's within {@link RECUR_FRAMES} of it (0: the median), normalised on each. */
  readonly recurring: readonly { readonly at: readonly [number, number]; readonly normalised: readonly [number, number] }[];
  /** The frames over on one run alone (1 or 2): noted, not failed. */
  readonly oneOff: readonly { readonly run: 1 | 2; readonly at: number; readonly normalised: number }[];
  readonly within: boolean;
}

/**
 * The budget over two runs (the orchestrator's rule of 2026-12-14, second; performance-budget.md §
 * Rendering budget): a frame over 8 ms normalised fails only when it recurs in the same case on both
 * runs (the same frame, within {@link RECUR_FRAMES}; a steady case's median over on both). A frame over
 * on one run alone is a one-off: noted, not failed (a trace tells whether a garbage collection, or an
 * allocation burst that comes again, lies behind it).
 */
export function twoRunVerdict(a: readonly BudgetRow[], b: readonly BudgetRow[]): TwoRunRow[] {
  return a.map((ra) => {
    const rb = b.find((x) => x.name === ra.name);
    const fb = rb?.overFrames ?? [];
    const used = new Set<number>();
    const recurring: TwoRunRow['recurring'][number][] = [];
    const oneOff: TwoRunRow['oneOff'][number][] = [];
    for (const f of ra.overFrames) {
      let best = -1;
      fb.forEach((g, k) => {
        if (used.has(k) || Math.abs(g.at - f.at) > RECUR_FRAMES) return;
        if (best < 0 || Math.abs(g.at - f.at) < Math.abs((fb[best] as (typeof fb)[number]).at - f.at)) best = k;
      });
      if (best < 0) oneOff.push({ run: 1, at: f.at, normalised: f.normalised });
      else {
        used.add(best);
        const g = fb[best] as (typeof fb)[number];
        recurring.push({ at: [f.at, g.at], normalised: [f.normalised, g.normalised] });
      }
    }
    fb.forEach((g, k) => {
      if (!used.has(k)) oneOff.push({ run: 2, at: g.at, normalised: g.normalised });
    });
    return { name: ra.name, recurring, oneOff, within: recurring.length === 0 };
  });
}

/** What one frame's list holds. */
export interface ListStats {
  readonly levels: number;
  readonly layers: number;
  readonly moving: number;
}

export interface FrameTimes {
  /** The median and the range of the kept frames, ms. */
  readonly median: number;
  readonly min: number;
  readonly max: number;
  readonly list: ListStats;
}

export interface CaseResult {
  readonly fixture: string;
  readonly still: FrameTimes;
  readonly moved: FrameTimes | null;
  /** The item moved and its two tiles. */
  readonly item: { readonly id: EntityId; readonly from: readonly [number, number]; readonly to: readonly [number, number] } | null;
  /** Each of the first frames after a turn, and after a level down, ms. */
  readonly turn: readonly number[];
  readonly level: readonly number[];
  readonly season: readonly number[];
  /** The first frame after a turn, and after a level down, that shows the new view (1 is the first; 0: none of them). */
  readonly turnShown: number;
  readonly levelShown: number;
  /** The same after a level down and a level up from a view still for STILL_BEFORE frames. */
  readonly levelStill: readonly number[];
  readonly levelUpStill: readonly number[];
  readonly levelStillShown: number;
  readonly levelUpStillShown: number;
}

export function statsOf(list: DrawList): ListStats {
  let layers = 0;
  let moving = 0;
  for (const l of list.levels) {
    layers += l.layers.length;
    moving += l.moving.length;
  }
  return { levels: list.levels.length, layers, moving };
}

function summary(times: readonly number[], list: ListStats): FrameTimes {
  const kept = times.slice(-KEPT).sort((a, b) => a - b);
  return { median: kept[Math.floor(kept.length / 2)] as number, min: kept[0] as number, max: kept[kept.length - 1] as number, list };
}

/** The first loose item on a floor in the 7 × 7 square round `(cx, cy)`, row by row, and a floor tile beside it to move it to. */
export function itemToMove(game: HeadlessGame, cx: number, cy: number, z: number): { id: EntityId; from: TileIndex; to: TileIndex } | null {
  const map = game.world.readers.map;
  const entities = game.world.readers.entities;
  for (let y = cy - 3; y <= cy + 3; y += 1) {
    for (let x = cx - 3; x <= cx + 3; x += 1) {
      const from = map.index(x, y, z);
      const id = entities.at(from).find((e) => entities.get(e, C.Item)?.containerId === 0);
      if (id === undefined) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
        const to = map.index(x + dx, y + dy, z);
        if (map.kindAt(to) === TileKind.Floor && map.buildingAt(to) === 0) return { id, from, to };
      }
    }
  }
  return null;
}

export interface FrameBench {
  /** Build one frame and return its list (timed by the caller); `behind`: the backend has not drawn every pending layer yet. */
  build(behind?: boolean): DrawList;
  /** Move the measured item to its other tile. */
  move(): void;
  turn(): void;
  levelDown(): void;
  levelUp(): void;
  /** A new season: every layer marked dirty. */
  season(): void;
  /** One frame's time of the game at 4×: the world stepped; in a snowfall, a chunk's snow changed when its time comes. */
  snowfall(snow?: boolean): void;
  /** Whether the last list built shows the camera's view (not one held while the camera's is built). */
  shows(): boolean;
  /** Whether the last list built drew every layer at its version (none standing in for a newer one). */
  settled(): boolean;
}

/**
 * A renderer and a camera on a game's fixture view at `zoom` (T-1115), its clock a 60 Hz frame further
 * each build; T-1183: with the fire light, or without it (`fireLight` false: the light before it).
 */
export function frameBench(game: HeadlessGame, c: FrameCase, deps: { registry: Registry; palette: Palette; atlas: SpriteAtlas }, zoom = ZOOM, ahead = true, fireLight = true): FrameBench & { readonly item: ReturnType<typeof itemToMove>; readonly renderer: IsoRenderer } {
  const readers = game.world.readers;
  // The game's painter's renderer: paced, building the levels next to a still view ahead (T-1115: unless asked not to), on the presentation's clock.
  const options = { ...deps, paced: true, ahead, fireLight, clock: () => performance.now() };
  const renderer = new IsoRenderer(options);
  const camera = new IsoCamera(readers.map);
  camera.resize(VIEW_W, VIEW_H);
  camera.zoom = zoom;
  camera.turnBy(toTurn(0));
  camera.centreOn(c.centre[0], c.centre[1], c.z);
  const item = itemToMove(game, c.centre[0], c.centre[1], c.z);
  let at = item?.from ?? 0;
  let frame = 0;
  // The snowfall's clock: ticks owed, chunks owed, and the next chunk.
  let ticksOwed = 0;
  let chunksOwed = 0;
  let nextChunk = 0;
  const map = game.map;
  const cols = Math.ceil(map.w / CHUNK_SIZE);
  const perLevel = cols * Math.ceil(map.h / CHUNK_SIZE);
  const snowChunk = (): void => {
    const k = nextChunk % 25;
    const snow = Math.floor(nextChunk / 25) % 2 === 0;
    nextChunk += 1;
    const cx = Math.floor(c.centre[0] / CHUNK_SIZE) + (k % 5) - 2;
    const cy = Math.floor(c.centre[1] / CHUNK_SIZE) + Math.floor(k / 5) - 2;
    if (cx < 0 || cy < 0 || cx >= cols || cy * CHUNK_SIZE >= map.h) return;
    const tiles: TileIndex[] = [];
    for (let y = cy * CHUNK_SIZE; y < Math.min(map.h, (cy + 1) * CHUNK_SIZE); y += 1) {
      for (let x = cx * CHUNK_SIZE; x < Math.min(map.w, (cx + 1) * CHUNK_SIZE); x += 1) {
        const i = map.index(x, y, c.z);
        if (map.kindAt(i) !== TileKind.Floor || ((map.flagsAt(i) & TileFlag.Snow) !== 0) === snow) continue;
        map.setFlag(i, TileFlag.Snow, snow);
        tiles.push(i);
      }
    }
    const events = [
      { type: 'TilesChanged', tiles },
      { type: 'SnowCoverChanged', chunks: [(c.z * perLevel) + cy * cols + cx] },
    ] as unknown as GameEvent[];
    renderer.onEvents(events);
  };
  return {
    item,
    renderer,
    build: (behind = false) => {
      frame += 1;
      const animMs = Math.round(frame * FRAME_MS);
      return renderer.build({ readers, view: { reducedMotion: false, animFrame: Math.floor(animMs / 500) }, camera, marks: [], animMs, behind });
    },
    move: () => {
      if (item === null) return;
      at = at === item.from ? item.to : item.from;
      game.world.services.items?.dropAt(item.id, at);
    },
    turn: () => camera.turnBy(1),
    levelDown: () => {
      camera.z -= 1;
    },
    levelUp: () => {
      camera.z += 1;
    },
    season: () => renderer.onEvents([{ type: 'SeasonChanged' }]),
    snowfall: (snow = true) => {
      ticksOwed += (4 * SIM_TICKS_PER_SECOND) / 60;
      while (ticksOwed >= 1) {
        ticksOwed -= 1;
        game.step(1);
        chunksOwed += SNOW_CHUNKS_PER_HOUR / TICKS_PER_HOUR;
        while (chunksOwed >= 1) {
          chunksOwed -= 1;
          if (snow) snowChunk();
        }
      }
    },
    shows: () => renderer.drawnView?.turn === camera.turn && renderer.drawnView.z === camera.z,
    settled: () => renderer.settled,
  };
}

/** Every case of one fixture, timed with `now` (ms). */
export function measureCase(fixture: string, game: HeadlessGame, deps: { registry: Registry; palette: Palette; atlas: SpriteAtlas }, now: () => number): CaseResult {
  const c = FRAME_CASES[fixture] as FrameCase;
  const xy = (i: TileIndex): [number, number] => [i % game.map.w, Math.floor(i / game.map.w) % game.map.h];
  const run = (each: (b: FrameBench) => void): FrameTimes => {
    const b = frameBench(game, c, deps);
    const times: number[] = [];
    let list: DrawList | null = null;
    for (let f = 0; f < FRAMES; f += 1) {
      each(b);
      const t0 = now();
      list = b.build();
      times.push(now() - t0);
    }
    return summary(times, statsOf(list as DrawList));
  };
  const still = run(() => undefined);
  const probe = frameBench(game, c, deps);
  // An even number of moves: the item ends where it lay.
  const moved = probe.item === null ? null : run((b) => b.move());
  const after = (change: (b: FrameBench) => void, before = 5): { times: number[]; shown: number } => {
    const b = frameBench(game, c, deps);
    for (let f = 0; f < before; f += 1) b.build();
    change(b);
    const times: number[] = [];
    let shown = 0;
    for (let f = 0; f < AFTER; f += 1) {
      const t0 = now();
      b.build();
      times.push(now() - t0);
      if (shown === 0 && b.shows()) shown = f + 1;
    }
    return { times, shown };
  };
  const item = probe.item === null ? null : { id: probe.item.id, from: xy(probe.item.from), to: xy(probe.item.to) };
  const turn = after((b) => b.turn());
  const level = after((b) => b.levelDown());
  const levelStill = after((b) => b.levelDown(), STILL_BEFORE);
  const levelUpStill = after((b) => b.levelUp(), STILL_BEFORE);
  return {
    fixture, still, moved, item, turn: turn.times, level: level.times, season: after((b) => b.season()).times, turnShown: turn.shown, levelShown: level.shown,
    levelStill: levelStill.times, levelUpStill: levelUpStill.times, levelStillShown: levelStill.shown, levelUpStillShown: levelUpStill.shown,
  };
}
