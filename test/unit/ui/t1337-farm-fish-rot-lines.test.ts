/**
 * T-1339, T-1341, T-1342 (play-test 24): the crop list's rows say how long a crop takes and what it
 * is for, the plot says when its crops ripen; a surplus that rots is a calm note, not a daily alert,
 * while a hall short of food is still alerted each day; a fishing zone says what it fishes, or that
 * it has no water to fish, and an alert says when no dwarf can reach it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ForagingReader } from '@systems/foraging';
import { fishingTrouble } from '@ui/fishing';
import { drawZonesPanel } from '@ui/panels/zones';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function setup(seed: string, startTick = 10 * TICKS_PER_DAY) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return { w, f: new FortressScreen(host, keymap, strings) };
}

function zoneText(f: FortressScreen, zoneId: EntityId): string {
  f.openPanel('zones');
  f.zones.selectZone(zoneId);
  const s = surface(36, 40);
  drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, f.zones, f.ctx);
  return s.lines().map((line) => line.trim()).join(' ').replace(/ +/g, ' ');
}

function setDay(w: TestWorld, season: number, day: number): void {
  w.game.world.calendar.setTick((season * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY + TICKS_PER_DAY / 2);
  expect([w.readers.calendar.season, w.readers.calendar.dayOfSeason]).toEqual([season, day]);
}

function plot(w: TestWorld, n: number): { id: EntityId; tiles: TileIndex[] } {
  const tiles = Array.from({ length: n }, (_, k) => w.index(10 + k, 10, Z));
  return { id: w.zone('farm_plot', tiles), tiles };
}

describe('T-1339 the crop list and the plot panel', () => {
  it('a row gives, under it, the days to ripen sown in its season and what the crop is for', () => {
    const { w, f } = setup('t1339-rows');
    const farm = plot(w, 4);
    f.zones.selectZone(farm.id);
    const detail = (season: number, id: string): string | undefined => f.zones.farmOptions(f.ctx, season).find((o) => o.id === id)?.note;
    setDay(w, 0, 1);
    expect(detail(0, 'turnip')).toBe('20 days · food');
    expect(detail(0, 'barley')).toBe('28 days · food, drink');
    expect(detail(0, 'flax')).toBe('24 days · cloth');
    // Summer grows at 120: 20 days of growth in 16.
    expect(detail(1, 'turnip')).toBe('16 days · food');
  });

  it('"4 barley growing, ripe about Summer 9" in spring; in autumn turnip that will not ripen says so', () => {
    const { w, f } = setup('t1339-ripen');
    const farm = plot(w, 4);
    setDay(w, 0, 10);
    for (const tile of farm.tiles) w.plantCrop(tile, 'barley');
    // 28 days of growth from Spring 10: 19 days of spring at 100, then 8 of summer at 120 (9.6).
    expect(zoneText(f, farm.id)).toContain('4 barley growing, ripe about Summer 9');
    setDay(w, 2, 20);
    const other = Array.from({ length: 2 }, (_, k) => w.index(10 + k, 14, Z));
    const turnips = w.zone('farm_plot', other);
    for (const tile of other) w.plantCrop(tile, 'turnip');
    expect(zoneText(f, turnips)).toContain('2 turnip growing: will not ripen before frost');
  });

  it('the fertilizer line says what it does; the seed line says where seeds come from', () => {
    const { w, f } = setup('t1339-fertilize');
    const farm = plot(w, 4);
    const text = zoneText(f, farm.id);
    expect(text).toContain('Fertilize: off (0 in stock) +1 yield a plant; uses 1 a sowing (dung, compost, bone ash)');
    expect(text).toContain('Seeds: each harvest gives one (50% of the time two); gathering wild plants and caravans give more.');
  });
});

describe('T-1341 a surplus that rots is a calm note', () => {
  function food(seed: string, cured: number) {
    const { w, f } = setup(seed);
    for (let k = 0; k < 2; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    const keep = (id: EntityId): EntityId => { w.submit({ type: 'ForbidItem', itemId: id, on: true }); return id; };
    const warm = (x: number): TileIndex => { const t = w.index(x, 10, Z); w.forceTemperature(t, 20); return t; };
    keep(w.spawnItem('raw_meat', 'boar_meat', warm(10), 4));
    if (cured > 0) keep(w.spawnItem('cured_meat', 'boar_meat', warm(11), cured));
    // Raw meat keeps 6 days: four days on, it rots within 3.
    w.step(4 * TICKS_PER_DAY);
    return { w, f };
  }

  it('two seasons of food: the rot note at most once in 28 days, in the note colour', () => {
    const { w, f } = food('t1341-surplus', 30);
    const said: string[] = [];
    // Something grows, so farming less helps.
    w.plantCrop(w.index(30, 30, Z), 'turnip');
    for (let d = 0; d < 29; d += 1) {
      const done = f.log.rotAlert(w.readers, w.tick + d * TICKS_PER_DAY);
      if (done !== null) { said.push(`${d}`); expect(done.severity).toBe('note'); }
    }
    expect(said).toEqual(['0', '28']);
    expect(f.log.lines.find((l) => l.key === 'announce.rot_surplus')?.text).toMatch(/^4 food will rot within 3 days\. The stores hold \d+ food, \d+ days' eating: farm less, or cook it and keep it in barrels\.$/);
  });

  it('a week of food: the alert still comes each day', () => {
    const { w, f } = food('t1341-short', 0);
    for (let d = 0; d < 3; d += 1) expect(f.log.rotAlert(w.readers, w.tick + d * TICKS_PER_DAY)?.severity).toBe('alert');
  });

  it('miasma from rotten food with a surplus is one note a day that says why', () => {
    const { w, f } = setup('t1341-miasma');
    for (let k = 0; k < 2; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    const tile = w.index(12, 12, Z);
    w.map.setFlag(tile, TileFlag.Outdoor, false);
    w.forceTemperature(tile, 20);
    w.zone('stockpile', [tile]);
    const rot = w.spawnItem('raw_meat', 'boar_meat', tile, 5);
    w.submit({ type: 'ForbidItem', itemId: rot, on: true });
    const store = w.index(14, 12, Z);
    w.submit({ type: 'ForbidItem', itemId: w.spawnItem('cured_meat', 'boar_meat', store, 40), on: true });
    w.game.world.onEvents((batch) => f.onEvents(batch));
    w.step(7 * TICKS_PER_DAY + TICKS_PER_HOUR);
    const lines = f.log.lines.filter((l) => l.text.includes('iasma'));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.severity).toBe('note');
      expect(line.text).toMatch(/^Rotten food spreads miasma: 5 rotten boar meat in Stockpile #1( \([A-Za-z]+\))?(: refuse is full)?\. /);
    }
    const days = lines.map((l) => Math.floor(l.tick / TICKS_PER_DAY));
    expect(new Set(days).size).toBe(days.length);
  });
});

describe('T-1342 a fishing zone says what it fishes, or why it cannot', () => {
  /** A bank at (5, 5) and a channel of `n` tiles east of it, its water a level down, cut in the rock so it cannot spread. */
  function pond(seed: string, n: number) {
    const { w, f } = setup(seed);
    const bank = w.index(5, 5, Z);
    const water = Array.from({ length: n }, (_, k) => w.index(6 + k, 5, Z - 1));
    for (const tile of water) {
      w.carve(w.index(w.map.xOf(tile), 5, Z), TileKind.Open);
      w.carve(tile, TileKind.Floor);
      w.setFluid(tile, 7);
    }
    w.step(1);
    const foraging = w.readers.of<ForagingReader>('09');
    expect(foraging.waterBodyAt(water[0]!)).toBeDefined();
    const zone = w.zone('fishing', [bank]);
    return { w, f, bank, water, zone };
  }

  it('a lake: its size and fish, and the catch a try', () => {
    const { f, zone } = pond('t1342-lake', 6);
    const text = zoneText(f, zone);
    expect(text).toContain('Fishes a cavern lake of 6 tiles: 12 of 12 fish');
    expect(text).toContain('A try lands a fish 35% of the time, +3% a fishing level');
    expect(text).not.toContain('No fishable water');
  });

  it('its water drained: "No fishable water", and no alert of a path', () => {
    const { w, f, zone, water } = pond('t1342-dry', 6);
    for (const tile of water) w.setFluid(tile, 0);
    w.step(1);
    expect(fishingTrouble(w.readers, zone)).toBe('no_water');
    expect(zoneText(f, zone)).toContain('No fishable water: no tile of it faces deep, open water');
    expect(f.log.fishingAlerts(w.readers, w.tick)).toEqual([]);
  });

  it('walled off from the fisher: "Fishing #1: no dwarf can reach it." once a day, and the panel says so', () => {
    const { w, f, zone } = pond('t1342-walled', 6);
    // Walls round the bank on its three dry sides and corners: the water is on its east.
    for (const [x, y] of [[4, 4], [5, 4], [6, 4], [4, 5], [4, 6], [5, 6], [6, 6]] as const) w.carve(w.index(x, y, Z), TileKind.Wall);
    const fisher = w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.setLabor(fisher, 'fishing');
    w.step(TICKS_PER_DAY / 2);
    expect(fishingTrouble(w.readers, zone)).toBe('no_path');
    expect(zoneText(f, zone)).toContain('No dwarf can reach it: open a way to its banks');
    const said = f.log.fishingAlerts(w.readers, w.tick);
    expect(said.map((a) => [a.severity, a.line.text])).toEqual([['alert', 'Fishing #1: no dwarf can reach it.']]);
    f.log.fishingAlerts(w.readers, w.tick + TICKS_PER_DAY);
    expect(f.log.lines.filter((l) => l.text === 'Fishing #1: no dwarf can reach it.').length).toBe(1);
  });

  it('the zone tool refuses a rectangle with no bank, counting its tiles and naming the rule', () => {
    const { w, f } = setup('t1342-refuse');
    f.zones.kind = 'fishing';
    expect(f.commitZone({ x: 30, y: 30, z: Z }, { x: 32, y: 32, z: Z })).toEqual([]);
    expect(f.statusRow2()).toContain('none of the 9 tiles qualify (a bank facing deep, open water)');
    void w;
  });
});

