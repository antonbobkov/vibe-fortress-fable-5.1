/**
 * The glyph mark painter: a frame's `MapMark`s as cells of the map rectangle (23 § Compositor
 * step 10). A box inverts its cells (made visible everywhere), a selection only its border; a zone
 * rectangle shows valid tiles as ▒ on green and blocked ones as x on red; a room's openings are x
 * on red and the depot's gaps x on the alert colour; a building ghost is ▒ on the ghost's green, x
 * on its red where blocked and ♣ where a tree is felled first; a fuse ring is ∙ in the ghost's red,
 * the blast preview's cube and a rune's line ▒ on it. The map cursor's cell keeps the cursor under a
 * box, a zone rectangle, a fuse ring and the blast preview.
 */
import type { TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { MapMark, MapTileStyle } from '@render/map-marks';
import type { Rgb } from '@render/palette';
import type { Surface } from './surface';

/** Where the glyph map is: the map rectangle, the camera's top-left tile and level, and the grid's size. */
export interface MarkCellsView {
  readonly surface: Surface;
  readonly map: Rect;
  readonly camX: number;
  readonly camY: number;
  readonly z: number;
  readonly grid: { readonly w: number; readonly h: number };
}

/** A tile style's cell: its glyph, colours, and whether the cursor's cell keeps the cursor. */
function styleCell(s: Surface, style: MapTileStyle | 'rune'): { glyph: string; fg: Rgb; bg: Rgb; keepCursor: boolean } {
  const t = s.theme;
  switch (style) {
    case 'zone_ok': return { glyph: '▒', fg: t.black, bg: t.good, keepCursor: true };
    case 'zone_bad': return { glyph: 'x', fg: t.black, bg: t.bad, keepCursor: true };
    case 'room': return { glyph: 'x', fg: t.black, bg: t.bad, keepCursor: false };
    case 'depot_gap': return { glyph: 'x', fg: t.black, bg: t.alert, keepCursor: false };
    case 'fuse': return { glyph: '∙', fg: t.ghostBad, bg: t.black, keepCursor: true };
    case 'blast':
    case 'rune': return { glyph: '▒', fg: t.black, bg: t.ghostBad, keepCursor: true };
  }
}

/**
 * Paints marks in order, each over the cells the one before it wrote. In graphics mode the map is
 * not cells: the graphical map painter draws the marks, and this writes nothing.
 */
export function paintMapMarkCells(view: MarkCellsView, marks: readonly MapMark[]): void {
  if (view.surface.mode === 'graphics') return;
  for (const mark of marks) paintMark(view, mark);
}

function paintMark(view: MarkCellsView, mark: MapMark): void {
  const { surface, map, camX, camY } = view;
  switch (mark.kind) {
    case 'box': {
      const x0 = Math.min(mark.a.x, mark.b.x) - camX;
      const y0 = Math.min(mark.a.y, mark.b.y) - camY;
      const x1 = Math.max(mark.a.x, mark.b.x) - camX;
      const y1 = Math.max(mark.a.y, mark.b.y) - camY;
      if (mark.style === 'drawing') {
        const c0 = Math.max(0, x0);
        const r0 = Math.max(0, y0);
        const c1 = Math.min(map.cols - 1, x1);
        const r1 = Math.min(map.rows - 1, y1);
        if (c1 < c0 || r1 < r0) return;
        surface.invertMap({ col: map.col + c0, row: map.row + r0, cols: c1 - c0 + 1, rows: r1 - r0 + 1 });
        return;
      }
      // 23 § Compositor step 10: "a selection rectangle inverts its border cells".
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
          if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) continue;
          surface.invertMap({ col: map.col + x, row: map.row + y, cols: 1, rows: 1 });
        }
      }
      return;
    }
    case 'tiles':
    case 'line': {
      const cell = styleCell(surface, mark.style);
      const glyph = surface.glyphs.index(cell.glyph);
      for (const i of mark.tiles) {
        const at = cellOf(view, i, true);
        if (at === null) continue;
        if (cell.keepCursor && surface.isMapCursor(at.col, at.row)) continue;
        surface.put(at.col, at.row, glyph, cell.fg, cell.bg);
      }
      return;
    }
    case 'ghost': {
      const t = surface.theme;
      const okGlyph = surface.glyphs.index(mark.glyph ?? '▒');
      const badGlyph = surface.glyphs.index('x');
      const hingeGlyph = surface.glyphs.index('█');
      const fellGlyph = surface.glyphs.index('♣');
      for (const g of mark.tiles) {
        // A ghost's footprint is drawn where it lies in the view, whatever its tiles' level.
        const at = cellOf(view, g.tile, false);
        if (at === null) continue;
        // 14 § Placement: a tree the placement fells first shows as a tree on the ghost.
        surface.put(at.col, at.row, !g.ok ? badGlyph : g.fells ? fellGlyph : g.hinge !== undefined ? hingeGlyph : okGlyph, t.black, g.ok ? t.ghostOk : t.ghostBad);
      }
      return;
    }
    // The graphical map's own marks: the compositor draws the glyph cursor, and the glyph map has no hover outline or silhouette.
    case 'cursor':
    case 'hover':
    case 'focus':
      return;
  }
}

/** The cell of a tile in the map rectangle, or null outside it (or, with `level`, off the view's level). */
function cellOf(view: MarkCellsView, i: TileIndex, level: boolean): { col: number; row: number } | null {
  const { map, grid } = view;
  if (level && Math.floor(i / (grid.w * grid.h)) !== view.z) return null;
  const col = (i % grid.w) - view.camX;
  const row = (Math.floor(i / grid.w) % grid.h) - view.camY;
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return { col: map.col + col, row: map.row + row };
}
