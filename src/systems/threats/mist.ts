/**
 * The mist nights of the black mere: 18 § Mist nights. On a map with a mere (03 § The black mere) the
 * drowned walk on nights this schedule sets and announces a day ahead; at the sunrise after each the
 * mere gives up one of its dead, a bog body, which walks on the next mist night unless it is buried;
 * and when it has none left, in it or on the map, it is quiet for good.
 *
 * The rising itself is the `drowned_dead` row of the risings table (`risings.ts`), whose schedule and
 * ground are the ones named here. A map without a mere has no {@link MistState} and draws nothing.
 */
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';
import type { MereFind } from '@systems/terrain/generate/mere';
import { wagonTileOf } from '@systems/terrain/shore';
import { MIST_DAYS_MAX, MIST_DAYS_MIN } from './constants';
import { risingCount, risingRows, type RisingNight, type RisingRow } from './risings';
import { withWayToWagon } from './way';

/** The `schedule` and the `where` of the risings row the mist nights raise. */
export const MIST_SCHEDULE = 'mist';
export const MERE_SHORE = 'shore';
const BOG_BODY = 'bog_body';

/** One of the mere's dead still in the mere: the bank tile it comes up on, and what lies with it (gone once it has come up). */
export interface MereDead {
  tile: TileIndex;
  find?: MereFind;
}

/** 18 § State `mist`. */
export interface MistState {
  /** The day at whose dusk the drowned walk next. */
  nextDay: number;
  /** The night is announced, and this many come up out of the mere. Absent: not announced yet. */
  count?: number;
  /** The mist night is on, from its dusk to the next sunrise. */
  night?: true;
  /** The dead still in the mere, in the order it gives them up. */
  queue: MereDead[];
  /** The bog bodies on the map: the item, and the bank tile it came up on. */
  out: [EntityId, TileIndex][];
  buried: number;
  /** Off the map with a caravan, or destroyed. */
  gone: number;
  quiet?: true;
}

/** What the mist nights read of 18. */
export interface MistHost {
  readonly ctx: TickContext;
  /** 18's stream: the day of the next mist night is drawn on it, and only on a map with a mere. */
  readonly rng: RngStream;
  readonly renown: number;
}

/** `threats.mist()`: what the player may know of the mere (18 § Interfaces). */
export interface MistSeen {
  /** `still` with no night announced, `gathering` from the warning to the night's dusk, `night` until the sunrise after it, `quiet` for good. */
  readonly state: 'still' | 'gathering' | 'night' | 'quiet';
  /** Those that come up out of the mere on the night announced; 0 with none. */
  readonly count: number;
  /** The tick the announced night's day begins; 0 with none. */
  readonly night: number;
  /** The bog bodies on the map now, but for the merchants', ascending. */
  readonly bodies: readonly EntityId[];
  readonly buried: number;
  readonly total: number;
}

const dayOf = (tick: number): number => Math.floor(tick / TICKS_PER_DAY);
const mereDead = (m: MistState): number => m.queue.length + m.out.length + m.buried + m.gone;

function terrainOf(ctx: TickContext): TerrainReader | null {
  return ctx.readers.has('03') ? ctx.readers.of<TerrainReader>('03') : null;
}

function mistRow(registry: Registry): RisingRow | undefined {
  return risingRows(registry).find((r) => r.when.schedule === MIST_SCHEDULE);
}

function drawNight(m: MistState, host: MistHost): void {
  m.nextDay = dayOf(host.ctx.tick) + host.rng.int(MIST_DAYS_MIN, MIST_DAYS_MAX);
  delete m.count;
}

/** The first hour on a map with a mere that has dead in it: its schedule, the first night drawn. Null on any other map. */
export function startMist(host: MistHost): MistState | null {
  const mere = terrainOf(host.ctx)?.mere?.() ?? null;
  if (mere === null || mere.bodies.length === 0) return null;
  const m: MistState = { nextDay: 0, queue: mere.bodies.map((b) => ({ tile: b.tile, find: { ...b.find } })), out: [], buried: 0, gone: 0 };
  drawNight(m, host);
  return m;
}

/** Whether the mere has water open to the air of the night: water of its surface that is not ice. */
function mereOpen(ctx: TickContext): boolean {
  const map = ctx.world.map;
  return (terrainOf(ctx)?.mere?.()?.tiles ?? []).some((t) => map.fluidLevelAt(t) > 0 && !map.fluidFrozenAt(t));
}

/** Whether the mere is all ice (a drained one is not). */
function mereFrozen(ctx: TickContext): boolean {
  const map = ctx.world.map;
  return !mereOpen(ctx) && (terrainOf(ctx)?.mere?.()?.tiles ?? []).some((t) => map.fluidLevelAt(t) > 0);
}

/** The tile a bog body on the map lies on, or its hauler stands on; -1 for none. */
function tileOfBody(ctx: TickContext, id: EntityId): TileIndex {
  return ctx.readers.has('13') ? ctx.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(id) : -1;
}

/**
 * The bog bodies out that are the fortress's to bury, and walk. One the merchants hold is their affair: it is gone
 * when it leaves the map with them (`ItemDestroyed`), and the mere's again if a lost caravan leaves it behind.
 */
function lyingOut(m: MistState, entities: Pick<EntityStore, 'get'>): MistState['out'] {
  return m.out.filter(([id]) => ((entities.get(id, C.Item)?.flags ?? 0) & ItemFlag.Merchant) === 0);
}

/** A bog body destroyed, or off the map with a caravan: gone from the mere's count. False for an item that is none of the mere's. */
export function loseBody(m: MistState, id: EntityId, ctx: TickContext): boolean {
  return leave(m, id, 'gone', ctx);
}

/** `RemainsBuried` of a bog body: one more in better beds. */
export function buryBody(m: MistState, id: EntityId, ctx: TickContext): boolean {
  return leave(m, id, 'buried', ctx);
}

function leave(m: MistState, id: EntityId, how: 'buried' | 'gone', ctx: TickContext): boolean {
  const at = m.out.findIndex(([body]) => body === id);
  if (at < 0) return false;
  m.out.splice(at, 1);
  m[how] += 1;
  // The last of them: the mere is quiet, and a night announced is called off.
  if (m.queue.length === 0 && m.out.length === 0) {
    m.quiet = true;
    delete m.count;
    delete m.night;
    ctx.emit({ type: 'MereQuiet', buried: m.buried, total: mereDead(m) });
  }
  return true;
}

/**
 * Dusk. The risings row's `warned` days before the night it is announced, with its count fixed and the bog bodies
 * that lie on the map named; while the mere is all ice the mist does not gather, and the night waits
 * until it has thawed. The night itself is the risings table's ({@link mistRises}).
 */
export function mistDusk(m: MistState, host: MistHost): void {
  const { ctx } = host;
  const day = dayOf(ctx.tick);
  const row = mistRow(ctx.registry);
  if (row === undefined || m.quiet === true || m.count !== undefined || day < m.nextDay - row.warningDays) return;
  if (mereFrozen(ctx)) return;
  m.nextDay = day + row.warningDays;
  m.count = risingCount(row, host.renown);
  const bodies = lyingOut(m, ctx.world.entities).map(([itemId]) => ({ itemId, tile: tileOfBody(ctx, itemId) }));
  ctx.emit({ type: 'MistGathering', day: m.nextDay, count: m.count, tile: terrainOf(ctx)?.mereLanding(wagonTileOf(ctx.readers)) ?? -1, bodies });
}

/**
 * The risings table's `mist` schedule: whether the drowned walk this dusk, and how. The bog bodies on the
 * map get up first, each where it lies, and go back to the mere's list; then the count, each on a shore
 * tile of its own. Nothing walks over ice.
 */
export function mistRises(m: MistState, host: MistHost): RisingNight | false {
  const { ctx } = host;
  const day = dayOf(ctx.tick);
  if (m.quiet === true || m.count === undefined || day < m.nextDay) return false;
  if (mereFrozen(ctx)) {
    ctx.emit({ type: 'MistPassed', reason: 'frozen' });
    drawNight(m, host);
    return false;
  }
  m.night = true;
  const lying = lyingOut(m, ctx.world.entities).map(([id]) => ({ id, tile: tileOfBody(ctx, id) })).filter((b) => b.tile >= 0);
  return {
    count: m.count,
    apart: true,
    first: lying.map((b) => b.tile),
    rose: (k) => {
      const id = lying[k]?.id ?? 0;
      const at = m.out.findIndex(([body]) => body === id);
      if (at < 0) return;
      const [entry] = m.out.splice(at, 1);
      m.queue.push({ tile: (entry as [EntityId, TileIndex])[1] });
      ctx.world.services.items?.destroy(id, 'walked');
    },
    none: () => { ctx.emit({ type: 'MistPassed', reason: 'no_way' }); },
  };
}

/** Sunrise after a mist night: the mere gives up the first of its dead, and the next night is drawn. */
export function mistDawn(m: MistState, host: MistHost): void {
  if (m.night !== true) return;
  delete m.night;
  drawNight(m, host);
  giveUp(m, host.ctx);
}

/**
 * The first of the mere's dead comes up on its bank tile, or the shore tile nearest to it where that one is not free or is
 * shut off from the wagon (no one could fetch it from there); with none, it waits for the next mist night.
 */
function giveUp(m: MistState, ctx: TickContext): void {
  const terrain = terrainOf(ctx);
  const dead = m.queue[0];
  if (terrain === null || dead === undefined) return;
  const map = ctx.world.map;
  const free = (i: TileIndex): boolean => map.fluidLevelAt(i) === 0 && ctx.readers.pathing.passable(i, 'walker');
  const far = (i: TileIndex): number => Math.max(Math.abs(map.xOf(i) - map.xOf(dead.tile)), Math.abs(map.yOf(i) - map.yOf(dead.tile)));
  const tile = withWayToWagon(ctx, [dead.tile, ...terrain.mereShore()].filter(free), 'walker').sort((a, b) => far(a) - far(b) || a - b)[0];
  if (tile === undefined) return;
  const items = ctx.registry.table<{ id: string }>('items');
  const materials = ctx.registry.table<{ id: string }>('materials');
  const itemId = ctx.world.services.spawn.item(items.index(BOG_BODY), materials.index('bone'), tile, 1, 0);
  if (itemId === 0) return;
  m.queue.shift();
  m.out.push([itemId, dead.tile]);
  const find = dead.find;
  if (find !== undefined) ctx.world.services.spawn.item(items.index(find.type), materials.index(find.material), tile, 1, find.quality);
  ctx.emit({
    type: 'BogBodySurfaced', itemId, tile, buried: m.buried, total: mereDead(m),
    ...(find === undefined ? {} : { findType: find.type, findMaterial: find.material }),
  });
}

export function mistSeen(m: MistState | null, entities: Pick<EntityStore, 'get'>): MistSeen | null {
  if (m === null) return null;
  return {
    state: m.quiet === true ? 'quiet' : m.night === true ? 'night' : m.count !== undefined ? 'gathering' : 'still',
    count: m.count ?? 0,
    night: m.count === undefined ? 0 : m.nextDay * TICKS_PER_DAY,
    bodies: lyingOut(m, entities).map(([id]) => id).sort((a, b) => a - b),
    buried: m.buried,
    total: mereDead(m),
  };
}

export function copyMist(m: MistState): MistState {
  return { ...m, queue: m.queue.map((d) => ({ ...d, ...(d.find === undefined ? {} : { find: { ...d.find } }) })), out: m.out.map(([id, t]): [EntityId, TileIndex] => [id, t]) };
}
