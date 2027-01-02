/**
 * The producer side of 11: the `JobSink` a producer is handed each tick
 * (`module-interfaces.md` § JobProducer: "Producers are responsible for idempotence: they check
 * with `sink.exists(key)` before creating"), the job spec a producer writes, and the item seam.
 *
 * The item seam: jobs reserve inputs and fetch tools through 13's item search
 * (`algorithms/jobs-and-hauling.md` § Assignment, `findItems`, `findItem`), which arrives with
 * M2. Until then 11 uses {@link NO_ITEMS}: no input can be found, and the tool a job needs is taken
 * to be in hand, so digging works before items exist (docs/archive/decisions-archive.md D-054). The unit tests drive the
 * reservation and fetch logic with an in-memory stub of the same interface.
 */

import type { EntityId, Priority, TileIndex } from '@core/types';
import type { ItemFilter, Job, TargetKind, Tool } from './state';

/** What a producer asks for. `type` is a `jobTypes` id. */
export interface JobSpec {
  readonly type: string;
  readonly priority?: Priority | number;
  readonly target: { readonly kind: TargetKind; readonly ref: number; readonly ref2?: number };
  readonly workTile: TileIndex | 'adjacent' | 'at' | 'ranged';
  readonly inputs?: readonly { readonly filter: ItemFilter; readonly count: number; readonly wholeItem?: true }[];
  readonly tool?: Tool | null;
  readonly data?: Readonly<Record<string, unknown>>;
}

/** The sink of `JobProducer.produce(ctx, sink)`. */
export interface JobSink {
  exists(key: string): boolean;
  /** Idempotent: an existing key returns the existing job's id. */
  create(key: string, spec: JobSpec): number;
  /** Cancel a job by key (the producer's target went away). */
  cancelKey(key: string, reason: string): void;
  cancel(jobId: number, reason: string): void;
  byKey(key: string): Readonly<Job> | undefined;
  setPriority(jobId: number, priority: Priority): void;
  /** The keys of the live jobs that start with `prefix`, sorted (a producer's sweep of its own jobs). */
  keysWithPrefix?(prefix: string): string[];
}

/**
 * `11` § Standing orders: the jobs of a switch that was turned off, by key. Those nobody has taken up are called off;
 * one under way is finished.
 */
export function callOffUnclaimed(sink: Pick<JobSink, 'byKey' | 'cancel'>, keys: Iterable<string>): void {
  for (const key of keys) {
    const job = sink.byKey(key);
    if (job !== undefined && (job.state === 'open' || job.state === 'blocked')) sink.cancel(job.id, 'target_invalid');
  }
}

/** 13's item search and item handling, as 11 uses them. */
export interface ItemSource {
  /** `findItems(filter, n, from, cls, {reservable: true})`, nearest first; `allowed` rejects the items it refuses a location of. */
  findItems(filter: ItemFilter, n: number, from: TileIndex, allowed?: (tile: TileIndex) => boolean): EntityId[];
  /** Craft inputs count units even when several units share a stack. */
  findUnits?(filter: ItemFilter, n: number, from: TileIndex, split?: boolean, allowed?: (tile: TileIndex) => boolean): EntityId[];
  /** The searches a build of any material makes, one after another until one finds enough: of a finished piece the cheapest stuff first, metal last (14 § Placement 2). */
  cheapestFirst?(filter: ItemFilter): readonly ItemFilter[];
  /** Whether a filter of a build's input takes any material. */
  takesAny?(filter: ItemFilter): boolean;
  /** Whether it asks for a finished piece (a door, a barrel), not for stone, wood, metal or cloth. */
  asksForPiece?(filter: ItemFilter): boolean;
  /** Whether `findItems` (or, with `units`, `findUnits` unsplit) finds `n` on the tiles of `area` that `allowed` takes, without a search of the whole stock (T-1796). */
  foundWithin?(filter: ItemFilter, n: number, units: boolean, from: TileIndex, area: ReadonlySet<TileIndex>, allowed?: (tile: TileIndex) => boolean): boolean;
  /** No fewer units than `findItems` or `findUnits` could find under the filter from anywhere (13 `reservableUnits`); Infinity when unknown. */
  reservableUnits?(filter: ItemFilter): number;
  /** Current units in an item id; used by jobs whose input count denotes units. */
  countOf?(itemId: EntityId): number;
  /** A free tool of the kind (`tag: pick`, `axe`, …) near `from`, of that material when one is given (03's wardstone: a deepsilver pick), or 0; none in a cavern that is kept out of (18), but with `below`. */
  findTool(tool: Tool, from: TileIndex, material?: number, below?: boolean): EntityId;
  /** The nearest item the filter takes that lies under water too deep to stand in, which no other search finds, or 0. */
  sunkItem?(filter: ItemFilter, from: TileIndex): EntityId;
  /** {@link sunkItem} for a tool of the kind. */
  sunkTool?(tool: Tool, from: TileIndex, material?: number): EntityId;
  /** The free picks and axes under water, as a key: a search for a tool kept over ticks holds only while it stands. */
  sunkTools?(): string;
  /** 13's count of item placements (an item placed, lifted, contained, made or gone): no item has moved while it stands (T-1434). */
  placeNotices?(): number;
  /** The worker already carries the tool in the weapon slot; for `ranged`, a launcher and its own ammunition. */
  hasTool(workerId: EntityId, tool: Tool): boolean;
  /** The item the worker holds as that tool (its `toolId`, else its weapon slot), or 0 (T-828: a pick's metal sets its pace). */
  heldTool?(workerId: EntityId, tool: Tool): EntityId;
  /**
   * What a worker must still fetch to hunt: a free launcher (0 when it holds one) and a free stack of
   * that launcher's ammunition (0 when it holds some). Null when it cannot have both. As {@link findTool} with `below`.
   */
  findRangedKit?(workerId: EntityId, from: TileIndex, below?: boolean): { launcher: EntityId; ammo: EntityId } | null;
  /**
   * The worker's weapon slot holds a weapon that is not a launcher with ammunition (a soldier's axe,
   * a channel): 16 shoots only what it wields, so it takes no ranged job (11 § Assignment).
   */
  wieldsOtherWeapon?(workerId: EntityId): boolean;
  /** A stack of at most `n` units of the item: the item itself, or a part split from it. */
  limitStack?(itemId: EntityId, n: number): EntityId;
  reserve(itemId: EntityId, jobId: number): void;
  release(itemId: EntityId): void;
  /**
   * The job an item is reserved to, 0 when it is free, -1 when it no longer exists (F-17b: a
   * delivered input is revalidated against this before a job resumes or consumes).
   */
  reservedFor?(itemId: EntityId): number;
  /** Where an item is (its container's tile when inside one), or -1. */
  tileOf(itemId: EntityId): TileIndex;
  /** Whether an item lies free: nobody has it, and no job. */
  free?(itemId: EntityId): boolean;
  /** The carry weight of an item, its whole stack (13 § Portable value); Infinity for a container that holds something. */
  loadOf?(itemId: EntityId): number;
  pickUp(itemId: EntityId, workerId: EntityId): void;
  dropAt(itemId: EntityId, tile: TileIndex): void;
  equip(workerId: EntityId, itemId: EntityId): void;
}

/**
 * The item seam before 13 exists (D-054): nothing can be found, and the tool is in hand. Reserving,
 * moving and equipping are never reached.
 */
export const NO_ITEMS: ItemSource = Object.freeze({
  findItems: (): EntityId[] => [],
  findTool: (): EntityId => 0,
  hasTool: (): boolean => true,
  reserve: (): void => {},
  release: (): void => {},
  tileOf: (): TileIndex => -1,
  pickUp: (): void => {},
  dropAt: (): void => {},
  equip: (): void => {},
});
