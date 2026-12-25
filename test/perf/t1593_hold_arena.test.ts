/**
 * T-1593: what giving ground (16 § Squads) does for a squad on hold, each case played twice on the same seeds: `firm`,
 * where no soldier finds cover and hold is hold as before, and `cover`. Observation only; not part of `npm test`.
 *
 *  - `T1593_BEASTS`: the `gate` kind of `t1572_beasts.test.ts`, by `T1593_SQUADS`;
 *  - `T1593_RAIDS` against `T1593_ARMIES`: the army arena (`t842_army_arena.test.ts`) with its squads on hold.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1593_hold_arena.test.ts -f perf_env="T1593_N=24 T842_STANCE=hold"
 */
import { describe, it, vi } from 'vitest';
import type { ArenaSquad } from '../scenarios/wild-squad-arena';
import { report, visit } from './t1572_beasts.test';
import { armyTrial, type Trial } from './t842_army_arena.test';
import { appendFileSync, mkdirSync } from 'node:fs';

const mode = vi.hoisted(() => ({ firm: false }));
vi.mock('@systems/combat/constants', async (original) => {
  const real = await original<typeof import('@systems/combat/constants')>();
  return Object.defineProperty({ ...real }, 'COVER_STEPS', { enumerable: true, get: () => (mode.firm ? 0 : real.COVER_STEPS) });
});

const list = (name: string, otherwise: string): string[] => (process.env[name] ?? otherwise).split(',').filter((x) => x !== '');
const N = Number(process.env['T1593_N'] ?? 0);
const SQUADS = list('T1593_SQUADS', 'iron5,iron5-skilled,steel5') as ArenaSquad[];
const mean = (rows: readonly Trial[], of: (t: Trial) => number): string => (rows.reduce((a, t) => a + of(t), 0) / rows.length).toFixed(2);

function each<T>(play: (seed: number) => T, tell: (name: string, trials: T[]) => void): void {
  for (const firm of [true, false]) {
    mode.firm = firm;
    tell(firm ? 'firm' : 'cover', Array.from({ length: N }, (_, k) => play(k)));
  }
}

describe.skipIf(N === 0)('T-1593: a squad on hold under fire', () => {
  for (const species of list('T1593_BEASTS', 'hill_giant,rime_wyrm,hoard_drake,dawn_troll')) for (const squad of SQUADS) {
    it(`${species}, ${squad}`, () => each((k) => visit(species, squad, k, false, 'gate'), (how, trials) => report(`${how}: ${species}, squad ${squad}, gate`, trials)), 10_000_000);
  }
  for (const raid of list('T1593_RAIDS', 'p2-raid,p4-raid')) for (const army of list('T1593_ARMIES', 'spears3,iron12,iron12+marks')) {
    it(`${raid}, ${army}`, () => each((k) => armyTrial(raid, army, k), (how, trials) => {
      const line = `${how}: ${raid}, ${army}, hold: n ${trials.length}, broken ${mean(trials, (t) => (t.broken ? 1 : 0))}, loot ${mean(trials, (t) => t.loot)}, gate broken ${mean(trials, (t) => (t.gateBroken ? 1 : 0))}, soldiers dead ${mean(trials, (t) => t.soldiersDead)}, marks dead ${mean(trials, (t) => t.marksDead)}, civilians dead ${mean(trials, (t) => t.civiliansDead)}, raiders killed ${mean(trials, (t) => t.killed)} of ${mean(trials, (t) => t.hostiles)}, hits taken ${mean(trials, (t) => t.hitsTaken)}`;
      mkdirSync('out', { recursive: true });
      appendFileSync('out/t1593-hold.txt', `${line}\n`);
      console.log(line);
    }), 10_000_000);
  }
});
