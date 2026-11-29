/**
 * T-829: the powder chain (`14` § The nitre bed; `items.md` § Drying, § Powder;
 * `workshops-and-recipes.md` § Laboratory). A nitre bed under a roof turns four dung or guano and a
 * potash into three nitre in a season; the laboratory grinds nitre, brimstone and charcoal into
 * powder, and fills an empty barrel with five of it, leaving a barrel that holds ale alone.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C, type Item } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';

const registry = contentRegistry();
const items = registry.table('items');
const materials = registry.table('materials');
const SOIL = 31;
const UNDER = 25;

function units(w: TestWorld, type: string, material?: string): number {
  const t = items.index(type);
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item) as Item;
    if (it.type === t && (material === undefined || it.material === materials.index(material))) n += it.count;
  }
  return n;
}

function room(w: TestWorld, x: number, y: number, z: number, width: number, height: number): TileIndex[] {
  w.digRoom(x, y, z, width, height);
  for (let yy = y - 1; yy <= y + height; yy += 1) for (let xx = x - 1; xx <= x + width; xx += 1) w.discover(w.index(xx, yy, z));
  const out: TileIndex[] = [];
  for (let yy = y; yy < y + height; yy += 1) for (let xx = x; xx < x + width; xx += 1) out.push(w.index(xx, yy, z));
  return out;
}

function tickContext(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, spawn: w.game.world.services.spawn, tick: w.tick,
    emit: (event: GameEvent) => w.game.world.emit(event) } as unknown as TickContext;
}

describe('T-829 the nitre bed', () => {
  it('stands on soil under a roof; haulers bring four dung or guano and a potash; in 28 days they are three nitre', () => {
    const w = new TestWorld({ seed: 't829-nitre', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const rock = room(w, 10, 40, UNDER, 4, 4);
    // Not on rock, nor outdoors on the soil of the surface.
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'nitre_bed', origin: rock[0] as TileIndex, materialChoice: 'oak' }).ok).toBe(false);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'nitre_bed', origin: w.index(10, 10, 32), materialChoice: 'oak' }).ok).toBe(false);
    const tiles = room(w, 10, 30, SOIL, 6, 4);
    const bed = w.build('nitre_bed', tiles[0] as TileIndex, 'oak');
    const b14 = w.readers.of<BuildingsReader>('14');
    expect(b14.get(bed)?.footprint.length).toBe(4);
    expect(b14.rackRows(bed).map((r) => r.id)).toEqual(['ripen_nitre']);
    w.spawnDwarf({ at: tiles[20] as TileIndex });
    w.spawnItem('dung', 'dung', tiles[21] as TileIndex, 2);
    w.spawnItem('guano', 'guano', tiles[22] as TileIndex, 2);
    w.spawnItem('potash', 'potash', tiles[23] as TileIndex, 1);
    w.spawnItem('potash', 'potash', tiles[17] as TileIndex, 1);
    const count = (ids: readonly EntityId[], type: string): number =>
      ids.reduce((n, id) => n + (w.game.world.entities.get(id, C.Item)?.type === items.index(type) ? (w.game.world.entities.get(id, C.Item)?.count ?? 0) : 0), 0);
    w.until((v) => {
      const held = v.readers.of<BuildingsReader>('14').held(bed);
      return count(held, 'dung') + count(held, 'guano') >= 4 && count(held, 'potash') >= 1;
    }, 4000);
    const held = b14.held(bed);
    expect(count(held, 'dung') + count(held, 'guano')).toBe(4);
    expect(count(held, 'potash')).toBe(1);
    // Twenty-eight days under a roof.
    const racks = (w.game.world.scheduler.byId('14') as BuildingsSystem).racks;
    for (let d = 0; d < 27; d += 1) racks.dayPassed(tickContext(w));
    expect(units(w, 'nitre')).toBe(0);
    racks.dayPassed(tickContext(w));
    expect(units(w, 'nitre', 'nitre')).toBe(3);
    expect(units(w, 'potash')).toBe(1);
    expect(units(w, 'dung') + units(w, 'guano')).toBe(0);
  });
});

describe('T-829 the laboratory', () => {
  it('grinds powder from nitre, brimstone and charcoal, and fills an empty barrel with five', () => {
    const w = new TestWorld({ seed: 't829-lab', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tiles = room(w, 10, 30, UNDER, 10, 6);
    const lab = w.build('alchemist', w.index(12, 32, UNDER), 'granite');
    const alchemist = w.spawnDwarf({ at: w.index(16, 34, UNDER), skills: { alchemy: 5 } });
    w.setLabor(alchemist, 'alchemy');
    for (let k = 0; k < 2; k += 1) {
      w.spawnItem('nitre', 'nitre', tiles[40] as TileIndex, 1);
      w.spawnItem('ore', 'brimstone', tiles[41 + k] as TileIndex, 1);
      w.spawnItem('charcoal_bar', 'charcoal', tiles[43] as TileIndex, 1);
    }
    const ale = w.spawnItem('barrel', 'oak', tiles[50] as TileIndex, 1);
    w.spawnItem('drink', 'ale', { containerId: ale }, 5);
    const empty = w.spawnItem('barrel', 'oak', tiles[52] as TileIndex, 1);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: lab, order: { recipeId: 'grind_powder', mode: 'once', remaining: 2, priority: 5 } })).toEqual({ ok: true });
    w.until((v) => v.events('ItemCrafted').filter((e) => e['recipeId'] === 'grind_powder').length >= 2, 8000);
    expect(units(w, 'powder', 'blasting_powder')).toBe(6);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: lab, order: { recipeId: 'fill_powder_keg', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    w.until((v) => v.events('ItemCrafted').some((e) => e['recipeId'] === 'fill_powder_keg'), 4000);
    expect(units(w, 'powder_keg', 'blasting_powder')).toBe(1);
    expect(units(w, 'powder')).toBe(1);
    expect(w.game.world.entities.alive(empty)).toBe(false);
    expect(w.game.world.entities.alive(ale)).toBe(true);
  });
});
