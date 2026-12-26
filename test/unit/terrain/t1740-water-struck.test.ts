/** T-1740, 4: a tunnel that runs into deep water is told of, once a day (03 § Digging as a job, Water let in). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

function tunnel(seed: string, level: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const z = Z - 6;
  w.digRoom(20, 20, z, 4, 1);
  w.digRoom(25, 19, z, 4, 4);
  for (let y = 19; y < 23; y += 1) for (let x = 25; x < 29; x += 1) w.setFluid(w.index(x, y, z), level);
  for (let y = 17; y <= 25; y += 1) for (let x = 18; x <= 31; x += 1) w.discover(w.index(x, y, z));
  w.pathing.connectivity.rebuildDirty();
  const at = w.index(21, 20, z);
  const id = w.spawnDwarf({ at, name: 'Hakon Pinepick', skills: { mining: 5 } });
  w.setLabor(id, 'mining');
  const pick = w.spawnItem('pick', 'iron', at);
  w.game.world.services.items!.attachToCarrier(pick, id);
  w.game.world.entities.add(id, C.Worker, { ...w.game.world.entities.get(id, C.Worker)!, toolId: pick });
  const last = w.index(24, 20, z);
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [last], priority: 1 }).ok).toBe(true);
  w.until(() => w.map.kindAt(last) === TileKind.Floor, 3000);
  w.step(1);
  return { w, last, id };
}

describe('T-1740 a tunnel into a lake', () => {
  it('is an alert that names the digger and the place, once a day', () => {
    const { w, last, id } = tunnel('t1740-lake', 7);
    const struck = w.events('WaterStruck');
    expect(struck).toEqual([expect.objectContaining({ dwarfId: id, tile: last })]);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const said = log.announce(struck[0]!, w.readers, w.tick)?.line;
    expect(said).toMatchObject({ severity: 'alert' });
    expect(said?.text).toMatch(/^Hakon Pinepick has dug into deep water at \(24,20,z\d+\), and it is running in\.$/);
    expect(log.announce(struck[0]!, w.readers, w.tick)).toBeNull();
  });

  it('a puddle is no news', () => {
    expect(tunnel('t1740-puddle', 2).w.events('WaterStruck')).toEqual([]);
  });
});
