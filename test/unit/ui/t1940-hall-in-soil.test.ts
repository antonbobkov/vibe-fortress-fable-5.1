/**
 * T-1940, 18 § Siege breakers, A hall in soil: the rooms a sapper can dig into from beside are named once, from the
 * season before the first may come, and listed in Threats and on the room's page while they lie so; a hall in rock, a
 * room lined with built walls, and a hall no sapper comes to, hear nothing.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_LAYERS, FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z, HeadlessGame } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { LocalMapSpec } from '@systems/embark/spec';
import { tilesInSoil } from '@systems/threats/soil';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import type { PanelContext } from '@ui/panels/context';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { drawZonesPanel, ZoneTool } from '@ui/panels/zones';
import { roomsInSoil } from '@ui/soil-rooms';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const DAY: readonly GameEvent[] = [{ type: 'DayPassed' } as GameEvent];
const RZ = Z - 1;

/** A room of three by three, a level down, cut in `stuff`. */
function hall(seed: string, peril: number, stuff = 'loam') {
  const spec = { ...FLAT_TEST_SPEC, peril, traits: [] } as LocalMapSpec;
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', spec, systems: HeadlessGame.standardSystems(spec, FLAT_TEST_LAYERS), surfaceWildlife: 'none' });
  const material = w.game.registry.table('materials').index(stuff);
  for (let y = 8; y <= 20; y += 1) for (let x = 8; x <= 30; x += 1) { w.carve(w.index(x, y, RZ), TileKind.Wall, material); w.discover(w.index(x, y, RZ)); }
  const room = (type: string, x0: number): { id: EntityId; tiles: number[] } => {
    const tiles: number[] = [];
    for (let y = 12; y <= 14; y += 1) for (let x = x0; x <= x0 + 2; x += 1) { w.carve(w.index(x, y, RZ), TileKind.Floor, material); tiles.push(w.index(x, y, RZ)); }
    w.step(1);
    return { id: w.zone(type, tiles), tiles };
  };
  return { w, room };
}

/** The readers at another day: season `s` of year `y`. */
function at(readers: ReaderSet, y: number, s: number): ReaderSet {
  const tick = ((y - 1) * 4 + s) * DAYS_PER_SEASON * TICKS_PER_DAY;
  return Object.assign(Object.create(readers), { calendar: { tick, hour: 0, dayOfSeason: 0, season: s, seasonName: '', year: y, dayOfYear: s * DAYS_PER_SEASON, isDaylight: false } }) as ReaderSet;
}

function ears(w: TestWorld) {
  const log = new AnnouncementLog(strings, w.game.registry);
  const ui = defaultUiState(Z);
  const hints = new HintEngine(w.game.registry, ui, log);
  const on = (y: number, s: number): string[] => {
    const before = log.lines.length;
    hints.onEvents(DAY, at(w.readers, y, s));
    return log.lines.slice(before).map((l) => l.text).filter((t) => t.includes('Sappers'));
  };
  return { on, ui, hints };
}

describe('T-1940 what lies in soil', () => {
  it('a room with a wall of soil beside it does; one in rock, or lined with built walls, does not', () => {
    const soil = hall('t1940-soil', 4);
    const a = soil.room('stockpile', 12);
    const b = soil.room('barracks', 20);
    expect(tilesInSoil(soil.w.readers.map, soil.w.game.registry, a.tiles)).toBe(8);
    expect(roomsInSoil(soil.w.readers, soil.w.game.registry).sort()).toEqual([a.id, b.id].sort());
    for (let y = 11; y <= 15; y += 1) for (let x = 11; x <= 15; x += 1) {
      const edge = (x === 11 || x === 15) !== (y === 11 || y === 15);
      if (!edge) continue;
      soil.w.carve(soil.w.index(x, y, RZ), TileKind.Floor, soil.w.game.registry.table('materials').index('loam'));
      soil.w.build('wall', soil.w.index(x, y, RZ));
    }
    soil.w.step(1);
    expect(tilesInSoil(soil.w.readers.map, soil.w.game.registry, a.tiles)).toBe(0);
    expect(roomsInSoil(soil.w.readers, soil.w.game.registry)).toEqual([b.id]);
    const rock = hall('t1940-rock', 4, 'granite');
    rock.room('stockpile', 12);
    expect(roomsInSoil(rock.w.readers, rock.w.game.registry)).toEqual([]);
  });
});

describe('T-1940 the line a season ahead', () => {
  it('at peril 4 comes in the winter of Year 2, once, and names the rooms', () => {
    const h = hall('t1940-line', 4);
    h.room('stockpile', 12);
    h.room('barracks', 20);
    const { on } = ears(h.w);
    expect(on(1, 3)).toEqual([]);
    expect(on(2, 2)).toEqual([]);
    expect(on(2, 3)).toEqual(['☼ Sappers may come from spring on, once renown is 20. They dig through soil: Stockpile #1 and Barracks #1 lie in it. Line them with built walls and floors, or move them into rock. [t] lists them.']);
    expect(on(2, 3)).toEqual([]);
    expect(on(3, 0)).toEqual([]);
  });

  it('a room dug in soil later is told of then; one room has its own words', () => {
    const h = hall('t1940-late', 4);
    const { on } = ears(h.w);
    expect(on(3, 1)).toEqual([]);
    h.room('stockpile', 12);
    expect(on(3, 2)).toEqual(['☼ Sappers may come from now on, once renown is 20. They dig through soil: Stockpile #1 lies in it. Line it with built walls and floor, or move it into rock. [t] lists it.']);
  });

  it('a hall in rock, a hall no sapper comes to, and one that has met sappers never hear it', () => {
    const rock = hall('t1940-rock-line', 4, 'granite');
    rock.room('stockpile', 12);
    expect(ears(rock.w).on(3, 0)).toEqual([]);
    const quiet = hall('t1940-quiet', 0);
    quiet.room('stockpile', 12);
    expect(ears(quiet.w).on(9, 0)).toEqual([]);
    const met = hall('t1940-met', 4);
    met.room('stockpile', 12);
    const e = ears(met.w);
    e.hints.show('hint_sapper', 1);
    expect(e.ui.hintsShown).toContain('hint_soil');
    expect(e.on(3, 0)).toEqual([]);
    // A hall of an older save, that was told of sappers before this line was made.
    const old = ears(met.w);
    old.ui.hintsShown.push('hint_sapper');
    expect(old.on(3, 0)).toEqual([]);
  });
});

describe('T-1940 the panels', () => {
  const context = (w: TestWorld, y = 1, season = 0): PanelContext => ({ readers: at(w.readers, y, season), registry: w.game.registry, strings, submit: () => {}, focusOn: () => {} }) as unknown as PanelContext;
  const threats = (w: TestWorld, y = 2): string => {
    const s = surface(60, 60);
    drawThreatsPanel(s, { col: 0, row: 0, cols: 60, rows: 60 }, new ThreatsPanel(), context(w, y));
    return s.lines().map((l) => l.trim()).join(' ').replace(/ +/g, ' ');
  };
  const page = (w: TestWorld, id: EntityId, y = 1): string => {
    const s = surface(46, 40);
    const tool = new ZoneTool();
    tool.selectZone(id);
    drawZonesPanel(s, { col: 0, row: 0, cols: 46, rows: 40 }, tool, context(w, y));
    return s.lines().join('\n');
  };

  it('Threats names them under Breakers, and the room\'s page says so; neither for rock, or where no sapper comes', () => {
    const soil = hall('t1940-panels', 4);
    const a = soil.room('stockpile', 12);
    const b = soil.room('barracks', 20);
    expect(threats(soil.w)).toMatch(/Breakers: .*In soil: Stockpile #1 and Barracks #1\./);
    expect(threats(soil.w, 1), 'the row names no sappers yet').not.toContain('In soil');
    for (const id of [a.id, b.id]) {
      expect(page(soil.w, id).replace(/\s+/g, ' ')).toContain('In soil: sappers can dig in here from Spring, Y3.');
      expect(page(soil.w, id, 3)).toContain('In soil: sappers can dig in here.');
    }
    for (const other of [hall('t1940-panels-rock', 4, 'granite'), hall('t1940-panels-quiet', 0)]) {
      const r = other.room('barracks', 12);
      expect(threats(other.w)).not.toContain('In soil');
      expect(page(other.w, r.id)).not.toContain('In soil');
    }
  });
});
