/**
 * T-1747, 18 § Player-facing behavior, The hall lies open: a fortification that is not finished is the hole, and the
 * alert names it, with the door on the way that would shut it at once.
 */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ThreatsReader } from '@systems/threats';
import { openHallSaid } from '@ui/open-hall';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

/** The hearth room (x 25 to 30), one tile of rock dug through at (31,24), a passage beyond with a door at (33,24), and a ramp to the grass. */
function hall(seed: string, other = false) {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - 1);
  w.digRoom(25, 21, Z - 1, 6, 8);
  const ramp = (x: number, y: number): void => { w.carve(under(x, y), TileKind.Ramp); w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Open, 0); };
  for (let x = 31; x <= 35; x += 1) w.carve(under(x, 24), TileKind.Floor);
  ramp(36, 24);
  if (other) { w.carve(under(27, 29), TileKind.Floor); ramp(27, 30); }
  for (let x = 20; x <= 45; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(33, 24), 'granite');
  w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'fortification', origin: under(31, 24), orientation: 0, materialChoice: 0, priority: 5 });
  w.step(2);
  const site = w.readers.of<BuildingsReader>('14').at(under(31, 24));
  w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
  w.step(2);
  const open = w.readers.of<ThreatsReader>('18').openHall(true);
  const text = open === null ? '' : openHallSaid(new Strings(w.game.registry), w.game.registry, w.readers, open).text;
  return { w, under, door, site, open, text };
}

it('T-1747: names the unfinished fortification and the door that shuts it; with another way in, that one', () => {
  const f = hall('t1747');
  expect(f.site).not.toBe(0);
  expect(f.open).toMatchObject({ tile: f.under(31, 24), siteId: f.site, doorId: f.door });
  expect(f.text).toBe(`The hall still lies open at (31,24,z${Z - 1}): the fortification there is not finished. Under this alert nobody goes out to build it. Lock the east door (granite), and that shuts it too.`);
  // Finishing it would not shut this hall: the ramp to the south is told, or the door, never the site.
  expect(hall('t1747-other', true).open?.siteId).toBeUndefined();
});
