/**
 * T-878: a farm plot is all lit or all dark (14 § Zones), so the zone tool keeps the tiles that share
 * the light of the tile nearest the drag's first corner: it marks the others `x`, counts them out of
 * "qualify", submits only the kept ones and names the rest in the line after the drag. Before, it
 * showed every qualifying tile green and sent them all, and 14 refused the rectangle whole.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { TileFlag } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const layout = computeLayout(80, 42, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  // A dug chamber's edge: the west half of the rectangle (x 10–12) is dark, the east half (x 13–15) sunlit.
  for (let y = 10; y <= 12; y += 1) for (let x = 10; x <= 12; x += 1) w.game.world.services.terrain.setFlag(w.index(x, y, z), TileFlag.Lit, false);
  const buildings = w.readers.of<BuildingsReader>('14');
  const drag = (x0: number, y0: number, x1: number, y1: number): void => {
    screen.openPanel('zones');
    screen.zones.choose('f');
    const before = w.events('ZoneChanged').length;
    screen.commitZone({ x: x0, y: y0, z }, { x: x1, y: y1, z });
    w.step(1);
    screen.onEvents(w.events('ZoneChanged').slice(before));
  };
  return { w, screen, buildings, drag };
}

describe('T-878 the zone tool keeps a farm plot to one light', () => {
  it('a drag begun in the dark makes a cave plot of the dark tiles and names the lit ones left out', () => {
    const f = setup('t878-dark');
    f.drag(10, 10, 15, 12);
    expect(f.screen.currentNotice).toBe('Farm plot #1 made: 9 tiles (9 left out: 9 lit, the plot is dark). No crop is chosen yet: pick one for each season.');
    const zone = f.buildings.zone(f.screen.zones.selected);
    expect(zone?.tiles.length).toBe(9);
    expect(zone?.tiles.every((t) => !f.buildings.cropLitAt(t))).toBe(true);
  });

  it('a drag begun in daylight makes a surface plot of the lit tiles', () => {
    const f = setup('t878-lit');
    f.drag(15, 12, 10, 10);
    expect(f.screen.currentNotice).toBe('Farm plot #1 made: 9 tiles (9 left out: 9 dark, the plot is lit). No crop is chosen yet: pick one for each season.');
    const zone = f.buildings.zone(f.screen.zones.selected);
    expect(zone?.tiles.every((t) => f.buildings.cropLitAt(t))).toBe(true);
  });

  it('while the rectangle is drawn, the tiles of the other light are not counted as qualifying', () => {
    const f = setup('t878-preview');
    f.screen.openPanel('zones');
    f.screen.zones.choose('f');
    const a = { x: 10, y: 10, z };
    const b = { x: 15, y: 12, z };
    f.screen.zones.anchor = a;
    f.screen.zones.end = b;
    expect(f.screen.statusRow2()).toContain('6×3 (18 tiles, 9 qualify)');
    const joins = f.screen.zones.rectOk(f.screen.ctx, 'farm_plot', a, b);
    expect(joins(f.w.index(11, 11, z))).toBe(true);
    expect(joins(f.w.index(14, 11, z))).toBe(false);
    // Any other kind of zone takes both lights.
    const any = f.screen.zones.rectOk(f.screen.ctx, 'stockpile', a, b);
    expect(any(f.w.index(14, 11, z))).toBe(true);
  });

  it('the light comes from the nearest tile that qualifies when the first corner does not', () => {
    const f = setup('t878-corner');
    // The first corner holds another zone; its nearest farmable neighbour is dark.
    f.w.zone('stockpile', [f.w.index(10, 10, z)]);
    f.drag(10, 10, 15, 12);
    expect(f.screen.currentNotice).toBe('Farm plot #1 made: 8 tiles (10 left out: 1 belong to another zone, 9 lit, the plot is dark). No crop is chosen yet: pick one for each season.');
  });
});
