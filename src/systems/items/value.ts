/**
 * Item value: `02-systems/13-items-and-storage.md` § Value.
 *
 * ```
 * value(item) = materialValue × type.valueMultiplier × qualityMultiplier × count × ageFactor
 * ```
 *
 * "integer marks, where `qualityMultiplier` is 12's tier table (0.5 … 5.0), a craft's own column
 * (0.5 … 6.0), and 1.0 for non-quality items". The multiplier is content `Fixed` (thousandths) and the
 * quality factor permille, so the product is exact before the one final truncation to whole marks.
 */

import { AGED_VALUE_PERCENT, CRAFT_CATEGORY, CRAFT_QUALITY_VALUE_PERMILLE, QUALITY_VALUE_PERMILLE, VINTAGE_VALUE_PERCENT, WEIGHT_UNITS_HEAVY, WEIGHT_UNITS_LIGHT, WEIGHT_UNITS_MEDIUM } from './constants';

/**
 * 12's value multiplier of a quality tier, in permille: a craft's own column when `craft`, else the
 * shared one; 1000 for an item type that bears no quality.
 */
export function qualityPermille(quality: number, qualityBearing: boolean, craft = false): number {
  if (!qualityBearing) return 1000;
  return (craft ? CRAFT_QUALITY_VALUE_PERMILLE : QUALITY_VALUE_PERMILLE)[quality] ?? 1000;
}

/** 13 § Value: whether a type of this category is a craft (`craft/*`), whose quality has its own multipliers. */
export function isCraftCategory(category: string): boolean {
  return category === CRAFT_CATEGORY || category.startsWith(`${CRAFT_CATEGORY}/`);
}

/**
 * `value(item)` in whole marks. `multFixed` is the type's `mult` in thousandths (content `Fixed`);
 * `craft` takes the craft column of 12's quality table.
 */
export function itemValue(materialValue: number, multFixed: number, quality: number, qualityBearing: boolean, count: number, age = 0, craft = false): number {
  const q = qualityPermille(quality, qualityBearing, craft);
  if (age > 0) return Math.floor((materialValue * multFixed * q * count * agePercent(age)) / 100_000_000);
  return Math.floor((materialValue * multFixed * q * count) / 1_000_000);
}

/**
 * 13 § Value, an artifact: its ordinary value × (4 + trait points) / 2, truncated once, and never
 * under `floor`. What it is made of, its quality and nothing else is in the ordinary value.
 */
export function artifactValue(materialValue: number, multFixed: number, quality: number, qualityBearing: boolean, traitPoints: number, floor = 0): number {
  return Math.max(floor, Math.floor((materialValue * multFixed * qualityPermille(quality, qualityBearing) * (4 + traitPoints)) / 2_000_000));
}

/** 13 § Value, an artifact with `value_per_kill_percent`: `percent` more for each foe killed with it, at most `cap`. */
export function storiedValue(value: number, percent: number, cap: number, kills: number): number {
  return Math.floor((value * (100 + Math.min(cap, percent * kills))) / 100);
}

/** 13 § Aging in a cellar: an aged item is worth `AGED_VALUE_PERCENT`, a vintage one `VINTAGE_VALUE_PERCENT`. */
export function agePercent(age: number): number {
  return age >= 2 ? VINTAGE_VALUE_PERCENT : age === 1 ? AGED_VALUE_PERCENT : 100;
}

/** 13 § Portable value: the carry weight of one unit of a type of weight class `weight`. */
export function weightUnits(weight: string): number {
  return weight === 'heavy' ? WEIGHT_UNITS_HEAVY : weight === 'medium' ? WEIGHT_UNITS_MEDIUM : WEIGHT_UNITS_LIGHT;
}

/**
 * 13 § Portable value: an item's value weighted by its value per unit of carry weight, up to `cap`
 * marks a unit: `value × min(1, value / (cap × weight))`. An item worth `cap` a unit of weight or
 * more counts in full; a block of stone or a log counts almost nothing.
 */
export function portableValue(value: number, weight: number, cap: number): number {
  if (weight <= 0 || value >= cap * weight) return value;
  return (value * value) / (cap * weight);
}
