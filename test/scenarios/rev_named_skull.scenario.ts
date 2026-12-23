/** 03 § Local map generation, stage 10: one skull of an old battlefield bears a name, the same each time, and nothing else is moved by him. */
import { expect } from 'vitest';
import { generateLocalMap } from '@systems/terrain/generate';
import { stageStream } from '@systems/terrain/generate/common';
import { hash64 } from '@core/noise';
import { FLAT_TEST_SPEC } from '@app/headless';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'rev_named_skull', milestone: 6, seed: 'rev-named-skull', world: 'flat-test', embark: 'none', surfaceWildlife: 'none',
  run: (w) => {
    const make = (traits: string[]): ReturnType<typeof generateLocalMap>['result'] => generateLocalMap({ ...FLAT_TEST_SPEC, seed: 'rev-named-skull', traits }, w.game.registry).result;
    const [a, b] = [make(['old_battlefield']), make(['old_battlefield'])];
    const named = a.spawns.filter((s) => s.name !== undefined);
    expect(named).toHaveLength(1);
    expect(named[0]).toMatchObject({ kind: 'item', type: 'skull', material: 'bone', source: 'old_battlefield' });
    expect(named[0]?.name).toMatch(/^\S+ \S+$/);
    expect(b.spawns).toEqual(a.spawns);
    expect(a.spawns.filter((s) => s.type === 'skull')).toHaveLength(6);
    // His stream is his own: the first draw on it picks him, and no other stage reads it.
    const skulls = a.spawns.filter((s) => s.type === 'skull');
    expect(skulls.indexOf(named[0]!)).toBe(stageStream(hash64('rev-named-skull'), 'terrain.revenant').int(0, skulls.length - 1));
    expect(make([]).spawns.filter((s) => s.name !== undefined)).toEqual([]);
  },
};
export default scenario;
