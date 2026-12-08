/**
 * The items layer of the graphical map (23 § Graphical mode › Items): the top item of a tile lying
 * on its floor, its pile, its container's state, the small heap behind it when several lie there,
 * and the dead: a corpse, a skeleton, a body part and a rotten thing.
 *
 * - **What** lies on a tile is the scene's (`SceneLayers.items`: 23 step 5's top item, corpses
 *   first, then the highest value); this layer only draws it.
 * - **Static pass.** Items are drawn into the chunk's cached layer, in painter's order with the
 *   terrain round them. 13 has no event for an item lifted, dropped, stored or taken out, so the
 *   layer polls 13's render-dirty generation once a frame (`items.renderChangesSince`) and marks
 *   the chunk columns whose loose items changed; a cached layer is drawn again only then.
 * - **Moving pass.** Two kinds of tile keep their items with the moving pictures, drawn every
 *   frame after the level's cached layers and covered by the occluders in front of them as a
 *   creature is: a tile whose top item moves (a rotten thing's flies), and a tile with a building,
 *   whose items are drawn over it. The static pass records those tiles; the moving pass looks up
 *   no other tile's items.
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
import { CHUNK_SIZE } from '@core/constants';
import type { MapReader } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { Rgb } from '../../palette';
import type { SceneItem } from '../../scene/types';
import { appearanceOf } from '../../sprites/appearance';
import { dwarfLayers } from '../../sprites/art/creatures-humanoid';
import { bloodStainKey, skeletonKey } from '../../sprites/art/effects';
import { gearStack } from '../../sprites/art/gear-layers';
import { GENERIC_HEAP_KEY, GENERIC_PILE_KEY } from '../../sprites/art/items-base';
import type { FrameRef, ResolvedSprite, SpriteAtlas } from '../../sprites/atlas';
import type { SpriteKey } from '../../sprites/keys';
import { registerDirtyPoll } from '../layer-cache';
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
 * The tiles whose items the moving pass draws, by map: written by the static pass whenever it
 * builds a tile, so they hold what the last build of each tile found (a cached layer is built
 * again whenever its tiles' items change).
 */
const movingTiles = new WeakMap<MapReader, Set<TileIndex>>();

function movingOf(ctx: LayerContext): Set<TileIndex> {
  let set = movingTiles.get(ctx.readers.map);
  if (set === undefined) {
    set = new Set();
    movingTiles.set(ctx.readers.map, set);
  }
  return set;
}

export function drawItems(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass === 'moving') {
    if (!movingOf(ctx).has(tile.i)) return;
    const it = ctx.scene.items(tile.i);
    if (it === null || it.entity === null) return;
    for (const layer of itemLayers(ctx, it, tile.i)) blit(ctx, tile, layer);
    return;
  }
  const moving = movingOf(ctx);
  const it = ctx.scene.items(tile.i);
  if (it === null || it.entity === null) {
    moving.delete(tile.i);
    return;
  }
  const layers = itemLayers(ctx, it, tile.i);
  if (layers.some((l) => l.animated) || (ctx.readers.map.buildingAt(tile.i) !== 0 && ctx.scene.building(tile.i) !== null)) {
    moving.add(tile.i);
    return;
  }
  moving.delete(tile.i);
  // An item covers a creature on a tile behind it, as it did among the moving pictures.
  ctx.occluding(true);
  for (const layer of layers) blit(ctx, tile, layer);
  ctx.occluding(false);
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

/** One picture, at facing 0, lit as its tile. */
function blit(ctx: LayerContext, tile: LayerTile, l: ItemLayer): void {
  const s = ctx.atlas.resolve(l.key);
  const frame = l.animated ? ctx.atlas.frame(s, l.anim, ctx.animMs, 0) : stillFrame(ctx.atlas, s, l.anim);
  const white: Rgb = 0xffffff;
  let c: Rgb | null = s.tint === 'none' && !l.force ? null : l.force ? l.tint : (s.fg ?? l.tint ?? white);
  if (tile.steps > 0) c = ctx.palette.dim(c ?? white, tile.steps);
  if (c === white) c = null;
  ctx.push({ kind: 'sprite', frame, x: tile.sx + l.dx, y: tile.sy + l.dy, tint: c, alpha: 1 });
}
