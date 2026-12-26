/**
 * 18 § Great beasts, By night: some beasts come at dusk and are gone by day (`nights`). One whom the sun turns
 * (`stone`) digs itself in under a heap of stones before sunrise, and is a statue if the sun finds it standing.
 */

import { dayIndexOf, hourOf } from '@core/calendar';
import { C, type BeastVisit, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { WeatherReader } from '@systems/weather/reader';
import { despawnMember, positionOf } from './ai';
import { goTo } from './beast-air';
import { inOpen, round, type Beast } from './beast-aims';
import { greatBeastRow, type GreatBeastRow } from './beast-schedule';
import { BEAST_BED_RADIUS, BEAST_BED_STONES, BEAST_TURNS_HOURS } from './constants';

export const byNight = (row: Pick<GreatBeastRow, 'manner'> | undefined): boolean => row?.manner?.includes('nights') === true;
const ofStone = (row: GreatBeastRow | undefined): boolean => row?.manner?.includes('stone') === true;

/** The hours of sunrise and sunset today. */
function sun(ctx: TickContext): readonly [number, number] {
  return ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours() : [6, 18];
}

/** The hour of sunset today. */
export const sunset = (ctx: TickContext): number => sun(ctx)[1];

/** The dusk of the day a tick falls on. */
export function duskOf(ctx: TickContext, tick: Tick): Tick {
  return dayIndexOf(tick) * TICKS_PER_DAY + sun(ctx)[1] * TICKS_PER_HOUR;
}

/** The hour before sunrise at which it turns in, `days` mornings after the day a tick falls on. */
export function turningTick(ctx: TickContext, tick: Tick, days: number): Tick {
  return (dayIndexOf(tick) + days) * TICKS_PER_DAY + (sun(ctx)[0] - BEAST_TURNS_HOURS) * TICKS_PER_HOUR;
}

function nearlyDay(ctx: TickContext): boolean {
  const [rise, set] = sun(ctx);
  const hour = hourOf(ctx.tick);
  return hour >= rise - BEAST_TURNS_HOURS && hour < set;
}

/** Ground to dig itself in on: open floor with nothing on it, and open floor all round, so that the heap shuts no way. */
function bedAt(ctx: TickContext, tile: TileIndex, own: EntityId): boolean {
  const { map, entities } = ctx.world;
  if (!inOpen(ctx, tile) || ctx.readers.entities.at(tile).some((id) => id !== own && entities.alive(id))) return false;
  let free = 0;
  for (const t of round(ctx, tile)) if (map.kindAt(t) === TileKind.Floor && map.fluidLevelAt(t) === 0 && map.buildingAtTile(t) === 0) free += 1;
  return free === 9;
}

/** The nearest such tile it can walk to; -1 for none within `BEAST_BED_RADIUS`. */
function bedNear(b: Beast): TileIndex {
  const { ctx, pos } = b;
  const { map } = ctx.world;
  const at = map.unpack(pos);
  for (let r = 0; r <= BEAST_BED_RADIUS; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += Math.abs(dy) === r || r === 0 ? 1 : 2 * r) {
        if (!map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
        const tile = map.index(at.x + dx, at.y + dy, at.z);
        if (bedAt(ctx, tile, b.id) && ctx.readers.pathing.reachable(pos, tile, 'large')) return tile;
      }
    }
  }
  return -1;
}

/**
 * `BEAST_TURNS_HOURS` before sunrise one that comes by night, holding nobody in a fight, is gone until dusk: from
 * where it stands, or from under the stones it has pulled over itself. On its last morning it is gone for good.
 * False while it has no reason to go, or finds no ground to dig in.
 */
export function turnIn(b: Beast): boolean {
  const { ctx, id, H, P, visit, row, pos } = b;
  if (!byNight(row) || !nearlyDay(ctx)) return false;
  const stone = ofStone(row);
  if (stone) {
    if (visit.bed === undefined || !bedAt(ctx, visit.bed, id)) visit.bed = bedNear(b);
    if (visit.bed < 0) { delete visit.bed; return false; }
    if (pos !== visit.bed) {
      H.behaviorState = 'dig';
      return goTo(b, visit.bed) !== 'unreachable';
    }
    delete visit.bed;
  }
  delete visit.prey;
  delete visit.work;
  P.goalEntity = 0;
  H.breakingDoorId = 0;
  const { entities, services } = ctx.world;
  // Its last morning, though the sun comes up earlier than on the day it came: the season may have turned.
  const last = ctx.tick >= visit.stayUntil - TICKS_PER_DAY / 2;
  services.movement?.stopWalking(id);
  services.combat?.clearTarget(id);
  if (stone) ctx.emit({ type: 'BeastBuilt', id, buildingType: 'troll_boulders', tile: pos, inputs: Array.from({ length: BEAST_BED_STONES }, () => 'raw_stone'), under: last ? 0 : id });
  if (last) {
    vanish(b, 'left');
    return true;
  }
  visit.under = pos;
  H.behaviorState = stone ? 'under' : 'away';
  services.spatial?.remove(id, pos);
  entities.remove(id, C.Position);
  if (stone) ctx.emit({ type: 'BeastWentUnder', partyId: H.partyId, id, species: visit.species, tile: pos });
  return true;
}

/** It is gone for good, from where it stands: nobody walks a beast of the night to the edge. */
export function vanish(b: Pick<Beast, 'ctx' | 'id' | 'H' | 'P' | 'visit'>, why: 'left' | 'sated'): void {
  b.visit.leaving = why;
  despawnMember(b.id, b.H.partyId, b.P, b.ctx);
}

export function* visits(ctx: TickContext): Generator<{ partyId: EntityId; id: EntityId; P: Party; visit: BeastVisit; row: GreatBeastRow | undefined }> {
  for (const partyId of ctx.world.entities.with(C.Party)) {
    const P = ctx.world.entities.get(partyId, C.Party);
    const id = P?.members[0] ?? 0;
    if (P?.beast !== undefined && P.state !== 'gone' && ctx.world.entities.alive(id)) yield { partyId, id, P, visit: P.beast, row: greatBeastRow(ctx.registry, P.beast.species) };
  }
}

/** Dusk: whatever is under its stones, or away, is back where it was, or on the nearest ground beside it. */
export function beastsAtDusk(ctx: TickContext): void {
  for (const { partyId, id, visit, P } of [...visits(ctx)]) {
    const at = visit.under;
    if (at === undefined) continue;
    const tile = standBy(ctx, at);
    const H = ctx.world.entities.get(id, C.Hostile);
    if (tile < 0) {
      // Built over, dug away or drowned all about: it stays under, and once its days are over it is gone.
      if (H !== undefined && ctx.tick >= visit.stayUntil) vanish({ ctx, id, H, P, visit }, 'left');
      continue;
    }
    delete visit.under;
    delete visit.broke;
    visit.nextAt = ctx.tick;
    P.state = 'loiter';
    P.goalTile = 0;
    ctx.world.services.movement?.teleport(id, tile);
    if (H !== undefined) {
      H.behaviorState = 'sit';
      hides(ctx, id, H);
    }
    ctx.emit({ type: 'BeastRose', partyId, id, species: visit.species, tile });
  }
}

/** One whose kind goes hidden (`S`) is hidden, until somebody sees it. */
export function hides(ctx: TickContext, id: EntityId, H: Hostile): void {
  const species = ctx.world.entities.get(id, C.Creature)?.species ?? -1;
  if (ctx.registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures').byIndex(species)?.flags?.stealth !== true) return;
  H.stealthed = true;
  H.spotted = false;
}

/** The nearest ground a beast of its size can stand on, `at` itself first. */
function standBy(ctx: TickContext, at: TileIndex): TileIndex {
  const { map } = ctx.world;
  const c = map.unpack(at);
  let best = -1;
  let least = Infinity;
  for (let dy = -BEAST_BED_RADIUS; dy <= BEAST_BED_RADIUS; dy += 1) {
    for (let dx = -BEAST_BED_RADIUS; dx <= BEAST_BED_RADIUS; dx += 1) {
      const far = Math.max(Math.abs(dx), Math.abs(dy));
      if (far >= least || !map.inBounds(c.x + dx, c.y + dy, c.z)) continue;
      const tile = map.index(c.x + dx, c.y + dy, c.z);
      if (!inOpen(ctx, tile) || map.kindAt(tile) !== TileKind.Floor || !ctx.readers.pathing.passable(tile, 'large')) continue;
      best = tile;
      least = far;
    }
  }
  return best;
}

/** Sunrise: one of `stone` that stands anywhere on the map, awake or not, is a statue. */
export function beastsAtSunrise(ctx: TickContext): void {
  for (const { id, visit, row } of [...visits(ctx)]) {
    if (!ofStone(row)) continue;
    const tile = positionOf(id, ctx);
    if (tile < 0) continue;
    visit.leaving = 'dawn';
    if (!killCreature(ctx, id, 'dawn', 0, { noCorpse: true, at: tile })) continue;
    ctx.emit({ type: 'BeastBuilt', id, buildingType: 'troll_statue', tile, inputs: ['troll_heartstone', ...Array.from({ length: BEAST_BED_STONES }, () => 'raw_stone')], under: 0 });
  }
}
