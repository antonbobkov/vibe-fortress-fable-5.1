/**
 * T-960: the creature view in graphics mode (24 § Graphical interface › Graphical layouts). The
 * same rows, words, links and keys as the glyph view, with its pictures as UI marks: the portrait
 * beside the pinned lines, the needs, skills and body parts as bars, the mood gauge, the "Helps:"
 * card and the gear icons. Every fact of the glyph view is in the graphics view's cells or in a
 * tooltip; the glyph view records none of the pictures.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { C } from '@core/components';
import { NEED_MAX } from '@core/constants';
import type { EntityId } from '@core/types';
import { drawCreatureView, LookScroll } from '@ui/panels/look';
import { meterRun, PORTRAIT_COLS, PORTRAIT_ROWS } from '@ui/panels/look-dwarf';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { surface } from '../ui-fixture';
import { dressDwarf, firstAnimal, spawnGloam } from './t960-creature-setup';

let game: Game;
let dwarf: EntityId = 0;
let animal: EntityId = 0;
let gloam: EntityId = 0;

const COLS = 36;
/** Rows enough that nothing scrolls, so every fact is drawn. */
const ROWS = 140;

function draw(id: EntityId, mode: 'glyphs' | 'graphics', rows = ROWS): { s: Surface; view: LookScroll } {
  const s = surface(COLS, rows);
  s.mode = mode;
  const ctx = game.fortress.ctx;
  const view = new LookScroll();
  drawCreatureView(s, { col: 0, row: 0, cols: COLS, rows }, ctx.readers, ctx.registry, ctx.strings, id, ctx.readers.entities.get(id, C.Position)?.z ?? 0, view);
  return { s, view };
}

/** The words of some text, counted: a meter's cells, the scroll arrows, commas and semicolons left out. */
function words(texts: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const text of texts) {
    for (const word of text.replace(/[▓░▲▼»]/g, ' ').split(/[\s,;]+/)) {
      if (word !== '') out.set(word, (out.get(word) ?? 0) + 1);
    }
  }
  return out;
}

function marks(s: Surface, kind: UiMark['kind']): UiMark[] {
  return s.marks.filter((m) => m.kind === kind);
}

describe('T-960 the creature view in graphics mode', () => {
  beforeAll(async () => {
    game = new Game({ canvas: new MockCanvas(), seed: 't960-gui-dwarf', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start({ embark: 'default' });
    dwarf = dressDwarf(game);
    animal = firstAnimal(game);
    gloam = spawnGloam(game);
  });

  it('every word of the glyph view is in the graphics view, in its cells or a tooltip', () => {
    for (const id of [dwarf, animal, gloam]) {
      const glyph = words(draw(id, 'glyphs').s.lines());
      const { s } = draw(id, 'graphics');
      const shown = words([...s.lines(), ...s.tooltips.map((t) => t.text)]);
      const missing = [...glyph].filter(([word, n]) => (shown.get(word) ?? 0) < n).map(([word]) => word);
      expect(missing, `creature ${id}`).toEqual([]);
    }
  });

  it('keeps the links, their order and every click of the glyph view', () => {
    for (const id of [dwarf, animal, gloam]) {
      const glyph = draw(id, 'glyphs');
      const gfx = draw(id, 'graphics');
      expect(gfx.view.links).toEqual(glyph.view.links);
      expect(gfx.s.hits.length).toBe(glyph.s.hits.length);
    }
  });

  it('records no picture in glyph mode', () => {
    for (const id of [dwarf, animal, gloam]) {
      const { s } = draw(id, 'glyphs');
      for (const kind of ['portrait', 'bar', 'card', 'icon'] as const) expect(marks(s, kind)).toEqual([]);
    }
  });

  it('puts the portrait at the top left, the pinned lines beside it', () => {
    for (const id of [dwarf, animal, gloam]) {
      const { s } = draw(id, 'graphics');
      const [portrait] = marks(s, 'portrait');
      expect(portrait).toMatchObject({ rect: { col: 1, row: 0, cols: PORTRAIT_COLS, rows: PORTRAIT_ROWS }, creature: id });
      const glyphLines = draw(id, 'glyphs').s.lines();
      const lines = s.lines();
      // The pinned lines move right by the portrait and a blank, in their order (a line too long beside
      // it wraps under itself: a Thane's identity line); the separator is under the portrait.
      const beside = lines.slice(0, PORTRAIT_ROWS + 1).map((line, row) => (row < PORTRAIT_ROWS ? line.slice(1 + PORTRAIT_COLS + 1) : line).trim()).join(' ');
      let from = 0;
      for (let row = 0; row < PORTRAIT_ROWS; row += 1) {
        const words = (glyphLines[row] ?? '').trim().slice(0, 12);
        const at = beside.indexOf(words, from);
        expect(at, `row ${row}`).toBeGreaterThanOrEqual(from);
        from = at + words.length;
      }
      expect(lines.findIndex((line) => line.includes('──'))).toBeGreaterThanOrEqual(PORTRAIT_ROWS);
    }
  });

  it("draws the needs as bars in their colour, each over its meter's cells", () => {
    const { s } = draw(dwarf, 'graphics');
    const needs = s.marks.filter((m): m is Extract<UiMark, { kind: 'bar' }> => m.kind === 'bar' && m.tone === 'need');
    expect(needs).toHaveLength(7);
    const values = game.host.world.entities.get(dwarf, C.Needs);
    expect(needs.map((m) => m.value).sort((a, b) => a - b)).toEqual(Object.values(values ?? {}).map((v) => Math.round(v as number)).sort((a, b) => a - b));
    for (const m of needs) {
      expect(m.max).toBe(NEED_MAX);
      const row = s.lines()[m.rect.row] ?? '';
      const run = meterRun(Array.from(row).slice(m.rect.col).join(''));
      expect(run).toEqual({ at: 0, cols: m.rect.cols });
    }
  });

  it("draws a skill's progress and a body part's health as bars, and the mood as a gauge", () => {
    const { s } = draw(dwarf, 'graphics');
    const bars = s.marks.filter((m): m is Extract<UiMark, { kind: 'bar' }> => m.kind === 'bar');
    expect(bars.filter((m) => m.tone === 'skill').length).toBeGreaterThanOrEqual(3);
    // The three skills the setup gave a quarter, a half and three quarters of the way.
    expect(bars.some((m) => m.tone === 'skill' && m.value > 0 && m.value < m.max)).toBe(true);
    // A wounded arm is a bad bar, a whole part a good one.
    expect(bars.some((m) => m.tone === 'bad' && m.value < m.max / 2)).toBe(true);
    expect(bars.some((m) => m.tone === 'good' && m.value === m.max)).toBe(true);
    const moodRow = s.lines().findIndex((line) => line.trimStart().startsWith('Mood:'));
    expect(bars.some((m) => m.rect.row === moodRow && m.max === 100)).toBe(true);
  });

  it('draws the "Helps:" under a thought on a card, under its key caps', () => {
    const { s } = draw(dwarf, 'graphics');
    const lines = s.lines();
    const helps = lines.findIndex((line) => line.trimStart().startsWith('Helps:'));
    expect(helps).toBeGreaterThan(0);
    const cards = marks(s, 'card');
    expect(cards).toHaveLength(1);
    const card = cards[0] as Extract<UiMark, { kind: 'card' }>;
    expect(card.rect.row).toBe(helps);
    expect(card.rect.rows).toBeGreaterThanOrEqual(2);
    // Recorded before the key cap of its [z], so the cap is drawn over it.
    const cap = s.marks.findIndex((m) => m.kind === 'keycap' && m.rect.row >= card.rect.row && m.rect.row < card.rect.row + card.rect.rows);
    expect(cap).toBeGreaterThan(s.marks.indexOf(card));
  });

  it('shows what the dwarf wears as item icons, each named in its tooltip', () => {
    const { s } = draw(dwarf, 'graphics');
    // The skill rows' own pictures (T-966) are the skills', not the gear's; an empty slot of the doll (T-987) holds no item.
    const icons = (marks(s, 'icon') as Extract<UiMark, { kind: 'icon' }>[]).filter((m) => !m.sprite.startsWith('icon:skill/') && !m.sprite.startsWith('icon:slot/'));
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.sprite).toMatch(/^item:/);
      // The item's name, as the Equipment or Wearing line (which may wrap it) names it.
      const tip = s.tooltipAt(icon.rect.col, icon.rect.row)?.text ?? '';
      const shown = words(s.lines());
      expect(tip).not.toBe('');
      for (const word of words([tip]).keys()) expect(shown.has(word), word).toBe(true);
    }
  });
});
