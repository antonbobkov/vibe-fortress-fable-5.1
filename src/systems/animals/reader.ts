/**
 * `readers.of('08')`: `02-systems/08-animals-and-domestication.md` § Interfaces › Reader. Records
 * and arrays returned are fresh copies; entity references are ids.
 */

import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BestiaryRow } from './bestiary';
import type { SpeciesRow } from './facts';
import type { Habit } from './habits';
import type { PastureRest, PastureRoom } from './pastures';

export interface AnimalsReader {
  isWild(id: EntityId): boolean;
  isTame(id: EntityId): boolean;
  /** The `Wild.state` of a wild animal, or `''`. */
  state(id: EntityId): string;
  /** Tame animals, ascending id. */
  tameList(): EntityId[];
  /** Wild animals, ascending id. */
  wildList(): EntityId[];
  /** The animals of a species; `wild` omitted means both. */
  bySpecies(species: number | string, wild?: boolean): EntityId[];
  pastureOf(id: EntityId): EntityId;
  condition(id: EntityId): number;
  assignedTo(id: EntityId): EntityId;
  /** Whether a wild animal is running from a fight hurt, its blood below the species' flee percent (§ Player-facing behavior). */
  drivenOff(id: EntityId): boolean;
  /** Whether a wild animal's blow at the target does `QUIET_REGION_HARM_PERCENT` of its harm (§ Wild behavior, *Loses its nerve*). */
  holdsBack(id: EntityId, target: EntityId): boolean;
  /** Whether the animal currently treats the fortress as a threat (16 reads it for hostility). */
  threatTo(id: EntityId): boolean;
  def(species: number | string): SpeciesRow | undefined;
  /** The live cap of a wild species in this region (`creatures.md` and the region traits). */
  capOf(species: number | string): number;
  /** The player's breeding cap for a species (`BREEDING_CAP_DEFAULT` until set). */
  breedingCap(species: number | string): number;
  /** `08` § Breeding: what every pasture feeds, the fortress's tame grazers and the pregnant ones among them. */
  pastureRoom(): PastureRoom;
  /** `08` § Pastures and feeding, *Resting*: a pasture's grass, its rest mark and whether it is under it. */
  pastureRest(zoneId: EntityId): PastureRest;
  /** Nest box buildings, ascending id. */
  nestBoxes(): EntityId[];
  /** Built hives, ascending id (`08` § Hives). */
  hives(): EntityId[];
  /** The flower tiles within `HIVE_FLOWER_RADIUS` of a hive on its level (0 for no hive). */
  hiveFlowers(id: EntityId): number;
  /** The combs lying in a hive. */
  hiveCombs(id: EntityId): number;
  /** Whether a species is told as a danger: a surface species that attacks dwarves, by itself or on its ground (§ Registrations). */
  isDangerous(species: number | string): boolean;
  /** Whether a dangerous species comes for dwarves by itself, not only for whoever walks onto its ground. */
  huntsDwarves(species: number | string): boolean;
  /** The species' habit (`habits.md`), with its own way of it; undefined for none (`08` § Habits). */
  habit(species: number | string): Habit | undefined;
  /** `08` § Habits, `nest`: each nest tree with how many things lie in it, from the first brought there until the tree is felled. */
  nests(): ReadonlyMap<TileIndex, number>;
  /** `08` § Habits, works_terrain: each tile of the beavers' dams, the wall on the bed and the floor on it, with whether it is part of a row from bank to bank. */
  dams(): ReadonlyMap<TileIndex, boolean>;
  /** `08` § Bestiary: every species of the region and of each breached cavern, and any other that has been seen, with what the hall has learned of it. */
  bestiary(): BestiaryRow[];
  /** `08` § Habits, `signal`: whether the heralds have told the hall of a war party that is still to come after `now`. */
  heralded(now: Tick): boolean;
  /** `08` § Vermin: it lives on what the hall leaves about. */
  isVermin(species: number | string): boolean;
  /** The vermin living in the hall now. */
  verminCount(): number;
  /** The units of food indoors in no container and on no table, which vermin live on. */
  looseFood(): number;
}
