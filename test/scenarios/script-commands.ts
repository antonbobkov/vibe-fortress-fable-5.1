import { C } from '@core/components';
import type { Command, CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import { STOCKPILE_PRESETS } from '@systems/items';
import type { TestWorld } from './test-world';
import { forgetWaiting, giveWaitingOrders, keepStudies, studyInstead } from './script-studies';

/**
 * T-1601: the long scripts' first stockpile, by the gate: Everything (13 § Presets) and the refuse too,
 * as the preset took it when these runs were measured. They keep no refuse stockpile of their own, so
 * their timelines stay those the balance figures were read from.
 */
export const EVERYTHING_WITH_REFUSE = Object.freeze({
  preset: 'everything', allowRot: true,
  categories: Object.freeze([...(STOCKPILE_PRESETS['everything']?.categories ?? []), 'refuse']),
});

/**
 * T-156: the commands of a long script and what became of them. A script sends every command
 * through `command`, which throws on a rejection the script did not name, so a step that stops
 * happening fails the run instead of passing unseen. The record is kept per `TestWorld` (it
 * survives a load, which replaces the world's game), with no prototype patching.
 */
export interface ScriptRecord {
  /** Accepted commands by type. */
  readonly accepted: Map<CommandType, number>;
  /** Rejected commands by `type:reason`, the expected ones only (an unexpected one throws). */
  readonly rejected: Map<string, number>;
}

const records = new WeakMap<TestWorld, ScriptRecord>();

/** The record of a world's script commands, created on first use. */
export function scriptRecord(w: TestWorld): ScriptRecord {
  let record = records.get(w);
  if (record === undefined) {
    record = { accepted: new Map(), rejected: new Map() };
    records.set(w, record);
  }
  return record;
}

/** The designations that open a tile. */
const OPENING = new Set(['dig', 'channel', 'stairs_up', 'stairs_down', 'stairs_updown', 'ramp']);

const keptOff = new WeakMap<TestWorld, (tile: number) => boolean>();

/**
 * T-663: tiles `command` leaves out of every designation that opens a tile from now on (the rock
 * around a cistern and its feed, which a dig beside would let the water into). A script's own work
 * there goes through `exemptCommand`.
 */
export function keepOff(w: TestWorld, tiles: (tile: number) => boolean): void {
  keptOff.set(w, tiles);
}

/** Whether `keepOff` keeps the tile off. */
export function isKeptOff(w: TestWorld, tile: number): boolean {
  return keptOff.get(w)?.(tile) ?? false;
}

/** `command`, past `keepOff`. */
export function exemptCommand(w: TestWorld, cmd: Command, expected: readonly string[] = []): CommandResult {
  const kept = keptOff.get(w);
  keptOff.delete(w);
  try {
    return command(w, cmd, expected);
  } finally {
    if (kept !== undefined) keptOff.set(w, kept);
  }
}

/** Thrown for a command rejected for a reason its script did not expect. */
export class UnexpectedRejection extends Error {}

/**
 * Apply a script command. `expected` names the rejection reasons the script allows at this step
 * (an order already at its target, a site taken since the script looked); any other rejection
 * throws `UnexpectedRejection` with the command and the reason.
 */
export function command(w: TestWorld, given: Command, expected: readonly string[] = []): CommandResult {
  let cmd = given;
  const kept = keptOff.get(w);
  if (kept !== undefined && cmd.type === 'Designate' && OPENING.has(String(cmd['kind'])) && Array.isArray(cmd['tiles'])) {
    // T-663: no tile beside the cistern's water is dug but by the cistern's own work.
    const tiles = (cmd['tiles'] as number[]).filter((t) => !kept(t));
    if (tiles.length === 0) return { ok: true };
    cmd = { ...cmd, tiles };
  }
  const record = scriptRecord(w);
  // T-1227: in a fortress that studies, the orders given again once their study is done; and a
  // workshop or recipe not worked out yet has its study ordered in its place (script-studies.ts).
  forgetWaiting(w, cmd);
  const applyCounted = (again: Command): CommandResult => {
    const r = w.game.world.applyCommand(again);
    const key = r.ok ? again.type : `${again.type}:${r.reason}`;
    const counts = r.ok ? record.accepted as Map<string, number> : record.rejected;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return r;
  };
  giveWaitingOrders(w, applyCounted);
  // T-1229: the studies ordered are kept going (a global one moved to its workshop's head, its labor given).
  keepStudies(w, applyCounted);
  const studied = studyInstead(w, cmd);
  // Not a refusal of the script's: the study log counts it (studyLog).
  if (studied !== null) return studied;
  const result = w.game.world.applyCommand(cmd);
  if (result.ok) {
    record.accepted.set(cmd.type, (record.accepted.get(cmd.type) ?? 0) + 1);
    return result;
  }
  // T-1574: an order to a workshop that was wrecked, or is being built again, goes nowhere: `rebuildLost` gives it the old one's orders.
  const shop = cmd['workshopId'];
  const lost = result.reason === 'not_found' && typeof shop === 'number' && shop > 0 && !w.game.world.entities.has(shop, C.Workshop);
  // 27 § Being away: who is in a squad waits until all of it is home, and nobody who is away is given a labor. Only a script that sends raids meets it.
  const away = result.reason === 'on_sortie' || Object.values(cmd).flat().some((id) => typeof id === 'number' && w.game.world.entities.has(id, C.Away));
  if (!lost && !away && !expected.includes(result.reason)) {
    throw new UnexpectedRejection(`tick ${w.tick}: ${cmd.type} rejected (${result.reason}): ${JSON.stringify(cmd).slice(0, 300)}`);
  }
  const key = `${cmd.type}:${result.reason}`;
  record.rejected.set(key, (record.rejected.get(key) ?? 0) + 1);
  return result;
}

/** Events seen by the world since tick 0, counted by type. */
export function eventCounts(w: TestWorld): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of w.allEvents()) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  return counts;
}
