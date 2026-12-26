/**
 * T-1727: do halls with a trapped gate live where those without fall, and do more dwarves die once a trap shakes a large party less?
 * The three-year script's halls (its own alerts and squads), `T1727_DAYS` days long. An arm is `<gate>/<rule>`: `plain`, the script's
 * gate, or `traps`, a trap on each of the six tiles before its two doors from day 50 on (four stone-fall, two weapon), and a rule of
 * `t1727_rule.ts`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1727_halls_probe.test.ts \
 *     -f perf_env="T1727_HALLS=p3-1@0,p3-2@0 T1727_ARMS=plain/game,traps/old,traps/game"
 */
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';

vi.mock('@systems/threats/morale', async (original) => (await import('./t1727_rule')).ruled(await original<typeof import('@systems/threats/morale')>()));

const HALLS = (process.env['T1727_HALLS'] ?? '').split(',').filter((s) => s !== '');
const ARMS = (process.env['T1727_ARMS'] ?? 'plain/game,traps/old,traps/game').split(',');
const ONE = process.env['T1727_ONE'] ?? '';
const DAYS = Number(process.env['T1727_DAYS'] ?? DAYS_PER_YEAR);
const OUT = 'out/t1727-halls.jsonl';
const TRAPS_FROM = 50 * TICKS_PER_DAY;

function play(hall: string, arm: string): object {
  const [gate = '', rule = ''] = arm.split('/');
  process.env['T1727_RULE'] = rule;
  const [seed = '', shift = '0'] = hall.split('@');
  const w = threeYearsWorld(`three-years-${seed}`, Number(/^p(\d)/.exec(seed)?.[1] ?? 2));
  if (Number(shift) > 0) w.step(Number(shift));
  const ent = w.game.world.entities;
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  /** What each foe came for, kept after it is gone. */
  const purpose = new Map<number, string>();
  const deaths: Record<string, number> = {};
  const parties: string[] = [];
  let springs = 0;
  w.game.world.onEvents((events) => {
    for (const id of ent.with(C.Hostile)) if (!purpose.has(id)) purpose.set(id, ent.get(ent.get(id, C.Hostile)!.partyId, C.Party)?.purpose ?? 'other foe');
    for (const e of events) {
      if (e.type === 'TrapTriggered') springs += 1;
      else if (e.type === 'RaidArrived' && (e['kind'] === 'raid' || e['kind'] === 'siege')) parties.push(`${String(e['kind'])} ${String(e['size'])}`);
      else if (e.type === 'RaidEnded' && purpose.size > 0 && (e['kind'] === undefined || e['kind'] === 'raid' || e['kind'] === 'siege')) parties.push(String(e['outcome']));
      else if (e.type === 'CreatureDied' && e['species'] === dwarf && e['faction'] === 'fortress') {
        const by = purpose.get(Number(e['killerId'] ?? 0)) ?? String(e['cause']);
        deaths[by] = (deaths[by] ?? 0) + 1;
      }
    }
  });
  const state = setupThreeYearsFortress(w);
  let trapped = false;
  const alive = (): number => ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
  while (w.tick < DAYS * TICKS_PER_DAY && alive() > 0) {
    playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, DAYS * TICKS_PER_DAY - w.tick));
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
    if (gate === 'traps' && !trapped && w.tick >= TRAPS_FROM && state.economy.phases.has('gate stood')) {
      trapped = true;
      for (const y of [state.cy + 4, state.cy + 8]) for (const dx of [5, 6, 7]) {
        const tile = w.index(state.cx + dx, y, state.z);
        try { w.build(dx === 6 ? 'weapon_trap' : 'stone_fall_trap', tile, dx === 6 ? 'iron' : 'granite'); } catch { /* a tile the script has built on */ }
      }
    }
  }
  return { hall, arm, days: Math.round(w.tick / TICKS_PER_DAY), trapped, springs, alive: alive(), dead: Object.values(deaths).reduce((a, n) => a + n, 0), deaths, parties, hash: w.hash() };
}

describe('T-1727: halls with and without a trapped gate', () => {
  it.runIf(ONE !== '')('plays one hall in one arm', () => {
    const log = console.log;
    console.log = (): void => {};
    const [hall = '', arm = ''] = ONE.split(':');
    let r: object;
    try { r = play(hall, arm); } catch (e) { r = { hall, arm, error: String(e).slice(0, 300) }; } finally { console.log = log; }
    mkdirSync('out', { recursive: true });
    appendFileSync(OUT, `${JSON.stringify(r)}\n`);
    console.log(`[t1727] ${JSON.stringify(r)}`);
  });
  it.runIf(HALLS.length > 0 && ONE === '')('plays the halls in every arm, four at once', async () => {
    const queue = HALLS.flatMap((h) => ARMS.map((a) => `${h}:${a}`));
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const env = { ...process.env, T1727_ONE: one };
        await new Promise<void>((done) => {
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/t1727_halls_probe.test.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
          child.stdout.on('data', (d: Buffer) => { for (const l of String(d).split('\n')) if (l.includes('[t1727]')) console.log(l); });
          child.stderr.resume();
          child.on('close', () => done());
        });
      }
    }));
  });
});
