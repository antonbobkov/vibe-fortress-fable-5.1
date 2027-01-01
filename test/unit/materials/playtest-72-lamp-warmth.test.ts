/**
 * Play-test 72: a glowstone lamp sets the `lit` flag over its 3×3, and 05 took every lit tile for one the outside air
 * reaches: a glowcap plot under its lamps froze all winter at any depth, twenty levels down in a cavern too. A tile that only
 * a lamp lights is as warm as the dark rock round it (05 § Temperature model).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag } from '@core/map3d';
import type { MaterialsReader } from '@systems/materials';
import { TestWorld } from '../../scenarios/test-world';

const DEEP = FLAT_TEST_SURFACE_Z - 6;
const WINTER = 3;

describe('play-test 72 a lamp brings no winter below', () => {
  it('a tile under a lamp deep down is as warm in winter as before the lamp stood, and as the dark tile beside it', () => {
    const w = new TestWorld({ seed: 'playtest-72-lamp', embark: 'none' });
    w.digRoom(20, 20, DEEP, 5, 5);
    for (let y = 19; y <= 25; y += 1) for (let x = 19; x <= 25; x += 1) w.discover(w.index(x, y, DEEP));
    const materials = w.readers.of<MaterialsReader>('05');
    const under = w.index(21, 21, DEEP);
    const beside = w.index(24, 24, DEEP);
    const before = materials.seasonTempRangeAt(under, WINTER);
    w.build('statue', w.index(22, 22, DEEP), 'glowstone');
    expect(w.map.hasFlag(under, TileFlag.Lit), 'the lamp lights it').toBe(true);
    expect(materials.seasonTempRangeAt(under, WINTER)).toEqual(before);
    expect(materials.seasonTempRangeAt(under, WINTER)).toEqual(materials.seasonTempRangeAt(beside, WINTER));
    expect(materials.temperatureAt(under)).toBe(materials.temperatureAt(beside));
  });

  it('a tile the daylight reaches still has the air of outside, lamp or no lamp', () => {
    const w = new TestWorld({ seed: 'playtest-72-lamp-day', embark: 'none' });
    w.digRoom(20, 20, DEEP, 5, 5);
    for (let y = 19; y <= 25; y += 1) for (let x = 19; x <= 25; x += 1) w.discover(w.index(x, y, DEEP));
    const materials = w.readers.of<MaterialsReader>('05');
    const mouth = w.index(21, 21, DEEP);
    w.game.world.services.terrain.setFlag(mouth, TileFlag.Lit, true);
    const before = materials.seasonTempRangeAt(mouth, WINTER);
    w.build('statue', w.index(22, 22, DEEP), 'glowstone');
    expect(materials.seasonTempRangeAt(mouth, WINTER)).toEqual(before);
    expect(before[0]).toBeLessThan(materials.seasonTempRangeAt(w.index(24, 24, DEEP), WINTER)[0]);
  });
});
