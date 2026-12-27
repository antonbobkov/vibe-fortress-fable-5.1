/**
 * Health system tuning constants: `02-systems/17-health-and-medicine.md` § Tuning constants.
 */

export const HEALTH_CADENCE = 5;
export const HEALTH_PHASE = 2;

/** 17's row; the body is made in core (`bodyFor`), which holds the value (T-1416). */
export { BLOOD_PER_SIZE } from '@core/spawn';
export const LIGHT_MAX = 0.2;
export const SERIOUS_MAX = 0.5;
export const HEAL_BASE_TICKS = 6000;
export const BLOOD_REGEN_PER_TICK = 1;
/** Ticks after which a light wound stops bleeding by itself. */
export const CLOT_TICKS = 150;
export const PAIN_UNCONSCIOUS = 80;
export const BLOOD_UNCONSCIOUS_PERCENT = 40;
export const BLOOD_DEATH_PERCENT = 20;
/** Ticks between two health ticks, at each of which a wound bleeds (§ Bleeding). */
export const HEALTH_TICKS = 5;
export const UNTREATED_FRACTURE_PERCENT = 25;
export const SUTURED_HEAL_PERCENT = 150;
export const INFECTION_PERMILLE = 100;
export const INFECTION_DEATH_PERMILLE = 50;
export const INFECTION_CURE_DAYS = 2;
/** § Infection: days after which the body has beaten an infection that nobody cleaned. */
export const INFECTION_BEATEN_DAYS = 14;
export const DROWN_DAMAGE = 8;
export const FALL_DAMAGE_PER_LEVEL_SQ = 6;
/** The damage of one hour's heat stroke or frostbite on a limb (§ Wound creation, Heat and cold). */
export const TEMPERATURE_INJURY_DAMAGE = 5;
/** Hours in a row outdoors in the cold before frostbite wounds a dwarf that is up and busy (§ Wound creation, Heat and cold). */
export const COLD_GRACE_HOURS = 16;
export const STARVE_PERCENT = 8;
/** § Permanent injuries: the share of its maximum blood a creature loses for a badly healed torso. */
export const BADLY_HEALED_TORSO_BLOOD_PERCENT = 10;
/** A lightning strike's burn to head and to torso, in percent of each part's hit points (§ Wound creation). */
export const LIGHTNING_BURN_PERCENT = 60;
export const PRODUCTIVITY_FLOOR = 30;
export const TREAT_TICKS = 200;
/** T-576: the work of `stop_bleeding`, first aid: a bandage is put on in an hour, not in the four of a suture. */
export const BANDAGE_TICKS = 50;
/** § Patients and hospitals, *The carry*: how far from a hostile shooter's line of fire a carrier lays a bleeding patient down for its bandage. */
export const LAY_DOWN_CLEAR_TILES = 8;
/** § Patients and hospitals (T-1603): a patient on its way home, on its feet or in a carrier's arms, waits for a medic who is this near with the bandage in hand (*unmeasured*). */
export const MEET_MEDIC_TILES = 10;
/** § Patients and hospitals, *Halfway* (T-1815): a dwarf that bleeds sets out for home when his bandage is farther off than this, by 11's estimated distance. */
export const MEET_HALFWAY_TILES = 12;
/** 17 § Patients and hospitals, Bandages first (T-1556): a bandage more than this many tiles farther from a dwarf that bleeds until it is bandaged gives way to a cloth (unmeasured). */
export const DRESSING_FARTHER_TILES = 10;
/** T-1547: with this many foes of a party by a patient nobody sets out to it (unmeasured). */
export const CARE_PARTY_MIN = 3;
export const TREAT_FAIL_PERMILLE = 200;
export const DIAGNOSE_XP = 20;
export const PAIN_DISCHARGE = 30;

export const HOSPITAL_SUPPLY_MAX = 999;
/** 17 § Player-facing behavior: a hospital bed for this many living dwarves; fewer, and the Beds line is in the alert colour. */
export const HOSPITAL_BEDS_PER = 10;
/** 17 § Player-facing behavior: the living dwarves from which the hospital's standing alert holds, if no wound has come first. */
export const HOSPITAL_ALERT_DWARVES = 30;

export const HOSPITAL_DEFAULT_SUPPLIES: Readonly<Record<string, number>> = Object.freeze({
  cloth: 10,
  bandages: 0,
  thread: 5,
  splints: 4,
  crutches: 2,
  brightleaf: 6,
  buckets: 2,
  honey: 0,
  soap: 0,
  salve: 0,
});

/** The treatments that take a dressing: a bandage, else a cloth (17 § Patients and hospitals, Bandages first). */
export const DRESSING_TREATMENTS: readonly string[] = ['stop_bleeding', 'dress_burn', 'bandage_animal'];
