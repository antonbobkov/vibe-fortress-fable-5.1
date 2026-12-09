/**
 * The buildings layer of the graphical map (23 § Graphical mode › Buildings): each building's
 * picture on its tile by its footprint offset, orientation, stage and state, and a charge packed on
 * a face.
 *
 * - **Key.** `building:<id>`, resolved through its chain (`building-tag:<tag>`, then the glyph).
 * - **Pieces.** A building whose sprite has pieces (`'<u>,<v>'`, T-946's workshops) draws on each
 *   footprint tile the piece of the tile's view offset in the footprint: the footprint's quarter turn
 *   on screen (its orientation and the camera's turn) picks the drawn facing, 0 as drawn, 3 turned a
 *   half turn, 1 and 2 their mirrors, which show at view `(u, v)` the drawn piece `(v, u)`
 *   ({@link pieceOf}). A piece's working loop (`'<u>,<v>/work'`) plays while a worker holds a job at
 *   the building (`SceneLayers.working`); a piece without one stands still.
 * - **One-tile pictures** face by the same quarter turn (front toward +u at 0); a door, a floodgate
 *   and a raised bridge lie across their facing, so a door takes the facing whose line runs between
 *   the walls beside it. The state names the animation (`open`, `locked`, `raised`, `on`,
 *   `sprung`; the atlas shows `idle` for a state the sprite lacks).
 * - **Stage.** Planned: the picture at half opacity in `text_dim`. Under construction: the shared
 *   scaffold (`building:scaffold` where art exists, else poles and rails drawn as lines). A ruin's
 *   wreck: its picture darkened one lighting step.
 * - **Passes.** A built building whose picture changes with no event (a door a creature opens, a
 *   cage's occupant, a workshop with a working loop, the hearth's pulse, a flickering light) is
 *   drawn in the moving pass, every frame, in painter's order with the creatures; the rest in the
 *   static pass, cached with the chunk. Its state changes that do have events mark the chunk dirty
 *   here ({@link registerDirtyRule}); a charge, which a player can take up again with no event,
 *   is asked of 03 once a frame ({@link registerDirtyPoll}), and a face whose charge came or went
 *   is marked.
 * - **Occluders.** A static picture that rises above its tile ({@link OCCLUDER_RISE_PX}) is an
 *   occluder: the renderer draws it again over a creature behind it. A flat one (a plate, an armed
 *   trap, a lowered bridge) is not.
 * - **A cage holding a creature** is drawn in three passes: its `back`, the creature, its `front`.
 *   **The hearth** glows under itself, the glow pulsing on the 1000 ms clock. **A ruin's unowned
 *   armed trap** is ringed in `red`. **A charge** packed on a face is drawn as what was packed, on
 *   the floor before the face, where the face shows.
 */

import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';
import { ISO_OBJECT_PX, ISO_TILE_H, ISO_TILE_W } from '../../constants';
import type { Palette, Rgb } from '../../palette';
import type { SceneBuilding } from '../../scene/types';
import type { FrameRef, SpriteAtlas } from '../../sprites/atlas';
import type { SpriteKey } from '../../sprites/keys';
import type { SpriteDef } from '../../sprites/registry';
import { CUT_BLOCK, CUT_SEEN } from '../cut';
import { registerDirtyPoll, registerDirtyRule } from '../layer-cache';
import { viewDelta, worldDelta, type Turn } from '../projection';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';

/** A static picture rising at least this many px above its tile's diamond is an occluder. */
export const OCCLUDER_RISE_PX = 4;

/** A planned building's opacity (23 › Buildings: half). */
export const PLANNED_ALPHA = 0.5;

/** The hearth's glow: a diamond this many tiles across under it, its opacity on the two phases of the 1000 ms clock. */
const HEARTH_GLOW_TILES = 2;
const HEARTH_GLOW_ALPHA: readonly [number, number] = [0.2, 0.34];
const PULSE_MS = 1000;

/** The shared scaffold's key: art when an art module draws one, else the poles of {@link scaffold}. */
export const SCAFFOLD_KEY: SpriteKey = 'building:scaffold';

/** How far toward the face a packed charge stands from its floor tile's centre, in tiles. */
const CHARGE_TOWARD_FACE = 0.3;

// ---------- the events that change a static picture ----------

/** Events whose `trapId` is a trap whose state changed: armed, sprung, jammed, re-armed. */
const TRAP_EVENTS: ReadonlySet<string> = new Set(['TrapTriggered', 'TrapSpent', 'TrapJammed', 'TrapRearmed']);

/** Events whose `tile` is a face where a charge was laid or is gone. */
const CHARGE_EVENTS: ReadonlySet<string> = new Set(['ChargePacked', 'ChargeDrowned', 'ChargeMisfired']);

registerDirtyRule((e, m) => {
  // A lever's, bridge's or floodgate's toggle (its `BuildingStateChanged` is marked by the base rules).
  if (e.type === 'MechanismToggled') m.building(Number(e['id']));
  else if (TRAP_EVENTS.has(e.type)) m.building(Number(e['trapId']));
  // A planned building becomes a construction site when its build job is claimed.
  else if (e.type === 'JobClaimed' && e['jobType'] === 'build') m.building(Number(e['target']));
  else if (CHARGE_EVENTS.has(e.type) && typeof e['tile'] === 'number') m.tile(e['tile']);
});

/**
 * The charges packed, as 03 has them once a frame: a face whose charge came or went is marked,
 * since a charge taken up again (`UndoDesignation` before its fuse is lit) has no event.
 */
registerDirtyPoll(() => {
  let seen = new Map<TileIndex, string>();
  return (readers, marks) => {
    const now = new Map<TileIndex, string>();
    if (readers.has('03')) for (const c of readers.of<Partial<TerrainReader>>('03').charges?.() ?? []) now.set(c.tile, c.item);
    if (now.size === 0 && seen.size === 0) return;
    for (const [tile, item] of now) if (seen.get(tile) !== item) marks.tile(tile);
    for (const tile of seen.keys()) if (!now.has(tile)) marks.tile(tile);
    seen = now;
  };
});

// ---------- what the layer reads once ----------

interface RowLike {
  readonly id: string;
  readonly footprint: { readonly w: number; readonly h: number; readonly rotatable?: boolean };
}

const rowsOf = new WeakMap<Registry, Map<string, RowLike>>();
function rows(registry: Registry): Map<string, RowLike> {
  let r = rowsOf.get(registry);
  if (r === undefined) {
    r = new Map();
    const table = registry.table<RowLike>('buildings');
    for (const id of table.ids()) r.set(id, table.byId(id) as RowLike);
    rowsOf.set(registry, r);
  }
  return r;
}

interface Colors {
  readonly dim: Rgb;
  readonly red: Rgb;
  readonly hearth: Rgb;
  readonly scaffold: Rgb;
}

const colorsOf = new WeakMap<Palette, Colors>();
function colors(palette: Palette): Colors {
  let c = colorsOf.get(palette);
  if (c === undefined) {
    c = {
      dim: palette.color('text_dim'),
      red: palette.color('red'),
      hearth: palette.color('hearth_orange'),
      scaffold: palette.color(palette.has('brown') ? 'brown' : 'gray'),
    };
    colorsOf.set(palette, c);
  }
  return c;
}

/** Whether a sprite holds footprint pieces, and whether any piece has a working loop. */
interface PieceInfo {
  readonly pieces: boolean;
  readonly work: boolean;
}

const piecesOf = new WeakMap<SpriteDef, PieceInfo>();
function pieceInfo(def: SpriteDef | null): PieceInfo {
  if (def === null) return { pieces: false, work: false };
  let p = piecesOf.get(def);
  if (p === undefined) {
    const anims = Object.keys(def.frames);
    p = { pieces: def.frames['0,0'] !== undefined, work: anims.some((a) => a.endsWith('/work')) };
    piecesOf.set(def, p);
  }
  return p;
}

/** How many px each frame's opaque pixels rise above its tile's diamond, by atlas and frame id. */
const riseOf = new WeakMap<SpriteAtlas, Map<number, number>>();
function rise(atlas: SpriteAtlas, frame: FrameRef): number {
  let m = riseOf.get(atlas);
  if (m === undefined) {
    m = new Map();
    riseOf.set(atlas, m);
  }
  let r = m.get(frame.id);
  if (r === undefined) {
    const px = atlas.pixels(frame);
    let top = px.height;
    find: for (let y = 0; y < px.height; y += 1) {
      for (let x = 0; x < px.width; x += 1) {
        if ((px.data[(y * px.width + x) * 4 + 3] as number) > 0) {
          top = y;
          break find;
        }
      }
    }
    r = frame.anchor.y - ISO_TILE_H / 2 - top;
    m.set(frame.id, r);
  }
  return r;
}

// ---------- the geometry of facings ----------

/** The world step of a building's front (its drawing's +x) at each orientation, quarter turns clockwise. */
const FRONT: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** The view direction (0 … 3: +u, +v, −u, −v) of a world step under a turn. */
function viewFacing(dx: number, dy: number, turn: Turn): number {
  const { du, dv } = viewDelta(dx, dy, turn);
  return du > 0 ? 0 : dv > 0 ? 1 : du < 0 ? 2 : 3;
}

/**
 * The quarter turn a building's drawing shows on screen: its orientation and the camera's turn
 * together, as the view direction of its front (0: as drawn, front toward +u; 1: toward +v; 2: −u; 3: −v).
 */
export function quarterTurn(orientation: number, turn: Turn): number {
  const [dx, dy] = FRONT[((orientation % 4) + 4) % 4] as readonly [number, number];
  return viewFacing(dx, dy, turn);
}

/** The drawn facing of a footprint turned by a quarter turn: as drawn, its mirror, a half turn, its mirror. */
const PIECE_FACING: readonly number[] = [0, 2, 3, 1];

/**
 * The piece one footprint tile shows, and the facing it is drawn in: `(dx, dy)` is the tile's offset
 * in the footprint as it stands (`w × h` tiles, after the orientation), from its west and north
 * edges. At facings 0 and 3 the piece is named by the tile's view offset in the footprint; at the
 * mirrored facings 1 and 2, by that offset swapped (23 › Buildings).
 */
export function pieceOf(dx: number, dy: number, w: number, h: number, orientation: number, turn: Turn): { readonly anim: string; readonly facing: number } {
  let minU = Infinity;
  let minV = Infinity;
  for (const [cx, cy] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]] as const) {
    const c = viewDelta(cx, cy, turn);
    minU = Math.min(minU, c.du);
    minV = Math.min(minV, c.dv);
  }
  const t = viewDelta(dx, dy, turn);
  const pu = t.du - minU;
  const pv = t.dv - minV;
  const facing = PIECE_FACING[quarterTurn(orientation, turn)] as number;
  return { anim: facing === 1 || facing === 2 ? `${pv},${pu}` : `${pu},${pv}`, facing };
}

/** Whether the world tile one view step from `tile` on its level is a wall a door stands between. */
function wallAt(ctx: LayerContext, tile: LayerTile, du: number, dv: number): boolean {
  const { dx, dy } = worldDelta(du, dv, ctx.turn);
  const map = ctx.readers.map;
  const x = tile.x + dx;
  const y = tile.y + dy;
  if (!map.inBounds(x, y, tile.z)) return false;
  const k = map.kindAt(map.index(x, y, tile.z));
  return k === TileKind.Wall || k === TileKind.Fortification;
}

/**
 * A door's facing: it lies across its facing, so 0 (standing along v) between walls at ±v, 1
 * (along u) between walls at ±u; with neither, the parity of its quarter turn.
 */
function doorFacing(ctx: LayerContext, tile: LayerTile, b: SceneBuilding): number {
  if (wallAt(ctx, tile, 0, -1) && wallAt(ctx, tile, 0, 1)) return 0;
  if (wallAt(ctx, tile, -1, 0) && wallAt(ctx, tile, 1, 0)) return 1;
  return quarterTurn(b.orientation, ctx.turn) % 2;
}

// ---------- the picture of a building tile ----------

/** What one building tile draws. */
export interface BuildingLook {
  readonly key: SpriteKey;
  readonly anim: string;
  readonly facing: number;
  /** Drawn in the moving pass. */
  readonly moving: boolean;
  /** It plays its animation on the presentation clock (a working loop, a fire, a flicker). */
  readonly animated: boolean;
}

/** The picture a building tile shows this frame (`SceneLayers.working` is asked only for a workshop with a working loop). */
export function lookOf(ctx: LayerContext, tile: LayerTile, b: SceneBuilding): BuildingLook {
  const key = `building:${b.typeId}`;
  const s = ctx.atlas.resolve(key);
  const info = pieceInfo(s.def);
  const built = b.stage === 'built';
  if (info.pieces) {
    const row = rows(ctx.registry).get(b.typeId);
    const turned = row?.footprint.rotatable === true && b.orientation % 2 === 1;
    const w = row === undefined ? 1 : turned ? row.footprint.h : row.footprint.w;
    const h = row === undefined ? 1 : turned ? row.footprint.w : row.footprint.h;
    const p = pieceOf(b.dx, b.dy, w, h, b.orientation, ctx.turn);
    const def = s.def as SpriteDef;
    const moving = built && info.work;
    let anim = def.frames[p.anim] !== undefined ? p.anim : 'idle';
    let animated = false;
    if (moving && def.frames[`${anim}/work`] !== undefined && ctx.scene.working(b.entity)) {
      anim = `${anim}/work`;
      animated = true;
    }
    return { key, anim, facing: p.facing, moving, animated };
  }
  const anim = b.locked ? 'locked' : (b.state ?? 'idle');
  const facing = b.role === 'door' || b.role === 'floodgate' ? doorFacing(ctx, tile, b) : quarterTurn(b.orientation, ctx.turn);
  const frames = s.def?.frames[anim] ?? s.def?.frames['idle'] ?? 1;
  const live = b.role === 'door' || b.role === 'cage' || b.role === 'hearth' || frames > 1;
  return { key, anim, facing, moving: built && live, animated: built && frames > 1 };
}

export function drawBuildings(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if ((tile.mask & CUT_SEEN) === 0 || (tile.mask & CUT_BLOCK) !== 0) return;
  const b = ctx.scene.building(tile.i);
  if (b !== null && ctx.scene.discovered(tile.i)) {
    const look = lookOf(ctx, tile, b);
    if (look.moving === (pass === 'moving')) draw(ctx, tile, b, look, pass);
  }
  if (pass === 'static') charges(ctx, tile);
}

function draw(ctx: LayerContext, tile: LayerTile, b: SceneBuilding, look: BuildingLook, pass: LayerPass): void {
  const c = colors(ctx.palette);
  const tMs = look.animated ? ctx.animMs : 0;
  switch (b.stage) {
    case 'planned': {
      const s = ctx.atlas.resolve(look.key);
      const frame = ctx.atlas.frame(s, look.anim, 0, look.facing);
      ctx.push({ kind: 'sprite', frame, x: tile.sx, y: tile.sy, tint: ctx.palette.dim(c.dim, tile.steps), alpha: PLANNED_ALPHA });
      return;
    }
    case 'constructing':
      scaffold(ctx, tile);
      return;
    case 'wreck':
      picture(ctx, tile, look.key, look.anim, look.facing, tMs, b.material, tile.steps + 1, pass);
      return;
    case 'built':
      break;
  }
  if (b.role === 'hearth') hearthGlow(ctx, tile, c);
  if (b.role === 'cage' && b.occupant !== null) {
    picture(ctx, tile, look.key, 'back', look.facing, 0, b.material, tile.steps, pass);
    occupant(ctx, tile, b.occupant);
    picture(ctx, tile, look.key, 'front', look.facing, 0, b.material, tile.steps, pass);
    return;
  }
  picture(ctx, tile, look.key, look.anim, look.facing, tMs, b.material, tile.steps, pass);
  if (b.role === 'trap' && b.danger) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W - 4, h: ISO_TILE_H - 4, color: ctx.palette.dim(c.red, tile.steps), alpha: 1, fill: false });
}

/** One sprite of a building, in its material's colour; an occluder in the static pass when it rises above its tile. */
function picture(ctx: LayerContext, tile: LayerTile, key: SpriteKey, anim: string, facing: number, tMs: number, material: number, steps: number, pass: LayerPass): void {
  const tall = pass === 'static' && rise(ctx.atlas, ctx.atlas.frame(ctx.atlas.resolve(key), anim, tMs, facing)) >= OCCLUDER_RISE_PX;
  if (tall) ctx.occluding(true);
  ctx.sprite(tile, key, tile.sx, tile.sy, { anim, tMs, facing, tint: ctx.materialColor(material), steps });
  if (tall) ctx.occluding(false);
}

/** The hearth's glow on the ground round it, pulsing on the 1000 ms clock. */
function hearthGlow(ctx: LayerContext, tile: LayerTile, c: Colors): void {
  const phase = Math.floor(ctx.animMs / PULSE_MS) % 2;
  ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W * HEARTH_GLOW_TILES, h: ISO_TILE_H * HEARTH_GLOW_TILES, color: c.hearth, alpha: HEARTH_GLOW_ALPHA[phase] as number, fill: true });
}

/** The creature a cage holds, by species, in its species' colour. */
function occupant(ctx: LayerContext, tile: LayerTile, id: EntityId): void {
  const species = ctx.readers.entities.get(id, C.Creature)?.species;
  if (species === undefined) return;
  const row = ctx.registry.table<{ id: string }>('creatures').byIndex(species);
  if (row === undefined) return;
  ctx.sprite(tile, `creature:${row.id}`, tile.sx, tile.sy, { anim: 'idle', facing: 0 });
}

/**
 * The shared scaffold: its art where an art module draws `building:scaffold`, else four poles at the
 * diamond's corners with two rails round them and a brace across each near side, back to front.
 */
function scaffold(ctx: LayerContext, tile: LayerTile): void {
  if (ctx.hasArt(SCAFFOLD_KEY)) {
    ctx.sprite(tile, SCAFFOLD_KEY, tile.sx, tile.sy, { tint: colors(ctx.palette).scaffold });
    return;
  }
  const near = ctx.palette.dim(colors(ctx.palette).scaffold, tile.steps + 1);
  const far = ctx.palette.dim(near, 1);
  const x = tile.sx;
  const y = tile.sy;
  const hw = ISO_TILE_W / 2 - 3;
  const hh = ISO_TILE_H / 2 - 2;
  const top = ISO_OBJECT_PX + 3;
  const back = { x, y: y - hh };
  const left = { x: x - hw, y };
  const right = { x: x + hw, y };
  const front = { x, y: y + hh };
  const line = (a: { x: number; y: number }, b: { x: number; y: number }, lift0: number, lift1: number, color: Rgb): void =>
    ctx.push({ kind: 'line', x0: a.x, y0: a.y - lift0, x1: b.x, y1: b.y - lift1, color, alpha: 1, dash: 0 });
  const rails = [Math.round(top / 2), top];
  line(back, back, 0, top, far);
  for (const r of rails) {
    line(left, back, r, r, far);
    line(back, right, r, r, far);
  }
  line(left, left, 0, top, near);
  line(right, right, 0, top, near);
  for (const r of rails) {
    line(left, front, r, r, near);
    line(front, right, r, r, near);
  }
  line(left, front, 0, rails[0] as number, near);
  line(front, right, rails[0] as number, 0, near);
  line(front, front, 0, top, near);
}

/** View steps to a tile's back neighbours (−u, −v), with the screen direction toward each. */
const BACK: readonly (readonly [number, number, number, number])[] = [
  [-1, 0, -ISO_TILE_W / 2, -ISO_TILE_H / 2],
  [0, -1, ISO_TILE_W / 2, -ISO_TILE_H / 2],
];

/**
 * A charge packed and waiting, drawn as what was packed: on this tile when its face is this tile,
 * and on this floor before the face when the face is a back neighbour's wall (its face toward this
 * tile is the one the camera sees).
 */
function charges(ctx: LayerContext, tile: LayerTile): void {
  const own = ctx.scene.items(tile.i)?.charge ?? null;
  if (own !== null) ctx.sprite(tile, `item:${own}`, tile.sx, tile.sy);
  const map = ctx.readers.map;
  for (const [du, dv, px, py] of BACK) {
    const { dx, dy } = worldDelta(du, dv, ctx.turn);
    const x = tile.x + dx;
    const y = tile.y + dy;
    if (!map.inBounds(x, y, tile.z)) continue;
    const face: TileIndex = map.index(x, y, tile.z);
    const k = map.kindAt(face);
    if (k !== TileKind.Wall && k !== TileKind.Fortification) continue;
    const charge = ctx.scene.items(face)?.charge ?? null;
    if (charge === null) continue;
    ctx.sprite(tile, `item:${charge}`, Math.round(tile.sx + px * CHARGE_TOWARD_FACE), Math.round(tile.sy + py * CHARGE_TOWARD_FACE));
  }
}
