/**
 * T-965: the world map and the embark screen in graphics mode (24 § Graphical interface › Screens
 * outside the fortress; `render/world-map.ts`, `render/sprites/art/world.ts`).
 *
 * Every biome has its picture and every civilization its home; a region's picture is its ground,
 * its river's halves toward its edges, its lake, then its home or ruin; a region the filter rejects
 * is dimmed one step, as its glyph is; the cursor is a world_cursor frame. The screens leave the map's
 * cells as holes in graphics mode and record their marks, and draw exactly their glyph cells and no
 * marks in glyph mode.
 */

import { describe, expect, it, vi } from 'vitest';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { WORLD_BIOME_IDS, WORLD_CIV_IDS, WORLD_EDGES, WORLD_RIVER_WIDTH, WORLD_TILE_PX } from '@render/sprites/art/world';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { SpriteRegistry, SPRITES } from '@render/sprites/registry';
import { regionPicture, WorldMapCompositor, WorldMapPicture } from '@render/world-map';
import { generate, type WorldMap } from '@systems/worldgen';
import { EmbarkScreen } from '@ui/screens/embark';
import { linePicture } from '@ui/screens/embark_lists';
import { WorldGenScreen } from '@ui/screens/world_gen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { sortByWords } from '@ui/words-order';
import { keymap, palette, registry, strings, surface } from '../ui/ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from '../ui/graphical/raster-canvas';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { readFileSync } from 'node:fs';

const ids = (table: string): string[] => [...registry.table<{ id: string }>(table).ids()];

function draw(key: string): Raster {
  const def = SPRITES.get(key);
  if (def === undefined) throw new Error(`no sprite ${key}`);
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing: 0, anim: 'idle', frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

/** An atlas of the world pictures only: quick to build. */
function worldAtlas(): SpriteAtlas {
  const sprites = new SpriteRegistry();
  for (const def of SPRITES.all()) if (def.key.startsWith('world:')) sprites.define(def);
  const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
  return SpriteAtlas.build(registry, palette, null, { masks, sprites });
}

const world: WorldMap = generate('t965-unit', WORLD_SIZE_SMALL, registry);
const atlas = worldAtlas();

describe('T-965 the world map pictures', () => {
  it('every biome has its picture, every pixel of it drawn, and every civilization its home', () => {
    expect([...WORLD_BIOME_IDS].sort()).toEqual(ids('biomes').sort());
    expect([...WORLD_CIV_IDS].sort()).toEqual(ids('civilizations').sort());
    for (const biome of ids('biomes')) {
      expect(atlas.resolve(`world:${biome}`).coverage, biome).toBe('own');
      const r = draw(`world:${biome}`);
      expect(r.width).toBe(WORLD_TILE_PX);
      for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) expect(r.alphaAt(x, y), `${biome} ${x},${y}`).toBe(255);
    }
    for (const civ of ids('civilizations')) expect(atlas.resolve(`world:home/${civ}`).coverage).toBe('own');
    for (const cls of Object.keys(WORLD_RIVER_WIDTH)) for (const edge of WORLD_EDGES) expect(SPRITES.has(`world:river/${cls}/${edge}`)).toBe(true);
    for (const key of ['world:lake', 'world:ruin', 'world:river']) expect(SPRITES.has(key)).toBe(true);
  });

  it('a river draws its halves toward its inflow and outflow edges, and meets its neighbour on the shared edge', () => {
    const river = world.regions.find((r) => r.river !== null && r.river.outflow !== null && r.river.inflow.length > 0);
    expect(river).toBeDefined();
    const p = regionPicture(world, river!.id)!;
    const r = river!.river!;
    const edges = p.river.map((k) => k.split('/').at(-1));
    expect(new Set(edges)).toEqual(new Set([...r.inflow, r.outflow]));
    expect(p.river.every((k) => k.startsWith(`world:river/${r.class}/`))).toBe(true);
    // The half toward an edge reaches that edge, where the neighbour's half toward the opposite edge starts.
    const half = draw(`world:river/${r.class}/e`);
    const other = draw(`world:river/${r.class}/w`);
    for (let y = 0; y < WORLD_TILE_PX; y += 1) expect(half.alphaAt(WORLD_TILE_PX - 1, y)).toBe(other.alphaAt(0, y));
  });

  it("a civilization's home stands over its ground and replaces a ruin; a ruin stands elsewhere", () => {
    const [civ, home] = Object.entries(world.civHomes)[0]!;
    const atHome = regionPicture(world, home, true)!;
    expect(atHome.standing).toBe(`world:home/${civ}`);
    expect(atHome.ground).toBe(`world:${world.regions[home]!.biome}`);
    const other = world.regions.find((r) => !Object.values(world.civHomes).includes(r.id))!;
    expect(regionPicture(world, other.id, true)!.standing).toBe('world:ruin');
    expect(regionPicture(world, other.id, false)!.standing).toBeNull();
  });

  it('a region the filter rejects is dimmed one step, as in glyph mode', () => {
    const cell = 16;
    const masks = fontMasks(registry);
    const canvas = new RasterCanvas(4 * cell, cell, masks);
    const kept = 3;
    const rejected = 4;
    new WorldMapPicture(palette).paint(
      { ctx: canvas.ctx, cellPx: cell, sprites: () => atlas, createCanvas: rasterCanvasFactory(masks) },
      { world, rect: { col: 0, row: 0, cols: 2, rows: 1 }, regionAt: (col) => (col === 0 ? kept : rejected), matches: (id) => id !== rejected, cursor: null },
    );
    const plain = new WorldMapPicture(palette).regionRaster(atlas, regionPicture(world, rejected)!, cell, false);
    for (let y = 0; y < cell; y += 1) {
      for (let x = 0; x < cell; x += 1) expect(canvas.pixel(cell + x, y), `${x},${y}`).toBe(palette.dim(plain.get(x, y).c, 1));
    }
    const keptPlain = new WorldMapPicture(palette).regionRaster(atlas, regionPicture(world, kept)!, cell, false);
    expect(canvas.pixel(5, 5)).toBe(keptPlain.get(5, 5).c);
  });

  it('the cursor is a world_cursor frame round its cell, outside it, rimmed in black (T-1084)', () => {
    const cell = 16;
    const masks = fontMasks(registry);
    const canvas = new RasterCanvas(3 * cell, 3 * cell, masks);
    new WorldMapPicture(palette).paint(
      { ctx: canvas.ctx, cellPx: cell, sprites: () => atlas, createCanvas: rasterCanvasFactory(masks) },
      { world, rect: { col: 0, row: 0, cols: 3, rows: 3 }, regionAt: () => 0, cursor: { col: 1, row: 1 } },
    );
    // Off the ticks, on the left side: black, two px of world_cursor, black, then the cell.
    expect(canvas.pixel(cell - 4, cell + 2)).toBe(palette.color('black'));
    expect(canvas.pixel(cell - 3, cell + 2)).toBe(palette.color('world_cursor'));
    expect(canvas.pixel(cell - 2, cell + 2)).toBe(palette.color('world_cursor'));
    expect(canvas.pixel(cell - 1, cell + 2)).toBe(palette.color('black'));
  });
});

describe('T-965 the screens in graphics mode', () => {
  const compositor = new WorldMapCompositor(registry, palette);

  it('the world map leaves its map as holes and paints the regions there; glyph mode draws its glyphs and no marks', () => {
    const glyph = surface(100, 40);
    const screen = new WorldMapScreen(world, { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry);
    screen.draw(glyph);
    expect(glyph.marks.filter((m) => m.kind === 'panel' || m.kind === 'toggle' || m.kind === 'icon')).toEqual([]);
    expect(glyph.cells.glyph[0]).not.toBe(GLYPH_MAP_HOLE);
    const before = Array.from(glyph.cells.glyph);

    const gfx = surface(100, 40);
    gfx.mode = 'graphics';
    screen.draw(gfx);
    expect(gfx.cells.glyph[0]).toBe(GLYPH_MAP_HOLE);
    expect(gfx.marks[0]?.kind).toBe('panel');
    // Outside the map the cells are glyph mode's.
    const map = before.findIndex((_, k) => gfx.cells.glyph[k] !== GLYPH_MAP_HOLE && gfx.cells.glyph[k] !== before[k]);
    expect(map).toBe(-1);
    const paint = vi.spyOn(compositor, 'paintPicture').mockImplementation(() => {});
    screen.paintPictures({ ctx: new RasterCanvas(1, 1).ctx, cellPx: 16, sprites: () => atlas, createCanvas: rasterCanvasFactory(null) });
    expect(paint).toHaveBeenCalledOnce();
    const frame = paint.mock.calls[0]![1];
    expect(frame.regionAt(screen.cursor.x - screen.camX, screen.cursor.y - screen.camY)).toBe(screen.regionId);
    expect(frame.cursor).toEqual({ col: screen.cursor.x - screen.camX, row: screen.cursor.y - screen.camY });
    paint.mockRestore();
  });

  it("the filter's check boxes are toggles and its biomes pictures; the legend's glyphs are pictures", () => {
    const screen = new WorldMapScreen(world, { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry);
    screen.toggle('filter');
    screen.filter.excludedBiomes = ['tundra'];
    const gfx = surface(100, 60);
    gfx.mode = 'graphics';
    screen.draw(gfx);
    const toggles = gfx.marks.filter((m) => m.kind === 'toggle');
    expect(toggles.length).toBeGreaterThanOrEqual(ids('biomes').length);
    const icons = gfx.marks.filter((m) => m.kind === 'icon').map((m) => (m.kind === 'icon' ? m.sprite : ''));
    // The biomes are listed A to Z by name (T-1429).
    const biomes = sortByWords(ids('biomes').map((id) => registry.table<{ id: string; name: string }>('biomes').byId(id)!), (b) => b.name).map((b) => b.id);
    expect(icons.slice(0, biomes.length)).toEqual(biomes.map((b) => `world:${b}`));
    const tundra = biomes.indexOf('tundra');
    expect(toggles[tundra]).toMatchObject({ on: false });
    expect(toggles[0]).toMatchObject({ on: true });

    screen.toggle('legend');
    const legend = surface(100, 60);
    legend.mode = 'graphics';
    screen.draw(legend);
    const pictures = legend.marks.filter((m) => m.kind === 'icon').map((m) => (m.kind === 'icon' ? m.sprite : ''));
    expect(pictures).toEqual([...biomes.map((b) => `world:${b}`), ...ids('civilizations').map((c) => `world:home/${c}`), 'world:river', 'world:ruin']);
  });

  it("the world generation preview's regions are holes in graphics mode", () => {
    const screen = new WorldGenScreen({ randomSeed: () => 'x', generate: () => world, back: vi.fn(), continueTo: vi.fn() }, keymap, strings, compositor);
    screen.generate();
    const gfx = surface(100, 40);
    gfx.mode = 'graphics';
    screen.draw(gfx);
    // 100 × 40 takes the large screen's layout (T-1328): the preview's first region at (5, 2).
    expect(gfx.cells.glyph[2 * 100 + 5]).toBe(GLYPH_MAP_HOLE);
    const glyph = surface(100, 40);
    screen.draw(glyph);
    expect(glyph.cells.glyph.includes(GLYPH_MAP_HOLE)).toBe(false);
  });

  it("the embark screen's rows carry the dwarves' portraits, the skills' icons and the lines' pictures", () => {
    const region = world.regions.find((r) => r.biome === 'taiga' || r.biome === 'temperate_forest')!;
    const screen = new EmbarkScreen(registry, world.seed, { name: region.name, peril: region.peril, tempC: region.tempC }, { embark: vi.fn(), back: vi.fn() }, keymap, strings);
    const glyph = surface(120, 50);
    screen.draw(glyph);
    expect(glyph.marks.filter((m) => m.kind === 'portrait' || m.kind === 'icon' || m.kind === 'row')).toEqual([]);

    const gfx = surface(120, 50);
    gfx.mode = 'graphics';
    screen.draw(gfx);
    const portraits = gfx.marks.filter((m) => m.kind === 'portrait');
    expect(portraits.map((m) => (m.kind === 'portrait' ? m.name : ''))).toEqual(screen.session.party.map((d) => d.name));
    expect(gfx.marks.some((m) => m.kind === 'icon' && m.sprite.startsWith('icon:skill/'))).toBe(true);
    expect(gfx.marks.some((m) => m.kind === 'row' && m.selected)).toBe(true);

    screen.setTab(2);
    const animals = surface(120, 50);
    animals.mode = 'graphics';
    screen.draw(animals);
    expect(animals.marks.some((m) => m.kind === 'icon' && m.sprite.startsWith('creature:'))).toBe(true);
  });

  it("a line's picture: an animal its species in its colour, a supply its item in its material's colour", () => {
    expect(linePicture(registry, { species: 'cat' })).toEqual({ sprite: 'creature:cat', glyph: 'c', color: 'cat_gray' });
    expect(linePicture(registry, { item: 'pick', material: 'iron' })).toEqual({ sprite: 'item:pick', glyph: '¶', color: 'iron_gray' });
    expect(linePicture(registry, { item: 'no_such_item' })).toBeNull();
  });
});
