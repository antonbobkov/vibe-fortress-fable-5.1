/**
 * 11's commands: `04-implementation/command-catalog.md` rows `SetLabor`, `SetLaborPriority`,
 * `CancelJob`, `SetJobPriority`, `SetStandingOrder`.
 */

import { C } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId, Priority } from '@core/types';
import type { JobBoard } from './board';

function laborIndex(board: JobBoard, raw: unknown): number {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0 && raw < board.laborPriorities.length) return raw;
  if (typeof raw === 'string') return board.laborOf(raw);
  return 0;
}

function priorityOf(raw: unknown): Priority | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < PRIORITY_MIN || raw > PRIORITY_MAX) return null;
  return raw as Priority;
}

/**
 * `SetLabor { dwarfId, labor, on }`: "adult (children: `child_labor`); `hauling` cannot be turned
 * off for children"; retries jobs blocked on `no_worker` (`JobUnblocked retries`).
 */
export function applySetLabor(board: JobBoard, cmd: Command): CommandResult {
  const id = cmd['dwarfId'] as EntityId;
  const entities = board.world.entities;
  if (typeof id !== 'number' || !entities.alive(id) || !entities.has(id, C.Labors)) return reject('not_found');
  const labor = laborIndex(board, cmd['labor']);
  if (labor === 0) return reject('not_found');
  if (board.isChild(id)) return reject('child_labor');
  const on = cmd['on'] === true;
  const labors = entities.get(id, C.Labors);
  if (labors === undefined) return reject('not_found');
  const enabled = labors.enabled.slice();
  const byte = labor >> 3;
  const bit = 1 << (labor & 7);
  enabled[byte] = on ? ((enabled[byte] ?? 0) as number) | bit : ((enabled[byte] ?? 0) as number) & ~bit;
  // 09 § Hunting: Hunting turned on for one dwarf is the player's word that he hunts what fights back too; on for a
  // whole column, a whole row or by a template (`all`) it names nobody.
  const byHand = labor !== board.laborOf('hunting') ? labors.huntsByHand === true : on && (cmd['all'] !== true || labors.huntsByHand === true);
  entities.add(id, C.Labors, { enabled, ...(byHand ? { huntsByHand: true as const } : {}) });
  board.trigger('no_worker');
  board.trigger('no_hunter');
  board.trigger('unreachable');
  return OK;
}

/** `SetLaborPriority { labor, priority }`: 1–9. */
export function applySetLaborPriority(board: JobBoard, cmd: Command): CommandResult {
  const labor = laborIndex(board, cmd['labor']);
  if (labor === 0) return reject('not_found');
  const priority = priorityOf(cmd['priority']);
  if (priority === null) return reject('out_of_range');
  board.laborPriorities[labor] = priority;
  return OK;
}

/** `CancelJob { jobId }`: "job exists and is cancellable (not `completing`)". */
export function applyCancelJob(board: JobBoard, cmd: Command): CommandResult {
  const job = board.jobs.get(cmd['jobId'] as number);
  if (job === undefined) return reject('not_found');
  if (job.state === 'completing' || job.state === 'done' || job.state === 'cancelled') return reject('not_cancellable');
  board.cancel(job.id, 'player');
  return OK;
}

/**
 * `SetJobPriority { jobId, priority }`: "job open, blocked or claimed": a blocked job, a dig that waits its
 * turn above all, keeps the priority for when it opens. The job's producer hears of it
 * (`onPriorityChanged`): a designation job's tile takes the priority too (03 § Digging as a job).
 */
export function applySetJobPriority(board: JobBoard, cmd: Command): CommandResult {
  const job = board.jobs.get(cmd['jobId'] as number);
  if (job === undefined) return reject('not_found');
  const priority = priorityOf(cmd['priority']);
  if (priority === null) return reject('out_of_range');
  if (job.state !== 'open' && job.state !== 'blocked' && job.state !== 'claimed') return reject('precondition_failed');
  job.priority = priority;
  board.producers.find((p) => p.id === job.producer)?.onPriorityChanged?.(job, priority);
  return OK;
}

/** `SetStandingOrder { name, on }`: "known name". */
export function applySetStandingOrder(board: JobBoard, cmd: Command): CommandResult {
  const name = cmd['name'];
  if (typeof name !== 'string' || !Object.hasOwn(board.standingOrders, name)) return reject('not_found');
  if (typeof cmd['on'] !== 'boolean') return reject('bad_setting');
  const was = board.standingOrders[name];
  board.standingOrders[name] = cmd['on'];
  if (was !== cmd['on']) for (const producer of board.producers) producer.onStandingOrder?.(name, cmd['on']);
  return OK;
}

/** `FetchDead { dwarfId, how }`: what the player says of a body that lies where a beast is about (§ Blocking and retry, *Where one of us fell*). */
export function applyFetchDead(board: JobBoard, cmd: Command, ctx: TickContext): CommandResult {
  const { how } = cmd;
  if (how !== 'leave' && how !== 'now' && how !== 'wait') return reject('bad_setting');
  const place = board.deaths.of(cmd['dwarfId'] as EntityId);
  if (place === undefined) return reject('not_found');
  if (!board.deaths.say(place, how)) return OK;
  if (board.deaths.shut() !== null) board.setAsideKeptOut();
  board.takeUpKeptOut();
  ctx.emit({ type: 'DeadAwaited', id: place.id, name: place.name, tile: place.tile, beast: board.deaths.beastAt(place), how });
  return OK;
}
