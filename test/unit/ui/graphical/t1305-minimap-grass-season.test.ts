/**
 * T-1305: the graphical minimap's outdoor grass takes its season as the map's does (24 § The minimap
 * and the level gauge; 23's `ISO_GRASS_SEASON`): `grass_green` in spring and summer, leaning toward
 * the season's colour by its share in autumn and winter, and the picture drawn anew in it.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import { type Map3D, TileFlag, TileKind } from '@core/map3d';
import { ISO_GRASS_SEASON } from '@render/constants';
import { blend, Palette } from '@render/palette';
import { GUI_MINIMAP_REFRESH_MS } from '@ui/constants';
import { grassInSeason, pictureGeometry, tileColour } from '@ui/graphical/minimap';
import { TestWorld } from '../../../scenarios/test-world';
import { registry } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const palette = new Palette(registry);
const green = palette.color('grass_green');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-1305 the minimap\'s grass in its season', () => {
  it('is grass_green in spring and summer, and leans toward the season\'s colour in autumn and winter', () => {
    const w = new TestWorld({ seed: 't1305', world: 'flat-test', embark: 'none', startTick: 8 * TICKS_PER_HOUR });
    const none = new Int32Array(1);
    const t = w.index(20, 20, FLAT_TEST_SURFACE_Z);
    w.map.setFlag(t, TileFlag.Grass, true);
    expect(w.readers.map.isOutdoor(t)).toBe(true);
    const seen = [0, 1, 2, 3].map((season) => tileColour(w.readers.map, t, palette, none, null, season));
    expect(seen[0]).toBe(green);
    expect(seen[1]).toBe(green);
    const autumn = ISO_GRASS_SEASON[2] as { color: number; alpha: number };
    const winter = ISO_GRASS_SEASON[3] as { color: number; alpha: number };
    expect(seen[2]).toBe(blend(green, autumn.color, autumn.alpha));
    expect(seen[3]).toBe(blend(green, winter.color, winter.alpha));
    expect(seen[3]).not.toBe(green);
    expect(grassInSeason(palette, 3)).toBe(seen[3]);
  });

  it('paints the picture in winter\'s grass when the season turns', async () => {
    let now = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const masks = fontMasks(registry);
    const canvas = new RasterCanvas(1, 1, masks);
    const game = new Game({ canvas, seed: 't1305-picture', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
    game.startDisplay('graphics');
    await game.start({ embark: 'default' });
    game.host.step(20);
    // A meadow on the surface of the view's level round its centre (the test embark's ground is bare).
    const map = (game.host as unknown as { game: { map: Map3D } }).game.map;
    const c = game.mapView.centre();
    let grassed = 0;
    for (let y = c.y - 10; y <= c.y + 10; y += 1) {
      for (let x = c.x - 10; x <= c.x + 10; x += 1) {
        const i = map.index(x, y, game.ui.z);
        if (map.kindAt(i) !== TileKind.Floor || !game.host.readers.map.isOutdoor(i)) continue;
        map.setFlag(i, TileFlag.Grass, true);
        grassed += 1;
      }
    }
    expect(grassed).toBeGreaterThan(100);
    // The picture is drawn anew once it is old.
    now += GUI_MINIMAP_REFRESH_MS + 1;
    game.render();
    const count = (colour: number): number => {
      const l = game.fortress.minimap.layout();
      if (l === null) throw new Error('no minimap');
      const map = game.host.readers.map;
      const g = pictureGeometry(l.picture, game.atlas.cellPx, map.w, map.h);
      let n = 0;
      for (let y = g.y; y < g.y + g.h; y += 1) for (let x = g.x; x < g.x + g.w; x += 1) if (canvas.pixel(x, y) === colour) n += 1;
      return n;
    };
    const winter = grassInSeason(palette, 3);
    expect(game.host.readers.calendar.season).toBeLessThan(2);
    expect(count(green)).toBeGreaterThan(50);
    expect(count(winter)).toBe(0);
    vi.spyOn(game.host.readers.calendar, 'season', 'get').mockReturnValue(3);
    now += GUI_MINIMAP_REFRESH_MS + 1;
    game.render();
    expect(count(winter)).toBeGreaterThan(50);
    expect(count(green)).toBe(0);
  });
});
