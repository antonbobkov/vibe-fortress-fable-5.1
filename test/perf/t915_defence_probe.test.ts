/**
 * T-915 probe (T915_PROBE=1, not in npm test): one `defence_year` seed at one watch cadence
 * (T915_SEED, T915_WATCH), traced to find out what the dwarves were doing when they died and
 * whether the hauls that waiting goods get by their turn (`waited`) sent them outdoors.
 * Read-only: it writes no simulation state and draws no random number.
 *
 * Prints, tagged `[t915p]`:
 * - `hash day <d> <hash> living <n>`: the world hash at the start of every day to day 120, then every
 *   ten days, so two runs (base and change) show the first day they part;
 * - `turns day <d> <n> out <k>`: the hauls cancelled for a turn that day, and of the hauls made for
 *   the next good, how many were for a good outdoors;
 * - `out day <d> tick <t> ...`: while a hostile party is on the map, every 100 ticks, the dwarves
 *   outdoors with their job (`TURN` marks a haul made by a turn);
 * - `death day <d> ...`: each dwarf death, its cause, the killer's species, where, and its job at the last look;
 * - `raid`, `raid-end`, `skip`, `wave` and `alert` lines.
 */

import { describe, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { playDefenceYear } from '../scenarios/defence_year_fortress';
import { fortressDwarves } from '../scenarios/player-path';
import type { TestWorld } from '../scenarios/test-world';

const ON = process.env['T915_PROBE'] === '1';
const SEED = process.env['T915_SEED'] ?? 'defence-year-7';
const WATCH = Number(process.env['T915_WATCH'] ?? 30);

describe.skipIf(!ON)('T-915 defence probe', () => {
  it(`traces ${SEED} at cadence ${WATCH}`, () => {
    const turnJobs = new Set<number>();
    const lastJob = new Map<number, string>();
    let turns = 0;
    let turnsOut = 0;
    let lastHashDay = 0;
    let pendingTurn = 0;
    const log = (s: string): void => console.log(`[t915p] ${s}`);
    const outdoorsTile = (w: TestWorld, t: number): boolean => t >= 0 && w.map.hasFlag(t, TileFlag.Outdoor);
    const outdoors = (w: TestWorld, id: number): boolean => {
      const pos = w.game.world.entities.get(id, C.Position);
      return pos !== undefined && w.map.hasFlag(w.index(pos.x, pos.y, pos.z), TileFlag.Outdoor);
    };
    const describeJob = (w: TestWorld, d: number): string => {
      const jobs = w.readers.of<JobsReader>('11');
      const job = jobs.forWorker(d);
      if (job === undefined) return `${w.game.world.entities.get(d, C.Brain)?.behavior ?? '?'}`;
      const sp = Number(job.data['stockpile'] ?? 0);
      return `${jobs.typeOf(job.id)}/p${job.priority}${sp !== 0 ? `/sp${sp}` : ''}${turnJobs.has(job.id) ? '/TURN' : ''}`;
    };
    const hostiles = (w: TestWorld): string[] => {
      const threats = w.readers.of<ThreatsReader>('18');
      const ent = w.game.world.entities;
      return threats.activeParties().map((id) => threats.party(id)).filter((p) => p !== undefined && p.purpose !== 'caravan')
        .map((p) => `${p!.purpose}:${p!.members.filter((m) => ent.alive(m)).length}`);
    };
    const look = (w: TestWorld): void => {
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      if (day !== lastHashDay && (day <= 120 || day % 10 === 0)) {
        lastHashDay = day;
        log(`hash day ${day} ${w.hash()} living ${fortressDwarves(w).length}`);
      }
      const dwarves = fortressDwarves(w);
      for (const d of dwarves) lastJob.set(d, `${describeJob(w, d)}${outdoors(w, d) ? '@out' : '@in'}`);
      if (w.tick % 100 >= WATCH) return;
      const parties = hostiles(w);
      if (parties.length === 0) return;
      const out = dwarves.filter((d) => outdoors(w, d)).map((d) => `${d}:${describeJob(w, d)}`);
      log(`out day ${day} tick ${w.tick} alert ${w.game.world.fortress.alert} parties ${parties.join(',')} out ${out.length} ${out.join(' ')}`);
    };
    playDefenceYear({
      seed: SEED,
      watchEvery: WATCH,
      ...(process.env['T915_TICKS'] !== undefined ? { ticks: Number(process.env['T915_TICKS']) } : {}),
      observe: (w) => {
        const dwarf = w.game.registry.table('creatures').index('dwarf');
        let turnDay = 1;
        w.game.world.onEvents((batch) => {
          const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
          if (day !== turnDay) {
            if (turns > 0) log(`turns day ${turnDay} ${turns} out ${turnsOut}`);
            turns = 0; turnsOut = 0; turnDay = day;
          }
          for (const e of batch) {
            if (e.type === 'JobCancelled' && e['reason'] === 'waited') { turns += 1; pendingTurn += 1; }
            else if (e.type === 'JobCreated' && e['jobType'] === 'haul_to_stockpile' && pendingTurn > 0) {
              pendingTurn -= 1;
              turnJobs.add(Number(e['jobId']));
              const item = Number(e['target'] ?? 0);
              const items = w.readers.of<ItemsReader>('13');
              if (item !== 0 && items.get(item) !== undefined && outdoorsTile(w, items.tileOf(item))) turnsOut += 1;
            } else if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && e['species'] === dwarf) {
              const t = Number(e['tile'] ?? -1);
              const killer = Number(e['killerId'] ?? 0);
              const ks = killer !== 0 ? w.game.world.entities.get(killer, C.Creature)?.species : undefined;
              const kname = ks !== undefined ? w.game.registry.table<{ id: string }>('creatures').byIndex(ks)?.id ?? String(ks) : '-';
              log(`death day ${day} dwarf ${String(e['id'])} ${String(e['cause'])} killer ${kname} at ${t < 0 ? '-' : `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}${outdoorsTile(w, t) ? ' out' : ' in'}`} alert ${w.game.world.fortress.alert} parties ${hostiles(w).join(',') || '-'} last ${lastJob.get(Number(e['id'])) ?? '?'}`);
            } else if (e.type === 'RaidArrived') log(`raid day ${day} ${String(e['kind'])} size ${String(e['size'])}`);
            else if (e.type === 'RaidEnded') log(`raid-end day ${day} ${String(e['outcome'])}`);
            else if (e.type === 'ImmigrationSkipped') log(`skip day ${day} ${String(e['reason'])}`);
            else if (e.type === 'ImmigrantsArrived') log(`wave day ${day} ${String(e['count'])}`);
            else if (e.type === 'AlertChanged') log(`alert day ${day} ${String(e['from'])} -> ${String(e['to'])}`);
          }
          pendingTurn = 0;
        });
      },
      watch: (w) => look(w),
    });
  }, 3_600_000);
});
