/**
 * What the Military panel and the log say of archers a foe has come up to (`ui-screens/panels.md` § Military; 16 § Squads):
 * who strikes with the bow itself, a squad of archers with nobody to stand before it, and what helps one that gives ground.
 */

import { C } from '@core/components';
import { atArmsLength } from '@core/pathfinding';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { SquadWithId } from '@systems/combat';
import { heldBack } from './held-back';
import { listText, materialItemName } from './messages';
import { heldWeapon, isChannel, weaponRowOf } from './panels/gear';
import type { Strings } from './strings';

/** Another squad's station this near, in tiles on the level, is in front of the archers' or beside it. */
const COVERED_TILES = 3;
/** A fortification this near a station, in tiles, is what the archers there stand behind. */
const FORTIFIED_TILES = 1;

type Weapon = 'shoots' | 'strikes' | 'none';

function weaponKind(readers: ReaderSet, registry: Registry, id: EntityId): Weapon {
  const weapon = heldWeapon(readers, registry, id);
  const row = weapon === 0 ? undefined : weaponRowOf(readers, registry, weapon);
  return row === undefined || isChannel(row) ? 'none' : row.launcher === undefined ? 'strikes' : 'shoots';
}

const tileOf = (readers: ReaderSet, id: EntityId): TileIndex => {
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? -1 : readers.map.index(p.x, p.y, p.z);
};

/** Whether a member with a launcher has its target at arm's length, where nobody shoots: it strikes with the bow. */
export function clubs(readers: ReaderSet, registry: Registry, id: EntityId, target: EntityId): boolean {
  return target !== 0 && readers.has('pathing') && weaponKind(readers, registry, id) === 'shoots' && atArmsLength(readers.map, readers.pathing, tileOf(readers, id), tileOf(readers, target));
}

/** What they strike with: "bows", "bows and crossbows", "bow" of one. */
export function clubWords(readers: ReaderSet, registry: Registry, strings: Strings, ids: readonly EntityId[]): string {
  const items = registry.table<{ id: string; name: string; plural?: string }>('items');
  const kinds = [...new Set(ids.map((id) => readers.entities.get(heldWeapon(readers, registry, id), C.Item)?.type ?? 0))].sort((a, b) => a - b);
  return listText(strings, kinds.flatMap((type) => { const row = items.byIndex(type); return row === undefined ? [] : [materialItemName('', row, ids.length)]; }), 'and');
}

/** Tiles between two on one level; Infinity on two. */
function near(readers: ReaderSet, a: TileIndex, b: TileIndex): number {
  const [p, q] = [readers.map.unpack(a), readers.map.unpack(b)];
  return p.z !== q.z ? Infinity : Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
}

/** The tiles of the straight line from one to another on its level, the first with them; none on two levels. */
function between(readers: ReaderSet, from: TileIndex, to: TileIndex): TileIndex[] {
  const n = near(readers, from, to);
  if (!Number.isFinite(n) || n === 0) return [];
  const [p, q] = [readers.map.unpack(from), readers.map.unpack(to)];
  return Array.from({ length: n }, (_, k) => readers.map.index(Math.round(p.x + ((q.x - p.x) * k) / n), Math.round(p.y + ((q.y - p.y) * k) / n), p.z));
}

/**
 * Whether a squad of archers alone has a station with nobody by it to meet a foe hand to hand: no member of its own and no
 * other squad stationed near that has somebody with a weapon that strikes, and no fortification to stand behind.
 */
export function archersAlone(readers: ReaderSet, registry: Registry, squad: SquadWithId, squads: readonly SquadWithId[]): boolean {
  const { station } = squad;
  if (station === null) return false;
  const kinds = squad.members.map((id) => weaponKind(readers, registry, id));
  if (!kinds.includes('shoots') || kinds.includes('strikes')) return false;
  if (squads.some((other) => other.id !== squad.id && other.station !== null && near(readers, station, other.station) <= COVERED_TILES &&
    other.members.some((id) => weaponKind(readers, registry, id) === 'strikes'))) return false;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  return !(buildings?.byType('fortification') ?? []).some((id) => {
    const b = buildings?.get(id);
    return b?.state === 'built' && near(readers, station, b.origin) <= FORTIFIED_TILES;
  });
}

/**
 * What helps a squad on hold that gives ground to `foe`: to shut the door it stands in or is shot at through, and to go out, when somebody
 * of it can walk there. '' for a foe that neither helps against.
 */
export function groundHelp(readers: ReaderSet, registry: Registry, strings: Strings, squad: Pick<SquadWithId, 'members' | 'cover'>, foe: EntityId): string {
  const to = tileOf(readers, foe);
  if (to < 0 || !readers.has('pathing')) return '';
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const posts = squad.cover?.tiles.map(([, post]) => post) ?? [];
  const door = buildings !== null && posts.some((post) => between(readers, post, to).some((t) => buildings.doorAt(t) && buildings.mechanismState(buildings.at(t)) !== 'locked'));
  const out = squad.members.some((id) => heldBack(readers, registry, id, foe)?.by === 'hold');
  return door && out ? strings.get('announce.squad_gave_ground.both') : door ? strings.get('announce.squad_gave_ground.door') : out ? strings.get('announce.squad_gave_ground.pursue') : '';
}
