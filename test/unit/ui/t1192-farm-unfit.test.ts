/**
 * T-1192: a farm plot's crop list marks the crops that cannot grow there (`panels.md` § Zones):
 * every crop in its place, one that cannot grow on the plot in the row's season dim with a short
 * reason after it in the bad colour ("not in spring", "too cold", "needs ash", "too late").
 */
import { describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { MaterialsReader } from '@systems/materials';
import type { PlantRow } from '@systems/plants';
import { ripeningOutlook, seasonAllows } from '@systems/plants/growth';
import { drawZonesPanel } from '@ui/panels/zones';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { fgOfText, hexOf, press, surface, theme } from './ui-fixture';

async function plot(): Promise<{ g: Game; zoneId: number }> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1192', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  const map = g.host.readers.map;
  const tile = map.index(40, 30, g.ui.z);
  g.host.submit({ type: 'CreateZone', zoneType: 'farm_plot', tiles: [tile, map.index(41, 30, g.ui.z)] });
  g.host.step(1);
  const zoneId = g.host.readers.of<BuildingsReader>('14').zoneAt(tile);
  g.fortress.zones.selected = zoneId;
  g.ui.panel = 'zones';
  g.ui.sidebar = true;
  return { g, zoneId };
}

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

describe('T-1192 the crop list marks crops that cannot grow', () => {
  it('a crop out of its seasons is dim, with "not in <season>" after it in the bad colour, and keeps its place', async () => {
    const { g } = await plot();
    const plants = g.registry.table<PlantRow>('plants');
    for (let season = 0; season < 4; season += 1) {
      const options = g.fortress.zones.farmOptions(g.fortress.ctx, season);
      // Every crop the plot's light allows, A to Z, in every season's list.
      expect(options.map((o) => o.id)).toEqual(g.fortress.zones.farmOptions(g.fortress.ctx, 0).map((o) => o.id));
      for (const option of options.filter((o) => o.id !== '0')) {
        const plant = plants.byId(option.id) as PlantRow;
        if (seasonAllows(plant, plant.kind === 'cave_crop', season)) continue;
        expect(option, `${option.id} in ${SEASONS[season]}`).toMatchObject({ label: plant.name, detail: `not in ${SEASONS[season]}`, dim: true, detailBad: true });
      }
    }
    // Hops grows only in summer: "not in spring" in spring's list, not so in summer's.
    const spring = g.fortress.zones.farmOptions(g.fortress.ctx, 0).find((o) => o.id === 'hops');
    expect(spring).toMatchObject({ label: 'hops', detail: 'not in spring', dim: true });
    const summer = g.fortress.zones.farmOptions(g.fortress.ctx, 1).find((o) => o.id === 'hops');
    expect(summer?.detail).not.toBe('not in summer');
    // Barley, in spring and summer, can grow in this spring's list: plain, its days and use (T-1339), no reason.
    const barley = g.fortress.zones.farmOptions(g.fortress.ctx, 0).find((o) => o.id === 'barley');
    expect(barley?.dim).toBeUndefined();
    expect(barley?.detailBad).toBeUndefined();
    expect(barley?.detail).toBeUndefined();
    expect(barley?.note).toBe('28 days · food, drink');
  });

  it('a crop that grows only on ash says "needs ash" on a plot that is not all ash', async () => {
    const { g } = await plot();
    const ash = g.registry.table<PlantRow>('plants').rows.find((p) => p?.kind === 'crop' && p.tags?.includes('ash') === true) as PlantRow;
    const season = (ash.seasons ?? [0])[0] as number;
    const option = g.fortress.zones.farmOptions(g.fortress.ctx, season).find((o) => o.id === ash.id);
    expect(option).toMatchObject({ label: ash.name, detail: 'needs ash', dim: true, detailBad: true });
  });

  it('on the current season\'s row, a crop no tile of the plot is warm enough for over the season\'s day is "too cold", and too warm for "too hot"', async () => {
    const { g } = await plot();
    const now = g.host.readers.calendar.season;
    const materials = g.host.readers.of<MaterialsReader>('05');
    const next = (now + 1) % 4;
    const growing = (season: number): string[] => g.fortress.zones.farmOptions(g.fortress.ctx, season).filter((o) => o.id !== '0' && o.dim !== true).map((o) => o.id);
    const before = growing(now);
    expect(before.length).toBeGreaterThan(0);
    const nextBefore = growing(next);
    const spy = vi.spyOn(materials, 'seasonTempRangeAt').mockReturnValue([-40, -40]);
    for (const id of before) expect(g.fortress.zones.farmOptions(g.fortress.ctx, now).find((o) => o.id === id)?.detail, id).toBe('too cold');
    // The plot's temperature now says nothing of another season.
    expect(growing(next)).toEqual(nextBefore);
    spy.mockReturnValue([60, 60]);
    for (const id of before) expect(g.fortress.zones.farmOptions(g.fortress.ctx, now).find((o) => o.id === id)?.detail, id).toBe('too hot');
    spy.mockRestore();
    expect(growing(now)).toEqual(before);
  });

  it('on a surface plot, a crop that cannot ripen before its seasons end is "too late"', async () => {
    const { g } = await plot();
    const plants = g.registry.table<PlantRow>('plants');
    const calendar = g.host.readers.calendar;
    let seen = 0;
    for (let season = 0; season < 4; season += 1) {
      for (const option of g.fortress.zones.farmOptions(g.fortress.ctx, season).filter((o) => o.id !== '0')) {
        const plant = plants.byId(option.id) as PlantRow;
        if (plant.kind !== 'crop' || !seasonAllows(plant, false, season) || plant.tags?.includes('ash') === true) continue;
        const late = !ripeningOutlook(plant, season, season === calendar.season ? calendar.dayOfSeason : 1).ripens;
        if (late) seen += 1;
        // A crop the season's midday heat slows can still grow; its warning is not a reason (T-1375).
        const detail = option.detail === 'hot: grows slowly' ? undefined : option.detail;
        expect(detail, `${option.id} in ${SEASONS[season]}`).toBe(late ? 'too late' : undefined);
      }
    }
    // The list of some season holds a crop too late to sow (summer's strawberries, autumn's turnips).
    expect(seen).toBeGreaterThan(0);
  });

  it('the open list draws a crop that cannot grow dim and its reason in the bad colour, and it can still be chosen', async () => {
    const { g, zoneId } = await plot();
    // Spring's row, its list open.
    while (g.fortress.zones.farmRow(g.fortress.ctx) > 0) g.handleKey(press('↑'));
    g.handleKey(press('Enter'));
    expect(g.fortress.zones.farmMenus[0]?.open).toBe(true);
    const s = surface(36, 40);
    drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, g.fortress.zones, g.fortress.ctx);
    const lines = s.lines();
    const row = lines.findIndex((line) => line.includes('hops not in spring'));
    expect(row, lines.join('\n')).toBeGreaterThan(0);
    expect(fgOfText(s, row, 'hops')).toBe(hexOf(theme.dim));
    expect(fgOfText(s, row, 'not in spring')).toBe(hexOf(theme.bad));
    // A crop that can grow keeps its plain colour and its seed note.
    const barley = lines.findIndex((line, k) => k > row - 10 && /^\s*.*barley( \(no seeds\))?\s*$/.test(line) && !line.includes('['));
    expect(barley).toBeGreaterThan(0);
    expect(fgOfText(s, barley, 'barley')).not.toBe(hexOf(theme.dim));
    // Still a choice: the arrows and Enter set it.
    const spy = vi.spyOn(g.host, 'submit');
    const options = g.fortress.zones.farmOptions(g.fortress.ctx, 0).map((o) => o.id);
    const menu = g.fortress.zones.farmMenus[0];
    if (menu !== undefined) menu.highlighted = options.indexOf('hops');
    g.handleKey(press('Enter'));
    expect(spy.mock.lastCall?.[0]).toEqual({ type: 'SetPlotCrop', zoneId, season: 0, speciesId: 'hops' });
  });
});
