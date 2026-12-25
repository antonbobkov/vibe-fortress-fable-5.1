/**
 * T-1639, 18 § Player-facing behavior, The hall lies open: the hole is told as the first door is set to Lock on alert
 * and as a dig opens a hall that could be shut, not first when the raiders are there; and it is looked for seldom.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ThreatsReader } from '@systems/threats';
import { Keymap, type KeymapRow } from '@ui/keymap';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { Strings } from '@ui/strings';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';

function screenOf(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, Keymap.fromRows(w.game.registry.derived<readonly KeymapRow[]>('keymap')), new Strings(w.game.registry));
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  return screen;
}

/** A hall under the grass with its hearth, a stair up behind a door, and with `ramp` a second way up at (34, 24). */
function dugHall(seed: string, ramp: boolean) {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - 1);
  w.digRoom(25, 21, Z - 1, 8, 8);
  w.carve(w.index(25, 18, Z), TileKind.StairsDown);
  w.carve(under(25, 18), TileKind.StairsUp);
  w.carve(under(25, 19), TileKind.Floor);
  w.carve(under(25, 20), TileKind.Floor);
  if (ramp) openRamp(w, 34);
  for (let x = 20; x <= 40; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(25, 20), 'granite');
  const screen = screenOf(w);
  w.step(2);
  const said = (): string[] => screen.log.lines.filter((l) => l.key?.startsWith('announce.hall_open') === true).map((l) => l.text);
  const lock = (id: EntityId): void => { w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' }); w.step(1); };
  return { w, door, screen, said, lock, under };
}

/** A ramp up to the grass at (x, 24), with the floor tile west of it. */
function openRamp(w: TestWorld, x: number): void {
  w.carve(w.index(x - 1, 24, Z - 1), TileKind.Floor);
  w.carve(w.index(x, 24, Z - 1), TileKind.Ramp);
  w.game.world.services.terrain.setKind(w.index(x, 24, Z), TileKind.Open, 0);
}

function dig(w: TestWorld, tile: TileIndex): void {
  const before = w.events('JobCompleted').filter((e) => e['jobType'] === 'dig').length;
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [tile], priority: 5 } as never).ok).toBe(true);
  w.until(() => w.events('JobCompleted').filter((e) => e['jobType'] === 'dig').length > before, 3000);
  expect(w.map.designation[tile]).toBe(Designation.None);
}

describe('T-1639 the open hall is told in time', () => {
  it('as the first door is set to Lock on alert, once; a second door says nothing more', () => {
    const f = dugHall('t1639-door', true);
    expect(f.said()).toEqual([]);
    f.lock(f.door);
    const line = `That door will lock. The hall also lies open at (34,24,z${Z - 1}), on a ramp: a wall or a door on the tile inside it would shut it.`;
    expect(f.said()).toEqual([line]);
    const second = f.w.build('door', f.under(25, 19), 'granite');
    f.lock(second);
    f.w.step(2 * TICKS_PER_DAY);
    expect(f.said()).toEqual([line]);
  });

  it('nothing is told, or looked for, in a hall with no such door', () => {
    const f = dugHall('t1639-none', true);
    const look = vi.spyOn(f.w.readers.of<ThreatsReader>('18'), 'hallWay');
    f.w.step(2 * TICKS_PER_DAY);
    expect(look).not.toHaveBeenCalled();
    expect(f.said()).toEqual([]);
    expect(f.screen.ui.hallShut).toBeNull();
  });

  it('as a dig opens a hall that could be shut; a dig that joins nothing is not even looked into', () => {
    const f = dugHall('t1639-dug', false);
    f.w.spawnDwarf({ at: f.under(30, 24), skills: { mining: 10 } });
    f.w.spawnItem('pick', 'iron', f.under(30, 25));
    // A pit with a ramp up to the grass, one tile of rock from the hall's east wall.
    openRamp(f.w, 35);
    f.lock(f.door);
    expect(f.said()).toEqual([]);
    expect(f.screen.ui.hallShut).toBe(true);
    const look = vi.spyOn(f.w.readers.of<ThreatsReader>('18'), 'hallWay');
    dig(f.w, f.under(33, 27));
    dig(f.w, f.under(33, 28));
    expect(look).not.toHaveBeenCalled();
    dig(f.w, f.under(33, 24));
    expect(look).toHaveBeenCalledTimes(1);
    expect(f.said()).toEqual([`The digging has opened the hall to the outside at (35,24,z${Z - 1}), on a ramp: a wall or a door on the tile inside it would shut it.`]);
  });

  it('what was known of the hall is saved; a save from before it was kept is told at its next day', () => {
    const ui = { ...defaultUiState(Z), hallShut: true };
    const loaded = defaultUiState(Z);
    fromSaved(loaded, toSaved(ui, []));
    expect(loaded.hallShut).toBe(true);

    const f = dugHall('t1639-old', true);
    f.lock(f.door);
    f.screen.ui.hallShut = null;
    f.w.step(TICKS_PER_DAY);
    expect(f.said()[1]).toMatch(/^The hall still lies open at \(34,24,/);
    f.w.step(TICKS_PER_DAY);
    expect(f.said()).toHaveLength(2);
  });
});
