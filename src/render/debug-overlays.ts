/**
 * The last overlays of `23-rendering.md` § Compositor step 8: `jobs` ("highlights target tiles of
 * claimed jobs and draws the worker's path") and the three debug overlays it names
 * (`connectivity`, `paths`, `chunks`). The overlay menu lists the overlays the compositor draws
 * (D-103), so the panel of `ui-screens/panels.md` § Overlays needs them (T-M7-08).
 *
 * The document names the debug overlays without saying what they draw; D-199 records the reading:
 * every one alters `bg` only (step 8: "Overlays alter `bg` or replace the glyph but never hide a
 * creature") through `blend(…, ZONE_TINT_ALPHA)`, with colours named from the palette table.
 *
 * The scene (`scene/scene.ts`) builds the frame's tile sets once, from the movers and the claimed
 * jobs, never per cell, and says which overlay a tile has; this module draws them.
 */

import type { Cell } from './cellbuffer';
import { ZONE_TINT_ALPHA } from './constants';
import { blend, type Palette, type Rgb } from './palette';

/** `23` § Compositor step 8: `jobs`; § Compositor step 8: "debug: `connectivity`, `paths`, `chunks`". The scene owns the ids. */
export { OVERLAY_CHUNKS, OVERLAY_CONNECTIVITY, OVERLAY_JOBS, OVERLAY_PATHS } from './scene/types';
/** The tile a job points at, and the connectivity overlay's movement class: the scene's. */
export { CONNECTIVITY_CLASS, jobTargetTile } from './scene/scene';

/** The palette rows each overlay tints with (D-199). */
export const DEBUG_OVERLAY_COLORS = Object.freeze({
  jobTarget: 'alert',
  jobPath: 'text_value',
  path: 'text_value',
  chunk: 'panel_border',
});

/**
 * The connectivity tint cycle: base-16 rows, so two labels that meet differ in colour (D-199).
 * Label 0 (no component: an impassable tile) is not tinted.
 */
export const CONNECTIVITY_COLORS: readonly string[] = [
  'blue', 'green', 'magenta', 'yellow', 'cyan', 'red', 'brown', 'white',
];

export class DebugOverlayLayers {
  private readonly jobTarget: Rgb;
  private readonly jobPath: Rgb;
  private readonly path: Rgb;
  private readonly chunk: Rgb;
  private readonly labelColors: readonly Rgb[];

  constructor(palette: Palette) {
    this.jobTarget = palette.color(DEBUG_OVERLAY_COLORS.jobTarget);
    this.jobPath = palette.color(DEBUG_OVERLAY_COLORS.jobPath);
    this.path = palette.color(DEBUG_OVERLAY_COLORS.path);
    this.chunk = palette.color(DEBUG_OVERLAY_COLORS.chunk);
    this.labelColors = CONNECTIVITY_COLORS.map((id) => palette.color(id));
  }

  /** `jobs`: a claimed job's target tile, or a tile of its worker's route. */
  jobCell(cell: Cell, role: 'target' | 'path'): Cell {
    return { ...cell, bg: blend(cell.bg, role === 'target' ? this.jobTarget : this.jobPath, ZONE_TINT_ALPHA) };
  }

  /** `paths` (debug): a tile of a mover's remaining route. */
  pathCell(cell: Cell): Cell {
    return { ...cell, bg: blend(cell.bg, this.path, ZONE_TINT_ALPHA) };
  }

  /** `connectivity` (debug): the walker label of the tile, as a colour from the cycle. */
  connectivityCell(cell: Cell, label: number): Cell {
    const tint = this.labelColors[(label - 1) % this.labelColors.length] as Rgb;
    return { ...cell, bg: blend(cell.bg, tint, ZONE_TINT_ALPHA) };
  }

  /** `chunks` (debug): a cell on a chunk's own edge, which draws the chunk grid. */
  chunkCell(cell: Cell): Cell {
    return { ...cell, bg: blend(cell.bg, this.chunk, ZONE_TINT_ALPHA) };
  }
}
