/**
 * T-1825: who dies, and how the soldiers bear it, when a foe inside the doors ends the breaks, the meals and the walk to bed of
 * the soldiers on duty (16 § Squads, a foe inside the doors)? Each hall of the three-year script plays its first year once with every
 * arm: `off` and `on`. The player is T-1716's: no alert and no order to a squad, and the squads on Active, at their barracks, in danger.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1825_inside_probe.test.ts -f max_parallel=8 \
 *     -f cases='["T1825_HALLS=p2-1@0,p3-1@0","..."]'
 */
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import type { Command, CommandResult } from '@core/commands';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';

const HALLS = (process.env['T1825_HALLS'] ?? '').split(',').filter((s) => s !== '');
const ARMS = (process.env['T1825_ARMS'] ?? 'off,on').split(',');
const ONE = process.env['T1825_ONE'] ?? '';
const DAYS = Number(process.env['T1825_DAYS'] ?? DAYS_PER_YEAR);
const OUT = 'out/t1825.jsonl';

const { ARM } = vi.hoisted(() => ({ ARM: (process.env['T1825_ONE'] ?? '').split(':')[1] ?? '' }));
vi.mock('@systems/combat/foe-inside', async (original) => {
  const real = await original<typeof import('@systems/combat/foe-inside')>();
  return ARM === 'off' ? { ...real, insideCall: (): 'none' => 'none' } : real;
});

function play(hall: string): object {
  const [seed = '', shift = '0'] = hall.split('@');
  const peril = Number(/^p(\d)/.exec(seed)?.[1] ?? 2);
  const w = threeYearsWorld(`three-years-${seed}`, peril);
  if (Number(shift) > 0) w.step(Number(shift));
  const world = w.game.world;
  const ent = world.entities;
  const real = world.applyCommand.bind(world);
  const modes = new Map<number, 'off' | 'train' | 'active'>();
  let danger = false;
  const squads = (): readonly number[] => ent.with(C.Squad);
  world.applyCommand = (cmd: Command): CommandResult => {
    if (cmd.type === 'SetAlert') { danger = danger || cmd['level'] === 'hearth'; return { ok: true }; }
    if (cmd.type === 'SquadOrder') return { ok: true };
    if (cmd.type === 'SetSquadMembers' && danger) return { ok: true };
    if (cmd.type === 'SetSquadMode') { modes.set(Number(cmd['squadId']), cmd['mode'] as 'off'); if (danger) return { ok: true }; }
    return real(cmd);
  };
  const soldiers = { dead: 0, byFoe: 0 };
  const dwarves = { dead: 0, byFoe: 0 };
  let foes = 0;
  const all = { n: 0, mood: 0, tired: 0, worn: 0, hungry: 0, thirsty: 0 };
  const tense = { n: 0, mood: 0, tired: 0, worn: 0, hungry: 0, thirsty: 0 };
  let called = 0;
  let fought = 0;
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  const hostiles = new Set<number>();
  /** Who was in a squad at the last look, some ticks ago: a death takes its dwarf off the roll before it is told. */
  let enlisted = new Set<number>();
  world.onEvents((events) => {
    for (const id of ent.with(C.Hostile)) hostiles.add(id);
    for (const e of events) {
      if (e.type === 'AttackResolved' && hostiles.has(Number(e['attackerId'])) && ent.get(Number(e['defenderId']), C.Creature)?.faction === 'fortress') fought = w.tick;
      if (e.type === 'SoldierCalled') called += 1;
      if (e.type !== 'CreatureDied') continue;
      const id = Number(e['id']);
      if (hostiles.has(id)) { foes += 1; continue; }
      if (e['species'] !== dwarf || e['faction'] !== 'fortress') continue;
      const foe = hostiles.has(Number(e['killerId'] ?? 0));
      dwarves.dead += 1;
      if (foe) dwarves.byFoe += 1;
      if (!enlisted.has(id)) continue;
      soldiers.dead += 1;
      if (foe) soldiers.byFoe += 1;
    }
  });
  const state = setupThreeYearsFortress(w);
  const quiet = (): void => {
    enlisted = new Set(squads().flatMap((s) => ent.get(s, C.Squad)?.members ?? []));
    if (danger && w.tick - fought > TICKS_PER_DAY / 2 && !ent.with(C.Hostile).some((id) => ent.get(id, C.Hostile)?.partyId !== 0 && ent.get(id, C.Hostile)?.stealthed !== true)) danger = false;
    // How the soldiers bear it: their mood, and how many are tired past the hold mark, at every look; and in danger alone.
    for (const id of enlisted) {
      const rest = ent.get(id, C.Needs)?.rest ?? 0;
      const { hunger = 0, thirst = 0 } = ent.get(id, C.Needs) ?? {};
      const mood = ent.get(id, C.Mood)?.value ?? 0;
      for (const t of danger ? [all, tense] : [all]) { t.n += 1; t.mood += mood; if (rest >= 75) t.tired += 1; if (rest >= 90) t.worn += 1; if (hunger >= 85) t.hungry += 1; if (thirst >= 85) t.thirsty += 1; }
    }
    for (const s of squads()) {
      const want = danger ? 'active' : modes.get(s) ?? 'off';
      if (ent.get(s, C.Squad)?.mode !== want) real({ type: 'SetSquadMode', squadId: s, mode: want });
    }
  };
  while (w.tick < DAYS * TICKS_PER_DAY) {
    playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, DAYS * TICKS_PER_DAY - w.tick), quiet);
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  }
  return { hall, arm: ARM, soldiers, dwarves, foes, called, all, tense, pop: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
    enlisted: squads().reduce((n, s) => n + (ent.get(s, C.Squad)?.members.length ?? 0), 0) };
}

describe('T-1825: a foe inside the doors', () => {
  it.runIf(ONE !== '')('plays one hall in one arm', () => {
    const log = console.log;
    console.log = (): void => {};
    let r: object;
    try { r = play(ONE.split(':')[0]!); } catch (e) { r = { hall: ONE, arm: ARM, error: String(e).slice(0, 300) }; } finally { console.log = log; }
    mkdirSync('out', { recursive: true });
    appendFileSync(OUT, `${JSON.stringify(r)}\n`);
    console.log(`[t1825] ${JSON.stringify(r)}`);
  });

  it.runIf(HALLS.length > 0 && ONE === '')('plays the halls in every arm, four at once', async () => {
    const queue = HALLS.flatMap((h) => ARMS.map((a) => `${h}:${a}`));
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const env = { ...process.env, T1825_ONE: one };
        await new Promise<void>((done) => {
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/t1825_inside_probe.test.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
          child.stdout.on('data', (d: Buffer) => { for (const l of String(d).split('\n')) if (l.includes('[t1825]')) console.log(l); });
          child.stderr.resume();
          child.on('close', () => done());
        });
      }
    }));
  });
});
