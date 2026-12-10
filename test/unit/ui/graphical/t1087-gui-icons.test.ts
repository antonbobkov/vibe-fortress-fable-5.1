/**
 * T-1087, T-1088 and T-1091: the interface's small pictures (24 § Graphical interface › Marks, Icon;
 * § Portraits).
 *
 * - T-1087: a Workshop recipe card's inputs are pictures two cells square, as its output's, on two
 *   lines under its words; an input that names a material is in that material's colour, one that
 *   names none ("any wood") keeps the value colour's greys.
 * - T-1088: in graphics mode the embark screen's supply lines are two rows tall with their picture
 *   two cells square; glyph mode's lines are one row with no marks, as they were.
 * - T-1091: at 24 px cells a picture may grow by 1.5 to the nearest pixel, so a 16 px interface icon
 *   fills its 24 px cell; a list row's one-cell portrait has no rim and its bust fills the cell. At
 *   16 px cells nothing changes.
 */

import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { appearanceOf } from '@render/sprites/appearance';
import { GlyphAtlas, type GlyphMask } from '@render/atlas';
import { CellBuffer, type Rect } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { SpriteRegistry } from '@render/sprites/registry';
import { generate } from '@systems/worldgen';
import type { RecipeRow } from '@systems/workshops';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { portraitRaster, type PortraitLook } from '@ui/graphical/portraits';
import { growth, guiThemeOf } from '@ui/graphical/theme';
import { fitIcon } from '@ui/graphical/widgets';
import type { PanelContext } from '@ui/panels/context';
import { inputColour, recipeCard } from '@ui/panels/orders';
import type { EmbarkScreen } from '@ui/screens/embark';
import type { WorldMapScreen } from '@ui/screens/world_map';
import { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { workshopAndStockpile } from '../../../golden/iso/t961-site';
import { glyphs, registry, strings, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);
type IconMark = Extract<UiMark, { kind: 'icon' }>;

afterEach(() => {
  vi.restoreAllMocks();
});

function newGame(seed: string, mode: 'glyphs' | 'graphics'): Game {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: factory, devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

/** The bounds of a raster's opaque pixels. */
function opaque(r: Raster): { w: number; h: number } {
  let x0 = r.width; let y0 = r.height; let x1 = -1; let y1 = -1;
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if (r.alphaAt(x, y) === 0) continue;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function block(w: number, h: number): Raster {
  const r = new Raster(w + 4, h + 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) r.set(2 + x, 2 + y, 0xc0c0c0, 255);
  return r;
}

const recipes = registry.table<RecipeRow>('recipes');
const ctx = { registry, strings } as unknown as PanelContext;

describe('T-1087 a recipe card\'s inputs', () => {
  it('each input is a picture two cells square on two lines under the words, its count after it', () => {
    const recipe = recipes.byId('make_bed') as RecipeRow;
    const card = recipeCard(ctx, recipe, true, '● Bed', '● Bed', 30);
    expect(card.lines.length).toBe(3);
    const inputs = card.icons.slice(1);
    expect(inputs.map((i) => [i.line, i.at, i.cells])).toEqual([[1, 5, 2], [1, 8, 2]]);
    // The log's count of one is not written; the cloth's 2 stands after its picture.
    expect(card.lines[1]).toBe(`${' '.repeat(5)}${' '.repeat(2)} ${' '.repeat(2)}2`);
    expect(card.lines[2]).toBe('');
  });

  it('an input that names a material is in its colour; "any wood" keeps the value colour', () => {
    const log = recipeCard(ctx, recipes.byId('make_barrel') as RecipeRow, true, '● Barrel', '● Barrel', 30).icons[1];
    expect(log?.icon.fg).toBe('text_value');
    const bricks = recipes.byId('fire_bricks') as RecipeRow;
    expect(inputColour(registry, bricks.inputs[0] as RecipeRow['inputs'][number])).toBe('clay_red');
    expect(recipeCard(ctx, bricks, true, '● Bricks', '● Bricks', 30).icons[1]?.icon.fg).toBe('clay_red');
    const hopped = recipes.byId('brew_hopped') as RecipeRow;
    const [barley, hops] = recipeCard(ctx, hopped, true, '● Brew', '● Brew', 30).icons.slice(1);
    expect(barley?.icon.fg).toBe('barley_gold');
    expect(hops?.icon.fg).not.toBe('text_value');
    // A property names no material: its greys stay.
    const property = recipes.ids().map((id) => recipes.byId(id) as RecipeRow).find((r) => r.inputs.some((i) => i.materialProperty !== undefined && i.material === undefined && i.materials === undefined));
    const input = property?.inputs.find((i) => i.materialProperty !== undefined) as RecipeRow['inputs'][number];
    expect(inputColour(registry, input)).toBeNull();
  });

  it('graphics: the carpenter\'s cards draw their log 2 × 2 in the value colour', async () => {
    const game = newGame('t1087-workshop', 'graphics');
    await game.start({ embark: 'default' });
    const { workshop } = workshopAndStockpile(game);
    game.host.step(2);
    game.fortress.openBuilding(workshop);
    game.render();
    const s = game.uiSurface as Surface;
    const box = game.compositor.layout.sidebar as Rect;
    const logs = s.marks.filter((m): m is IconMark => m.kind === 'icon' && m.rect.col >= box.col && m.sprite === 'item:log');
    expect(logs.length).toBeGreaterThan(3);
    for (const m of logs.slice(0, -1)) {
      expect(m.rect).toMatchObject({ cols: 2, rows: 2 });
      expect(s.cells.fg[m.rect.row * s.cells.cols + m.rect.col]).toBe(s.theme.value);
    }
  }, 60000);
});

async function embark(seed: string, mode: 'glyphs' | 'graphics'): Promise<{ game: Game; screen: EmbarkScreen }> {
  vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
  const game = newGame(seed, mode);
  await game.showMainMenu();
  const world = generate('t965-world', 64, game.registry);
  game.openWorldMap(world);
  game.openEmbark(world, (game.topScreen as WorldMapScreen).regionId);
  const screen = game.topScreen as EmbarkScreen;
  screen.setTab(1);
  screen.setFocus('items');
  game.render();
  return { game, screen };
}

describe('T-1088 the embark supply lines', () => {
  it('graphics: each line is two rows tall, its item picture 2 × 2, its name past it', async () => {
    const { game } = await embark('t1088-graphics', 'graphics');
    const s = game.uiSurface as Surface;
    const items = s.marks.filter((m): m is IconMark => m.kind === 'icon' && m.sprite.startsWith('item:'));
    expect(items.length).toBeGreaterThan(5);
    for (const m of items) expect(m.rect).toMatchObject({ col: 2, cols: 2, rows: 2 });
    // Line after line, two rows apart.
    expect(items.slice(1).every((m, k) => m.rect.row - (items[k] as IconMark).rect.row === 2)).toBe(true);
    const row = (items[0] as IconMark).rect.row;
    const text = Array.from({ length: 26 }, (_, c) => glyphs.char(s.cells.glyph[row * s.cells.cols + 1 + c] as number)).join('');
    // `▶`, the picture's two cells (its glyph under the first), a blank, the name.
    expect(text.slice(2, 4)).toBe('  ');
    expect(text.slice(4, 5)).not.toBe(' ');
    // The selected line's row mark covers its two rows.
    expect(s.marks.some((m) => m.kind === 'row' && m.selected && m.rect.rows === 2)).toBe(true);
  }, 60000);

  it('glyph mode: one row a line, the name two cells in, no marks', async () => {
    const { game } = await embark('t1088-glyphs', 'glyphs');
    const s = game.uiSurface as Surface;
    expect(s.marks.filter((m) => m.kind === 'icon')).toEqual([]);
    const text = (row: number): string => Array.from({ length: 26 }, (_, c) => glyphs.char(s.cells.glyph[row * s.cells.cols + 1 + c] as number)).join('');
    // The lines start under the find row, one a row: the mark, a blank, the name.
    expect(text(3).slice(0, 1)).not.toBe(' ');
    expect(text(3).slice(1, 2)).toBe(' ');
    expect(text(3).slice(2, 3)).not.toBe(' ');
    expect(text(4).slice(0, 2)).toBe('  ');
    expect(text(4).slice(2, 3)).not.toBe(' ');
  }, 60000);
});

/** A 16 × 16 icon drawn edge to edge, and the painter that draws it. */
function iconSprites(): SpriteRegistry {
  const reg = new SpriteRegistry();
  reg.define({
    key: 'icon:test/full', size: { w: 16, h: 16 }, anchor: { x: 8, y: 8 }, facings: 1, frames: { idle: 1 }, tint: 'none',
    draw: (r) => r.rect(0, 0, 16, 16, 0xd83a2a),
  });
  return reg;
}

const masksList = (): GlyphMask[] => glyphs.chars.map((ch) => masks.get(ch) ?? new Uint8Array(0)) as GlyphMask[];

/** Paint one icon mark and one dwarf's one-cell portrait at a cell size; the canvas is two cells wide. */
function paint(cell: number, look: PortraitLook): RasterCanvas {
  const atlas = SpriteAtlas.build(registry, palette, factory, { masks: masksList(), sprites: iconSprites() });
  const cells = new CellBuffer(2, 1);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = 'graphics';
  s.put(0, 0, glyphs.index('W'), theme.text, theme.black);
  s.mark({ kind: 'icon', rect: { col: 0, row: 0, cols: 1, rows: 1 }, sprite: 'icon:test/full' });
  s.mark({ kind: 'portrait', rect: { col: 1, row: 0, cols: 1, rows: 1 }, creature: 1 as never, name: 'Vera Deepmark', look });
  const canvas = new RasterCanvas(2 * cell, cell, masks);
  new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory, () => atlas).draw(s.cells, s.marks, new GlyphAtlas({ cellPx: cell, chars: glyphs.chars, createCanvas: factory }));
  return canvas;
}

describe('T-1091 one-cell pictures at 24 px cells', () => {
  it('a picture may grow by 1.5 at the 24 px cell\'s scale, never at 16 px', () => {
    expect(growth(1.5, 1.5)).toBe(1.5);
    expect(growth(1.9, 1.5)).toBe(1.5);
    expect(growth(3.2, 1.5)).toBe(3);
    expect(growth(1.9, 1)).toBe(1);
    expect(growth(2.5, 2)).toBe(2);
    expect(opaque(fitIcon(block(16, 16), 24, 24, 1.5))).toEqual({ w: 24, h: 24 });
    expect(opaque(fitIcon(block(16, 16), 24, 24))).toEqual({ w: 16, h: 16 });
    // A steep item in two 24 px cells keeps its share of them: 25 px tall grows to 37.
    expect(opaque(fitIcon(block(23, 25), 48, 48, 1.5)).h).toBe(38);
    // 16 px cells: whole factors only.
    expect(opaque(fitIcon(block(20, 20), 32, 32, 1))).toEqual({ w: 20, h: 20 });
  });

  it('the painter fills a 24 px cell with a 16 px icon and draws a list row\'s portrait without a rim', () => {
    const look: PortraitLook = { kind: 'dwarf', appearance: appearanceOf('Vera Deepmark', 'dwarf'), child: false, helm: null };
    const big = paint(24, look);
    let lit = 0;
    for (let y = 0; y < 24; y += 1) for (let x = 0; x < 24; x += 1) if (big.pixel(x, y) === 0xd83a2a) lit += 1;
    // The icon's outline and bevel aside, it covers the cell.
    expect(lit).toBeGreaterThan(16 * 16);
    // The portrait is the bust at 24 px on its ground, no iron rim; its bust spans at least 20 px.
    const want = portraitRaster(look, 24, 24, gui, { rim: false, unit: 1.5 });
    const ground = portraitRaster({ kind: 'species', species: 'no_such_species', color: theme.text, hostile: false }, 24, 24, gui, { rim: false, unit: 1.5 });
    let x0 = 24; let x1 = -1; let y0 = 24; let y1 = -1;
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const got = big.pixel(24 + x, y);
        expect(got).toBe(want.get(x, y).c);
        if (got === ground.get(x, y).c) continue;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    expect(Math.max(x1 - x0 + 1, y1 - y0 + 1)).toBeGreaterThanOrEqual(20);
    expect(big.pixel(24, 0)).not.toBe(gui.ironLight);
  });

  it('at 16 px cells the icon and the portrait are as they were', () => {
    const look: PortraitLook = { kind: 'dwarf', appearance: appearanceOf('Vera Deepmark', 'dwarf'), child: false, helm: null };
    const small = paint(16, look);
    const want = portraitRaster(look, 16, 16, gui);
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) expect(small.pixel(16 + x, y)).toBe(want.get(x, y).c);
    let lit = 0;
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) if (small.pixel(x, y) === 0xd83a2a) lit += 1;
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThanOrEqual(16 * 16);
  });
});
