/**
 * T-1174: on a fortress with no tame animals (the played fixture) the Animals panel's Tame tab
 * showed its header over an empty box and its row actions as live key caps; the Wild tab the same.
 * An empty tab now says so in one dim line under its header, and its actions, with no row to act
 * on, are dim words: no key cap, no click (`panels.md` § Animals).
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

const ACTIONS = [/\[p\] pasture/u, /\[c\] cap/u, /\[t\] train/u, /\[h\] hunt toggle/u];

/** The rows of the screen that hold an animal action, and the key caps and clicks over them. */
function actionRows(s: Surface): { rows: number[]; caps: number; hits: number } {
  const rows = s.lines().flatMap((line, row) => ACTIONS.some((a) => a.test(line)) ? [row] : []);
  const caps = s.marks.filter((m) => m.kind === 'keycap' && rows.includes(m.rect.row)).length;
  const hits = s.hits.filter((h) => rows.includes(h.rect.row)).length;
  return { rows, caps, hits };
}

async function animals(display: 'graphics' | 'glyphs', keys: string[]): Promise<Game> {
  const options = display === 'graphics' ? { registry, font, display, keys } : { registry, keys };
  const { game } = await screenOfSave(blob, options);
  renderSettled(game);
  return game;
}

describe('T-1174 an empty Animals tab says so, and its actions are not live', () => {
  for (const display of ['graphics', 'glyphs'] as const) {
    it(`${display}: the Tame tab of a fortress with no tame animals`, async () => {
      const game = await animals(display, ['n']);
      expect(game.ui.panel).toBe('animals');
      const s = game.uiSurface as Surface;
      const text = s.lines().join('\n');
      expect(text).toContain('No tame animals.');
      const a = actionRows(s);
      expect(a.rows.length).toBe(3);
      expect(a.caps).toBe(0);
      expect(a.hits).toBe(0);
    }, 180_000);

    it(`${display}: the Wild tab with none seen`, async () => {
      const game = await animals(display, ['n', '2']);
      const s = game.uiSurface as Surface;
      expect(s.lines().join('\n')).toContain('No wild animals seen yet.');
      const a = actionRows(s);
      expect(a.rows.length).toBe(1);
      expect(a.caps).toBe(0);
      expect(a.hits).toBe(0);
    }, 180_000);
  }
});
