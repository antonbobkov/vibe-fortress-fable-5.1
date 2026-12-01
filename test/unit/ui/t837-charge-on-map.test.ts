/**
 * T-837: a packed charge on the map (03 § Blasting; 23 § Compositor step 5; 24 § Inspection). Its
 * face draws what was packed (a powder keg `δ` in `charcoal_gray`), its fuse zone shows as the blast
 * tool's ring while Designate is open or Look lists its face, and the tile list says whether the
 * fuse waits or is lit. T-856: an item lying on a floor draws in its items row's colour, unless the
 * row's `fg` is `material`.
 */
import { describe, expect, it } from 'vitest';
import { computeLayout } from '@render/cellbuffer';
import { Compositor } from '@render/compositor';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { TerrainReader, TerrainSystem } from '@systems/terrain';
import { chargeLine, drawTileList } from '@ui/panels/look';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { glyphs, keymap, palette, registry, strings, surface } from './ui-fixture';

const Z = 25;
const materials = registry.table('materials');

/** A dug, discovered room at z 25 (x and y 38..56) in the flat-test rock, with its walls seen. */
function room(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 36; y <= 58; y += 1) {
    for (let x = 36; x <= 58; x += 1) {
      const i = w.index(x, y, Z);
      if (x >= 38 && x <= 56 && y >= 38 && y <= 56) w.carve(i, TileKind.Floor);
      w.map.setFlag(i, TileFlag.Discovered, true);
    }
  }
  return w;
}

function terrainOf(w: TestWorld): TerrainSystem {
  return w.game.world.scheduler.byId('03') as TerrainSystem;
}

function lay(w: TestWorld, tile: TileIndex, extra: { kegs?: number; item?: string; count?: number; rune?: 'n' | 'e' | 's' | 'w' } = {}): void {
  terrainOf(w).core.layCharge({ tile, kegs: extra.kegs ?? 2, byId: 0, material: materials.index('blasting_powder'), litAt: -1, ...extra });
}

function screenOf(w: TestWorld) {
  const ui = defaultUiState(Z);
  ui.camX = 30; ui.camY = 30;
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return { screen: new FortressScreen(host, keymap, strings), host };
}

describe('T-837 a packed charge on the map', () => {
  it('the reader names what was packed: powder kegs, casks of oil, a rune and its way', () => {
    const w = room('t837-reader');
    lay(w, w.index(40, 40, Z));
    lay(w, w.index(50, 40, Z), { kegs: 4, item: 'blasting_oil', count: 1 });
    lay(w, w.index(40, 50, Z), { kegs: 0, item: 'burst_rune', count: 1, rune: 'e' });
    const seen = w.readers.of<TerrainReader>('03').charges();
    expect(seen.map((c) => [c.item, c.count, c.kegs, c.rune ?? null])).toEqual([
      ['powder_keg', 2, 2, null], ['blasting_oil', 1, 4, null], ['burst_rune', 1, 0, 'e'],
    ]);
  });

  it('the face draws what was packed in its items row colour, over the terrain\'s background', () => {
    const w = room('t837-cell');
    const keg = w.index(45, 37, Z);
    const oil = w.index(37, 45, Z);
    const rune = w.index(45, 45, Z);
    const compositor = new Compositor({ registry, palette });
    const before = compositor.composeMapCell(w.readers, keg, 45, 37, Z, true);
    lay(w, keg);
    lay(w, oil, { kegs: 4, item: 'blasting_oil', count: 1 });
    lay(w, rune, { kegs: 0, item: 'burst_rune', count: 1, rune: 'n' });
    const fresh = new Compositor({ registry, palette });
    const cell = (i: TileIndex) => fresh.composeMapCell(w.readers, i, w.map.xOf(i), w.map.yOf(i), Z, true);
    expect(cell(keg)).toEqual({ glyph: glyphs.index('δ'), fg: palette.color('charcoal_gray'), bg: before.bg });
    expect(cell(oil)).toMatchObject({ glyph: glyphs.index('δ'), fg: palette.color('honey_amber') });
    expect(cell(rune)).toMatchObject({ glyph: glyphs.index('■'), fg: palette.color('rune_cyan') });
    expect(cell(rune).glyph).not.toBe(glyphs.index('?'));
    // A creature on the face is drawn over it.
    w.spawnDwarf({ at: rune });
    const withDwarf = new Compositor({ registry, palette }).composeMapCell(w.readers, rune, 45, 45, Z, true);
    expect(withDwarf.glyph).not.toBe(glyphs.index('■'));
    // A tile without a charge is untouched.
    expect(cell(w.index(46, 37, Z)).glyph).not.toBe(glyphs.index('δ'));
  });

  it('the tile list says the fuse waits, then that it is lit', () => {
    const w = room('t837-look');
    const face = w.index(47, 37, Z);
    lay(w, face);
    const list = (): string => {
      const s = surface(60, 14);
      drawTileList(s, { col: 0, row: 0, cols: 60, rows: 14 }, w.readers, w.game.registry, strings, face);
      return s.lines().join('\n');
    };
    expect(list()).toContain('A charge of 2 kegs; the fuse waits for the zone to clear.');
    // No dwarf stands in its zone: the fuse is lit on the next tick.
    w.step(1);
    expect(w.readers.of<TerrainReader>('03').charges()[0]?.litAt).toBeGreaterThanOrEqual(0);
    expect(list()).toContain('A charge of 2 kegs; the fuse is lit.');
    // A tile beside it has no charge line.
    const s = surface(60, 14);
    drawTileList(s, { col: 0, row: 0, cols: 60, rows: 14 }, w.readers, w.game.registry, strings, w.index(48, 37, Z));
    expect(s.lines().join('\n')).not.toContain('A charge');
  });

  it('the line names one keg, casks of oil and a rune\'s facing', () => {
    const base = { tile: 0, byId: 0, litAt: -1 };
    expect(chargeLine(strings, { ...base, kegs: 1, item: 'powder_keg', count: 1 })).toBe('A charge of 1 keg; the fuse waits for the zone to clear.');
    expect(chargeLine(strings, { ...base, kegs: 8, item: 'blasting_oil', count: 2, litAt: 5 })).toBe('A charge of 2 casks of blasting oil; the fuse is lit.');
    expect(chargeLine(strings, { ...base, kegs: 0, item: 'burst_rune', count: 1, rune: 'w' })).toBe('A burst rune facing west; the fuse waits for the zone to clear.');
  });

  it('the fuse zone shows as the ring while Designate is open, and one charge\'s while Look lists its face', () => {
    const w = room('t837-ring');
    const a = w.index(42, 37, Z);
    const b = w.index(54, 37, Z);
    lay(w, a, { kegs: 1 });
    lay(w, b, { kegs: 1 });
    const dwarfAt = w.index(42, 39, Z);
    w.spawnDwarf({ at: dwarfAt });
    const { screen, host } = screenOf(w);
    const rect = host.layout().map;
    const terrain = w.readers.of<TerrainReader>('03');
    const cellAt = (s: ReturnType<typeof surface>, tile: TileIndex) =>
      s.cells.get(rect.col + w.map.xOf(tile) - host.ui.camX, rect.row + w.map.yOf(tile) - host.ui.camY);
    const ring = (s: ReturnType<typeof surface>, tile: TileIndex): boolean => {
      const c = cellAt(s, tile);
      return c.glyph === glyphs.index('∙') && c.fg === s.theme.ghostBad && c.bg === s.theme.black;
    };
    const nearA = w.index(43, 38, Z);
    const nearB = w.index(55, 38, Z);
    expect(terrain.fuseZoneAt(nearA)).toBe(a + 1);
    expect(terrain.fuseZoneAt(nearB)).toBe(b + 1);

    // No panel that shows it: nothing drawn.
    screen.openPanel('build');
    const none = surface(80, 42);
    screen.draw(none);
    expect(ring(none, nearA)).toBe(false);

    // Designate: every charge's zone on the level, but not the faces nor the dwarf's cell.
    screen.openPanel('designate');
    const des = surface(80, 42);
    screen.draw(des);
    expect(ring(des, nearA)).toBe(true);
    expect(ring(des, nearB)).toBe(true);
    expect(ring(des, a)).toBe(false);
    expect(ring(des, dwarfAt)).toBe(false);
    expect(ring(des, w.index(47, 45, Z))).toBe(false);
    // Every tile of the zone on this level (cube 3 wide and the ring of 2: 7 by 7, clipped by nothing).
    let n = 0;
    for (let y = 30; y < 50; y += 1) for (let x = 36; x < 50; x += 1) if (ring(des, w.index(x, y, Z))) n += 1;
    expect(n).toBe(7 * 7 - 2);

    // Look on charge a's face: its zone alone.
    screen.openPanel('look');
    host.ui.cursor = { x: w.map.xOf(a), y: w.map.yOf(a) };
    const look = surface(80, 42);
    screen.draw(look);
    expect(screen.lookTile()).toBe(a);
    expect(ring(look, nearA)).toBe(true);
    expect(ring(look, nearB)).toBe(false);
    // Look elsewhere: none.
    host.ui.cursor = { x: 47, y: 47 };
    const elsewhere = surface(80, 42);
    screen.draw(elsewhere);
    expect(ring(elsewhere, nearA)).toBe(false);
  });
});

describe('T-851 the burst rune and the blocks draw their glyph on the map', () => {
  it('a rune, a block, soap, salve and a splint lying on a floor draw their row glyph, not `?`', () => {
    const w = room('t851-floor');
    const cases: [string, string, string, number][] = [
      ['burst_rune', 'granite', '■', 40], ['stone_block', 'granite', '■', 42], ['wood_block', 'oak', '■', 44],
      ['soap', 'tallow', '■', 46], ['salve', 'brimstone', '■', 48], ['splint', 'oak', '║', 50],
    ];
    for (const [type, material, , x] of cases) w.spawnItem(type, material, w.index(x, 40, Z));
    const compositor = new Compositor({ registry, palette });
    for (const [type, , glyph, x] of cases) {
      const cell = compositor.composeMapCell(w.readers, w.index(x, 40, Z), x, 40, Z, true);
      expect([type, cell.glyph]).toEqual([type, glyphs.index(glyph)]);
      expect(cell.glyph).not.toBe(glyphs.index('?'));
    }
  });
});

describe('T-856 an item on a floor draws in its row colour', () => {
  it('soap, a burst rune and a powder keg take their rows\' colours; a stone block its stone\'s', () => {
    const w = room('t856-floor');
    const cases: [string, string, string, number][] = [
      ['soap', 'tallow', 'soap_white', 40], ['burst_rune', 'granite', 'rune_cyan', 42],
      ['powder_keg', 'oak', 'charcoal_gray', 44], ['stone_block', 'granite', 'granite_gray', 46],
    ];
    for (const [type, material, , x] of cases) w.spawnItem(type, material, w.index(x, 40, Z));
    const compositor = new Compositor({ registry, palette });
    for (const [type, , color, x] of cases) {
      const cell = compositor.composeMapCell(w.readers, w.index(x, 40, Z), x, 40, Z, true);
      expect([type, cell.fg]).toEqual([type, palette.color(color)]);
    }
    // The named colours are not their materials': the row decided, not the material.
    expect(palette.color('soap_white')).not.toEqual(palette.color('tallow_yellow'));
    expect(palette.color('rune_cyan')).not.toEqual(palette.color('granite_gray'));
    expect(palette.color('charcoal_gray')).not.toEqual(palette.color(registry.table<{ id: string; color: string }>('materials').byId('oak')?.color ?? 'gray'));
  });

  it('a corpse keeps the refuse colour', () => {
    const w = room('t856-corpse');
    const at = w.index(48, 40, Z);
    w.spawnItem('corpse', 'granite', at);
    const cell = new Compositor({ registry, palette }).composeMapCell(w.readers, at, 48, 40, Z, true);
    expect(cell.fg).toEqual(palette.color('corpse_red'));
  });
});
