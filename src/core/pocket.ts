/**
 * The small map of the hall's own raids: what goes into it and what comes out.
 *
 * A pocket is a second, small world on which a party of the hall fights by the game's own rules
 * while the hall goes on. It is a pure function of a {@link PocketInput}, a plain record that
 * holds everything it reads: run again from the same record it is the same fight, whoever runs it,
 * whenever, and however the work is cut into slices. `src/app/pocket.ts` builds and runs it (only
 * the app may put systems together); these are the shapes a system or a screen may hold.
 */

import type { KeptArtifact } from './artifacts';
import type { EntityKind } from './entities';
import type { EntityId, Tick, TileIndex } from './types';

export const POCKET_W = 48;
export const POCKET_H = 48;
export const POCKET_LEVELS = 3;
/** At this tick of the fight the party turns for home whatever its state. */
export const POCKET_TURN_TICKS = 2000;
/** At this one the fight stops: who is awake is counted out, the rest are left. */
export const POCKET_MAX_TICKS = 2400;
/** Ticks of a fight worked out in each tick of the hall, so that a day of the hall holds the longest fight. */
export const POCKET_TICKS_PER_HALL_TICK = 2;
/** A hold takes longer to be through than any other place: the same three for it, and until when its goods are taken. */
export const HOLD_TURN_TICKS = 2800;
export const HOLD_MAX_TICKS = 3600;
export const HOLD_TICKS_PER_HALL_TICK = 3;

/** The clock of a fight by its ground. */
export const pocketClock = (kind: PocketInput['ground']['kind']): { readonly turn: number; readonly max: number; readonly perHallTick: number } => (kind === 'hold'
  ? { turn: HOLD_TURN_TICKS, max: HOLD_MAX_TICKS, perHallTick: HOLD_TICKS_PER_HALL_TICK } : { turn: POCKET_TURN_TICKS, max: POCKET_MAX_TICKS, perHallTick: POCKET_TICKS_PER_HALL_TICK });

/** One entity of the hall that goes along, under its own id, with the save's form of the components that cross. */
export interface CrossingRow {
  readonly id: EntityId;
  readonly kind: EntityKind;
  readonly components: Readonly<Record<string, unknown>>;
}

export interface PocketSquad {
  readonly name: string;
  readonly members: readonly EntityId[];
}

/** What left the gate, copied once. */
export interface PocketParty {
  /** Entity slots below this one are the hall's; the pocket's own creatures and items begin here. */
  readonly firstSlot: number;
  readonly rows: readonly CrossingRow[];
  readonly squads: readonly PocketSquad[];
  /** Those who stay at the edge and fight only what comes at them. */
  readonly hands: readonly EntityId[];
  /** What a hand came for; one without a work only waits. */
  readonly works?: readonly { readonly id: EntityId; readonly work: PocketWork }[];
  /** The animals that carry, each with its room in units of weight (27 § Loot). They wait at the edge. */
  readonly beasts?: readonly { readonly id: EntityId; readonly carries: number }[];
}

/** A medic binds wounds on the spot, a miner frees all that is in the rock, a handler leads what walks. */
export type PocketWork = 'medic' | 'miner' | 'handler';

/** How the party goes in. */
export type PocketWay = 'storm' | 'sneak';

/** What a party has along to be through the wall of a hold: a powder keg, a burst rune, its axes alone, or ropes to go over it. */
export type PocketMeans = 'powder_keg' | 'burst_rune' | 'axes' | 'ropes';

/** A good lying at the place, as 27 keeps it: a `HeldGood`. */
export interface PocketGood {
  readonly what: string;
  /** An item or creature id. */
  readonly good?: string;
  readonly material?: string;
  readonly count: number;
  /** The spot of the ground it lies on. */
  readonly on: string;
  /** An item's quality. Absent: common. */
  readonly quality?: number;
  /** An `artifact`'s own. */
  readonly art?: KeptArtifact;
  /** The mound of a barrow field that it lies in. */
  readonly grave?: number;
}

/** What raids have changed of a ground for good: the falls dug through (a mound is one), the mounds whose dead lies slain, the traps gone; each by its place in the ground's lists. */
export interface PocketMarks {
  readonly dug?: readonly number[];
  readonly quiet?: readonly number[];
  readonly spent?: readonly number[];
}

/** A holder that is a beast in its den, or one of a people under its captain. */
export type PocketHolder =
  | {
    readonly kind: 'beast'; readonly species: string; readonly asleep: boolean;
    /** It is not there as the party comes: it rises at dusk, or when its mound (`grave`) is opened. */
    readonly rises?: 'dusk' | 'mound';
    readonly grave?: number;
    /** A great beast in its own lair: it does not run from there. */
    readonly great?: true;
  }
  | {
    readonly kind: 'raider'; readonly species: string; readonly role: string; readonly gearTier: number; readonly captain: boolean;
    /** Where it is as the party comes: on watch at a gap, by the fire, or asleep in a tent; at a hold, on the walk of the wall or in the pen. Absent: by the fire. */
    readonly at?: 'gap' | 'fire' | 'bed' | 'walk' | 'pen';
    /** A guard of a trading people at home, in the kit of their caravans' (20). Absent: in 18's. */
    readonly guards?: 'hillfolk' | 'wildwood';
  };

/** Somebody in a cage at the place. */
export interface PocketCaptive {
  /** A creature id: `human` or `dwarf`. */
  readonly species: string;
  /** One of the hall's own, held there since an earlier raid: his id in the hall. */
  readonly who?: EntityId;
}

/** What of the hall's lay at a place before this raid came: stolen, or left there by an earlier one. */
export interface PocketOurs {
  /** The hall's own word for it (27 § The grudge book). */
  readonly key: string;
  readonly what: 'item' | 'artifact' | 'animal' | 'body';
  /** An item or creature id. */
  readonly good: string;
  readonly material?: string;
  readonly quality?: number;
  readonly count: number;
  /** An artifact's or an animal's name; of a body, whose it is. */
  readonly name?: string;
}

export interface PocketInput {
  readonly version: 1;
  /** The fight's own seed; every stream of the pocket comes from it. */
  readonly seed: string;
  /** `rock` is the place's stone, a material id; `volcano`: a pool of magma lies in it; `mounds`: how many there are; `sky`: a lair in the open; `marks`: what earlier raids did there; `people`: whose settlement it is. */
  readonly ground: {
    readonly kind: 'cave' | 'camp' | 'stockade' | 'ruin' | 'mounds' | 'lair' | 'steading' | 'hold'; readonly seed: string; readonly rock?: string; readonly volcano?: boolean;
    readonly mounds?: number; readonly sky?: boolean; readonly marks?: PocketMarks; readonly people?: 'hillfolk' | 'wildwood';
  };
  /** The hall's clock at the first tick on the place: ticks held by wounds and things stay true. */
  readonly startTick: Tick;
  readonly party: PocketParty;
  readonly holders: readonly PocketHolder[];
  /** The morale a people starts with (18 § Morale). Absent: a goblin raid's. */
  readonly morale?: number;
  /** Who is held there. Absent: nobody. */
  readonly captives?: readonly PocketCaptive[];
  /** The party turns for home when this many of it are down or dead; 0: never. */
  readonly turnBack: number;
  /** Absent: a storm. */
  readonly way?: PocketWay;
  /** At a hold: how they are through its wall. Absent: with their axes. */
  readonly means?: PocketMeans;
  /** What to take first, in order: an item, creature, material or material class id, or `captive`. */
  readonly first?: readonly string[];
  /** What lies there. Absent: nothing. */
  readonly goods?: readonly PocketGood[];
  /** Empty cages brought along, one for each beast to be taken alive. */
  readonly cages?: number;
  /** What of the hall's lies there. Absent: nothing. */
  readonly ours?: readonly PocketOurs[];
}

/** `slipped_out`: a sneak that left with holders still there; `empty`: there was nobody and nothing. */
export type PocketOutcome = 'won' | 'slipped_out' | 'turned_back' | 'lost' | 'empty';

/** Why one of the party was left behind: nobody free to carry it, the foe stood over it, or the hours were up. */
export type LeftWhy = 'no_arms' | 'beset' | 'time';

/** What became of one of the party. */
export interface PocketFate {
  readonly id: EntityId;
  /** `left`: alive on ground that beasts hold; `taken`: alive in the hands of the people who hold it. */
  readonly end: 'home' | 'left' | 'taken' | 'dead';
  /** It was down at some time. */
  readonly down: boolean;
  /** Who carried it out. */
  readonly carriedBy?: EntityId;
  /** A medic bound its wounds on the spot. */
  readonly bound?: boolean;
  /** How many of the holders it felled. */
  readonly felled: number;
  readonly why?: LeftWhy;
}

/** Something that comes home, made anew there: `count` of one good. */
export interface PocketTaking {
  /** `item`, or `animal` for one alive. */
  readonly what: string;
  readonly good: string;
  readonly material?: string;
  readonly count: number;
  /** An item's quality. Absent: common. */
  readonly quality?: number;
  /** The stone set in a wand, a material id. */
  readonly stone?: string;
  /** An `artifact`'s own. */
  readonly art?: KeptArtifact;
  /** The mound it was taken out of. */
  readonly grave?: number;
}

export interface PocketMoment {
  /** Ticks since the party went in. */
  readonly at: number;
  /**
   * `in`: they go in (`n` of them); `woke`: a holder woke, by whom it heard and `how`, or absent the one nearest to it; `all_up`: all
   * of them are up; `seen`: a sneak is found out; `down`: one falls, `by` who hit it last; `lifted`: a comrade is taken up; `bound`: a medic bound one; `took`: `n` of a good are taken; `held`: no holder stands.
   * Of a people: `dozes`: one on watch sleeps at his post; `alarm`: one of them sees the party (`by`) and calls the others; `taken`: `who` of the
   * party is bound and dragged off; `freed`: he is let out again, or a captive of theirs is (`what`, and `who` if he is the hall's own).
   * Of old halls, mounds and lairs: `trap`: `who` springs one (`what`: the building type); `trap_seen`: `who` sees one in time and breaks it; `dug`: they are through a fall
   * of stone, `n` of them at it (`what`: `vault`, `room` or `mound`); `rose`: `n` of the dead (`what`) are up; `laid`: the sunrise lays them down again; `ran`: found out, they run with what they hold.
   * Of a hold: `keg_up`: `who` takes up the keg that `by` fell with; `gate`: the gate is down, by whose work, `n` of the holders under it (`what`: the {@link PocketMeans}); `over`: they are over the
   * wall by their ropes, `who` the first; `walk`: no archer is left on the walk, `who` the last to strike one down; `pen`: the trollkin are let out; `postern`: the first of the holders runs by the little door.
   * `at_home`: a great beast (`what`) does what it does only on its own ground, for the first time, and `n` of the party feel it.
   */
  readonly kind:
    | 'in' | 'woke' | 'all_up' | 'seen' | 'first_blood' | 'down' | 'died' | 'holder_died' | 'broke' | 'held'
    | 'took' | 'bound' | 'lifted' | 'turned' | 'away' | 'dozes' | 'alarm' | 'taken' | 'freed'
    | 'trap' | 'trap_seen' | 'dug' | 'rose' | 'laid' | 'ran'
    | 'keg_up' | 'gate' | 'over' | 'walk' | 'pen' | 'postern' | 'at_home';
  readonly who?: EntityId;
  readonly by?: EntityId;
  /** The tile, of a moment that is the place's more than anybody's: the gate as it goes up. */
  readonly where?: TileIndex;
  /** A good's item or creature id, or the species of the holder in it. */
  readonly what?: string;
  readonly material?: string;
  readonly n?: number;
  /** `took`: it was the hall's (`PocketInput.ours`), by its place in that list. */
  readonly ours?: number;
  /** `woke`: what it heard, metal, a step or the noise of the fight. */
  readonly how?: 'mail' | 'step' | 'noise';
}

/** The end of a fight, sealed. */
export interface PocketResult {
  readonly outcome: PocketOutcome;
  readonly ticks: number;
  /** Party members by what became of them; each is in exactly one list. */
  readonly home: readonly EntityId[];
  readonly left: readonly { readonly id: EntityId; readonly tile: TileIndex }[];
  /** Those a people kept: each as he is now (what the fight changed of him), and the cage he is in. What he has on lies there too, in `things`. */
  readonly taken: readonly { readonly id: EntityId; readonly tile: TileIndex; readonly row: CrossingRow }[];
  /** Captives of the place who came away with the party. */
  readonly freed: readonly PocketCaptive[];
  readonly dead: readonly { readonly id: EntityId; readonly cause: string; readonly tile: TileIndex }[];
  readonly holders: { readonly came: number; readonly dead: number; readonly fled: number; readonly down: number; readonly standing: number;
    /** Those who never rose: the dead of a mound nobody opened, or of a hall the party had left by dusk. Absent: none. */
    readonly waiting?: number };
  /** The way in, and whether any holder knew of them: a storm is always seen. */
  readonly way: PocketWay;
  readonly seen: boolean;
  /** One line for each of the party, in id order. */
  readonly fates: readonly PocketFate[];
  /** What was taken, by good, in the order it was first taken. The hall's own things that come home are in `back`. */
  readonly takings: readonly PocketTaking[];
  /** What was brought away of `PocketInput.ours`, by its key: all of it, or `count` of it. Absent where nothing of ours lay there. */
  readonly ours?: readonly { readonly key: string; readonly count: number }[];
  /** `goods` as they are left, each at its own place in the list; a count of 0 is all taken. */
  readonly remains: readonly PocketGood[];
  /** What the ground is like from now on. Absent: as it was made. */
  readonly marks?: PocketMarks;
  /** Holders dead, by species. */
  readonly slain: readonly { readonly species: string; readonly n: number }[];
  /** The dead whose bodies come home. */
  readonly bodies: readonly EntityId[];
  readonly moments: readonly PocketMoment[];
  /** The tick a tale ends on: most of those who come home are out under the sky together, on their way. Absent when nobody did. */
  readonly going?: number;
  /**
   * Who and what comes home, the animals too, as they are now; what a dead one brought home had on is his still (`carriedBy`). A row with an id of the hall (below `firstSlot`) says how that
   * very entity has changed; any other is a thing picked up there, new to the hall. An animal that is not here did not come home.
   */
  readonly back: readonly CrossingRow[];
  /** The hall's things that did not come home: where each lies, or -1 when it is used up. With `back`, every thing that went is named once. */
  readonly things: readonly { readonly id: EntityId; readonly tile: TileIndex }[];
  readonly digest: string;
}
