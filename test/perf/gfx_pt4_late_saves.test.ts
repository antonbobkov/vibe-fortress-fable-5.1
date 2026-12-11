/**
 * Graphics play-test 4: saves of a played fortress late in its second and third years, to look at
 * in graphics mode (the clip recorder and the graphics screenshot load them). The three-year
 * script's fortress is played as the sweep plays it, and saved on the days `GFX_PT4_DAYS` names and
 * at each party's arrival and `GFX_PT4_AFTER` ticks after it (the fight under way).
 *
 * A measurement, not a gate: it runs only with `GFX_PT4=1`. `GFX_PT4_SEED` (default
 * `three-years-p2-3`), `GFX_PT4_PERIL` (default 2), `GFX_PT4_DAYS` (comma-separated, default
 * `150,230,300`), `GFX_PT4_END` (the last day, default 336). It writes `out/gfx-pt4/<seed>-*.deepholm`
 * and `out/gfx-pt4/<seed>.log` (the parties and deaths, by day).
 *
 *   GFX_PT4=1 GFX_PT4_SEED=three-years-p4-1 GFX_PT4_PERIL=4 npx vitest run -c vitest.perf.config.ts test/perf/gfx_pt4_late_saves.test.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { saveGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const RUN = process.env['GFX_PT4'] === '1';
const SEED = process.env['GFX_PT4_SEED'] ?? 'three-years-p2-3';
const PERIL = Number(process.env['GFX_PT4_PERIL'] ?? 2);
const DAYS = (process.env['GFX_PT4_DAYS'] ?? '150,230,300').split(',').map(Number);
const END = Number(process.env['GFX_PT4_END'] ?? 336);
const AFTER = Number(process.env['GFX_PT4_AFTER'] ?? 300);
const OUT = 'out/gfx-pt4';

describe.runIf(RUN)('graphics play-test 4: late saves', () => {
  it('plays the fortress and saves it late', async () => {
    mkdirSync(OUT, { recursive: true });
    const w = threeYearsWorld(SEED, PERIL);
    const state = setupThreeYearsFortress(w);
    const log: string[] = [];
    const pending: Promise<void>[] = [];
    const save = (name: string): void => {
      const living = w.game.world.entities.with(C.Labors).length;
      log.push(`save ${name} at tick ${w.tick} (day ${Math.floor(w.tick / TICKS_PER_DAY) + 1}), ${living} with labors`);
      // The sections are encoded before saveGame's first await, so the save is of this tick.
      pending.push(saveGame(w.game, { kind: 'manual' }).then((bytes) => writeFileSync(`${OUT}/${SEED}-${name}.deepholm`, bytes)));
    };
    const arrivals: { tick: number; name: string }[] = [];
    w.game.world.onEvents((batch) => {
      for (const e of batch) {
        const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
        if (e.type === 'RaidArrived') {
          log.push(`day ${day} tick ${w.tick}: ${String(e['kind'])} of ${String(e['size'])} (${String(e['civ'] ?? e['civId'] ?? '')})`);
          arrivals.push({ tick: w.tick, name: `${String(e['kind'])}-d${day}` });
        } else if (e.type === 'RaidEnded') log.push(`day ${day}: party ${String(e['partyId'])} ended ${String(e['outcome'])}`);
        else if (e.type === 'CreatureDied' && e['faction'] === 'fortress') log.push(`day ${day}: fortress creature died (${String(e['cause'])})`);
        else if (e.type === 'ImmigrantsArrived') log.push(`day ${day}: ${String(e['count'])} immigrants`);
      }
    });
    const days = [...DAYS].sort((a, b) => a - b);
    const bootstrap = 20 * TICKS_PER_DAY;
    const end = END * TICKS_PER_DAY;
    const after: { tick: number; name: string }[] = [];
    let seen = 0;
    while (w.tick < end) {
      playThreeYears(w, state, Math.min(w.tick < bootstrap ? 100 : 300, end - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      for (; seen < arrivals.length; seen += 1) {
        const a = arrivals[seen]!;
        save(a.name);
        after.push({ tick: a.tick + AFTER, name: `${a.name}-later` });
      }
      while (after.length > 0 && w.tick >= after[0]!.tick) save(after.shift()!.name);
      while (days.length > 0 && w.tick >= (days[0]! - 1) * TICKS_PER_DAY) save(`day${days.shift()!}`);
    }
    save(`day${END}-end`);
    await Promise.all(pending);
    writeFileSync(`${OUT}/${SEED}.log`, log.join('\n'));
    console.log(log.join('\n'));
  }, 4 * 60 * 60 * 1000);
});
