/**
 * `03-terrain-and-mining.md` § Sealed vaults, § Barrows, the words. Look said how wardstone may be broken and not
 * that its carving can be read; and a barrow whose keeper was killed before a good left it was said at the next
 * sunrise to have "everything back".
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { TerrainSystem } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { drawTileList } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from './ui-fixture';

const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

describe('the words on an old folk\'s stone and a quiet barrow', () => {
  it('Look on wardstone says who can read its carving', () => {
    const w = flat('pt35-ward');
    const tile = w.index(20, 20, Z);
    w.carve(tile, TileKind.Wall, registry.table('materials').index('wardstone'));
    w.step(1);
    const s = surface(50, 20);
    drawTileList(s, { col: 0, row: 0, cols: 50, rows: 20 }, w.readers, registry, strings, tile);
    expect(s.lines().map((l) => l.trim()).join(' ').replace(/ +/g, ' ')).toContain('An engraver of skill 3 beside it reads what its carving tells.');
  });

  it('a barrow that nothing left is not said to have it back', () => {
    const w = flat('pt35-quiet');
    (w.game.world.scheduler.byId('03') as TerrainSystem).core.barrows.push({ centre: w.index(40, 40, Z), stone: w.index(40, 40, Z + 1), openAt: -1, byId: 0, opened: true, goods: [] });
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const line = log.announce({ type: 'BarrowQuieted', tick: w.tick, barrow: 0, tile: w.index(40, 40, Z), amends: true }, w.readers, w.tick);
    expect(line?.line.text).toMatch(/^Every grave good lies in the barrow at \(40,40/);
  });
});
