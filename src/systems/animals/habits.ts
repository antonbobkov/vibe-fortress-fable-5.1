/**
 * What an animal does that no other does: `02-systems/08-animals-and-domestication.md` § Habits and
 * `03-content/habits.md`. A habit is a row of general hooks and their parameters; a species names one
 * in its `habit` column. No hook asks which species it is looking at.
 */

import type { Registry } from '@core/registry';

export type HabitHook = 'forage' | 'signal' | 'infest' | 'attack_trait' | 'herd_response' | 'quarry_order' | 'works_terrain' | 'passage';
export type ForageTarget = 'loose_food' | 'shiny' | 'meat' | 'body' | 'refuse' | 'metal_bar' | 'metal_door' | 'fish' | 'smell' | 'food' | 'goods';
export type ForageAct = 'eat' | 'nest' | 'carry_off' | 'strip' | 'pilfer';
export type Quarry = 'dwarves' | 'tame' | 'game';
export type SeasonWord = 'spring' | 'summer' | 'autumn' | 'winter';

/** `habits.md` § Creature habits, the parameters: every one a hook may read. */
export interface HabitParams {
  readonly target?: readonly ForageTarget[];
  readonly act?: ForageAct;
  readonly work?: number;
  readonly rest?: number;
  readonly shy?: number;
  readonly worth?: number;
  readonly trinket?: number;
  readonly metals?: readonly string[];
  readonly keeps?: number;
  /** `nest`: the things in its nest at which it takes no more. */
  readonly fill?: number;
  readonly drawnBy?: number;
  readonly drawnTimes?: number;
  readonly stock?: 'loose_food';
  readonly perHead?: number;
  readonly max?: number;
  readonly trigger?: 'hidden' | 'war_party';
  readonly radius?: number;
  readonly days?: number;
  readonly tells?: readonly ('wild' | 'tame' | 'caged')[];
  readonly strangers?: boolean;
  readonly ground?: number;
  readonly reach?: number;
  readonly water?: 'brook' | 'any';
  readonly peril?: number;
  readonly brings?: boolean;
  readonly scatters?: number;
  readonly startles?: readonly ('struck' | 'blast' | 'foe')[];
  readonly response?: 'run' | 'ring';
  readonly run?: number;
  readonly trample?: number;
  readonly holds?: number;
  readonly order?: readonly Quarry[];
  readonly every?: number;
  readonly fells?: number;
  readonly most?: number;
  readonly seasons?: readonly SeasonWord[];
  readonly crossing?: number;
  readonly follower?: string;
}

interface HabitRow {
  readonly id: string;
  readonly hooks: readonly HabitHook[];
  readonly params: HabitParams;
  readonly line: string;
  readonly own?: readonly { readonly species: string; readonly params: HabitParams; readonly line: string }[];
}

/** A species' habit: the row's hooks, with the species' own parameters over the row's, and its line. */
export interface Habit {
  readonly id: string;
  readonly hooks: readonly HabitHook[];
  readonly params: HabitParams;
  readonly line: string;
}

/** The habit a species row names, or undefined. */
export function habitOf(registry: Registry, species: { readonly id: string; readonly habit?: string }): Habit | undefined {
  if (species.habit === undefined || !registry.hasTable('creatureHabits')) return undefined;
  const row = registry.table<HabitRow>('creatureHabits').byId(species.habit);
  if (row === undefined) return undefined;
  const own = row.own?.find((o) => o.species === species.id);
  return { id: row.id, hooks: row.hooks, params: { ...row.params, ...own?.params }, line: own?.line ?? row.line };
}
