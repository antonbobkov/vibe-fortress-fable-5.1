/**
 * UI sweep (reports/audits/2026-12-13-ui-sweep.md): small fixes found by opening every screen and
 * panel in graphics mode.
 * - The Mood panel's "Helps:" lines name keys (`meeting area [z]`, `see Stocks [s]`): in graphics
 *   mode they are key caps, as a hint's are (24 § Graphical interface › Marks); glyph mode is as before.
 * - The Units panel's `[Enter] inspect  [l] labors` and `[c] center  [i] idle` rows were plain text: a
 *   click on them did nothing. Every action row is clickable (`panels.md`); each piece does what its key does.
 * - A panel taller than the sidebar's rows (Military at Interface size 1.5 on 1280 × 800) wrote past
 *   its last row: the status rows repainted the words, but the key caps, icons and click regions of
 *   the cut rows stayed, drawn as empty plates over the status bar. They are cut with the words.
 * - Settings › Keybindings' footer `[Enter] rebind  [Del] default  [d] all defaults  [Esc] Back` was
 *   dim text with bare brackets and no clicks, unlike the settings list's footer: its pieces are now
 *   buttons that do what their keys do, with key caps in graphics mode; glyph mode draws it as before.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave } from '@app/screenshot';
import { loadContent } from '@content/loader';
import type { Game } from '@app/game';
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

/** Click the middle of the first cell of `text` on the screen as drawn. */
function clickText(game: Game, text: string): void {
  const lines = (game.uiSurface as Surface).lines();
  const row = lines.findIndex((l) => l.includes(text));
  expect(row, text).toBeGreaterThanOrEqual(0);
  const line = lines[row] as string;
  const col = Array.from(line.slice(0, line.indexOf(text))).length + 1;
  const at = game.cellCenter(col, row);
  const a = { x: at.x, y: at.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
  game.pointerMove(a);
  game.pointerDown(a);
  game.pointerUp(a);
  renderSettled(game);
}

describe('UI sweep: the Units panel\'s action rows are clickable', () => {
  for (const display of ['graphics', 'glyphs'] as const) {
    it(`${display}: [i] idle filters, [c] center moves the view, [Enter] inspect opens Look, [l] the labor manager`, async () => {
      const options = display === 'graphics' ? { registry, font, display, keys: ['u'] } : { registry, keys: ['u'] };
      const { game } = await screenOfSave(blob, options);
      renderSettled(game);
      expect(game.fortress.units.idleOnly).toBe(false);
      clickText(game, '[i] idle');
      expect(game.fortress.units.idleOnly).toBe(true);
      clickText(game, '[i] idle');
      expect(game.fortress.units.idleOnly).toBe(false);

      game.mapView.centreOn({ x: 5, y: 5, z: game.ui.z }, true);
      renderSettled(game);
      const before = game.mapView.centre();
      clickText(game, '[c] center');
      expect(game.mapView.centre()).not.toEqual(before);

      clickText(game, '[Enter] inspect');
      expect(game.ui.panel).toBe('look');

      game.fortress.openPanel('units');
      renderSettled(game);
      clickText(game, '[l] labors');
      expect(game.screen).toBe('labor_manager');
    }, 180_000);
  }
});

describe('UI sweep: a panel cut at the sidebar\'s last row leaves no key caps or clicks below it', () => {
  it('Military at Interface size 1.5 on 1280 × 800: every key cap lies over its [k] text, none past the panel', async () => {
    const { game } = await screenOfSave(blob, { registry, font, display: 'graphics', width: 1280, height: 800 });
    game.changeSettings({ zoom: 1.5 });
    renderSettled(game);
    game.handleKey({ key: 'm', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    renderSettled(game);
    const s = game.uiSurface as Surface;
    expect(game.ui.panel).toBe('military');
    const panel = s.marks.find((m) => m.kind === 'panel' && m.title === 'Military');
    expect(panel).toBeDefined();
    // The panel is cut: the screen has fewer rows than it needs.
    expect(s.rows).toBeLessThan(40);
    const lines = s.lines();
    const ghosts = s.marks.filter((m) => m.kind === 'keycap').filter((m) => {
      const text = Array.from(lines[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).join('');
      return !/^\[.*\]$/u.test(text);
    });
    expect(ghosts.map((m) => m.rect)).toEqual([]);
  }, 180_000);
});

describe('UI sweep: the keybindings footer is buttons', () => {
  const press = (game: Game, key: string): void => { game.handleKey({ key, repeat: false, shift: false, ctrl: false, alt: false, meta: false }); renderSettled(game); };
  for (const display of ['graphics', 'glyphs'] as const) {
    it(`${display}: [Enter] rebind starts a capture, [Esc] Back leaves the editor, and graphics mode caps the keys`, async () => {
      const options = display === 'graphics' ? { registry, font, display } : { registry };
      const { game } = await screenOfSave(blob, options);
      game.openSettings();
      renderSettled(game);
      for (let k = 0; k < 10; k += 1) press(game, '↓');
      press(game, 'Enter');
      const s = (): Surface => game.uiSurface as Surface;
      expect(s().lines().some((l) => l.includes('[Enter] rebind'))).toBe(true);
      const row = s().lines().findIndex((l) => l.includes('[Enter] rebind'));
      const capped = s().marks.filter((m) => m.kind === 'keycap' && m.rect.row === row).length;
      expect(capped).toBe(display === 'graphics' ? 4 : 0);
      // The first binding (Esc) is fixed; the next one can be rebound.
      press(game, '↓');
      clickText(game, '[Enter] rebind');
      expect(s().lines().some((l) => l.includes('Press a key'))).toBe(true);
      clickText(game, '[Esc] cancel');
      clickText(game, '[Esc] Back');
      expect(s().lines().some((l) => l.includes('[Enter] rebind'))).toBe(false);
      expect(game.screen).toBe('settings');
    }, 180_000);
  }
});
