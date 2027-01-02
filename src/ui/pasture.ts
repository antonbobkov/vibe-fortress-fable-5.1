/**
 * 08 § Pastures and feeding, as the player reads it: what a pasture's grass feeds against the grazers
 * on it. The zone inspector's capacity lines, the Animals panel's `[p]` notice and the starving alert
 * all say it in the same words ("Pasture #1 feeds 0 of 6 grazers"). Presentation only.
 */

import { C, ItemFlag } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import { CONDITION_PER_GRASS, CONDITION_PER_HOUR, GRASS_PER_GRAZER } from '@systems/animals/constants';
import { pastureFull, pastureGrass, type PastureRoom } from '@systems/animals/pastures';
import { GRASS_REGROW_PERMILLE } from '@systems/plants/constants';
import { DAYS_PER_SEASON, HOURS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { PlantsReader } from '@systems/plants';
import { PASTURE_WINTER_NOTE_DAYS } from './constants';
import { capitalize, withArticle } from './messages';
import type { Strings } from './strings';

/** A pasture's feed: its grass and grazing shrubs, the grazers they feed, and the grazers and animals on it. */
export interface PastureFeed {
  readonly grass: number;
  readonly shrubs: number;
  /** `floor((grass + shrubs / SHRUB_GRAZE_WEIGHT) / GRASS_PER_GRAZER)`. */
  readonly supported: number;
  /** Tame grazers assigned to it. */
  readonly grazers: number;
  /** Tame animals of any diet assigned to it. */
  readonly animals: number;
}

/**
 * The feed of pasture `zoneId`, or null when there is no such pasture. `moving` are animals about to be
 * put on it (the Animals panel's `[p]`): they count as on it, wherever they are now.
 */
export function pastureFeed(readers: ReaderSet, zoneId: EntityId, moving: readonly EntityId[] = []): PastureFeed | null {
  if (!readers.has('14') || !readers.has('08')) return null;
  const zone = readers.of<BuildingsReader>('14').zone(zoneId);
  if (zone === undefined || zone.type !== 'pasture') return null;
  const animals = readers.of<AnimalsReader>('08');
  // 08's own count, so the zone panel's "Feeds N" is the number breeding counts.
  const { grass, shrubs, supported } = pastureGrass(zone.tiles, readers.has('07') ? readers.of<PlantsReader>('07') : null);
  const moved = new Set(moving);
  const on = [...animals.tameList().filter((id) => !moved.has(id) && animals.pastureOf(id) === zoneId), ...moved];
  const grazes = (id: EntityId): boolean => animals.def(readers.entities.get(id, C.Creature)?.species ?? 0)?.diet === 'grazer';
  return { grass, shrubs, supported, grazers: on.filter(grazes).length, animals: on.length };
}

/** 08 § Cages: what a tame animal is shut in, `crate` (its cage lies loose or stands in a depot) or `cage` (a built one), and whether that is at a depot; null for one that is out. */
export function shutInOf(readers: ReaderSet, id: EntityId): { readonly kind: 'crate' | 'cage'; readonly atDepot: boolean } | null {
  const cage = readers.entities.get(id, C.Creature)?.cagedIn ?? 0;
  const item = cage === 0 ? undefined : readers.entities.get(cage, C.Item);
  if (item === undefined) return null;
  if ((item.flags & ItemFlag.Installed) !== 0) return { kind: 'cage', atDepot: false };
  const depots = readers.has('14') ? readers.of<BuildingsReader>('14').depots() : [];
  const tile = readers.has('13') ? readers.of<ItemsReader>('13').tileOf(cage) : -1;
  const atDepot = depots.some((d) => item.containerId === d || (tile >= 0 && readers.of<BuildingsReader>('14').get(d)?.footprint.includes(tile) === true));
  return { kind: 'crate', atDepot };
}

/** Whether a pasture holds more grazers than its grass feeds. */
export function overGrazed(feed: PastureFeed): boolean {
  return feed.grazers > feed.supported;
}

/** "Feeds 0 of 6 grazers"; with no grazer on it, what it would feed: "Feeds 2 grazers". */
export function feedsText(strings: Strings, feed: PastureFeed): string {
  return feed.grazers === 0 ? strings.get('ui.zone.pasture.feeds_none', { n: feed.supported })
    : strings.get('ui.zone.pasture.feeds', { fed: Math.min(feed.supported, feed.grazers), n: feed.grazers });
}

/** "35 grass; 48 a grazer", "12 grass, 30 grazing shrubs; 48 a grazer". */
export function feedDetailText(strings: Strings, feed: PastureFeed): string {
  return feed.shrubs > 0 ? strings.get('ui.zone.pasture.grass_shrubs', { grass: feed.grass, shrubs: feed.shrubs, per: GRASS_PER_GRAZER })
    : strings.get('ui.zone.pasture.grass', { grass: feed.grass, per: GRASS_PER_GRAZER });
}

/** 06's winter: outdoor grass does not regrow (07 § Grass). */
const WINTER = 3;

/** How long a pasture's grass lasts at the grazers on it (08 § Player-facing behavior). */
export interface GrassOutlook {
  /** Tame grazers assigned to it. */
  readonly grazers: number;
  /** Grass they can eat now: not under snow. */
  readonly grass: number;
  /** Days until it is bare at their rate less the regrowth now; null when the regrowth keeps up (it holds). */
  readonly days: number | null;
  /** It is outdoors in winter: no grass regrows. */
  readonly winter: boolean;
  /** Outdoors, the days until winter once `PASTURE_WINTER_NOTE_DAYS` or fewer are left; null before that, in winter and under a roof. */
  readonly toWinter: number | null;
}

/**
 * 08 § Player-facing behavior: the days pasture `zoneId`'s grass lasts at its grazers. They eat
 * `CONDITION_PER_HOUR × 24 / CONDITION_PER_GRASS` grass a day each; a bare tile beside grass (four
 * ways) regrows `GRASS_REGROW_PERMILLE` a day (07 § Grass), none outdoors in winter; snowed grass is
 * not eaten. `days` is the grass over what is eaten less what regrows, rounded down, or null when the
 * regrowth keeps up. Null with no grazer on it or no such pasture.
 */
export function grassOutlook(readers: ReaderSet, zoneId: EntityId, feed: PastureFeed | null = pastureFeed(readers, zoneId)): GrassOutlook | null {
  if (feed === null || feed.grazers === 0 || !readers.has('07') || !readers.has('14')) return null;
  const zone = readers.of<BuildingsReader>('14').zone(zoneId);
  if (zone === undefined) return null;
  const plants = readers.of<PlantsReader>('07');
  const map = readers.map;
  const flag = (t: TileIndex, f: TileFlag): boolean => (map.flagsAt(t) & f) !== 0;
  const { season, dayOfSeason } = readers.calendar;
  const outdoors = zone.tiles.some((t) => flag(t, TileFlag.Outdoor));
  const winter = season === WINTER && outdoors;
  const left = (WINTER - season) * DAYS_PER_SEASON - dayOfSeason + 1;
  const toWinter = outdoors && season < WINTER && left <= PASTURE_WINTER_NOTE_DAYS ? left : null;
  let grass = 0;
  let bare = 0;
  const grassy = (t: TileIndex): boolean => plants.hasGrass(t);
  for (const t of zone.tiles) {
    if (grassy(t)) {
      if (!flag(t, TileFlag.Snow)) grass += 1;
      continue;
    }
    if (flag(t, TileFlag.Snow) || flag(t, TileFlag.Ash) || (winter && flag(t, TileFlag.Outdoor))) continue;
    const { x, y, z } = map.unpack(t);
    const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.inBounds(x + (dx as number), y + (dy as number), z) && grassy(map.index(x + (dx as number), y + (dy as number), z)));
    if (beside) bare += 1;
  }
  const eaten = (feed.grazers * CONDITION_PER_HOUR * HOURS_PER_DAY) / CONDITION_PER_GRASS;
  const regrown = (bare * GRASS_REGROW_PERMILLE) / 1000;
  const days = eaten <= regrown ? null : Math.floor(grass / (eaten - regrown));
  return { grazers: feed.grazers, grass, days, winter, toWinter };
}

/**
 * "Grass holds at 3 grazers", "Grass for 12 days at 5 grazers", and in winter "…; none regrows in winter". From the
 * middle of summer grass that would last past the season's end says so: "Grass to winter, 38 days off, at 3 grazers; none regrows then".
 */
export function grassOutlookText(strings: Strings, outlook: GrassOutlook): string {
  if (outlook.toWinter !== null && (outlook.days === null || outlook.days >= outlook.toWinter)) return strings.get('ui.zone.pasture.winter_comes', { days: outlook.toWinter, n: outlook.grazers });
  if (outlook.days === null) return strings.get('ui.zone.pasture.holds', { n: outlook.grazers });
  return strings.get(outlook.winter || outlook.toWinter !== null ? 'ui.zone.pasture.lasts_winter' : 'ui.zone.pasture.lasts', { days: outlook.days, n: outlook.grazers });
}

/**
 * 08 § Player-facing behavior: the pasture, other than `except`, whose grass feeds the most grazers
 * more than it holds, with its grass; null when none feeds more.
 */
export function sparePasture(readers: ReaderSet, except: EntityId): { readonly zoneId: EntityId; readonly grass: number; readonly spare: number } | null {
  if (!readers.has('14')) return null;
  let best: { zoneId: EntityId; grass: number; spare: number } | null = null;
  for (const id of readers.of<BuildingsReader>('14').zonesOfType('pasture')) {
    if (id === except) continue;
    const feed = pastureFeed(readers, id);
    if (feed === null) continue;
    const spare = feed.supported - feed.grazers;
    if (spare > 0 && (best === null || spare > best.spare)) best = { zoneId: id, grass: feed.grass, spare };
  }
  return best;
}

/**
 * 08 § Breeding: every pasture's feed together against the fortress's tame grazers and the young they
 * carry, as 08 counts it; `full` while no grazer is conceived. Null with no 08.
 */
export function pasturesFeed(readers: ReaderSet): (PastureRoom & { readonly full: boolean }) | null {
  if (!readers.has('08')) return null;
  const room = readers.of<AnimalsReader>('08').pastureRoom();
  return { ...room, full: pastureFull(room) };
}

/** The grazers that the grass and grazing shrubs of the surface and of every pasture would feed, all told and now, without what lies under snow; looked at once an hour. */
const landMemo = new WeakMap<ReaderSet['map'], { readonly hour: number; readonly all: number; readonly now: number }>();
function landFeeds(readers: ReaderSet): { readonly all: number; readonly now: number } {
  const { map } = readers;
  const hour = Math.floor(readers.calendar.tick / TICKS_PER_HOUR);
  const known = landMemo.get(map);
  if (known?.hour === hour) return known;
  const tiles = new Set<TileIndex>();
  for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) tiles.add(map.index(x, y, map.columnSurfaceZ(x, y)));
  if (readers.has('14')) {
    const buildings = readers.of<BuildingsReader>('14');
    for (const zone of buildings.zonesOfType('pasture')) for (const t of buildings.zone(zone)?.tiles ?? []) tiles.add(t);
  }
  const plants = readers.of<PlantsReader>('07');
  const feeds = (of: readonly TileIndex[]): number => pastureGrass(of, plants).supported;
  const all = [...tiles];
  const land = { hour, all: feeds(all), now: feeds(all.filter((t) => (map.flagsAt(t) & TileFlag.Snow) === 0)) };
  landMemo.set(map, land);
  return land;
}

/**
 * What is said of a grazer where it is bought or asked for: that it would starve, when the land and the pastures have no
 * grass for one more now, under snow or none at all; null for an animal that eats no grass, and where there is grass.
 */
export function noGrassText(readers: ReaderSet, strings: Strings, species: number | string): string | null {
  const herd = pasturesFeed(readers);
  const kind = readers.has('08') ? readers.of<AnimalsReader>('08').def(species) : undefined;
  if (herd === null || kind?.diet !== 'grazer' || !readers.has('07')) return null;
  const land = landFeeds(readers);
  if (herd.grazers < land.now) return null;
  return strings.get(herd.grazers < land.all ? 'ui.pasture.snowed' : 'ui.pasture.no_grass', { animal: capitalize(withArticle(strings, kind.name.toLowerCase())) });
}

/**
 * "Breeding stopped: the pastures feed 4 of 4 grazers", "…: no pasture"; the young on their way are
 * counted with the grazers ("4 of 3 grazers, 1 unborn"). Null while the pastures have room.
 */
export function breedingStoppedText(strings: Strings, feed: (PastureRoom & { readonly full: boolean }) | null): string | null {
  if (feed === null || !feed.full || feed.grazers === 0) return null;
  if (feed.fed === 0) return strings.get('ui.pasture.breeding_none');
  return strings.get(feed.carried > 0 ? 'ui.pasture.breeding_stopped_unborn' : 'ui.pasture.breeding_stopped', { fed: feed.fed, n: feed.grazers, unborn: feed.carried });
}
