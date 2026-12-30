/**
 * What the hourly look at cut-off work costs (T-1867): one year of a save, and at the end of every four weeks of it the
 * same `TICKS` ticks played on with the look and without it, in turns, each tick by its quickest pass.
 *
 *   npx esbuild test/perf/cut-off-cost.ts --bundle --platform=node --format=esm --outfile=out/scratch/cost.mjs
 *   node out/scratch/cost.mjs a.deepholm [weeks] [ticks] [passes]
 */
import { readFileSync } from 'node:fs';
import { loadGame, saveGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';

interface Board { setCutOffAside: () => void; jobs: ReadonlyMap<number, { state: string }> }
const [path = '', weeks = '16', span = '4000', turns = '3'] = process.argv.slice(2);
const TICKS = Number(span);
const board = (g: HeadlessGame): Board => g.world.services.jobs as unknown as Board;
const open = async (bytes: Uint8Array): Promise<HeadlessGame> => (await loadGame(bytes)).game;
const median = (v: number[]): number => v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;
const held = (g: HeadlessGame): string => {
  const jobs = [...board(g).jobs.values()];
  return `${g.world.entities.with(C.Labors).length} dwarves, ${g.world.entities.count} entities, jobs ${jobs.length} (${jobs.filter((j) => j.state === 'open').length} open, ${jobs.filter((j) => j.state === 'blocked').length} blocked)`;
};

async function timed(bytes: Uint8Array, look: boolean, best: Float64Array): Promise<void> {
  const g = await open(bytes);
  if (!look) board(g).setCutOffAside = () => undefined;
  for (let k = 0; k < TICKS; k += 1) {
    const from = performance.now();
    g.step(1);
    best[k] = Math.min(best[k] as number, performance.now() - from);
  }
}

const start = new Uint8Array(readFileSync(path));
const withLook = await open(start);
const without = await open(start);
board(without).setCutOffAside = () => undefined;
for (let w = 0; w <= Number(weeks); w += 4) {
  if (w > 0) for (const g of [withLook, without]) g.step(28 * TICKS_PER_DAY);
  console.log(`week ${w} with: ${held(withLook)}\nweek ${w} without: ${held(without)}`);
  const bytes = await saveGame(withLook, { kind: 'manual', ...(withLook.worldMap === null ? {} : { worldMap: withLook.worldMap }) } as never);
  const first = withLook.world.calendar.tick;
  const on = new Float64Array(TICKS).fill(Infinity);
  const off = new Float64Array(TICKS).fill(Infinity);
  for (let k = 0; k < Number(turns); k += 1) for (const look of k % 2 === 0 ? [true, false] : [false, true]) await timed(bytes, look, look ? on : off);
  for (const [kind, is] of [['hour', true], ['other', false]] as const) {
    const pick = (v: Float64Array): number[] => [...v].filter((_, k) => ((first + k) % TICKS_PER_HOUR === 0) === is);
    const [a, b] = [pick(on), pick(off)];
    const mean = (v: number[]): number => v.reduce((s, x) => s + x, 0) / v.length;
    console.log(`COST week ${w} ${kind}: median ${median([...a]).toFixed(3)} with, ${median([...b]).toFixed(3)} without; mean ${mean(a).toFixed(3)} with, ${mean(b).toFixed(3)} without (${a.length} ticks)`);
  }
}
