/**
 * Saves of earlier weeks on today's code (review of the screens, 2026-12-26):
 *
 * `OLD_SAVES=<folder with .deepholm files> OLD_PART=0/1 OLD_DAYS=2 OLD_STEPS=200 npx vitest run -c vitest.perf.config.ts test/perf/t_review_old_saves_probe.test.ts`
 *
 * Each save is loaded as the Load screen loads it; what its sections held and the loaded game does not is listed (`lost`), and what
 * a save of the loaded game a tick later says anew (`told`: the log's lines of each day). It then runs some days, is saved and loaded
 * again, which must be the same world, and is played by keys and clicks by chance (`test/unit/ui/screens-fuzz.ts`). Reads the folder,
 * writes `out/old-saves.jsonl` only.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { gameSections, loadGame, roundTrip } from '@app/game-save';
import { Game } from '@app/game';
import { nullCanvasFactory } from '@app/screenshot';
import { readJsonSection, readSave, SaveManager } from '@app/save-manager';
import { SettingsStore } from '@app/settings-store';
import { TICKS_PER_DAY } from '@core/constants';
import { loadContent } from '@content/loader';
import { MemoryStorage } from '@platform/storage';
import { playScreens } from '../unit/ui/screens-fuzz';

const env = process.env;
const folder = env['OLD_SAVES'];
const [part, parts] = (env['OLD_PART'] ?? '0/1').split('/').map(Number) as [number, number];
const days = Number(env['OLD_DAYS'] ?? 2);
const steps = Number(env['OLD_STEPS'] ?? 200);
const registry = loadContent();
const outFile = env['OLD_OUT'] ?? 'out/old-saves.jsonl';
/** The saves an earlier run wrote of: a run cut short goes on where it was. */
const done = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter((l) => l !== '').map((l) => (JSON.parse(l) as { file: string }).file) : []);
const files = folder === undefined ? [] : readdirSync(folder, { recursive: true }).map(String).filter((f) => f.endsWith('.deepholm')).sort().filter((f, k) => k % parts === part && !done.has(f));

/** What `was` holds and `now` does not: each path once, rows of a list by their number. */
function lost(was: unknown, now: unknown, path: string, out: Map<string, string>): void {
  if (was === null || was === undefined || typeof was !== 'object') return;
  const shape = path.replace(/\d+/g, 'N');
  if (now === null || now === undefined || typeof now !== 'object') { if (!out.has(shape)) out.set(shape, `${path} ${JSON.stringify(was).slice(0, 120)}`); return; }
  if (Array.isArray(was)) {
    if ((now as unknown[]).length !== was.length) { if (!out.has(`${shape} length`)) out.set(`${shape} length`, `${path}: ${was.length} -> ${(now as unknown[]).length}`); return; }
    was.forEach((v, k) => lost(v, (now as unknown[])[k], `${path}.${k}`, out));
    return;
  }
  for (const [k, v] of Object.entries(was)) {
    if (!(k in now)) { if (!out.has(`${shape}.${k}`)) out.set(`${shape}.${k}`, `${path}.${k} ${JSON.stringify(v)?.slice(0, 120)}`); } else lost(v, (now as Record<string, unknown>)[k], `${path}.${k}`, out);
  }
}

describe.skipIf(files.length === 0)('old saves on this code', () => {
  it.each(files)('%s', async (file) => {
    const blob = new Uint8Array(readFileSync(join(folder!, file)));
    const out: Record<string, unknown> = { file };
    try {
      const raw = await readSave(blob);
      const loaded = await loadGame(blob, { registry });
      const gone = new Map<string, string>();
      const again = new Map(gameSections(loaded.game, { worldMap: loaded.worldMap } as never).map((s) => [s.name, s]));
      for (const name of ['entities', 'fortress', 'systems', 'queues', 'map.buildingAt']) {
        const was = raw.section(name);
        const now = again.get(name);
        if (was !== undefined && now !== undefined) lost(readJsonSection(was), readJsonSection(now), name, gone);
      }
      out['lost'] = [...gone.values()].slice(0, 60);
      const storage = new MemoryStorage();
      const game = new Game({ canvas: nullCanvasFactory(1, 1), seed: 'old', registry, createCanvas: nullCanvasFactory, devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, systemReducedMotion: () => true, settingsStore: new SettingsStore(storage), saves: new SaveManager(storage), randomSeed: () => 'old' });
      game.enterLoaded(await game.host.load(blob));
      game.render();
      const told: string[][] = [];
      const seen = new Set(game.fortress.log.lines.map((e) => e));
      const start = game.host.headless.tick;
      for (let day = 0; day < days && !game.host.viewOnly; day += 1) {
        for (let t = 0; t < TICKS_PER_DAY; t += 1) game.host.step(1);
        game.render();
        const fresh = game.fortress.log.lines.filter((e) => !seen.has(e));
        for (const e of fresh) seen.add(e);
        told.push(fresh.map((e) => `${e.tick - start} ${e.severity}: ${e.text}${e.count > 1 ? ` x${e.count}` : ''}`));
      }
      out['told'] = told;
      const twin = roundTrip(game.host.headless, game.host.worldMap === null ? {} : { worldMap: game.host.worldMap }).game;
      out['same'] = twin.hash() === game.host.headless.hash();
      twin.step(300);
      game.host.headless.step(300);
      out['sameLater'] = twin.hash() === game.host.headless.hash();
      const run = await playScreens({ seed: file, registry, blob, steps, display: file.length % 2 === 0 ? 'graphics' : 'glyphs' });
      Object.assign(out, { from: file, seed: 0, display: '', ...run });
    } catch (error) {
      out['threw'] = `${(error as Error).message} ${((error as Error).stack ?? '').split('\n').slice(1, 6).join(' ')}`;
    }
    mkdirSync('out', { recursive: true });
    appendFileSync(outFile, `${JSON.stringify({ faults: [], keys: {}, unshown: {}, refused: {}, cuts: {}, clipped: {}, twice: {}, slow: {}, counts: {}, ...out })}\n`);
    expect(out['threw']).toBeUndefined();
  });
});
