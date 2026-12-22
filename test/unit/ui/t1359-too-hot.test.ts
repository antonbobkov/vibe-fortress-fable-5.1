/**
 * T-1359: heat that stops a crop is told: the farm plot panel's "Too hot to grow" note, as the cold
 * one, and an alert once a season when a plot's growing crops stop for heat.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { MaterialsSystem } from '@systems/materials';
import type { PlantRow } from '@systems/plants';
import { AnnouncementLog } from '@ui/announcements';
import { drawZonesPanel } from '@ui/panels/zones';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { registry, surface } from './ui-fixture';

const barley = registry.table<PlantRow>('plants').byId('barley') as PlantRow;

describe('T-1359 the farm plot panel says when its crop is too hot', () => {
  it('names the hot tiles, the maximum and the crop, and that it grows when the heat breaks', async () => {
    const g = new Game({ canvas: new MockCanvas(), seed: 't1359', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await g.start({ embark: 'default' });
    const map = g.host.readers.map;
    const tiles = [map.index(40, 30, g.ui.z), map.index(41, 30, g.ui.z), map.index(42, 30, g.ui.z)];
    g.host.submit({ type: 'CreateZone', zoneType: 'farm_plot', tiles });
    g.host.step(1);
    const zoneId = g.host.readers.of<BuildingsReader>('14').zoneAt(tiles[0] as number);
    g.host.submit({ type: 'SetPlotCrop', zoneId, season: g.host.readers.calendar.season, speciesId: 'barley' });
    g.host.step(1);
    g.fortress.zones.selected = zoneId;
    g.ui.panel = 'zones';
    g.ui.sidebar = true;
    const rows = (): string => {
      const s = surface(36, 40);
      drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, g.fortress.zones, g.fortress.ctx);
      return s.lines().map((line) => line.trimEnd()).join('\n');
    };
    const materials = g.host.world.scheduler.byId('05') as MaterialsSystem;
    for (const tile of tiles) materials.forceTemperature(tile, 20);
    expect(rows()).not.toContain('Too hot');
    for (const tile of tiles) materials.forceTemperature(tile, 38);
    const text = rows();
    expect(text).toContain('Too hot to grow: 3 of 3 tiles are');
    expect(text).toContain(`over ${barley.maxC}°C for barley.`);
    expect(text.replace(/\s+/g, ' ')).toContain('It grows again when the heat breaks');
    expect(text).not.toContain('Too cold');
  });
});

describe('T-1359 an alert when the heat stops a plot\'s crops', () => {
  it('tells it once a season, naming the plot, the crop and the maximum', () => {
    const w = new TestWorld({ seed: 't1359-alert', world: 'flat-test', embark: 'none' });
    const tiles = [w.index(20, 20, FLAT_TEST_SURFACE_Z), w.index(21, 20, FLAT_TEST_SURFACE_Z)];
    w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles });
    w.step(1);
    for (const tile of tiles) w.plantCrop(tile, 'barley', 1);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
    for (const tile of tiles) w.forceTemperature(tile, 20);
    w.step(TICKS_PER_HOUR * 2);
    expect(log.lines.some((l) => l.key === 'announce.crop_heat')).toBe(false);
    w.forceTemperature(tiles[0] as number, 38);
    // T-1375: told at the turn of a day whose mean was over the maximum, not at the first hot hour.
    w.step(TICKS_PER_DAY * 3);
    const told = log.lines.filter((l) => l.key === 'announce.crop_heat');
    expect(told).toHaveLength(1);
    expect(told[0]?.text).toMatch(/^Farm plot #\d+: the heat has stopped the barley \(1 of 2 crops over 30°C all day on average\)\./);
    expect(told[0]?.severity).toBe('alert');
    expect(told[0]?.focus).toBe(tiles[0]);
  });
});
