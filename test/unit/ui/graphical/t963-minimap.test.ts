/**
 * T-963: the minimap and the level gauge of graphics mode (24 § Graphical interface › The minimap and
 * the level gauge). Two boxes over the map view's bottom right: the minimap of the view's level, its
 * frame and its dots, and the gauge naming the view's level and the surface's. A click on the minimap
 * centres the view on the tile under it; a click on the gauge steps the level; Settings' `Minimap`
 * row turns both off; glyph mode draws neither.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import { GUI_GAUGE_COLS, GUI_MINIMAP_COLS, GUI_MINIMAP_MIN_COLS } from '@ui/constants';
import { levelColours, minimapLayout, pictureGeometry, pictureTile, trackLevel, trackY, type MinimapLayout } from '@ui/graphical/minimap';
import { Palette } from '@render/palette';
import { press, registry } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);

async function graphicsGame(seed: string): Promise<{ game: Game; canvas: RasterCanvas }> {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  game.host.step(20);
  game.render();
  return { game, canvas };
}

function shown(game: Game): MinimapLayout {
  const l = game.fortress.minimap.layout();
  if (l === null) throw new Error('no minimap');
  return l;
}

const LEFT = { button: 0, shift: false, ctrl: false, alt: false, meta: false };

function click(game: Game, x: number, y: number, button = 0): void {
  game.pointerDown({ ...LEFT, button, x, y });
  game.pointerUp({ ...LEFT, button, x, y });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-963 the boxes over the map', () => {
  it(`the minimap ${GUI_MINIMAP_COLS} cells wide inside its frame at the bottom right, the gauge beside it, a cell of map round them`, () => {
    const map = { col: 0, row: 0, cols: 80, rows: 45 };
    const l = minimapLayout(map, 96, 96);
    if (l === null) throw new Error('no layout');
    expect(l.picture).toEqual({ col: 80 - 1 - GUI_MINIMAP_COLS - 1, row: 45 - 1 - GUI_MINIMAP_COLS - 1, cols: GUI_MINIMAP_COLS, rows: GUI_MINIMAP_COLS });
    expect(l.box).toEqual({ col: l.picture.col - 1, row: l.picture.row - 1, cols: GUI_MINIMAP_COLS + 2, rows: GUI_MINIMAP_COLS + 2 });
    expect(l.gauge).toEqual({ col: l.box.col - 1 - GUI_GAUGE_COLS, row: l.box.row, cols: GUI_GAUGE_COLS, rows: l.box.rows });
    // Inside the gauge, top to bottom: ▲, the track, ▼, the level, the surface.
    expect(l.up.row).toBe(l.gauge.row + 1);
    expect(l.track.row).toBe(l.up.row + 1);
    expect(l.down.row).toBe(l.track.row + l.track.rows);
    expect(l.level.row).toBe(l.down.row + 1);
    expect(l.surface.row).toBe(l.gauge.row + l.gauge.rows - 2);
    // A wide world gives a flat minimap.
    expect(minimapLayout(map, 192, 96)?.picture.rows).toBe(GUI_MINIMAP_COLS / 2);
  });

  it(`a small map view gets a smaller minimap, down to ${GUI_MINIMAP_MIN_COLS} cells; smaller still, none`, () => {
    const narrow = minimapLayout({ col: 0, row: 0, cols: 18, rows: 40 }, 96, 96);
    expect(narrow?.picture.cols).toBe(18 - 2 - GUI_GAUGE_COLS - 3);
    expect(minimapLayout({ col: 0, row: 0, cols: GUI_MINIMAP_MIN_COLS + GUI_GAUGE_COLS + 4, rows: 40 }, 96, 96)).toBeNull();
    expect(minimapLayout({ col: 0, row: 0, cols: 80, rows: GUI_MINIMAP_MIN_COLS + 3 }, 96, 96)).toBeNull();
  });

  it('the picture is the whole world at the largest whole px a tile, centred; a px gives the tile under it', () => {
    const g = pictureGeometry({ col: 10, row: 5, cols: 12, rows: 12 }, 16, 96, 96);
    expect(g).toEqual({ k: 2, x: 160, y: 80, w: 192, h: 192 });
    expect(pictureTile(g, 160, 80, 96, 96)).toEqual({ x: 0, y: 0 });
    expect(pictureTile(g, 160 + 2 * 40 + 1, 80 + 2 * 71, 96, 96)).toEqual({ x: 40, y: 71 });
    expect(pictureTile(g, 159, 80, 96, 96)).toBeNull();
    const small = pictureGeometry({ col: 0, row: 0, cols: 12, rows: 12 }, 12, 96, 96);
    expect(small).toEqual({ k: 1, x: 24, y: 24, w: 96, h: 96 });
  });

  it("the track runs from the top level at its top to level 0 at its bottom, and back", () => {
    const t = { x: 0, y: 100, w: 48, h: 128 };
    expect(trackY(t, 8, 47, 48)).toBe(104);
    expect(trackY(t, 8, 0, 48)).toBe(104 + 120);
    for (const z of [0, 5, 27, 31, 47]) expect(trackLevel(t, 8, trackY(t, 8, z, 48), 48)).toBe(z);
  });
});

describe('T-963 the minimap and the gauge in the game', () => {
  it('are drawn in graphics mode, their pictures in holes the map painter shows under, their facts in words', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = await graphicsGame('t963-drawn');
    const l = shown(game);
    const s = game.uiSurface;
    if (s === null) throw new Error('no frame');
    expect(s.marks.filter((m) => m.kind === 'panel').map((m) => m.rect)).toEqual([l.box, l.gauge, l.camera?.box]);
    expect(s.marks.filter((m) => m.kind === 'button' && (m.rect.row === l.up.row || m.rect.row === l.down.row) && m.rect.col === l.up.col)).toHaveLength(2);
    const rows = game.textRows();
    const z = game.ui.z;
    const surface = game.host.readers.map.columnSurfaceZ(game.mapView.centre().x, game.mapView.centre().y);
    expect(rows[l.level.row]?.slice(l.level.col, l.level.col + l.level.cols).trim()).toBe(String(z));
    expect(rows[l.surface.row]?.slice(l.surface.col, l.surface.col + l.surface.cols).trim()).toBe(`☼${surface}`);
    expect(rows[l.up.row]?.slice(l.up.col, l.up.col + l.up.cols).trim()).toBe('▲');
    // The tooltips say in words what the pictures show.
    // The embark's dwarves stand on the surface, seen from the view's level through the open air.
    const dwarf = registry.table('creatures').index('dwarf');
    const dwarves = game.host.readers.entities.with(C.Creature, C.Position).filter((id) => game.host.readers.entities.get(id, C.Creature)?.species === dwarf).length;
    expect(dwarves).toBeGreaterThan(0);
    expect(s.tooltipAt(l.picture.col, l.picture.row)?.text).toContain(`Level ${z} from above`);
    expect(s.tooltipAt(l.picture.col, l.picture.row)?.text).toContain(`${dwarves} dwarves`);
    expect(s.tooltipAt(l.track.col, l.track.row)?.text).toContain(`the surface here is level ${surface}`);
    // The picture is painted: the frame's brass is somewhere on it, and the map does not show through.
    const cell = game.atlas.cellPx;
    const g = pictureGeometry(l.picture, cell, game.host.readers.map.w, game.host.readers.map.h);
    const seen = new Set<number>();
    for (let y = g.y; y < g.y + g.h; y += 1) for (let x = g.x; x < g.x + g.w; x += 1) seen.add(canvas.pixel(x, y));
    expect(seen.size).toBeGreaterThan(3);
  });

  it('shows a hostile in sight as a red dot and counts it in the tooltip', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = await graphicsGame('t963-hostile');
    const readers = game.host.readers;
    const map = readers.map;
    const centre = game.mapView.centre();
    const at = map.index(centre.x + 3, centre.y + 2, centre.z);
    const world = game.host.world;
    const raider = world.services.spawn.creature(game.registry.table('creatures').index('gloam_warrior'), at, 'hostile:gloam');
    world.entities.add(raider, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    game.render();
    const l = shown(game);
    const pos = readers.entities.get(raider, C.Position);
    if (pos === undefined) throw new Error('no raider');
    expect(game.uiSurface?.tooltipAt(l.picture.col, l.picture.row)?.text).toContain('1 hostile in red');
    const cell = game.atlas.cellPx;
    const g = pictureGeometry(l.picture, cell, map.w, map.h);
    const palette = new Palette(registry);
    expect(canvas.pixel(g.x + pos.x * g.k, g.y + pos.y * g.k)).toBe(palette.color('hostile'));
  });

  it('a click on the minimap centres the view on the tile under it, on the same level', async () => {
    const { game } = await graphicsGame('t963-centre');
    const l = shown(game);
    const map = game.host.readers.map;
    const z = game.ui.z;
    const cell = game.atlas.cellPx;
    const g = pictureGeometry(l.picture, cell, map.w, map.h);
    for (const [x, y] of [[20, 30], [70, 60]] as const) {
      click(game, g.x + x * g.k + 1, g.y + y * g.k + 1);
      expect(game.mapView.centre()).toEqual({ x, y, z });
    }
    // A right press on it is the minimap's too: no Look opens on the map under it.
    const panel = game.ui.panel;
    click(game, g.x + 4, g.y + 4, 2);
    expect(game.ui.panel).toBe(panel);
    expect(game.mapView.centre()).toEqual({ x: 70, y: 60, z });
  });

  it('a click on the gauge steps the level: ▲ up, ▼ down, the track toward the press', async () => {
    const { game } = await graphicsGame('t963-gauge');
    const cell = game.atlas.cellPx;
    const at = (r: { col: number; row: number; cols: number }): [number, number] => [(r.col + Math.floor(r.cols / 2)) * cell + 2, r.row * cell + 2];
    const z = game.ui.z;
    click(game, ...at(shown(game).up));
    expect(game.ui.z).toBe(z + 1);
    click(game, ...at(shown(game).down));
    click(game, ...at(shown(game).down));
    expect(game.ui.z).toBe(z - 1);
    // The track's top is above the marker, its bottom below it.
    const track = shown(game).track;
    click(game, (track.col + 1) * cell + 2, track.row * cell + 1);
    expect(game.ui.z).toBe(z);
    click(game, (track.col + 1) * cell + 2, (track.row + track.rows) * cell - 1);
    expect(game.ui.z).toBe(z - 1);
    // The keys do the same.
    game.handleKey(press('>'));
    expect(game.ui.z).toBe(z);
  });

  it("Settings' Minimap row turns both off; a click there is the map's again", async () => {
    const { game } = await graphicsGame('t963-off');
    const l = shown(game);
    game.changeSettings({ minimap: false });
    expect(game.fortress.minimap.layout()).toBeNull();
    expect(game.uiSurface?.marks.some((m) => m.kind === 'panel' && m.rect.col === l.box.col)).toBe(false);
    const cell = game.atlas.cellPx;
    click(game, (l.picture.col + 2) * cell, (l.picture.row + 2) * cell);
    // A plain click on the map opens Look.
    expect(game.ui.panel).toBe('look');
    game.changeSettings({ minimap: true });
    expect(game.fortress.minimap.layout()).not.toBeNull();
  });

  it('the Settings row Minimap shows in graphics mode only and toggles the setting', async () => {
    const { game } = await graphicsGame('t963-settings');
    game.openSettings();
    const text = (): string => game.textRows().join('\n');
    // Graphics zoom is a stepper in graphics mode; Minimap's words stay under its switch.
    expect(text()).toMatch(/Graphics zoom +\[←\] Auto +\[→\] *\n +Minimap +\[on\]/);
    for (let k = 0; k < 30; k += 1) game.handleKey(press('ArrowDown'));
    game.handleKey(press('Enter'));
    expect(game.userSettings.minimap).toBe(false);
    expect(text()).toMatch(/Minimap +\[off\]/);
    game.changeSettings({ display: 'glyphs' });
    expect(text()).not.toContain('Minimap');
  });

  it('glyph mode draws neither', async () => {
    const canvas = new RasterCanvas(1, 1, masks);
    const game = new Game({ canvas, seed: 't963-glyphs', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start({ embark: 'default' });
    game.render();
    expect(game.fortress.minimap.layout()).toBeNull();
    expect(game.uiSurface?.marks.some((m) => m.kind === 'panel')).toBe(false);
  });
});

describe('T-963 the picture', () => {
  it('an undiscovered tile is dark; an open one shows what lies below it, dimmed', async () => {
    const { game } = await graphicsGame('t963-colours');
    const map = game.host.readers.map;
    const palette = new Palette(registry);
    const materials = new Int32Array(registry.table('materials').ids().length + 1).fill(palette.color('gray'));
    const z = game.ui.z;
    const colours = levelColours(map, z, palette, materials);
    for (let y = 0; y < map.h; y += 7) {
      for (let x = 0; x < map.w; x += 7) {
        const i = map.index(x, y, z);
        if ((map.flagsAt(i) & TileFlag.Discovered) === 0) expect(colours[y * map.w + x]).toBe(palette.color('undiscovered'));
      }
    }
    // Above the surface every discovered column shows the ground, dimmed: never the sky's colour where ground is near.
    const sky = levelColours(map, Math.min(map.d - 1, z + 1), palette, materials);
    const c = game.mapView.centre();
    expect(sky[c.y * map.w + c.x]).not.toBe(palette.color('undiscovered'));
  });
});
