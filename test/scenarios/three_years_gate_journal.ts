/**
 * T-844, T-846: the gate's journal. With `THREE_YEARS_GATE_JOURNAL=1` the three-year script notes
 * its two gate doors (`three_years_gate`) whenever one changes: its building, state, material, the
 * break work on it, and its `build:` and `deconstruct:` jobs. While a gate door's job stays open for
 * more than a day, once a day it notes why no worker takes it: the workers with its labor, how many
 * are idle, sheltered from it, kept off by a remembered threat or with no stand tile they reach.
 * Observational only: it reads, and never writes world state or draws a random number.
 */
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader, JobsSystem } from '@systems/jobs';
import { note } from './three_years_measurements';
import type { TestWorld } from './test-world';

interface GateJournalState {
  gateDoorId: number;
  gateDoorId2: number;
  economy: { phases: Set<string> };
  gateJournal?: { last: Record<string, string>; diagDay: number };
}

export const GATE_JOURNAL = process.env['THREE_YEARS_GATE_JOURNAL'] === '1';

export function journalGate(w: TestWorld, state: GateJournalState): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const jobs = w.readers.of<JobsReader>('11');
  const materials = w.game.registry.table('materials');
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const journal = (state.gateJournal ??= { last: {}, diagDay: 0 });
  const jobText = (key: string): string => {
    const j = jobs.byKey(key);
    if (j === undefined) return '-';
    return `${j.state}${j.blockedReason !== null ? `:${j.blockedReason}` : ''}${j.workerId !== 0 ? `@${j.workerId}` : ''}${j.state === 'open' ? `+${Math.floor((w.tick - j.createdTick) / TICKS_PER_DAY)}d` : ''}`;
  };
  const stale: { id: number; key: string }[] = [];
  for (const [slot, id] of [['S', state.gateDoorId], ['N', state.gateDoorId2]] as const) {
    const b = id === 0 ? undefined : buildings.get(id);
    const choice = b?.settings['materialChoice'];
    const text = b === undefined ? `${id}:gone` : [
      `${id}:${b.state}`,
      materials.byIndex(b.material ?? -1)?.id ?? '-',
      typeof choice === 'number' && choice !== 0 ? `choice=${materials.byIndex(choice)?.id ?? choice}` : '',
      b.settings['deconstruct'] === true ? 'marked' : '',
      `break=${buildings.breakProgress(id)?.done ?? 0}`,
      `build=${jobText(`build:${id}`)}`,
      `down=${jobText(`deconstruct:${id}`)}`,
      state.economy.phases.has(`gate down ${id}`) ? 'phase-down' : '',
    ].filter((s) => s !== '').join(' ');
    // The open-days counter changes daily, and the break work each ram blow; only a change of anything else is a new line.
    const key = text.replace(/\+\d+d/g, '').replace(/break=[1-9]\d*/, 'break=worked');
    if (journal.last[slot] !== key) {
      journal.last[slot] = key;
      const broken = b === undefined ? w.events('DoorBroken').filter((e) => e['id'] === id).at(-1) : undefined;
      note('three_years_gate', { day, slot, door: text, ...(broken ? { broken: broken['by'] } : {}), alert: w.game.world.fortress.alert });
    }
    for (const k of [`build:${id}`, `deconstruct:${id}`]) {
      const j = jobs.byKey(k);
      if (j !== undefined && j.state === 'open' && w.tick - j.createdTick > TICKS_PER_DAY) stale.push({ id: j.id, key: k });
    }
  }
  if (stale.length === 0 || journal.diagDay === day) return;
  journal.diagDay = day;
  const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
  for (const { id, key } of stale) {
    const job = board.jobs.get(id);
    if (job === undefined) continue;
    const labor = String(job.data['labor'] ?? '');
    const workers = jobs.workersWithLabor(labor);
    let idle = 0, sheltered = 0, threat = 0, noStand = 0, could = 0, idleCould = 0;
    for (const wid of workers as EntityId[]) {
      if (board.workerOf(wid).jobId === 0) idle += 1;
      if (board.shelteredFrom(job, wid)) sheltered += 1;
      else if (jobs.keptByThreat(id, wid)) threat += 1;
      else if (!board.hasReachableStand(job, wid)) noStand += 1;
      else { could += 1; if (board.workerOf(wid).jobId === 0) idleCould += 1; }
    }
    const stands = board.standTiles(job).map((t: TileIndex) => `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`);
    note('three_years_gate_stall', { day, key, labor, priority: job.priority, workers: workers.length, idle, sheltered, threat, noStand, could, idleCould, stands,
      alert: w.game.world.fortress.alert });
  }
}
