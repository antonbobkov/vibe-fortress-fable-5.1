/** T-1728: the hover line names the building on a tile and its state first, then what lies there (24 § Inspection, Hover). */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import { tileContents } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

describe('T-1728 the hover line names buildings', () => {
  const w = new TestWorld({ seed: 't1728', world: 'flat-test', embark: 'none' });
  const hover = (x: number, y: number): string => tileContents(w.readers, w.game.registry, strings, w.index(x, y, Z));

  it('by name, number and state, in place of the ground', () => {
    w.build('weapon_trap', w.index(20, 20, Z));
    w.carve(w.index(22, 19, Z), TileKind.Wall);
    w.carve(w.index(22, 21, Z), TileKind.Wall);
    const door = w.build('door', w.index(22, 20, Z));
    w.build('hearth', w.index(30, 30, Z));
    w.step(1);
    expect(hover(20, 20)).toBe('Weapon trap #1, armed');
    expect(hover(22, 20)).toBe('Door #1, open');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' } as never).ok).toBe(true);
    expect(hover(22, 20)).toBe('Door #1, locked');
    expect(hover(30, 30)).toBe('Hearth #1');
    expect(hover(24, 20)).not.toContain('#');
  });

  it('with whoever and whatever is there after it', () => {
    w.build('carpenter', w.index(40, 40, Z));
    const at = w.index(40, 40, Z);
    for (const type of ['pick', 'log', 'pick']) w.spawnItem(type, type === 'log' ? 'oak' : 'copper', at);
    expect(hover(40, 40)).toMatch(/^Carpenter's workshop #1 · \d more here$/);
    w.spawnDwarf({ at, name: 'Ketil Ironvein' });
    expect(hover(40, 40)).toMatch(/^Carpenter's workshop #1 · Ketil Ironvein, .* · \d more here$/);
  });
});
