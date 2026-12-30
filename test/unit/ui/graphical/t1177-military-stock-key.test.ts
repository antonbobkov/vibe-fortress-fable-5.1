/**
 * T-1177: the line under a squad's armed line that says what to do when the stock has no weapon
 * for it (`panels.md` § Military) names a way to Orders that works with Military open. Military
 * binds `o` itself (`[o] Off`), and a panel's own letters come first, so the line names `[Esc]`
 * then `[o]`; a click on either opens Orders.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave } from '@app/screenshot';
import { loadContent } from '@content/loader';
import type { Command } from '@core/commands';
import type { Game } from '@app/game';
import type { Surface } from '@ui/surface';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));
const DISPLAYS = ['graphics', 'glyphs'] as const;

async function open(display: (typeof DISPLAYS)[number]): Promise<Game> {
  const options = display === 'graphics' ? { registry, font, display } : { registry };
  const { game } = await screenOfSave(blob, options);
  renderSettled(game);
  return game;
}

/** How the line begins: with nothing free, or with bows alone free for a squad that is not a ranged one (this save's; play-test 65). */
const BEGINS = /No free|Free in store: only/u;

/** The stock line as shown, its wrapped rows joined: from its first words to "buy one.". */
function stockLine(game: Game): { readonly text: string; readonly rows: number[] } {
  const lines = (game.uiSurface as Surface).lines();
  const first = lines.findIndex((l) => BEGINS.test(l));
  expect(first, 'the stock line shows').toBeGreaterThanOrEqual(0);
  const rows = [first];
  while (!(lines[rows[rows.length - 1] as number] as string).includes('buy one.')) rows.push((rows[rows.length - 1] as number) + 1);
  // The sidebar's part of each row: from the column the line starts at.
  const col = Array.from((lines[first] as string).slice(0, (lines[first] as string).search(BEGINS))).length;
  return { text: rows.map((r) => Array.from(lines[r] as string).slice(col).join('').replace(/│.*$/u, '').trim()).join(' '), rows };
}

/** The keys a caption names, in order, as key events name them. */
function namedKeys(text: string): string[] {
  return Array.from(text.slice(text.indexOf('order one')).matchAll(/\[([^\]\s]+)\]/gu), (m) => m[1] as string);
}

describe('T-1177 Military\'s stock line names a way to Orders that works from Military', () => {
  for (const display of DISPLAYS) {
    it(`${display}: the keys it names reach Orders and leave the squad's mode as it was`, async () => {
      const game = await open(display);
      game.fortress.openPanel('military');
      renderSettled(game);
      const { text } = stockLine(game);
      const keys = namedKeys(text);
      expect(keys.length, text).toBeGreaterThan(0);
      const sent: Command[] = [];
      const spy = vi.spyOn(game.host, 'submit').mockImplementation((c: Command) => { sent.push(c); return true; });
      for (const key of keys) {
        game.handleKey({ key, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
        renderSettled(game);
      }
      spy.mockRestore();
      expect(game.ui.panel, text).toBe('orders');
      expect(sent.filter((c) => c.type === 'SetSquadMode'), text).toEqual([]);
    }, 180_000);

    it(`${display}: a click on each key cap of the line opens Orders`, async () => {
      const game = await open(display);
      for (const cap of ['[Esc]', '[o]']) {
        game.fortress.openPanel('military');
        renderSettled(game);
        const { rows } = stockLine(game);
        const lines = (game.uiSurface as Surface).lines();
        const row = rows.find((r) => (lines[r] as string).includes(cap)) as number;
        expect(row, cap).toBeDefined();
        const line = lines[row] as string;
        const col = Array.from(line.slice(0, line.indexOf(cap))).length + Math.floor(cap.length / 2);
        const c = game.cellCenter(col, row);
        const a = { x: c.x, y: c.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
        game.pointerMove(a);
        game.pointerDown(a);
        game.pointerUp(a);
        renderSettled(game);
        expect(game.ui.panel, cap).toBe('orders');
      }
    }, 180_000);
  }
});
