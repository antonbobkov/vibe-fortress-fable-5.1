/** The review of daily life (2026-12-26): a building waits for nothing that will never come, and a coffin for nobody who lies elsewhere. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { Job, JobBoard } from '@systems/jobs';
import { killCreature } from '@systems/health/tick';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const b14 = (w: TestWorld): BuildingsReader => w.readers.of<BuildingsReader>('14');
const world = (seed: string): TestWorld => { const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' }); w.forceWeather('clear'); return w; };
/** Walls all round one tile. */
const wallIn = (w: TestWorld, x: number, y: number): void => { for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) if (dx !== 0 || dy !== 0) w.carve(w.index(x + dx, y + dy, Z), TileKind.Wall); };
const awake = (w: TestWorld, who: EntityId, done: () => boolean, days: number): boolean => { for (let k = 0; k < days * (TICKS_PER_DAY / 10) && !done(); k += 1) { for (const need of ['rest', 'hunger', 'thirst']) w.setNeed(who, need as 'rest', 0); w.step(10); } return done(); };

describe('what is on its way and never comes', () => {
  it('a pyre is lit though one body that was to come lies behind a wall now', () => {
    const w = world('waits-pyre');
    const pyre = w.build('pyre', w.index(30, 30, Z), 'granite');
    const hauler = w.spawnDwarf({ at: w.index(28, 28, Z) });
    const body = (x: number, y: number): void => {
      const id = w.game.world.services.spawn.item(registry.table('items').index('corpse'), registry.table('materials').index('skull_bone'), w.index(x, y, Z), 1);
      w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index('gloam_warrior'), diedTick: w.tick, wornItems: [], dwarfName: null });
    };
    body(24, 30);
    body(60, 60);
    for (let n = 0; n < 3; n += 1) w.spawnItem('log', 'oak', w.index(35, 28 + n, Z));
    w.step(3);
    wallIn(w, 60, 60);
    expect(awake(w, hauler, () => w.events('PyreLit').length > 0, 3)).toBe(true);
    expect(w.events('PyreLit')[0]).toMatchObject({ id: pyre, bodies: 1 });
  });

  it('a bed gets another pillow when the one sent for is walled in', () => {
    const w = world('waits-bed');
    const bed = w.build('bed', w.index(30, 30, Z), 'oak');
    const hauler = w.spawnDwarf({ at: w.index(28, 28, Z) });
    w.spawnItem('pillow', 'flax_cloth', w.index(40, 40, Z));
    w.step(3);
    wallIn(w, 40, 40);
    const near = w.spawnItem('pillow', 'flax_cloth', w.index(50, 30, Z));
    expect(awake(w, hauler, () => b14(w).held(bed).includes(near), 2)).toBe(true);
  });

  it('two pyres do not take one body from each other: it goes to one of them', () => {
    const w = world('waits-two-pyres');
    w.build('pyre', w.index(30, 30, Z), 'granite');
    w.build('pyre', w.index(40, 30, Z), 'granite');
    const id = w.game.world.services.spawn.item(registry.table('items').index('corpse'), registry.table('materials').index('skull_bone'), w.index(60, 30, Z), 1);
    w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index('gloam_warrior'), diedTick: w.tick, wornItems: [], dwarfName: null });
    // Nobody is there to take the haul up, as at night.
    w.step(200);
    expect(w.events('JobCancelled')).toEqual([]);
  });

  it('a stockpile that wants a barrel asks for one it can get, not for the nearest at the depot or behind a wall', () => {
    const w = world('waits-barrel');
    const depot = w.build('trade_depot', w.index(30, 30, Z), 'granite');
    const hauler = w.spawnDwarf({ at: w.index(28, 26, Z) });
    const atDepot = w.spawnItem('barrel', 'oak', w.index(30, 30, Z));
    w.game.world.entities.add(depot, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
    w.game.world.services.items!.putIn(atDepot, depot);
    w.game.world.services.items!.setFlag(atDepot, ItemFlag.AtDepot, true);
    w.spawnItem('barrel', 'oak', w.index(40, 40, Z));
    wallIn(w, 40, 40);
    const free = w.spawnItem('barrel', 'oak', w.index(60, 60, Z));
    const tiles = [w.index(36, 30, Z), w.index(37, 30, Z)];
    const zoneId = w.zone('stockpile', tiles);
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: 'drink' });
    w.game.world.applyCommand({ type: 'SetStockpileContainers', zoneId, wants: { barrel: 1 } });
    expect(awake(w, hauler, () => tiles.includes(w.readers.of<ItemsReader>('13').tileOf(free)), 2)).toBe(true);
  });
});

it('a coffin kept for one who lies in another is anyone\'s again', () => {
  const w = world('waits-coffin');
  const first = w.build('coffin', w.index(30, 30, Z), 'granite');
  const [dead, digger] = [w.spawnDwarf({ at: w.index(28, 28, Z) }), w.spawnDwarf({ at: w.index(29, 28, Z) })];
  killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), dead, 'killed', 0);
  // The second is kept for him while the first carries on: both were.
  const second = w.build('coffin', w.index(33, 30, Z), 'granite');
  for (const id of [first, second]) w.game.world.entities.add(id, C.Building, { ...w.game.world.entities.get(id, C.Building)!, ownerId: dead });
  expect(awake(w, digger, () => w.events('Buried').length > 0, 2)).toBe(true);
  const other = w.events('Buried')[0]!['coffinId'] === first ? second : first;
  expect(b14(w).get(other)!.ownerId).toBe(0);
});

it('a link half made ends with the cage it was for, and gives its mechanism back', () => {
  const w = world('waits-link');
  const lever = w.build('lever', w.index(30, 30, Z), 'granite');
  const cage = w.build('cage_building', w.index(34, 30, Z), 'granite');
  const mechanic = w.spawnDwarf({ at: w.index(33, 28, Z) });
  w.spawnItem('mechanism', 'granite', w.index(33, 29, Z));
  const links = (): Job[] => Array.from((w.game.world.services.jobs as unknown as JobBoard).jobs.values()).filter((job) => job.key.startsWith('link_mechanism:'));
  const mechanisms = (): number => w.readers.of<ItemsReader>('13').countAvailable({ type: registry.table('items').index('mechanism') });
  expect(w.game.world.applyCommand({ type: 'LinkMechanism', sourceId: lever, targetId: cage }).ok).toBe(true);
  expect(awake(w, mechanic, () => links()[0]?.data['stage'] === 'source', 2)).toBe(true);
  expect(mechanisms()).toBe(0);
  (w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: EntityId): void } }).buildings.remove(cage);
  w.step(2);
  expect(links()).toEqual([]);
  expect(mechanisms()).toBe(1);
});
