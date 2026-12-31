/**
 * 12 § Player-facing behavior: an order that waits for an ore the hall has seen, and nobody has marked to be dug, says where the
 * nearest of it lies, and `[Enter]` goes there.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const went: (readonly [number, number, number])[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd: Command) => { w.submit(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: (x, y, z) => { went.push([x, y, z]); }, home: () => {}, zoom: () => {},
    layout: () => computeLayout(100, 50, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const ore = (x: number, y: number, z: number, kind = TileKind.Wall): TileIndex => {
    const tile = w.index(x, y, z);
    w.carve(tile, kind, w.game.registry.table('materials').index('limonite'));
    w.discover(tile);
    return tile;
  };
  const shop = w.build('smelter', w.index(20, 20, Z));
  w.step(1);
  w.submit({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'smelt_limonite', mode: 'once', remaining: 5, threshold: 0, priority: 5 } });
  w.step(1);
  f.openPanel('orders');
  const drawn = (): string => { const s = surface(100, 50); f.draw(s); return s.lines().join('\n').replace(/[│\s]+/g, ' '); };
  const mark = (tile: TileIndex): void => { w.submit({ type: 'Designate', kind: 'dig', tiles: [tile], priority: 5 }); w.step(1); };
  return { w, f, went, ore, drawn, mark };
}

describe('an order that waits for an ore seen and not marked', () => {
  it('names the level of the nearest, and Enter goes there', () => {
    const h = hall('ore-seen');
    h.ore(60, 60, Z - 9);
    h.ore(40, 40, Z - 3);
    expect(h.drawn()).toContain(`limonite seen on level ${Z - 3}: designate it`);
    expect(h.drawn()).toContain(`There is limonite at (40,40,z${Z - 3})`);
    expect(h.drawn()).toContain('[Enter] go to the limonite');
    h.f.key(press('Enter'));
    expect(h.went.at(-1)).toEqual([40, 40, Z - 3]);
  });

  it('says nothing of it once some is marked, or lies about', () => {
    const h = hall('ore-marked');
    h.ore(60, 60, Z - 9);
    const near = h.ore(40, 40, Z - 3);
    expect(h.drawn()).toContain('limonite seen on level');
    h.mark(near);
    expect(h.drawn()).not.toContain('limonite seen on level');
    expect(h.drawn()).toContain('waiting for limonite ore (0)');
    const lies = hall('ore-lies');
    lies.ore(40, 40, Z - 3);
    lies.w.spawnItem('ore', 'limonite', lies.w.index(24, 24, Z));
    expect(lies.drawn()).not.toContain('limonite seen on level');
  });

  it('leaves out ore that no digging comes to, and tells of another', () => {
    const h = hall('ore-walled');
    const far = h.w.map.unpack(h.ore(24, 24, Z - 3));
    // Built walls on every side: nobody digs through them.
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const i = h.w.index(far.x + dx, far.y + dy, far.z + dz);
      h.w.carve(i, TileKind.Wall, h.w.game.registry.table('materials').index('granite'));
      h.w.map.setFlag(i, TileFlag.Constructed, true);
      h.w.discover(i);
    }
    expect(h.drawn()).toContain('waiting for limonite ore (0)');
    h.w.step(TICKS_PER_HOUR);
    h.ore(60, 60, Z - 9);
    expect(h.drawn()).toContain(`limonite seen on level ${Z - 9}: designate it`);
  });
});
