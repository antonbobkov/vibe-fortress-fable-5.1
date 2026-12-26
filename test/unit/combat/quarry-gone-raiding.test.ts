import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { stepOff } from '@systems/sorties/away';
import { TestWorld } from '../../scenarios/test-world';

/**
 * 16 § Targeting: whoever is after a dwarf who steps off the map to go raiding lets go of him. Once it kept him for its
 * target until he was home again, and one of the Hollow stood at the edge of the map for all that time.
 */
const Z = 32;

describe('a quarry who goes off the map', () => {
  it('is let go of, and the next one is looked for', () => {
    const w = new TestWorld({ seed: 'quarry-gone', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const { world } = w.game;
    const gone = w.spawnDwarf({ at: w.index(10, 20, Z) });
    const other = w.spawnDwarf({ at: w.index(40, 20, Z) });
    const crawler = w.spawnCreature('hollow_crawler', w.index(4, 20, Z), 'deep');
    world.emit({ type: 'SummonTurned', id: crawler, tile: w.index(4, 20, Z) } as never);
    w.step(2);
    const target = (): number => world.services.combat!.targetOf(crawler);
    world.services.combat!.setTarget(crawler, gone);
    stepOff({ world, tick: w.tick, registry: w.game.registry, readers: world.readers, emit: (e: never) => world.emit(e) } as never, gone, 1);
    w.step(5);
    expect(world.entities.has(gone, C.Position)).toBe(false);
    expect(target()).not.toBe(gone);
    w.until(() => target() === other, TICKS_PER_DAY / 2);
  });
});
