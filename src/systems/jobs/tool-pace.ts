/**
 * T-828, `02-systems/11-jobs-and-labor.md` § Job steps: a pick or an axe works at its metal's pace,
 * the `toolMult` of `03-content/minerals-and-metals.md` § Metals, in thousandths (iron 1000). A
 * job that needs a pick or an axe adds its work at that pace; one of a material with no metal row
 * (none is made today) works at iron's.
 */

import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { itemEffect } from '@systems/items/item-effects';
import type { EntityGet } from '@systems/magic/enchant';
import type { Tool } from './state';

/** The tools whose metal sets how fast they work. */
export const PACED_TOOLS: ReadonlySet<Tool> = new Set<Tool>(['pick', 'axe']);

/** The pace of iron, the documented work times. */
export const IRON_TOOL_PERMILLE = 1000;

/** A tool of this material works at this pace, in thousandths of the documented one. */
export function toolPermilleOf(registry: Registry, material: number): number {
  const row = registry.table<{ id: string }>('materials').byIndex(material);
  if (row === undefined) return IRON_TOOL_PERMILLE;
  const metals = registry.table<{ id: string; toolMult?: number }>('metals');
  return metals.has(row.id) ? (metals.byId(row.id)?.toolMult ?? IRON_TOOL_PERMILLE) : IRON_TOOL_PERMILLE;
}

/** The pace of this very tool, in thousandths: its metal's, and an artifact's `tool_percent` on top (25 § Enchantments in combat). */
export function toolPaceOf(entities: EntityGet, registry: Registry, itemId: EntityId, material: number): number {
  const pace = toolPermilleOf(registry, material);
  const percent = itemEffect(entities, registry, itemId, 'tool_percent');
  return percent === 0 ? pace : Math.floor((pace * (100 + percent)) / 100);
}
