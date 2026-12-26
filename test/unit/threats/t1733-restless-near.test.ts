/** T-1733 (play-test 50): the restless dead were told of every night. Now the one that has a dwarf in reach says so (18 § Party composition). */
import { describe, expect, it } from 'vitest';
import { regionSpec } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { battlefieldBandTiles } from '@systems/threats/risings';
import { RESTLESS_LEASH } from '@systems/threats/constants';
import type { RegionRecord } from '@systems/worldgen';
import { TestWorld } from '../../scenarios/test-world';

function autumn(seed: string): TestWorld {
  return new TestWorld({
    seed, world: 'local', spec: regionSpec('th-restless', { traits: ['old_battlefield'], temper: 2 } as Partial<RegionRecord>),
    embark: 'none', startTick: 57 * TICKS_PER_DAY + 17 * TICKS_PER_HOUR,
  });
}

describe('T-1733 a restless dead with a dwarf in reach', () => {
  it('names the dwarf and the place when one stands within its reach, and nobody when none does', () => {
    const w = autumn('t1733-near');
    const ent = w.game.world.entities;
    const band = battlefieldBandTiles(w.map, 'n').concat(battlefieldBandTiles(w.map, 's'), battlefieldBandTiles(w.map, 'e'), battlefieldBandTiles(w.map, 'w'));
    // One on every sixth tile of every edge's band: whoever rises has somebody by.
    const out = band.filter((_, k) => k % 6 === 0).map((at) => w.spawnDwarf({ at }));
    w.step(4 * TICKS_PER_HOUR);
    expect(w.events('RestlessRose').length).toBe(1);
    const near = w.events('RestlessNear');
    expect(near.length).toBeGreaterThan(0);
    const first = near[0]!;
    expect(out).toContain(first['targetId']);
    const rose = ent.get(Number(first['id']), C.Hostile)?.rose ?? -1;
    const reach = (a: number, b: number): number => Math.max(Math.abs(w.map.xOf(a) - w.map.xOf(b)), Math.abs(w.map.yOf(a) - w.map.yOf(b)));
    if (rose >= 0) expect(reach(rose, Number(first['tile']))).toBeLessThanOrEqual(RESTLESS_LEASH);

    const alone = autumn('t1733-alone');
    alone.spawnDwarf({ at: alone.index(Math.floor(alone.map.w / 2), Math.floor(alone.map.h / 2), alone.map.columnSurfaceZ(Math.floor(alone.map.w / 2), Math.floor(alone.map.h / 2))) });
    alone.step(4 * TICKS_PER_HOUR);
    expect(alone.events('RestlessRose').length).toBe(1);
    expect(alone.events('RestlessNear')).toEqual([]);
  });
});
