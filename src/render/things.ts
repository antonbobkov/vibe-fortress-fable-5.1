/**
 * The compositor's layers for things (T-M2-10): `02-systems/23-rendering.md` § Compositor step 4
 * (buildings), step 5 (items) and the step 8 overlays `zones` and `stockpile usage`, following
 * `algorithms/compositor.md` (`buildingOver`, `itemOver`, `overlays`) and the rows of
 * `03-content/glyphs-and-colors.md` § Items, § Buildings, § Workshop patterns, § Designation and
 * zone tints.
 *
 * ```
 * buildingOver(c, i): b = buildingAt.get(i); if not b: return c; glyph = pattern? pattern[tileOffset]
 *   : stateGlyph(b); fg = planned ? text_dim : colorOf(b); bg = c.bg (hearth: pulse)
 * itemOver(c, i): items = spatial.at(i).items (excluding those inside containers on the tile);
 *   top = corpses first, then max value; { glyphOf(top), colorOf(top), items.length > 1 ? tint(c.bg) : c.bg }
 *   colorOf(top) = refuse override, else the row's named fg, else (fg `material`) the material's colour
 * ```
 *
 * What lies on a tile (which building, its role and state, which item is on top) is the scene's
 * decision (`scene/scene.ts`); this module draws a scene record as a glyph and two colours. A built
 * construction is terrain (step 2 draws it); only a planned one is drawn here. The hearth's `bg`
 * pulses between `black` and `#3A1A00` on the 1000 ms animation clock (T-M3-08, D-078, D-103).
 */

/** `glyphs-and-colors.md` § Buildings: the hearth's pulse colour. */
export const HEARTH_PULSE_HEX = '#3A1A00';
/** 14 § Carry the hearth: the background of the tile a pan of embers is carried on. */
export const EMBER_GLOW_HEX = '#A04000';

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { Cell } from './cellbuffer';
import { SceneLayers } from './scene/scene';
import type { SceneBuilding, SceneItem } from './scene/types';
import { TOMB_TINT_MIN_LUMA, ZONE_SELECTED_ALPHA_FACTOR, ZONE_TINT_ALPHA, ZONE_TINT_MIN_LUMA } from './constants';
import { blend, blendWithFloor, brighten, parseHex, type Palette, type Rgb } from './palette';

interface BuildingRowLike {
  readonly id: string;
  readonly category: string;
  readonly glyph?: string;
  readonly pattern?: string;
  readonly tags: readonly string[];
  readonly magmaVariantOf?: string;
}

interface PatternRow {
  readonly id: string;
  readonly rows: readonly string[];
}

interface ItemRowLike {
  readonly id: string;
  readonly glyph?: string;
  readonly fg?: string;
  readonly category: string;
}

interface MaterialRowLike {
  readonly id: string;
  readonly color: string;
}

/** `glyphs-and-colors.md` § Designation and zone tints: the palette id of each zone type. */
export const ZONE_TINTS: Readonly<Record<string, string>> = Object.freeze({
  stockpile: 'zone_stockpile',
  farm_plot: 'zone_farm',
  pasture: 'zone_pasture',
  bedroom: 'zone_bedroom',
  dining_hall: 'zone_dining',
  hearth_hall: 'zone_hearth',
  hospital: 'zone_hospital',
  barracks: 'zone_barracks',
  archery_range: 'zone_range',
  meeting_area: 'zone_meeting',
  tomb: 'zone_tomb',
  dump: 'zone_dump',
  fishing: 'zone_fishing',
  gather: 'zone_gather',
  sanctum: 'zone_sanctum',
  compost: 'zone_compost',
});

/**
 * The glyph of a footprint tile in a pattern drawn "north at top" and turned by `orientation`
 * quarter turns clockwise: `(dx, dy)` is the tile's offset in the turned footprint.
 */
export function patternCell(rows: readonly string[], orientation: number, dx: number, dy: number): string {
  const h = rows.length;
  const w = Array.from(rows[0] ?? '').length;
  const turns = ((orientation % 4) + 4) % 4;
  let x = dx;
  let y = dy;
  if (turns === 1) {
    x = dy;
    y = h - 1 - dx;
  } else if (turns === 2) {
    x = w - 1 - dx;
    y = h - 1 - dy;
  } else if (turns === 3) {
    x = w - 1 - dy;
    y = dx;
  }
  return Array.from(rows[y] ?? '')[x] ?? ' ';
}

// Step 5's rule of the top item is the scene's (23 § Compositor step 5); re-exported for its callers.
export { topItem, type ItemCandidate } from './scene/scene';

export class ThingLayers {
  /** The 1000 ms animation phase (0 or 1), set by the compositor each frame. */
  pulse = 0;
  private readonly glyphOf: (ch: string) => number;
  private readonly palette: Palette;
  private readonly scene: SceneLayers;
  private readonly buildingRows = new Map<string, BuildingRowLike>();
  private readonly patterns = new Map<string, readonly string[]>();
  private readonly itemRows: (ItemRowLike | undefined)[] = [];
  /** Each items row's own colour, where its `fg` names one; `undefined` for a `material` row. */
  private readonly itemColors: (Rgb | undefined)[] = [];
  private readonly materialColors: Rgb[] = [];
  private readonly colors: Readonly<Record<string, Rgb>>;
  private readonly zoneTints = new Map<string, Rgb>();

  /** `scene` is the compositor's; a caller that draws one building on its own readers may leave it out. */
  constructor(registry: Registry, palette: Palette, glyphOf: (ch: string) => number, scene?: SceneLayers) {
    this.glyphOf = glyphOf;
    this.palette = palette;
    this.scene = scene ?? new SceneLayers(registry);
    const buildings = registry.table<BuildingRowLike>('buildings');
    for (const id of buildings.ids()) this.buildingRows.set(id, buildings.byId(id) as BuildingRowLike);
    const patterns = registry.table<PatternRow>('patterns');
    for (const id of patterns.ids()) this.patterns.set(id, (patterns.byId(id) as PatternRow).rows);
    const items = registry.table<ItemRowLike>('items');
    for (const id of items.ids()) {
      const row = items.byId(id) as ItemRowLike;
      this.itemRows[items.index(id)] = row;
      if (row.fg !== undefined && row.fg !== 'material' && palette.has(row.fg)) this.itemColors[items.index(id)] = palette.color(row.fg);
    }
    const materials = registry.table<MaterialRowLike>('materials');
    for (const id of materials.ids()) {
      const row = materials.byId(id) as MaterialRowLike;
      this.materialColors[materials.index(id)] = palette.has(row.color) ? palette.color(row.color) : palette.color('gray');
    }
    const c = (id: string): Rgb => palette.color(id);
    this.colors = {
      dim: c('text_dim'),
      locked: c('red'),
      trap: c('trap_gray'),
      lever: c('lever_gray'),
      hearth: c('hearth_orange'),
      wood: c('brown'),
      black: c('black'),
      well: c('well_blue'),
      magma: c('magma_2'),
      corpse: c('corpse_red'),
      bone: c('bone_white'),
      rot: c('rot_green'),
      gray: c('gray'),
      artifact: c('artifact_gold'),
      good: c('green'),
      half: c('yellow'),
      full: c('red'),
    };
    for (const [type, id] of Object.entries(ZONE_TINTS)) this.zoneTints.set(type, c(id));
  }

  private material(m: number): Rgb {
    return this.materialColors[m] ?? (this.colors['gray'] as Rgb);
  }

  // ---------- step 4 ----------

  /** Step 4 on given readers: the scene's building on the tile, drawn over `cell`. */
  buildingOver(cell: Cell, i: TileIndex, readers: ReaderSet): Cell {
    const b = this.scene.buildingIn(readers, i);
    return b === null ? cell : this.buildingCell(cell, b);
  }

  /** A scene building as a glyph: its pattern cell or its row glyph by state, planned dimmed, a wreck a level darker. */
  buildingCell(cell: Cell, b: SceneBuilding): Cell {
    const row = this.buildingRows.get(b.typeId);
    if (row === undefined) return cell;
    const planned = b.stage === 'planned' || b.stage === 'constructing';
    const ruined = b.stage === 'wreck';
    const col = this.colors;
    let glyph = row.glyph ?? '?';
    let fg = this.material(b.material);
    // 10 § The harvest evening: its fire is drawn as a hearth's.
    switch (row.tags.includes('bonfire') ? 'hearth' : b.role) {
      case 'pattern':
        glyph = patternCell(this.patterns.get(row.pattern ?? '') ?? [], b.orientation, b.dx, b.dy);
        if (b.magma) fg = col['magma'] as Rgb;
        if (b.state !== null && !planned && !ruined) return this.pyreCell(cell, b, glyph, fg);
        break;
      case 'door':
        glyph = b.state === 'open' ? '/' : '+';
        if (b.locked) fg = col['locked'] as Rgb;
        break;
      case 'lever':
        glyph = b.state === 'on' ? '\\' : '/';
        fg = col['lever'] as Rgb;
        break;
      case 'plate':
        fg = col['lever'] as Rgb;
        break;
      case 'bridge':
        glyph = b.state === 'raised' ? '▓' : '═';
        break;
      case 'trap':
        glyph = '^';
        // A ruin's old trap that no one owns (19 § Trap targeting) shows red while it is armed.
        fg = (b.danger ? col['locked'] : col['trap']) as Rgb;
        break;
      case 'hearth':
        fg = col['hearth'] as Rgb;
        if (!planned && !ruined) return { glyph: this.glyphOf(glyph), fg, bg: this.pulse === 1 ? parseHex(HEARTH_PULSE_HEX) : (col['black'] as Rgb) };
        break;
      case 'well':
        fg = col['well'] as Rgb;
        break;
      case 'floodgate':
      case 'cage':
      case 'plain':
        break;
    }
    if (planned) fg = col['dim'] as Rgb;
    else if (ruined) fg = this.palette.dim(fg, 1);
    return { glyph: this.glyphOf(glyph), fg, bg: cell.bg };
  }

  /** A pyre with something on it (14 § The pyre): its stones at the corners, and in the middle the dead on their wood, the fire, or the ash. */
  private pyreCell(cell: Cell, b: SceneBuilding, stone: string, fg: Rgb): Cell {
    const col = this.colors;
    const middle = b.dx === 1 && b.dy === 1;
    const corner = b.dx !== 1 && b.dy !== 1;
    const bg = b.state === 'burning' ? (this.pulse === 1 ? parseHex(HEARTH_PULSE_HEX) : (col['black'] as Rgb)) : cell.bg;
    if (corner) return { glyph: this.glyphOf(stone), fg, bg };
    if (b.state === 'burning') return { glyph: this.glyphOf('▲'), fg: col[middle ? 'half' : 'hearth'] as Rgb, bg };
    if (b.state === 'burnt') return { glyph: this.glyphOf(middle ? '%' : '░'), fg: col[middle ? 'bone' : 'gray'] as Rgb, bg };
    return { glyph: this.glyphOf(middle ? '%' : '≡'), fg: col[middle ? 'corpse' : 'wood'] as Rgb, bg };
  }

  // ---------- step 5 ----------

  /**
   * A scene item as a glyph: its row's glyph; a row that names a colour draws in it (soap, a rune, a
   * keg, a meal), a `material` row in its material's; refuse in its own colour; more than one item
   * blends `gray` into the background; an artifact in `artifact_gold`. A packed charge is drawn by the compositor over this.
   */
  itemCell(cell: Cell, it: SceneItem): Cell {
    if (it.entity === null) return cell;
    const row = this.itemRows[it.type];
    let fg = this.itemColors[it.type] ?? this.material(it.material);
    if (it.refuse === 'corpse' || it.refuse === 'part') fg = this.colors['corpse'] as Rgb;
    else if (it.refuse === 'skeleton') fg = this.colors['bone'] as Rgb;
    else if (it.refuse === 'rotten') fg = this.colors['rot'] as Rgb;
    if (it.art === true) fg = this.colors['artifact'] as Rgb;
    const bg = it.more ? blend(cell.bg, this.colors['gray'] as Rgb, ZONE_TINT_ALPHA) : cell.bg;
    return { glyph: this.glyphOf(Array.from(row?.glyph ?? '?')[0] ?? '?'), fg, bg };
  }

  // ---------- step 8 ----------

  /** `zones`: "`bg` tinted by zone type at low alpha"; the selected zone at twice the alpha. */
  zoneCell(cell: Cell, zone: { readonly type: string; readonly selected: boolean }): Cell {
    const tint = this.zoneTints.get(zone.type);
    if (tint === undefined) return cell;
    // A tomb is lifted less, so the grey stone in it reads light on dark.
    const floor = zone.type === 'tomb' ? TOMB_TINT_MIN_LUMA : ZONE_TINT_MIN_LUMA;
    const plain = blendWithFloor(cell.bg, tint, ZONE_TINT_ALPHA, floor);
    if (!zone.selected) return { glyph: cell.glyph, fg: cell.fg, bg: plain };
    // The selected zone: twice the alpha, with the same floor; where the floor made it the same as an unselected zone, a quarter brighter.
    const strong = blendWithFloor(cell.bg, tint, Math.min(1, ZONE_TINT_ALPHA * ZONE_SELECTED_ALPHA_FACTOR), floor);
    return { glyph: cell.glyph, fg: cell.fg, bg: strong === plain ? brighten(plain, 1 + ZONE_TINT_ALPHA) : strong };
  }

  /** `stockpile usage`: the fullness ramp, green under half full, yellow up to full, red when full (D-078). */
  usageCell(cell: Cell, band: 'good' | 'half' | 'full'): Cell {
    return { glyph: cell.glyph, fg: cell.fg, bg: blend(cell.bg, this.colors[band] as Rgb, ZONE_TINT_ALPHA) };
  }
}
