/**
 * T-1447: a farm plot counts its tiles that cannot be sown apart, with why (`07` § Farm plots):
 * a plot whose nine tiles are under water at level 4 or more reads "9 under water", not "9 empty".
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import { drawZonesPanel } from '@ui/panels/zones';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup() {
  const w = new TestWorld({ seed: 't1447-flood', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: () => {},
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const tiles: number[] = [];
  for (let y = 20; y < 23; y += 1) for (let x = 20; x < 23; x += 1) tiles.push(w.index(x, y, z));
  f.zones.selected = w.zone('farm_plot', tiles);
  return { w, f, tiles };
}

function text(f: FortressScreen): string {
  const s = surface(36, 40);
  drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, f.zones, f.ctx);
  return s.lines().map((line) => line.trim()).join(' ').replace(/ +/g, ' ');
}

describe('T-1447 a flooded farm plot says why nothing is sown', () => {
  it('nine tiles under water at level 4 read "9 under water", not "9 empty"', () => {
    const a = setup();
    expect(text(a.f)).toContain('0 growing · 0 ripe · 9 empty');
    for (const t of a.tiles) a.w.setFluid(t, 4);
    const after = text(a.f);
    expect(after).toContain('0 growing · 0 ripe · 0 empty · 9 under water (a crop drowns at depth 4)');
    expect(after).not.toContain('9 empty');
  });

  it('water below the drowning depth leaves the tiles empty and plantable', () => {
    const a = setup();
    for (const t of a.tiles.slice(0, 3)) a.w.setFluid(t, 3);
    for (const t of a.tiles.slice(3, 5)) a.w.setFluid(t, 6);
    expect(text(a.f)).toContain('0 growing · 0 ripe · 7 empty · 2 under water');
  });

  // The wider hall's review: after a fire nothing was sown for weeks, and the panel said "empty".
  it('tiles a fire left ash on are counted apart, unless the season\'s crop grows on ash', () => {
    const a = setup();
    const season = a.w.game.world.calendar.season;
    const crop = (speciesId: string) => a.w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: a.f.zones.selected, season, speciesId });
    for (const t of a.tiles) a.w.map.setFlag(t, TileFlag.Ash, true);
    expect(crop('turnip').ok).toBe(true);
    expect(text(a.f)).toContain('0 growing · 0 ripe · 0 empty · 9 under ash (it clears within 28 days)');
    expect(crop('wyrmtongue').ok).toBe(true);
    expect(text(a.f)).toContain('9 empty');
  });
});
