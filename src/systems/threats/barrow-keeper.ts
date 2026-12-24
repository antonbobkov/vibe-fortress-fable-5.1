/**
 * The keeper of a barrow: `02-systems/18-threats-monsters-and-raids.md` § Cavern monsters, the keeper
 * of a barrow; the barrows are 03's (`03-terrain-and-mining.md` § Barrows).
 *
 * A cavern monster of no cavern, as a king's tomb's guardian is, that rises when its barrow is opened
 * and goes no farther from its middle than a reach the clock sets. While its barrow is quiet it lies
 * asleep there, and minds only who strikes it.
 */

import { C, type Hostile } from '@core/components';
import { mayMind, tilesApart } from '@core/keeper';
import { landingTile } from '@core/movement';
import type { Registry } from '@core/registry';
import type { TickContext, WorldLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import type { ItemsReader } from '@systems/items/reader';
import type { JobsReader } from '@systems/jobs/reader';
import type { WeatherReader } from '@systems/weather/reader';
import type { CavernMonsterInfo } from './caverns';
import { KEEPER_BALK_TICKS, KEEPER_TRUCE_RING, WIGHT_REACH_DAY, WIGHT_REACH_NIGHT } from './constants';

/** The species that keeps a barrow. */
export const BARROW_KEEPER = 'barrow_wight';

type Spot = { readonly x: number; readonly y: number; readonly z: number };
/** The fortress's creatures by the walker label they stand on (caverns.ts's step). */
type Labelled = ReadonlyMap<number, readonly { readonly id: EntityId; readonly pos: Spot }[]>;

function isDay(ctx: TickContext): boolean {
  return ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').isDaylight() : ctx.readers.calendar.isDaylight;
}

/** The keeper of barrow `barrow`, alive; or 0. */
function keeperOf(world: WorldLike, barrow: number): EntityId {
  return world.entities.with(C.Hostile).find((id) => world.entities.alive(id) && world.entities.get(id, C.Hostile)?.keeper?.barrow === barrow) ?? 0;
}

/**
 * `BarrowOpened`: the barrow's keeper rises on its middle tile (the first floor under it where a blast
 * left none), awake, and 03 is told who keeps it. Returns its id, or 0.
 */
export function raiseKeeper(ctx: TickContext, registry: Registry, barrow: number, centre: TileIndex, monsterInfo: Map<EntityId, CavernMonsterInfo>): EntityId {
  const table = registry.table('creatures');
  if (!table.has(BARROW_KEEPER)) return 0;
  const world = ctx.world;
  const home = landingTile(world.map, centre);
  const id = world.services.spawn.creature(table.index(BARROW_KEEPER), home, 'hostile:undead');
  if (id === 0) return 0;
  world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'cavern_monster', behaviorState: 'keep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0,
    home, keeper: { barrow, reach: isDay(ctx) ? WIGHT_REACH_DAY : WIGHT_REACH_NIGHT },
  });
  monsterInfo.set(id, { tier: 0, species: BARROW_KEEPER, lairTile: home, noTargetTicks: 0 });
  ctx.world.services.terrain.setBarrowKeeper?.(barrow, id);
  return id;
}

/** `BarrowQuieted` and `BarrowDisturbed`: a living keeper lets everyone be, walks home and lies down; or is up again. */
export function settleKeeper(ctx: TickContext, barrow: number, quiet: boolean): void {
  const id = keeperOf(ctx.world, barrow);
  const H = ctx.world.entities.get(id, C.Hostile);
  if (id === 0 || H?.keeper === undefined) return;
  if (quiet) {
    H.keeper.quiet = true;
    delete H.keeper.spares;
    ctx.world.services.combat?.clearTarget(id);
  } else {
    delete H.keeper.quiet;
    if (H.behaviorState === 'asleep') H.behaviorState = 'keep';
  }
}

/** `AttackResolved`: a quiet barrow's keeper that is struck rises, and goes for who struck it. */
export function rouseKeeper(ctx: TickContext, attacker: EntityId, defender: EntityId): void {
  const H = ctx.world.entities.get(defender, C.Hostile);
  if (H?.keeper?.quiet !== true || H.home === undefined) return;
  if (H.behaviorState === 'asleep') H.behaviorState = 'keep';
  const at = ctx.world.services.movement?.tileOf(attacker) ?? -1;
  if (at >= 0 && tilesApart(ctx.world.map, at, H.home) <= H.keeper.reach) ctx.world.services.combat?.setTarget(defender, attacker);
}

/** Whether a creature carries a good of the barrow. */
function bearsGood(ctx: TickContext, id: EntityId, barrow: number): boolean {
  if (!ctx.readers.has('13')) return false;
  return ctx.readers.of<ItemsReader>('13').carriedItems(id).some((item) => ctx.world.entities.get(item, C.Item)?.graveOf === barrow);
}

/** Whether a dwarf is on its way to fetch a good of the barrow that is ordered put back (13 § Putting a grave good back). */
function fetchesGood(ctx: TickContext, id: EntityId, barrow: number): boolean {
  if (!ctx.readers.has('11')) return false;
  const job = ctx.readers.of<JobsReader>('11').peek(ctx.world.entities.get(id, C.Worker)?.jobId ?? 0);
  if (job === undefined || ctx.registry.table<{ id: string }>('jobTypes').byIndex(job.type)?.id !== 'return_grave_good') return false;
  return ctx.world.entities.get(job.target.ref, C.Item)?.graveOf === barrow;
}

/**
 * The truce of the day: who comes toward its reach by daylight with a good of its barrow, or by order to
 * fetch one and put it back, is let be, in and out again, until they are `KEEPER_TRUCE_RING` beyond it.
 * One who takes a good inside has no truce.
 */
function updateSpares(ctx: TickContext, H: Hostile, home: TileIndex, day: boolean, near: readonly { readonly id: EntityId; readonly at: TileIndex }[]): void {
  const keeper = H.keeper;
  if (keeper === undefined || (near.length === 0 && keeper.spares === undefined)) return;
  const spared: EntityId[] = [];
  if (day) {
    for (const { id, at } of near) {
      const apart = tilesApart(ctx.world.map, at, home);
      if (apart > keeper.reach + KEEPER_TRUCE_RING) continue;
      const brings = (): boolean => bearsGood(ctx, id, keeper.barrow) || fetchesGood(ctx, id, keeper.barrow);
      if (keeper.spares?.includes(id) === true ? apart <= keeper.reach || brings() : apart > keeper.reach && brings()) spared.push(id);
    }
  }
  if (spared.length > 0) keeper.spares = spared.sort((a, b) => a - b);
  else delete keeper.spares;
}

/** The next tile a creature steps on along its path, or -1. */
function nextStep(ctx: TickContext, id: EntityId): TileIndex {
  const motion = ctx.world.entities.get(id, C.Motion);
  if (motion === undefined || motion.pathId === 0) return -1;
  const result = ctx.readers.pathing.pathResult(motion.pathId);
  return (result.state === 'ready' ? result.path[motion.stepIndex] : undefined) ?? -1;
}

/**
 * A keeper's tick, after 16's. It goes for the nearest fortress creature it may mind ({@link mayMind})
 * and can walk to, and for no other, whoever 16 would have it chase. With none it walks home and keeps
 * its barrow, or lies down there if it is quiet. It never stands farther from home than its reach: a
 * step that would take it out it does not take, and it turns back for `KEEPER_BALK_TICKS`; caught out
 * by the sunrise, it walks home and minds nobody until it is within its reach again.
 */
export function stepKeeper(ctx: TickContext, id: EntityId, H: Hostile, info: CavernMonsterInfo, pos: Spot, fortress: Labelled): void {
  const { map, entities } = ctx.world;
  const { combat, movement } = ctx.world.services;
  const keeper = H.keeper;
  const home = H.home ?? info.lairTile;
  if (keeper === undefined || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) return;
  const day = isDay(ctx);
  const reach = day ? WIGHT_REACH_DAY : WIGHT_REACH_NIGHT;
  if (keeper.reach !== reach) keeper.reach = reach;
  if (H.behaviorState === 'asleep') {
    if (keeper.quiet === true) return;
    H.behaviorState = 'keep';
  }

  const at = map.index(pos.x, pos.y, pos.z);
  const held = combat?.targetOf(id) ?? 0;
  const drop = (): void => { if (held !== 0) combat?.clearTarget(id); };
  const goHome = (): void => {
    drop();
    if (at === home) {
      movement?.stopWalking(id);
      H.behaviorState = keeper.quiet === true ? 'asleep' : 'keep';
      return;
    }
    if (H.behaviorState !== 'home') movement?.stopWalking(id);
    H.behaviorState = 'home';
    movement?.walkTo(id, home, 'wander', ctx);
  };

  if (tilesApart(map, at, home) > reach) return goHome();

  // Quiet, it is up only because it was struck: it minds who did, within its reach, and no one else.
  if (keeper.quiet === true) {
    const foe = held === 0 ? -1 : (movement?.tileOf(held) ?? -1);
    const after = nextStep(ctx, id);
    if (foe < 0 || tilesApart(map, foe, home) > reach || (after >= 0 && tilesApart(map, after, home) > reach)) return goHome();
    H.behaviorState = 'attack';
    return;
  }

  const near: { id: EntityId; at: TileIndex; pos: Spot }[] = [];
  for (const c of fortress.get(ctx.readers.pathing.labelOf(at, 'walker')) ?? []) {
    const tile = map.index(c.pos.x, c.pos.y, c.pos.z);
    if (tilesApart(map, tile, home) <= reach + KEEPER_TRUCE_RING) near.push({ id: c.id, at: tile, pos: c.pos });
  }
  updateSpares(ctx, H, home, day, near);

  if (info.noTargetTicks < 0) info.noTargetTicks += 1;
  let best: (typeof near)[number] | undefined;
  let bestApart = Infinity;
  for (const c of near) {
    if (!mayMind(map, H, c.id, c.at)) continue;
    const apart = tilesApart(map, at, c.at);
    // Turned back at the edge of its reach, it strikes only what stands beside it.
    if (info.noTargetTicks < 0 && apart > 1) continue;
    if (apart < bestApart || (apart === bestApart && c.id === held)) { best = c; bestApart = apart; }
  }
  if (best === undefined) return goHome();

  const next = nextStep(ctx, id);
  if (bestApart > 1 && next >= 0 && tilesApart(map, next, home) > reach) {
    movement?.stopWalking(id);
    info.noTargetTicks = -KEEPER_BALK_TICKS;
    return goHome();
  }
  if (Math.max(Math.abs(best.pos.x - pos.x), Math.abs(best.pos.y - pos.y)) <= PERCEPTION_RADIUS && Math.abs(best.pos.z - pos.z) <= 2) {
    if (held !== best.id) combat?.setTarget(id, best.id);
    H.behaviorState = 'attack';
    return;
  }
  // 16 keeps no target out of perception: until it is in reach of one, it walks.
  drop();
  H.behaviorState = 'seek';
  movement?.walkTo(id, best.at, 'wander', ctx);
}
