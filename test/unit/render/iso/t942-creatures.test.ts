/**
 * T-942: the creatures layer of the graphical map (23 § Graphical mode › Creatures, Draw order,
 * Picking). A creature stepping east faces east at every turn; three creatures on a tile are drawn
 * side by side in rank order and a fourth cycles in; a stealthed hostile is not drawn; the slide
 * reaches the tile in `ISO_STEP_TWEEN_MS`; a dwarf behind a wall is covered by it; the picture of a
 * dwarf's head standing over the tile behind picks the dwarf; a blow, a wound, a juvenile and worn
 * gear show.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Creature, type Equipment, type Hostile, type Item, type Tame } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { ISO_STEP_TWEEN_MS } from '@render/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { SpatialIndex } from '@core/spatial';
import type { EntityId } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { creatureAtWorld, creatureBoxes } from '@render/iso/layers/creatures';
import { pale } from '@render/iso/layers/items';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { appearanceOf, dwarfColors } from '@render/sprites/appearance';
import { FACINGS } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const species = registry.table<{ id: string; plan: string }>('creatures');
const items = registry.table<{ id: string }>('items');
const materials = registry.table<{ id: string }>('materials');

const Z = 2;

/** Every frame id a key may draw, in any animation and facing. */
function framesOf(key: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  const anims = s.def === null ? ['idle'] : Object.keys(s.def.frames);
  for (const anim of anims) {
    const n = s.def?.frames[anim] ?? 1;
    for (let f = 0; f < n; f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  }
  return out;
}

/** The frame ids of one animation of a key, in every facing. */
function animFrames(key: string, anim: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  return out;
}

/** Granite rock, discovered, with a room of floors on level 2 (x 2…5, y 2…5). */
class Scene {
  readonly world: World;
  readonly map: Map3D;
  readonly spatial: SpatialIndex;
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  constructor() {
    const map = new Map3D(10, 10, 4);
    const granite = materials.index('granite');
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    for (let y = 2; y <= 5; y += 1) for (let x = 2; x <= 5; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
    this.map = map;
    this.world = new World({ seed: 't942', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    this.world.init();
    this.spatial = new SpatialIndex(map, this.world.entities);
    this.world.readers.setTileEntities((i) => this.spatial.at(i));
  }

  add(speciesId: string, x: number, y: number, faction: string, name = speciesId): EntityId {
    const e = this.world.entities;
    const id = e.create('creature');
    const creature: Creature = { species: species.index(speciesId), name, sex: 0, ageTicks: 0, faction, sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
    e.add(id, C.Creature, creature);
    e.add(id, C.Position, { x, y, z: Z });
    this.spatial.insert(id, this.map.index(x, y, Z));
    return id;
  }

  move(id: EntityId, x: number, y: number): void {
    const p = this.world.entities.get(id, C.Position) as { x: number; y: number; z: number };
    const from = this.map.index(p.x, p.y, p.z);
    this.world.entities.add(id, C.Position, { x, y, z: Z });
    this.spatial.move(id, from, this.map.index(x, y, Z));
  }

  camera(turn = 0): IsoCamera {
    const camera = new IsoCamera(this.world.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(turn));
    camera.centreOn(4, 4, Z);
    return camera;
  }

  build(animMs: number, options: { turn?: number; reduced?: boolean; animFrame?: number } = {}): DrawList {
    return this.renderer.build({
      readers: this.world.readers,
      view: { reducedMotion: options.reduced ?? false, animFrame: options.animFrame ?? 0 },
      camera: this.camera(options.turn ?? 0),
      marks: [],
      animMs,
    });
  }
}

function moving(list: DrawList): readonly DrawOp[] {
  return list.levels.find((l) => l.z === Z)?.moving ?? [];
}

function spritesOf(list: DrawList, key: string): SpriteOp[] {
  const ids = framesOf(key);
  return moving(list).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id) && op.alpha === 1);
}

describe('T-1493 the risen on the graphical map', () => {
  it('a stranger is its species gone dead, a dwarf its own layers in the pallor of the dead under the red eyes', () => {
    const s = new Scene();
    const raise = (x: number, from: string, name?: string): void => {
      const id = s.add('risen', x, 3, 'hostile:gloam', name);
      s.world.entities.add(id, C.Hostile, { partyId: 0, role: 'risen', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
      s.world.entities.add(id, C.Risen, { fromSpecies: species.index(from), diedTick: 0, ...(name === undefined ? {} : { name }) });
    };
    raise(2, 'gloam_warrior');
    raise(3, 'wolf');
    raise(5, 'dwarf', 'Orm Ashbrow');
    const list = s.build(0);
    expect(spritesOf(list, 'risen:gloam_warrior')).toHaveLength(1);
    expect(spritesOf(list, 'creature:risen'), 'a body with no picture of its own').toHaveLength(1);
    expect(spritesOf(list, 'risen:eyes')).toHaveLength(1);
    const looks = dwarfColors(appearanceOf('Orm Ashbrow', 'dwarf'));
    const tints = moving(list).flatMap((op) => (op.kind === 'sprite' ? [op.tint] : []));
    for (const own of [looks.skin, looks.clothes, looks.hair]) {
      expect(tints).toContain(pale(own));
      expect(tints).not.toContain(own);
    }
  });
});

describe('T-942 the creatures layer', () => {
  it('draws a creature facing the way it last stepped: east faces east at every turn', () => {
    // East is world +x: under turns 0, 1, 2 and 3 it is the view's +u, +v, −u and −v, facings 0 … 3.
    for (const turn of [0, 1, 2, 3]) {
      const s = new Scene();
      const wolf = s.add('wolf', 3, 4, 'wild');
      s.build(1000, { turn, reduced: true });
      s.move(wolf, 4, 4);
      const list = s.build(2000, { turn, reduced: true });
      const ops = spritesOf(list, 'creature:wolf');
      expect(ops).toHaveLength(1);
      expect(ops[0]?.frame.id, `turn ${turn}`).toBe(atlas.frame(atlas.resolve('creature:wolf'), 'idle', 0, turn).id);
      // It keeps the facing while it stands.
      const again = spritesOf(s.build(3000, { turn, reduced: true }), 'creature:wolf');
      expect(again[0]?.frame.id).toBe(ops[0]?.frame.id);
    }
  });

  it('draws three creatures on a tile side by side in rank order, and cycles a fourth into the third place', () => {
    const s = new Scene();
    const wildA = s.add('wolf', 4, 4, 'wild');
    const wildB = s.add('wolf', 4, 4, 'wild');
    const tame = s.add('dog', 4, 4, 'fortress');
    const hostile = s.add('troll', 4, 4, 'hostile:test');
    const shown = (animFrame: number): EntityId[] => {
      s.build(animFrame * 500, { animFrame });
      return [...creatureBoxes(s.renderer.scene)].sort((a, b) => b.key - a.key).map((b) => b.target);
    };
    // The first in front (the topmost key), then the rest of the rank: hostile, tame, wild.
    expect(shown(0)).toEqual([hostile, tame, wildA]);
    expect(shown(2)).toEqual([hostile, tame, wildB]);
    expect(shown(4)).toEqual([hostile, tame, wildA]);
    // Side by side: three places apart on the diamond.
    const xs = creatureBoxes(s.renderer.scene).map((b) => b.x + b.w / 2);
    expect(new Set(xs.map((x) => Math.round(x))).size).toBe(3);
  });

  it('does not draw a stealthed hostile that is not spotted', () => {
    const s = new Scene();
    const gloam = s.add('gloam_snatcher', 4, 4, 'hostile:gloam');
    s.world.entities.add(gloam, C.Hostile, { stealthed: true, spotted: false } as unknown as Hostile);
    const list = s.build(1000);
    expect(spritesOf(list, 'creature:gloam_snatcher')).toEqual([]);
    expect(creatureBoxes(s.renderer.scene)).toEqual([]);
    (s.world.entities.get(gloam, C.Hostile) as Hostile).spotted = true;
    expect(spritesOf(s.build(2000), 'creature:gloam_snatcher')).toHaveLength(1);
  });

  it('slides a creature from its last tile to its tile over ISO_STEP_TWEEN_MS, and not with Reduced motion', () => {
    const s = new Scene();
    const wolf = s.add('wolf', 3, 4, 'wild');
    const p = s.camera().projection;
    const at = (x: number, y: number): { x: number; y: number } => {
      const c = p.projectView(p.viewOf(x, y).u + 0.5, p.viewOf(x, y).v + 0.5, Z);
      return { x: c.sx, y: c.sy };
    };
    const from = at(3, 4);
    const to = at(4, 4);
    s.build(900);
    s.move(wolf, 4, 4);
    const opAt = (ms: number): SpriteOp => spritesOf(s.build(ms), 'creature:wolf')[0] as SpriteOp;
    expect(opAt(1000)).toMatchObject(from);
    const half = opAt(1000 + ISO_STEP_TWEEN_MS / 2);
    expect(half.x).toBe(Math.round((from.x + to.x) / 2));
    expect(half.y).toBe(Math.round((from.y + to.y) / 2));
    expect(opAt(1000 + ISO_STEP_TWEEN_MS)).toMatchObject(to);
    // Walking while it slides, then idle once a walk cycle has passed.
    expect(animFrames('creature:wolf', 'walk').has(opAt(1001).frame.id)).toBe(true);
    expect(animFrames('creature:wolf', 'idle').has(opAt(1000 + 4 * 125).frame.id)).toBe(true);
    // Reduced motion: on its tile at once.
    const r = new Scene();
    const w2 = r.add('wolf', 3, 4, 'wild');
    r.build(0, { reduced: true });
    r.move(w2, 4, 4);
    expect(spritesOf(r.build(0, { reduced: true }), 'creature:wolf')[0]).toMatchObject(to);
  });

  it('covers a dwarf behind a wall with the wall', () => {
    const s = new Scene();
    const dwarf = s.add('dwarf', 5, 5, 'fortress', 'Urist Testbeard');
    const empty = new Scene();
    const camera = s.camera();
    const withDwarf = s.build(0, { reduced: true });
    const without = empty.build(0, { reduced: true });
    const a = new RasterBackend(atlas).draw(withDwarf);
    const b = new RasterBackend(atlas).draw(without);
    const level = withDwarf.levels.find((l) => l.z === Z);
    // The rock in front of (5, 5), at (6, 5), (5, 6) and (6, 6), is drawn again over the dwarf, after it in the moving ops.
    const front = new Set(
      ([[6, 5], [5, 6], [6, 6]] as const).map(([x, y]) => {
        const c = camera.projection.projectView(x + 0.5, y + 0.5, Z);
        return `${c.sx},${c.sy}`;
      }),
    );
    const occluders = (level?.moving ?? []).filter((op) => op.kind === 'sprite' && front.has(`${op.x},${op.y}`));
    expect(occluders.length).toBeGreaterThan(0);
    const box = creatureBoxes(s.renderer.scene).find((bx) => bx.target === dwarf);
    expect(box).toBeDefined();
    const origin = { x: withDwarf.originX, y: withDwarf.originY };
    // Every pixel an occluder covers is the same with and without the dwarf; some of them lie in its box.
    let overlap = 0;
    for (const op of occluders) {
      if (op.kind !== 'sprite') continue;
      const px = atlas.pixels(op.frame);
      for (let y = 0; y < px.height; y += 1) {
        for (let x = 0; x < px.width; x += 1) {
          if (px.alphaAt(x, y) < 255) continue;
          const wx = op.x - op.frame.anchor.x + x;
          const wy = op.y - op.frame.anchor.y + y;
          const sx = Math.round(origin.x + wx);
          const sy = Math.round(origin.y + wy);
          if (sx < 0 || sy < 0 || sx >= a.width || sy >= a.height) continue;
          expect(a.get(sx, sy).c).toBe(b.get(sx, sy).c);
          if (box !== undefined && wx >= box.x && wx < box.x + box.w && wy >= box.y && wy < box.y + box.h) overlap += 1;
        }
      }
    }
    expect(overlap).toBeGreaterThan(0);
    // And the dwarf is drawn above the wall's edge.
    let seen = 0;
    if (box !== undefined) {
      for (let y = box.y; y < box.y + box.h; y += 1) for (let x = box.x; x < box.x + box.w; x += 1) if (a.get(Math.round(origin.x + x), Math.round(origin.y + y)).c !== b.get(Math.round(origin.x + x), Math.round(origin.y + y)).c) seen += 1;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('picks a dwarf by its head, where the head stands over the tile behind', () => {
    const s = new Scene();
    const dwarf = s.add('dwarf', 4, 4, 'fortress', 'Urist Testbeard');
    s.build(0, { reduced: true });
    const box = creatureBoxes(s.renderer.scene).find((b) => b.target === dwarf);
    expect(box).toBeDefined();
    if (box === undefined) return;
    // The highest opaque pixel of the picture: the top of the head.
    let head: { x: number; y: number } | null = null;
    for (let y = 0; y < box.h && head === null; y += 1) for (let x = 0; x < box.w && head === null; x += 1) if (box.opaqueAt?.(x, y) === true) head = { x: box.x + x + 0.5, y: box.y + y + 0.5 };
    expect(head).not.toBeNull();
    if (head === null) return;
    const p = s.camera().projection;
    const ground = p.unprojectView(head.x, head.y, Z);
    const behind = p.worldOf(Math.floor(ground.u), Math.floor(ground.v));
    expect(behind).not.toEqual({ x: 4, y: 4 });
    expect(creatureAtWorld(s.renderer.scene, head.x, head.y)).toBe(dwarf);
    // Beside the picture, nothing.
    expect(creatureAtWorld(s.renderer.scene, box.x - 2, box.y - 2)).toBeNull();
  });

  it('plays the attack on a blow, facing the target, and hurt on a new wound', () => {
    const s = new Scene();
    const wolf = s.add('wolf', 4, 4, 'wild');
    const troll = s.add('troll', 4, 3, 'hostile:test');
    const blow: { tick: number | undefined } = { tick: undefined };
    s.world.readers.register('16', { lastEngagementTick: (id: EntityId) => (id === wolf ? blow.tick : undefined), targetOf: (id: EntityId) => (id === wolf ? troll : 0) });
    s.build(1000);
    blow.tick = 50;
    const list = s.build(1100);
    // North is world −y: at turn 0 the view's −v, facing 3.
    const def = atlas.resolve('creature:wolf');
    expect(spritesOf(list, 'creature:wolf')[0]?.frame.id).toBe(atlas.frame(def, 'attack', 0, 3).id);
    // Once the three frames have played, idle again.
    expect(animFrames('creature:wolf', 'attack').has(spritesOf(s.build(1100 + 2 * 125), 'creature:wolf')[0]?.frame.id ?? -1)).toBe(true);
    expect(animFrames('creature:wolf', 'idle').has(spritesOf(s.build(1100 + 3 * 125), 'creature:wolf')[0]?.frame.id ?? -1)).toBe(true);
    // A wound seen: hurt.
    s.world.entities.add(wolf, C.Body, { parts: [{ hp: 1, maxHp: 2, wounds: [], destroyed: false }], blood: 1, maxBlood: 1, pain: 0, conscious: true, permanent: [], diagnosed: false } as never);
    s.build(2000);
    (s.world.entities.get(wolf, C.Body) as { parts: { wounds: unknown[] }[] }).parts[0]?.wounds.push({});
    expect(spritesOf(s.build(2050), 'creature:wolf')[0]?.frame.id).toBe(atlas.frame(def, 'hurt', 0, 3).id);
  });

  it('draws a juvenile by its young picture in its species’ colour, and a dwarf’s gear over its body', () => {
    const s = new Scene();
    const calf = s.add('cow', 3, 3, 'fortress');
    s.world.entities.add(calf, C.Tame, { juvenileUntil: s.world.readers.calendar.tick + 1000 } as unknown as Tame);
    const dwarf = s.add('dwarf', 5, 5, 'fortress', 'Urist Testbeard');
    const helm = s.world.entities.create('item');
    s.world.entities.add(helm, C.Item, { type: items.index('helm'), material: materials.index('iron') } as unknown as Item);
    const none = { head: 0, body: 0, arms: 0, legs: 0, feet: 0 };
    s.world.entities.add(dwarf, C.Equipment, { weapon: 0, shield: 0, armor: { ...none, head: helm }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 } as Equipment);
    const list = s.build(0, { reduced: true });
    const young = spritesOf(list, 'creature-young:cow');
    expect(young).toHaveLength(1);
    expect(young[0]?.tint).toBe(palette.color((species.byId('cow') as unknown as { fg: string }).fg));
    expect(spritesOf(list, 'creature:cow')).toEqual([]);
    const helmOps = spritesOf(list, 'gear:helm');
    expect(helmOps).toHaveLength(1);
    expect(helmOps[0]?.tint).toBe(palette.color('iron_gray'));
    // The helm is over the hair and the body under both.
    const order = moving(list).filter((op): op is SpriteOp => op.kind === 'sprite').map((op) => op.frame.id);
    const bodyAt = order.findIndex((id) => framesOf('dwarf:body/adult').has(id));
    const helmAt = order.indexOf(helmOps[0]?.frame.id ?? -1);
    expect(bodyAt).toBeGreaterThanOrEqual(0);
    expect(helmAt).toBeGreaterThan(bodyAt);
  });
});
