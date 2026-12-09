/**
 * The items layer of the graphical map (23 § Graphical mode › Items): the top item of a tile lying
 * on its floor, its pile, its container's state, the small heap behind it when several lie there,
 * and the dead: a corpse, a skeleton, a body part and a rotten thing.
 *
 * - **What** lies on a tile is the scene's (`SceneLayers.items`: 23 step 5's top item, corpses
 *   first, then the highest value); this layer only draws it.
 * - **Static pass.** A tile's items are drawn into the chunk's cached layer, in painter's order
 *   with the terrain round them, and marked occluders, so the renderer draws them again over a
 *   moving picture behind them as the moving pass would have ordered them. 13 has no event for an
 *   item lifted, dropped, stored or taken out, so the layer polls 13's render-dirty generation once
 *   a frame (`items.renderChangesSince`) and marks the chunk columns whose loose items changed; a
 *   cached layer is drawn again only then.
 * - **Moving pass.** A tile whose items the static layer would draw otherwise than the moving
 *   pictures do keeps them with the moving pictures, drawn every frame after the level's cached
 *   layers: a picture that moves (a rotten thing's flies), reaches out of its tile's diamond onto
 *   the tiles drawn after it (whose floors would cut it), or stands up as an occluding building
 *   does ({@link OCCLUDER_RISE_PX}); a tile shared with a building, a tree, sapling or shrub, or a
 *   fluid (the items lie over them); and a tile beside a wall, a fortification, an undiscovered
 *   block, a tree or a building (whose redraw over a static item behind it would be wrong). The
 *   static pass works their pictures out and keeps them by tile; the moving pass looks nothing up.
 * - **Pictures.** An item is its `item:<id>` sprite, whose chain falls back to its category, the
 *   generic heap and its glyph, in its row's own colour where the row names one (soap, a rune, a
 *   meal) and else in its material's. A stack of more than one unit is its pile: the row's
 *   `pile:<id>` (the goods), else its sprite's `pile` state (the gear), else `pile:generic`. A
 *   container is drawn `full` while it holds something. An item has no facing: facing 0 at every
 *   turn. Several items on the tile add `item:generic` in `gray` behind the top one.
 * - **The dead.** A corpse is its species' `lying` picture over a blood stain (a dwarf's in its
 *   looks and worn gear, as the creatures layer draws it); a skeleton is its body plan's bones
 *   (`skeleton:<plan>`); a body part is its picture in `corpse_red`; a rotten item is its row's,
 *   `rot_green` with its flies, which move on the animation clock. Each falls back to the row's own
 *   picture when the remains carry no species.
 * - A charge packed on a face is the buildings layer's; an item inside a building's container is
 *   not on the tile, and the building shows.
 */

import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { CHUNK_SIZE } from '@core/constants';
import type { MapReader } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { ISO_TILE_H, ISO_TILE_W } from '../../constants';
import type { Rgb } from '../../palette';
import type { SceneItem } from '../../scene/types';
import { appearanceOf } from '../../sprites/appearance';
import { dwarfLayers } from '../../sprites/art/creatures-humanoid';
import { bloodStainKey, skeletonKey } from '../../sprites/art/effects';
import { gearStack } from '../../sprites/art/gear-layers';
import { GENERIC_HEAP_KEY, GENERIC_PILE_KEY } from '../../sprites/art/items-base';
import type { FrameRef, ResolvedSprite, SpriteAtlas } from '../../sprites/atlas';
import type { SpriteKey } from '../../sprites/keys';
import { inDiamond } from '../draw-list';
import { registerDirtyPoll } from '../layer-cache';
import { OCCLUDER_RISE_PX } from './buildings';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';

/** Where the small heap of a tile with several items lies, world px from the tile's top centre: behind the top one. */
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
  /** On the animation clock (a rotten thing's flies); else its first frame. */
  readonly animated: boolean;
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

export function drawItems(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass === 'moving') {
    const blits = movingOf(ctx).get(tile.i);
    if (blits !== undefined) for (const b of blits) push(ctx, tile, b);
    return;
  }
  const moving = movingOf(ctx);
  const it = ctx.scene.items(tile.i);
  if (it === null || it.entity === null) {
    moving.delete(tile.i);
    return;
  }
  const blits = itemLayers(ctx, it, tile.i).map((l) => blitOf(ctx, l));
  if (blits.some((b) => b.frame === null || overreaches(ctx.atlas, b) || rise(ctx.atlas, b) >= OCCLUDER_RISE_PX) || sharesTile(ctx, tile.i) || besideRaised(ctx, tile)) {
    moving.set(tile.i, blits);
    return;
  }
  moving.delete(tile.i);
  // A low item covers the moving pictures on the tiles behind it, as it did among them.
  ctx.occluding(true);
  for (const b of blits) push(ctx, tile, b);
  ctx.occluding(false);
}

/**
 * Whether the tile holds something drawn after its items in the static layer that the items are
 * drawn over: a building, a tree, sapling or shrub, or a fluid (whose moving surface would cover
 * them).
 */
function sharesTile(ctx: LayerContext, i: TileIndex): boolean {
  const map = ctx.readers.map;
  const kind = map.kindAt(i);
  if (kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub) return true;
  if (map.fluidLevelAt(i) > 0) return true;
  return map.buildingAt(i) !== 0 && ctx.scene.building(i) !== null;
}

/**
 * Whether a tile round it holds a raised static picture that is drawn again over the moving
 * pictures behind it (a wall, a fortification, an undiscovered block, a tree, a building): an item
 * next to one is drawn with the moving pictures, so the renderer covers it as it covers a creature.
 * A static item is drawn again over a creature behind it, which would put it over such a picture in
 * front of it. All eight neighbours are asked, so the answer holds at every turn.
 */
function besideRaised(ctx: LayerContext, tile: LayerTile): boolean {
  const map = ctx.readers.map;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx === 0 && dy === 0) || !map.inBounds(tile.x + dx, tile.y + dy, tile.z)) continue;
      const n = map.index(tile.x + dx, tile.y + dy, tile.z);
      const kind = map.kindAt(n);
      if (kind === TileKind.Wall || kind === TileKind.Fortification || kind === TileKind.Tree) return true;
      if ((map.flagsAt(n) & TileFlag.Discovered) === 0 || map.buildingAt(n) !== 0) return true;
    }
  }
  return false;
}

/** Each frame's topmost opaque row above its anchor, by atlas and frame id. */
const topOf = new WeakMap<SpriteAtlas, Map<number, number>>();

/** How many px a picture rises above the top corner of its tile's diamond (the buildings layer's measure of an occluder). */
function rise(atlas: SpriteAtlas, b: Blit): number {
  const frame = b.frame as FrameRef;
  let m = topOf.get(atlas);
  if (m === undefined) {
    m = new Map();
    topOf.set(atlas, m);
  }
  let top = m.get(frame.id);
  if (top === undefined) {
    const px = atlas.pixels(frame);
    let row = px.height;
    for (let y = 0; y < px.height && row === px.height; y += 1) {
      for (let x = 0; x < px.width; x += 1) {
        if ((px.data[(y * px.width + x) * 4 + 3] as number) > 0) {
          row = y;
          break;
        }
      }
    }
    top = frame.anchor.y - row;
    m.set(frame.id, top);
  }
  return top - b.dy - ISO_TILE_H / 2;
}

/** Whether each frame, at each offset, reaches past its tile ({@link overreaches}), by atlas and frame id. */
const pastOf = new WeakMap<SpriteAtlas, Map<number, Map<string, boolean>>>();

/**
 * Whether a picture at its offset has an opaque pixel outside its tile's diamond where a tile drawn
 * after it lies: below the diamond's middle (the tiles in front) or right of it (the next tile of
 * its row). Such a picture would be cut by those tiles' floors in the static layer, so it is drawn
 * with the moving pictures.
 */
function overreaches(atlas: SpriteAtlas, b: Blit): boolean {
  const frame = b.frame as FrameRef;
  let byFrame = pastOf.get(atlas);
  if (byFrame === undefined) {
    byFrame = new Map();
    pastOf.set(atlas, byFrame);
  }
  let byOffset = byFrame.get(frame.id);
  if (byOffset === undefined) {
    byOffset = new Map();
    byFrame.set(frame.id, byOffset);
  }
  const key = `${b.dx},${b.dy}`;
  const hit = byOffset.get(key);
  if (hit !== undefined) return hit;
  const px = atlas.pixels(frame);
  let past = false;
  for (let y = 0; y < px.height && !past; y += 1) {
    for (let x = 0; x < px.width; x += 1) {
      if ((px.data[(y * px.width + x) * 4 + 3] as number) === 0) continue;
      const wx = x - frame.anchor.x + b.dx;
      const wy = y - frame.anchor.y + b.dy;
      if (inDiamond(wx, wy, 0, 0, ISO_TILE_W, ISO_TILE_H)) continue;
      if (wy + 0.5 > 0 || wx + 0.5 > ISO_TILE_W / 2) {
        past = true;
        break;
      }
    }
  }
  byOffset.set(key, past);
  return past;
}

/**
 * 13's render-dirty generation, asked once a frame: the chunk columns whose loose items changed
 * since the cache last asked are drawn again. A cache's first look (or a new items reader) marks
 * every column.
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
    for (const c of changes.chunks) marks.chunk(c % cols, Math.floor(c / cols));
  };
});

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

/** The pictures a tile's items are drawn as, bottom first. */
export function itemLayers(ctx: LayerContext, it: SceneItem, tileIndex: number): ItemLayer[] {
  const out: ItemLayer[] = [];
  if (it.entity === null) return out;
  if (it.more) out.push(plain(GENERIC_HEAP_KEY, 'idle', ctx.palette.color('gray'), HEAP_OFFSET[0], HEAP_OFFSET[1]));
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
  else out.push(plain(look.own, 'idle', tint));
  return out;
}

/** A stack's pile: the row's own pile picture, its sprite's `pile` state, or the generic pile. */
function pileOf(ctx: LayerContext, id: string): readonly [SpriteKey, string] {
  const pile = `pile:${id}`;
  if (ctx.hasArt(pile)) return [pile, 'idle'];
  const own = `item:${id}`;
  const def = ctx.atlas.resolve(own).def;
  if (def !== null && def.frames['pile'] !== undefined) return [own, 'pile'];
  return [GENERIC_PILE_KEY, 'idle'];
}

/**
 * Refuse as itself: a corpse or a skeleton by what it was, a body part in red, a rotten thing with
 * its flies moving; null for remains that carry no species (the row's own picture is drawn).
 */
function refuseLayers(ctx: LayerContext, refuse: NonNullable<SceneItem['refuse']>, entity: EntityId, tileIndex: number, own: SpriteKey, tint: Rgb): ItemLayer[] | null {
  if (refuse === 'part') return [{ ...plain(own, 'idle', ctx.palette.color('corpse_red')), force: true }];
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

/** A dead dwarf as the creatures layer draws a fallen one: the body in its looks, its worn gear, its hair. */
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
    colorOf.set(row, ctx.materialColor(item.material));
  }
  const gear = gearStack(ids).filter((g) => ctx.hasArt(g.key));
  const layer = (g: (typeof gear)[number]): ItemLayer => plain(g.key, 'lying', colorOf.get(g.item) ?? null);
  const body = looks.map((l) => plain(l.key, 'lying', l.color));
  const [skin, clothes, ...hair] = body;
  return [skin as ItemLayer, clothes as ItemLayer, ...gear.filter((g) => g.group === 'worn').map(layer), ...hair, ...gear.filter((g) => g.group === 'helm').map(layer), ...gear.filter((g) => g.group === 'held').map(layer)];
}

function plain(key: SpriteKey, anim: string, tint: Rgb | null, dx = 0, dy = 0): ItemLayer {
  return { key, anim, dx, dy, tint, force: false, animated: false };
}

/** The first frames drawn, per atlas, by sprite and animation. */
const stills = new WeakMap<SpriteAtlas, Map<ResolvedSprite, Map<string, FrameRef>>>();

/** A sprite's first frame of an animation at facing 0. */
function stillFrame(atlas: SpriteAtlas, s: ResolvedSprite, anim: string): FrameRef {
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
  let frame = byAnim.get(anim);
  if (frame === undefined) {
    frame = atlas.frame(s, anim, 0, 0);
    byAnim.set(anim, frame);
  }
  return frame;
}

/** A picture's sprite, still frame and colour before the light. */
function blitOf(ctx: LayerContext, l: ItemLayer): Blit {
  const s = ctx.atlas.resolve(l.key);
  const color: Rgb | null = s.tint === 'none' && !l.force ? null : l.force ? l.tint : (s.fg ?? l.tint ?? WHITE);
  return { s, anim: l.anim, frame: l.animated ? null : stillFrame(ctx.atlas, s, l.anim), color, dx: l.dx, dy: l.dy };
}

const WHITE: Rgb = 0xffffff;

/** One picture, at facing 0, lit as its tile; one on the animation clock at the frame's time. */
function push(ctx: LayerContext, tile: LayerTile, b: Blit): void {
  const frame = b.frame ?? ctx.atlas.frame(b.s, b.anim, ctx.animMs, 0);
  let c = b.color;
  if (tile.steps > 0) c = ctx.palette.dim(c ?? WHITE, tile.steps);
  if (c === WHITE) c = null;
  ctx.push({ kind: 'sprite', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, alpha: 1 });
}
