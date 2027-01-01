/**
 * A soldier the alert locked into the gate room was told of as "dying of thirst, shut in at (x,y,z) with no way to drink", and the
 * line did not say that a door of the player's own held him. It says what opens it (`reports/audits/2027-01-01-old-saves.md`).
 */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const DEEP = FLAT_TEST_SURFACE_Z - 2;

/** Dig a room and open it to view, as a finished dig leaves it. */
function dig(w: TestWorld, x: number, y: number, width: number): void {
  w.digRoom(x, y, DEEP, width, 1);
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= width; dx += 1) w.discover(w.index(x + dx, y + dy, DEEP));
}

/** A hall with the hearth and the ale, and a room off it behind one door, with a dwarf in each. */
function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  dig(w, 10, 10, 7);
  w.build('hearth', w.index(10, 10, DEEP), 'granite');
  const door = w.build('door', w.index(14, 10, DEEP), 'oak');
  const runa = w.spawnDwarf({ at: w.index(16, 10, DEEP), name: 'Runa Ashbrow' });
  w.spawnDwarf({ at: w.index(12, 10, DEEP), name: 'Asa Forgehall' });
  w.spawnItem('drink', 'ale', w.index(13, 10, DEEP), 10);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const thirst = (id: EntityId): string | undefined => log.announce({ type: 'Starving', id, need: 'thirst' } as GameEvent, w.readers, w.tick)?.line.text;
  return { w, door, runa, thirst };
}
const SHUT = `Runa Ashbrow is dying of thirst, shut in at (16,10,z${DEEP}) with no way to drink.`;

it('behind a door locked by hand, the line says which to unlock', () => {
  const { w, door, runa, thirst } = setup('old-saves-lock');
  w.submit({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  w.step(2);
  expect(thirst(runa)).toBe(`${SHUT} Unlock Door #1.`);
});

it('behind the lock of an alert, the line says that [m] [1] opens it', () => {
  const { w, door, runa, thirst } = setup('old-saves-alert');
  w.submit({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
  w.submit({ type: 'SetAlert', level: 'hearth' });
  // The alert's lock waits for those on their way home: she is held at her post till it shuts.
  const buildings = w.readers.of<BuildingsReader>('14');
  for (let k = 0; k < ALERT_LOCK_GRACE_TICKS + 120 && buildings.mechanismState(door) !== 'locked'; k += 1) { w.step(1); w.game.movement.teleport(runa, w.index(16, 10, DEEP)); }
  expect(buildings.mechanismState(door)).toBe('locked');
  expect(thirst(runa)).toBe(`${SHUT} [m] [1] opens Door #1.`);
});

it('behind rock, nothing opens, and the line says nothing of it', () => {
  const { w, runa, thirst } = setup('old-saves-rock');
  dig(w, 20, 20, 1);
  w.game.movement.teleport(runa, w.index(20, 20, DEEP));
  w.step(1);
  expect(thirst(runa)).toBe(`Runa Ashbrow is dying of thirst, shut in at (20,20,z${DEEP}) with no way to drink.`);
});
