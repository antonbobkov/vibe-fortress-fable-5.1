/**
 * The terrain layer of the graphical map (23 § Graphical mode › The cut, Terrain pictures).
 *
 * For each tile the cut shows, in the static pass: a block's top (its natural top, or the cut when
 * it lies on the view's level under something that is not open air) and the faces the cut shows;
 * an undiscovered block plain in `undiscovered`; a floor by its finish and surface (grass, cave moss,
 * mud, snow, ash; the outdoor surface varied as the glyph map varies it; a glass floor at half
 * opacity); a ramp rising toward its wall; stairs; the ground under a plant or a boulder, and the
 * boulder; and, where an open column runs below the lowest level drawn, the sky outdoors. Blocks
 * are occluders. Every picture is tinted by its material's colour and dimmed by the tile's
 * lighting steps.
 */

import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { GLYPH_FLOWER } from '../../glyphs';
import type { Palette, Rgb } from '../../palette';
import type { SceneTerrain } from '../../scene/types';
import { SceneTerrainFlag } from '../../scene/types';
import { CUT_COLOR, CUT_TINT, mix } from '../../sprites/raster';
import { CUT_BLOCK, CUT_SECTION, CUT_SEEN, CUT_TOP, CUT_U_FACE, CUT_UNDISCOVERED, CUT_V_FACE } from '../cut';
import { viewDelta } from '../projection';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';

/** The world step toward a ramp's high side. */
const RAMP_STEP: Readonly<Record<string, readonly [number, number]>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** The colours the layer uses, read once per palette. */
interface Colors {
  readonly undiscovered: Rgb;
  readonly skyDay: Rgb;
  readonly skyNight: Rgb;
  readonly grass: Rgb;
  readonly grassDry: Rgb;
  readonly moss: Rgb;
  readonly mud: Rgb;
  readonly snow: Rgb;
  readonly ash: Rgb;
}

const colorsOf = new WeakMap<Palette, Colors>();
function colors(palette: Palette): Colors {
  let c = colorsOf.get(palette);
  if (c === undefined) {
    c = {
      undiscovered: palette.color('undiscovered'),
      skyDay: palette.color('sky_day'),
      skyNight: palette.color('sky_night'),
      grass: palette.color('grass_green'),
      grassDry: palette.color('grass_dry'),
      moss: palette.color('moss_teal'),
      mud: palette.color('mud_brown'),
      snow: palette.color('snow_white'),
      ash: palette.color('ash_gray'),
    };
    colorsOf.set(palette, c);
  }
  return c;
}

/** Materials of natural rock (`stone`, `obsidian`), whose bare outdoor floors take the biome's lichen and moss. */
const rockOf = new WeakMap<Registry, Uint8Array>();
function rock(registry: Registry): Uint8Array {
  let r = rockOf.get(registry);
  if (r === undefined) {
    const materials = registry.table<{ id: string; class?: string }>('materials');
    r = new Uint8Array(materials.ids().length + 1);
    for (const id of materials.ids()) {
      const cls = materials.byId(id)?.class;
      if (cls === 'stone' || cls === 'obsidian') r[materials.index(id)] = 1;
    }
    rockOf.set(registry, r);
  }
  return r;
}

/** The texture variant of a tile, from its surface hash (other bits than the glyph map's). */
const variantOf = (t: SceneTerrain): number => t.variant >>> 9;

export function drawTerrain(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'static') return;
  if ((tile.mask & CUT_BLOCK) !== 0) {
    block(ctx, tile);
    return;
  }
  if ((tile.mask & CUT_SEEN) === 0) return;
  const map = ctx.readers.map;
  const t = ctx.scene.terrainAt(map, tile.i);
  switch (t.kind) {
    case TileKind.Open:
      sky(ctx, tile);
      return;
    case TileKind.Floor:
      floor(ctx, tile, t, (t.flags & SceneTerrainFlag.Glass) !== 0 ? 0.5 : 1);
      return;
    case TileKind.Ramp: {
      const [dx, dy] = RAMP_STEP[t.ramp ?? 'w'] ?? [-1, 0];
      const { du, dv } = viewDelta(dx, dy, ctx.turn);
      const anim = du > 0 ? 'pu' : du < 0 ? 'mu' : dv > 0 ? 'pv' : 'mv';
      ctx.sprite(tile, 'tile:ramp/rough', tile.sx, tile.sy, { anim, tint: surfaceColor(ctx, tile, t).color });
      return;
    }
    case TileKind.StairsUp:
    case TileKind.StairsDown:
    case TileKind.StairsUpDown: {
      const key = t.kind === TileKind.StairsUp ? 'tile:stair/up' : t.kind === TileKind.StairsDown ? 'tile:stair/down' : 'tile:stair/updown';
      ctx.sprite(tile, key, tile.sx, tile.sy, { tint: ctx.materialColor(t.material) });
      return;
    }
    case TileKind.Tree:
    case TileKind.Sapling:
    case TileKind.Shrub:
      ground(ctx, tile, t);
      return;
    case TileKind.Boulder:
      ground(ctx, tile, t);
      ctx.sprite(tile, 'tile:boulder/rough', tile.sx, tile.sy, { tint: ctx.materialColor(t.material) });
      return;
    case TileKind.Wall:
    case TileKind.Fortification:
      // Blocks: drawn above, by the cut's block bits.
      return;
  }
}

/** A block: the faces the cut shows and its top, natural or cut; an undiscovered one plain. */
function block(ctx: LayerContext, tile: LayerTile): void {
  const m = tile.mask;
  ctx.occluding(true);
  let key = 'tile:undiscovered/rough';
  let tint = colors(ctx.palette).undiscovered;
  let variant = 0;
  let section = false;
  if ((m & CUT_UNDISCOVERED) === 0) {
    const t = ctx.scene.terrainAt(ctx.readers.map, tile.i);
    tint = ctx.materialColor(t.material);
    key = t.kind === TileKind.Fortification ? 'tile:fortification/rough' : `tile:wall/${t.finish}`;
    variant = variantOf(t);
    section = (m & CUT_SECTION) !== 0;
  }
  if ((m & CUT_TOP) !== 0) {
    if (section) ctx.sprite(tile, 'tile:cut/section', tile.sx, tile.sy, { tint: mix(CUT_COLOR, tint, CUT_TINT) });
    else ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'top', variant, tint });
  }
  if ((m & CUT_U_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'u', variant, tint });
  if ((m & CUT_V_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'v', variant, tint });
  ctx.occluding(false);
}

/** An open tile on the lowest level drawn: below it the column goes on, so it shows the sky outdoors (the abyss is the background). */
function sky(ctx: LayerContext, tile: LayerTile): void {
  if (tile.z !== ctx.fromZ || !ctx.readers.map.isOutdoor(tile.i)) return;
  const c = colors(ctx.palette);
  const color = ctx.scene.daylight ? c.skyDay : c.skyNight;
  ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: 32, h: 24, color, alpha: 1, fill: true });
}

/** A floor surface's picture and colour: the worked finishes, else grass, moss, mud, snow, ash or bare ground. */
interface Surface {
  readonly key: string;
  readonly color: Rgb;
  /** A flower in the grass, in its colour, or null. */
  readonly flower: Rgb | null;
}

function surfaceColor(ctx: LayerContext, tile: LayerTile, t: SceneTerrain): Surface {
  const material = ctx.materialColor(t.material);
  if (t.finish === 'constructed') return { key: 'tile:floor/constructed', color: material, flower: null };
  if (t.finish === 'engraved') return { key: 'tile:floor/engraved', color: material, flower: null };
  if (t.finish === 'smoothed') return { key: 'tile:floor/smoothed', color: material, flower: null };
  const c = colors(ctx.palette);
  const f = t.flags;
  const prefer = (key: string, color: Rgb): Surface => ({ key: ctx.hasArt(key) ? key : 'tile:floor/rough', color, flower: null });
  // The glyph map's precedence: ash over snow over mud over grass.
  if ((f & SceneTerrainFlag.Ash) !== 0) return prefer('tile:floor/ash', c.ash);
  if ((f & SceneTerrainFlag.Snow) !== 0) return prefer('tile:floor/snow', c.snow);
  if ((f & SceneTerrainFlag.Mud) !== 0) return prefer('tile:floor/mud', c.mud);
  const outdoor = (f & SceneTerrainFlag.Outdoor) !== 0;
  if ((f & SceneTerrainFlag.Moss) !== 0) return { key: ctx.hasArt('tile:floor/moss') ? 'tile:floor/moss' : 'tile:floor/grass', color: c.moss, flower: null };
  if ((f & SceneTerrainFlag.Grass) !== 0) {
    const base = (f & SceneTerrainFlag.Dry) !== 0 ? c.grassDry : c.grass;
    if (!outdoor) return { key: 'tile:floor/grass', color: base, flower: null };
    const look = ctx.surface.grass(base, tile.x, tile.y, t.variant);
    if (look.glyph === GLYPH_FLOWER) return { key: 'tile:floor/grass', color: base, flower: look.fg };
    return { key: 'tile:floor/grass', color: look.fg, flower: null };
  }
  if (outdoor) return { key: 'tile:floor/rough', color: ctx.surface.bareFloor(material, rock(ctx.registry)[t.material] === 1, tile.x, tile.y, t.variant).fg, flower: null };
  return { key: 'tile:floor/rough', color: material, flower: null };
}

function floor(ctx: LayerContext, tile: LayerTile, t: SceneTerrain, alpha: number): void {
  const s = surfaceColor(ctx, tile, t);
  ctx.sprite(tile, s.key, tile.sx, tile.sy, { variant: variantOf(t), tint: s.color, alpha });
  if (s.flower !== null) ctx.sprite(tile, 'tile:flowers/small', tile.sx, tile.sy, { variant: t.variant >>> 20, tint: s.flower, alpha });
}

/** The ground under a plant or a boulder: its grass, else the floor of the rock or soil below it. */
function ground(ctx: LayerContext, tile: LayerTile, t: SceneTerrain): void {
  const map = ctx.readers.map;
  let material = t.material;
  if (tile.z > 0) {
    const below = map.index(tile.x, tile.y, tile.z - 1);
    if (map.kindAt(below) !== TileKind.Open) material = map.materialAt(below);
  }
  floor(ctx, tile, { ...t, material, finish: 'rough' }, 1);
}
