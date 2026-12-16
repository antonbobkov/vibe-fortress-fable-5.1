/**
 * T-844, T-846: the gate's journal. With `THREE_YEARS_GATE_JOURNAL=1` the three-year script notes
 * its two gate doors (`three_years_gate`) whenever one changes: its building, state, material, the
 * break work on it, and its `build:` and `deconstruct:` jobs (T-1211: a door gone, what broke it or
 * the cause of the blast that took it). While a gate door's job stays open for
 * more than a day, once a day it notes why no worker takes it: the workers with its labor, how many
 * are idle, sheltered from it, kept off by a remembered threat or with no stand tile they reach.
 * T-872, T-874: it also notes the gate's ground (`three_years_gate_ground`): each tile of the 5 by 5
 * around the stair, on the surface and the level below, whose kind, constructed flag or building
 * changes, and the script's two rebuild clocks (`gateWallLostTick`, `gateDoorBrokenTick`).
 * T-1247: a gate wall's build job open or blocked for more than a day is a stall as a door's is; the
 * first stall of a day also notes the workers' walker regions and forbidden pockets against its stand
 * tiles', the stair's foot with the second line's doors and their modes, the shaft, and the forbidden
 * tiles about it; and once a day while a gate wall is down (`three_years_gate_fort`), the walls' jobs,
 * what the adults are doing and the meals.
 * Observational only: it reads, and never writes world state or draws a random number.
 */
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { C } from '@core/components';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader, JobsSystem } from '@systems/jobs';
import type { TerrainReader } from '@systems/terrain';
import { note } from './three_years_measurements';
import type { TestWorld } from './test-world';

interface GateJournalState {
  cx: number;
  cy: number;
  z: number;
  hallZ?: number;
  gateWallLostTick: number;
  gateDoorBrokenTick?: number;
  gateDoorId: number;
  gateDoorId2: number;
  economy: { phases: Set<string> };
  gateJournal?: { last: Record<string, string>; diagDay: number; fortDay?: number; ground?: Map<number, string> };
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
  journalGround(w, state, day);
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
      // T-1211: and the cause of the last blast whose tiles held the door's tile.
      const doorTile = w.index(state.cx + 6, slot === 'S' ? state.cy + 7 : state.cy + 5, state.z);
      const blast = b === undefined && id !== 0 ? w.events('Blasted').filter((e) => Array.isArray(e['tiles']) && (e['tiles'] as number[]).includes(doorTile)).at(-1) : undefined;
      note('three_years_gate', { day, slot, door: text, ...(broken ? { broken: broken['by'] } : {}), ...(blast ? { blasted: blast['cause'] } : {}),
        alert: w.game.world.fortress.alert });
    }
    for (const k of [`build:${id}`, `deconstruct:${id}`]) {
      const j = jobs.byKey(k);
      if (j !== undefined && j.state === 'open' && w.tick - j.createdTick > TICKS_PER_DAY) stale.push({ id: j.id, key: k });
    }
  }
  // T-1247: a gate wall planned and not built for more than a day is a stall too; and once a day while
  // one is down, what the fortress's adults are doing.
  const wallsDown: number[] = [];
  for (const [dx, dy] of [[5, 5], [7, 5], [5, 6], [7, 6], [5, 7], [7, 7]] as const) {
    const id = buildings.at(w.index(state.cx + dx, state.cy + dy, state.z));
    const b = id === 0 ? undefined : buildings.get(id);
    if (b?.typeId === 'wall' && b.state === 'built') continue;
    wallsDown.push(id);
    const j = id === 0 ? undefined : jobs.byKey(`build:${id}`);
    if (j !== undefined && (j.state === 'open' || j.state === 'blocked') && w.tick - j.createdTick > TICKS_PER_DAY) stale.push({ id: j.id, key: `build:${id}` });
  }
  if (wallsDown.length > 0 && state.economy.phases.has('gate walls') && journal.fortDay !== day) {
    journal.fortDay = day;
    const ent = w.game.world.entities;
    const adults = w.readers.of<DwarvesReader>('10').adults().filter((id) => ent.get(id, C.Creature)?.faction === 'fortress');
    const doing: Record<string, number> = {};
    for (const id of adults) {
      const what = ent.get(id, C.Brain)?.activity ?? '?';
      doing[what] = (doing[what] ?? 0) + 1;
    }
    const items = w.readers.of<ItemsReader>('13');
    const walls = wallsDown.map((id) => {
      const j = id === 0 ? undefined : jobs.byKey(`build:${id}`);
      return id === 0 ? 'none' : `${id}:${buildings.get(id)?.state ?? 'gone'}:${j === undefined ? '-' : `${j.state}${j.blockedReason !== null ? `:${j.blockedReason}` : ''}${j.workerId !== 0 ? `@${j.workerId}` : ''}`}`;
    });
    note('three_years_gate_fort', { day, alert: w.game.world.fortress.alert, walls, adults: adults.length, doing,
      meals: items.count('easy_meal') + items.count('fine_meal') + items.count('lavish_meal') });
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
    // T-1247: where the workers stand (walker region and forbidden pocket) against the stands, and the
    // forbidden tiles of the shaft's 7 by 7 from the gate down to the halls; once a day, with the first stall.
    let where: Record<string, unknown> = {};
    if (key === stale[0]?.key) {
      const pathing = w.readers.pathing;
      const terrain = w.readers.of<TerrainReader>('03');
      const at = (t: TileIndex): string => `${pathing.labelOf(t, 'walker')}/${board.pocketOf(t)}`;
      const regions: Record<string, number> = {};
      for (const wid of workers as EntityId[]) {
        const t = board.workerTile(wid);
        const k = t < 0 ? 'none' : at(t);
        regions[k] = (regions[k] ?? 0) + 1;
      }
      const forbidden: string[] = [];
      for (let z = state.z; z >= (state.hallZ ?? state.z); z -= 1) {
        for (let y = state.cy + 3; y <= state.cy + 9; y += 1) {
          for (let x = state.cx + 3; x <= state.cx + 9; x += 1) {
            const t = w.index(x, y, z);
            if (w.map.validIndex(t) && terrain.isForbidden(t)) forbidden.push(`${x},${y},${z}`);
          }
        }
      }
      // The stair's foot and the eight tiles round it on the hall level, and the shaft's column.
      const foot: string[] = [];
      const hz = state.hallZ ?? state.z;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const t = w.index(state.cx + 6 + dx, state.cy + 6 + dy, hz);
          if (!w.map.validIndex(t)) continue;
          const b = buildings.get(buildings.at(t));
          foot.push(`${dx},${dy} ${TileKind[w.map.kindAt(t)]}${b !== undefined ? ` ${b.typeId}:${b.state}${b.mode !== undefined ? `:${b.mode}` : ''}` : ''} ${at(t)}`);
        }
      }
      const shaft: string[] = [];
      for (let z = state.z; z >= hz; z -= 1) shaft.push(`${z} ${TileKind[w.map.kindAt(w.index(state.cx + 6, state.cy + 6, z))]} ${at(w.index(state.cx + 6, state.cy + 6, z))}`);
      where = { foot, shaft, regions, standsAt: board.standTiles(job).map((t: TileIndex) => at(t)), forbidden,
        stairTop: at(w.index(state.cx + 6, state.cy + 6, state.z)), stairFoot: at(w.index(state.cx + 6, state.cy + 6, state.hallZ ?? state.z)) };
    }
    note('three_years_gate_stall', { day, key, state: job.state, blocked: job.blockedReason, labor, priority: job.priority, workers: workers.length, idle, sheltered, threat, noStand, could, idleCould, stands,
      alert: w.game.world.fortress.alert, ...where });
  }
}

/** T-872, T-874: the gate's ground, each tile that changed since the last look, and the rebuild clocks. */
function journalGround(w: TestWorld, state: GateJournalState, day: number): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const journal = state.gateJournal!;
  const first = journal.ground === undefined;
  const ground = (journal.ground ??= new Map());
  const changed: string[] = [];
  for (const z of [state.z, state.z - 1]) {
    for (let y = state.cy + 4; y <= state.cy + 8; y += 1) {
      for (let x = state.cx + 4; x <= state.cx + 8; x += 1) {
        const t = w.index(x, y, z);
        if (!w.map.validIndex(t)) continue;
        const b = buildings.get(buildings.at(t));
        const text = `${TileKind[w.map.kindAt(t)]}${w.map.hasFlag(t, TileFlag.Constructed) ? '+built' : ''}${b !== undefined ? ` ${b.typeId}#${buildings.at(t)}:${b.state}` : ''}`;
        if (ground.get(t) !== text) {
          ground.set(t, text);
          if (!first) changed.push(`${x},${y},${z} ${text}`);
        }
      }
    }
  }
  const clocks = `wall=${state.gateWallLostTick} door=${state.gateDoorBrokenTick ?? 0}`;
  if (journal.last['clocks'] !== clocks) {
    journal.last['clocks'] = clocks;
    changed.push(clocks);
  }
  if (changed.length > 0) note('three_years_gate_ground', { day, tick: w.tick, alert: w.game.world.fortress.alert, changed });
}
