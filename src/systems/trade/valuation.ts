import type { Registry } from '@core/registry';
import type { Civ } from '@core/types';
import { GIFT_REPUTATION_CAP, GIFT_REPUTATION_VALUE, MARGIN_BASE, MARGIN_MIN, MARGIN_PER_SKILL, MARGIN_REP_DIVISOR, MEALS_FULL_PRICE, MEALS_REST_PERCENT, MERCHANT_MARKUP, TRADE_REPUTATION_BIG, TRADE_REPUTATION_BIG_DELTA, TRADE_REPUTATION_CAP, TRADE_REPUTATION_SHARE, TRAINED_VALUE_PERCENT, YOUNG_VALUE_PERCENT } from './constants';

interface Preference { civ: Civ; key: string; percent: number }

/** The percents already read off a registry's preference rows, by what they were asked for: a caravan's stacks and a full depot ask the same few hundreds of times a frame. */
const percents = new WeakMap<Registry, Map<string, number>>();

/** What a civilization pays for a kind of good, in percent of its value: the authored preference rows, with the W4 specificity order. */
export function preferencePercent(registry: Registry, civ: Civ, category: string, material: string, materialClass: string, caged = false): number {
  let known = percents.get(registry);
  if (known === undefined) percents.set(registry, known = new Map());
  const key = `${civ}|${category}|${material}|${materialClass}|${caged ? 1 : 0}`;
  let percent = known.get(key);
  if (percent === undefined) known.set(key, percent = readPercent(registry, civ, category, material, materialClass, caged));
  return percent;
}

function readPercent(registry: Registry, civ: Civ, category: string, material: string, materialClass: string, caged: boolean): number {
  const rows = registry.derived<readonly Preference[]>('preferences').filter((row) => row.civ === civ);
  const exact = (key: string): number | undefined => rows.find((row) => row.key === key)?.percent;
  if (material === 'deepsilver') return exact('bar deepsilver, deepsilver items') ?? 100;
  if (caged) return exact('creatures (caged)') ?? 100;
  // A `<group>/* of <material>` row (the Mountainhome's carved fossils) is the most specific of all.
  const byGroupAndMaterial = exact(`${category.split('/')[0]}/* of ${material}`);
  if (byGroupAndMaterial !== undefined) return byGroupAndMaterial;
  // `caravan-goods.md` § Preferences: "A `material <id>` row applies to every item of that
  // material, before the category and class rows".
  const byMaterial = exact(`material ${material}`);
  if (byMaterial !== undefined) return byMaterial;
  // A `material class <class>` row (the Wildwood's bone) comes next, before the category rows.
  const byClass = exact(`material class ${materialClass}`);
  if (byClass !== undefined) return byClass;
  if (materialClass === 'wood' && civ === 'wildwood') return exact('any item with material class wood') ?? 100;
  for (const row of rows) {
    if (row.key === category || row.key.split(', ').includes(category)) return row.percent;
  }
  for (const row of rows) {
    if (row.key === `${category.split('/')[0]}/*`) return row.percent;
    if (row.key.split(', ').some((key) => key === `${category.split('/')[0]}/* (${materialClass})` || (key === `${category.split('/')[0]}/*` && row.key.includes(`(${materialClass})`)))) return row.percent;
  }
  if (materialClass === 'wood') return exact('any item with material class wood') ?? 100;
  return exact('default') ?? 100;
}

/**
 * The material class 20 judges an item by. For the Wildwood a channel (a weapon row with a launcher
 * and no ammunition: 25's wand or staff) is a wooden item whatever its shoe, as a wand's wood already
 * is: they take offence at it and pay little for it.
 */
export function tradeClass(registry: Registry, civ: Civ, itemType: number, materialClass: string): string {
  if (civ !== 'wildwood' || materialClass === 'wood') return materialClass;
  const typeId = registry.table<{ id: string }>('items').byIndex(itemType)?.id;
  const row = typeId === undefined ? undefined : registry.table<{ id: string; launcher?: { ammo?: string } }>('weapons').byId(typeId);
  return row?.launcher !== undefined && row.launcher.ammo === undefined ? 'wood' : materialClass;
}

/**
 * 20 § Meals: what a caravan takes off the valuation of an offer's meals, `taken` of which it has from us
 * already this visit: the first `MEALS_FULL_PRICE` are paid in full, the dearest of the offer first, the rest at
 * `MEALS_REST_PERCENT`.
 */
export function mealsTired(meals: readonly { readonly unit: number; readonly count: number }[], taken: number): number {
  let full = Math.max(0, MEALS_FULL_PRICE - taken);
  let off = 0;
  for (const { unit, count } of [...meals].sort((a, b) => b.unit - a.unit)) {
    const paid = Math.min(full, count);
    full -= paid;
    off += unit * (count - paid) * (100 - MEALS_REST_PERCENT) / 100;
  }
  return off;
}

export function marginPercent(skill: number, reputation: number): number {
  return Math.max(MARGIN_MIN, MARGIN_BASE - skill * MARGIN_PER_SKILL - reputation / MARGIN_REP_DIVISOR);
}

export function merchantPrice(value: number): number { return value * MERCHANT_MARKUP / 100; }

export function requiredValue(receivedPrice: number, margin: number): number {
  return Math.ceil(receivedPrice * (100 + margin) / 100);
}

/**
 * The reputation all the trades of one visit give together (20 § Reputation effects): by the share
 * of what the caravan brought that the fortress took, `TRADE_REPUTATION_CAP` at `TRADE_REPUTATION_SHARE`
 * percent of it, and never less than 1, or 2 over `TRADE_REPUTATION_BIG`.
 */
export function tradeReputation(taken: number, brought: number): number {
  const byShare = Math.round(TRADE_REPUTATION_CAP * taken * 100 / (Math.max(1, brought) * TRADE_REPUTATION_SHARE));
  return Math.max(taken > TRADE_REPUTATION_BIG ? TRADE_REPUTATION_BIG_DELTA : 1, Math.min(TRADE_REPUTATION_CAP, byShare));
}

export function giftReputation(value: number, alreadyGifted: number): number {
  return Math.max(0, Math.min(GIFT_REPUTATION_CAP - alreadyGifted, Math.ceil(value / GIFT_REPUTATION_VALUE)));
}

/** § Valuation: what an animal's species is worth in this one: one trained for war or the hunt more, one not yet grown less. */
export function beastValue(value: number, tame: { readonly trained: string; readonly juvenileUntil: number } | undefined, tick: number): number {
  if (tame === undefined) return value;
  const grown = tame.juvenileUntil > tick ? YOUNG_VALUE_PERCENT : 100;
  return value * (tame.trained === 'none' ? 100 : TRAINED_VALUE_PERCENT) * grown / 10000;
}
