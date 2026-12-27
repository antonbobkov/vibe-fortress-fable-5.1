/** T-1798, 14 § Burial, Fallen far away: who fell on a raid and was left there can have a slab, before his body comes home and after. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { robbedHall, type RobbedHall } from '../sorties/robbed-hall';

const LONG = 120_000;

/** A hall that sent three out of whom nobody came back. */
function bereft(): RobbedHall {
  const h = robbedHall({ wave: 1, squad: 'iron3', minDays: 1, home: 9 });
  h.fated((r, input) => ({
    ...r, outcome: 'lost', home: [], left: [], back: [], bodies: [], dead: h.fighters.map((id) => ({ id, cause: 'killed', tile: 1 })),
    things: input.party.rows.filter((row) => row.kind === 'item').map((row) => ({ id: row.id, tile: 1 })),
  }));
  expect(h.send()).toBe('ok');
  h.w.until(() => h.reader().grudges().length > 0, 20 * TICKS_PER_DAY);
  h.w.step(1);
  return h;
}

const buildings = (h: RobbedHall): BuildingsReader => h.w.readers.of<BuildingsReader>('14');
const buried = (h: RobbedHall, id: EntityId): number => h.w.events('Buried').filter((e) => e['dwarfId'] === id).length;

function slabFor(h: RobbedHall, id: EntityId, x: number): void {
  const slab = h.w.spawnItem('memorial_slab', 'granite', h.w.index(x, 58, 32));
  h.w.game.world.entities.add(slab, C.Item, { ...h.w.game.world.entities.get(slab, C.Item)!, memorialDwarfId: id });
  h.w.build('memorial_slab', h.w.index(x, 59, 32), 'granite', 0, slab);
  h.w.until(() => buried(h, id) > 0, 20);
}

describe('T-1798 a slab for who fell abroad', () => {
  it('names each of them, lays him to rest once, and buries in a coffin whom no slab names when his bones come home', () => {
    const h = bereft();
    const [first, second] = h.fighters as [EntityId, EntityId, EntityId];
    expect(buildings(h).memorialDead().map((d) => [d.id, d.taken])).toEqual(h.fighters.map((id) => [id, null]));
    slabFor(h, first, 40);
    expect(buildings(h).memorialFree(first)).toBe(false);
    h.w.build('coffin', h.w.index(48, 59, 32), 'granite');
    h.system().settleGrudges(h.place, { things: 'all', won: true, at: h.w.index(56, 48, 32) }, h.ctx());
    h.w.until(() => h.fighters.some((id) => id !== first && buried(h, id) > 0), 2 * TICKS_PER_DAY);
    expect(buildings(h).memorialDead().map((d) => d.id)).not.toContain(first);
    h.w.step(200);
    expect(buried(h, first)).toBe(1);
    expect(buried(h, second)).toBe(1);
  }, LONG);

  it('a save that does not know them learns them on load', () => {
    const h = bereft();
    const system = h.w.game.world.scheduler.byId('14') as BuildingsSystem;
    for (const id of h.fighters) system.burial.dead.delete(id);
    expect(buildings(h).memorialDead()).toEqual([]);
    h.reload();
    expect(buildings(h).memorialDead().map((d) => d.id)).toEqual([...h.fighters]);
    expect(buildings(h).memorialDead().every((d) => d.name !== '')).toBe(true);
  }, LONG);
});
