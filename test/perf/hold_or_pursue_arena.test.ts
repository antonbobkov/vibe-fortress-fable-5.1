/**
 * Hold or pursue: which order serves a squad better at the mouth of a gatehouse (16 § Squads). The army arena
 * (`t842_army_arena.test.ts`), every seed played once on each stance against the same raid. Observation only; not part
 * of `npm test`. Results: `reports/balance/2026-12-25-hold-or-pursue.md`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/hold_or_pursue_arena.test.ts \
 *     -f perf_env="HOP_N=40 HOP_FROM=0 HOP_RAIDS=p2-raid HOP_ARMIES=spears3,iron12"
 *
 * One JSON row a trial in `out/hold-or-pursue.jsonl`; the test prints the
 * paired differences (hold less pursue) with their 95% interval.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, it } from 'vitest';
import { armyTrial, type Trial } from './t842_army_arena.test';

const list = (name: string, otherwise: string): string[] => (process.env[name] ?? otherwise).split(',').filter((x) => x !== '');
const N = Number(process.env['HOP_N'] ?? 0);
const FROM = Number(process.env['HOP_FROM'] ?? 0);
const STANCES = list('HOP_STANCES', 'pursue,hold');

const FIGURES: Record<string, (t: Trial) => number> = {
  'dwarves dead': (t) => t.soldiersDead + t.marksDead + t.civiliansDead,
  'soldiers dead': (t) => t.soldiersDead,
  'marks dead': (t) => t.marksDead,
  'raiders dead': (t) => t.killed,
  'raiders fled': (t) => t.fled,
  'broken': (t) => (t.broken ? 1 : 0),
  'ticks to the end': (t) => t.brokeAt ?? t.ticks,
  'gate broken': (t) => (t.gateBroken ? 1 : 0),
  'loot': (t) => t.loot,
  'wrecked': (t) => t.wrecked,
  'struck': (t) => t.struck,
  'no answer': (t) => t.struckNoAnswer,
  'no foe held': (t) => t.struckNoFoe,
  'blows': (t) => t.blows,
};
const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / xs.length;
function half(xs: readonly number[]): number {
  const m = mean(xs);
  return (1.96 * Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1))) / Math.sqrt(xs.length);
}

describe.skipIf(N === 0)('hold or pursue at a gatehouse mouth', () => {
  for (const raid of list('HOP_RAIDS', 'p2-raid,p4-raid')) for (const army of list('HOP_ARMIES', 'spears3,iron12,iron12+marks')) {
    it(`${raid}, ${army}`, () => {
      mkdirSync('out', { recursive: true });
      const rows = STANCES.map((stance) => Array.from({ length: N }, (_, k) => {
        const row = armyTrial(raid, army, FROM + k, 'mouth', stance);
        appendFileSync('out/hold-or-pursue.jsonl', `${JSON.stringify(row)}\n`);
        return row;
      }));
      console.log(`${raid}, ${army}, n ${N} from ${FROM}: ${STANCES.join(' | ')} | difference (95%)`);
      for (const [name, of] of Object.entries(FIGURES)) {
        const cols = rows.map((r) => r.map(of));
        const d = (cols[1] ?? cols[0]!).map((x, k) => x - cols[0]![k]!);
        console.log(`  ${name}: ${cols.map((c) => mean(c).toFixed(2)).join(' | ')} | ${mean(d).toFixed(2)} ± ${half(d).toFixed(2)}`);
      }
    }, 10_000_000);
  }
});
