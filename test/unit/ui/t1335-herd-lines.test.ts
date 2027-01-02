/**
 * T-1335, T-1336, T-1340 (play-test 24): the herd's lines. A pasture says how long its grass lasts at
 * its grazers; a grazer's breeding cap says in the alert colour when the pastures feed no more; a
 * pasture soon bare is a standing alert that names a pasture with grass to spare, as the starving
 * line does; a note comes 20 days before winter, once a year, while no pasture is under a roof; and
 * after `[p]` the Animals panel's highlight stays on the animals just moved.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { AnnouncementLog } from '@ui/announcements';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { drawZonesPanel } from '@ui/panels/zones';
import type { BuildingsReader } from '@systems/buildings';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import type { WeatherReader } from '@systems/weather';
import { TestWorld } from '../../scenarios/test-world';
import { fgOfText, hexOf, keymap, press, strings, surface, theme } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, f, sent, log };
}

/** A pasture of `n` tiles in rows of `cols` from (x, y), every tile grass, or every other one with `sparse`. */
function pasture(w: TestWorld, x: number, y: number, n: number, cols: number, sparse = false): { id: EntityId; tiles: TileIndex[] } {
  const tiles = Array.from({ length: n }, (_, k) => w.index(x + (k % cols), y + Math.floor(k / cols), z));
  tiles.forEach((tile, k) => w.map.setFlag(tile, TileFlag.Grass, !sparse || (k + Math.floor(k / cols)) % 2 === 0));
  return { id: w.zone('pasture', tiles), tiles };
}

function herd(w: TestWorld, species: string, n: number, zoneId: EntityId, x = 20): EntityId[] {
  return Array.from({ length: n }, (_, k) => {
    const id = w.spawnTame(species, w.index(x + k, 20, z));
    if (zoneId !== 0) expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: id, zoneId }).ok).toBe(true);
    return id;
  });
}

function zoneRows(f: FortressScreen, zoneId: EntityId) {
  f.openPanel('zones');
  f.zones.selectZone(zoneId);
  const s = surface(36, 24);
  drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 24 }, f.zones, f.ctx);
  return { s, rows: s.lines().map((line) => line.slice(1).trimEnd()) };
}

/** Moves the calendar to a day of a season of year `year` (the lines read only the calendar). */
function setDay(w: TestWorld, year: number, season: number, day: number): void {
  w.game.world.calendar.setTick(((year - 1) * DAYS_PER_YEAR + season * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY + TICKS_PER_DAY / 2);
  expect([w.readers.calendar.year, w.readers.calendar.season, w.readers.calendar.dayOfSeason]).toEqual([year, season, day]);
}

describe('T-1335 the pasture says how long its grass lasts', () => {
  it('64 grass, two goats: about 16 days, in the plain colour; four goats on 20 grass: 2 days, in the alert colour', () => {
    const { w, f } = setup('t1335-lasts');
    const meadow = pasture(w, 10, 10, 64, 16);
    herd(w, 'goat', 2, meadow.id);
    // Two grazers eat 2 × 2 × 24 / 25 = 3.84 grass a day; no tile is bare, so none regrows: 64 / 3.84.
    const a = zoneRows(f, meadow.id);
    const at = a.rows.findIndex((row) => row.startsWith('Grass for'));
    expect(a.rows[at]).toBe('Grass for 16 days at 2 grazers');
    expect(fgOfText(a.s, at, 'Grass for')).toBe(hexOf(theme.dim));
    const small = pasture(w, 10, 20, 20, 10);
    herd(w, 'goat', 4, small.id, 30);
    const b = zoneRows(f, small.id);
    const row = b.rows.findIndex((line) => line.startsWith('Grass for'));
    expect(b.rows[row]).toBe('Grass for 2 days at 4 grazers');
    expect(fgOfText(b.s, row, 'Grass for')).toBe(hexOf(theme.alert));
  });

  it('a pasture half bare, its bare tiles beside grass, holds one goat: the regrowth keeps up', () => {
    const { w, f } = setup('t1335-holds');
    const patchy = pasture(w, 10, 10, 64, 8, true);
    herd(w, 'goat', 1, patchy.id);
    // 32 bare tiles beside grass regrow 32 × 0.12 = 3.84 a day, more than one goat's 1.92.
    const { s, rows } = zoneRows(f, patchy.id);
    const at = rows.findIndex((row) => row.startsWith('Grass holds'));
    expect(rows[at]).toBe('Grass holds at 1 grazer');
    expect(fgOfText(s, at, 'Grass holds')).toBe(hexOf(theme.good));
  });
});

describe('T-1335 the breeding cap says when the pastures feed no more', () => {
  function capRow(f: FortressScreen, goat: EntityId) {
    f.openPanel('animals');
    f.animals.list.selected = f.animals.groups(f.ctx).findIndex((ids) => ids.includes(goat));
    const s = surface(40, 40);
    drawAnimalsPanel(s, { col: 0, row: 0, cols: 40, rows: 40 }, f.animals, f.ctx);
    const rows = s.lines().map((line) => line.trim());
    const at = rows.findIndex((row) => row.startsWith('Breeding cap'));
    return { s, rows, at, line: rows[at] ?? '' };
  }

  it('two goats and grass for one: under the cap, "Breeding stopped" and why, in the alert colour (T-1355)', () => {
    const { w, f } = setup('t1335-cap');
    const meadow = pasture(w, 10, 10, 64, 16);
    const goats = herd(w, 'goat', 2, meadow.id);
    const { s, rows, at, line } = capRow(f, goats[0]!);
    expect(line).toBe('Breeding cap: 12');
    expect(fgOfText(s, at, 'Breeding cap')).not.toBe(hexOf(theme.alert));
    expect(rows.slice(at + 1, at + 3)).toEqual(['Breeding stopped: 2 grazers; pastures', 'feed 1 at full grass']);
    expect(fgOfText(s, at + 1, 'Breeding stopped')).toBe(hexOf(theme.alert));
  });

  it('T-1355: a goat with young on the way counts it; with no pasture, it says so; the pasture panel says it too', () => {
    const { w, f } = setup('t1355-cap');
    const meadow = pasture(w, 10, 10, 192, 16);
    const goats = herd(w, 'goat', 2, meadow.id);
    const doe = w.game.world.entities.get(goats[0]!, C.Tame)!;
    w.game.world.entities.add(goats[0]!, C.Tame, { ...doe, pregnantUntil: w.tick + 10 * TICKS_PER_DAY });
    const a = capRow(f, goats[0]!);
    expect(a.rows.slice(a.at + 1, a.at + 3).join(' ')).toBe('Breeding stopped: 2 grazers and 1 unborn; pastures feed 3 at full grass');
    const zone = zoneRows(f, meadow.id);
    expect(zone.rows.join(' ')).toContain('Breeding stopped: 2 grazers and 1 unborn; pastures feed 3 at full grass');
    // The doe not pregnant: room for one more, and no line.
    w.game.world.entities.add(goats[0]!, C.Tame, { ...doe, pregnantUntil: 0 });
    expect(capRow(f, goats[0]!).rows.join(' ')).not.toContain('Breeding stopped');
    expect(zoneRows(f, meadow.id).rows.join(' ')).not.toContain('Breeding stopped');
    w.game.world.applyCommand({ type: 'RemoveZone', zoneId: meadow.id });
    const b = capRow(f, goats[0]!);
    expect(b.rows[b.at + 1]).toBe('Breeding stopped: no pasture feeds the');
  });

  it('grass for four and two goats: the plain cap line', () => {
    const { w, f } = setup('t1335-cap-room');
    const meadow = pasture(w, 10, 10, 256, 16);
    const goats = herd(w, 'goat', 2, meadow.id);
    const { s, at, line } = capRow(f, goats[0]!);
    expect(line).toBe('Breeding cap: 12');
    expect(fgOfText(s, at, 'Breeding cap')).not.toBe(hexOf(theme.alert));
  });
});

describe('T-1355 a grazed-out pasture says it rests', () => {
  it('2 grass of 64 ground and two goats: "Resting: … until it has 32 grass"; regrown to 32, no line', () => {
    const { w, f } = setup('t1355-rest');
    // T-1371: its grazers graze outside once there is a hearth hall.
    w.build('hearth', w.index(40, 30, z), 'granite');
    expect(w.readers.of<BuildingsReader>('14').hearthHallTiles().length).toBeGreaterThan(0);
    const meadow = pasture(w, 10, 10, 64, 16);
    herd(w, 'goat', 2, meadow.id);
    const bare = (w.game.world.scheduler.byId('07') as unknown as { bareSoil: TileIndex[] }).bareSoil;
    meadow.tiles.forEach((tile, k) => { if (k >= 2) { w.map.setFlag(tile, TileFlag.Grass, false); bare.push(tile); } });
    bare.sort((a, b) => a - b);
    const { s, rows } = zoneRows(f, meadow.id);
    const at = rows.findIndex((row) => row.startsWith('Resting'));
    expect(rows.slice(at, at + 2).join(' ')).toBe('Resting: its grazers graze outside until it has 32 grass');
    expect(fgOfText(s, at, 'Resting')).toBe(hexOf(theme.value));
    meadow.tiles.slice(2, 32).forEach((tile) => w.map.setFlag(tile, TileFlag.Grass, true));
    expect(zoneRows(f, meadow.id).rows.join(' ')).not.toContain('Resting');
  });
});

describe('T-1371 before the hall, the resting line says its grazers go out only when starving', () => {
  it('no hearth hall: "Resting until it has 32 grass: no hearth hall yet, …", never "graze outside"', () => {
    const { w, f } = setup('t1371-rest');
    expect(w.readers.of<BuildingsReader>('14').hearthHallTiles()).toEqual([]);
    const meadow = pasture(w, 10, 10, 64, 16);
    herd(w, 'goat', 2, meadow.id);
    const bare = (w.game.world.scheduler.byId('07') as unknown as { bareSoil: TileIndex[] }).bareSoil;
    meadow.tiles.forEach((tile, k) => { if (k >= 2) { w.map.setFlag(tile, TileFlag.Grass, false); bare.push(tile); } });
    bare.sort((a, b) => a - b);
    const { s, rows } = zoneRows(f, meadow.id);
    const at = rows.findIndex((row) => row.startsWith('Resting'));
    expect(rows.slice(at, at + 3).join(' ')).toBe('Resting until it has 32 grass: no hearth hall yet, so its grazers go out only when starving');
    expect(fgOfText(s, at, 'Resting')).toBe(hexOf(theme.value));
    expect(rows.join(' ')).not.toContain('graze outside');
  });
});

describe('T-1336 a pasture soon bare, and the winter note', () => {
  it('Pasture #1 will be bare in 2 days and names Pasture #2, once: the next day folds into the same line', () => {
    const { w, log } = setup('t1336-bare');
    const small = pasture(w, 10, 10, 20, 10);
    const meadow = pasture(w, 10, 20, 300, 20);
    herd(w, 'goat', 4, small.id);
    void meadow;
    const first = log.herdAlerts(w.readers, w.tick);
    expect(first.map((a) => [a.severity, a.line.text])).toEqual([
      ['alert', 'Pasture #1 will be bare in 2 days: 4 grazers, 20 grass. Pasture #2 has 300 grass: [n] [p].'],
    ]);
    log.herdAlerts(w.readers, w.tick + TICKS_PER_DAY);
    expect(log.lines.filter((l) => l.text.startsWith('Pasture #1 will be bare')).length).toBe(1);
    expect(log.lines.at(-1)?.days).toBe(2);
  });

  it('the starving line names the pasture with grass to spare', () => {
    const { w, log } = setup('t1336-starving');
    const small = pasture(w, 10, 10, 20, 10);
    pasture(w, 10, 20, 300, 20);
    const goats = herd(w, 'goat', 4, small.id);
    const line = log.announce({ type: 'AnimalStarving', id: goats[0]! }, w.readers, w.tick);
    expect(line?.line.text).toBe('The goat is starving: Pasture #1 feeds 0 of 4 grazers. Pasture #2 has 300 grass: [n] [p].');
  });

  it('20 days before winter, once a year, with grazers on surface pastures only; none with a cave pasture', () => {
    const { w, log } = setup('t1336-winter');
    const meadow = pasture(w, 10, 10, 64, 16);
    herd(w, 'goat', 3, meadow.id);
    const text = 'Winter in 20 days: snow covers the grass and none regrows until spring. Your 3 grazers need a cave-moss pasture underground, or butcher some ([n] [S-s]).';
    const notes = (): string[] => log.lines.filter((l) => l.text.startsWith('Winter in')).map((l) => l.text);
    for (let day = 1; day <= DAYS_PER_SEASON; day += 1) {
      setDay(w, 1, 2, day);
      log.herdWinterNote(w.readers, w.tick);
    }
    expect(notes()).toEqual([text]);
    expect(log.lines.find((l) => l.text === text)?.severity).toBe('note');
    setDay(w, 2, 2, 9);
    log.herdWinterNote(w.readers, w.tick);
    expect(notes()).toEqual([text, text]);
    // A pasture with grass under a roof: the herd has somewhere to go.
    const cave = pasture(w, 40, 10, 4, 2);
    for (const tile of cave.tiles) w.map.setFlag(tile, TileFlag.Outdoor, false);
    setDay(w, 3, 2, 9);
    expect(log.herdWinterNote(w.readers, w.tick)).toBeNull();
  });

  it('T-1972: where no snow falls the note says only that the grass stops growing', () => {
    const { w, log } = setup('t1972-winter');
    herd(w, 'goat', 3, pasture(w, 10, 10, 64, 16).id);
    Object.assign(w.readers.of<WeatherReader>('06'), { snowsIn: () => false });
    setDay(w, 1, 2, 9);
    expect(log.herdWinterNote(w.readers, w.tick)?.line.text).toBe('Winter in 20 days: no grass grows back until spring. Your 3 grazers need a cave-moss pasture underground, or butcher some ([n] [S-s]).');
  });
});

describe('T-1340 after [p] the highlight stays on the animals just moved', () => {
  it('the goats go to Pasture #1 and their row moves up past the goat on Pasture #2; the highlight follows them, until ↓', () => {
    const { w, f } = setup('t1340-follow');
    const first = pasture(w, 10, 10, 256, 16);
    const second = pasture(w, 10, 30, 256, 16);
    // By pasture number, the unassigned last: the goat on #2, then the two goats with none.
    const goats = herd(w, 'goat', 2, 0);
    const other = herd(w, 'goat', 1, second.id, 30);
    f.openPanel('animals');
    const before = f.animals.groups(f.ctx);
    expect(before.findIndex((ids) => ids.includes(other[0]!))).toBe(0);
    f.animals.list.selected = before.findIndex((ids) => ids.includes(goats[0]!));
    expect(f.animals.list.selected).toBe(1);
    f.key(press('p')); f.key(press('ArrowDown')); f.key(press('Enter'));
    expect(w.readers.of<import('@systems/animals').AnimalsReader>('08').pastureOf(goats[0]!)).toBe(first.id);
    const after = f.animals.groups(f.ctx);
    expect(after.findIndex((ids) => ids.includes(goats[0]!))).toBe(0);
    expect(after[f.animals.list.selected]).toContain(goats[0]!);
    f.key(press('ArrowDown'));
    expect(f.animals.groups(f.ctx)[f.animals.list.selected]).toContain(other[0]!);
  });
});
