/**
 * T-1347's probe: `three-years-p2-5` at shift 100 (set `T1347_PROBE=1`; `T1347_DAYS=60,85,112` the
 * days to look at). At each day: the hearth hall's setup, the hearth, the hall's tiles, the
 * workshops, the open jobs by type and state, and what each dwarf is doing. Not part of `npm test`.
 */
import { describe, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import type { ItemsReader } from '@systems/items';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';

describe('T-1347 probe: p2-5 at shift 100', () => {
  it.runIf(process.env['T1347_PROBE'] === '1')('looks at the hall', () => {
    const seed = process.env['T1347_SEED'] ?? 'three-years-p2-5';
    const shift = Number(process.env['T1347_SHIFT'] ?? '100');
    const days = (process.env['T1347_DAYS'] ?? '60,85,112').split(',').map(Number);
    const w = threeYearsWorld(seed, 2);
    if (shift > 0) w.step(shift);
    const state = setupThreeYearsFortress(w);
    const buildings = w.readers.of<BuildingsReader>('14');
    const dwarves = w.readers.of<DwarvesReader>('10');
    const jobs = w.readers.of<JobsReader>('11');
    const items = w.readers.of<ItemsReader>('13');
    const jobTypes = w.game.registry.table('jobTypes');
    const ent = w.game.world.entities;
    const at = (i: number): string => `${w.map.xOf(i)},${w.map.yOf(i)},${w.map.zOf(i)}`;
    // `T1347_WATCH` (comma-separated dwarf ids): the jobs each claimed, and its squad events, tallied by type until the next look.
    const watched = new Set((process.env['T1347_WATCH'] ?? '').split(',').filter((x) => x !== '').map(Number));
    const tally = new Map<number, Record<string, number>>();
    w.game.world.onEvents((events) => {
      for (const e of events) {
        const who = Number(e['workerId'] ?? e['dwarfId'] ?? e['id'] ?? 0);
        if (!watched.has(who)) continue;
        const key = e.type === 'JobClaimed' ? `claim:${String(e['jobType'])}` : e.type.startsWith('Job') ? '' : e.type;
        if (key === '') continue;
        const t = tally.get(who) ?? {};
        t[key] = (t[key] ?? 0) + 1;
        tally.set(who, t);
      }
    });
    const look = (): void => {
      for (const [who, t] of tally) console.log(`[t1347-watch] to day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} ${who} ${JSON.stringify(t)}`);
      tally.clear();
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      const hearths = buildings.byType('hearth').map((id) => { const b = buildings.get(id); return `${id}:${b?.state}@${b ? at(b.origin) : '?'}`; });
      const kinds: Record<string, number> = {};
      for (const t of state.hearthHallTiles) { const k = TileKind[w.map.kindAt(t)] ?? String(w.map.kindAt(t)); kinds[k] = (kinds[k] ?? 0) + 1; }
      const notFloor = state.hearthHallTiles.filter((t) => w.map.kindAt(t) !== TileKind.Floor).map((t) => `${at(t)} d${w.map.designationAt(t)} p${w.map.designationPriorityAt(t)}`);
      const halls = buildings.zonesOfType('hearth_hall').map((id) => ({ id, room: buildings.room(id), diag: buildings.roomDiagnostics(id) }));
      const shops = Object.fromEntries(Object.entries(state.placedIds).map(([k, id]) => {
        const ws = ent.get(id, C.Workshop);
        const worker = ws?.assignedWorker ?? 0;
        return [k, `${buildings.get(id)?.state ?? 'gone'}${ws ? ` worker ${worker}${worker !== 0 ? (ent.alive(worker) ? ` (${dwarves.activityText(worker)})` : ' (dead)') : ''}${ws.suspended ? ' suspended' : ''} blocked ${ws.lastBlockedReason} job ${ws.currentJobId} orders ${ws.orders.map((o) => `${w.game.registry.table<{ id: string }>("recipes").byIndex(o.recipe)?.id}:${o.mode}`).join(',')}${ws.outOfReach?.length ? ` oor ${JSON.stringify(ws.outOfReach)}` : ''}` : ''}`];
      }));
      const crafts = jobs.list().filter((j) => j.state !== 'done' && j.state !== 'cancelled' && (jobTypes.idOf(j.type) === 'craft' || jobTypes.idOf(j.type) === 'build'))
        .map((j) => `${j.id} ${jobTypes.idOf(j.type)} ${j.state} ${j.blockedReason ?? ''} target ${j.target.ref} worker ${j.workerId} prio ${j.priority} data ${JSON.stringify(j.data).slice(0, 160)} inputs ${JSON.stringify(j.inputs).slice(0, 200)}`);
      const masons = jobs.workersWithLabor('masonry').map((id) => `${id} ${dwarves.activityText(id)}`);
      const byType: Record<string, number> = {};
      for (const j of jobs.list()) {
        if (j.state === 'done' || j.state === 'cancelled') continue;
        const key = `${jobTypes.idOf(j.type)}/${j.state}${j.blockedReason ? `/${j.blockedReason}` : ''}`;
        byType[key] = (byType[key] ?? 0) + 1;
      }
      const people: string[] = [];
      for (const id of ent.with(C.Labors)) {
        if (!ent.alive(id) || ent.get(id, C.Creature)?.faction !== 'fortress') continue;
        const p = ent.get(id, C.Position);
        people.push(`${id} ${dwarves.activityText(id)} @${p ? `${p.x},${p.y},${p.z}` : '?'} mood ${Math.round(ent.get(id, C.Mood)?.value ?? -1)} labors ${['masonry', 'crafts', 'cooking', 'construction', 'carpentry', 'farming', 'brewing', 'hauling', 'mining'].filter((l) => jobs.laborEnabled(id, l)).join(',')}`);
      }
      console.log(`[t1347] day ${day} ${JSON.stringify({
        setup: state.hearthHallSetup, hearthId: state.hearthBuildingId, hearth: buildings.get(state.hearthBuildingId)?.state ?? 'none', hearths,
        hallKinds: kinds, notFloor: notFloor.slice(0, 12), halls, shops, blocks: (() => { try { return items.available('stone_block'); } catch { return -1; } })(), rawStone: items.available('raw_stone'), logs: items.available('log'),
        jobs: byType, crafts, masons, people,
      }, null, 1)}`);
    };
    const totalTicksBootstrap = 20 * TICKS_PER_DAY;
    const step = (to: number, chunk: number): void => {
      while (w.tick < to) {
        playThreeYears(w, state, Math.min(chunk, to - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
    };
    step(totalTicksBootstrap, 100);
    for (const d of days) {
      // The sweep's own chunks: 300 ticks from the end of the bootstrap.
      step((d - 1) * TICKS_PER_DAY, 300);
      look();
    }
  }, 3_600_000);
});
