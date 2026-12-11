/**
 * The graphics interface's text follow-ups (reports/audits/2026-12-10-graphics-interface-playtest.md):
 * - T-1077: the Load screen's preview is a picture in graphics mode, its cells map holes; glyph mode
 *   keeps the glyph thumbnail.
 * - T-1078: the legend of a fortress is dressed in graphics mode: the name and headings in the key
 *   colour, a rule after each heading and a blank row before it, icons before milestones and last
 *   words, a portrait before each deed; glyph mode's rows are as they were.
 * - T-1084: the world map's cursor is a thick `world_cursor` frame with a light fill that blinks.
 * - T-1085: a hint, a log line, a notification card and a tooltip draw their `[k]` keys as key caps
 *   in graphics mode; glyph mode's cells and marks are as they were.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { bytesToBase64 } from '@core/serialize';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { FLUID_ANIM_MS } from '@render/constants';
import { red, green, blue, type Rgb } from '@render/palette';
import { appearanceOf } from '@render/sprites/appearance';
import { generate } from '@systems/worldgen';
import type { LogLine } from '@ui/announcements';
import { drawLogPanel, drawLogStrip } from '@ui/panels/log';
import { decodeThumbnail, LoadScreen, previewCells, previewTilePx, previewTiles, type SaveListing } from '@ui/screens/load';
import { legendRows, legendRowsOf, LegendScreen, type LegendRecord } from '@ui/screens/legend';
import type { WorldMapScreen } from '@ui/screens/world_map';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { drawTooltip, label } from '@ui/widgets';
import { glyphs, palette, registry, strings, surface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);

afterEach(() => {
  vi.restoreAllMocks();
});

function newGame(mode: 'glyphs' | 'graphics'): { game: Game; canvas: RasterCanvas } {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed: 't-gui-text', registry, createCanvas: factory, devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return { game, canvas };
}

function pixel(canvas: RasterCanvas, x: number, y: number): Rgb {
  const at = (y * canvas.width + x) * 4;
  return ((canvas.data[at] as number) << 16) | ((canvas.data[at + 1] as number) << 8) | (canvas.data[at + 2] as number);
}

function marksOf(s: Surface, kind: UiMark['kind']): UiMark[] {
  return s.marks.filter((m) => m.kind === kind);
}

// ---------- T-1077 ----------

/** A 48 × 27 thumbnail of grass (`"` in green), a lone flower (`*` yellow) at (10, 10), a 3 × 3 wall (`#` grey) at (30, 5). */
function thumbnail(): NonNullable<SaveListing['thumbnail']> {
  const cols = 48;
  const rows = 27;
  const bytes = new Uint8Array(cols * rows * 10);
  const view = new DataView(bytes.buffer);
  const black = palette.color('black');
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const wall = c >= 30 && c < 33 && r >= 5 && r < 8;
      const flower = c === 10 && r === 10;
      const ch = wall ? '#' : flower ? '*' : '"';
      const fg = wall ? palette.color('gray') : flower ? palette.color('yellow') : palette.color('grass_green');
      const at = (r * cols + c) * 10;
      view.setUint16(at, glyphs.index(ch), true);
      view.setInt32(at + 2, fg, true);
      view.setInt32(at + 6, black, true);
    }
  }
  return { cols, rows, cells: bytesToBase64(bytes) };
}

function loadScreen(game: Game): LoadScreen {
  const thumb = thumbnail();
  const saves: SaveListing[] = [
    { id: 'manual-1', kind: 'manual', fortress: 'Emberhall', tick: 40000, population: 12, wealth: 6200, thumbnail: thumb },
    { id: 'auto-1', kind: 'auto', fortress: 'Emberhall', tick: 30000, population: 9, wealth: 5000, thumbnail: thumb },
  ];
  const none = (): void => undefined;
  return new LoadScreen({ saves: () => saves, load: none, remove: none, exportSave: none, importSave: none, back: none }, game.keymap, game.strings);
}

describe('T-1077 the Load screen\'s preview in graphics mode', () => {
  it('a lone thing on the ground is a dot on it; a thing among things is a tile; ground is its glyph\'s colour', () => {
    const cells = decodeThumbnail(thumbnail().cells);
    const tiles = previewTiles(cells, 48, (g) => glyphs.char(g), palette.color('black'));
    expect(tiles.dot[10 * 48 + 10]).toBe(palette.color('yellow'));
    expect(tiles.dot[6 * 48 + 31]).toBe(-1);
    expect(tiles.dot[0]).toBe(-1);
    // A wall tile is the wall's grey, laid over black; grass is green, never black.
    const wall = tiles.ground[6 * 48 + 31] as number;
    expect(red(wall)).toBeGreaterThan(64);
    const grass = tiles.ground[20 * 48 + 20] as number;
    expect(green(grass)).toBeGreaterThan(red(grass));
    expect(green(grass)).toBeGreaterThan(blue(grass));
  });

  it('graphics: the preview\'s cells are map holes in a framed box, and its picture is painted in them', () => {
    const { game, canvas } = newGame('graphics');
    game.pushScreen(loadScreen(game));
    game.render();
    const s = game.uiSurface as Surface;
    const lines = s.lines();
    const row = lines.findIndex((l) => l.includes('Emberhall'));
    const inner = previewCells(48, 27);
    const top = row + 2;
    for (let r = 0; r < inner.rows; r += 1) {
      for (let c = 0; c < inner.cols; c += 1) expect(s.cells.glyph[(top + r) * s.cols + 5 + c]).toBe(GLYPH_MAP_HOLE);
    }
    expect(marksOf(s, 'panel').some((m) => m.rect.col === 4 && m.rect.row === row + 1 && m.rect.cols === inner.cols + 2 && m.rect.rows === inner.rows + 2)).toBe(true);
    // The rows under it follow the box, not the 27 glyph rows.
    expect(lines.findIndex((l) => l.includes('(auto)'))).toBeLessThan(row + 1 + 27);
    // The wall's middle tile is painted grey at its place in the picture.
    const cell = game.atlas.cellPx;
    const k = previewTilePx(cell);
    const x0 = 5 * cell + Math.floor((inner.cols * cell - 48 * k) / 2);
    const y0 = top * cell + Math.floor((inner.rows * cell - 27 * k) / 2);
    const tiles = previewTiles(decodeThumbnail(thumbnail().cells), 48, (g) => glyphs.char(g), palette.color('black'));
    expect(pixel(canvas, x0 + 31 * k + 1, y0 + 6 * k + 1)).toBe(tiles.ground[6 * 48 + 31]);
    expect(pixel(canvas, x0 + 10 * k + Math.floor(k / 2), y0 + 10 * k + Math.floor(k / 2))).toBe(palette.color('yellow'));
  });

  it('glyphs: the thumbnail is its glyphs, cell for cell, with no holes', () => {
    const { game } = newGame('glyphs');
    game.pushScreen(loadScreen(game));
    game.render();
    const s = game.uiSurface as Surface;
    const row = s.lines().findIndex((l) => l.includes('Emberhall'));
    const cells = decodeThumbnail(thumbnail().cells);
    for (const [c, r] of [[0, 0], [10, 10], [31, 6], [47, 26]] as const) {
      const cell = cells[r * 48 + c] as { glyph: number; fg: number };
      const i = (row + 1 + r) * s.cols + 4 + c;
      expect(s.cells.glyph[i]).toBe(cell.glyph);
      expect(s.cells.fg[i]).toBe(cell.fg);
    }
    expect(Array.from(s.cells.glyph).includes(GLYPH_MAP_HOLE)).toBe(false);
  });
});

// ---------- T-1078 ----------

const RECORD: LegendRecord = {
  id: 'final-emberhall', name: 'Emberhall', seed: 's', region: 'the Ashen Vale', regionId: 3, biome: 'forest', wealthRating: 2, perilRating: 3,
  foundedTick: 0, endedTick: 500000, yearsSurvived: 2, daysSurvived: 40, peakPopulation: 31, deepestLevel: 14, finalWealth: 48210,
  milestones: [
    { id: 'm_hearth', date: 'Day 7 of Summer, Year 1', text: 'The hearth was lit.' },
    { id: 'm_metal', date: 'Day 25 of Spring, Year 1', text: 'The first bar was smelted.' },
  ],
  killsOfNote: ['Solveig Deephand slew 12 enemies.', 'dog slew 1 enemy.'],
  lastWords: ['!! Solveig Deephand has bled to death.', '! The restless dead rise. (14 days)'],
  cause: 'The hall fell silent on Day 4 of Winter, Year 3. The last dwarf, Solveig Deephand, has bled to death.',
};

function legendSurface(mode: 'glyphs' | 'graphics'): Surface {
  const s = surface(80, 50);
  s.mode = mode;
  new LegendScreen([RECORD], { strings, registry, back: () => undefined }, RECORD.id).draw(s);
  return s;
}

describe('T-1078 the legend of a fortress in graphics mode', () => {
  it('graphics: a portrait before each deed, a dwarf by its name\'s looks and an animal by its species', () => {
    const s = legendSurface('graphics');
    const portraits = marksOf(s, 'portrait') as Extract<UiMark, { kind: 'portrait' }>[];
    expect(portraits.map((p) => p.name)).toEqual(['Solveig Deephand', 'dog']);
    const [dwarf, dog] = portraits;
    expect(dwarf?.look).toEqual({ kind: 'dwarf', appearance: appearanceOf('Solveig Deephand', 'dwarf'), child: false, helm: null });
    expect(dog?.look.kind).toBe('species');
    // Each stands in the indent's last cell, before its line's words.
    const lines = s.lines();
    for (const p of portraits) expect(lines[p.rect.row]?.slice(p.rect.col + 1)).toMatch(new RegExp(`^${p.name}`));
  });

  it('graphics: the name and headings in the key colour, a rule after each heading and a blank row before it, icons before milestones and last words', () => {
    const s = legendSurface('graphics');
    const lines = s.lines();
    const key = s.theme.key;
    const nameRow = lines.findIndex((l) => l.trim() === 'Emberhall');
    expect(s.cells.fg[nameRow * s.cols + 2]).toBe(key);
    for (const heading of ['Milestones', 'Notable', 'Last words (log)']) {
      const row = lines.findIndex((l) => l.trimStart().startsWith(heading));
      expect(s.cells.fg[row * s.cols + 2]).toBe(key);
      expect(lines[row - 1]?.trim()).toBe('');
      expect(lines[row]).toMatch(/─+\s*$/);
      expect(marksOf(s, 'frame').some((m) => m.rect.row === row)).toBe(true);
    }
    const icons = (marksOf(s, 'icon') as Extract<UiMark, { kind: 'icon' }>[]).map((m) => m.sprite);
    expect(icons).toEqual(['icon:panel/calendar', 'icon:panel/calendar', 'icon:log/danger', 'icon:log/alert']);
    // A milestone's date is dim, its words plain.
    const milestone = lines.findIndex((l) => l.includes('The hearth was lit.'));
    expect(s.cells.fg[milestone * s.cols + 4]).toBe(s.theme.dim);
    // The scroll counts the blank rows.
    expect(legendRowsOf(RECORD, strings, 76, true).length).toBe(legendRows(RECORD, strings, 76).length + 3);
  });

  it('glyphs: the rows are legendRows, one a row from the third, with no portrait, icon or rule', () => {
    const s = legendSurface('glyphs');
    const lines = s.lines();
    legendRows(RECORD, strings, 76).forEach((text, i) => expect(lines[3 + i]?.slice(2, 2 + Array.from(text).length)).toBe(text));
    expect(marksOf(s, 'portrait')).toEqual([]);
    expect(marksOf(s, 'icon')).toEqual([]);
    expect(marksOf(s, 'frame')).toEqual([]);
    expect(lines.join('\n')).not.toMatch(/─/);
  });
});

// ---------- T-1084 ----------

async function worldMap(reducedMotion: boolean, animFrame: number): Promise<{ game: Game; canvas: RasterCanvas; screen: WorldMapScreen }> {
  vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000 + animFrame * FLUID_ANIM_MS);
  const { game, canvas } = newGame('graphics');
  game.changeSettings({ reducedMotion });
  await game.showMainMenu();
  game.openWorldMap(generate('t965-world', 64, game.registry));
  game.render();
  return { game, canvas, screen: game.topScreen as WorldMapScreen };
}

describe('T-1084 the world map\'s cursor in graphics mode', () => {
  it('is framed by at least two pixels of world_cursor on each side, outside its cell', async () => {
    const { game, canvas, screen } = await worldMap(true, 0);
    const cell = game.atlas.cellPx;
    const x = (screen.cursor.x - screen.camX) * cell;
    const y = (screen.cursor.y - screen.camY) * cell;
    const yellow = palette.color('world_cursor');
    const mid = y + Math.floor(cell / 2) - 3;
    const run = (xs: number[]): number => xs.filter((px) => pixel(canvas, px, mid) === yellow).length;
    expect(run([x - 1, x - 2, x - 3, x - 4, x - 5])).toBeGreaterThanOrEqual(2);
    expect(run([x + cell, x + cell + 1, x + cell + 2, x + cell + 3, x + cell + 4])).toBeGreaterThanOrEqual(2);
  });

  it('its light fill blinks with the designation blink, and is steady with Reduced motion', async () => {
    const centre = async (reduced: boolean, frame: number): Promise<Rgb> => {
      const { game, canvas, screen } = await worldMap(reduced, frame);
      const cell = game.atlas.cellPx;
      return pixel(canvas, (screen.cursor.x - screen.camX) * cell + Math.floor(cell / 2), (screen.cursor.y - screen.camY) * cell + Math.floor(cell / 2));
    };
    // The presentation clock's phases are FLUID_ANIM_MS long: the fill shows on one and not the next.
    expect(await centre(false, 0)).not.toBe(await centre(false, 1));
    expect(await centre(false, 0)).toBe(await centre(false, 2));
    expect(await centre(true, 0)).toBe(await centre(true, 1));
  });
});

// ---------- T-1085 ----------

const HINT: LogLine = { tick: 0, severity: 'note', text: 'Designate a place to dig with [d]. Dwarves dig into rock faces from the side.', count: 1, category: 'hint' };
const ALERT: LogLine = { tick: 0, severity: 'alert', text: 'Press [Esc] to leave.', count: 1 };

function keycaps(s: Surface): Extract<UiMark, { kind: 'keycap' }>[] {
  return marksOf(s, 'keycap') as Extract<UiMark, { kind: 'keycap' }>[];
}

describe('T-1085 keys in hints, log lines and tooltips', () => {
  it('graphics: the log strip\'s hint records a key cap over its [d]; glyph mode records none and keeps its colours', () => {
    const drawn: Record<string, Surface> = {};
    for (const mode of ['glyphs', 'graphics'] as const) {
      const s = surface(80, 4);
      s.mode = mode;
      drawLogStrip(s, { col: 0, row: 0, cols: 80, rows: 4 }, [HINT], null, false, strings);
      drawn[mode] = s;
    }
    const g = drawn['graphics'] as Surface;
    const caps = keycaps(g);
    expect(caps.length).toBe(1);
    const cap = caps[0] as Extract<UiMark, { kind: 'keycap' }>;
    expect(g.lines()[cap.rect.row]?.slice(cap.rect.col, cap.rect.col + cap.rect.cols)).toBe('[d]');
    const plain = drawn['glyphs'] as Surface;
    expect(keycaps(plain)).toEqual([]);
    // The words' cells are the same in both modes (graphics writes its card's kind in the first cell): the key keeps the hint's colour.
    for (let i = 0; i < g.cols * g.rows; i += 1) {
      if (i % g.cols === 0) continue;
      expect(g.cells.glyph[i]).toBe(plain.cells.glyph[i]);
      expect(g.cells.fg[i]).toBe(plain.cells.fg[i]);
    }
    const d = cap.rect.row * g.cols + cap.rect.col + 1;
    expect(plain.cells.fg[d]).toBe(plain.theme.value);
  });

  it('graphics: a log panel entry and a tooltip record key caps over their keys', () => {
    const s = surface(60, 20);
    s.mode = 'graphics';
    drawLogPanel(s, { col: 0, row: 0, cols: 60, rows: 20 }, [ALERT], 0, strings, 0, () => undefined);
    expect(keycaps(s).some((m) => s.lines()[m.rect.row]?.slice(m.rect.col, m.rect.col + m.rect.cols) === '[Esc]')).toBe(true);
    const t = surface(40, 6);
    t.mode = 'graphics';
    label(t, 0, 5, 'A long caption that names [k] to press', { width: 10 });
    drawTooltip(t, { col: 2, row: 5 });
    expect(keycaps(t).some((m) => t.lines()[m.rect.row]?.slice(m.rect.col, m.rect.col + m.rect.cols) === '[k]')).toBe(true);
  });

  it('a key cut off by the width is not a cap', () => {
    const s = surface(40, 2);
    s.mode = 'graphics';
    label(s, 0, 0, 'dig with [d]', { width: 10, keys: false, caps: true });
    expect(keycaps(s)).toEqual([]);
  });
});
