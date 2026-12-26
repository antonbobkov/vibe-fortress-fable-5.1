/**
 * T-1716: do fewer die when the soldiers of an active squad are kept from their beds and their ale while raiders are on the map
 * (16 § Squads, up for a raid)? Each hall of the three-year script plays its first year once with every arm: `off` and `on`.
 *
 * The player is T-1696's: he raises no alert and gives no order to a squad; when the script would raise Hearth he puts the squads
 * on Active, on their barracks, and off it when no foe has gone for anybody for half a day.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1716_up_probe.test.ts -f max_parallel=8 \
 *     -f cases='["T1716_HALLS=p2-1@0,p3-1@0","..."]'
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

const HALLS = (process.env['T1716_HALLS'] ?? '').split(',').filter((s) => s !== '');
const ARMS = (process.env['T1716_ARMS'] ?? 'off,on').split(',');
const ONE = process.env['T1716_ONE'] ?? '';
const DAYS = Number(process.env['T1716_DAYS'] ?? DAYS_PER_YEAR);
const OUT = 'out/t1716.jsonl';

const { ARM } = vi.hoisted(() => ({ ARM: (process.env['T1716_ONE'] ?? '').split(':')[1] ?? '' }));
vi.mock('@systems/combat/raid-watch', async (original) => {
  const real = await original<typeof import('@systems/combat/raid-watch')>();
  return ARM === 'off' ? { ...real, raidCall: (): 'none' => 'none' } : real;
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
  const all = { n: 0, mood: 0, tired: 0, worn: 0 };
  const tense = { n: 0, mood: 0, tired: 0, worn: 0 };
  let fought = 0;
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  const hostiles = new Set<number>();
  /** Who was in a squad at the last look, some ticks ago: a death takes its dwarf off the roll before it is told. */
  let enlisted = new Set<number>();
  world.onEvents((events) => {
    for (const id of ent.with(C.Hostile)) hostiles.add(id);
    for (const e of events) {
      if (e.type === 'AttackResolved' && hostiles.has(Number(e['attackerId'])) && ent.get(Number(e['defenderId']), C.Creature)?.faction === 'fortress') fought = w.tick;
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
      const mood = ent.get(id, C.Mood)?.value ?? 0;
      for (const t of danger ? [all, tense] : [all]) { t.n += 1; t.mood += mood; if (rest >= 75) t.tired += 1; if (rest >= 90) t.worn += 1; }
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
  return { hall, arm: ARM, soldiers, dwarves, foes, all, tense, pop: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
    enlisted: squads().reduce((n, s) => n + (ent.get(s, C.Squad)?.members.length ?? 0), 0) };
}

describe('T-1716: up for a raid', () => {
  it.runIf(ONE !== '')('plays one hall in one arm', () => {
    const log = console.log;
    console.log = (): void => {};
    let r: object;
    try { r = play(ONE.split(':')[0]!); } catch (e) { r = { hall: ONE, arm: ARM, error: String(e).slice(0, 300) }; } finally { console.log = log; }
    mkdirSync('out', { recursive: true });
    appendFileSync(OUT, `${JSON.stringify(r)}\n`);
    console.log(`[t1716] ${JSON.stringify(r)}`);
  });

  it.runIf(HALLS.length > 0 && ONE === '')('plays the halls in every arm, four at once', async () => {
    const queue = HALLS.flatMap((h) => ARMS.map((a) => `${h}:${a}`));
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const env = { ...process.env, T1716_ONE: one };
        await new Promise<void>((done) => {
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/t1716_up_probe.test.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
          child.stdout.on('data', (d: Buffer) => { for (const l of String(d).split('\n')) if (l.includes('[t1716]')) console.log(l); });
          child.stderr.resume();
          child.on('close', () => done());
        });
      }
    }));
  });
});
