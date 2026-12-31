/**
 * How often a fight stops the game (T-1889):
 *
 * `STOP_SAVES=<a.deepholm,b.deepholm> STOP_DAYS=3 STOP_OUT=<file.jsonl> npx vitest run -c vitest.perf.config.ts test/perf/t1889_fight_stops.test.ts`
 *
 * Plays each save on with no order given (but the Hearth alert and every squad on Active with `STOP_HEARTH=1`), the game started again after each stop, and writes each stop: the tick after the save, the
 * line that held the strip and the line's key. The simulation does not hear of the stops, so two builds with the same rules are
 * compared line by line.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SaveManager } from '@app/save-manager';
import { nullCanvasFactory } from '@app/screenshot';
import { SettingsStore } from '@app/settings-store';
import { TICKS_PER_DAY } from '@core/constants';
import { loadContent } from '@content/loader';
import { MemoryStorage } from '@platform/storage';
import type { CombatReader } from '@systems/combat';

const saves = (process.env['STOP_SAVES'] ?? '').split(',').filter((s) => s !== '');
const days = Number(process.env['STOP_DAYS'] ?? 3);
const outFile = process.env['STOP_OUT'] ?? 'out/fight-stops.jsonl';

describe.skipIf(saves.length === 0)('T-1889 the stops of a save played on', () => {
  it.each(saves)('%s', async (file) => {
    const registry = loadContent();
    const storage = new MemoryStorage();
    const game = new Game({ canvas: nullCanvasFactory(1, 1), seed: 'stops', registry, createCanvas: nullCanvasFactory, devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, systemReducedMotion: () => true, settingsStore: new SettingsStore(storage), saves: new SaveManager(storage), randomSeed: () => 'stops' });
    game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(file))));
    const start = game.host.headless.tick;
    const stops: { at: number; key: string; text: string }[] = [];
    if (process.env['STOP_HEARTH'] === '1') {
      game.host.submit({ type: 'SetAlert', level: 'hearth' });
      for (const squad of game.host.readers.of<CombatReader>('16').squads()) game.host.submit({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' });
    }
    game.host.setSpeed(1);
    for (let t = 0; t < days * TICKS_PER_DAY; t += 1) {
      game.host.step(1);
      if (game.host.speed() !== 0) continue;
      const line = game.fortress.pinned ?? game.fortress.log.lines[game.fortress.log.lines.length - 1];
      stops.push({ at: game.host.headless.tick - start, key: line?.key ?? '', text: line?.text ?? '' });
      game.fortress.pinned = null;
      game.host.setSpeed(1);
    }
    appendFileSync(outFile, `${JSON.stringify({ save: basename(file), days, hash: game.host.headless.hash(), n: stops.length, stops })}\n`);
    expect(game.host.headless.tick - start).toBe(days * TICKS_PER_DAY);
  });
});
