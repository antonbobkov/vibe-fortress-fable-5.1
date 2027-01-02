/**
 * The simulation host and the frame loop.
 *
 * Implements `01-architecture/simulation-core.md` § The simulation host (`InProcessHost`) and
 * § The frame loop, verbatim: the accumulator, the 250 ms cap, `MAX_TICKS_PER_FRAME` and `MAX_TICK_MS_PER_FRAME`, "fell
 * behind: run slower, never skip", and the hidden-tab pause of `tech-stack.md` § Frame and
 * simulation loop ("When the tab is hidden, the simulation pauses. On return it does not catch
 * up.").
 *
 * `save` and `load` write and read the container of `save-format.md` through `game-save.ts`
 * (T-M2-11).
 */

import { FLAT_TEST_SPEC, HeadlessGame, type HeadlessEmbark, type HeadlessOptions } from '@app/headless';
import { edgeWagonSite } from '@systems/embark/edge-site';
import { STUDIES_AT_EMBARK } from '@systems/workshops/constants';
import { MAX_TICK_MS_PER_FRAME, MAX_TICKS_PER_FRAME, SIM_TICKS_PER_SECOND } from '@core/constants';
import { C } from '@core/components';
import { LOAD_SHEDDING_RATE_SAMPLE_MS, LOAD_SHEDDING_STOPPED_MS } from '@core/performance-constants';
import { AnimalsSystem } from '@systems/animals';
import { LoadShedding, type SheddingRule } from './load-shedding';
import { gameHeader, loadGame, SaveTaking, type LoadedGame, type SaveOptions } from '@app/game-save';
import { packSections, sealSave, type SaveKind } from '@app/save-manager';
import { hidden, inSlices, type Pace, pause, sliceMs } from '@app/slices';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { HostStats, World } from '@core/world';
import type { LocalMapSpec } from '@systems/embark';
import type { WorldMap } from '@systems/worldgen';
import { ruinsOf } from '@systems/terrain/generate/ruins';
import { Playground, type PlaygroundTerrain } from '@app/playground';
import { contentRegistry } from '@content/loader';
import type { Registry } from '@core/registry';

/** A save's slices are short, ms: a frame of an old hall has little room beside its picture. */
const SAVE_SLICE_MS = 6;
const SAVE_PACE: Pace = { sliceMs: () => (hidden() ? sliceMs() : SAVE_SLICE_MS), rest: () => pause(0) };

/** `simulation-core.md` § The simulation host: 0 is paused. */
export type Speed = 0 | 1 | 2 | 4;

export type Unsubscribe = () => void;

/**
 * `NewGameSpec`: the world seed and what to build. `'flat-test'` is the fixture map; `'local'`
 * generates the local map of `spec` (03) and runs 02's arrival with `embark` (T-M1-12, T-M1-13).
 */
export interface NewGameSpec {
  readonly seed: string;
  readonly world?: 'flat-test' | 'local';
  readonly fortressName?: string;
  /** The region's `LocalMapSpec` (`world: 'local'`). */
  readonly spec?: LocalMapSpec;
  /** The party: `'none'`, a preset, or the embark screen's session. */
  readonly embark?: HeadlessEmbark;
  /** The generated world the region belongs to; kept for the world-level readers. */
  readonly worldMap?: WorldMap;
  /** A new game on a generated site studies (12 § Studies); `STUDIES_AT_EMBARK` when absent. */
  readonly studies?: boolean;
}

export interface SimulationHost {
  /** Actual progress includes explicit host.step calls as well as frame-driven ticks. */
  readonly tick?: number;
  readonly rateEpoch?: number;
  /** A save is being taken, for which the game stands still. */
  readonly saving?: boolean;
  observeTickRate?(nowMs: number, actualRate: number, requestedRate: number): void;
  interruptTickRate?(): void;
  newGame(spec: NewGameSpec): Promise<void>;
  setSpeed(speed: Speed): void;
  speed(): Speed;
  submit(command: Command): void;
  step(ticks: number): void;
  readonly readers: ReaderSet;
  onEvents(listener: (events: readonly GameEvent[]) => void): Unsubscribe;
  /**
   * The events queued for the next tick's delivery and not yet heard: what a command given while
   * paused has emitted. Presentation reads them to mark what it must redraw now, and hears them
   * again, with every listener, at the next tick.
   */
  pendingEvents?(): readonly GameEvent[];
  stats(): HostStats;
}

/**
 * The in-process host of version 1: `readers` are the world's own readers and `step` runs the
 * world synchronously. A `WorkerHost` would implement the same interface behind a snapshot
 * protocol; nothing in presentation would change.
 */
export class InProcessHost implements SimulationHost {
  /** Platform clock injection keeps core and systems independent of wall time. */
  constructor(private readonly now: () => number = () => performance.now()) {}
  private game: HeadlessGame | null = null;
  private current: Speed = 0;
  private readonly shedding = new LoadShedding((rule, enabled) => this.applyShedding(rule, enabled));
  private epoch = 0;

  get tick(): number { return this.game?.tick ?? 0; }
  get rateEpoch(): number { return this.epoch; }
  get loadSheddingActive(): boolean { return this.shedding.active; }
  observeTickRate(nowMs: number, actualRate: number, requestedRate: number): void {
    this.shedding.observe(nowMs, actualRate, requestedRate);
  }
  interruptTickRate(): void { this.shedding.interrupt(); }

  private applyShedding(rule: SheddingRule, enabled: boolean): void {
    if (rule === 2) this.game?.pathing.pathfinder.setLoadShedding(enabled);
    if (rule === 3) {
      const animals = this.game?.world.scheduler.byId('08');
      if (animals instanceof AnimalsSystem) animals.setLoadShedding(enabled);
    }
  }

  private configureShedding(): void {
    const game = this.require();
    const dwarf = game.registry.table('creatures').index('dwarf');
    game.pathing.pathfinder.setLoadShedding(false, (id) => {
      const creature = game.world.entities.get(id, C.Creature);
      return creature !== undefined && creature.species !== dwarf;
    });
    this.epoch += 1;
  }
  /** Final saves are inspectable but cannot accept commands or advance. */
  private finalView = false;
  /**
   * Commands accepted since the running game was created or loaded. Not saved: the app compares it
   * with its value at the last save to find changes made while paused (24 § Game menu).
   */
  commandCount = 0;
  /** The generated world of the running game, or `null` for the fixture map. */
  worldMap: WorldMap | null = null;
  /** The running playground (24 § Playground), or `null` in a game. */
  playground: Playground | null = null;
  /**
   * T-1191: the next game's wagon by the arrival edge, as `02` § Arrival placed it before T-1191
   * (`edgeWagonSite`), for an e2e script whose plan was drawn round it. Set only by a test through
   * the e2e hook; a play leaves it false and the wagon stands near the map's centre.
   */
  wagonAtEdge = false;

  /** The world, once `newGame` has built one. */
  get world(): World {
    return this.require().world;
  }

  get headless(): HeadlessGame {
    return this.require();
  }

  get started(): boolean {
    return this.game !== null;
  }

  /**
   * `simulation-core.md` § Startup sequence steps 3 and 4. The `flat-test` world is built through
   * `app/headless.ts`, which already wires the pathing stack, the spatial index and the
   * connectivity pass; the generated world arrives with T-M1-05.
   */
  async newGame(spec: NewGameSpec): Promise<void> {
    const options: HeadlessOptions = {
      seed: spec.seed,
      now: this.now,
      world: spec.world ?? 'flat-test',
      ...(spec.fortressName === undefined ? {} : { fortressName: spec.fortressName }),
      ...(spec.spec === undefined ? {} : { spec: spec.spec }),
      ...(spec.embark === undefined ? {} : { embark: spec.embark }),
      ...(this.wagonAtEdge ? { wagonSite: edgeWagonSite(spec.spec?.arrivalEdge ?? FLAT_TEST_SPEC.arrivalEdge) } : {}),
      // 12 § Studies: a new game on a generated site begins studying at its arrival while the
      // switch is on; the test build's `flat-test` start knows everything, as a scenario world does.
      ...((spec.studies ?? STUDIES_AT_EMBARK) && spec.world === 'local' ? { studies: true } : {}),
      // 02 § Ruins (T-686): the ended fortresses' ruins on the chosen site.
      ...(spec.spec === undefined || spec.worldMap?.ruins === undefined ? {} : { ruins: ruinsOf(spec.worldMap, spec.spec.regionId) }),
      ...(spec.worldMap === undefined ? {} : { worldMap: spec.worldMap }),
    };
    this.shedding.reset();
    this.game = new HeadlessGame(options);
    this.playground = null;
    this.commandCount = 0;
    this.configureShedding();
    this.finalView = false;
    this.worldMap = spec.worldMap ?? null;
    // Step 5: "begins the frame loop paused".
    this.current = 0;
    return Promise.resolve();
  }

  /**
   * `save-format.md` § Load procedure: the loaded game replaces the running one and starts paused
   * (step 6). The caller restores the `ui` section it returns.
   */
  async load(blob: Uint8Array): Promise<LoadedGame> {
    const loaded = await loadGame(blob, { now: this.now });
    this.shedding.reset();
    this.game = loaded.game;
    this.playground = null;
    this.commandCount = 0;
    this.configureShedding();
    this.finalView = loaded.header.kind === 'final';
    this.worldMap = loaded.worldMap;
    this.current = 0;
    return loaded;
  }

  /**
   * A playground (24 § Playground) replaces the running game, paused: a generated site of the
   * terrain with no creatures, whose commands are carried out at once.
   */
  async newPlayground(terrain: PlaygroundTerrain, registry: Registry = contentRegistry()): Promise<void> {
    this.shedding.reset();
    const playground = new Playground(terrain, registry, this.now);
    this.game = playground.game;
    this.playground = playground;
    this.commandCount = 0;
    this.configureShedding();
    this.finalView = false;
    this.worldMap = null;
    this.current = 0;
    return Promise.resolve();
  }

  /** The save being taken, if any. */
  private taking: SaveTaking | null = null;

  /** A save is being taken of the running game: no tick runs until it is ({@link FrameDriver}). */
  get saving(): boolean {
    return this.taking !== null && !this.taking.done && this.taking.game === this.game;
  }

  /**
   * `persistence.md` § Autosave and snapshots: the game stands still while its sections are taken, a slice at a time, so
   * that the page goes on drawing; they are packed and stored while it plays on. A tick or a command that comes before
   * the sections are taken, from elsewhere than the frame loop, has the rest of them taken first.
   */
  save(options: Omit<SaveOptions, 'worldMap'>): Promise<Uint8Array> {
    return this.saveAll(options, [options.kind])[0] as Promise<Uint8Array>;
  }

  /** One save of this moment for each of `kinds`: its sections are taken and packed once. */
  saveAll(options: Omit<SaveOptions, 'worldMap' | 'kind'>, kinds: readonly SaveKind[]): Promise<Uint8Array>[] {
    const game = this.require();
    this.taking?.finish();
    const headers = kinds.map((kind) => gameHeader(game, kind, options));
    const taking = this.taking = new SaveTaking(game, { ...options, worldMap: this.worldMap });
    const body = inSlices(taking.work(), SAVE_PACE).then((sections) => {
      if (this.taking === taking) this.taking = null;
      return packSections(sections, options.compress);
    });
    return headers.map((header) => body.then((packed) => sealSave(header, packed)));
  }

  /** Called after every tick `step` runs; the app takes its autosave there, between ticks. */
  afterTick: (() => void) | null = null;

  get viewOnly(): boolean { return this.finalView; }
  setViewOnly(value: boolean): void { this.finalView = value; if (value) this.setSpeed(0); }

  setSpeed(speed: Speed): void {
    if (this.finalView && speed !== 0) return;
    if (speed !== this.current) { this.epoch += 1; this.interruptTickRate(); }
    this.current = speed;
  }

  speed(): Speed {
    return this.current;
  }

  submit(command: Command): boolean {
    if (this.finalView) return false;
    if (this.playground !== null) {
      // 24 § Playground: carried out at once; while paused, one tick settles it.
      this.playground.submit(command, this.current === 0);
      this.commandCount += 1;
      return true;
    }
    this.taking?.finish();
    const world = this.require().world;
    world.submit(command);
    this.commandCount += 1;
    // A presentation listener may submit, but its batch must finish before another command
    // mutates the world. Those submissions remain queued for the next command phase.
    if (this.current === 0 && !world.events.isSealed) world.commandPhase(true);
    return true;
  }

  step(ticks: number): void {
    if (ticks <= 0 || this.finalView) return;
    const game = this.require();
    for (let k = 0; k < ticks; k += 1) {
      this.taking?.finish();
      game.step(1);
      this.afterTick?.();
    }
  }

  get readers(): ReaderSet {
    return this.require().world.readers;
  }

  onEvents(listener: (events: readonly GameEvent[]) => void): Unsubscribe {
    return this.require().world.onEvents(listener);
  }

  pendingEvents(): readonly GameEvent[] {
    return this.game === null ? [] : this.game.world.events.peek();
  }

  stats(): HostStats {
    return this.require().world.stats();
  }

  private require(): HeadlessGame {
    if (this.game === null) throw new Error('host: no game; call newGame() first');
    return this.game;
  }
}

export interface FrameDriverOptions {
  readonly host: SimulationHost;
  readonly render: () => void;
  /** The wall clock the ticks' time is read from, ms (`performance.now` by default). */
  readonly clock?: () => number;
}

/**
 * `simulation-core.md` § The frame loop, as written:
 *
 * ```
 * onFrame(nowMs):
 *   if document.hidden: accumulatorMs = 0; render(); return
 *   if speed == 0 or host.saving: accumulatorMs = 0; render(); return
 *   tickIntervalMs = 1000 / (SIM_TICKS_PER_SECOND × speed)
 *   accumulatorMs += min(nowMs − lastFrameMs, 250)
 *   ticksStartMs = clock()
 *   while accumulatorMs ≥ tickIntervalMs and ticksThisFrame < MAX_TICKS_PER_FRAME: host.step(1) …
 *     if host.saving: accumulatorMs = 0; break
 *     if clock() − ticksStartMs ≥ MAX_TICK_MS_PER_FRAME: break
 *   if accumulatorMs ≥ tickIntervalMs: accumulatorMs = 0     // fell behind
 *   render(); lastFrameMs = nowMs
 * ```
 */
export class FrameDriver {
  /** The cap on the time a single frame may contribute; a long stall does not burst. */
  static readonly MAX_FRAME_MS = 250;

  private readonly host: SimulationHost;
  private readonly render: () => void;
  private readonly clock: () => number;
  private accumulatorMs = 0;
  private behindNow = false;
  private lastFrameMs = 0;
  private ticks = 0;
  private completedTicks = 0;
  private rateStartMs: number | null = null;
  private rateStartTick = 0;
  private rateSpeed: Speed = 0;
  private rateEpoch = 0;

  private resetRate(nowMs: number): void {
    this.host.interruptTickRate?.();
    this.rateStartMs = nowMs;
    this.rateStartTick = this.host.tick ?? this.completedTicks;
    this.rateSpeed = this.host.speed();
    this.rateEpoch = this.host.rateEpoch ?? 0;
  }

  private sampleRate(nowMs: number, speed: Speed): void {
    const start = this.rateStartMs;
    if (start === null || nowMs - start < LOAD_SHEDDING_RATE_SAMPLE_MS) return;
    const tick = this.host.tick ?? this.completedTicks;
    const actual = (tick - this.rateStartTick) * 1000 / (nowMs - start);
    const requested = SIM_TICKS_PER_SECOND * speed;
    // One completed wall-time window is evidence over its whole interval (D-210).
    this.host.observeTickRate?.(start, actual, requested);
    this.host.observeTickRate?.(nowMs, actual, requested);
    this.rateStartMs = nowMs;
    this.rateStartTick = tick;
  }

  constructor(options: FrameDriverOptions) {
    this.host = options.host;
    this.render = options.render;
    this.clock = options.clock ?? (() => performance.now());
  }

  /** Ticks simulated in the last frame; the status bar reads the rate from it. */
  get lastFrameTicks(): number {
    return this.ticks;
  }

  get accumulator(): number {
    return this.accumulatorMs;
  }

  /**
   * The last frame stopped with ticks still owed (`MAX_TICKS_PER_FRAME` or `MAX_TICK_MS_PER_FRAME`) and
   * dropped them: the game runs slower than its speed.
   */
  get behind(): boolean {
    return this.behindNow;
  }

  /** The game stands still for a save. */
  private waits(): boolean {
    return this.host.saving === true;
  }

  onFrame(nowMs: number, hidden: boolean): void {
    this.ticks = 0;
    this.behindNow = false;
    const speed = this.host.speed();
    if (hidden || speed === 0 || this.waits()) {
      this.resetRate(nowMs);
      this.accumulatorMs = 0;
      // The pseudo-code returns without moving `lastFrameMs`, which would let the first frame
      // after a pause add up to the 250 ms cap; "On return it does not catch up" is the rule.
      // See docs/01-architecture/simulation-core.md § Commands.
      this.lastFrameMs = nowMs;
      this.render();
      return;
    }
    // A computer that slept hides no tab: only the gap between two frames tells.
    if (this.rateStartMs === null || speed !== this.rateSpeed || (this.host.rateEpoch ?? 0) !== this.rateEpoch || nowMs - this.lastFrameMs >= LOAD_SHEDDING_STOPPED_MS) this.resetRate(nowMs);
    const tickIntervalMs = 1000 / (SIM_TICKS_PER_SECOND * speed);
    this.accumulatorMs += Math.min(nowMs - this.lastFrameMs, FrameDriver.MAX_FRAME_MS);
    // A frame's ticks stop at `MAX_TICK_MS_PER_FRAME` of wall time (after the tick that crosses it), so a
    // tick slower than the speed asks for slows the game, not the frames: input and drawing keep their frame.
    const ticksStartMs = this.accumulatorMs >= tickIntervalMs ? this.clock() : 0;
    while (this.accumulatorMs >= tickIntervalMs && this.ticks < MAX_TICKS_PER_FRAME) {
      this.host.step(1);
      this.accumulatorMs -= tickIntervalMs;
      this.ticks += 1;
      this.completedTicks += 1;
      // The tick had a save taken: the next one waits for it, and what is owed is dropped.
      if (this.waits()) {
        this.accumulatorMs = 0;
        break;
      }
      if (this.clock() - ticksStartMs >= MAX_TICK_MS_PER_FRAME) break;
    }
    // Fell behind: run slower, never skip and never burst.
    if (this.accumulatorMs >= tickIntervalMs || this.ticks === MAX_TICKS_PER_FRAME) {
      this.behindNow = this.accumulatorMs >= tickIntervalMs;
      this.accumulatorMs = 0;
    }
    if (this.host.speed() === speed && (this.host.rateEpoch ?? 0) === this.rateEpoch) this.sampleRate(nowMs, speed);
    else this.resetRate(nowMs);
    this.render();
    this.lastFrameMs = nowMs;
  }

  /** The frame clock starts where the first frame does, so the first frame simulates nothing. */
  reset(nowMs: number): void {
    this.accumulatorMs = 0;
    this.lastFrameMs = nowMs;
    this.ticks = 0;
    this.resetRate(nowMs);
  }
}
