/** T-1879, on the branch t-traps-arms only: the switches of its arms. All off: the game as it is. */
import type { TileIndex } from './types';
export interface T1879 { noTraps?: boolean; first?: boolean; sees?: boolean; waits?: boolean; nerve?: boolean }
export const t1879 = (): T1879 => (globalThis as { T1879?: T1879 }).T1879 ?? {};
/** `waits`: how far off a trapped ambush goes. */
export const WAITS_OFF = 15;
export interface OffParty { t1879Off?: TileIndex }
export interface TrapHurt { t1879Hurt?: boolean }
