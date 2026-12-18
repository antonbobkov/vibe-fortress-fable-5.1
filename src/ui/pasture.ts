/**
 * 08 § Pastures and feeding, as the player reads it: what a pasture's grass feeds against the grazers
 * on it. The zone inspector's capacity lines, the Animals panel's `[p]` notice and the starving alert
 * all say it in the same words ("Pasture #1 feeds 0 of 6 grazers"). Presentation only.
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import { CONDITION_PER_GRASS, CONDITION_PER_HOUR, GRASS_PER_GRAZER, SHRUB_GRAZE_WEIGHT } from '@systems/animals/constants';
import { GRASS_REGROW_PERMILLE } from '@systems/plants/constants';
import { HOURS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { PlantsReader } from '@systems/plants';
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
  const plants = readers.has('07') ? readers.of<PlantsReader>('07') : null;
  const grass = plants === null ? 0 : zone.tiles.filter((tile) => plants.hasGrass(tile)).length;
  // 08 § Grazing shrubs: a grazable shrub counts as 1 / SHRUB_GRAZE_WEIGHT of a grass tile.
  const shrubs = plants === null ? 0 : zone.tiles.filter((tile) => {
    const def = plants.def(plants.speciesAt(tile));
    return def?.graze === true && def.kind === 'shrub';
  }).length;
  const supported = Math.floor((grass + shrubs / SHRUB_GRAZE_WEIGHT) / GRASS_PER_GRAZER);
  const moved = new Set(moving);
  const on = [...animals.tameList().filter((id) => !moved.has(id) && animals.pastureOf(id) === zoneId), ...moved];
  const grazes = (id: EntityId): boolean => animals.def(readers.entities.get(id, C.Creature)?.species ?? 0)?.diet === 'grazer';
  return { grass, shrubs, supported, grazers: on.filter(grazes).length, animals: on.length };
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
  const winter = readers.calendar.season === WINTER && zone.tiles.some((t) => flag(t, TileFlag.Outdoor));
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
  return { grazers: feed.grazers, grass, days, winter };
}

/** "Grass holds at 3 grazers", "Grass for 12 days at 5 grazers", and in winter "…; none regrows in winter". */
export function grassOutlookText(strings: Strings, outlook: GrassOutlook): string {
  if (outlook.days === null) return strings.get('ui.zone.pasture.holds', { n: outlook.grazers });
  return strings.get(outlook.winter ? 'ui.zone.pasture.lasts_winter' : 'ui.zone.pasture.lasts', { days: outlook.days, n: outlook.grazers });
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

/** 08 § Breeding: every pasture's feed together, against the fortress's tame grazers. */
export function pasturesFeed(readers: ReaderSet): { readonly supported: number; readonly grazers: number } {
  if (!readers.has('14') || !readers.has('08')) return { supported: 0, grazers: 0 };
  let supported = 0;
  for (const id of readers.of<BuildingsReader>('14').zonesOfType('pasture')) supported += pastureFeed(readers, id)?.supported ?? 0;
  const animals = readers.of<AnimalsReader>('08');
  const grazers = animals.tameList().filter((id) => {
    const creature = readers.entities.get(id, C.Creature);
    return creature !== undefined && !creature.faction.startsWith('trader:') && animals.def(creature.species)?.diet === 'grazer';
  }).length;
  return { supported, grazers };
}
