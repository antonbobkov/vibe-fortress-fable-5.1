/**
 * T-1454: `performance-budget.md` § Memory budget, the save's line, and § Generation budgets' save and
 * load times, held on the reference fortress (`reference-fortress.deepholm`): the save's sections
 * before compression within `SAVE_RAW_BUDGET_BYTES`, serialize and compress within 1 s, load within
 * 1.5 s. Measured 2026-12-22 (the save audit): 11.55 MB raw, 442 KB compressed, serialize 262 ms,
 * compress 83 ms, load 873 ms. Run by `measure.yml`'s `timing` suite.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections, loadGame, saveGame } from '@app/game-save';
import { writeSave } from '@app/save-manager';
import { compressor, noCompressor } from '@platform/compress';
import { REFERENCE_PATH } from './scripted-reference';

/** `performance-budget.md` § Memory budget: "Save (uncompressed) 16 MB". */
const SAVE_RAW_BUDGET_BYTES = 16 * 1024 * 1024;
const SAVE_MS = 1000;
const LOAD_MS = 1500;

const msSince = (t: bigint): number => Number(process.hrtime.bigint() - t) / 1e6;

describe('T-1454 the reference fortress\'s save within its budgets', () => {
  it('raw bytes, serialize and compress, and load', async () => {
    const blob = new Uint8Array(readFileSync(REFERENCE_PATH));
    const { game } = await loadGame(blob, { compress: compressor });
    let best = { saveMs: Infinity, loadMs: Infinity, raw: 0, compressed: 0 };
    // Three passes, the least time of each: the first pays for the code's warm-up.
    for (let pass = 0; pass < 3; pass += 1) {
      let t = process.hrtime.bigint();
      const sections = gameSections(game);
      const compressed = await writeSave(gameHeader(game, 'manual'), sections, compressor);
      const saveMs = msSince(t);
      t = process.hrtime.bigint();
      await loadGame(compressed, { registry: game.registry, compress: compressor });
      const loadMs = msSince(t);
      const raw = (await saveGame(game, { kind: 'manual', compress: noCompressor })).byteLength;
      best = { saveMs: Math.min(best.saveMs, saveMs), loadMs: Math.min(best.loadMs, loadMs), raw, compressed: compressed.byteLength };
    }
    console.log(`[save-budget] ${JSON.stringify(best)}`);
    expect(best.raw, 'save (uncompressed) bytes').toBeLessThanOrEqual(SAVE_RAW_BUDGET_BYTES);
    expect(best.saveMs, 'serialize and compress, ms').toBeLessThanOrEqual(SAVE_MS);
    expect(best.loadMs, 'load, ms').toBeLessThanOrEqual(LOAD_MS);
  }, 600_000);
});
