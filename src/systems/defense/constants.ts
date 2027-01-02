/** `02-systems/19-defense-and-traps.md` § Tuning constants. */
export const STONE_FALL_DAMAGE = 40;
export const TRAP_SKILL = 5;
export const TRAP_JAM_PERMILLE = 50;
export const CAGE_MAX_SIZE = 150;
export { WADE_LARGE_SIZE } from '@core/path-constants';
export const RETREAT_SEARCH_LIMIT = 3000;
export const ALERT_LOCK_GRACE_TICKS = 400;
/** 19 § Hearth alert retreat: a door closes after 20 ticks without an outside adjacent fortress creature. */
export const ALERT_OUTSIDE_CLEAR_TICKS = 20;
/** 19 § Hearth alert retreat, *A foe at the door*: the steps within which a foe on his feet makes a door stop waiting. */
export const ALERT_GIVE_UP_STEPS = 5;
/** The same: the steps within which a foe on his feet keeps the alert's doors shut to a wounded soldier (16 § Squads, brought in). */
export const ALERT_FOE_STEPS = 10;
/** 19 § Hearth alert retreat, the line of fire: ticks between two looks at what the hostile shooters can shoot into. */
export const FIRE_LINE_REFRESH_TICKS = 10;
/**
 * 19 § Hearth alert retreat, the line of fire: the most hostile shooters that may shoot into a fallen dwarf's tile
 * while a civilian goes in to carry it out; under more the tile is under heavy fire and the rescue waits.
 */
export const RESCUE_MAX_SHOOTERS = 1;
