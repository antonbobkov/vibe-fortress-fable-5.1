/**
 * T-1399/T-1400/T-1401's trace: the sweep's largest movers (two peril-4 fortresses lost to one raid or siege
 * each), played by the sweep's own `runThreeYearsSeed`, with every dwarf death of the window told: soldier on
 * duty or civilian, what it was doing, whether it held a target conscious below half its blood in its last
 * 600 ticks (T-1400's case: the old code dropped that target), and who killed it with what; and each raider's
 * weapon and body armour (T-1399). The trace stops at the window's end. Runs with `T1399_TRACE=1` and
 * `-t "T-1399 trace"`; `TRACE_RUNS` = `seed@shift:fromDay-toDay;...`. Not part of `npm test`.
 * T-1466: `TRACE_COLUMN=x,y` adds, each game hour of the window, the column of tiles at (x, y) from
 * `TRACE_TOP` down to `TRACE_FOOT` (kind and building, state and mode), every hatch on the map, the
 * hatches in hand, and each hostile party's members' tiles; and the first tile below `TRACE_TOP` each
 * hostile stands on, with the tile it stood on before; `TRACE_HOURLY_TO` ends the hourly lines on that day.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1399_trace_probe.test.ts \
 *     -f perf_env="T1399_TRACE=1" -f perf_filter="T-1399 trace"
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import { runThreeYearsSeed } from './three_years_seeds.test';

const RUNS = (process.env['TRACE_RUNS'] ?? 'three-years-p4-4@0:150-190;three-years-p4-3@100:290-326').split(';').map((r) => {
  const m = /^(.+)@(\d+):(\d+)-(\d+)$/.exec(r)!;
  return { seed: m[1]!, shift: Number(m[2]), from: Number(m[3]), to: Number(m[4]) };
});

const COLUMN = (process.env['TRACE_COLUMN'] ?? '').split(',').filter((v) => v !== '').map(Number);
const TOP = Number(process.env['TRACE_TOP'] ?? 33);
const FOOT = Number(process.env['TRACE_FOOT'] ?? 27);
/** The last day of the hourly lines (default: the window's end). */
const HOURLY_TO = Number(process.env['TRACE_HOURLY_TO'] ?? Number.POSITIVE_INFINITY);

class StopTrace extends Error {}

describe('T-1399 trace: the largest movers of the paired sweep', () => {
  for (const run of RUNS) {
    it.runIf(process.env['T1399_TRACE'] === '1')(`${run.seed} at shift ${run.shift}, days ${run.from} to ${run.to}`, () => {
      const peril = Number(/-p(\d)-/.exec(run.seed)?.[1] ?? '4');
      const lines: string[] = [];
      const out = (o: unknown): void => { lines.push(JSON.stringify(o)); console.log(JSON.stringify(o)); };
      const tally = { deaths: 0, onDuty: 0, civilians: 0, civiliansLowFight: 0, killers: {} as Record<string, number>, kits: {} as Record<string, number> };
      const deathDays: Record<number, number> = {};
      try {
        runThreeYearsSeed(run.seed, peril, run.shift, (w) => {
          const ent = w.game.world.entities;
          const reg = w.game.registry;
          const items = reg.table<{ id: string }>('items');
          const species = (id: number): string => reg.table<{ id: string }>('creatures').byIndex(ent.get(id, C.Creature)?.species ?? -1)?.id ?? '?';
          const typeOf = (item: number): string => (item === 0 ? 'none' : items.byIndex(ent.get(item, C.Item)?.type ?? -1)?.id ?? '?');
          const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
          const dwarfSpecies = reg.table('creatures').index('dwarf');
          const lowFight = new Map<number, number>();
          const lastSeen = new Map<number, { behavior: string; activity: string; onDuty: boolean; target: number; bloodPct: number }>();
          const kitSeen = new Set<number>();
          let sampled = -1;
          let hourly = -1;
          const lastTile = new Map<number, string>();
          const below = new Set<number>();
          w.game.world.onEvents((events) => {
            for (const e of events) {
              // The dead are gone from the store by now: the event names the species (as the sweep counts them).
              if (e.type !== 'CreatureDied' || e['species'] !== dwarfSpecies) continue;
              deathDays[day()] = (deathDays[day()] ?? 0) + 1;
              if (day() < run.from) continue;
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
              const tile = Number(e['tile'] ?? -1);
              const at = tile >= 0 ? [w.map.xOf(tile), w.map.yOf(tile), w.map.zOf(tile)] : null;
              out({ death: id, day: day(), tick: w.tick, cause: e['cause'], at, seen, heldTargetBelowHalfWithin600: lowRecent, killer: krole, weapon: kw });
            }
            for (const e of events) if (e.type === 'RaidArrived') out({ arrived: e['kind'], size: e['size'], day: day(), partyId: e['partyId'] });
            // The breach and the fortress's answer: doors and walls broken, alerts, the locks (T-batch-1222's trace).
            for (const e of events) {
              if (day() < run.from) break;
              if (['DoorBroken', 'WallBroken', 'AlertChanged', 'AlertLocksHeld', 'AlertLocksCleared', 'FortressShutOut', 'RamDropped', 'TunnelBroke', 'LockPicked', 'BuildingStateChanged', 'LadderRaised', 'LadderClimbed', 'LadderPushed'].includes(e.type)) out({ event: e, day: day(), tick: w.tick });
            }
            if (day() > run.to) throw new StopTrace('window over');
            if (day() >= run.from && COLUMN.length === 2) {
              // T-1466: the first step of each hostile below the surface, every tick.
              for (const id of ent.with(C.Hostile)) {
                const p = ent.get(id, C.Position);
                if (p === undefined) continue;
                const here = `${p.x},${p.y},${p.z}`;
                if (p.z < TOP && !below.has(id)) {
                  below.add(id);
                  const h = ent.get(id, C.Hostile)!;
                  out({ below: id, party: h.partyId, role: h.role, species: species(id), stealthed: h.stealthed, at: here, from: lastTile.get(id) ?? null, day: day(), tick: w.tick });
                }
                lastTile.set(id, here);
              }
              if (w.tick - hourly >= TICKS_PER_HOUR && day() <= HOURLY_TO) {
                hourly = w.tick;
                const b = w.readers.of<BuildingsReader>('14');
                const column: string[] = [];
                for (let z = TOP; z >= FOOT; z -= 1) {
                  const t = w.index(COLUMN[0]!, COLUMN[1]!, z);
                  const v = b.get(b.at(t));
                  column.push(`${z}:${w.map.kindAt(t)}${v === undefined ? '' : `/${v.typeId}#${b.at(t)}:${v.state}:${v.mode}`}`);
                }
                const hatches = b.byType('hatch').map((id) => { const v = b.get(id)!; return `${id}@${w.map.xOf(v.origin)},${w.map.yOf(v.origin)},${w.map.zOf(v.origin)}:${v.state}:${v.mode}`; });
                const hatchType = reg.table('items').index('hatch');
                const inHand = ent.with(C.Item).filter((id) => ent.get(id, C.Item)!.type === hatchType).length;
                const parties: Record<string, string[]> = {};
                for (const id of ent.with(C.Hostile)) {
                  const p = ent.get(id, C.Position);
                  if (p === undefined || !ent.alive(id)) continue;
                  (parties[String(ent.get(id, C.Hostile)!.partyId)] ??= []).push(`${p.x},${p.y},${p.z}`);
                }
                out({ hour: w.tick, day: day(), alert: w.game.world.fortress.alert, column, hatches, hatchItems: inHand, parties });
              }
            }
            if (day() < run.from || w.tick - sampled < 20) return;
            sampled = w.tick;
            for (const id of ent.with(C.Brain)) {
              const body = ent.get(id, C.Body);
              const target = w.game.world.services.combat?.targetOf(id) ?? 0;
              const bloodPct = body !== undefined && body.maxBlood > 0 ? Math.round((body.blood * 100) / body.maxBlood) : 100;
              if (target !== 0 && body?.conscious === true && bloodPct < 50) lowFight.set(id, w.tick);
              const brain = ent.get(id, C.Brain);
              lastSeen.set(id, { behavior: String(brain?.behavior ?? ''), activity: String(brain?.activity ?? ''), onDuty: ent.get(id, C.Soldier)?.onDuty === true, target, bloodPct });
            }
            for (const id of ent.with(C.Hostile)) {
              if (kitSeen.has(id)) continue;
              kitSeen.add(id);
              const eq = ent.get(id, C.Equipment);
              const k = `${ent.get(id, C.Hostile)?.role}: ${typeOf(eq?.weapon ?? 0)} / ${typeOf(eq?.armor.body ?? 0)}`;
              tally.kits[k] = (tally.kits[k] ?? 0) + 1;
            }
          });
        });
      } catch (e) {
        if (!(e instanceof StopTrace)) throw e;
      }
      out({ run, deathDays, tally });
      mkdirSync('out', { recursive: true });
      writeFileSync(`out/t1399-trace-${run.seed}-${run.shift}.jsonl`, lines.join('\n') + '\n');
      expect(tally.deaths).toBeGreaterThanOrEqual(0);
    }, 3 * 60 * 60_000);
  }
});
