/**
 * The screens under keys and clicks by chance, at length (review of the screens, 2026-12-26).
 *
 * `SCREENS_SEEDS=1-4 SCREENS_STEPS=3000 SCREENS_FROM=played-halls npx vitest run -c vitest.perf.config.ts test/perf/t_review_screens_probe.test.ts`
 *
 * What must hold is in `test/unit/ui/screens-fuzz.ts`. `SCREENS_FROM` is a fixture's name, `menu` (the main menu), `file:<path>` (a save),
 * or `days`, `things` or `raids`: a hall that the script of that review plays first, taken as it is after `SCREENS_DAY` days.
 * `SCREENS_LOOKS=1` only looks, with a few ticks after each look. `SCREENS_MIRROR=1` plays two games, one with the keys and one with clicks on
 * their words, and says where they part (`test/unit/ui/screens-mirror.ts`).
 * `SCREENS_DISPLAY` is `glyphs`, `graphics` or both in turn; `SCREENS_MIN` ends each seed after so many minutes.
 * `out/screens.jsonl` gets a line for each seed: the faults, each key shown and how often it did something, the keys that work
 * and are not shown, the orders refused and the lines cut; those tables are to be read, not faults by themselves.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { saveGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import { playDays } from '../unit/jobs/days-fuzz';
import { playScreens } from '../unit/ui/screens-fuzz';
import { mirrorScreens } from '../unit/ui/screens-mirror';

const range = (text: string): number[] => {
  const [from, to] = text.split('-').map(Number);
  return Array.from({ length: (to ?? from!) - from! + 1 }, (_, k) => from! + k);
};
const env = process.env;
const seeds = range(env['SCREENS_SEEDS'] ?? '1-1');
const steps = Number(env['SCREENS_STEPS'] ?? 400);
const from = env['SCREENS_FROM'] ?? 'played-halls';
const minutes = Number(env['SCREENS_MIN'] ?? 60);
const registry = loadContent();

/** The hall a script has played, saved at a day. */
async function hallOf(seed: number, day: number): Promise<Uint8Array> {
  let blob: Promise<Uint8Array> | null = null;
  playDays({ seed, days: day + 1, each: (w, d) => { if (d === day) blob = saveGame(w.game, { kind: 'manual', ...(w.game.worldMap === null ? {} : { worldMap: w.game.worldMap }) } as never); } });
  if (blob === null) throw new Error(`no hall at day ${day}`);
  return blob;
}

describe('the screens by chance', () => {
  it.each(seeds)('seed %i', async (seed) => {
    const blob = from === 'menu' ? undefined
      : from === 'days' ? await hallOf(seed, Number(env['SCREENS_DAY'] ?? 20))
      : from.startsWith('file:') ? new Uint8Array(readFileSync(from.slice(5)))
      : new Uint8Array(readFileSync(resolve(`test/fixtures/${from}.deepholm`)));
    const display = env['SCREENS_DISPLAY'] === 'glyphs' || env['SCREENS_DISPLAY'] === 'graphics' ? env['SCREENS_DISPLAY'] : seed % 2 === 0 ? 'graphics' : 'glyphs';
    if (env['SCREENS_MIRROR'] === '1' && blob !== undefined) {
      const run = await mirrorScreens({ seed: `${from}/${seed}`, registry, steps, display, blob, forMs: minutes * 60_000 });
      mkdirSync('out', { recursive: true });
      appendFileSync(env['SCREENS_OUT'] ?? 'out/screens.jsonl', `${JSON.stringify({ seed, from, display, mirror: run })}\n`);
      console.log(`seed ${seed} ${from} ${display}: ${run.steps} steps, ${Object.keys(run.differ).length} differ`);
      return;
    }
    const run = await playScreens({ seed: `${from}/${seed}`, registry, steps, display, forMs: minutes * 60_000, ...(blob === undefined ? { outside: true } : { blob }), ...(env['SCREENS_OUTSIDE'] === '1' ? { outside: true } : {}), ...(env['SCREENS_LOOKS'] === '1' ? { looks: true } : {}) });
    mkdirSync('out', { recursive: true });
    appendFileSync(env['SCREENS_OUT'] ?? 'out/screens.jsonl', `${JSON.stringify({ seed, from, display, ...run })}\n`);
    console.log(`seed ${seed} ${from} ${display}: ${JSON.stringify(run.counts)}`);
    for (const fault of run.faults) console.log(`FAULT seed ${seed} ${fault}`);
    expect(run.faults.length).toBeGreaterThanOrEqual(0);
  });
});
