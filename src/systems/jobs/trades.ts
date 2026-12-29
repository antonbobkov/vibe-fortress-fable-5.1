/**
 * 11 § Labors, *Trades left to better hands*: a newcomer to a grown hall has the plain work and the trades it knows; what
 * was left off for it so is kept with its labors, and comes on again when the last good hand of the trade dies. What
 * the player sets (`SetLabor`) is no longer among it, and stays.
 */

import { C, type Labors } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { revived } from '@systems/sorties/away';
import { SKILLED_LEVEL } from './constants';
import type { JobBoard } from './board';

type SkillsView = { get(id: EntityId, component: typeof C.Skills): { readonly level: ArrayLike<number> } | undefined };

/** The dwarf's best level in the skills of a labor; 0 for a labor with none. */
export function levelAtLabor(entities: SkillsView, registry: Registry, id: EntityId, labor: string): number {
  const level = entities.get(id, C.Skills)?.level;
  if (level === undefined) return 0;
  const skills = registry.table<{ id: string; labor: string | null }>('skills');
  return skills.rows.reduce((best, row, index) => (row?.labor === labor ? Math.max(best, level[index] ?? 0) : best), 0);
}

function setBits(labors: Labors, indices: readonly number[], on: boolean): Uint8Array {
  const enabled = labors.enabled.slice();
  for (const k of indices) enabled[k >> 3] = on ? (enabled[k >> 3] ?? 0) | (1 << (k & 7)) : (enabled[k >> 3] ?? 0) & ~(1 << (k & 7));
  return enabled;
}

const isOn = (labors: Labors, k: number): boolean => ((labors.enabled[k >> 3] ?? 0) & (1 << (k & 7))) !== 0;

/** The labors with these turned off and remembered as left to better hands. */
export function withoutTrades(had: Labors, off: readonly number[]): Labors {
  return { enabled: setBits(had, off, false), left: [...new Set([...had.left ?? [], ...off])].sort((a, b) => a - b) };
}

/** Turns these labors of a dwarf off, those that are on, and remembers them as left to better hands. */
export function leaveTrades(board: JobBoard, id: EntityId, labors: readonly string[]): void {
  const had = board.world.entities.get(id, C.Labors);
  const off = labors.map((labor) => board.laborOf(labor)).filter((k) => k > 0 && board.laborEnabled(id, k));
  if (had === undefined || off.length === 0) return;
  board.world.entities.add(id, C.Labors, withoutTrades(had, off));
}

/** The labors of a dwarf of the hall, of one off the map as it had them when it left (27 § Being away). */
function laborsOf(board: JobBoard, id: EntityId): Labors | undefined {
  const { entities } = board.world;
  const kept = entities.get(id, C.Away)?.kept[C.Labors.name];
  return kept === undefined ? entities.get(id, C.Labors) : revived<Labors>(C.Labors.name, JSON.parse(kept), board.registry);
}

export interface TakenUp { readonly labors: readonly string[]; readonly ids: readonly EntityId[] }

/**
 * A dwarf dies, here or abroad: each trade it did with skill, and nobody left alive who can still work does so, is taken up by those who had left it to better
 * hands. `dying` says who of the others is dead already in the same tick. Null when nobody takes anything up.
 */
export function takeUpTrades(board: JobBoard, dead: EntityId, dying: (id: EntityId) => boolean): TakenUp | null {
  const { entities } = board.world;
  const had = laborsOf(board, dead);
  if (had === undefined) return null;
  const table = board.registry.table<{ id: string }>('labors');
  const others = board.workers().filter((id) => id !== dead && !dying(id));
  const left = new Set(others.flatMap((id) => entities.get(id, C.Labors)?.left ?? []));
  // Who is off the map is alive, and does it again when it is back.
  const away = entities.with(C.Away).filter((id) => id !== dead && entities.alive(id) && !dying(id));
  const does = (id: EntityId, k: number, on = board.laborEnabled(id, k)): boolean => on && levelAtLabor(entities, board.registry, id, table.byIndex(k)?.id ?? '') >= SKILLED_LEVEL;
  const now = [...left].filter((k) => does(dead, k, isOn(had, k)) && !others.some((id) => !board.maimed(id) && does(id, k)) && !away.some((id) => { const l = laborsOf(board, id); return l !== undefined && does(id, k, isOn(l, k)); })).sort((a, b) => a - b);
  if (now.length === 0) return null;
  const ids: EntityId[] = [];
  for (const id of others) {
    const labors = entities.get(id, C.Labors);
    const mine = labors?.left?.filter((k) => now.includes(k)) ?? [];
    if (labors === undefined || mine.length === 0) continue;
    const kept = (labors.left ?? []).filter((k) => !mine.includes(k));
    entities.add(id, C.Labors, { enabled: setBits(labors, mine, true), ...(kept.length === 0 ? {} : { left: kept }) });
    ids.push(id);
  }
  board.trigger('no_worker');
  board.trigger('unreachable');
  return { labors: now.map((k) => table.byIndex(k)?.id ?? ''), ids };
}
