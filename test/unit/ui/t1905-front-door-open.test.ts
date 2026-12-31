/**
 * T-1905 (play-test 70, cost 3), 18 § Player-facing behavior: a door set to Lock on alert is not locked when an ambush springs,
 * and the notice says so.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const OPEN = 'The front door is open.';

/** A hall under the grass with its hearth, and on its south side a door and a stair up. The raiders come from the north. */
function hall(seed: string, mode: 'lock_on_alert' | 'normal' | 'locked') {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - 1);
  w.digRoom(25, 21, Z - 1, 8, 8);
  w.carve(w.index(25, 31, Z), TileKind.StairsDown);
  w.carve(under(25, 31), TileKind.StairsUp);
  w.carve(under(25, 30), TileKind.Floor);
  w.carve(under(25, 29), TileKind.Floor);
  for (let x = 20; x <= 40; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(25, 29), 'granite');
  w.spawnDwarf({ at: under(27, 23) });
  w.step(1);
  if (mode !== 'normal') w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode });
  w.step(2);
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const notice = (): string => log.announce({ type: 'AmbushSprung', partyId: 2 } as unknown as GameEvent, w.readers, w.readers.calendar.tick)?.line.text ?? '';
  return { w, notice, under };
}

describe('T-1905 the notice of an ambush tells of the open door', () => {
  it('says that the front door is open, before what to do', () => {
    const { notice } = hall('t1905-open', 'lock_on_alert');
    expect(notice()).toMatch(new RegExp(`^An ambush has been sprung! ${OPEN} The alert is Calm: `));
  });

  it('says nothing of it once the alert has locked the door', () => {
    const { w, notice } = hall('t1905-locked', 'lock_on_alert');
    w.submit({ type: 'SetAlert', level: 'hearth' });
    w.step(200);
    expect(notice()).toBe('An ambush has been sprung!');
  });

  it('says nothing of a door that does not lock on alert, nor of one locked by hand', () => {
    expect(hall('t1905-plain', 'normal').notice()).not.toContain(OPEN);
    expect(hall('t1905-hand', 'locked').notice()).not.toContain(OPEN);
  });

  it('says nothing of it with a nearer way in that has no door', () => {
    const { w, notice, under } = hall('t1905-ramp', 'lock_on_alert');
    w.carve(under(28, 20), TileKind.Floor);
    w.carve(under(28, 19), TileKind.Ramp);
    w.game.world.services.terrain.setKind(w.index(28, 19, Z), TileKind.Open, 0);
    w.step(2);
    expect(notice()).not.toContain(OPEN);
  });
});
