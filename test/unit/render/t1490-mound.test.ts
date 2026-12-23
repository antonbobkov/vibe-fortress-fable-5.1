/**
 * T-1490: a shut barrow's mound drawn as the ground on top of it (23 § Compositor, step 2; § Graphical
 * mode › The cut), and its keeper in its own colour (step 6; `creatures.md` § Column key, `own colour`).
 */
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { TileKind } from '@core/map3d';
import { glyphChars } from '@render/atlas';
import { Compositor } from '@render/compositor';
import { Palette } from '@render/palette';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';
import { DAYLIGHT_TICK } from './terrain-fixture';

const registry = loadContent();
const palette = new Palette(registry);
const chars = glyphChars(registry);
const Z = FLAT_TEST_SURFACE_Z;

describe('T-1490 a barrow on the glyph map', () => {
  it('shut, its mound shows the stone and the ground on it, discovered or not; opened, its soil; the keeper keeps its colour', () => {
    const w = new TestWorld({ seed: 't1490-draw', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: DAYLIGHT_TICK });
    for (let x = 18; x <= 22; x += 1) for (let y = 18; y <= 22; y += 1) {
      w.carve(w.index(x, y, Z), TileKind.Wall);
      w.carve(w.index(x, y, Z + 1), TileKind.Floor);
      w.discover(w.index(x, y, Z), Math.max(Math.abs(x - 20), Math.abs(y - 20)) === 2);
    }
    w.carve(w.index(20, 20, Z + 1), TileKind.Boulder);
    const barrow = { centre: w.index(20, 20, Z - 1), stone: w.index(20, 20, Z + 1), openAt: -1, byId: 0, opened: false, goods: [] };
    (w.game.world.scheduler.byId('03') as TerrainSystem).core.barrows.push(barrow);
    const at = (x: number, y: number): { ch: string; fg: number; bg: number } => {
      const cell = new Compositor({ registry, palette }).compose(w.readers, { camX: x, camY: y, z: Z, sidebarOpen: false, cursor: null }, 40, 20).get(0, 0);
      return { ch: chars[cell.glyph] ?? '?', fg: cell.fg, bg: cell.bg };
    };
    const green = palette.color('mound_green');
    expect(at(20, 20)).toEqual({ ch: '∩', fg: palette.color('bone_white'), bg: green });
    expect([at(18, 18).bg, at(19, 20).bg]).toEqual([green, green]);
    expect(at(17, 20).bg).not.toBe(green);
    barrow.opened = true;
    expect(at(18, 18).bg).not.toBe(green);
    expect(at(19, 20).ch).not.toBe('∩');
    w.spawnCreature('barrow_wight', w.index(10, 10, Z), 'hostile:undead');
    expect(at(10, 10)).toEqual(expect.objectContaining({ ch: 'Z', fg: palette.color('wight_pale') }));
  });
});
