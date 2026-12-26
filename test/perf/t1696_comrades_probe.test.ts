/**
 * T-1696: do more soldiers die when an active squad sets out for a comrade who is fought (16 § Squads, to a comrade)?
 * Each hall of the three-year script plays its first year once with every arm: `off`, and the rule with the odds of its name.
 *
 * The script answers every danger with the Hearth alert, under which nobody goes. Here its player is another one, the same in every
 * arm: he raises no alert and gives no order to a squad; when the script would raise Hearth he puts the squads on Active, on their
 * barracks, and off it when no foe has gone for anybody for half a day.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1696_comrades_probe.test.ts -f max_parallel=8 \
 *     -f cases='["T1696_HALLS=p2-1@0,p3-1@0 T1696_ARMS=off,150,100","..."]'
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

const HALLS = (process.env['T1696_HALLS'] ?? '').split(',').filter((s) => s !== '');
const ARMS = (process.env['T1696_ARMS'] ?? 'off,150').split(',');
const ONE = process.env['T1696_ONE'] ?? '';
const DAYS = Number(process.env['T1696_DAYS'] ?? DAYS_PER_YEAR);
const OUT = 'out/t1696.jsonl';

const { ARM, trips } = vi.hoisted(() => ({ ARM: (process.env['T1696_ONE'] ?? '').split(':')[1] ?? '', trips: { ticks: 0, trips: 0, last: -1e9 } }));
vi.mock('@systems/combat/constants', async (original) => ({ ...(await original<object>()), ...(ARM === '' || ARM === 'off' ? {} : { COMRADE_ODDS_PERCENT: Number(ARM) }) }));
vi.mock('@systems/combat/to-comrade', async (original) => {
  const real = await original<typeof import('@systems/combat/to-comrade')>();
  return { ...real, stepToComrades: (...a: Parameters<typeof real.stepToComrades>): ReturnType<typeof real.stepToComrades> => {
    const out = real.stepToComrades(...a);
    if (out.tiles.size > 0) {
      if (a[0].tick - trips.last > 50) trips.trips += 1;
      trips.last = a[0].tick;
      trips.ticks += 1;
    }
    return ARM === 'off' ? real.NOBODY : out;
  } };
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
  return { hall, arm: ARM, soldiers, dwarves, foes, trips: trips.trips, tripTicks: trips.ticks, pop: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
    enlisted: squads().reduce((n, s) => n + (ent.get(s, C.Squad)?.members.length ?? 0), 0) };
}

describe('T-1696: to a comrade', () => {
  it.runIf(ONE !== '')('plays one hall in one arm', () => {
    const log = console.log;
    console.log = (): void => {};
    let r: object;
    try { r = play(ONE.split(':')[0]!); } catch (e) { r = { hall: ONE, arm: ARM, error: String(e).slice(0, 300) }; } finally { console.log = log; }
    mkdirSync('out', { recursive: true });
    appendFileSync(OUT, `${JSON.stringify(r)}\n`);
    console.log(`[t1696] ${JSON.stringify(r)}`);
  });

  it.runIf(HALLS.length > 0 && ONE === '')('plays the halls in every arm, four at once', async () => {
    const queue = HALLS.flatMap((h) => ARMS.map((a) => `${h}:${a}`));
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const env = { ...process.env, T1696_ONE: one };
        await new Promise<void>((done) => {
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/t1696_comrades_probe.test.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
          child.stdout.on('data', (d: Buffer) => { for (const l of String(d).split('\n')) if (l.includes('[t1696]')) console.log(l); });
          child.stderr.resume();
          child.on('close', () => done());
        });
      }
    }));
  });
});
