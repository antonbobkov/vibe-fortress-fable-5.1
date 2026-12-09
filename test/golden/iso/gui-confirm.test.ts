/**
 * T-1020 picture golden `gui-confirm`: a confirmation over the fortress in graphics mode (24 §
 * Graphical interface › Menus and dialogs), its panel floating over the fortress, which is drawn
 * under it and dimmed. On the played fixture, the quick-load question. The map's own pixels round
 * the panel are left out (zeroed), so the map layers' tasks do not move it; the sidebar, the status
 * rows and the log, dimmed, and the dialog stay. See `gui-pictures.ts`.
 */

import { readFileSync } from 'node:fs';
import { afterEach, describe, vi } from 'vitest';
import { isBlankGlyph } from '@render/cellbuffer';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-1020 golden: a confirmation over the dimmed fortress', () => {
  pictureGolden('gui-confirm', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = graphicsGame('t1020-gui-confirm');
    game.changeSettings({ hints: false });
    game.enterLoaded(await game.host.load(new Uint8Array(readFileSync('test/fixtures/played-fortress.deepholm'))));
    game.render();
    game.confirm('c_quickload', {}, () => undefined);
    // The map's pixels out where the dialog's cells let the fortress show through.
    const rect = game.compositor.layout.map;
    const s = game.uiSurface;
    const cell = game.atlas.cellPx;
    const panels = (s?.marks ?? []).filter((m) => m.kind === 'panel').map((m) => m.rect);
    for (let row = rect.row; row < rect.row + rect.rows; row += 1) {
      for (let col = rect.col; col < rect.col + rect.cols; col += 1) {
        if (s === null) continue;
        const k = row * s.cols + col;
        const inPanel = panels.some((p) => col >= p.col && row >= p.row && col < p.col + p.cols && row < p.row + p.rows);
        if (inPanel || !isBlankGlyph(s.cells.glyph[k] as number) || s.cells.bg[k] !== s.theme.black) continue;
        canvas.ctx.clearRect(col * cell, row * cell, cell, cell);
      }
    }
    return { game, canvas, map: false };
  });
});
