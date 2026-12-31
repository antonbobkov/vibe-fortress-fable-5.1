/**
 * T-1899, 03 § Discovery, The last of an ore: a note when the last ore of a metal that the hall knows of is dug, and an
 * order that waits for an ore nobody knows of says so.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { TerrainSystem } from '@systems/terrain';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const D = Z - 6;
const NOTE = 'That was the last limonite we know of. Dig to look for more.';

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const materials = w.game.registry.table('materials');
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(D), submit: (cmd: Command) => { w.submit(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(100, 50, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  /** A tile of ore the hall has seen. */
  const ore = (x: number, y: number, id = 'limonite', kind = TileKind.Wall, z = D): TileIndex => {
    const tile = w.index(x, y, z);
    w.carve(tile, kind, materials.index(id));
    w.discover(tile);
    return tile;
  };
  /** A miner digs it: what the simulation leaves, and what it tells. */
  const dig = (tile: TileIndex, id = 'limonite'): void => {
    w.carve(tile, TileKind.Floor, materials.index(id));
    f.onEvents([{ type: 'MineralMined', tile, material: id, minerId: 0, tick: w.tick } as never]);
  };
  const notes = (): (readonly [string, TileIndex | undefined])[] => f.log.lines.filter((l) => l.key === 'announce.vein_worked_out').map((l) => [l.text, l.focus] as const);
  return { w, f, ore, dig, notes };
}

describe('T-1899 the last of an ore', () => {
  it('two tiles seen and both dug: one note, on the second', () => {
    const h = hall('t1899-two');
    const [a, b] = [h.ore(30, 30), h.ore(31, 30)];
    h.dig(a);
    expect(h.notes()).toEqual([]);
    h.dig(b);
    expect(h.notes()).toEqual([[NOTE, b]]);
  });

  it.each([['another limonite', 'limonite', TileKind.Wall], ['another ore of iron', 'hematite', TileKind.Wall], ['a boulder of it', 'limonite', TileKind.Boulder]] as const)('with %s known there is no note', (_what, id, kind) => {
    const h = hall('t1899-known');
    const a = h.ore(30, 30);
    h.ore(50, 50, id, kind);
    h.dig(a);
    expect(h.notes()).toEqual([]);
  });

  it('ore nobody has seen does not hide the note; a vein a miner told of does', () => {
    const h = hall('t1899-told');
    const a = h.ore(30, 30);
    const unseen = h.w.index(60, 60, D);
    h.w.carve(unseen, TileKind.Wall, h.w.game.registry.table('materials').index('limonite'));
    const { core } = h.w.game.world.scheduler.byId('03') as TerrainSystem;
    core.oreSigns.push({ to: unseen, tile: a, plain: false } as never);
    h.dig(a);
    expect(h.notes()).toEqual([]);
    core.oreSigns.length = 0;
    h.dig(h.ore(33, 33));
    expect(h.notes()).toHaveLength(1);
  });

  it('a boulder on the grass was no vein, and copper is no iron', () => {
    const h = hall('t1899-boulder');
    h.dig(h.ore(30, 30, 'limonite', TileKind.Boulder, Z));
    expect(h.notes()).toEqual([]);
    h.ore(50, 50, 'malachite');
    h.dig(h.ore(40, 40));
    expect(h.notes()).toHaveLength(1);
  });

  it('an order for an ore nobody knows of says to dig; with one known, or a piece of it lying about, it waits', () => {
    const h = hall('t1899-order');
    const shop = h.w.build('smelter', h.w.index(20, 20, Z));
    h.w.step(1);
    h.w.submit({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'smelt_limonite', mode: 'once', remaining: 5, threshold: 0, priority: 5 } });
    h.w.step(1);
    h.f.openPanel('orders');
    const drawn = (): string => { const s = surface(100, 50); h.f.draw(s); return s.lines().join('\n').replace(/[│\s]+/g, ' '); };
    expect(drawn()).toContain('no limonite known: dig for more');
    h.w.step(50);
    const seen = h.ore(30, 30);
    expect(drawn()).toContain('waiting for limonite ore (0)');
    h.dig(seen);
    expect(drawn()).toContain('no limonite known: dig for more');
    h.w.spawnItem('ore', 'limonite', h.w.index(24, 24, Z));
    expect(drawn()).not.toContain('no limonite known');
  });
});
