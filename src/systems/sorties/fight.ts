/** The numbers of a raid's fight, and who stands there when it begins: `02-systems/27-sorties.md` § The fight. */

import type { PocketHolder, PocketInput, PocketMarks, PocketWay } from '@core/pocket';
import type { Registry } from '@core/registry';
import type { RegionRecord } from '@systems/worldgen';
import { BARROW_KEEPER } from '@systems/threats/barrow-keeper';
import { foundStrength, type Holders } from './holders';
import { liesUnderTheSky } from './places';
import type { HeardPlace } from './state';
import { placeKind } from './tables';

export { CARRY_DWARF } from './constants';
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
/** At a hold: at this one. */
export const HOLD_TAKE_UNTIL = 3200;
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
/** A great beast on its heap sleeps lightly: so many times what one makes of noise. */
export const LAIR_EARS = 3;
/**
 * What a great beast does on its own ground besides what it does at a gate, one thing a species (27 § The fight, *At home*). Once in `every` ticks, with one of
 * the party within `reach` and in sight: `line`: at everybody who stands between it and that one or behind him, as far as `reach`; `round`: at everybody
 * within `reach`. Each takes a blow of `damage` on some part of him, as armour and toughness let it through, `through` in a hundred of it whatever he has on (25 of a blunt one if not said, else none), and half of it behind a shield if it is a `breath`;
 * `reels`: so many ticks he does not strike; `slows`: so many ticks at half his pace; `scares`: whoever is no better than this with his weapon runs so many ticks.
 */
export interface HomeTrait {
  readonly shape: 'line' | 'round';
  readonly reach: number;
  readonly every: number;
  readonly damage?: number;
  readonly type?: 'burn' | 'frost' | 'blunt';
  readonly through?: number;
  readonly breath?: true;
  readonly reels?: number;
  readonly slows?: number;
  readonly scares?: { readonly level: number; readonly ticks: number };
}
export const HOME_TRAITS: Readonly<Record<string, HomeTrait>> = {
  hill_giant: { shape: 'round', reach: 1, every: 40, damage: 12, type: 'blunt', reels: 5 },
  hoard_drake: { shape: 'line', reach: 8, every: 85, damage: 32, type: 'burn', through: 50, breath: true },
  iron_boar: { shape: 'line', reach: 3, every: 50, damage: 19, type: 'blunt', reels: 8 },
  roc: { shape: 'round', reach: 3, every: 50, damage: 20, type: 'blunt', reels: 15 },
  old_root: { shape: 'round', reach: 4, every: 60, damage: 16, type: 'blunt', slows: 30 },
  rime_wyrm: { shape: 'line', reach: 7, every: 60, damage: 40, type: 'frost', breath: true, slows: 40 },
  dawn_troll: { shape: 'round', reach: 8, every: 120, damage: 10, type: 'blunt', through: 100, scares: { level: 4, ticks: 60 } },
  black_hound: { shape: 'round', reach: 8, every: 120, scares: { level: 4, ticks: 60 } },
};
/**
 * What a place has for whoever comes there in whatever armour, and what a choice at the send screen does about it (27 § The fight, *What the place has for them*).
 * `roof`: in a cave stones come down on one of the party, and on whoever is within a tile of him, when the ticks of the fight, counted for each dwarf there who wears metal, come to `noise`; with a miner along to `miner` times that.
 * `cold`: the dead of a mound chill whoever stands next to them, as a great beast does at home; with a medic along once in `medic` times as many ticks.
 * `traps`: so many in a thousand of an old hall's traps are armed; with a miner along each looks `miner` times as often.
 */
export const GROUND_PERILS = {
  roof: { noise: 600, damage: 16, reels: 10, miner: 2 },
  cold: { trait: { shape: 'round', reach: 1, every: 40, damage: 4, type: 'frost', through: 100, slows: 10 } as HomeTrait, medic: 3 },
  traps: { armed: 500, miner: 5 },
};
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
export const RISE_TICKS: readonly [number, number] = [5, 20];
/** One of a people goes no farther than this from his post after a foe. */
export const GARRISON_LEASH = 12;
/** Ticks to bind a fallen dwarf and drag him off, */
export const SEIZE_TICKS = 20;
/** to let a captive out, */
export const FREE_TICKS = 40;
/** to put a halter on a beast from the pen, */
export const LEAD_TICKS = 30;
/** and to take a fallen foe's arms. */
export const STRIP_TICKS = 30;
/** The chance in a thousand that a captive is a dwarf; else he is of the Hillfolk. */
export const CAPTIVE_DWARF_PERMILLE: Readonly<Record<string, number>> = { bandit_camp: 250, goblin_camp: 500, goblin_hold: 500 };

/** What it takes to be through the fall before an old hall's vault, one of a room's door, and the side of a mound: a tick of one digger each, */
export const DIG_VAULT = 900;
export const DIG_ROOM = 200;
export const DIG_MOUND = 240;
/** of a miner this many; no more than so many have room at one face; and in a sneak they do it softly, at this share. */
export const DIG_MINER = 4;
export const DIGGERS_MOST = 3;
export const DIG_SOFT_PERCENT = 50;
/** One looks for traps once in this many ticks, as far as this, and sees one with this chance in a thousand, more for each level of mining or mechanics, and twice as well in a sneak. */
export const TRAP_LOOK_TICKS = 10;
export const TRAP_LOOK_TILES = 2;
export const TRAP_SEEN = 120;
export const TRAP_SEEN_LEVEL = 20;
/** The party opens no other mound when fewer than this share of its fighters are unhurt. */
export const MOUND_FIT_PERCENT = 50;
/** And none after this tick, for what lies in it would have to be fetched in the dark. */
export const MOUND_UNTIL = 1300;

/** How many warriors of a hold watch its gate, and how many archers go round on its wall by night. */
export const HOLD_GATE_WATCH = 2;
/** By night so many stand before the door of its hall. */
export const HOLD_DOOR_WATCH = 2;
/** Whoever stays at home in a hold has what the raids left: arms so many grades below a raider's. Not its captains. */
export const HOLD_ARMS_BELOW = 1;
/** Of a hold's blades one in this many stays in the hall. */
export const HOLD_HALL_GUARD = 3;
export const HOLD_WALK_WATCH = 2;
/** The people of a hold keep within their wall: so far from his post one goes for a foe. */
export const HOLD_LEASH = 8;
/** Ropes a party needs to go over the wall. */
export const HOLD_ROPES = 2;
/** Ticks to set a keg at the gate, and until it goes up. */
export const KEG_SET_TICKS = 30;
export const KEG_FUSE_TICKS = 40;
/** What it takes to hew through the gate: a tick of one with an axe each. */
export const HEW_GATE = 700;
/** Ticks to throw a rope over the wall and be up it, */
export const ROPE_TICKS = 60;
/** once nobody on the walk is nearer than this; the longest they lie in the grass for it. */
export const ROPE_CLEAR_TILES = 11;
export const ROPE_WAIT_TICKS = 900;
/** An archer on the walk looks for a mark once in this many ticks, */
export const WALK_LOOK_TICKS = 10;
/** shoots as far as his bow does, */
export const WALK_SHOT_TILES = 14;
/** goes along the wall for a better place when he has had none this long, */
export const WALK_IDLE_TICKS = 40;
/** and takes his knife to a dwarf who is up there and this near. */
export const WALK_NEAR_TILES = 4;
/** Ticks from the alarm until the trollkin are let out of their pen. */
export const PEN_TICKS = 60;

interface CreatureRow { readonly id: string; readonly factionDefault?: string; readonly nocturnal?: boolean; readonly biomes?: readonly unknown[] | null }

/** Whether a holder sleeps by day: one that hunts by night, and a beast of the caverns, which knows no day; no people does. */
export function sleepsByDay(species: string, registry: Registry): boolean {
  const row = registry.table<CreatureRow>('creatures').byId(species);
  // The dead of a mound lie still till it is opened, whatever the hour.
  return species === BARROW_KEEPER || row?.nocturnal === true || (row?.factionDefault === 'wild' && (row.biomes ?? []).length === 0);
}

/**
 * The holders of a cave as the party finds them. A storm goes in by day, when what hunts by day is up. A sneak goes in when
 * they sleep, whichever hour that is.
 */
export function caveHolders(holders: readonly Holders[], way: PocketWay, registry: Registry): readonly PocketHolder[] {
  return holders.flatMap(({ species, n }) =>
    Array.from({ length: n }, (): PocketHolder => ({ kind: 'beast', species, asleep: way === 'sneak' || sleepsByDay(species, registry) })));
}

/** The dead that rise from their bones at dusk, and lie as bones by day. */
export const RESTLESS = 'restless_dead';

/**
 * The holders of an old hall. What lurks there sleeps, and a sneak may pass it. The dead lie as bones until dusk: a storm
 * goes in at sunrise and has the day; a sneak goes in after dark, and they are up.
 */
export function hallHolders(holders: readonly Holders[], way: PocketWay, registry: Registry): readonly PocketHolder[] {
  return holders.flatMap(({ species, n }) => Array.from({ length: n }, (): PocketHolder =>
    ({ kind: 'beast', species, asleep: species !== RESTLESS && (way === 'sneak' || sleepsByDay(species, registry)), ...(species === RESTLESS && way !== 'sneak' ? { rises: 'dusk' as const } : {}) })));
}

/** The dead of a barrow field, each in its own mound. One whose mound an earlier raid opened is up; one whose own is opened softly lies on. */
export function moundHolders(mounds: number, way: PocketWay, marks: PocketMarks = {}): readonly PocketHolder[] {
  return Array.from({ length: mounds }, (_, grave) => grave).filter((grave) => marks.quiet?.includes(grave) !== true)
    .map((grave): PocketHolder => ({ kind: 'beast', species: BARROW_KEEPER, asleep: way === 'sneak', grave, ...(marks.dug?.includes(grave) === true ? {} : { rises: 'mound' as const }) }));
}

/** The hour of day the party goes in: at first light, or to sneak on what sleeps by night, after dark; and to the restless dead, whom no thief likes to rob in daylight, after dark too. */
export function hourOfFight(holders: readonly Holders[], way: PocketWay, registry: Registry): number {
  return way === 'sneak' && !holders.every((h) => h.species !== RESTLESS && sleepsByDay(h.species, registry)) ? 22 : 6;
}

/** The top layer of rock of a region, for a ground's walls. */
export function rockOf(region: Pick<RegionRecord, 'geology'>, registry: Registry): string {
  return registry.table<{ id: string; layers: readonly { material: string }[] }>('geologyTemplates').byId(region.geology)?.layers[0]?.material ?? 'granite';
}

/** What of a fight's record a place that no people holds gives: its ground, and who is up there or asleep. */
export function groundFight(
  place: Pick<HeardPlace, 'kind' | 'grain' | 'beast' | 'marks'>, holders: readonly Holders[], way: PocketWay, region: RegionRecord | undefined, seed: string, registry: Registry,
): Pick<PocketInput, 'ground' | 'holders'> {
  const { ground, strength } = placeKind(registry, place.kind);
  const rock = region === undefined ? {} : { rock: rockOf(region, registry) };
  const marks = place.marks === undefined ? {} : { marks: place.marks };
  switch (ground) {
    case 'ruin': return { ground: { kind: ground, seed, ...rock, ...marks }, holders: hallHolders(holders, way, registry) };
    case 'mounds': {
      const mounds = foundStrength(strength, place.grain);
      return { ground: { kind: ground, seed, mounds, ...marks }, holders: holders.length === 0 ? [] : moundHolders(mounds, way, place.marks) };
    }
    case 'lair': return {
      ground: { kind: ground, seed, ...rock, ...(liesUnderTheSky(place.beast) ? { sky: true } : {}) },
      holders: holders.flatMap(({ species, n }) => Array.from({ length: n }, (): PocketHolder => ({ kind: 'beast', species, asleep: way === 'sneak' || sleepsByDay(species, registry), great: true }))),
    };
    default: return { ground: { kind: 'cave', seed, volcano: region?.volcano === true, ...rock }, holders: caveHolders(holders, way, registry) };
  }
}
