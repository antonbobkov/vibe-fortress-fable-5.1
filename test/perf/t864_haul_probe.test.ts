/**
 * T-864's probe: the three-year script on one sweep seed-shift, and from a tick on, a haul's item, the
 * container it is bound for, its stockpile and its work tile: every event that names them, and every
 * 300 ticks where they lie and what the job is doing. A measurement, not a gate: it runs only with
 * `T864_PROBE=1` (`T864_SEED`, `T864_PERIL`, `T864_SHIFT`, `T864_FROM`, `T864_TO`, `T864_JOB`, `T864_ITEM`,
 * `T864_BIN`, `T864_SP`, `T864_TILE` as `x,y,z`).
 */
import { describe, it } from 'vitest';
import { watchInvariants, type Finding } from '../scenarios/invariants';
import { PartyWatch } from '../scenarios/party-watch';
import { CrowdWatch } from '../scenarios/crowd-watch';
import { StuckJobTrace } from './stuck-job-trace';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { JobsSystem } from '@systems/jobs';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsSystem } from '@systems/items';
import { playThreeYears, setupThreeYearsFortress, threeYearsWorld, checkFortressWorkOrders, checkFortressRooms,
  checkFortressCaveFarm, checkFortressDefense } from '../scenarios/three_years_fortress';

const RUN = process.env['T864_PROBE'] === '1';
const SEED = process.env['T864_SEED'] ?? 'three-years-p2-5';
const PERIL = Number(process.env['T864_PERIL'] ?? '2');
const SHIFT = Number(process.env['T864_SHIFT'] ?? '0');
const FROM = Number(process.env['T864_FROM'] ?? '189000');
const TO = Number(process.env['T864_TO'] ?? '206700');
const JOB = Number(process.env['T864_JOB'] ?? '4786');
const ITEM = Number(process.env['T864_ITEM'] ?? '184550205');
const BIN = Number(process.env['T864_BIN'] ?? '50331780');
const SP = Number(process.env['T864_SP'] ?? '16777307');
const TILE = (process.env['T864_TILE'] ?? '27,6,33').split(',').map(Number) as [number, number, number];

describe.runIf(RUN)('T-864 probe', () => {
  it(`t864 ${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    // The sweep's watchers (three_years_seeds.test.ts), so the timeline is the sweep's.
    const stuck = new StuckJobTrace(w, SEED);
    if (PERIL === 2 || PERIL === 4) watchInvariants(w.game, (f: Finding[]) => {
      stuck.findings(f);
      for (const x of f) console.log(`[t864_inv] t${w.tick} ${x.inv} ${x.cls} ${x.samples[0] ?? ''}`);
    });
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const ent = w.game.world.entities;
    const T = w.index(TILE[0], TILE[1], TILE[2]);
    const xyz = (t: number): string => (t >= 0 && w.map.validIndex(t) ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : String(t));
    const named = new Set([ITEM, BIN, SP]);
    const relevant = (e: Record<string, unknown>): boolean => {
      if (Number(e['jobId'] ?? 0) === JOB) return true;
      for (const [k, v] of Object.entries(e)) {
        if (k === 'jobId' || k === 'type') continue;
        if (typeof v === 'number' && (named.has(v) || (k.toLowerCase().includes('tile') && v === T))) return true;
        if (Array.isArray(v) && (v as unknown[]).includes(T) && /tile|footprint/i.test(k)) return true;
        if (Array.isArray(v) && (v as unknown[]).some((x) => typeof x === 'number' && named.has(x))) return true;
      }
      return false;
    };
    w.game.world.onEvents((events) => {
      if (w.tick < FROM || w.tick > TO) return;
      for (const e of events) {
        const r = e as unknown as Record<string, unknown>;
        if (!relevant(r)) continue;
        const { type, ...rest } = r;
        const s = JSON.stringify(rest, (_k, v: unknown) => (Array.isArray(v) && v.length > 12 ? `[${v.length} items${(v as unknown[]).includes(T) ? ', has T' : ''}]` : v));
        console.log(`[t864_ev] t${w.tick} ${String(type)} ${s.slice(0, 400)}`);
      }
    });
    const items = w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
    const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
    const b = w.readers.of<BuildingsReader>('14');
    const itemLine = (id: number): string => {
      const it = ent.get(id, C.Item);
      if (it === undefined) return `${id} gone`;
      const tile = items.core.tileOf(id);
      return `${id} type ${it.type} at ${xyz(tile)} sp ${tile >= 0 ? items.stockpiles.stockpileAt(tile) : '-'} flags ${it.flags} reservedBy ${it.reservedBy} carriedBy ${it.carriedBy} in ${it.containerId}`;
    };
    let last = '';
    const watch = (): void => {
      if (w.tick < FROM || w.tick > TO) return;
      const job = board.jobs.get(JOB);
      const bid = b.at(T);
      const bv = bid !== 0 ? b.get(bid) : undefined;
      const res = [...items.stockpiles.reservations].filter(([k]) => k.includes(String(BIN)) || k.includes(String(ITEM)) || k === `t${T}`).map(([k, v]) => `${k}=>${v}`).join(' ');
      const line = `job ${job === undefined ? 'gone' : `${job.state}/${job.blockedReason} retry t${job.retryTick} workTile ${typeof job.workTile === 'number' ? xyz(job.workTile) : job.workTile} worker ${job.workerId} data ${JSON.stringify(job.data)}`}` +
        ` | item ${itemLine(ITEM)} | bin ${itemLine(BIN)} | tile ${xyz(T)} ${TileKind[w.map.kindAt(T)]} sp ${items.stockpiles.stockpileAt(T)} b=${bv ? `${bv.typeId}#${bid}:${bv.state}` : '-'}` +
        ` | sp ${SP} tiles ${items.stockpiles.tilesOf(SP).length} | res ${res}`;
      if (line !== last) { console.log(`[t864_state] t${w.tick} ${line}`); last = line; }
    };
    new PartyWatch(w);
    const crowd = new CrowdWatch(w);
    // The sweep's steps: 100 ticks for the 20 days of the bootstrap, then 300 (three_years_seeds.test.ts).
    const boot = 20 * TICKS_PER_DAY;
    while (w.tick < TO) {
      playThreeYears(w, state, w.tick < boot ? Math.min(100, boot - w.tick) : Math.min(300, TO - w.tick), w.tick < boot ? undefined : () => { crowd.sample(); watch(); });
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
  });
});
