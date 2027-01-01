/**
 * T-1910 (play-test 71): the only iron door of the hall, made for the siege, was hung in a bedroom, and a wall of any material
 * took an iron bar. 14 § Placement 2, Any material: a finished piece is the common stuff first, the nearest of it, then the
 * dearer by its worth, and metal last; and one that another build waits for by name is left to it. Of stone, logs, blocks and
 * bars a build takes the nearest, but metal only when there is nothing else within a reasonable way.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { anySearches, materialRank, takesAnyMaterial } from '@systems/buildings/any-material';
import { ANY_SPARE_METAL_WAY } from '@systems/buildings/constants';
import type { ItemsReader } from '@systems/items';
import type { ItemFilter } from '@systems/items/search';
import type { JobsReader } from '@systems/jobs';
import { jobBlockText } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

function ground(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dwarf = w.spawnDwarf({ at: w.index(17, 17, Z) });
  const { registry } = w.game;
  const buildings = w.readers.of<BuildingsReader>('14');
  /** A doorway: walls to its north and south. */
  const doorway = (x: number, y = 20): number => {
    for (const dy of [-1, 1]) w.game.world.services.terrain.setKind(w.index(x, y + dy, Z), TileKind.Wall, 1);
    return w.index(x, y, Z);
  };
  const place = (buildingType: string, origin: number, more: Record<string, unknown> = {}): number => {
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice: 0, ...more } as never)).toMatchObject({ ok: true });
    return buildings.at(origin);
  };
  const built = (id: number): string => {
    w.until(() => buildings.get(id)?.state === 'built', 4000);
    return registry.table<{ id: string }>('materials').byIndex(buildings.get(id)?.material ?? 0)?.id ?? '';
  };
  const job = (building: number) => w.readers.of<JobsReader>('11').list().find((j) => j.data['building'] === building);
  return { w, dwarf, buildings, doorway, place, built, job, registry };
}

describe('T-1910 a build of any material', () => {
  it('a door takes the pine one across the yard, not the iron one beside it; the iron one when there is no other', () => {
    const g = ground('t1910-door');
    g.w.spawnItem('door', 'iron', g.w.index(24, 22, Z));
    g.w.spawnItem('door', 'pine', g.w.index(5, 5, Z));
    const [first, second] = [g.doorway(25), g.doorway(30)];
    expect(g.built(g.place('door', first))).toBe('pine');
    expect(g.built(g.place('door', second))).toBe('iron');
  });

  it('so do the door and the bed of a room drawn in one box', () => {
    const g = ground('t1910-room');
    for (const [item, x] of [['door', 24], ['bed', 26]] as const) {
      g.w.spawnItem(item, item === 'bed' ? 'lanternwood' : 'iron', g.w.index(x, 22, Z));
      g.w.spawnItem(item, 'pine', g.w.index(x - 18, 5, Z));
    }
    const door = g.doorway(25);
    const tiles = [26, 27, 28].map((x) => g.w.index(x, 20, Z));
    expect(g.w.game.world.applyCommand({ type: 'PlanRoom', zoneType: 'bedroom', tiles: [], digs: [], pieces: [] } as never)).toMatchObject({ ok: false });
    // The room's own tile still to dig keeps the plan open; its furniture is placed at once.
    g.w.game.world.services.terrain.setKind(tiles[2]!, TileKind.Wall, 1);
    g.w.game.world.applyCommand({ type: 'Designate', tiles: [tiles[2]!], kind: 'dig', priority: 5 } as never);
    expect(g.w.game.world.applyCommand({ type: 'PlanRoom', zoneType: 'bedroom', tiles, digs: [tiles[2]!],
      pieces: [{ buildingType: 'bed', origin: tiles[0]!, orientation: 0 }, { buildingType: 'door', origin: door, orientation: 0 }] } as never)).toEqual({ ok: true });
    g.w.until(() => g.buildings.at(door) !== 0 && g.buildings.at(tiles[0]!) !== 0, 500);
    expect(g.built(g.buildings.at(door))).toBe('pine');
    expect(g.built(g.buildings.at(tiles[0]!))).toBe('pine');
  });

  it('a wall takes the iron bar at hand when the stone is farther than a reasonable way', () => {
    const g = ground('t1910-far');
    g.w.spawnItem('bar', 'iron', g.w.index(61, 21, Z));
    g.w.spawnItem('raw_stone', 'granite', g.w.index(60 - ANY_SPARE_METAL_WAY - 3, 20, Z));
    expect(g.built(g.place('wall', g.w.index(60, 20, Z)))).toBe('iron');
    g.w.spawnItem('bar', 'iron', g.w.index(51, 21, Z));
    expect(g.built(g.place('wall', g.w.index(50, 20, Z)))).toBe('granite');
  });

  it('a wall takes the nearest log, dear or not, as ever', () => {
    const g = ground('t1910-log');
    g.w.spawnItem('log', 'ironwood', g.w.index(24, 21, Z));
    g.w.spawnItem('log', 'pine', g.w.index(20, 21, Z));
    expect(g.built(g.place('wall', g.w.index(26, 20, Z)))).toBe('ironwood');
  });

  it('a wall takes stone from some way off before the iron bar at hand; of stone and wood alike the nearest', () => {
    const g = ground('t1910-wall');
    g.w.spawnItem('bar', 'iron', g.w.index(24, 21, Z));
    g.w.spawnItem('raw_stone', 'marble', g.w.index(10, 10, Z));
    g.w.spawnItem('raw_stone', 'limestone', g.w.index(4, 4, Z));
    // Marble is worth three times the limestone: a trifle, and nobody walks farther for it.
    expect(g.built(g.place('wall', g.w.index(25, 20, Z)))).toBe('marble');
    expect(g.built(g.place('wall', g.w.index(27, 20, Z)))).toBe('limestone');
    expect(g.built(g.place('wall', g.w.index(29, 20, Z)))).toBe('iron');
  });

  it('a build of several units takes metal only for what is short', () => {
    const g = ground('t1910-units');
    g.w.spawnItem('stone_block', 'iron', g.w.index(24, 21, Z), 6);
    g.w.spawnItem('stone_block', 'granite', g.w.index(8, 8, Z), 3);
    expect(g.built(g.place('smelter', g.w.index(26, 24, Z)))).toBe('granite');
    const items = g.w.readers.of<ItemsReader>('13');
    const left = (material: string): number => items.countAvailable({ type: g.registry.table('items').index('stone_block'), materialId: g.registry.table('materials').index(material) });
    expect([left('iron'), left('granite')]).toEqual([6, 0]);
    expect(g.built(g.place('smelter', g.w.index(32, 24, Z)))).toBe('iron');
  });

  it('the one iron door ordered by name for the gate is not taken by a bedroom, which waits and says why', () => {
    const g = ground('t1910-named');
    const [bedroom, gate] = [g.doorway(20), g.doorway(30)];
    // Nobody hangs a metal door yet: the gate's waits.
    g.w.setLabor(g.dwarf, 'smithing', false);
    g.w.spawnItem('door', 'iron', g.w.index(21, 22, Z));
    const named = g.place('door', gate, { materialChoice: 'iron' });
    const any = g.place('door', bedroom);
    g.w.step(1500);
    expect(g.buildings.get(any)?.state).toBe('planned');
    const env = { readers: g.w.readers, registry: g.registry, strings };
    expect(jobBlockText(env, g.job(any)!).short).toBe('waiting: 1 door, ordered by name elsewhere');
    g.w.setLabor(g.dwarf, 'smithing', true);
    expect(g.built(named)).toBe('iron');
  });

  it('a long wall ordered of granite keeps no workshop waiting for two of its stones', () => {
    const g = ground('t1910-granite');
    g.w.setLabor(g.dwarf, 'construction', false);
    g.w.spawnItem('raw_stone', 'granite', g.w.index(20, 22, Z), 1);
    g.w.spawnItem('raw_stone', 'granite', g.w.index(21, 22, Z), 1);
    for (let x = 10; x < 16; x += 1) g.place('wall', g.w.index(x, 28, Z), { materialChoice: 'granite' });
    expect(g.built(g.place('mason', g.w.index(22, 24, Z)))).toBe('granite');
  });
});

describe('T-1910 the order of the searches', () => {
  it('ranks the common stuff alike, then by worth, metal after all; the arms of a trap and a named material are left as they are', () => {
    const { registry } = ground('t1910-ranks');
    const m = (id: string): number => registry.table('materials').index(id);
    const type = (id: string): number => registry.table('items').index(id);
    const rank = (id: string): number => materialRank(registry, m(id));
    expect([rank('pine'), rank('granite'), rank('marble')]).toEqual([0, 0, 0]);
    expect(rank('lanternwood')).toBeGreaterThan(rank('yew'));
    expect(rank('charcoal')).toBeGreaterThan(rank('wyrmscale'));
    expect(rank('steel')).toBeGreaterThan(rank('iron'));
    expect(takesAnyMaterial(registry, { types: [type('door')] })).toBe(true);
    expect(takesAnyMaterial(registry, { types: [type('door')], materialId: m('iron') })).toBe(false);
    expect(takesAnyMaterial(registry, { types: [type('spike'), type('spear')] })).toBe(false);
    const stock = (ids: string[]) => ({ availableByMaterial: () => new Map(ids.map((id) => [m(id), 1])) });
    const filter: ItemFilter = { types: [type('door')] };
    // A hall with nothing dear asks what it always asked.
    expect(anySearches(registry, stock(['pine', 'granite']), filter)).toEqual([{ filter }]);
    const asks = anySearches(registry, stock(['pine', 'iron', 'yew']), filter).map((s) => s.filter);
    expect(asks).toHaveLength(3);
    expect(asks[0]!.excludeMaterialIds).toEqual(expect.arrayContaining([m('yew'), m('iron')]));
    expect(asks[1]!.excludeMaterialIds).not.toContain(m('yew'));
    expect(asks[2]).toBe(filter);
    // Of raw stuff only metal is passed by, and not for any way.
    const raw: ItemFilter = { types: [type('log'), type('bar')] };
    expect(anySearches(registry, stock(['pine', 'yew']), raw)).toEqual([{ filter: raw }]);
    const [first, last] = anySearches(registry, stock(['pine', 'iron', 'yew']), raw);
    expect(first).toMatchObject({ within: ANY_SPARE_METAL_WAY });
    expect(first!.filter.excludeMaterialIds).toContain(m('iron'));
    expect(first!.filter.excludeMaterialIds).not.toContain(m('yew'));
    expect(last).toEqual({ filter: raw });
  });
});
