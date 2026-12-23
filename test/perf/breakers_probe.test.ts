/**
 * T-1470: the standing probe of the siege breakers and the hunting fliers over long play, beside the
 * sweep (not in its verdict). The twenty-seed sweep's sieges come in Year 2, before the catapult (18 §
 * Siege breakers: Year 3 at peril 4, Year 4 at peril 3), and its fortresses meet no predator flier (the
 * cave bats of found roosts only): its paired verdict judges the ladders and nothing of the catapult or
 * of a flier's dives. Each run is the sweep's own three-year script (`runThreeYearsSeed`) on a played
 * fortress; at the start of each of `BREAKERS_SIEGE_DAYS` a siege of `BREAKERS_SIEGE_SIZE` (24) with two
 * ladders and a catapult is put on the threats system's arrivals, unwarned (the arrival path is the
 * threats system's own); from each of `BREAKERS_FLIER_DAYS`, by daylight, `BREAKERS_EAGLES` (2) hungry
 * crag eagles come two levels over the first fortress dwarf under the open sky (08 § Fliers; a blood
 * bat's roost is in cavern 2, which the three-year fortresses do not reach). The run stops at
 * `BREAKERS_TO_DAY`. For each run: the ladders' and the catapult's events (`SiegeFlierWatch`), the walls
 * and doors broken by anything, the eagles' dives and blows, and the dwarf deaths by day and by killer,
 * to `BREAKERS_OUT/<seed>@<shift>.json`. The run fails if the forced sieges brought no ladder up to the
 * walls (none raised, none dropped by its fallen carriers) or set no catapult, or the eagles made no dive:
 * the probe then judged nothing of them. A siege whose ladders' carriers all fell before raising one (on
 * `three-years-p2-3` at shift 0 the gallery shot them, and the catapult broke both gate doors) still counts.
 *
 * Run it at perils 2 and 4 when a change touches 18's breakers or 08's fliers (testing-strategy.md §
 * The breakers probe):
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=breakers
 *   gh workflow run measure.yml --ref <branch> -f suite=breakers -f probe_seeds='"three-years-p4-2@50"'
 *
 * Locally: `BREAKERS=1 BREAKERS_RUN=three-years-p4-1@0 npx vitest run -c vitest.perf.config.ts test/perf/breakers_probe.test.ts -t "breakers probe"`
 * (the `-t`: importing `three_years_seeds.test.ts` registers its twenty seeds in this file too).
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import { runThreeYearsSeed } from './three_years_seeds.test';
import { SiegeFlierWatch, type SiegeFlierFigures } from './siege_flier_watch';

const RUN = /^(.+)@(\d+)$/.exec(process.env['BREAKERS_RUN'] ?? 'three-years-p4-1@0')!;
const days = (key: string, fallback: string): number[] => (process.env[key] ?? fallback).split(',').filter((d) => d !== '').map(Number);
const SIEGE_DAYS = days('BREAKERS_SIEGE_DAYS', '250,300');
const FLIER_DAYS = days('BREAKERS_FLIER_DAYS', '230,280');
const SIEGE_SIZE = Number(process.env['BREAKERS_SIEGE_SIZE'] ?? 24);
const EAGLES = Number(process.env['BREAKERS_EAGLES'] ?? 2);
const TO_DAY = Number(process.env['BREAKERS_TO_DAY'] ?? 330);

export interface BreakersProbeResult {
  seed: string;
  shift: number;
  sieges: { day: number; tick: number }[];
  eagles: { day: number; ids: number[] }[];
  /** Walls and doors broken, by what broke them (`WallBroken` / `DoorBroken`'s `by`). */
  broken: { walls: Record<string, number>; doors: Record<string, number> };
  /** Locks picked by a picklock. */
  picked: number;
  dwarfDeathsByDay: Record<number, number>;
  dwarfDeaths: number;
  figures: SiegeFlierFigures;
}

class StopRun extends Error {}

describe('breakers probe: the catapult, the ladders and the hunting fliers over long play', () => {
  it.runIf(process.env['BREAKERS'] === '1')(`${RUN[1]} at shift ${RUN[2]}`, () => {
    const seed = RUN[1]!;
    const shift = Number(RUN[2]);
    const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? '4');
    let watch: SiegeFlierWatch | null = null;
    const result: Omit<BreakersProbeResult, 'figures'> = {
      seed, shift, sieges: [], eagles: [], broken: { walls: {}, doors: {} }, picked: 0, dwarfDeathsByDay: {}, dwarfDeaths: 0,
    };
    const bump = (r: Record<string, number>, k: string): void => { r[k] = (r[k] ?? 0) + 1; };
    try {
      runThreeYearsSeed(seed, peril, shift, (w) => {
        const world = w.game.world;
        const map = w.map;
        watch = new SiegeFlierWatch(w);
        const dwarf = w.game.registry.table('creatures').index('dwarf');
        const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
        world.onEvents((events) => {
          for (const e of events) {
            if (e.type === 'WallBroken') bump(result.broken.walls, String(e['by'] ?? '?'));
            if (e.type === 'DoorBroken') bump(result.broken.doors, String(e['by'] ?? '?'));
            if (e.type === 'LockPicked') result.picked += 1;
            if (e.type === 'CreatureDied' && e['species'] === dwarf) {
              result.dwarfDeaths += 1;
              result.dwarfDeathsByDay[day()] = (result.dwarfDeathsByDay[day()] ?? 0) + 1;
            }
          }
        });
        const threats = world.scheduler.byId('18') as unknown as { pendingArrivals: Record<string, unknown>[]; spec?: { civEdges?: { gloam?: string } } };
        const sieged = new Set<number>();
        const flown = new Set<number>();
        // Two levels over the first fortress dwarf under the open sky, by daylight; none while none is out.
        const eagleTile = (): number => {
          if (!w.readers.calendar.isDaylight) return -1;
          for (const id of world.entities.with(C.Labors)) {
            const q = world.entities.get(id, C.Position);
            if (!world.entities.alive(id) || q === undefined || world.entities.get(id, C.Creature)?.faction !== 'fortress') continue;
            if (!map.hasFlag(w.index(q.x, q.y, q.z), TileFlag.Outdoor) || q.z + 2 >= map.d) continue;
            const t = w.index(q.x, q.y, q.z + 2);
            if (map.kindAt(t) === TileKind.Open) return t;
          }
          return -1;
        };
        const base = world.step;
        world.step = function stepWithBreakers(this: typeof world): void {
          const d = day();
          const siegeDay = SIEGE_DAYS.find((s) => d >= s && !sieged.has(s));
          if (siegeDay !== undefined) {
            sieged.add(siegeDay);
            threats.pendingArrivals.push({ kind: 'siege', civ: 'gloam', size: SIEGE_SIZE, arrivalTick: w.tick + 1,
              edge: threats.spec?.civEdges?.gloam ?? 'n', warningEmitted: true, breakers: ['ladder', 'engine'] });
            result.sieges.push({ day: d, tick: w.tick });
          }
          const flierDay = FLIER_DAYS.find((s) => d >= s && !flown.has(s));
          if (flierDay !== undefined) {
            const at = eagleTile();
            if (at >= 0) {
              flown.add(flierDay);
              const ids: number[] = [];
              for (let k = 0; k < EAGLES; k += 1) {
                const id = w.spawnCreature('crag_eagle', at, 'wild');
                const wild = world.entities.get(id, C.Wild);
                if (wild !== undefined) world.entities.add(id, C.Wild, { ...wild, hungry: true, state: 'idle', stateUntil: 0 });
                ids.push(id);
              }
              result.eagles.push({ day: d, ids });
            }
          }
          base.call(world);
          if (w.tick >= TO_DAY * TICKS_PER_DAY) throw new StopRun('done');
        };
      });
    } catch (e) {
      if (!(e instanceof StopRun)) throw e;
    }
    const figures = (watch as SiegeFlierWatch | null)?.figures;
    expect(figures).toBeDefined();
    const out: BreakersProbeResult = { ...result, figures: figures! };
    const lastDeath = Object.keys(result.dwarfDeathsByDay).map(Number).sort((a, b) => b - a)[0];
    console.log(`[breakers_probe] ${seed}@${shift}: sieges ${result.sieges.map((s) => s.day).join(',')}, eagles ${result.eagles.map((e) => e.day).join(',')}; ` +
      `ladders ${JSON.stringify(figures!.ladders)}; engines ${JSON.stringify({ ...figures!.engines, taken: undefined })}; ` +
      `walls broken ${JSON.stringify(result.broken.walls)}, doors ${JSON.stringify(result.broken.doors)}, picked ${result.picked}; ` +
      `fliers ${JSON.stringify(figures!.fliers)}; dwarf deaths ${result.dwarfDeaths} (last day ${lastDeath ?? '-'}) by ${JSON.stringify(figures!.dwarfDeathsByKiller)}`);
    const dir = process.env['BREAKERS_OUT'] ?? 'out/breakers';
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${seed}@${shift}.json`, JSON.stringify(out, null, 2) + '\n');
    // What the probe is for: the forced sieges brought their breakers, and the eagles dove.
    if (result.sieges.length > 0) {
      expect(figures!.ladders.raised + figures!.ladders.dropped, 'a forced siege carried a ladder to the walls').toBeGreaterThan(0);
      expect(figures!.engines.set, 'a forced siege set its catapult').toBeGreaterThan(0);
    }
    if (result.eagles.length > 0) expect(Object.values(figures!.fliers.swoops).reduce((a, b) => a + b, 0), 'the eagles dove').toBeGreaterThan(0);
  }, 3 * 60 * 60_000);
});
