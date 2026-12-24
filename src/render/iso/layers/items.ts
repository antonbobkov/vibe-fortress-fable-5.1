/**
 * The items layer of the graphical map (23 § Graphical mode › Items): the top item of a tile lying
 * on its floor, its pile, its container's state, the next thing behind it when several lie there,
 * and the dead: a corpse, a skeleton, a body part and a rotten thing.
 *
 * - **What** lies on a tile is the scene's (`SceneLayers.items`: 23 step 5's top item, corpses
 *   first, then the highest value); this layer only draws it.
 * - **Static pass.** A tile's items are drawn into the chunk's cached layer, in painter's order
 *   with the standing pictures round them (after every floor of the level, so the floors in front
 *   never cut a picture that reaches past its tile); the renderer draws them again over a moving
 *   picture behind them, as it does every standing static picture. 13
 *   has no event for an item lifted, dropped, stored or taken out, so the layer polls 13's
 *   render-dirty generation once a frame (`items.renderChangesSince`) and marks the chunks whose
 *   loose items changed, each on its own level; a cached layer is drawn again only then.
 * - **Under a building, over a plant.** The items of a building's tile are drawn before the
 *   building, which covers them (the furniture and workshops are what the player needs to see), and
 *   a small mark over the building at the tile's front corner, in the top item's colour, says they
 *   lie there; those of a tile with a tree, a sapling or a shrub lie over it. {@link drawItemsOver}
 *   draws both in the static layer after the tile's building and plant.
 * - **Moving pass.** A tile whose items the static layer would draw otherwise than the moving
 *   pictures do keeps them with the moving pictures, drawn every frame after the level's cached
 *   layers, in their place before the tile's building: a picture that moves (a rotten thing's flies), one
 *   that reaches further to a side than a static picture may ({@link STATIC_REACH_PX}: a big
 *   creature's corpse, a dead dwarf's pike), and a tile with a fluid (whose flowing surface is a
 *   moving picture the items lie over). The static
 *   pass works their pictures out and keeps them by tile; the moving pass looks nothing up.
 * - **Pictures.** An item is its `item:<id>` sprite, whose chain falls back to its category, the
 *   generic heap and its glyph, in its row's own colour where the row names one (soap, a rune, a
 *   meal) and else in its material's. A stack of more than one unit is its pile: the row's
 *   `pile:<id>` (the goods), else its sprite's `pile` state (the gear), else `pile:generic`. A
 *   container is drawn `full` while it holds something; one alone whose sprite has `strewn` (a spent
 *   arrow or bolt; a garment laid flat, T-1282) is drawn by the one of those the tile's hash picks. An item has no facing: facing
 *   0 at every turn. A tile of several things draws the next of them (`SceneLayers.behind`) behind
 *   the top one at {@link HEAP_OFFSET}, as it would be drawn alone: two logs lie as two logs.
 * - **On its floor** ({@link onFloor}): a dark item has a lit rim, as a dark creature has; on a
 *   stockpile's tile the rest are a step darker; off one, one in its floor's own colour a step lighter.
 * - **Its shadow** ({@link shadowUnder}): a loose item outdoors lies on a dark flat shadow, so a small
 *   or a green one is not lost on the grass; not on a building's tile, a crop's, a plant's or in a
 *   fluid.
 * - **An artifact** (13 § Artifacts) has a gold rim ({@link artMarked}), dimmed with its tile by
 *   {@link ARTIFACT_STEPS_MAX} steps at most; where it does not show (under other things, on a body not
 *   yet stripped) a small gold star (`mark:artifact`) stands over what lies on it; under a building, the
 *   building's mark is in `artifact_gold`.
 * - **The dead.** A corpse is its species' `lying` picture over a blood stain (a dwarf's in its
 *   looks and worn gear, as the creatures layer draws it); a skeleton is its body plan's bones
 *   (`skeleton:<plan>`); a body part is its picture in `corpse_red`; a rotten item is its row's,
 *   `rot_green` with its flies, which move on the animation clock. Each falls back to the row's own
 *   picture when the remains carry no species.
 * - A charge packed on a face is the buildings layer's; an item inside a building's container is
 *   not on the tile, and the building shows.
 */

import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { CHUNK_SIZE } from '@core/constants';
import { ISO_CORPSE_PALLOR, ISO_FRAME_MS, ISO_ITEM_SHADOW_ALPHA, ISO_ITEM_SHADOW_GROW_PX, ISO_ITEM_SHADOW_MIN_H, ISO_ITEM_SHADOW_MIN_W, ISO_OWN_FLOOR_ITEM_LIFT, ISO_STOCKPILE_GOODS_SHADE } from '../../constants';
import type { MapReader } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { blend, brighten, type Rgb } from '../../palette';
import type { SceneItem } from '../../scene/types';
import { appearanceOf } from '../../sprites/appearance';
import { dwarfLayers } from '../../sprites/art/creatures-humanoid';
import { bloodStainKey, skeletonKey } from '../../sprites/art/effects';
import { gearStack } from '../../sprites/art/gear-layers';
import { ARTIFACT_MARK_KEY } from '../../sprites/art/artifact';
import { ITEMS_MARK_KEY } from '../../sprites/art/items-base';
import type { FrameRef, ResolvedSprite, SpriteAtlas } from '../../sprites/atlas';
import type { SpriteKey } from '../../sprites/keys';
import { rimColor } from '../../sprites/tint';
import { CUT_BLOCK } from '../cut';
import { lookSwitch } from '../look-switch';
import { type DirtyMarks, registerDirtyPoll } from '../layer-cache';
import { STATIC_REACH_PX } from '../order';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';
import { footprintOf } from './buildings';

/** Where the next thing of a tile with several lies, world px from the tile's top centre: behind the top one. */
export const HEAP_OFFSET: readonly [number, number] = [5, -4];

/** What one picture of an item is drawn as. */
export interface ItemLayer {
  readonly key: SpriteKey;
  readonly anim: string;
  /** World px from the tile's top centre. */
  readonly dx: number;
  readonly dy: number;
  /** The colour a material sprite is tinted by; null: the sprite's own (a row's colour, a species'). */
  readonly tint: Rgb | null;
  /** The tint wins over the row's own colour (a body part's red). */
  readonly force: boolean;
  /** On the animation clock (a rotten thing's flies); else its first frame, or this frame of it. */
  readonly animated: boolean;
  readonly frame?: number;
  /** The first picture of a thing (its body, not the blood under it): what its shadow lies under. */
  readonly first?: boolean;
}

interface ItemRowLike {
  readonly id: string;
  readonly category: string;
  readonly stack: number;
  readonly containerClass?: string;
}

interface CreatureRowLike {
  readonly id: string;
  readonly plan: string;
}

/**
 * One picture of a tile's items, worked out when the tile's layer is built: its sprite, its still
 * frame (null for one on the animation clock), its colour before the tile's light, its offset.
 */
interface Blit {
  readonly s: ResolvedSprite;
  readonly anim: string;
  readonly frame: FrameRef | null;
  readonly color: Rgb | null;
  readonly dx: number;
  readonly dy: number;
  /** The white its own colours and its accent are lit from: white, or a stockpile's goods' shade of it. */
  readonly white: Rgb;
  /** A dark item's rim before the light (`tint.ts`'s `rimColor`, as a dark creature's), or null. */
  readonly rim: Rgb | null;
  /** The steps of night and dark it takes at most (an artifact's star); absent: its tile's. */
  readonly stepsMax?: number;
  /** The rim is an artifact's gold, which takes at most `ARTIFACT_STEPS_MAX` steps of night and dark. */
  readonly gold?: true;
}

/**
 * The tiles whose items the moving pass draws, by map, with their pictures: written by the static
 * pass whenever it builds a tile, so they hold what the last build of each tile found (a cached
 * layer is built again whenever its tiles' items change).
 */
const movingTiles = new WeakMap<MapReader, Map<TileIndex, readonly Blit[]>>();

function movingOf(ctx: LayerContext): Map<TileIndex, readonly Blit[]> {
  let map = movingTiles.get(ctx.readers.map);
  if (map === undefined) {
    map = new Map();
    movingTiles.set(ctx.readers.map, map);
  }
  return map;
}

/**
 * Where this layer may draw in the moving pass (`MovingTilesFn`): the tiles the static pass left to
 * it. The set is the live one, so a layer built later in the frame adds its tiles.
 */
export function movingItemTiles(ctx: LayerContext): ReadonlyMap<TileIndex, unknown> {
  return movingOf(ctx);
}

export function drawItems(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass === 'moving') {
    const blits = movingOf(ctx).get(tile.i);
    if (blits !== undefined) for (const b of blits) push(ctx, tile, b);
    return;
  }
  over = null;
  under = null;
  const moving = movingOf(ctx);
  // A block shows its top and faces only: what lies in it is not drawn, as the moving pass never drew it.
  const it = (tile.mask & CUT_BLOCK) !== 0 ? null : ctx.scene.items(tile.i);
  if (it === null || it.entity === null) {
    moving.delete(tile.i);
    return;
  }
  const layers = itemLayers(ctx, it, tile.i);
  const lying = layers.map((l) => blitOf(ctx, l));
  if (shadowed(ctx, tile.i)) layers.forEach((l, n) => {
    if (l.first === true) shadowUnder(ctx, tile, lying[n] as Blit);
  });
  if (ctx.scene.building(tile.i) !== null) under = { i: tile.i, color: markColor(ctx, it, lying) };
  const floor = onFloor(ctx, tile.i, lying);
  const blits = it.art === true || it.artUnder === true ? artMarked(ctx, it, tile.i, floor) : floor;
  if (blits.some((b) => b.frame === null || reach(ctx.atlas, b) > STATIC_REACH_PX) || ctx.readers.map.fluidLevelAt(tile.i) > 0) {
    moving.set(tile.i, blits);
    return;
  }
  moving.delete(tile.i);
  if (overPlant(ctx, tile.i)) {
    over = { i: tile.i, blits };
    return;
  }
  still(ctx, tile, blits);
}

/** Each frame's reach, the px its opaque pixels lie left or right of its anchor at most, by atlas and frame id. */
const reachOf = new WeakMap<SpriteAtlas, Map<number, number>>();

/** How far a picture reaches to either side of its tile's anchor, world px. */
function reach(atlas: SpriteAtlas, b: Blit): number {
  const frame = b.frame as FrameRef;
  let m = reachOf.get(atlas);
  if (m === undefined) {
    m = new Map();
    reachOf.set(atlas, m);
  }
  let r = m.get(frame.id);
  if (r === undefined) {
    r = frameReach(atlas, frame);
    m.set(frame.id, r);
  }
  return r + Math.abs(b.dx);
}

/** How far a frame's opaque pixels lie left or right of its anchor at most, px. */
export function frameReach(atlas: SpriteAtlas, frame: FrameRef): number {
  const px = atlas.pixels(frame);
  let r = 0;
  for (let y = 0; y < px.height; y += 1) {
    for (let x = 0; x < px.width; x += 1) {
      if ((px.data[(y * px.width + x) * 4 + 3] as number) === 0) continue;
      r = Math.max(r, frame.anchor.x - x, x + 1 - frame.anchor.x);
    }
  }
  return r;
}

/** A tile's items kept for {@link drawItemsOver}: they lie over the tile's plant. */
let over: { readonly i: TileIndex; readonly blits: readonly Blit[] } | null = null;

/** A building's tile that items lie on, kept for {@link drawItemsOver}'s mark, with the top item's colour. */
let under: { readonly i: TileIndex; readonly color: Rgb } | null = null;

/**
 * The static pass after the tile's building and plant: the items that lie over a tree, a sapling or
 * a shrub, and the mark of the items a building covers.
 */
export function drawItemsOver(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'static') return;
  const o = over;
  const u = under;
  over = null;
  under = null;
  if (o !== null && o.i === tile.i) still(ctx, tile, o.blits);
  buildingMark(ctx, tile, u !== null && u.i === tile.i ? u.color : null);
}

/**
 * T-1181: the mark of the items a building covers, once a building: on a building of one tile, on
 * that tile when items lie there; on a larger one, on its footprint's front tile (the nearest the
 * viewer at the camera's turn) when items lie on any of its tiles, in the colour of the first top
 * item found from the front. `here` is the tile's own top item's colour, or null.
 */
function buildingMark(ctx: LayerContext, tile: LayerTile, here: Rgb | null): void {
  const map = ctx.readers.map;
  if (map.buildingAt(tile.i) === 0) return;
  const b = ctx.scene.building(tile.i);
  if (b === null) return;
  const { w, h } = footprintOf(ctx.registry, b);
  if (w * h === 1 || lookSwitch.off) {
    if (here !== null) mark(ctx, tile, here);
    return;
  }
  const tiles = footprintFromFront(ctx, tile.x - b.dx, tile.y - b.dy, w, h);
  const front = tiles[0] as readonly [number, number];
  if (front[0] !== tile.x || front[1] !== tile.y) return;
  for (const [x, y] of tiles) {
    const j = map.index(x, y, tile.z);
    if (map.buildingAt(j) !== map.buildingAt(tile.i)) continue;
    const it = ctx.scene.items(j);
    if (it === null || it.entity === null) continue;
    mark(ctx, tile, j === tile.i && here !== null ? here : markColor(ctx, it, itemLayers(ctx, it, j).map((l) => blitOf(ctx, l))));
    return;
  }
}

/** A footprint's tiles (west edge `x0`, north edge `y0`, `w × h`), the nearest the viewer at the camera's turn first. */
export function footprintFromFront(ctx: LayerContext, x0: number, y0: number, w: number, h: number): (readonly [number, number])[] {
  const out: (readonly [number, number, number, number])[] = [];
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const { u, v } = ctx.projection.viewOf(x, y);
      out.push([x, y, u + v, u]);
    }
  }
  // Nearer first (the larger u + v); of two as near, the one further to the screen's left (the smaller u).
  out.sort((a, b) => b[2] - a[2] || a[3] - b[3]);
  return out.map(([x, y]) => [x, y] as const);
}

/** Whether what lies on a tile has a shadow under it: a loose item outdoors, on ground no building, crop, plant or fluid covers. */
function shadowed(ctx: LayerContext, i: TileIndex): boolean {
  const map = ctx.readers.map;
  return map.isOutdoor(i) && ctx.scene.building(i) === null && ctx.scene.crop(i) === null && map.fluidLevelAt(i) === 0 && !overPlant(ctx, i);
}

/** T-1398: a flat dark shadow at the foot of a thing's picture, a little wider than it, on the ground under every standing picture. */
function shadowUnder(ctx: LayerContext, tile: LayerTile, b: Blit): void {
  const frame = b.frame ?? stillFrame(ctx.atlas, b.s, b.anim);
  if (frame.cut.w === 0) return;
  const w = Math.max(ISO_ITEM_SHADOW_MIN_W, frame.cut.w + ISO_ITEM_SHADOW_GROW_PX);
  const h = Math.max(ISO_ITEM_SHADOW_MIN_H, Math.round(w / 2));
  const x = Math.round(tile.sx + b.dx - frame.anchor.x + frame.cut.x + frame.cut.w / 2);
  const y = Math.round(tile.sy + b.dy - frame.anchor.y + frame.cut.y + frame.cut.h) - 2;
  ctx.flat(true);
  ctx.push({ kind: 'diamond', x, y, w, h, color: 0x000000, alpha: ISO_ITEM_SHADOW_ALPHA, fill: true });
  ctx.flat(false);
}

/** Whether a tile is a stockpile's (13's `stockpileAt`). */
function onStockpile(ctx: LayerContext, i: TileIndex): boolean {
  return ctx.readers.has('13') && ctx.readers.of<ItemsReader>('13').stockpileAt(i) !== 0;
}

/** The white a stockpile's goods are lit from: `ISO_STOCKPILE_GOODS_SHADE` of white. */
const STOCK_WHITE: Rgb = brighten(0xffffff, ISO_STOCKPILE_GOODS_SHADE);

/** A picture of goods on a stockpile's tile: its colour (white for one in its own colours) at `ISO_STOCKPILE_GOODS_SHADE`. */
function shaded(b: Blit): Blit {
  return { ...b, color: brighten(b.color ?? WHITE, ISO_STOCKPILE_GOODS_SHADE), white: STOCK_WHITE };
}

/**
 * The pictures of a tile's items as they lie on its floor, worked out when the layer is built, so no
 * frame does it again:
 *
 * - T-1187: a dark one (its colour's luminance under `CREATURE_RIM_LUMINANCE`: coal, charcoal) has a
 *   lit rim wherever it lies, as a dark creature has, and is not shaded on a stockpile;
 * - T-1182: on a stockpile's tile, every other one a step darker (`ISO_STOCKPILE_GOODS_SHADE`);
 * - T-1199: off a stockpile, one drawn in its floor's own colour (a stone dug from that rock) at
 *   `ISO_OWN_FLOOR_ITEM_LIFT` of it, so it is not lost in the floor (on a stockpile the shade sets it
 *   apart, and the two together would draw it back toward the floor's colour).
 */
function onFloor(ctx: LayerContext, i: TileIndex, lying: readonly Blit[]): readonly Blit[] {
  const stock = !lookSwitch.off && onStockpile(ctx, i);
  const floor = stock ? null : ctx.materialColor(ctx.readers.map.materialAt(i));
  let out: Blit[] | null = null;
  for (let n = 0; n < lying.length; n += 1) {
    const b = lying[n] as Blit;
    let to = b;
    if (b.color !== null) {
      const rim = rimColor(b.color, ctx.palette.color('text'));
      if (rim !== null) to = { ...b, rim };
      else if (stock) to = shaded(b);
      if (b.color === floor) to = { ...to, color: brighten(b.color, ISO_OWN_FLOOR_ITEM_LIFT) };
    } else if (stock) to = shaded(b);
    if (to !== b) (out ??= lying.slice())[n] = to;
  }
  return out ?? lying;
}

/** The colour of a tile's top item: its topmost picture's that has one of its own (a body is in its own colours), else `gray`. */
function topColor(ctx: LayerContext, blits: readonly Blit[]): Rgb {
  for (let n = blits.length - 1; n >= 0; n -= 1) {
    const c = (blits[n] as Blit).color;
    if (c !== null) return c;
  }
  return ctx.palette.color('gray');
}

/** The colour of the mark of items under a building: an artifact's gold, else the top item's own. */
function markColor(ctx: LayerContext, it: SceneItem, blits: readonly Blit[]): Rgb {
  return it.art === true || it.artUnder === true ? ctx.palette.color('artifact_gold') : topColor(ctx, blits);
}

/** The most steps of night and dark an artifact's rim and star take: it stays easy to find in an unlit hall. */
export const ARTIFACT_STEPS_MAX = 2;

/**
 * A tile's pictures with its artifact's marked: a gold rim round the artifact, the top thing or the one
 * drawn behind it; one that does not show has a star over what lies on it.
 */
function artMarked(ctx: LayerContext, it: SceneItem, i: TileIndex, blits: readonly Blit[]): readonly Blit[] {
  const next = it.more ? ctx.scene.behind(i) : null;
  const shown = it.art === true || (next !== null && next.entity !== null && ctx.readers.entities.get(next.entity, C.Item)?.art !== undefined);
  if (!shown) return [...blits, starOf(ctx, blits[blits.length - 1])];
  const gold = ctx.palette.color('artifact_gold');
  // The thing behind is drawn first ({@link itemLayers}).
  const top = next === null ? 0 : thingLayers(ctx, next, i).length;
  return blits.map((b, n) => ((n >= top) === (it.art === true) ? { ...b, rim: gold, gold: true } : b));
}

/** An artifact's star, its middle a pixel over the topmost pixel of the artifact's picture, or of what lies on it. */
function starOf(ctx: LayerContext, on: Blit | undefined): Blit {
  const star = blitOf(ctx, plain(ARTIFACT_MARK_KEY, 'idle', null));
  if (on === undefined || on.frame === null) return { ...star, dy: -8, stepsMax: ARTIFACT_STEPS_MAX };
  const head = headOf(ctx.atlas, on.frame);
  return { ...star, dx: on.dx + head.x, dy: on.dy + head.y - 1, stepsMax: ARTIFACT_STEPS_MAX };
}

/** Each frame's topmost opaque row, its middle, from the anchor, by atlas and frame id. */
const heads = new WeakMap<SpriteAtlas, Map<number, { readonly x: number; readonly y: number }>>();

/** The middle of a frame's topmost opaque row, px from its anchor: where an artifact's star goes. */
export function headOf(atlas: SpriteAtlas, frame: FrameRef): { readonly x: number; readonly y: number } {
  let kept = heads.get(atlas);
  if (kept === undefined) heads.set(atlas, kept = new Map());
  let head = kept.get(frame.id);
  if (head === undefined) {
    const px = atlas.pixels(frame);
    let n = 0;
    let sum = 0;
    let y = 0;
    for (; y < px.height; y += 1) {
      for (let x = 0; x < px.width; x += 1) if (px.alphaAt(x, y) > 0) { n += 1; sum += x; }
      if (n > 0) break;
    }
    head = n === 0 ? { x: 0, y: 0 } : { x: Math.round(sum / n) - frame.anchor.x, y: y - frame.anchor.y };
    kept.set(frame.id, head);
  }
  return head;
}

/** The mark of the items under a building (`mark:items`, at the tile's front corner, inside its diamond) in the top item's colour, lit as the tile. */
function mark(ctx: LayerContext, tile: LayerTile, color: Rgb): void {
  ctx.sprite(tile, ITEMS_MARK_KEY, tile.sx, tile.sy, { tint: color });
}

/** Still pictures in the static layer. */
function still(ctx: LayerContext, tile: LayerTile, blits: readonly Blit[]): void {
  for (const b of blits) push(ctx, tile, b);
}

/** Whether the items lie over the tile's tree, sapling or shrub: it holds one and no building (a building covers its tile's items). */
function overPlant(ctx: LayerContext, i: TileIndex): boolean {
  const map = ctx.readers.map;
  const kind = map.kindAt(i);
  if (kind !== TileKind.Tree && kind !== TileKind.Sapling && kind !== TileKind.Shrub) return false;
  return map.buildingAt(i) === 0 || ctx.scene.building(i) === null;
}

/**
 * 13's render-dirty generation, asked once a frame: the chunks whose loose items changed since the
 * cache last asked are drawn again, each on its own level only (an item is drawn on the level it
 * lies on and changes what no other level shows). A cache's first look (or a new items reader)
 * marks every chunk.
 */
registerDirtyPoll(() => {
  let reader: ItemsReader | null = null;
  let generation = -1;
  return (readers, marks) => {
    if (!readers.has('13')) return;
    const r = readers.of<ItemsReader>('13');
    if (r !== reader) {
      reader = r;
      generation = -1;
    }
    const changes = r.renderChangesSince(generation);
    generation = changes.generation;
    if (changes.chunks.length === 0) return;
    const cols = Math.ceil(readers.map.w / CHUNK_SIZE);
    const perLevel = cols * Math.ceil(readers.map.h / CHUNK_SIZE);
    for (const c of changes.chunks) {
      const cx = (c % perLevel) % cols;
      const cy = Math.floor((c % perLevel) / cols);
      const z = Math.floor(c / perLevel);
      marks.level(cx, cy, z);
      markAcross(readers.map, cx, cy, z, marks);
    }
  };
});

/**
 * T-1181: a building's mark lies on its front tile and says what lies on any of its tiles, so a
 * change of items in one chunk changes the mark of a building that reaches over the chunk's edge:
 * each chunk such a building reaches into (found from the chunk's edge tiles and their neighbours
 * across it, the same building's) is drawn again on that level too.
 */
function markAcross(map: MapReader, cx: number, cy: number, z: number, marks: DirtyMarks): void {
  const x0 = cx * CHUNK_SIZE;
  const y0 = cy * CHUNK_SIZE;
  const x1 = Math.min(map.w, x0 + CHUNK_SIZE) - 1;
  const y1 = Math.min(map.h, y0 + CHUNK_SIZE) - 1;
  for (let y = y0; y <= y1; y += 1) {
    const edgeRow = y === y0 || y === y1;
    for (let x = x0; x <= x1; x += edgeRow || x === x1 ? 1 : x1 - x0) {
      const b = map.buildingAt(map.index(x, y, z));
      if (b === 0) continue;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if ((nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) || !map.inBounds(nx, ny, z)) continue;
          if (map.buildingAt(map.index(nx, ny, z)) === b) marks.level(Math.floor(nx / CHUNK_SIZE), Math.floor(ny / CHUNK_SIZE), z);
        }
      }
    }
  }
}

/** What a row is drawn as, worked out once per atlas. */
interface RowLook {
  readonly own: SpriteKey;
  /** The row's own colour, or null for its material's. */
  readonly fg: Rgb | null;
  readonly container: boolean;
  readonly stackable: boolean;
  /** Its pile picture: the key and the animation. */
  readonly pile: readonly [SpriteKey, string];
}

const looks = new WeakMap<SpriteAtlas, (RowLook | null)[]>();

/** The look of an items row by registry index, or null for no row. */
function rowLook(ctx: LayerContext, type: number): RowLook | null {
  let byType = looks.get(ctx.atlas);
  if (byType === undefined) {
    byType = [];
    looks.set(ctx.atlas, byType);
  }
  const hit = byType[type];
  if (hit !== undefined) return hit;
  const row = ctx.registry.table<ItemRowLike>('items').byIndex(type);
  const look: RowLook | null =
    row === undefined
      ? null
      : {
          own: `item:${row.id}`,
          fg: ctx.atlas.resolve(`item:${row.id}`).fg,
          container: row.containerClass !== undefined && row.category.startsWith('container'),
          stackable: row.stack > 1,
          pile: pileOf(ctx, row.id),
        };
  byType[type] = look;
  return look;
}

/** The pictures a tile's items are drawn as, bottom first: the next thing behind (several lie there), then the top one. */
export function itemLayers(ctx: LayerContext, it: SceneItem, tileIndex: number): ItemLayer[] {
  const out: ItemLayer[] = [];
  if (it.entity === null) return out;
  const next = it.more ? ctx.scene.behind(tileIndex) : null;
  if (next !== null) for (const l of thingLayers(ctx, next, tileIndex)) out.push({ ...l, dx: l.dx + HEAP_OFFSET[0], dy: l.dy + HEAP_OFFSET[1] });
  for (const l of thingLayers(ctx, it, tileIndex)) out.push(l);
  return out;
}

/** The pictures of one thing on a tile (an item, or the container it lies in), bottom first. */
function thingLayers(ctx: LayerContext, it: SceneItem, tileIndex: number): ItemLayer[] {
  const out: ItemLayer[] = [];
  if (it.entity === null) return out;
  // An item in a container shows as the container (13: a container is hauled with what it holds).
  let entity: EntityId = it.entity;
  let type = it.type;
  let material = it.material;
  let units = it.units;
  if (it.inContainer && ctx.readers.has('13')) {
    const reader = ctx.readers.of<ItemsReader>('13');
    const holder = reader.containerOf(entity);
    const held = holder === 0 ? undefined : reader.get(holder);
    if (held !== undefined) {
      entity = holder;
      type = held.type;
      material = held.material;
      units = held.count;
    }
  }
  const look = rowLook(ctx, type);
  if (look === null) return out;
  const tint = look.fg ?? ctx.materialColor(material);
  const dead = it.refuse === null || it.inContainer ? null : refuseLayers(ctx, it.refuse, entity, tileIndex, look.own, tint);
  if (dead !== null) for (const d of dead) out.push(d);
  else if (look.container) {
    const full = (ctx.readers.entities.get(entity, C.Container)?.contents.length ?? 0) > 0;
    out.push(plain(look.own, full ? 'full' : 'idle', tint));
  } else if (units > 1 && look.stackable) out.push(plain(look.pile[0], look.pile[1], tint));
  else out.push(strewn(ctx, look.own, tint, tileIndex));
  const at = out.findIndex((l) => l.anim !== 'stain');
  if (at >= 0) out[at] = { ...(out[at] as ItemLayer), first: true };
  return out;
}

/**
 * One item lying alone: its `idle`, or, when its sprite has `strewn` pictures (a spent arrow or
 * bolt, so the shots on the ground lie every way; a garment laid flat), the one of them the tile's
 * hash picks.
 */
function strewn(ctx: LayerContext, own: SpriteKey, tint: Rgb, tileIndex: number): ItemLayer {
  const count = ctx.atlas.resolve(own).def?.frames['strewn'] ?? 0;
  if (count === 0) return plain(own, 'idle', tint);
  // Past the bits that pick a blood stain's picture, so a shot does not lie the same way on every stain alike.
  return { ...plain(own, 'strewn', tint), frame: (ctx.scene.variant(ctx.readers.map, tileIndex) >>> 3) % count };
}

/** A stack's pile: the row's own pile picture, its sprite's `pile` state, or the rest of `pile:<id>`'s chain (the generic pile). */
function pileOf(ctx: LayerContext, id: string): readonly [SpriteKey, string] {
  const pile = `pile:${id}`;
  if (ctx.atlas.resolve(pile).coverage === 'own') return [pile, 'idle'];
  const own = `item:${id}`;
  const def = ctx.atlas.resolve(own).def;
  if (def !== null && def.frames['pile'] !== undefined) return [own, 'pile'];
  return [pile, 'idle'];
}

/**
 * Refuse as itself: a corpse or a skeleton by what it was, a body part in red, a rotten thing with
 * its flies moving; null for remains that carry no species (the row's own picture is drawn).
 */
function refuseLayers(ctx: LayerContext, refuse: NonNullable<SceneItem['refuse']>, entity: EntityId, tileIndex: number, own: SpriteKey, tint: Rgb): ItemLayer[] | null {
  if (refuse === 'part') return [{ ...plain(own, 'idle', ctx.palette.color('corpse_red')), force: true }];
  // 18 § Mist nights: a bog body is one of the drowned, lying.
  if (refuse === 'bog_body') return ctx.hasArt('creature:drowned_dead') ? [plain('creature:drowned_dead', 'lying', null)] : null;
  if (refuse === 'rotten') return [{ ...plain(own, 'idle', tint), animated: true }];
  const corpse = ctx.readers.entities.get(entity, C.Corpse);
  if (corpse === undefined) return null;
  const species = ctx.registry.table<CreatureRowLike>('creatures').byIndex(corpse.species);
  if (species === undefined) return null;
  if (refuse === 'skeleton') {
    const bones = skeletonKey(species.plan);
    return ctx.hasArt(bones) ? [plain(bones, 'idle', ctx.palette.color('bone_white'))] : null;
  }
  const out: ItemLayer[] = [];
  const stain = bloodStainKey(ctx.scene.variant(ctx.readers.map, tileIndex));
  if (ctx.hasArt(stain)) out.push(plain(stain, 'stain', ctx.palette.color('corpse_red')));
  const dwarf = corpse.dwarfName === null ? null : dwarfRemains(ctx, corpse.dwarfName, species.id, corpse.wornItems);
  return out.concat(dwarf ?? [plain(`creature:${species.id}`, 'lying', null)]);
}

/** The grey a dead dwarf's colours are drawn toward. */
const PALLOR: Rgb = 0x8c8c8c;

/**
 * A dead dwarf as the creatures layer draws a fallen one: the body in its looks, its worn gear, its
 * hair, every colour drawn toward grey by `ISO_CORPSE_PALLOR` (one out cold keeps its colours).
 */
function dwarfRemains(ctx: LayerContext, name: string, speciesId: string, worn: readonly EntityId[]): ItemLayer[] | null {
  const looks = dwarfLayers(appearanceOf(name, speciesId), false);
  if (!looks.every((l) => ctx.hasArt(l.key))) return null;
  const rows = ctx.registry.table<{ id: string }>('items');
  const colorOf = new Map<string, Rgb>();
  const ids: string[] = [];
  for (const id of worn) {
    const item = ctx.readers.entities.get(id, C.Item);
    const row = item === undefined ? undefined : rows.byIndex(item.type)?.id;
    if (item === undefined || row === undefined) continue;
    ids.push(row);
    colorOf.set(row, pale(ctx.materialColor(item.material)));
  }
  const gear = gearStack(ids).filter((g) => ctx.hasArt(g.key));
  const layer = (g: (typeof gear)[number]): ItemLayer => plain(g.key, 'lying', colorOf.get(g.item) ?? null);
  const body = looks.map((l) => plain(l.key, 'lying', pale(l.color)));
  const [skin, clothes, ...hair] = body;
  return [skin as ItemLayer, clothes as ItemLayer, ...gear.filter((g) => g.group === 'worn').map(layer), ...hair, ...gear.filter((g) => g.group === 'helm').map(layer), ...gear.filter((g) => g.group === 'held').map(layer)];
}

/** A dead creature's colour drawn toward grey by `ISO_CORPSE_PALLOR`: its pallor (the creatures layer's carried body too). */
export function pale(color: Rgb): Rgb {
  return blend(color, PALLOR, ISO_CORPSE_PALLOR);
}

function plain(key: SpriteKey, anim: string, tint: Rgb | null, dx = 0, dy = 0): ItemLayer {
  return { key, anim, dx, dy, tint, force: false, animated: false };
}

/** The first frames drawn, per atlas, by sprite and animation. */
const stills = new WeakMap<SpriteAtlas, Map<ResolvedSprite, Map<string, FrameRef>>>();

/** A sprite's first frame of an animation at facing 0, or its frame `n`. */
function stillFrame(atlas: SpriteAtlas, s: ResolvedSprite, anim: string, n = 0): FrameRef {
  let bySprite = stills.get(atlas);
  if (bySprite === undefined) {
    bySprite = new Map();
    stills.set(atlas, bySprite);
  }
  let byAnim = bySprite.get(s);
  if (byAnim === undefined) {
    byAnim = new Map();
    bySprite.set(s, byAnim);
  }
  const at = n === 0 ? anim : `${anim}/${n}`;
  let frame = byAnim.get(at);
  if (frame === undefined) {
    frame = atlas.frame(s, anim, n * ISO_FRAME_MS, 0);
    byAnim.set(at, frame);
  }
  return frame;
}

const WHITE: Rgb = 0xffffff;

/** A picture's sprite, still frame and colour before the light. */
function blitOf(ctx: LayerContext, l: ItemLayer): Blit {
  const s = ctx.atlas.resolve(l.key);
  const color: Rgb | null = s.tint === 'none' && !l.force ? null : l.force ? l.tint : (s.fg ?? l.tint ?? WHITE);
  return { s, anim: l.anim, frame: l.animated ? null : stillFrame(ctx.atlas, s, l.anim, l.frame), color, dx: l.dx, dy: l.dy, white: WHITE, rim: null };
}

/** One picture, at facing 0, lit as its tile; one on the animation clock at the frame's time. */
function push(ctx: LayerContext, tile: LayerTile, b: Blit): void {
  const frame = b.frame ?? ctx.atlas.frame(b.s, b.anim, ctx.animMs, 0);
  let c = b.color;
  const warm = tile.light ?? 0;
  const steps = b.stepsMax === undefined ? tile.steps : Math.min(tile.steps, b.stepsMax);
  if (steps > 0 || warm > 0) c = ctx.palette.lit(c ?? WHITE, steps, warm);
  if (c === WHITE) c = null;
  // A frame with layers of its own colour (a spent shot's head and fletching) carries the light step alone for them.
  const layered = frame.accent !== undefined || frame.glow !== undefined;
  const lit = tile.steps > 0 || warm > 0 ? ctx.palette.lit(b.white, tile.steps, warm) : b.white;
  const light = layered ? { light: lit === WHITE ? null : lit } : {};
  if (b.rim === null) {
    ctx.push({ kind: 'sprite', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, ...light, alpha: 1 });
    return;
  }
  // T-1187: a dark item's rim, lit as the tile, as a dark creature's; an artifact's stays bright.
  const dark = b.gold === true ? Math.min(tile.steps, ARTIFACT_STEPS_MAX) : tile.steps;
  const rim = dark > 0 || warm > 0 ? ctx.palette.lit(b.rim, dark, warm) : b.rim;
  ctx.push({ kind: 'sprite', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, ...light, rim, alpha: 1 });
}
