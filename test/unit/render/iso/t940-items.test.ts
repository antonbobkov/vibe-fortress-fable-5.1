/**
 * T-940: the items layer of the graphical map (23 § Graphical mode › Items). A flat test world with
 * items spawned on it, drawn by the real renderer; the level's sprites (its static layers, then its
 * moving pass, as the backends draw them) are read back by the frames of the keys they show.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C, type Corpse, type Item } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_ITEM_SHADOW_ALPHA, ISO_ITEM_SHADOW_GROW_PX, ISO_ITEM_SHADOW_MIN_W } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DiamondOp, DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { drawItems, HEAP_OFFSET, itemLayers } from '@render/iso/layers/items';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer, type LayerContext, type LayerTile } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { SceneItem } from '@render/scene/types';
import { appearanceOf } from '@render/sprites/appearance';
import { dwarfLayers } from '@render/sprites/art/creatures-humanoid';
import { GENERIC_HEAP_KEY, GENERIC_PILE_KEY } from '@render/sprites/art/items-base';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;
const X = 20;
const Y = 20;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

/** Every frame id of one animation of a key (every frame, every facing). */
function framesOf(key: string, anim = 'idle'): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  const count = s.def?.frames[anim] ?? 1;
  for (let f = 0; f < count; f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  return out;
}

class Items {
  readonly w = new TestWorld({ seed: 't940-items', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  at(dx: number, dy: number): TileIndex {
    return this.w.index(X + dx, Y + dy, Z);
  }

  item(type: string, material: string, dx: number, dy: number, count = 1): EntityId {
    return this.w.spawnItem(type, material, this.at(dx, dy), count);
  }

  /** A corpse of `species` (a dwarf's when `dwarfName` is given). */
  corpse(species: string, dx: number, dy: number, dwarfName: string | null = null, wornItems: EntityId[] = []): EntityId {
    const id = this.item('corpse', 'granite', dx, dy);
    const corpse: Corpse = { species: registry.table('creatures').index(species), diedTick: 0, wornItems, dwarfName };
    this.w.game.world.entities.add(id, C.Corpse, corpse);
    return id;
  }

  build(options: { turn?: number; animMs?: number; dx?: number; dy?: number } = {}): DrawList {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(options.turn ?? 0));
    camera.centreOn(X + (options.dx ?? 0), Y + (options.dy ?? 0), Z);
    const animMs = options.animMs ?? 0;
    return this.renderer.build({ readers: this.w.readers, view: { reducedMotion: animMs === 0 }, camera, marks: [], animMs });
  }

  /** The anchor of a tile's pictures in world px at a turn. */
  anchor(dx: number, dy: number, turn = 0): { sx: number; sy: number } {
    const camera = new IsoCamera(this.w.readers.map);
    camera.turnBy(toTurn(turn));
    const { u, v } = camera.projection.viewOf(X + dx, Y + dy);
    return camera.projection.projectView(u + 0.5, v + 0.5, Z);
  }
}

function moving(list: DrawList): readonly DrawOp[] {
  return list.levels.find((l) => l.z === Z)?.moving ?? [];
}

function staticOps(list: DrawList): readonly DrawOp[] {
  return list.levels.find((l) => l.z === Z)?.layers.flatMap((l) => l.ops) ?? [];
}

/** The level's ops in the order they are drawn: its static layers, then its moving pass. */
function drawn(list: DrawList): readonly DrawOp[] {
  return [...staticOps(list), ...moving(list)];
}

/** The sprites drawn at a tile's anchor (plus an offset) showing a frame of `key`'s `anim`. */
function spritesAt(list: DrawList, at: { sx: number; sy: number }, key: string, anim = 'idle', offset: readonly [number, number] = [0, 0], ops: readonly DrawOp[] = drawn(list)): SpriteOp[] {
  const ids = framesOf(key, anim);
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id) && op.x === at.sx + offset[0] && op.y === at.sy + offset[1]);
}

describe('T-940 the items layer', () => {
  it('a corpse beats a sword on the same tile: the species lying over a stain, the sword behind it (T-1179)', () => {
    const s = new Items();
    s.item('short_sword', 'iron', 0, 0);
    s.corpse('wolf', 0, 0);
    const list = s.build();
    const at = s.anchor(0, 0);
    expect(spritesAt(list, at, 'creature:wolf', 'lying')).toHaveLength(1);
    expect(spritesAt(list, at, 'item:short_sword')).toHaveLength(0);
    expect(spritesAt(list, at, GENERIC_HEAP_KEY, 'idle', HEAP_OFFSET)).toHaveLength(0);
    expect(spritesAt(list, at, 'item:short_sword', 'idle', HEAP_OFFSET)).toHaveLength(1);
    // The sword is drawn behind (before) the corpse, the stain under it.
    const ops = drawn(list);
    const heap = ops.indexOf(spritesAt(list, at, 'item:short_sword', 'idle', HEAP_OFFSET)[0] as SpriteOp);
    const wolf = ops.indexOf(spritesAt(list, at, 'creature:wolf', 'lying')[0] as SpriteOp);
    const stains = [0, 1, 2].flatMap((n) => spritesAt(list, at, `fx:blood/${n}`, 'stain'));
    expect(stains).toHaveLength(1);
    expect(heap).toBeLessThan(ops.indexOf(stains[0] as SpriteOp));
    expect(ops.indexOf(stains[0] as SpriteOp)).toBeLessThan(wolf);
    // Alone, the sword is drawn, in iron's colour.
    const t = new Items();
    t.item('short_sword', 'iron', 0, 0);
    const sword = spritesAt(t.build(), t.anchor(0, 0), 'item:short_sword');
    expect(sword).toHaveLength(1);
    expect(sword[0]?.tint).toBe(palette.color(registry.table<{ id: string; color: string }>('materials').byId('iron')?.color as string));
  });

  it('a stack draws its pile: the goods row\'s own, the gear sprite\'s pile state, else the generic pile; one unit is the item', () => {
    const s = new Items();
    s.item('stone_block', 'granite', 0, 0, 5);
    s.item('arrow', 'oak', 2, 0, 20);
    s.item('soap', 'tallow', 4, 0, 6);
    s.item('arrow', 'oak', 6, 0, 1);
    const list = s.build({ dx: 3 });
    expect(spritesAt(list, s.anchor(0, 0), 'pile:stone_block')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(0, 0), 'item:stone_block')).toHaveLength(0);
    expect(spritesAt(list, s.anchor(2, 0), 'item:arrow', 'pile')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(4, 0), GENERIC_PILE_KEY)).toHaveLength(1);
    // One arrow lies spent, as one of its `strewn` ways (T-1073).
    expect(spritesAt(list, s.anchor(6, 0), 'item:arrow', 'strewn')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(6, 0), 'item:arrow', 'pile')).toHaveLength(0);
    expect(framesOf('item:arrow', 'pile')).not.toEqual(framesOf('item:arrow'));
  });

  it('a named-colour row (soap) is drawn in its colour, a granite block in granite\'s, its pile too', () => {
    const s = new Items();
    s.item('soap', 'tallow', 0, 0);
    s.item('soap', 'tallow', 2, 0, 6);
    s.item('stone_block', 'granite', 4, 0);
    s.item('stone_block', 'granite', 6, 0, 5);
    const list = s.build({ dx: 3 });
    const soap = palette.color('soap_white');
    const granite = palette.color(registry.table<{ id: string; color: string }>('materials').byId('granite')?.color as string);
    expect(soap).not.toBe(granite);
    expect(spritesAt(list, s.anchor(0, 0), 'item:soap')[0]?.tint).toBe(soap);
    expect(spritesAt(list, s.anchor(2, 0), GENERIC_PILE_KEY)[0]?.tint).toBe(soap);
    expect(spritesAt(list, s.anchor(4, 0), 'item:stone_block')[0]?.tint).toBe(granite);
    expect(spritesAt(list, s.anchor(6, 0), 'pile:stone_block')[0]?.tint).toBe(granite);
  });

  it('a container is drawn full while it holds something, open and empty otherwise', () => {
    const s = new Items();
    s.item('barrel', 'oak', 0, 0);
    const full = s.item('barrel', 'oak', 2, 0);
    s.w.spawnItem('drink', 'oak', { containerId: full }, 5);
    s.item('bag', 'leather', 4, 0);
    const sack = s.item('bag', 'leather', 6, 0);
    s.w.spawnItem('cloth', 'flax_cloth', { containerId: sack }, 1);
    const list = s.build({ dx: 3 });
    expect(framesOf('item:barrel', 'full')).not.toEqual(framesOf('item:barrel'));
    expect(spritesAt(list, s.anchor(0, 0), 'item:barrel')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(2, 0), 'item:barrel', 'full')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(4, 0), 'item:bag')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(6, 0), 'item:bag', 'full')).toHaveLength(1);
    // The contents lie in the container, not on the tile: one item, no heap.
    expect(spritesAt(list, s.anchor(2, 0), GENERIC_HEAP_KEY, 'idle', HEAP_OFFSET)).toHaveLength(0);
  });

  it('the dead: a skeleton by body plan, a dwarf in its looks and gear, a rotten thing with moving flies, a body part in red', () => {
    const s = new Items();
    const bones = s.corpse('wolf', 0, 0);
    const skeleton = registry.table('items').index('skeleton');
    s.w.game.world.entities.add(bones, C.Item, { ...(s.w.game.world.entities.get(bones, C.Item) as Item), type: skeleton });
    const helm = s.item('helm', 'iron', 2, 6);
    s.corpse('dwarf', 2, 0, 'Urist Anvilbeard', [helm]);
    s.item('rotten', 'granite', 4, 0);
    const list = s.build({ dx: 2 });
    expect(spritesAt(list, s.anchor(0, 0), 'skeleton:quadruped')).toHaveLength(1);
    for (const l of dwarfLayers(appearanceOf('Urist Anvilbeard', 'dwarf'), false)) expect(spritesAt(list, s.anchor(2, 0), l.key, 'lying')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(2, 0), 'gear:helm', 'lying')).toHaveLength(1);
    expect(spritesAt(list, s.anchor(2, 0), 'creature:dwarf', 'lying')).toHaveLength(0);
    // The flies move on the animation clock, and stand still with Reduced motion.
    const rotten = (animMs: number): number | undefined => spritesAt(s.build({ dx: 2, animMs }), s.anchor(4, 0), 'item:rotten')[0]?.frame.id;
    expect(atlas.resolve('item:rotten').def?.frames['idle']).toBe(2);
    expect(rotten(0)).not.toBe(rotten(125));
    expect(rotten(0)).toBe(rotten(250));
    expect(spritesAt(list, s.anchor(4, 0), 'item:rotten')[0]?.tint).toBe(palette.color('rot_green'));
    // A body part (no row is one yet): its picture forced to corpse red.
    const ctx = { palette, atlas, registry, readers: { has: () => false }, materialColor: () => 0x808080, hasArt: (k: string) => atlas.resolve(k).def !== null } as unknown as LayerContext;
    const part: SceneItem = { entity: 1 as EntityId, type: registry.table('items').index('raw_meat'), typeId: 'raw_meat', material: 0, units: 1, count: 1, more: false, refuse: 'part', inContainer: false, charge: null };
    expect(itemLayers(ctx, part, 0)).toEqual([{ key: 'item:raw_meat', anim: 'idle', dx: 0, dy: 0, tint: palette.color('corpse_red'), force: true, animated: false, first: true }]);
  });

  it('T-1398: a loose item outdoors lies on a flat dark shadow a little wider than it; one indoors, or under a building, does not', () => {
    const s = new Items();
    s.item('mending_draught', 'ale', 0, 0);
    s.item('mending_draught', 'ale', 2, 0);
    s.item('mending_draught', 'ale', 4, 0);
    s.corpse('dwarf', 6, 0, 'Urist Anvilbeard');
    s.w.map.setFlag(s.at(2, 0), TileFlag.Outdoor, false);
    s.w.build('table', s.at(4, 0), 'oak');
    const list = s.build({ dx: 3 });
    const shadows = (dx: number): DiamondOp[] => {
      const at = s.anchor(dx, 0);
      return drawn(list).filter((op): op is DiamondOp => op.kind === 'diamond' && op.fill && op.color === 0x000000 && op.alpha === ISO_ITEM_SHADOW_ALPHA && Math.abs(op.x - at.sx) < 16 && Math.abs(op.y - at.sy) < 12);
    };
    const frame = atlas.frame(atlas.resolve('item:mending_draught'), 'idle', 0, 0);
    const w = Math.max(ISO_ITEM_SHADOW_MIN_W, frame.cut.w + ISO_ITEM_SHADOW_GROW_PX);
    expect(shadows(0)).toEqual([expect.objectContaining({ w })]);
    expect(w).toBeGreaterThan(frame.cut.w);
    expect([shadows(2).length, shadows(4).length]).toEqual([0, 0]);
    // A body of several layers over its blood has one.
    expect(shadows(6)).toHaveLength(1);
    // It lies on the ground, before the item's own picture.
    const ops = drawn(list);
    expect(ops.indexOf(shadows(0)[0] as DrawOp)).toBeLessThan(ops.indexOf(spritesAt(list, s.anchor(0, 0), 'item:mending_draught')[0] as SpriteOp));
  });

  it('has no facing: the same picture at its tile at every turn; drawn once, in the static layer or the moving pass', () => {
    const s = new Items();
    s.item('short_sword', 'iron', 0, 0);
    s.item('stone_block', 'granite', 1, 0, 5);
    for (const turn of [0, 1, 2, 3]) {
      const list = s.build({ turn });
      // In one pass: a static picture is listed again in the moving pass only as an occluder.
      const once = (at: { sx: number; sy: number }, key: string): SpriteOp[] => {
        const st = spritesAt(list, at, key, 'idle', [0, 0], staticOps(list));
        const mv = spritesAt(list, at, key, 'idle', [0, 0], moving(list));
        expect(st.length + mv.length, key).toBeGreaterThan(0);
        expect(st.length, key).toBeLessThanOrEqual(1);
        expect(mv.length, key).toBeLessThanOrEqual(1);
        return [...st, ...mv];
      };
      const sword = once(s.anchor(0, 0, turn), 'item:short_sword');
      for (const op of sword) {
        expect(op.frame.flip).toBe(false);
        expect(op.frame.id).toBe(atlas.frame(atlas.resolve('item:short_sword'), 'idle', 0, 0).id);
      }
      once(s.anchor(1, 0, turn), 'pile:stone_block');
    }
    // The moving pass looks up no tile's items: it draws what the static pass kept for it.
    const pushed: DrawOp[] = [];
    const ctx = { push: (op: DrawOp) => pushed.push(op), readers: { map: {} }, scene: { items: () => { throw new Error('read in the moving pass'); } } } as unknown as LayerContext;
    drawItems(ctx, { x: 0, y: 0, z: 0, u: 0, v: 0, i: 0, mask: 1, sx: 0, sy: 0, steps: 0 } as LayerTile, 'moving');
    expect(pushed).toEqual([]);
  });
});
