/** T-1927: a door says that it holds no water, and a floodgate how long to open it for a muddy floor; the time is the rules'. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { PlantsReader } from '@systems/plants';
import { CROP_DROWN_LEVEL } from '@systems/plants/constants';
import { BuildingPanel } from '@ui/panels/building';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const GATE_LINE = 'Mud for a farm: let water into the room for about an hour per 10 tiles, then shut it. Deep water does not dry up.';

function lines(w: TestWorld, id: number): string[] {
  const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, shiftLetters: false } as unknown as PanelContext;
  const panel = new BuildingPanel();
  panel.id = id;
  return panel.lines(ctx).map((l) => l.text);
}

/** A sea two levels deep, a tunnel one level below its surface with a gate in it, and a room in the rock at its end. */
function seaRoom(seed: string, cols: number, rows: number): { w: TestWorld; gate: number; room: TileIndex[]; swing: (open: boolean) => void } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const z = Z - 4;
  w.digRoom(17, 21, z, 7, 1);
  w.digRoom(24, 18, z, cols, rows);
  for (let x = 17; x < 24 + cols; x += 1) for (let y = 18; y < 18 + rows; y += 1) w.discover(w.index(x, y, z));
  const gate = w.build('floodgate_building', w.index(19, 21, z), 'granite');
  for (let x = 10; x <= 16; x += 1) {
    for (let y = 18; y <= 24; y += 1) {
      w.carve(w.index(x, y, z), TileKind.Floor);
      w.carve(w.index(x, y, z + 1), TileKind.Open);
      w.setFluid(w.index(x, y, z), 7, 'water', true);
      w.setFluid(w.index(x, y, z + 1), 7, 'water', true);
    }
  }
  const lever = w.build('lever', w.index(30, 40, Z), 'granite');
  w.game.world.entities.add(lever, C.Building, { ...w.game.world.entities.get(lever, C.Building)!, linkedIds: [gate] });
  const room: TileIndex[] = [];
  for (let x = 24; x < 24 + cols; x += 1) for (let y = 18; y < 18 + rows; y += 1) room.push(w.index(x, y, z));
  return { w, gate, room, swing: (on) => w.game.world.emit({ type: 'MechanismTriggered', sourceId: lever, on }) };
}

describe('T-1927 water through a locked door', () => {
  it('a door says that water runs through it, and a floodgate how long to open it', () => {
    const w = new TestWorld({ seed: 't1927', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.digRoom(20, 20, Z - 3, 5, 1);
    for (let x = 20; x < 25; x += 1) w.discover(w.index(x, 20, Z - 3));
    const door = w.build('door', w.index(21, 20, Z - 3), 'granite');
    const gate = w.build('floodgate_building', w.index(23, 20, Z - 3), 'granite');
    expect(lines(w, door)).toContain('Water runs through it. A floodgate holds water.');
    expect(lines(w, gate)).toContain('Granite · built · closed');
    w.game.world.entities.add(gate, C.Building, { ...w.game.world.entities.get(gate, C.Building)!, toggled: true });
    expect(lines(w, gate)).toContain('Granite · built · open');
    expect(lines(w, door)).not.toContain(GATE_LINE);
    expect(lines(w, gate)).toContain(GATE_LINE);
  });

  it.each([[70, 10, 7], [20, 5, 4]])('a room of %i tiles, let fill for an hour per 10 tiles, is mud and takes a farm plot that is planted', (tiles, cols, rows) => {
    const { w, gate, room, swing } = seaRoom(`t1927-${tiles}`, cols, rows);
    expect(room).toHaveLength(tiles);
    w.step(TICKS_PER_HOUR);
    expect(w.fluidSum(room)).toBe(0);
    expect(w.readers.of<BuildingsReader>('14').zoneTileQualifies('farm_plot', room[0] as TileIndex)).toBe(false);
    swing(true);
    w.step((tiles / 10) * TICKS_PER_HOUR);
    swing(false);
    w.step(TICKS_PER_DAY);
    expect(w.game.world.entities.get(gate, C.Building)?.toggled).toBe(false);
    const muddy = room.filter((t) => (w.map.flagsAt(t) & TileFlag.Mud) !== 0);
    const deep = room.filter((t) => w.map.fluidLevelAt(t) >= CROP_DROWN_LEVEL);
    expect(muddy.length).toBeGreaterThanOrEqual(tiles * 0.9);
    expect(deep).toEqual([]);
    const zone = w.zone('farm_plot', muddy);
    const plants = w.readers.of<PlantsReader>('07');
    expect(muddy.filter((t) => plants.unplantableReason(t) !== null)).toEqual([]);
    // And a dwarf in the room plants it.
    w.spawnDwarf({ at: room[room.length - 1] as TileIndex });
    w.spawnItem('seed', 'dimcap', room[room.length - 1] as TileIndex, 20);
    for (let season = 0; season < 4; season += 1) expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: zone, season, speciesId: 'dimcap' }).ok).toBe(true);
    w.step(2 * TICKS_PER_DAY);
    expect(w.events('CropPlanted').length).toBeGreaterThan(0);
  });

  it('left open for a day the room is a lake, and stays one', () => {
    const { w, room, swing } = seaRoom('t1927-day', 10, 7);
    swing(true);
    w.step(TICKS_PER_DAY);
    swing(false);
    w.step(14 * TICKS_PER_DAY);
    expect(room.filter((t) => w.map.fluidLevelAt(t) >= CROP_DROWN_LEVEL).length).toBeGreaterThan(60);
  });
});
