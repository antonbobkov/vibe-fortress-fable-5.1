/**
 * T-1661, 18 § Player-facing behavior, The hall lies open: a hearth shut in behind a door of its own does not hide a
 * hole in the rest of the hall, and the next hole is told as the first is shut.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ThreatsReader } from '@systems/threats';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { Keymap, type KeymapRow } from '@ui/keymap';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { Strings } from '@ui/strings';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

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

/** The hearth room (x 25 to 30), a door at (31, 24), and a store (x 32 to 39) with a ramp to the grass at (41, y) for each of `ramps`. */
function twoRooms(seed: string, ramps: readonly number[]) {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - 1);
  w.digRoom(25, 21, Z - 1, 6, 8);
  w.carve(under(31, 24), TileKind.Floor);
  w.digRoom(32, 21, Z - 1, 8, 8);
  for (const y of ramps) {
    w.carve(under(40, y), TileKind.Floor);
    w.carve(under(41, y), TileKind.Ramp);
    w.game.world.services.terrain.setKind(w.index(41, y, Z), TileKind.Open, 0);
  }
  for (let x = 20; x <= 45; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(31, 24), 'granite');
  w.zone('stockpile', [under(34, 23), under(35, 23)]);
  const screen = screenOf(w);
  w.step(2);
  const said = (): string[] => screen.log.lines.filter((l) => l.key?.startsWith('announce.hall_open') === true).map((l) => l.text);
  const lock = (id: EntityId): void => { w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' }); w.step(1); };
  const alarm = (level: 'calm' | 'hearth'): void => { w.game.world.applyCommand({ type: 'SetAlert', level }); w.step(1); };
  const open = (): ReturnType<ThreatsReader['openHall']> => w.readers.of<ThreatsReader>('18').openHall(true);
  return { w, door, screen, said, lock, alarm, open, under };
}

const at = (x: number, y: number): string => `(${x},${y},z${Z - 1}), on a ramp: a wall or a door on the tile inside it would shut it.`;

describe('T-1661 the rest of the hall, behind the hearth\'s own door', () => {
  it('the alarm names the hole in the outer room, also once the door is locked, and nothing once it is walled', () => {
    const f = twoRooms('t1661-one', [24]);
    f.lock(f.door);
    expect(f.said()).toEqual([`That door will lock and keep the hearth safe. The rest of the hall lies open at ${at(41, 24)}`]);
    f.alarm('hearth');
    const line = `The hearth is safe behind its door. The rest of the hall lies open at ${at(41, 24)}`;
    expect(f.said().slice(1)).toEqual([line]);
    f.w.step(700);
    expect(f.open()).toEqual({ tile: f.under(41, 24), doorId: 0, held: false, rest: true });
    const s = surface(160, 40);
    drawThreatsPanel(s, { col: 0, row: 0, cols: 160, rows: 40 }, new ThreatsPanel(), { ...f.screen.ctx, readers: f.w.readers });
    expect(s.lines().join('\n')).toContain('The hearth is safe behind its door. The rest of the hall lies open at (41,24,');
    f.w.build('wall', f.under(40, 24), 'granite');
    f.w.step(1);
    expect(f.open()).toBeNull();
    f.alarm('calm');
    f.alarm('hearth');
    expect(f.said()).toHaveLength(2);
    expect(f.screen.ui).toMatchObject({ hallShut: true, hallHole: null });
  });

  it('with two holes, the second is told as the first is walled up, from a save too', () => {
    const f = twoRooms('t1661-two', [22, 27]);
    f.lock(f.door);
    f.alarm('hearth');
    const first = f.w.map.unpack(f.screen.ui.hallHole as TileIndex).y;
    const other = first === 22 ? 27 : 22;
    const loaded = defaultUiState(Z);
    fromSaved(loaded, toSaved(f.screen.ui, []));
    expect(loaded.hallHole).toBe(f.under(41, first));
    f.w.build('wall', f.under(40, first), 'granite');
    f.w.step(1);
    expect(f.said()[2]).toBe(`The rest of the hall still lies open at ${at(41, other)}`);
    f.w.build('wall', f.under(40, other), 'granite');
    f.w.step(2);
    expect(f.said()).toHaveLength(3);
  });

  it('a store across the yard is no part of the hall', () => {
    const f = twoRooms('t1661-shed', []);
    // A cellar of its own with an open ramp, joined to nothing.
    f.w.digRoom(48, 21, Z - 1, 3, 3);
    f.w.carve(f.under(51, 22), TileKind.Ramp);
    f.w.game.world.services.terrain.setKind(f.w.index(51, 22, Z), TileKind.Open, 0);
    f.w.zone('stockpile', [f.under(49, 22)]);
    f.lock(f.door);
    f.alarm('hearth');
    expect(f.said()).toEqual([]);
  });
});
