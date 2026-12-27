/**
 * 16 § Squads, giving ground (T-1593): a squad on `hold` that is shot at by a foe none of its members can strike
 * from their posts steps out of that foe's line of fire, and comes back once there is something to strike or
 * nothing left to hide from.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import { atArmsLength } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { heldSpellKind, runeCovers } from '@systems/magic/cast';
import { COVER_RETURN_TICKS, COVER_STEPS, PERCEPTION_RADIUS } from './constants';
import { isCreatureHostile } from './factions';
import { weaponOf } from './melee';
import { behindFortification } from './ranged';
import type { TargetManager } from './targets';
import { attacksFromRange, hasShotToHand, rangeOf, walksTo } from './threats';

/** A member on duty, its post, and whether it is there to strike (`up`) rather than off at a meal or asleep. */
export interface Posted { readonly id: EntityId; readonly post: TileIndex; readonly up: boolean }
interface Shooter { readonly id: EntityId; readonly tile: TileIndex; readonly range: number }

/** The foes whose shot at a member of a squad on hold flew last tick, by squad. */
export function shotAtSquads(ctx: TickContext, targets: TargetManager): Map<EntityId, EntityId[]> {
  const { entities } = ctx.world;
  const out = new Map<EntityId, EntityId[]>();
  for (const [foe, target] of targets.targets) {
    if (targets.engagements.get(foe) !== ctx.tick - 1) continue;
    const soldier = entities.get(target, C.Soldier);
    if (soldier?.stance !== 'hold' || soldier.squadId === 0 || !attacksFromRange(entities, ctx.registry, foe)) continue;
    out.set(soldier.squadId, [...(out.get(soldier.squadId) ?? []), foe]);
  }
  return out;
}

/** Chebyshev on the map, each level between counting two, as a shot's distance is (§ Ranged resolution). */
function apart(ctx: TickContext, a: TileIndex, b: TileIndex): number {
  const { map } = ctx.world;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) + Math.abs(map.zOf(a) - map.zOf(b)) * 2;
}

/** The range of the shot a creature has to hand, a caster's while its rune covers its spell; 0 for none. */
function shotRange(ctx: TickContext, id: EntityId): number {
  const entities = ctx.world.entities as EntityStore;
  const range = rangeOf(entities, ctx.registry, id) ?? 0;
  if (range === 0 || !hasShotToHand(ctx.readers, entities, ctx.registry, id)) return 0;
  const held = weaponOf(entities, ctx.registry, id);
  if (held?.weaponDef.launcher === undefined || held.weaponDef.launcher.ammo !== undefined) return range;
  const kind = heldSpellKind(ctx, held);
  return (kind === 'bolt' || kind === 'burst' || kind === 'single') && runeCovers(ctx, id, held) ? range : 0;
}

const reaches = (ctx: TickContext, from: TileIndex, to: TileIndex, range: number): boolean =>
  apart(ctx, from, to) <= range && ctx.readers.pathing.lineOfFire(from, to);

/** Whether a shooter's missile finds a creature on `tile`; one behind a fortification has its cover already. */
const finds = (ctx: TickContext, f: Shooter, tile: TileIndex): boolean =>
  reaches(ctx, f.tile, tile, f.range) && !behindFortification(ctx.world.map, f.tile, tile);

/**
 * The foes with a shot to hand about the squad's posts, or null when the squad has something to hold them for: a foe
 * beside a post, one with no shot of its own that is in sight and can come to it, or a shooter that a member's own shot
 * reaches from its post.
 */
function shootersAbout(ctx: TickContext, members: readonly Posted[], targets: TargetManager): Shooter[] | null {
  const { map } = ctx.world;
  const entities = ctx.world.entities as EntityStore;
  const near = new Set<EntityId>();
  for (const { post } of members) for (const id of ctx.readers.spatial.onLevel(post, PERCEPTION_RADIUS, 'creature', 2)) near.add(id);
  const shots = members.map((m) => ({ post: m.post, range: m.up ? shotRange(ctx, m.id) : 0 }));
  const out: Shooter[] = [];
  for (const id of [...near].sort((a, b) => a - b)) {
    const hostile = entities.get(id, C.Hostile);
    const p = entities.get(id, C.Position);
    // The catapult throws at walls and fights nobody (18 § Siege breakers).
    if (p === undefined || hostile?.stealthed === true || hostile?.role === 'engine' || entities.get(id, C.Body)?.conscious === false || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
    if (!members.some((m) => isCreatureHostile(entities, m.id, id, (e) => targets.targetOf(e)))) continue;
    const tile = map.index(p.x, p.y, p.z);
    if (members.some((m) => atArmsLength(map, ctx.readers.pathing, m.post, tile))) return null;
    const range = shotRange(ctx, id);
    if (range === 0) {
      if (members.some((m) => apart(ctx, m.post, tile) <= PERCEPTION_RADIUS && ctx.readers.pathing.lineOfSight(m.post, tile) && walksTo(ctx.readers, entities, id, tile, m.post))) return null;
      continue;
    }
    if (shots.some((s) => s.range > 0 && reaches(ctx, s.post, tile, s.range))) return null;
    out.push({ id, tile, range });
  }
  return out;
}

/**
 * The nearest tile to a post, by steps on its level, that no shooter finds: not taken, no doorway, no nearer the foe
 * than the post is, and under a roof if the post is. The post itself when no such tile is near.
 */
function coverTile(ctx: TickContext, post: TileIndex, foe: Shooter, shooters: readonly Shooter[], taken: ReadonlySet<TileIndex>): TileIndex {
  const { map } = ctx.world;
  const { pathing, map: ground } = ctx.readers;
  if (!shooters.some((f) => finds(ctx, f, post))) return post;
  const doorAt = (t: TileIndex): boolean => ctx.readers.has('14') && ctx.readers.of<{ doorAt(i: TileIndex): boolean }>('14').doorAt(t);
  const roofed = !ground.isOutdoor(post);
  const far = apart(ctx, foe.tile, post);
  const seen = new Set<TileIndex>([post]);
  let ring: TileIndex[] = [post];
  for (let k = 0; k < COVER_STEPS && ring.length > 0; k += 1) {
    const next: TileIndex[] = [];
    for (const from of ring) {
      for (const [t, cost] of pathing.edges(from, 'walker')) {
        if (seen.has(t) || !Number.isFinite(cost) || map.zOf(t) !== map.zOf(post) || !pathing.passable(t, 'walker', { faction: 'fortress' })) continue;
        seen.add(t);
        next.push(t);
      }
    }
    next.sort((a, b) => a - b);
    for (const t of next) {
      if (!taken.has(t) && !doorAt(t) && apart(ctx, foe.tile, t) >= far && !(roofed && ground.isOutdoor(t)) && !shooters.some((f) => finds(ctx, f, t))) return t;
    }
    ring = next;
  }
  return post;
}

/**
 * One tick of a squad on hold, `shotBy` the foes that shot at it last tick: where each of its members stands while it
 * gives ground, or null while it keeps its posts. Tells once of each party (or lone foe) it gives ground to.
 */
export function stepCover(ctx: TickContext, squadId: EntityId, squad: Squad, members: readonly Posted[], shotBy: readonly EntityId[], targets: TargetManager): ReadonlyMap<EntityId, TileIndex> | null {
  const { entities } = ctx.world;
  const was = squad.cover;
  if (was === undefined && shotBy.length === 0) return null;
  const back = (): null => {
    if (squad.cover !== undefined) delete squad.cover;
    return null;
  };
  if (members.length === 0) return back();
  const shooters = shootersAbout(ctx, members, targets);
  if (shooters === null) return back();
  const on = shooters.filter((f) => members.some((m) => finds(ctx, f, m.post)));
  const foe = on.find((f) => f.id === was?.foe) ?? on.find((f) => was !== undefined || shotBy.includes(f.id));
  if (foe === undefined && (was === undefined || !entities.alive(was.foe) || ctx.tick - was.seen >= COVER_RETURN_TICKS)) return back();

  // A tile is chosen once, and again when the squad is shot at there or its post has moved.
  const old = new Map((was?.tiles ?? []).map(([id, post, tile]) => [id, { post, tile }]));
  const taken = new Set<TileIndex>();
  const tiles: [EntityId, TileIndex, TileIndex][] = [];
  for (const { id, post } of members) {
    const kept = old.get(id);
    const stays = kept !== undefined && kept.post === post && (foe === undefined || shotBy.length === 0 || !shooters.some((f) => finds(ctx, f, kept.tile)));
    const tile = stays ? kept.tile : foe === undefined ? post : coverTile(ctx, post, foe, shooters, taken);
    taken.add(tile);
    tiles.push([id, post, tile]);
  }
  // With nowhere better to stand, hold is hold.
  if (tiles.every(([, post, tile]) => post === tile)) return back();
  squad.cover = { foe: foe?.id ?? (was?.foe as EntityId), seen: foe === undefined ? was?.seen ?? ctx.tick : ctx.tick, tiles };
  if (was === undefined && foe !== undefined) {
    const party = entities.get(foe.id, C.Hostile)?.partyId ?? 0;
    const to = party !== 0 ? party : foe.id;
    const told = [...entities.with(C.Squad)].some((id) => entities.get(id, C.Squad)?.coverTold === to);
    if (squad.coverTold !== to) squad.coverTold = to;
    if (!told) {
      ctx.emit({ type: 'SquadGaveGround', squadId, targetId: foe.id });
    }
  }
  return new Map(tiles.map(([id, , tile]) => [id, tile]));
}
