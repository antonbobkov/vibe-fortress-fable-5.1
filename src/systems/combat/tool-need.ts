/**
 * 16 § Equipment, *Tools and soldiers*: how many free picks and axes stay in store for who digs and fells. The squads'
 * look at kit and the Military panel read the same count, so that the panel says what the look will do.
 */

import { C } from '@core/components';
import type { Registry } from '@core/registry';
import type { ReaderSetLike } from '@core/system';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { TOOLS_KEPT_MIN } from './constants';

/** The tool of each kind that a worker holds himself, by its item category, and the labor it is for. */
const TOOLS: Readonly<Record<string, { readonly tool: 'pick' | 'axe'; readonly labor: string }>> = {
  'tool/pick': { tool: 'pick', labor: 'mining' },
  'tool/axe': { tool: 'axe', labor: 'woodcutting' },
};

/** The labor whose workers hold a tool of this item category themselves (a pick, an axe), or null. */
export function laborOfTool(category: string | undefined): string | null {
  return TOOLS[category ?? '']?.labor ?? null;
}

/** Whether a dwarf holds a tool of this category, as its tool or in its weapon slot. */
export function holdsToolOf(readers: ReaderSetLike, registry: Registry, workerId: EntityId, category: string | undefined): boolean {
  const { entities } = readers;
  const table = registry.table<{ id: string; category?: string }>('items');
  return [entities.get(workerId, C.Worker)?.toolId ?? 0, entities.get(workerId, C.Equipment)?.weapon ?? 0]
    .some((toolId) => {
      const tool = toolId === 0 ? undefined : entities.get(toolId, C.Item);
      return tool?.carriedBy === workerId && table.byIndex(tool.type)?.category === category;
    });
}

export interface ToolNeed {
  /** The workers at the hall's work with the labor on and no such tool. */
  readonly lacking: number;
  /** The free ones that stay in store for them: as many as there is work for, `TOOLS_KEPT_MIN` at the least, less those at work with one. */
  readonly kept: number;
}

const NONE: ToolNeed = { lacking: 0, kept: 0 };

/** The jobs there are for a tool of this category: under way, open, or waiting for the tool alone. */
export function toolWork(readers: ReaderSetLike, category: string | undefined): number {
  const tool = TOOLS[category ?? '']?.tool;
  return tool === undefined || !readers.has('11') ? 0 : readers.of<JobsReader>('11').toolWork(tool);
}

/**
 * The need of a tool of this category; none for any other thing. Who serves in a squad that drills or stands on duty by the
 * player's order fells nothing, and counts on neither side; an alert that calls every squad out changes nothing.
 */
export function toolNeed(readers: ReaderSetLike, registry: Registry, category: string | undefined, work = toolWork(readers, category)): ToolNeed {
  const labor = laborOfTool(category);
  if (labor === null || !readers.has('11')) return NONE;
  const { entities } = readers;
  let lacking = 0;
  let holding = 0;
  for (const id of readers.of<JobsReader>('11').workersWithLabor(labor)) {
    const squad = entities.get(entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad);
    if (squad !== undefined && (squad.modeBefore ?? squad.mode) !== 'off') continue;
    if (holdsToolOf(readers, registry, id, category)) holding += 1;
    else lacking += 1;
  }
  return { lacking, kept: Math.min(lacking, Math.max(0, Math.max(TOOLS_KEPT_MIN, work) - holding)) };
}
