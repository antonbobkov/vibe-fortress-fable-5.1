/**
 * UI sweep (reports/audits/2026-12-13-ui-sweep.md): small fixes found by opening every screen and
 * panel in graphics mode.
 * - The Mood panel's "Helps:" lines name keys (`meeting area [z]`, `see Stocks [s]`): in graphics
 *   mode they are key caps, as a hint's are (24 § Graphical interface › Marks); glyph mode is as before.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave } from '@app/screenshot';
import { loadContent } from '@content/loader';
import type { Surface } from '@ui/surface';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

/** Each `[k]` key of the "Helps:" text in the panel's rows, and whether a key cap mark covers it. */
function helpsKeys(s: Surface): { at: string; capped: boolean }[] {
  const out: { at: string; capped: boolean }[] = [];
  s.lines().forEach((line, row) => {
    for (const m of line.matchAll(/\[[a-z]\]/gu)) {
      const col = Array.from(line.slice(0, m.index)).length;
      // Only the dim helps text: the panel's own captions ([Enter] holders, [s] sort) are caps already.
      if (!/Helps:|meeting area|see Stocks|where/u.test(line)) continue;
      const capped = s.marks.some((k) => k.kind === 'keycap' && k.rect.row === row && k.rect.col === col);
      out.push({ at: `${row}:${col} ${m[0]}`, capped });
    }
  });
  return out;
}

describe('UI sweep: the Mood panel\'s helps lines draw their keys as caps in graphics mode', () => {
  it('graphics: every [k] of a helps line is a key cap', async () => {
    const { game } = await screenOfSave(blob, { registry, font, display: 'graphics', keys: ['e'] });
    renderSettled(game);
    const keys = helpsKeys(game.uiSurface as Surface);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((k) => !k.capped)).toEqual([]);
  }, 180_000);

  it('glyph mode: the helps lines record no key caps', async () => {
    const { game } = await screenOfSave(blob, { registry, keys: ['e'] });
    renderSettled(game);
    const keys = helpsKeys(game.uiSurface as Surface);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((k) => k.capped)).toEqual([]);
  }, 180_000);
});
