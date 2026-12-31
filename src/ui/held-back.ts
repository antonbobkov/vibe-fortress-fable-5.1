/**
 * 16 § Squads, a kill order that cannot start: what keeps a soldier from the creature it is sent after, and the words
 * for it. A locked door on the way, no way at all, a squad on hold, or a creature gone for the day. Read-only: the
 * order stands, and is carried out once what holds it back is gone.
 */

import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import { atArmsLength } from '@core/pathfinding';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { hatchEnds } from '@systems/buildings/gate-sides';
import type { SquadWithId } from '@systems/combat';
import { classWalksTo, hasShotToHand, rangeOf } from '@systems/combat/threats';
import { SHUT_DOOR_SEARCH } from '@systems/threats/constants';
import { theCreature } from './announcements';
import { faceWords } from './raid-lines';
import type { Strings } from './strings';

/** `door` with the locked door's id; `away`: the creature is nowhere on the map until it comes back. */
export interface HeldBack {
  readonly by: 'door' | 'no_way' | 'hold' | 'away';
  readonly door: EntityId;
}

/** The first locked door between two walker regions, by their labels, while the ground stays as it is (22's revision). */
interface Memo { revision: number; readonly doors: Map<string, EntityId> }
const memos = new WeakMap<ReaderSet, Memo>();

/**
 * What keeps soldier `id` from `target`, or null while it can go, or strike from where it stands. A soldier whose
 * squad is on hold is held by its stance once no door is.
 */
export function heldBack(readers: ReaderSet, registry: Registry, id: EntityId, target: EntityId): HeldBack | null {
  const { entities, map } = readers;
  const a = entities.get(id, C.Position);
  if (a === undefined || !entities.alive(target) || !readers.has('pathing')) return null;
  const t = entities.get(target, C.Position);
  if (t === undefined) return { by: 'away', door: 0 };
  const from = map.index(a.x, a.y, a.z);
  const to = map.index(t.x, t.y, t.z);
  const far = Math.max(Math.abs(a.x - t.x), Math.abs(a.y - t.y));
  if (atArmsLength(map, readers.pathing, from, to)) return null;
  const store = entities as unknown as EntityStore;
  const range = rangeOf(store, registry, id);
  if (range !== undefined && far + 2 * Math.abs(a.z - t.z) <= range && readers.pathing.lineOfFire(from, to) && hasShotToHand(readers, store, registry, id)) return null;
  const flies = entities.get(target, C.Motion)?.movementClass === 'flier';
  if (readers.pathing.labelOf(from, 'walker') !== 0 && !classWalksTo(readers, 'walker', from, to)) {
    const door = doorBetween(readers, from, to, flies);
    if (door > 0) return { by: 'door', door };
    // One that flies comes down to whoever goes out to it.
    if (door < 0 && !flies) return { by: 'no_way', door: 0 };
  }
  return entities.get(id, C.Soldier)?.stance === 'hold' ? { by: 'hold', door: 0 } : null;
}

/**
 * The first locked door or hatch on the way from `from` to `to`, a walker's steps with the locked ones gone through; 0 for a way
 * with none, -1 for no way within `SHUT_DOOR_SEARCH` tiles. To one that flies, any open sky is there.
 */
export function doorBetween(readers: ReaderSet, from: TileIndex, to: TileIndex, flies: boolean): EntityId {
  const { map, pathing } = readers;
  let memo = memos.get(readers);
  if (memo === undefined || memo.revision !== pathing.connectivityRevision()) memos.set(readers, memo = { revision: pathing.connectivityRevision(), doors: new Map() });
  const goalLabel = pathing.labelOf(to, 'walker');
  const key = `${pathing.labelOf(from, 'walker')}:${flies ? 'sky' : goalLabel === 0 ? `t${to}` : goalLabel}`;
  const known = memo.doors.get(key);
  if (known !== undefined) return known;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const locked = (i: TileIndex): EntityId => (buildings?.doorAt(i) === true && buildings.mechanismState(buildings.at(i)) === 'locked' ? buildings.at(i) : 0);
  const goal = map.unpack(to);
  const there = (i: TileIndex): boolean => {
    if (flies) return map.isOutdoor(i);
    if (i === to || goalLabel !== 0) return i === to || pathing.labelOf(i, 'walker') === goalLabel;
    const { x, y, z } = map.unpack(i);
    return z === goal.z && Math.max(Math.abs(x - goal.x), Math.abs(y - goal.y)) <= 1;
  };
  const steps = pathing.searchEdges('walker');
  // A locked hatch parts what lies over it from what lies under it.
  const lids = new Map<TileIndex, { readonly hatch: EntityId; readonly ends: readonly TileIndex[] }[]>();
  for (const hatch of buildings?.byTag('hatch') ?? []) {
    const tile = buildings?.get(hatch)?.origin ?? -1;
    if (tile < 0 || buildings?.lockedHatchAt(tile) !== true) continue;
    const ends = hatchEnds(map, tile, (i) => pathing.passable(i, 'walker'));
    for (const end of ends) lids.set(end, [...(lids.get(end) ?? []), { hatch, ends }]);
  }
  // Each tile with the first locked door gone through on the way to it.
  const through = new Map<TileIndex, EntityId>([[from, 0]]);
  const queue: TileIndex[] = [from];
  let found: EntityId = -1;
  for (let k = 0; k < queue.length && k < SHUT_DOOR_SEARCH; k += 1) {
    const at = queue[k] as TileIndex;
    const first = through.get(at) ?? 0;
    if (there(at)) { found = first; break; }
    const push = (i: TileIndex, by = locked(i)): void => {
      if (through.has(i)) return;
      through.set(i, first !== 0 ? first : by);
      queue.push(i);
    };
    steps(at, (i) => push(i));
    for (const { hatch, ends } of lids.get(at) ?? []) for (const end of ends) push(end, hatch);
    const { x, y, z } = map.unpack(at);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const i = map.index(x + dx, y + dy, z);
      if (locked(i) !== 0 || (locked(at) !== 0 && pathing.passable(i, 'walker'))) push(i);
    }
  }
  memo.doors.set(key, found);
  return found;
}

/** How far from a creature nobody comes to the ground they do come to is looked for, in tiles, and in levels. */
const GROUND_NEAR = 24;
const GROUND_LEVELS = 4;

/**
 * How many levels a creature stands over the nearest ground that `goers` walk to: one on a ledge of the cavern they can
 * walk into is up there, however deep the cavern lies under them. With no such ground near it, over where they stand.
 */
function levelsUp(readers: ReaderSet, goers: readonly EntityId[], target: EntityId): number {
  const { entities, map, pathing } = readers;
  const t = entities.get(target, C.Position);
  const spots = goers.flatMap((id) => entities.get(id, C.Position) ?? []);
  if (t === undefined || spots[0] === undefined) return 0;
  const labels = new Set(spots.map((p) => pathing.labelOf(map.index(p.x, p.y, p.z), 'walker')).filter((label) => label !== 0));
  let up = t.z - spots[0].z;
  let best = Infinity;
  for (let dz = -GROUND_LEVELS; dz <= GROUND_LEVELS; dz += 1) for (let dy = -GROUND_NEAR; dy <= GROUND_NEAR; dy += 1) for (let dx = -GROUND_NEAR; dx <= GROUND_NEAR; dx += 1) {
    const far = Math.max(Math.abs(dx), Math.abs(dy)) + Math.abs(dz);
    if (far >= best || !map.inBounds(t.x + dx, t.y + dy, t.z + dz) || !labels.has(pathing.labelOf(map.index(t.x + dx, t.y + dy, t.z + dz), 'walker'))) continue;
    best = far;
    up = -dz;
  }
  return up;
}

/** 16 § Squads, giving ground: whom a squad on hold has got out of the way of, and until when; '' while it keeps its posts. */
export function gaveGroundText(ctx: { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }, squad: Pick<SquadWithId, 'name' | 'cover'>): string {
  const { readers, registry, strings } = ctx;
  if (squad.cover === undefined || !readers.entities.alive(squad.cover.foe)) return '';
  return strings.get('ui.military.gave_ground', { squad: squad.name, target: theCreature(strings, registry, readers.entities.get(squad.cover.foe, C.Creature)) });
}

/**
 * Why nobody of a squad's `goers` goes for its first kill: "The Hearthguard cannot reach the dawn troll: the north door
 * (oak) is locked until the alert is Calm, [m] [1]."; null while one of them goes, or with no kill order.
 */
export function killHeldText(ctx: { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }, squad: Pick<SquadWithId, 'name'>, goers: readonly EntityId[], target: EntityId): string | null {
  const { readers, registry, strings } = ctx;
  const all = goers.map((id) => heldBack(readers, registry, id, target));
  const held = all.find((h) => h?.by === 'door') ?? all[0] ?? null;
  if (held === null || all.includes(null)) return null;
  const params = { squad: squad.name, target: theCreature(strings, registry, readers.entities.get(target, C.Creature)) };
  if (held.by === 'no_way') {
    // T-1762: on another level it says what can be done: nobody shoots at what stands higher (16 § Ranged resolution).
    const higher = levelsUp(readers, goers, target);
    return strings.get(`ui.military.held.no_way${higher > 0 ? '_up' : higher < 0 ? '_down' : ''}`, params);
  }
  if (held.by !== 'door') return strings.get(`ui.military.held.${held.by}`, params);
  const door = readers.of<BuildingsReader>('14').get(held.door);
  const face = faceWords(strings, registry, readers, door?.origin ?? 0, door?.typeId === 'hatch' ? 'hatch' : 'door', registry.table<{ id: string }>('materials').byIndex(door?.material ?? -1)?.id ?? '');
  return strings.get(door?.mode === 'lock_on_alert' ? 'ui.military.held.door_alert' : 'ui.military.held.door', { ...params, face });
}
