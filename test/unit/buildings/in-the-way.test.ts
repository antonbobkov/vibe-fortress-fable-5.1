import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';

/**
 * 14 § Placement: a wall waits for whoever stands on its tile, and its builder only `BUILD_WAIT_TICKS` with it.
 * A wall ordered where a caravan's mule stood at the depot once held its builder beside it for days.
 */
const Z = 32;

describe('somebody stands where a wall is to be', () => {
  it('sends the builder to other work after two hours, and the wall is done once the tile is clear', () => {
    const w = new TestWorld({ seed: 'in-the-way', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tile = w.index(40, 40, Z);
    const mule = w.spawnCreature('mule', tile, 'trader:hillfolk');
    for (const x of [42, 43]) w.spawnItem('stone_block', 'granite', w.index(x, 40, Z));
    const dwarf = w.spawnDwarf({ at: w.index(41, 40, Z), skills: { masonry: 10 } });
    const place = (at: number): number => {
      expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: at, orientation: 0, materialChoice: 'granite' }).ok).toBe(true);
      return (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
    };
    const wall = place(tile);
    const state = (id: number) => w.readers.of<BuildingsReader>('14').get(id)?.state;
    w.until(() => w.events('JobBlocked').some((e) => e['reason'] === 'in_the_way'), 1200);
    expect(state(wall)).toBe('constructing');
    expect(w.game.world.entities.get(dwarf, C.Worker)?.jobId).not.toBe(w.events('JobBlocked').at(-1)!['jobId']);
    const other = place(w.index(44, 44, Z));
    w.until(() => state(other) === 'built', 1200);
    expect(state(wall)).toBe('constructing');
    const said = w.events('JobBlocked').filter((e) => e['reason'] === 'in_the_way').length;
    expect(said).toBe(1);
    w.game.world.entities.destroy(mule);
    w.until(() => state(wall) === 'built', 1200);
  });
});
