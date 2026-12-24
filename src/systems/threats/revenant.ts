/**
 * The revenant: 18 § The revenant.
 *
 * One of the dead of an `old_battlefield` has a name, on one of the map's skulls (03 stage 10). He rises
 * where that skull lay on the first night of every autumn and falls at dawn, until the skull is buried
 * (14 § Burial, Remains) or leaves the map. He draws nothing on any stream.
 */
import { dayOfSeasonOf, hourOf, seasonOf, yearOf } from '@core/calendar';
import { C } from '@core/components';
import { DAYS_PER_SEASON, MAX_CREATURES } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { isFleeing } from '@systems/combat/melee';
import { REVENANT_SEARCH, REVENANT_SHIFT, THREATS_CADENCE } from './constants';
import { beforeShutDoor } from './way';

export const REVENANT_SPECIES = 'revenant';
const REVENANT_TRAIT = 'old_battlefield';
const REVENANT_SKULL = 'skull';
const REVENANT_AXE = 'axe';
const REVENANT_AXE_MATERIAL = 'iron';
/** Fine, on 13's scale of quality (0 poor, 1 ordinary). */
const REVENANT_AXE_QUALITY = 2;
const NOON = 12;
const SUMMER = 1;
const AUTUMN = 2;

/**
 * `unburied`: he rises each autumn. `buried`: his skull lies in a coffin, and autumn will tell. `rested`:
 * an autumn's first night came and he did not rise. `gone`: his skull left the map or was destroyed.
 */
export type RevenantRest = 'unburied' | 'buried' | 'rested' | 'gone';

export interface RevenantState {
  readonly name: string;
  readonly skullId: EntityId;
  /** Where his skull lay on the first day: the tile he rises on. */
  readonly home: TileIndex;
  state: RevenantRest;
  /** The times he has risen, and the times he was struck down before dawn. */
  risen: number;
  felled: number;
  /** The year he last rose in; 0: never. */
  risenYear: number;
  /** While he walks: himself, and where he is going (`prowl`). */
  walks?: EntityId;
  goal?: TileIndex;
}

/** `Embarked`: the named skull of an old battlefield, told at once; null where no skull has a name. */
export function meetRevenant(ctx: TickContext, traits: readonly string[]): RevenantState | null {
  if (!traits.includes(REVENANT_TRAIT)) return null;
  const skull = ctx.registry.table<{ id: string }>('items').index(REVENANT_SKULL);
  for (const skullId of ctx.world.entities.with(C.Item)) {
    const item = ctx.world.entities.get(skullId, C.Item);
    if (item?.type !== skull || item.name === undefined) continue;
    const home = tileOfItem(ctx, skullId);
    if (home < 0) continue;
    ctx.emit({ type: 'RevenantKnown', name: item.name, tile: home, itemId: skullId });
    return { name: item.name, skullId, home, state: 'unburied', risen: 0, felled: 0, risenYear: 0 };
  }
  return null;
}

function tileOfItem(ctx: TickContext, id: EntityId): TileIndex {
  return ctx.readers.has('13') ? ctx.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(id) : -1;
}

/** Whether he is still to rise, and when: `tomorrow` from the sunrise of summer's last day, `tonight` in autumn until he has. */
export function revenantDue(r: RevenantState | null, tick: number, night: boolean): 'tomorrow' | 'tonight' | null {
  if (r === null || r.state !== 'unburied' || r.risenYear === yearOf(tick)) return null;
  const season = seasonOf(tick);
  if (season === AUTUMN) return 'tonight';
  const beforeSunrise = night && hourOf(tick) < NOON;
  return season === SUMMER && dayOfSeasonOf(tick) === DAYS_PER_SEASON && !beforeSunrise ? 'tomorrow' : null;
}

/** Each hour, after the night's other dead: at summer's last sunrise he is warned of; at an autumn's sunset he rises, or rests. */
export function handleRevenantHour(ctx: TickContext, r: RevenantState, wasDaylight: boolean, isDaylight: boolean): void {
  const season = seasonOf(ctx.tick);
  const day = dayOfSeasonOf(ctx.tick);
  if (!wasDaylight && isDaylight) {
    if (season === SUMMER && day === DAYS_PER_SEASON && r.state === 'unburied') {
      const at = tileOfItem(ctx, r.skullId);
      ctx.emit({ type: 'RevenantStirs', name: r.name, tile: at >= 0 ? at : r.home, itemId: r.skullId });
    }
  } else if (wasDaylight && !isDaylight && season === AUTUMN) {
    if (r.state === 'buried' && day === 1) layRevenantToRest(ctx, r);
    else if (r.state === 'unburied' && r.risenYear !== yearOf(ctx.tick)) raiseRevenant(ctx, r);
  }
}

function raiseRevenant(ctx: TickContext, r: RevenantState): void {
  if (ctx.world.entities.with(C.Creature).length >= MAX_CREATURES) return;
  const tile = groundNear(ctx, r.home, true);
  if (tile < 0) return;
  const species = ctx.registry.table<{ id: string }>('creatures').index(REVENANT_SPECIES);
  const id = ctx.world.services.spawn.creature(species, tile, 'hostile:undead', { name: r.name });
  if (id === 0) return;
  ctx.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0,
  });
  r.walks = id;
  r.goal = dwarfwards(ctx, tile);
  r.risen += 1;
  r.risenYear = yearOf(ctx.tick);
  ctx.emit({ type: 'RevenantRose', id, name: r.name, tile, times: r.risen });
}

/**
 * Each tick he walks, after the hostiles' own thinking: with no one in his sight to fight he goes for the
 * nearest dwarf, chosen again every `THREATS_CADENCE` ticks.
 */
export function prowl(ctx: TickContext, r: RevenantState): void {
  const id = r.walks;
  if (id === undefined || (ctx.world.services.combat?.targetOf(id) ?? 0) !== 0) return;
  const movement = ctx.world.services.movement;
  const at = movement?.tileOf(id) ?? -1;
  if (at < 0 || ctx.world.entities.get(id, C.Body)?.conscious === false || isFleeing(ctx.world.entities, id, ctx.tick)) return;
  if (r.goal === undefined || ctx.tick % THREATS_CADENCE === 0) r.goal = dwarfwards(ctx, at);
  if (movement?.walkTo(id, r.goal, 'combat', ctx) !== 'unreachable') return;
  const near = beforeShutDoor(ctx, id, at, r.goal);
  r.goal = near >= 0 ? near : at;
}

/** The tile of the nearest dwarf he can walk to; else the tile he can walk to nearest the nearest dwarf; else his own. */
function dwarfwards(ctx: TickContext, from: TileIndex): TileIndex {
  const map = ctx.world.map;
  const { pathing } = ctx.readers;
  let [walked, walkedAway, any, anyAway] = [-1, Infinity, -1, Infinity];
  for (const d of ctx.world.entities.with(C.Brain, C.Position)) {
    const p = ctx.world.entities.get(d, C.Position);
    if (p === undefined) continue;
    const away = Math.max(Math.abs(p.x - map.xOf(from)), Math.abs(p.y - map.yOf(from)), Math.abs(p.z - map.zOf(from)));
    if (away >= walkedAway) continue;
    const tile = map.index(p.x, p.y, p.z);
    if (pathing.reachable(from, tile, 'walker')) [walked, walkedAway] = [tile, away];
    else if (away < anyAway) [any, anyAway] = [tile, away];
  }
  if (walked >= 0) return walked;
  const near = any >= 0 ? pathing.nearestReachable(from, any, 'walker', REVENANT_SEARCH) : -1;
  return near >= 0 ? near : from;
}

/** The first night of autumn, and he does not rise: his axe lies where he would have stood. */
function layRevenantToRest(ctx: TickContext, r: RevenantState): void {
  r.state = 'rested';
  const near = groundNear(ctx, r.home, false);
  const tile = near >= 0 ? near : r.home;
  const itemId = ctx.world.services.spawn.item(
    ctx.registry.table<{ id: string }>('items').index(REVENANT_AXE),
    ctx.registry.table<{ id: string }>('materials').index(REVENANT_AXE_MATERIAL), tile, 1, REVENANT_AXE_QUALITY);
  if (itemId !== 0) ctx.world.services.items?.setName?.(itemId, `${r.name}'s axe`);
  ctx.emit({ type: 'RevenantRested', name: r.name, tile, itemId });
}

/**
 * The walkable tile nearest `home` within `REVENANT_SHIFT` (levels counted as tiles, the lowest index on a
 * tie), dry when asked; -1 for none.
 */
function groundNear(ctx: TickContext, home: TileIndex, dry: boolean): TileIndex {
  const map = ctx.world.map;
  const [x, y, z] = [map.xOf(home), map.yOf(home), map.zOf(home)];
  let best = -1;
  let bestAway = Infinity;
  for (let dz = -REVENANT_SHIFT; dz <= REVENANT_SHIFT; dz++) {
    for (let dy = -REVENANT_SHIFT; dy <= REVENANT_SHIFT; dy++) {
      for (let dx = -REVENANT_SHIFT; dx <= REVENANT_SHIFT; dx++) {
        const away = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
        if (away > bestAway || !map.inBounds(x + dx, y + dy, z + dz)) continue;
        const tile = map.index(x + dx, y + dy, z + dz);
        if (away === bestAway && tile > best) continue;
        if (!ctx.readers.map.isWalkable(tile, 'walker') || (dry && map.fluidLevelAt(tile) !== 0)) continue;
        best = tile;
        bestAway = away;
      }
    }
  }
  return best;
}

/** `CreatureDied` of him: `dawn`, or struck down (`slain`), which counts. */
export function revenantDied(ctx: TickContext, r: RevenantState, event: GameEvent): void {
  if (event['species'] !== ctx.registry.table<{ id: string }>('creatures').index(REVENANT_SPECIES) || event['name'] !== r.name) return;
  delete r.walks;
  delete r.goal;
  const dawn = event['cause'] === 'dawn';
  if (!dawn) r.felled += 1;
  ctx.emit({
    type: 'RevenantFell', name: r.name, by: dawn ? 'dawn' : 'slain', killerId: Number(event['killerId'] ?? 0),
    ...(typeof event['killerName'] === 'string' ? { killerName: event['killerName'] } : {}),
    ...(typeof event['killerSpecies'] === 'number' ? { killerSpecies: event['killerSpecies'] } : {}),
    tile: Number(event['tile'] ?? -1), times: r.felled,
    // Whether he will rise again: his skull is still above ground, and here.
    again: r.state === 'unburied',
  });
}

/**
 * `ItemDestroyed` of his skull, but for its burial: stolen or destroyed, and he is gone. One that left with
 * a caravan is `sold`, and told when `CaravanDeparted`, right after it, names whose: true then.
 */
export function skullLost(ctx: TickContext, r: RevenantState, reason: string): boolean {
  if (r.state !== 'unburied' || reason === 'buried') return false;
  r.state = 'gone';
  if (reason === 'caravan_departed') return true;
  ctx.emit({ type: 'RevenantGone', name: r.name, reason: reason === 'stolen' || reason === 'left_map' ? 'stolen' : 'destroyed' });
  return false;
}
