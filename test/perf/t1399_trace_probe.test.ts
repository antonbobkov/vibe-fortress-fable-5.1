/**
 * T-1399/T-1400/T-1401's trace: the sweep's largest movers (two peril-4 fortresses lost to one raid or siege
 * each), played as the sweep plays them, with every dwarf death of the window told: who it was (soldier on
 * duty or civilian), what it was doing, whether it held a target conscious below half its blood (T-1400's
 * case: the old code dropped that target), and who killed it with what; and each arriving raider's weapon and
 * body armour (T-1399). Runs with `T1399_TRACE=1`; `TRACE_RUNS` = `seed@shift:fromDay-toDay;...`. Not part of `npm test`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1399_trace_probe.test.ts -f perf_env="T1399_TRACE=1"
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';

const RUNS = (process.env['TRACE_RUNS'] ?? 'three-years-p4-4@0:180-190;three-years-p4-3@100:318-326').split(';').map((r) => {
  const m = /^(.+)@(\d+):(\d+)-(\d+)$/.exec(r)!;
  return { seed: m[1]!, shift: Number(m[2]), from: Number(m[3]), to: Number(m[4]) };
});

describe('T-1399 trace: the largest movers of the paired sweep', () => {
  for (const run of RUNS) {
    it.runIf(process.env['T1399_TRACE'] === '1')(`${run.seed} at shift ${run.shift}, days ${run.from} to ${run.to}`, () => {
      const peril = Number(/-p(\d)-/.exec(run.seed)?.[1] ?? '4');
      const w = threeYearsWorld(run.seed, peril);
      if (run.shift > 0) w.step(run.shift);
      const state = setupThreeYearsFortress(w);
      const boot = 20 * TICKS_PER_DAY;
      while (w.tick < boot) {
        playThreeYears(w, state, Math.min(100, boot - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      const ent = w.game.world.entities;
      const reg = w.game.registry;
      const items = reg.table<{ id: string }>('items');
      const species = (id: number): string => reg.table<{ id: string }>('creatures').byIndex(ent.get(id, C.Creature)?.species ?? -1)?.id ?? '?';
      const typeOf = (item: number): string => (item === 0 ? 'none' : items.byIndex(ent.get(item, C.Item)?.type ?? -1)?.id ?? '?');
      const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
      const lines: string[] = [];
      const out = (o: unknown): void => { lines.push(JSON.stringify(o)); console.log(JSON.stringify(o)); };
      // Per dwarf, the last tick it held a target conscious below half its blood, and its last state.
      const lowFight = new Map<number, number>();
      const lastSeen = new Map<number, { behavior: string; activity: string; soldier: boolean; onDuty: boolean; target: number; bloodPct: number }>();
      const tally = { deaths: 0, onDuty: 0, civilians: 0, civiliansLowFight: 0, killers: {} as Record<string, number>, kits: {} as Record<string, number> };
      const unsub = w.game.world.onEvents((events) => {
        if (day() < run.from || day() > run.to) return;
        for (const e of events) {
          if (e.type === 'CreatureDied' && species(e['id'] as number) === 'dwarf') {
            const id = e['id'] as number;
            const killer = Number(e['killerId'] ?? 0);
            const seen = lastSeen.get(id);
            const low = lowFight.get(id);
            const lowRecent = low !== undefined && w.tick - low <= 600;
            const kw = killer === 0 ? 'none' : typeOf(ent.get(killer, C.Equipment)?.weapon ?? 0);
            const krole = killer === 0 ? 'none' : `${species(killer)}/${ent.get(killer, C.Hostile)?.role ?? '-'}`;
            tally.deaths += 1;
            if (seen?.onDuty === true) tally.onDuty += 1; else tally.civilians += 1;
            if (seen?.onDuty !== true && lowRecent) tally.civiliansLowFight += 1;
            const k = `${krole} with ${kw}`;
            tally.killers[k] = (tally.killers[k] ?? 0) + 1;
            out({ death: id, day: day(), tick: w.tick, cause: e['cause'], seen, heldTargetBelowHalfWithin600: lowRecent, killer: krole, weapon: kw });
          } else if (e.type === 'RaidArrived') {
            out({ arrived: e['kind'], size: e['size'], day: day(), partyId: e['partyId'] });
          }
        }
      });
      const kitSeen = new Set<number>();
      const sample = (): void => {
        if (day() < run.from) return;
        for (const id of ent.with(C.Brain)) {
          const body = ent.get(id, C.Body);
          const target = w.game.world.services.combat?.targetOf(id) ?? 0;
          const soldier = ent.get(id, C.Soldier);
          const bloodPct = body !== undefined && body.maxBlood > 0 ? Math.round((body.blood * 100) / body.maxBlood) : 100;
          if (target !== 0 && body?.conscious === true && bloodPct < 50) lowFight.set(id, w.tick);
          const brain = ent.get(id, C.Brain);
          lastSeen.set(id, { behavior: String(brain?.behavior ?? ''), activity: String(brain?.activity ?? ''), soldier: soldier !== undefined, onDuty: soldier?.onDuty === true, target, bloodPct });
        }
        for (const id of ent.with(C.Hostile)) {
          if (kitSeen.has(id)) continue;
          kitSeen.add(id);
          const eq = ent.get(id, C.Equipment);
          const k = `${ent.get(id, C.Hostile)?.role}: ${typeOf(eq?.weapon ?? 0)} / ${typeOf(eq?.armor.body ?? 0)}`;
          tally.kits[k] = (tally.kits[k] ?? 0) + 1;
        }
      };
      // As the sweep plays a seed (three_years_seeds.test.ts): 300 ticks, then the script's checks; the
      // sample is read-only and runs at the script's own watch cadence.
      const end = run.to * TICKS_PER_DAY;
      const deathDays: Record<number, number> = {};
      const unsubDays = w.game.world.onEvents((events) => {
        for (const e of events) if (e.type === 'CreatureDied' && species(e['id'] as number) === 'dwarf') deathDays[day()] = (deathDays[day()] ?? 0) + 1;
      });
      while (w.tick < end) {
        playThreeYears(w, state, Math.min(300, end - w.tick), sample);
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      unsubDays();
      out({ deathDays });
      unsub();
      out({ run, tally });
      mkdirSync('out', { recursive: true });
      writeFileSync(`out/t1399-trace-${run.seed}-${run.shift}.jsonl`, lines.join('\n') + '\n');
      expect(tally.deaths).toBeGreaterThanOrEqual(0);
    }, 3 * 60 * 60_000);
  }
});
