/**
 * T-1850 (play-test 62): a cave farm one level down said "ripe about Winter 7" on the 1st, 8 on the 2nd, 12 on the 6th and 16 on
 * the 11th; the advice sent the player to warm rock, where nothing is sown; and the hint came after the farm was dug.
 * 07 § Player-facing behavior; `panels.md` § Zones, § Calendar.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { DAYS_PER_SEASON, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { comingRows } from '@ui/panels/calendar';
import type { PanelContext } from '@ui/panels/context';
import { ZoneTool, drawZonesPanel } from '@ui/panels/zones';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const [SPRING, AUTUMN, WINTER] = [0, 2, 3];

/** A cave farm `depth` levels under a taiga, sown with cavewheat, in the afternoon of a day of the season. */
function farm(depth: number, season: number, day = 1) {
  const w = new TestWorld({ seed: 't1850', world: 'flat-test', embark: 'none', surfaceWildlife: 'none',
    spec: { ...FLAT_TEST_SPEC, biome: 'taiga' }, startTick: (season * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY + (START_HOUR + 6) * TICKS_PER_HOUR });
  w.digRoom(20, 20, Z - depth, 5, 5);
  const tiles: TileIndex[] = [];
  for (let y = 20; y < 25; y += 1) for (let x = 20; x < 25; x += 1) {
    const tile = w.index(x, y, Z - depth);
    w.carve(tile, TileKind.Floor, w.game.registry.table('materials').index('loam'));
    tiles.push(tile);
  }
  const tool = new ZoneTool();
  tool.selected = w.zone('farm_plot', tiles);
  for (const tile of tiles) w.plantCrop(tile, 'cavewheat', 3);
  w.step(1);
  const ctx = { readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>() } as unknown as PanelContext;
  const panel = (): string => {
    const s = surface(60, 48);
    drawZonesPanel(s, { col: 0, row: 0, cols: 60, rows: 48 }, tool, ctx);
    return s.lines().join(' ').replace(/\s+/g, ' ');
  };
  const calendar = (): string => comingRows(ctx).map((r) => `${r.text}: ${r.when}`).join('\n');
  return { w, panel, calendar };
}

describe('T-1850 a harvest the cold holds back', () => {
  it('has no day, on the plot and in the calendar, on any day of the winter', () => {
    const { w, panel, calendar } = farm(1, WINTER);
    for (let day = 1; day <= 12; day += 1) {
      expect(panel(), `day ${day}`).toContain('25 cavewheat: the cold holds them back. They go on in ');
      expect(panel()).not.toContain('ripe about');
      expect(calendar()).toContain('25 cavewheat, held back by the cold: until ');
      expect(calendar()).not.toContain('Harvest: 25');
      w.step(TICKS_PER_DAY);
    }
  });

  it('three levels down the day is named, and kept', () => {
    const { panel, calendar } = farm(3, WINTER);
    expect(panel()).toMatch(/25 cavewheat growing, ripe about Winter \d+/u);
    expect(calendar()).toContain('Harvest: 25 cavewheat');
  });

  it('in autumn a crop the winter will stop is ripe in the spring, not in the winter', () => {
    const { panel } = farm(1, AUTUMN, DAYS_PER_SEASON - 2);
    expect(panel()).toMatch(/ripe about (Spring|Summer) \d+/u);
  });

  it('the advice says that three levels down is rock, or soil where it is soil', () => {
    const { w, panel } = farm(1, WINTER);
    w.step(12 * TICKS_PER_HOUR); // the small hours
    expect(panel()).toContain('Too cold to grow: 25 of 25 tiles');
    expect(panel()).toContain('3 levels below the surface it stays warm all year. That is rock here: a farm there needs mud, from water let in.');
    w.carve(w.index(22, 22, Z - 3), TileKind.Wall, w.game.registry.table('materials').index('loam'));
    expect(panel()).toContain('Soil 3 levels below the surface stays warm all year.');
  });

  it('the hint comes with the first farm that will freeze, and not with a warm one', () => {
    const shown = (depth: number): readonly string[] => {
      const { w } = farm(depth, SPRING);
      const ui = defaultUiState(Z);
      new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry)).onEvents([{ type: 'HourPassed', hour: 0 }], w.readers);
      return ui.hintsShown;
    };
    expect(shown(1)).toContain('hint_shallow_farm');
    expect(shown(3)).not.toContain('hint_shallow_farm');
  });
});
