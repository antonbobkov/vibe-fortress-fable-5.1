/**
 * Combat system tuning constants.
 * `02-systems/16-combat.md` § Tuning constants.
 */

import { TICKS_PER_HOUR } from '@core/constants';

export const COMBAT_CADENCE = 1;
export const COMBAT_PHASE = 0;

export const PERCEPTION_RADIUS = 14;
export const TARGET_LOSE_TICKS = 200;
export const RANGED_KEEP_DISTANCE = 3;
/** § Bearing an artifact, What it is worth to them: the tiles at which a launcher's shot is reckoned. */
export const SHOT_RECKON_TILES = 6;
export const RANGED_KITE_TRIGGER_DISTANCE = 2;
export const MIN_ATTACK_COOLDOWN = 12; // Ticks
export const BLUNT_THROUGH_PERCENT = 30;
export const FRACTURE_PERCENT = 30; // Of part max hp in one blunt hit
export const PROJECTILE_SPEED = 3;
export const AMMO_BREAK_PERMILLE = 200;
export const FLEE_BLOOD_PERCENT = 50;
/** Shared with 10; defined in 10 (T-1416). */
export { THREAT_RADIUS } from '@systems/dwarves/constants';
export const THREAT_THROTTLE_TICKS = 50;
/** A fight in which no blow by or on a creature has done damage this long is harmless (§ Targeting). */
export const HARMLESS_FIGHT_TICKS = 600;
export const TRAIN_SHIFT_HOURS = 6;
export const SPAR_TICKS = 300;
export const TRAIN_XP = 54;
export const TRAIN_TAPER_LEVEL = 10;
export const SPAR_INJURY_PERMILLE = 20;
export const TRAIN_SHOTS = 5;
/** 16 § Training (T-1408): the chance in 1000 that a practice shot breaks its bolt or arrow. */
export const TRAIN_BREAK_PERMILLE = 50;
export const REEQUIP_CHECK_DAYS = 3;
/** § Equipment, Tools and soldiers: the picks, and the axes, kept from the squads while workers lack one, however little there is to dig or fell (*unmeasured*). */
export const TOOLS_KEPT_MIN = 2;
/** 16 § Equipment, the kit handed in: the most tiles searched for whether a dwarf stands behind the locks. */
export const KIT_LOCKS_NODE_LIMIT = 16384;
export const SOLDIER_AMMO = 25;
/** § Equipment: a launcher with fewer shots than this for its member gives way to one with more (*unmeasured*). */
export const AMMO_SUPPLIED = 5;
export const ARMOR_MIN_SPEED_PERCENT = 60;
export const CREATURE_ATTRIBUTE_DEFAULT = 50;
export const CREATURE_BASE_SKILL = 2;
export const HOSTILE_SKILL_PER_TIER = 2;
/** Percent chance at skill 0 that a shooter fires through an ally on its line (§ Ranged resolution, Held shot). */
export const CARELESS_SHOT_PERCENT = 50;
/** A shot is held for an ally this many tiles or fewer behind its target on the ray, where a miss would fly on into it (§ Held shot). */
export const HELD_SHOT_TILES_PAST = 2;
/**
 * § Held shot, guests (T-1607): how long a shooter waits for a caravan's people alone on its line before one
 * shot at a foe among them goes, in ticks; then it waits again (*unmeasured*).
 */
export const GUEST_HOLD_TICKS = 50;
/**
 * 16 § Ranged resolution, Cover (T-842): a missile shot in through a fortification at a creature
 * standing beside it, from beyond it, hits at this percent of its chance.
 */
export const FORTIFICATION_COVER_PERCENT = 25;
/** The shooting skill from which a shooter is never careless; the chance falls evenly to it. */
export const CARELESS_SAFE_SKILL = 10;

/**
 * Quality multipliers for combat equipment (weapons and armor).
 * `03-content/weapons-and-armor.md` § Armor / Worked examples:
 * poor 0.8, common 1.0, fine 1.1, superior 1.2, exceptional 1.35, masterwork 1.5.
 */
export const QUALITY_COMBAT_MULT: readonly number[] = [0.8, 1.0, 1.1, 1.2, 1.35, 1.5];

/** § Melee resolution, The charge: how far past where its target stood a charger runs on (*unmeasured*). */
export const CHARGE_OVERRUN_TILES = 3;
/** The charge: how long a charger that meets a wall, a shut door or a raised bridge lies stunned (*unmeasured*). */
export const CHARGE_STUN_TICKS = 100;
/** The charge: how long a creature knocked down stays down, as by a blast (03) (*unmeasured*). */
export const CHARGE_KNOCK_TICKS = 50;
/** The charge: ticks from the end of one charge to the next (*unmeasured*). */
export const CHARGE_REST_TICKS = 150;
/** The charge: longer than this on one tile and the run is broken (*unmeasured*). */
export const CHARGE_STOP_TICKS = 30;

/** § Squads, giving ground: the most steps from its post at which a soldier on hold looks for a tile out of the foe's line (*unmeasured*). */
export const COVER_STEPS = 10;
/** Giving ground: a squad goes back once its foe has had no line of fire to its posts for this long (*unmeasured*). */
export const COVER_RETURN_TICKS = 300;
/** § Squads, closing up: the most steps from its post at which a soldier on hold steps up beside a foe who is at one of the squad's posts (*unmeasured*). */
export const CLOSE_UP_STEPS = 4;

/** § Squads, to the rescue: how far from its post, a level counting two, a soldier on hold goes to a foe who attacks one of the hall. */
export const RESCUE_TILES = 12;

/** § Squads, to the rescue: how near its victim a foe is attacking it: a few steps, so that one who runs is still helped. */
export const ATTACKER_TILES = 3;

/** § Melee, the front of a tile: how many of one side strike at arm's length from one tile. */
export const STRIKERS_PER_TILE = 4;

/** § Melee, the front of a tile: the most steps whoever stands behind it goes round to a tile beside his foe with room to strike. */
export const GO_ROUND_STEPS = 8;

/** § Squads, going together: the longest the first within sight of a kill order's creature wait for the others; twice that while one is walking there (*unmeasured*). */
export const MUSTER_WAIT_TICKS = 200;

/** § Squads, gathering first: the longest a party waits at its meeting place for the last of it. */
export const GATHER_WAIT_TICKS = 300;
/** Gathering first: a party sets out with this share of those it waits for there, and at least `GATHER_MIN` of them (all, of fewer). */
export const GATHER_SHARE = 2 / 3;
export const GATHER_MIN = 4;
/** Gathering first: on the way nobody of the party goes farther ahead of its last than this, in steps. */
export const GATHER_LEAD_STEPS = 10;
/** Gathering first: the longest the party goes together after it has set out (*unmeasured*). */
export const GATHER_WALK_TICKS = 24 * TICKS_PER_HOUR;
/** Gathering first: how near the meeting place, on its level, one counts as there. */
export const GATHER_TILES = 5;
/** Gathering first: the longest way to a post or a barracks at which a party meets there (*unmeasured*). */
export const GATHER_STEPS = 48;
/** Gathering first: the most tiles looked over for the first door on the way. */
export const GATHER_DOOR_NODES = 40_000;

/** § Squads, the end of a stair: how near a stair's end a soldier on his way over it is held there (*unmeasured*). */
export const STAIR_END_TILES = 8;
/** The end of a stair: how many levels off on the stair a foe is heard (*unmeasured*). */
export const STAIR_FOE_LEVELS = 6;
/** The end of a stair: how many levels a soldier who is on the stair goes back to a landing (*unmeasured*). */
export const STAIR_BACK_LEVELS = 4;
/** The end of a stair: how many tiles beside it make a landing worth holding (*unmeasured*). */
export const STAIR_LANDING_TILES = 2;
/** The end of a stair: the foes, in percent of those who would hold it, from above which nobody makes a stand there (*unmeasured*). */
export const STAIR_ODDS_PERCENT = 200;
/** The end of a stair: how long the squad waits for foes who do not come off it (*unmeasured*). */
export const STAIR_WAIT_TICKS = 4 * TICKS_PER_HOUR;

/** § Squads, standing by the wounded: how near its wounded a squad stands (*unmeasured*). */
export const STAND_BY_TILES = 2;

/** § Squads, a medic leaves the post (T-1815): how long a bandaging waits for somebody off duty before a soldier goes. */
export const CALLED_FROM_POST_TICKS = 20;

/** § Squads, brought in (T-1948): how many steps from the door, in a straight line, the wounded soldier may be while a foe is in his sight (*unmeasured*). */
export const CARRY_IN_STEPS = 20;
/** § Squads, brought in: the longest way the two of them may have, out to him and in at the door (*unmeasured*). */
export const CARRY_IN_WALK = 40;
/** § Squads, brought in: how often somebody to bring in is looked for. */
export const CARRY_IN_LOOK_TICKS = 20;
/** § Squads, brought in: how long the doors stand open for one at most; then they shut and it is not tried again for him (*unmeasured*). */
export const CARRY_IN_TICKS = 6 * TICKS_PER_HOUR;

/** A creature under a `flee` effect walks to a tile this far from the effect's source (25 § Effects). */
export const FLEE_EFFECT_TILES = 12;
/** `16`: Added to a kit score for each trait point of an artifact the kit look may take. */
export const ARTIFACT_CLAIM_BONUS = 0.5;

/** § Squads, up for a raid: how long nobody has been fought when the soldiers of an active squad rest by turns (*unmeasured*). */
export const RAID_QUIET_TICKS = 6 * TICKS_PER_HOUR;

/** § Squads, up for a raid: the longest an alarm keeps them all up; a watch (10's `WATCH_HOURS`). */
export const RAID_UP_TICKS = 24 * TICKS_PER_HOUR;

/** § Squads, a foe inside the doors: how near him, on his level, something the hall has built stands. */
export const INSIDE_TILES = 8;
/** A foe inside the doors: how often the hall looks. */
export const INSIDE_LOOK_TICKS = 5;
/** How long a foe who has stepped out of the doors counts as inside still (unmeasured). */
export const INSIDE_STAY_TICKS = TICKS_PER_HOUR;
/** A foe inside the doors: how near him, a level counting two, a soldier who sleeps is woken by the noise (*unmeasured*). */
export const NOISE_TILES = 12;
/** § Squads, called back: a soldier leaves the fight who bleeds to death in so long, or less (17's line says it of him then). */
export const CALLED_BACK_TICKS = 8 * TICKS_PER_HOUR;
/** § Squads, called back: a post farther from a soldier than this, a level counting two, calls him away from where he fights (*unmeasured*). */
export const CALLED_POST_TILES = 4;
/** § Squads, one of theirs is fought: how near its station, a level counting two, a foe calls a squad together (*unmeasured*). */
export const STATION_FOE_TILES = 14;

/** § Training: how long a squad set to train has had no barracks when the log says so. */
export const TRAIN_IDLE_HOURS = 3;

/** § Equipment, his own weapon: how many levels better a member is with another kind than with the squad's to keep to it (*unmeasured*). */
export const OWN_WEAPON_LEVELS = 3;

/** § Squads, to a comrade: how far off, a level counting two, an active squad sets out for one of the hall who is fought (*unmeasured*). */
export const COMRADE_TILES = 30;
/** § Squads, to a comrade: how many tiles of walk a soldier leaves the drill for one of the hall who is fought (T-1784; *unmeasured*). */
export const DRILL_COMRADE_TILES = 16;
/** § Squads, one that lies senseless: how far off, a level counting two, a soldier goes to end a foe who lies there (*unmeasured*). */
export const FINISH_TILES = 60;
/** § Squads, to a comrade: under the Hearth alert, how many steps under roofs he may be away (T-1858). */
export const HEARTH_COMRADE_STEPS = 60;

/** § Squads, to a comrade: the foes, in percent of those who would fight them, from above which nobody sets out. */
export const COMRADE_ODDS_PERCENT = 150;

/** § Squads, to a comrade: a foe of this size counts one against the odds, a larger one more. */
export const COMRADE_FOE_SIZE = 60;

/** § Squads, a beast at one of ours: the longest way from the post, and from a member, to the one who is attacked (*unmeasured*). */
export const BEAST_WAY_STEPS = 45;
/** § Squads, a beast at one of ours: the fewest a squad sends by itself: lone watchmen would come to the beast one by one. */
export const BEAST_SQUAD_MIN = 2;
/** § Squads, a beast at one of ours: how far from the post, a level counting two, a squad follows the beast (*unmeasured*). */
export const BEAST_LEASH_TILES = 45;
/** § Squads, a beast at one of ours: how long a squad is out for it at most (*unmeasured*). */
export const BEAST_AID_TICKS = 18 * TICKS_PER_HOUR;
/** § Squads, a beast at one of ours: how long none of the squad can come at the beast, in the water, when it goes home (*unmeasured*). */
export const BEAST_OUT_TICKS = TICKS_PER_HOUR;
/** § Squads, a beast at one of ours: how long a squad that gave up on a beast, or was called off, does not go for it by itself (*unmeasured*). */
export const BEAST_REST_TICKS = 12 * TICKS_PER_HOUR;

/** § Squads, to a comrade: who is at most so much farther off than one of those who go counts as being with him (*unmeasured*). */
export const COMRADE_LEASH_TILES = 4;
