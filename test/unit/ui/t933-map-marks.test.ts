/**
 * T-933: the fortress screen hands what it draws on the map (the box being drawn, a selection, a zone
 * rectangle, a room's openings, the depot's gaps, the building ghost, the fuse zones and the blast
 * preview) over as `MapMark`s, and the glyph mark painter writes exactly the cells the screen wrote
 * itself before. The cells are compared with a fixture drawn by the screen before the seam
 * (`test/fixtures/t933-map-marks-cells.json`; `T933_RECORD=1` rewrites it).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { computeLayout, type Rect } from '@render/cellbuffer';
import type { MapMark } from '@render/map-marks';
import type { BuildingsReader } from '@systems/buildings';
import type { TerrainSystem } from '@systems/terrain';
import { cubeSize } from '@systems/terrain/blast';
import { BLAST_KNOCK_RADIUS, BURST_RUNE_LENGTH } from '@systems/terrain/constants';
import { paintMapMarkCells } from '@ui/map-marks-cells';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { Surface } from '@ui/surface';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { glyphs, hexOf, keymap, strings, surface } from './ui-fixture';

const FIXTURE = join(process.cwd(), 'test/fixtures/t933-map-marks-cells.json');
const UNDER = 25;
const SURFACE = 32;
const LAYOUT = computeLayout(80, 42, true);
const MAP: Rect = LAYOUT.map;

/** A dug, discovered room at z 25 (x and y 38..56) in the flat-test rock, with its walls seen. */
function room(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 36; y <= 58; y += 1) {
    for (let x = 36; x <= 58; x += 1) {
      const i = w.index(x, y, UNDER);
      if (x >= 38 && x <= 56 && y >= 38 && y <= 56) w.carve(i, TileKind.Floor);
      w.map.setFlag(i, TileFlag.Discovered, true);
    }
  }
  return w;
}

/** The flat-test surface at z 32, with oaks at (40, 40) and (42, 42) and rock at (43, 40). */
function field(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const oak = w.game.registry.table('materials').index('oak');
  for (const [x, y] of [[40, 40], [42, 42]] as const) w.game.world.services.terrain.setKind(w.index(x, y, SURFACE), TileKind.Tree, oak);
  w.carve(w.index(43, 40, SURFACE), TileKind.Wall, w.game.registry.table('materials').index('granite'));
  return w;
}

function screenOf(w: TestWorld, z: number): { screen: FortressScreen; host: FortressHost } {
  const ui = defaultUiState(z);
  ui.camX = 30; ui.camY = 30;
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return { screen: new FortressScreen(host, keymap, strings), host };
}

function lay(w: TestWorld, x: number, y: number, extra: { kegs?: number; item?: string; count?: number; rune?: 'n' | 'e' | 's' | 'w' } = {}): TileIndex {
  const tile = w.index(x, y, UNDER);
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.layCharge({ tile, kegs: extra.kegs ?? 1, byId: 0, material: w.game.registry.table('materials').index('blasting_powder'), litAt: -1, ...extra });
  return tile;
}

/** Picks a building type in the build tool, by its id, and arms it. */
function arm(screen: FortressScreen, id: string): void {
  const row = screen.ctx.readers.of<BuildingsReader>('14').types().find((r) => r.id === id);
  if (row === undefined) throw new Error(`no building ${id}`);
  screen.build.category = row.category;
  screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((r) => r.id === id);
  expect(screen.build.list.selected).toBeGreaterThanOrEqual(0);
  screen.build.arm();
}

/** A surface whose every cell differs, some with too little contrast to invert as they are. */
function patterned(): Surface {
  const s = surface(LAYOUT.cols, LAYOUT.rows);
  const t = s.theme;
  const pairs = [[t.text, t.black], [t.black, t.black], [t.good, t.bad], [t.border, t.black], [t.alert, t.text], [t.black, t.ghostOk]] as const;
  const chars = Array.from('.,#"\'`:;');
  for (let row = 0; row < s.rows; row += 1) {
    for (let col = 0; col < s.cols; col += 1) {
      const [fg, bg] = pairs[(col + row * 2) % pairs.length] as readonly [number, number];
      s.put(col, row, glyphs.index(chars[(col * 3 + row) % chars.length] as string), fg, bg);
    }
  }
  return s;
}

/** The map cells a draw changed, as `col,row:glyph:fg:bg`. */
function changed(before: Surface, after: Surface): string[] {
  const out: string[] = [];
  for (let row = MAP.row; row < MAP.row + MAP.rows; row += 1) {
    for (let col = MAP.col; col < MAP.col + MAP.cols; col += 1) {
      const a = before.cells.get(col, row);
      const b = after.cells.get(col, row);
      if (a.glyph === b.glyph && a.fg === b.fg && a.bg === b.bg) continue;
      out.push(`${col},${row}:${b.glyph}:${hexOf(b.fg)}:${hexOf(b.bg)}`);
    }
  }
  return out;
}

interface Drawn { screen: FortressScreen; host: FortressHost; w: TestWorld; cells: string[] }

/** Draws the screen over the pattern, with the map cursor's cell at `cursor` (world x, y) when given. */
function drawn(w: TestWorld, screen: FortressScreen, host: FortressHost, cursor: { x: number; y: number } | null): Drawn {
  const before = patterned();
  const after = patterned();
  if (cursor !== null) after.mapCursor = { col: MAP.col + cursor.x - host.ui.camX, row: MAP.row + cursor.y - host.ui.camY };
  screen.draw(after);
  return { screen, host, w, cells: changed(before, after) };
}

/** Each case sets a screen up as a player would leave it, then draws it. */
const CASES: Record<string, () => Drawn> = {
  box_drawing: () => {
    const w = room('t933-box');
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('designate');
    screen.tool.kind = 'dig';
    // The first corner lies left of the view: the box is clipped at the map's edge.
    screen.tool.anchor = { x: 26, y: 40, z: UNDER };
    host.ui.cursor = { x: 44, y: 43 };
    return drawn(w, screen, host, { x: 44, y: 43 });
  },
  box_drawing_slice: () => {
    const w = room('t933-slice');
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('designate');
    screen.tool.kind = 'dig';
    screen.tool.anchor = { x: 40, y: 41, z: UNDER + 2 };
    screen.tool.end = { x: 47, y: 44, z: UNDER - 1 };
    return drawn(w, screen, host, { x: 42, y: 42 });
  },
  selection: () => {
    const w = room('t933-selection');
    const { screen, host } = screenOf(w, UNDER);
    screen.selection = { a: { x: 46, y: 45, z: UNDER }, b: { x: 41, y: 41, z: UNDER } };
    return drawn(w, screen, host, { x: 41, y: 43 });
  },
  zone_rect: () => {
    const w = room('t933-zone');
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('zones');
    screen.zones.kind = 'bedroom';
    screen.zones.anchor = { x: 35, y: 40, z: UNDER };
    screen.zones.end = { x: 40, y: 42, z: UNDER };
    host.ui.cursor = { x: 39, y: 41 };
    return drawn(w, screen, host, { x: 39, y: 41 });
  },
  room_border: () => {
    const w = room('t933-room');
    const zone = w.zone('bedroom', [w.index(38, 38, UNDER), w.index(39, 38, UNDER)]);
    w.step(1);
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('zones');
    screen.zones.selected = zone;
    return drawn(w, screen, host, { x: 40, y: 38 });
  },
  ghost_on_trees: () => {
    const w = field('t933-ghost');
    const { screen, host } = screenOf(w, SURFACE);
    screen.openPanel('build');
    arm(screen, 'carpenter');
    host.ui.cursor = { x: 41, y: 41 };
    return drawn(w, screen, host, { x: 41, y: 41 });
  },
  ghost_blocked: () => {
    const w = field('t933-ghost-bad');
    const { screen, host } = screenOf(w, SURFACE);
    screen.openPanel('build');
    arm(screen, 'carpenter');
    host.ui.cursor = { x: 43, y: 41 };
    return drawn(w, screen, host, { x: 43, y: 41 });
  },
  ghost_drag: () => {
    const w = field('t933-drag');
    const { screen, host } = screenOf(w, SURFACE);
    screen.openPanel('build');
    arm(screen, 'bed');
    screen.build.anchor = { x: 38, y: 39, z: SURFACE };
    host.ui.cursor = { x: 45, y: 41 };
    return drawn(w, screen, host, { x: 45, y: 41 });
  },
  fuse_zones: () => {
    const w = room('t933-fuse');
    lay(w, 42, 40);
    lay(w, 52, 40, { kegs: 4 });
    w.spawnDwarf({ at: w.index(42, 42, UNDER) });
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('designate');
    return drawn(w, screen, host, { x: 43, y: 41 });
  },
  blast_preview: () => {
    const w = room('t933-blast');
    lay(w, 44, 44);
    w.spawnDwarf({ at: w.index(47, 45, UNDER) });
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('designate');
    screen.tool.kind = 'blast';
    host.ui.cursor = { x: 47, y: 47 };
    return drawn(w, screen, host, { x: 47, y: 47 });
  },
  blast_rune: () => {
    const w = room('t933-rune');
    const { screen, host } = screenOf(w, UNDER);
    screen.openPanel('designate');
    screen.tool.kind = 'blast';
    screen.tool.charge = 'rune';
    screen.tool.facing = 'e';
    host.ui.cursor = { x: 50, y: 40 };
    return drawn(w, screen, host, { x: 50, y: 40 });
  },
};

const cache = new Map<string, Drawn>();
function run(name: string): Drawn {
  let d = cache.get(name);
  if (d === undefined) {
    d = (CASES[name] as () => Drawn)();
    cache.set(name, d);
  }
  return d;
}

const marksOf = (d: Drawn, kind: MapMark['kind']): MapMark[] => d.screen.mapMarks().filter((m) => m.kind === kind);
const tilesOf = (d: Drawn, style: string): TileIndex[] =>
  d.screen.mapMarks().flatMap((m) => (m.kind === 'tiles' || m.kind === 'line') && m.style === style ? [...m.tiles] : []);
const xy = (d: Drawn, tiles: readonly TileIndex[]): string[] => tiles.map((i) => `${d.w.map.xOf(i)},${d.w.map.yOf(i)}`).sort();

describe('T-933 the glyph mark painter writes the cells the screen wrote', () => {
  if (process.env.T933_RECORD === '1') {
    it('records the fixture', () => {
      const out: Record<string, string[]> = {};
      for (const name of Object.keys(CASES)) out[name] = run(name).cells;
      writeFileSync(FIXTURE, `${JSON.stringify(out, null, 1)}\n`);
    });
    return;
  }
  const fixture = existsSync(FIXTURE) ? JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, string[]> : {};
  it.each(Object.keys(CASES))('%s', (name) => {
    const d = run(name);
    expect(d.cells.length).toBeGreaterThan(0);
    expect(d.cells).toEqual(fixture[name]);
  });
});

describe('T-933 the fortress screen hands its map drawings over as marks', () => {
  it('a box being drawn: its two corners, with the aim as the second', () => {
    const d = run('box_drawing');
    expect(marksOf(d, 'box')).toEqual([{ kind: 'box', a: { x: 26, y: 40, z: UNDER }, b: { x: 44, y: 43, z: UNDER }, style: 'drawing' }]);
    // A box spanning levels shows on each of them.
    expect(marksOf(run('box_drawing_slice'), 'box')).toEqual([{ kind: 'box', a: { x: 40, y: 41, z: UNDER + 2 }, b: { x: 47, y: 44, z: UNDER - 1 }, style: 'drawing' }]);
  });

  it('a selection: its corners, as a border', () => {
    const d = run('selection');
    expect(d.screen.mapMarks()).toEqual([{ kind: 'box', a: { x: 46, y: 45, z: UNDER }, b: { x: 41, y: 41, z: UNDER }, style: 'selection' }]);
  });

  it('a zone rectangle: the tiles the zone may hold and those it may not', () => {
    const d = run('zone_rect');
    const ok = xy(d, tilesOf(d, 'zone_ok'));
    const bad = xy(d, tilesOf(d, 'zone_bad'));
    expect(ok).toContain('38,40');
    expect(ok).toContain('40,42');
    expect(bad).toContain('35,40');
    expect(bad).toContain('37,42');
    expect(ok.length + bad.length).toBe(6 * 3);
    // The cursor's cell keeps the cursor: the mark names the tile, the painter leaves the cell.
    expect(ok).toContain('39,41');
    expect(d.cells.some((c) => c.startsWith(`${MAP.col + 39 - 30},${MAP.row + 41 - 30}:`))).toBe(false);
  });

  it('a selected room: its open border tiles', () => {
    const d = run('room_border');
    const zones = d.w.readers.of<BuildingsReader>('14');
    const open = zones.roomDiagnostics(d.screen.zones.selected)?.openBorder ?? [];
    expect(open.length).toBeGreaterThan(0);
    expect(tilesOf(d, 'room')).toEqual([...open]);
  });

  it('a ghost over trees: the building, its footprint, and the trees it fells', () => {
    const d = run('ghost_on_trees');
    const [ghost] = marksOf(d, 'ghost');
    if (ghost?.kind !== 'ghost') throw new Error('no ghost');
    expect(ghost.building).toBe('carpenter');
    expect(ghost.orientation).toBe(0);
    expect(ghost.tiles.length).toBe(9);
    expect(ghost.tiles.every((t) => t.ok)).toBe(true);
    expect(xy(d, ghost.tiles.filter((t) => t.fells).map((t) => t.tile))).toEqual(['40,40', '42,42']);
    expect(xy(d, [d.w.index(ghost.at.x, ghost.at.y, ghost.at.z)])).toEqual(['40,40']);
    // Over rock the footprint is refused: the blocked tiles are marked.
    const [bad] = marksOf(run('ghost_blocked'), 'ghost');
    if (bad?.kind !== 'ghost') throw new Error('no ghost');
    expect(bad.tiles.some((t) => !t.ok)).toBe(true);
  });

  it('a drag of a one-tile type: one ghost per tile, the blocked ones marked', () => {
    const d = run('ghost_drag');
    const ghosts = marksOf(d, 'ghost');
    expect(ghosts.length).toBe(8 * 3);
    for (const g of ghosts) {
      if (g.kind !== 'ghost') throw new Error('not a ghost');
      expect(g.building).toBe('bed');
      expect(g.tiles.length).toBe(1);
      expect(g.tiles[0]?.tile).toBe(d.w.index(g.at.x, g.at.y, g.at.z));
    }
    const bad = ghosts.flatMap((g) => (g.kind === 'ghost' ? g.tiles.filter((t) => !t.ok).map((t) => t.tile) : []));
    expect(xy(d, bad)).toContain('43,40');
  });

  it('fuse zones: every charge\'s ring on the level, without the faces or a creature the map shows', () => {
    const d = run('fuse_zones');
    const ring = xy(d, tilesOf(d, 'fuse'));
    expect(ring).toContain('43,41');
    expect(ring).not.toContain('42,40');
    expect(ring).not.toContain('52,40');
    expect(ring).not.toContain('42,42');
    expect(ring).toContain('53,41');
  });

  it('the blast preview: the cube its kegs clear and the ring of its fuse zone', () => {
    const d = run('blast_preview');
    const { width } = cubeSize(d.screen.tool.strength());
    const side = width + 2 * BLAST_KNOCK_RADIUS;
    // The preview follows the fuse zones; its cube and ring are the last two marks.
    const marks = d.screen.mapMarks();
    const cube = marks.at(-2);
    const ring = marks.at(-1);
    expect(cube?.kind === 'tiles' ? cube.style : null).toBe('blast');
    expect(ring?.kind === 'tiles' ? ring.style : null).toBe('fuse');
    expect(cube?.kind === 'tiles' ? cube.tiles.length : 0).toBe(width * width);
    expect(ring?.kind === 'tiles' ? ring.tiles.length : 0).toBe(side * side - width * width);
    // The preview's ring keeps a creature's tile; the charge's own zone does not.
    expect(ring?.kind === 'tiles' ? xy(d, ring.tiles) : []).toContain('47,45');
  });

  it('a burst rune\'s preview: its line and the ring around it', () => {
    const d = run('blast_rune');
    const lines = marksOf(d, 'line');
    expect(lines).toEqual([{ kind: 'line', style: 'rune', tiles: Array.from({ length: BURST_RUNE_LENGTH }, (_, k) => d.w.index(50 + k, 40, UNDER)) }]);
  });
});

describe('T-933 the glyph mark painter', () => {
  const view = (s: Surface) => ({ surface: s, map: MAP, camX: 30, camY: 30, z: UNDER, grid: { w: 64, h: 64 } });
  const tile = (x: number, y: number, z = UNDER) => x + y * 64 + z * 64 * 64;

  it('marks a depot gap with x on the alert colour and a room opening with x on red, the cursor\'s cell included', () => {
    const s = surface(LAYOUT.cols, LAYOUT.rows);
    s.mapCursor = { col: 5, row: 5 };
    paintMapMarkCells(view(s), [
      { kind: 'tiles', tiles: [tile(35, 35), tile(36, 35, UNDER + 1)], style: 'depot_gap' },
      { kind: 'tiles', tiles: [tile(36, 36)], style: 'room' },
    ]);
    expect(s.cells.get(5, 5)).toEqual({ glyph: glyphs.index('x'), fg: s.theme.black, bg: s.theme.alert });
    expect(s.cells.get(6, 6)).toEqual({ glyph: glyphs.index('x'), fg: s.theme.black, bg: s.theme.bad });
    // A tile of another level is not drawn on this one.
    expect(s.cells.get(6, 5).glyph).toBe(0);
  });

  it('draws nothing outside the map rectangle', () => {
    const s = surface(LAYOUT.cols, LAYOUT.rows);
    paintMapMarkCells(view(s), [
      { kind: 'tiles', tiles: [tile(29, 31), tile(30 + MAP.cols, 31), tile(31, 30 + MAP.rows)], style: 'blast' },
      { kind: 'ghost', at: { x: 29, y: 29, z: UNDER }, building: 'bed', orientation: 0, tiles: [{ tile: tile(29, 29), ok: true, fells: false }] },
    ]);
    for (let row = 0; row < s.rows; row += 1) for (let col = 0; col < s.cols; col += 1) expect(s.cells.get(col, row).glyph).toBe(0);
  });
});
