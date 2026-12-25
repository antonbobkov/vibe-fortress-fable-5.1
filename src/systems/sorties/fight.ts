/** The numbers of a raid's fight, and who stands there when it begins: `02-systems/27-sorties.md` § The fight. */

import type { PocketHolder, PocketWay } from '@core/pocket';
import type { Registry } from '@core/registry';
import type { RegionRecord } from '@systems/worldgen';
import type { Holders } from './holders';

/** Units of weight a dwarf carries besides its kit (13 § Portable value's weights); a thing heavier than that is carried alone. */
export const CARRY_DWARF = 6;
/** Ticks to pick up what lies loose. */
export const TAKE_TICKS = 10;
/** Ticks to break one unit of a good out of the rock. */
export const ROCK_TAKE_TICKS = 50;
/** The share of a place's rock goods that lies loose, for a party with no miner. */
export const ROCK_LOOSE_PERCENT = 33;
/** Ticks to take a killed beast's products. */
export const PRODUCT_TAKE_TICKS = 100;
/** Ticks to cage a beast that does not fight; a handler does it in half. */
export const CAGE_TICKS = 60;
/** Ticks a comrade takes to stop one's bleeding, and a medic to bind and clean the wounds. */
export const STANCH_TICKS = 30;
export const BIND_TICKS = 20;
/** Ticks to stop the worst of a fallen comrade's bleeding and take him up. */
export const LIFT_TICKS = 20;

/** The longest the party waits for its last at a gathering place, and how near together they are gathered. */
export const GATHER_TICKS = 120;
export const GATHER_TILES = 4;
/** With no holder in reach this long, the party goes looking for one. */
export const SEARCH_TICKS = 100;
/** The party stops taking things at this tick of the fight. */
export const TAKE_UNTIL = 1700;
/** In a retreat, the longest the party stands over comrades it cannot take up. */
export const STAND_OVER_TICKS = 150;

/** A sleeper listens once in this many ticks, */
export const LISTEN_TICKS = 10;
/** hears a dwarf this near on its level, */
export const HEAR_TILES = 4;
/** and wakes for one beside it with this chance in a thousand: in leather or cloth, in metal, or in a fight or a storm. */
export const LOUD_SOFT = 6;
export const LOUD_METAL = 20;
export const LOUD_FIGHT = 400;
/** How far a storm and a fight are heard. */
export const UPROAR_TILES = 12;
/** A beast goes no farther than this from its lair after a party that is leaving. */
export const DEN_LEASH = 14;

/** How many of a camp keep watch, and no more than half of them. */
export const CAMP_WATCH = 2;
/** The chance in a thousand that one on watch in the night has fallen asleep at his post; nobody does where they are wary. */
export const WATCH_DOZES = 250;
/** One on watch looks about once in this many ticks, */
export const LOOK_TICKS = 10;
/** sees by night as far as this, */
export const WATCH_TILES = 7;
/** and makes out a dwarf beside him with this chance in a thousand: in leather or cloth, or in metal, which gleams. */
export const SEEN_SOFT = 20;
export const SEEN_METAL = 50;
/** Ticks from the alarm until one who slept is on his feet, least and most. */
export const RISE_TICKS: readonly [number, number] = [10, 60];
/** One of a people goes no farther than this from his post after a foe. */
export const GARRISON_LEASH = 12;
/** Ticks to bind a fallen dwarf and drag him off, */
export const SEIZE_TICKS = 40;
/** to let a captive out, */
export const FREE_TICKS = 40;
/** to put a halter on a beast from the pen, */
export const LEAD_TICKS = 30;
/** and to take a fallen foe's arms. */
export const STRIP_TICKS = 30;
/** The chance in a thousand that a captive is a dwarf; else he is of the Hillfolk. */
export const CAPTIVE_DWARF_PERMILLE: Readonly<Record<string, number>> = { bandit_camp: 250, goblin_camp: 500 };

interface CreatureRow { readonly id: string; readonly factionDefault?: string; readonly nocturnal?: boolean; readonly biomes?: readonly unknown[] | null }

/** Whether a holder sleeps by day: one that hunts by night, and a beast of the caverns, which knows no day; no people does. */
export function sleepsByDay(species: string, registry: Registry): boolean {
  const row = registry.table<CreatureRow>('creatures').byId(species);
  return row?.nocturnal === true || (row?.factionDefault === 'wild' && (row.biomes ?? []).length === 0);
}

/**
 * The holders of a cave as the party finds them. A storm goes in by day, when what hunts by day is up. A sneak goes in when
 * they sleep, whichever hour that is.
 */
export function caveHolders(holders: readonly Holders[], way: PocketWay, registry: Registry): readonly PocketHolder[] {
  return holders.flatMap(({ species, n }) =>
    Array.from({ length: n }, (): PocketHolder => ({ kind: 'beast', species, asleep: way === 'sneak' || sleepsByDay(species, registry) })));
}

/** The hour of day the party goes in: at first light, or to sneak on what sleeps by night, after dark. */
export function hourOfFight(holders: readonly Holders[], way: PocketWay, registry: Registry): number {
  return way === 'sneak' && !holders.every((h) => sleepsByDay(h.species, registry)) ? 22 : 6;
}

/** The top layer of rock of a region, for a ground's walls. */
export function rockOf(region: Pick<RegionRecord, 'geology'>, registry: Registry): string {
  return registry.table<{ id: string; layers: readonly { material: string }[] }>('geologyTemplates').byId(region.geology)?.layers[0]?.material ?? 'granite';
}
