/**
 * The terrain layer of the graphical map (23 § Graphical mode › The cut, Terrain pictures).
 *
 * For each tile the cut shows, in the static pass: a block's top (its natural top, or the cut when
 * it lies on the view's level under something that is not open air) and the faces the cut shows;
 * an undiscovered block plain in `undiscovered`, but as the cut in the material of a discovered
 * block straight above it on the view's level; a floor by its finish and surface (grass, cave moss,
 * mud, snow, ash; the outdoor surface varied as the glyph map varies it, but outdoor grass in its
 * smooth tone, `SurfaceVariety.grassTone`, leaning toward its season's colour
 * (`SurfaceVariety.grassInSeason`), darkened where mud lies on it, with a flat pool of rain
 * water (`tile:floor/puddles`: flat, darker than its ground, with a glint) on one tile in `ISO_PUDDLE_ONE_IN`,
 * and on one mud tile in `ISO_MUD_PUDDLE_ONE_IN`; snow feathered at its edge, {@link snowSides}, and its coming and
 * going staggered tile by tile (`snow-stagger.ts`); a glass floor at
 * half opacity); a ramp rising toward its wall, outdoors grassed as its grassy neighbours
 * ({@link rampGrass}); stairs; the ground under a plant or a boulder, and the
 * boulder; the top of a barrow's mound nobody has opened, as the ground on it ({@link moundTop}); a web over the terrain of a tile that has one; and, where an open column runs below the
 * lowest level drawn, the sky outdoors. Floors, the ground and the sky lie flat (`flat`); every other
 * picture stands. Every picture but the web is tinted by
 * its material's colour, and every one is dimmed by the tile's lighting steps. The cut leans
 * `CUT_TINT` toward its material class's tone, so the soils of a hill cut as one plane; an ore or
 * gem vein's leans `CUT_TINT_VEIN` toward its own colour, with its hatching drawn over it in the
 * material's colour lightened (`CUT_VEIN_LIGHT`), so a vein reads at a glance. A plant or a boulder
 * on a meadow (two of its four sides grass) stands on the meadow's grass, with a small patch of the
 * bare ground at its foot (`tile:floor/foot`), not on a bare diamond. A floor or a plant's ground
 * whose near neighbour (+u or +v on the screen) on its level is open air over ground a level or more
 * down draws the lip, a pale line along that edge ({@link lip}), so a drop reads as a drop.
 *
 * A picture of a material is refined by it (23 § Graphical mode › The sprite atlas): the layer draws
 * `<key>/<material id>`, else `<key>/<material class>`, else `<key>`, the first with art of its own
 * (`refinedTileKeys`). The choice is made once per atlas, base key and material and kept.
 */

import { MOCK } from '../../mock-looks';
import { FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, TileFlag, TileKind } from '@core/map3d';
import { ISO_FIRE_LIGHT_ADD, ISO_FIRE_LIGHT_COLOR, ISO_LEVEL_PX, ISO_LIP_ALPHA, ISO_LIP_COLOR, ISO_PLANT_GRASS_SIDES, ISO_PUDDLE_ONE_IN, ISO_TILE_H, ISO_TILE_W, ISO_WET_GRASS_DARK } from '../../constants';
import type { Registry } from '@core/registry';
import { PaletteMemo, type Palette, type Rgb } from '../../palette';
import type { Mutable } from '../../scene/scene';
import type { SceneFinish, SceneTerrain } from '../../scene/types';
import { SceneTerrainFlag } from '../../scene/types';
import type { SpriteAtlas } from '../../sprites/atlas';
import { CUT_VEIN_CLASSES, refinedTileKeys, SNOW_SIDE, snowMaskAnim } from '../../sprites/art/tiles';
import { shownTerrain, shownTileFlags } from '../snow-stagger';
import { ISO_MUD_PUDDLE_ONE_IN, ISO_PUDDLE_ALPHA, ISO_PUDDLE_GLINT_LIGHT, ISO_PUDDLE_WATER_MIX } from '../../constants';
import { CUT_COLOR, CUT_TINT, CUT_TINT_VEIN, CUT_VEIN_LIGHT, mix } from '../../sprites/raster';
import { blockAbove, CUT_BLOCK, CUT_SECTION, CUT_SEEN, CUT_TOP, CUT_U_FACE, CUT_UNDER_SEEN, CUT_UNDISCOVERED, CUT_V_FACE } from '../cut';
import { registerDirtyRule } from '../layer-cache';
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
  /** A pool of rain water: the water ramp's shallowest colour, the brook's. */
  readonly puddle: Rgb;
  /** A pool's glint: that colour lightened `ISO_PUDDLE_GLINT_LIGHT` toward white. */
  readonly puddleGlint: Rgb;
  readonly snow: Rgb;
  readonly ash: Rgb;
}

const colorsOf = new PaletteMemo<Colors>();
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
      puddle: palette.color('water_1'),
      puddleGlint: mix(palette.color('water_1'), 0xffffff, ISO_PUDDLE_GLINT_LIGHT),
      snow: palette.color('snow_white'),
      ash: palette.color('ash_gray'),
    };
    colorsOf.set(palette, c);
  }
  return c;
}

/** Materials of natural rock (`stone`, `obsidian`), whose bare outdoor floors take the biome's lichen and moss. */
const rockOf = new WeakMap<Registry, Uint8Array>();
/** The `sand` material's index (-1 with none): its bare floors lie in one tone (23 § Outdoor surface). */
const sandIndexOf = new WeakMap<Registry, number>();
function sandOf(registry: Registry): number {
  let i = sandIndexOf.get(registry);
  if (i === undefined) {
    const materials = registry.table('materials');
    i = materials.has('sand') ? materials.index('sand') : -1;
    sandIndexOf.set(registry, i);
  }
  return i;
}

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

/** The block picture of each finish of a wall. */
const WALL_KEY: Readonly<Record<SceneFinish, string>> = {
  rough: 'tile:wall/rough',
  smoothed: 'tile:wall/smoothed',
  engraved: 'tile:wall/engraved',
  constructed: 'tile:wall/constructed',
};

/** Each material's id and class by registry index (index 0, no material: null), and the keys chosen by atlas. */
interface MaterialNames {
  readonly ids: readonly (string | null)[];
  readonly classes: readonly (string | null)[];
  /** Atlas -> base key -> the refined key chosen for each material index. */
  readonly picks: WeakMap<SpriteAtlas, Map<string, (string | undefined)[]>>;
}

const namesOf = new WeakMap<Registry, MaterialNames>();
function names(registry: Registry): MaterialNames {
  let n = namesOf.get(registry);
  if (n === undefined) {
    const materials = registry.table<{ id: string; class?: string }>('materials');
    const ids: (string | null)[] = [null];
    const classes: (string | null)[] = [null];
    for (const id of materials.ids()) {
      const i = materials.index(id);
      ids[i] = id;
      classes[i] = materials.byId(id)?.class ?? null;
    }
    n = { ids, classes, picks: new WeakMap() };
    namesOf.set(registry, n);
  }
  return n;
}

/** Whether a material is a vein the player digs for: its class is one of `CUT_VEIN_CLASSES`. */
function isVein(registry: Registry, material: number): boolean {
  const cls = names(registry).classes[material] ?? null;
  return cls !== null && CUT_VEIN_CLASSES.includes(cls);
}

/**
 * The cut's colour of each material, by registry index: `CUT_TINT` of the way from `CUT_COLOR`
 * toward its class's tone (the mean of the colours of the class's materials), so neighbouring
 * materials of a class (loam, peat and silt) cut as one plane; a vein's `CUT_TINT_VEIN` toward its
 * own colour. Kept per palette (the renderer's material colours are the palette's).
 */
const cutTintsOf = new PaletteMemo<Rgb[]>();
function cutTint(ctx: LayerContext, material: number, vein: boolean): Rgb {
  let tints = cutTintsOf.get(ctx.palette);
  if (tints === undefined) {
    const n = names(ctx.registry);
    const sums = new Map<string, [number, number, number, number]>();
    for (let i = 1; i < n.ids.length; i += 1) {
      const cls = n.classes[i] ?? null;
      if (cls === null) continue;
      const c = ctx.materialColor(i);
      const s = sums.get(cls) ?? [0, 0, 0, 0];
      s[0] += (c >> 16) & 255;
      s[1] += (c >> 8) & 255;
      s[2] += c & 255;
      s[3] += 1;
      sums.set(cls, s);
    }
    const tone = new Map<string, Rgb>();
    for (const [cls, [r, g, b, k]] of sums) tone.set(cls, (Math.round(r / k) << 16) | (Math.round(g / k) << 8) | Math.round(b / k));
    tints = [];
    for (let i = 0; i < n.ids.length; i += 1) {
      const cls = n.classes[i] ?? null;
      const own = ctx.materialColor(i);
      tints[i] = mix(CUT_COLOR, cls === null ? own : (tone.get(cls) ?? own), CUT_TINT);
    }
    cutTintsOf.set(ctx.palette, tints);
  }
  return vein ? mix(CUT_COLOR, ctx.materialColor(material), CUT_TINT_VEIN) : (tints[material] ?? mix(CUT_COLOR, ctx.materialColor(material), CUT_TINT));
}

/** The picture of `key` for a material: its id's, else its class's, else `key` itself; chosen once and kept. */
function refinedKey(ctx: LayerContext, key: string, material: number): string {
  const n = names(ctx.registry);
  let byKey = n.picks.get(ctx.atlas);
  if (byKey === undefined) {
    byKey = new Map();
    n.picks.set(ctx.atlas, byKey);
  }
  let row = byKey.get(key);
  if (row === undefined) {
    row = [];
    byKey.set(key, row);
  }
  let k = row[material];
  if (k === undefined) {
    k = key;
    for (const c of refinedTileKeys(key, n.ids[material] ?? null, n.classes[material] ?? null)) {
      if (ctx.hasArt(c)) {
        k = c;
        break;
      }
    }
    row[material] = k;
  }
  return k;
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
  const t = shownTerrain(ctx.scene, map, tile.i, ctx.readers.calendar.tick, ctx.scene.terrainAt(map, tile.i));
  terrain(ctx, tile, t);
  lip(ctx, tile, t.kind);
  // A web is strung over the tile's terrain, in its own colour.
  if ((t.flags & SceneTerrainFlag.Web) !== 0) ctx.sprite(tile, 'fx:web', tile.sx, tile.sy);
}

/** The kinds whose ground lies flat on the tile: a floor, and the ground under a plant or a boulder. */
function groundKind(kind: TileKind): boolean {
  return kind === TileKind.Floor || kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub || kind === TileKind.Boulder;
}

/** The world steps of the view's +u and +v under a turn. */
const NEAR: readonly (readonly [number, number])[][] = [0, 1, 2, 3].map((turn) =>
  ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dx, dy]) => {
    const d = viewDelta(dx, dy, turn as 0 | 1 | 2 | 3);
    return d.du + d.dv === 1;
  }).sort(([ax, ay], [bx, by]) => viewDelta(bx, by, turn as 0 | 1 | 2 | 3).du - viewDelta(ax, ay, turn as 0 | 1 | 2 | 3).du));

/**
 * The lip (23 § Graphical mode › The cut): where a tile's ground meets, across its near +u or +v
 * edge, a discovered open tile on its level over a discovered tile that is not a block (a floor a
 * level down, water, more open air), a pale line `ISO_LIP_COLOR` along that edge a pixel inside it,
 * dimmed by the tile's light, so the ground's edge reads as a drop and not as a hedge. It lies flat with its ground; on a mound's
 * top (`flat` false) it stands with it.
 */
function lip(ctx: LayerContext, tile: LayerTile, kind: TileKind, flat = true): void {
  if (!groundKind(kind) || tile.z < 1) return;
  const map = ctx.readers.map;
  const near = NEAR[ctx.turn] as readonly (readonly [number, number])[];
  let color: Rgb | null = null;
  for (let k = 0; k < near.length; k += 1) {
    const [dx, dy] = near[k] as readonly [number, number];
    const x = tile.x + dx;
    const y = tile.y + dy;
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
    const n = map.index(x, y, tile.z);
    const under = map.index(x, y, tile.z - 1);
    if (map.kindAt(n) !== TileKind.Open || (map.flagsAt(n) & TileFlag.Discovered) === 0 || (map.flagsAt(under) & TileFlag.Discovered) === 0) continue;
    const below = map.kindAt(under);
    if (below === TileKind.Wall || below === TileKind.Fortification) continue;
    color ??= ctx.palette.dim(ISO_LIP_COLOR, tile.steps);
    ctx.flat(flat);
    // The near +u edge is the diamond's lower right, the +v edge its lower left.
    if (k === 0) ctx.push({ kind: 'line', x0: tile.sx, y0: tile.sy + ISO_TILE_H / 2 - 1, x1: tile.sx + ISO_TILE_W / 2 - 1, y1: tile.sy, color, alpha: ISO_LIP_ALPHA, dash: 0 });
    else ctx.push({ kind: 'line', x0: tile.sx - ISO_TILE_W / 2 + 1, y0: tile.sy, x1: tile.sx, y1: tile.sy + ISO_TILE_H / 2 - 1, color, alpha: ISO_LIP_ALPHA, dash: 0 });
    ctx.flat(false);
  }
}

/** The terrain of a tile the cut shows that is not a block. */
function terrain(ctx: LayerContext, tile: LayerTile, t: SceneTerrain): void {
  switch (t.kind) {
    case TileKind.Open:
      sky(ctx, tile);
      return;
    case TileKind.Floor:
      ctx.flat(true);
      if ((t.flags & SceneTerrainFlag.Glass) !== 0) floor(ctx, tile, t, 0.5);
      else feathered(ctx, tile, t);
      ctx.flat(false);
      return;
    case TileKind.Ramp: {
      const [dx, dy] = RAMP_STEP[t.ramp ?? 'w'] ?? [-1, 0];
      const { du, dv } = viewDelta(dx, dy, ctx.turn);
      const anim = du > 0 ? 'pu' : du < 0 ? 'mu' : dv > 0 ? 'pv' : 'mv';
      // T-1220: an outdoor ramp takes its grassy neighbours' grass, so a hill's rim is a green bank.
      const grass = rampGrass(ctx, tile.x, tile.y, tile.z, t);
      const r = grass === 0 ? t : { ...t, flags: t.flags | grass };
      const s = surfaceColor(ctx, tile, r);
      ctx.sprite(tile, rampKey(ctx, r, s), tile.sx, tile.sy, { anim, tint: s.color });
      return;
    }
    case TileKind.StairsUp:
    case TileKind.StairsDown:
    case TileKind.StairsUpDown: {
      const key = t.kind === TileKind.StairsUp ? 'tile:stair/up' : t.kind === TileKind.StairsDown ? 'tile:stair/down' : 'tile:stair/updown';
      ctx.sprite(tile, refinedKey(ctx, key, t.material), tile.sx, tile.sy, { tint: ctx.materialColor(t.material) });
      return;
    }
    case TileKind.Tree:
    case TileKind.Sapling:
    case TileKind.Shrub:
      ctx.flat(true);
      ground(ctx, tile, t);
      ctx.flat(false);
      return;
    case TileKind.Boulder:
      ctx.flat(true);
      ground(ctx, tile, t);
      ctx.flat(false);
      boulder(ctx, tile, t);
      return;
    case TileKind.Wall:
    case TileKind.Fortification:
      // Blocks: drawn above, by the cut's block bits.
      return;
  }
}

/** A boulder standing on its ground: a barrow's stone, or a rough one. */
function boulder(ctx: LayerContext, tile: LayerTile, t: SceneTerrain): void {
  const key = (t.flags & SceneTerrainFlag.BarrowStone) !== 0 && ctx.hasArt('tile:boulder/barrow') ? 'tile:boulder/barrow' : refinedKey(ctx, 'tile:boulder/rough', t.material);
  ctx.sprite(tile, key, tile.sx, tile.sy, { tint: ctx.materialColor(t.material) });
}

/**
 * A block: the faces the cut shows and its top, natural or cut; an undiscovered one plain, but one
 * under a discovered block (`CUT_UNDER_SEEN`) as the cut in that block's material, read from the
 * block above and never from its own tile.
 */
function block(ctx: LayerContext, tile: LayerTile): void {
  const m = tile.mask;
  let key = 'tile:undiscovered/rough';
  let tint = colors(ctx.palette).undiscovered;
  let variant = 0;
  let section = false;
  let material = 0;
  const mound = (m & CUT_TOP) !== 0 && ctx.scene.mound(tile.i);
  const shown = mound || (m & CUT_UNDISCOVERED) === 0 ? tile.i : (m & CUT_UNDER_SEEN) !== 0 ? blockAbove(ctx.readers.map, tile.x, tile.y, tile.z) : null;
  if (shown !== null) {
    const t = ctx.scene.terrainAt(ctx.readers.map, shown);
    material = t.material;
    tint = ctx.materialColor(material);
    key = refinedKey(ctx, t.kind === TileKind.Fortification ? 'tile:fortification/rough' : WALL_KEY[t.finish], material);
    variant = variantOf(t);
    section = (m & (CUT_SECTION | CUT_UNDER_SEEN)) !== 0;
  }
  if ((m & CUT_TOP) !== 0) {
    if (mound) moundTop(ctx, tile);
    else if (section) {
      // The cut keeps the rock's shade: no fire light on it (`cutSteps`). An ore or gem vein leans further toward its colour,
      // its hatching drawn over in that colour lightened.
      const steps = tile.cutSteps ?? tile.steps;
      const vein = isVein(ctx.registry, material);
      ctx.sprite(tile, refinedKey(ctx, 'tile:cut/section', material), tile.sx, tile.sy, { tint: cutTint(ctx, material, vein), steps });
      if (vein) ctx.sprite(tile, refinedKey(ctx, 'tile:cut/marks', material), tile.sx, tile.sy, { tint: mix(tint, 0xffffff, CUT_VEIN_LIGHT), steps });
    } else ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'top', variant, tint });
  }
  if ((m & CUT_U_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'u', variant, tint });
  if ((m & CUT_V_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'v', variant, tint });
}

/**
 * The top of a barrow's mound still shut (03 § Barrows): the ground on it, a level up, with the
 * stone at its middle, in place of the cut. Drawn as a standing picture, over the blocks behind it.
 */
function moundTop(ctx: LayerContext, tile: LayerTile): void {
  const map = ctx.readers.map;
  const i = tile.i + map.w * map.h;
  const t = shownTerrain(ctx.scene, map, i, ctx.readers.calendar.tick, ctx.scene.terrainAt(map, i));
  const top: LayerTile = { ...tile, i, z: tile.z + 1, sy: tile.sy - ISO_LEVEL_PX };
  if (t.kind === TileKind.Floor) feathered(ctx, top, t);
  else ground(ctx, top, t);
  if (t.kind === TileKind.Boulder) boulder(ctx, top, t);
  lip(ctx, top, t.kind, false);
}

// Opened, a mound draws as it is, over as many as four chunks: seldom enough to build them all again, as for a season.
registerDirtyRule((e, marks) => {
  if (e.type === 'BarrowOpened') marks.all();
});

/** An open tile on the lowest level drawn: below it the column goes on, so it shows the sky outdoors (the abyss is the background). */
function sky(ctx: LayerContext, tile: LayerTile): void {
  if (tile.z !== ctx.fromZ || !ctx.readers.map.isOutdoor(tile.i)) return;
  const c = colors(ctx.palette);
  const color = ctx.scene.daylight ? c.skyDay : c.skyNight;
  ctx.flat(true);
  ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: 32, h: 24, color, alpha: 1, fill: true });
  ctx.flat(false);
}

/** A floor surface's picture and colour: the worked finishes, else grass, moss, mud, snow, ash or bare ground. */
interface Surface {
  readonly key: string;
  readonly color: Rgb;
  /** A flower in the grass, in its colour, or null. */
  readonly flower: Rgb | null;
  /** Whether the picture shows the material itself (no surface covers it), so it is refined by the material. */
  readonly bare: boolean;
  /** Whether the surface is grass or cave moss. */
  readonly grassy: boolean;
  /** Whether it is outdoor grass under mud: wet grass, which may show a pool of rain water. */
  readonly wet?: boolean;
}

function surfaceColor(ctx: LayerContext, tile: LayerTile, t: SceneTerrain): Surface {
  const material = ctx.materialColor(t.material);
  if (t.finish === 'constructed') return { key: 'tile:floor/constructed', color: material, flower: null, bare: true, grassy: false };
  if (t.finish === 'engraved') return { key: 'tile:floor/engraved', color: material, flower: null, bare: true, grassy: false };
  if (t.finish === 'smoothed') return { key: 'tile:floor/smoothed', color: material, flower: null, bare: true, grassy: false };
  const c = colors(ctx.palette);
  const f = t.flags;
  const prefer = (key: string, color: Rgb): Surface => ({ key: ctx.hasArt(key) ? key : 'tile:floor/rough', color, flower: null, bare: false, grassy: false });
  const outdoor = (f & SceneTerrainFlag.Outdoor) !== 0;
  const grass = (f & SceneTerrainFlag.Grass) !== 0;
  // The glyph map's precedence: ash over snow over mud over grass; outdoor grass shows through mud, wet.
  if ((f & SceneTerrainFlag.Ash) !== 0) return prefer('tile:floor/ash', c.ash);
  if ((f & SceneTerrainFlag.Snow) !== 0) return prefer('tile:floor/snow', c.snow);
  if ((f & SceneTerrainFlag.Mud) !== 0 && !(grass && outdoor)) return prefer('tile:floor/mud', c.mud);
  if ((f & SceneTerrainFlag.Moss) !== 0) return { key: ctx.hasArt('tile:floor/moss') ? 'tile:floor/moss' : 'tile:floor/grass', color: c.moss, flower: null, bare: false, grassy: true };
  if (grass) {
    const base = (f & SceneTerrainFlag.Dry) !== 0 ? c.grassDry : c.grass;
    if (!outdoor) return { key: 'tile:floor/grass', color: base, flower: null, bare: false, grassy: true };
    // Outdoor grass in its smooth tone (no tile drawn apart from its neighbours), its flowers as the glyph map's.
    const wet = (f & SceneTerrainFlag.Mud) !== 0;
    // In its season's colour (a new season redraws every chunk: `plants.ts`'s rule marks them all).
    const tone = ctx.surface.grassInSeason(ctx.surface.grassTone(base, tile.x, tile.y), ctx.readers.calendar.season);
    const flower = ctx.surface.flower(t.variant);
    return { key: 'tile:floor/grass', color: wet ? wetGrass(tone) : tone, flower, bare: false, grassy: true, wet };
  }
  // A bare outdoor floor keeps the surface variety's colour over its material's picture.
  if (outdoor) return { key: 'tile:floor/rough', color: ctx.surface.bareFloor(material, rock(ctx.registry)[t.material] === 1, tile.x, tile.y, t.variant, t.material === sandOf(ctx.registry)).fg, flower: null, bare: true, grassy: false };
  return { key: 'tile:floor/rough', color: material, flower: null, bare: true, grassy: false };
}

/** A ramp's picture: grassed under grass or moss, worked slabs when built, else bare; refined by its material when nothing covers it. */
function rampKey(ctx: LayerContext, t: SceneTerrain, s: Surface): string {
  if (s.grassy) return ctx.hasArt('tile:ramp/grass') ? 'tile:ramp/grass' : 'tile:ramp/rough';
  const key = t.finish === 'constructed' && ctx.hasArt('tile:ramp/constructed') ? 'tile:ramp/constructed' : 'tile:ramp/rough';
  return s.bare ? refinedKey(ctx, key, t.material) : key;
}

/** Wet grass: the grass's tone darkened `ISO_WET_GRASS_DARK` toward black; kept by colour. */
const wetOf = new Map<Rgb, Rgb>();
function wetGrass(tone: Rgb): Rgb {
  let w = wetOf.get(tone);
  if (w === undefined) {
    w = mix(tone, 0x000000, ISO_WET_GRASS_DARK);
    wetOf.set(tone, w);
  }
  return w;
}

/**
 * Whether a wet surface shows a pool of rain water: wet grass one tile in `ISO_PUDDLE_ONE_IN`, mud one
 * in `ISO_MUD_PUDDLE_ONE_IN`, by bits of its hash nothing else reads; never the meadow's grass under a plant.
 */
function puddled(s: Surface, t: SceneTerrain, meadow: boolean): boolean {
  if (meadow) return false;
  if (s.wet === true) return (t.variant >>> 24) % ISO_PUDDLE_ONE_IN === 0;
  return s.key === 'tile:floor/mud' && (t.variant >>> 24) % ISO_MUD_PUDDLE_ONE_IN === 0;
}

/**
 * A floor's surface, its flowers and its pool of rain water. `meadow`: the meadow's grass under a
 * plant or a boulder, drawn with no flowers and no pool.
 */
function floor(ctx: LayerContext, tile: LayerTile, t: SceneTerrain, alpha: number, meadow = false): void {
  const s = surfaceColor(ctx, tile, t);
  const glow = tile.floorLight;
  const night = tile.floorNight;
  // A lit floor drawn unwarmed, its fire light laid over it blended from its corners: the pool falls off smoothly, not tile by tile.
  // Outdoors at night its lift of the dark too: drawn at its brightest corner's steps, a black veil over it from the corners (T-1304).
  const key = s.bare ? refinedKey(ctx, s.key, t.material) : s.key;
  if (night !== undefined) {
    ctx.sprite(tile, key, tile.sx, tile.sy, { variant: variantOf(t), tint: s.color, alpha, steps: night.steps, light: 0 });
    if (night.veil !== null) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: 0x000000, alpha, fill: true, shade: night.veil });
  } else ctx.sprite(tile, key, tile.sx, tile.sy, glow === undefined ? { variant: variantOf(t), tint: s.color, alpha } : { variant: variantOf(t), tint: s.color, alpha, light: 0 });
  if (glow !== undefined) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: ISO_FIRE_LIGHT_COLOR, alpha: ISO_FIRE_LIGHT_ADD * alpha, fill: true, shade: glow });
  if (MOCK.flora !== null) MOCK.flora(ctx as never, tile as never, t as never, meadow);
  else if (s.flower !== null && !meadow) ctx.sprite(tile, 'tile:flowers/small', tile.sx, tile.sy, { variant: t.variant >>> 20, tint: s.wet === true ? wetGrass(s.flower) : s.flower, alpha });
  if (puddled(s, t, meadow)) {
    // T-1223: a flat pool darker than its ground (on wet grass the grass leaning toward the water; on mud the mud's own colour), and a glint.
    const c = colors(ctx.palette);
    const body = s.wet === true ? poolOnGrass(s.color, c.puddle) : s.color;
    ctx.sprite(tile, 'tile:floor/puddles', tile.sx, tile.sy, { variant: variantOf(t), tint: body, alpha: alpha * ISO_PUDDLE_ALPHA });
    ctx.sprite(tile, 'tile:floor/puddles', tile.sx, tile.sy, { anim: 'glint', variant: variantOf(t), tint: c.puddleGlint, alpha });
  }
}

/** A pool's colour on wet grass: the grass's leaning `ISO_PUDDLE_WATER_MIX` toward the water's; kept by the two colours. */
const poolOf = new Map<number, Rgb>();
function poolOnGrass(grass: Rgb, water: Rgb): Rgb {
  const key = grass * 0x1000000 + water;
  let p = poolOf.get(key);
  if (p === undefined) {
    p = mix(grass, water, ISO_PUDDLE_WATER_MIX);
    poolOf.set(key, p);
  }
  return p;
}

/** Whether a tile shows snow: snowed and not ashen (ash covers snow). */
const snowLook = (flags: number): boolean => (flags & (TileFlag.Snow | TileFlag.Ash)) === TileFlag.Snow;

/** The world steps to a tile's four neighbours. */
const STEPS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** The feathering bit of a view step. */
function sideBit(du: number, dv: number): number {
  return du > 0 ? SNOW_SIDE.pu : dv > 0 ? SNOW_SIDE.pv : du < 0 ? SNOW_SIDE.mu : SNOW_SIDE.mv;
}

/** Whether a tile is outdoor ground the snow can lie on and be seen on: a floor, or the ground under a plant or boulder, with no liquid over it. */
function snowGround(ctx: LayerContext, i: number): boolean {
  const map = ctx.readers.map;
  const k = map.kindAt(i);
  if (k !== TileKind.Floor && k !== TileKind.Tree && k !== TileKind.Sapling && k !== TileKind.Shrub && k !== TileKind.Boulder) return false;
  const flags = map.flagsAt(i);
  if ((flags & (TileFlag.Discovered | TileFlag.Outdoor)) !== (TileFlag.Discovered | TileFlag.Outdoor)) return false;
  const fluid = map.fluidAt(i);
  return (fluid & FLUID_LEVEL_MASK) === 0 || (fluid & FLUID_FROZEN_BIT) !== 0;
}

/**
 * The view sides (`SNOW_SIDE` bits) on which a tile of snow ground meets snow ground of the other
 * kind on its level: for a snowed tile its unsnowed neighbours, for an unsnowed one its snowed
 * ones; 0 when it meets none, or is not snow ground. A neighbour across a chunk's edge is in another
 * layer, which its own change dirties with this one (03's `TilesChanged` marks the chunk across an edge).
 */
export function snowSides(ctx: LayerContext, tile: LayerTile): number {
  const map = ctx.readers.map;
  if (!snowGround(ctx, tile.i)) return 0;
  const tick = ctx.readers.calendar.tick;
  const mine = snowLook(shownTileFlags(ctx.scene, map, tile.i, tick, map.flagsAt(tile.i)));
  let mask = 0;
  for (const [dx, dy] of STEPS) {
    const x = tile.x + dx;
    const y = tile.y + dy;
    if (!map.inBounds(x, y, tile.z)) continue;
    const j = map.index(x, y, tile.z);
    if (snowLook(shownTileFlags(ctx.scene, map, j, tick, map.flagsAt(j))) === mine || !snowGround(ctx, j)) continue;
    const { du, dv } = viewDelta(dx, dy, ctx.turn);
    mask |= sideBit(du, dv);
  }
  return mask;
}

/**
 * A floor (or the ground under a plant) with its snow feathered at the snow's edge: a snowed tile
 * beside unsnowed ground draws the surface under its snow and the snow over it thinning raggedly
 * toward those sides; an unsnowed tile beside snow draws a ragged fringe of it along those sides.
 */
function feathered(ctx: LayerContext, tile: LayerTile, t: SceneTerrain, meadow = false): void {
  const mask = snowSides(ctx, tile);
  if (mask === 0) {
    floor(ctx, tile, t, 1, meadow);
    return;
  }
  const snowed = (t.flags & (SceneTerrainFlag.Snow | SceneTerrainFlag.Ash)) === SceneTerrainFlag.Snow;
  if (snowed) floor(ctx, tile, { ...t, flags: t.flags & ~SceneTerrainFlag.Snow }, 1, meadow);
  else floor(ctx, tile, t, 1, meadow);
  ctx.sprite(tile, snowed ? 'tile:floor/snow-edge' : 'tile:floor/snow-fringe', tile.sx, tile.sy, { anim: snowMaskAnim(mask), variant: variantOf(t), tint: colors(ctx.palette).snow });
}

/**
 * The ground under a plant or a boulder: its grass, else the floor of the rock or soil below it. On
 * a meadow (an outdoor tile with no grass of its own, `ISO_PLANT_GRASS_SIDES` of its four sides
 * outdoor grass) it is the meadow's grass in its tone, with no flowers, wet (with no puddles) when
 * `ISO_PLANT_GRASS_SIDES` of those sides are wet grass, and a small patch of the bare ground at the
 * foot (`tile:floor/foot`) unless snow or ash covers it; so a forest stands in its meadow, dry or
 * wet, not on a bare diamond per tree.
 */
function ground(ctx: LayerContext, tile: LayerTile, t: SceneTerrain): void {
  const map = ctx.readers.map;
  let material = t.material;
  if (tile.z > 0) {
    const below = map.index(tile.x, tile.y, tile.z - 1);
    if (map.kindAt(below) !== TileKind.Open) material = map.materialAt(below);
  }
  const bare: SceneTerrain = { ...t, material, finish: 'rough' };
  const grass = meadowGrass(ctx, tile.x, tile.y, tile.z, t);
  if (grass === 0) {
    feathered(ctx, tile, bare);
    return;
  }
  feathered(ctx, tile, { ...bare, flags: bare.flags | grass }, true);
  if ((t.flags & (SceneTerrainFlag.Snow | SceneTerrainFlag.Ash)) === 0) {
    ctx.sprite(tile, 'tile:floor/foot', tile.sx, tile.sy, { variant: variantOf(t), tint: surfaceColor(ctx, tile, bare).color });
  }
}

/** A neighbour's terrain, read into one record (the scene's flags carry 07's dry grass). */
const SIDE: Mutable<SceneTerrain> = { kind: TileKind.Open, material: 0, finish: 'rough', flags: 0, plant: null, ramp: null, variant: 0 };

/**
 * The grass flags a plant's or boulder's ground takes from its meadow: the scene's flags of outdoor
 * grass (with `Dry` when 07's grass is dry) when the tile is outdoor with no grass or moss of its
 * own and at least `ISO_PLANT_GRASS_SIDES` of its four side neighbours on its level are outdoor
 * grass, with `Mud` (wet grass) when at least `ISO_PLANT_GRASS_SIDES` of them are wet grass (06
 * lays mud on floors alone, so a plant's tile has none of its own); else 0. Only the sides are
 * read, since a tile's change dirties the chunk across a side.
 */
function meadowGrass(ctx: LayerContext, tx: number, ty: number, tz: number, t: SceneTerrain): number {
  if ((t.flags & SceneTerrainFlag.Outdoor) === 0 || (t.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Moss)) !== 0) return 0;
  const map = ctx.readers.map;
  let sides = 0;
  let wet = 0;
  let flags = 0;
  for (const [dx, dy] of STEPS) {
    const x = tx + dx;
    const y = ty + dy;
    if (!map.inBounds(x, y, tz)) continue;
    const s = ctx.scene.terrainInto(map, map.index(x, y, tz), SIDE, false);
    if ((s.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)) !== (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)) continue;
    sides += 1;
    if ((s.flags & SceneTerrainFlag.Mud) !== 0) wet += 1;
    flags = s.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Dry);
  }
  if (sides < ISO_PLANT_GRASS_SIDES) return 0;
  return wet >= ISO_PLANT_GRASS_SIDES ? flags | SceneTerrainFlag.Mud : flags;
}

/** The world steps to a tile's four diagonal neighbours. */
const CORNERS: readonly (readonly [number, number])[] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

/**
 * T-1220: the grass flags an outdoor ramp takes from its neighbours: those (`Grass`, with `Dry` and
 * `Mud` as it has them) of the first outdoor grass among its four side neighbours on its level, else
 * the four on the level above (the ground it climbs to), else the four diagonal ones on its level,
 * else those above; 0 when none is, or the ramp is not outdoor or has grass or moss of its own. So a
 * hill's rim, the slope up from the meadow, is a green bank in the meadow's grass and not bare soil
 * striped tile by tile (a ramp between trees, with no grass at its sides, finds it at a corner), and
 * a ramp in a land with no grass stays bare. A tile's change dirties every level of its column and
 * the chunk across a side; a diagonal neighbour's grass changing across a chunk's corner shows at
 * the ramp's chunk's next build.
 */
function rampGrass(ctx: LayerContext, tx: number, ty: number, tz: number, t: SceneTerrain): number {
  if ((t.flags & SceneTerrainFlag.Outdoor) === 0 || (t.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Moss)) !== 0) return 0;
  const map = ctx.readers.map;
  for (const steps of [STEPS, CORNERS]) {
    for (let z = tz; z <= tz + 1; z += 1) {
      for (const [dx, dy] of steps) {
        const x = tx + dx;
        const y = ty + dy;
        if (!map.inBounds(x, y, z)) continue;
        const s = ctx.scene.terrainInto(map, map.index(x, y, z), SIDE, false);
        if ((s.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)) !== (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)) continue;
        return s.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Dry | SceneTerrainFlag.Mud);
      }
    }
  }
  return 0;
}
