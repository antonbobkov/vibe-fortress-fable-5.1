/**
 * T-980 and T-997: how creatures take colour on the graphical map (23 § Graphical mode ›
 * Creatures). A creature of a dark species is drawn with a rim of its colour lifted toward `text`
 * just inside its outline; a dwarf's clothing of cloth is dyed by its looks' clothing colour, so two
 * dwarves in the same cloth wear different colours, and its leather and metal keep their own.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Creature, type Equipment, type Item } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { SpatialIndex } from '@core/spatial';
import type { EntityId } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { CREATURE_RIM_LIFT, ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import { appearanceOf } from '@render/sprites/appearance';
import { DWARF_CLOTHES } from '@render/sprites/art/creatures-humanoid';
import { SpriteAtlas } from '@render/sprites/atlas';
import { grey, Raster } from '@render/sprites/raster';
import { FACINGS } from '@render/sprites/registry';
import { luminance, rimColor, rimMask, tintPixel } from '@render/sprites/tint';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);

/** T-1183: a colour as the underground out of every light draws it, half a lighting step darker. */
const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const species = registry.table<{ id: string; fg: string }>('creatures');
const items = registry.table<{ id: string }>('items');
const materials = registry.table<{ id: string; color: string }>('materials');
const Z = 2;

/** A room of granite floors on level 2. */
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
    for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
    this.map = map;
    this.world = new World({ seed: 't980', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    this.world.init();
    this.spatial = new SpatialIndex(map, this.world.entities);
    this.world.readers.setTileEntities((i) => this.spatial.at(i));
  }

  add(speciesId: string, x: number, y: number, faction: string, name = speciesId): EntityId {
    const e = this.world.entities;
    const id = e.create('creature');
    e.add(id, C.Creature, { species: species.index(speciesId), name, sex: 0, ageTicks: 0, faction, sizeClass: 1, bodyPlan: 0 } as unknown as Creature);
    e.add(id, C.Position, { x, y, z: Z });
    this.spatial.insert(id, this.map.index(x, y, Z));
    return id;
  }

  item(id: string, material: string): EntityId {
    const e = this.world.entities;
    const it = e.create('item');
    e.add(it, C.Item, { type: items.index(id), material: materials.index(material) } as unknown as Item);
    return it;
  }

  build(): DrawList {
    const camera = new IsoCamera(this.world.readers.map);
    camera.resize(640, 480);
    camera.centreOn(4, 4, Z);
    return this.renderer.build({ readers: this.world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
  }
}

/** Every frame id a key may draw. */
function framesOf(key: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (const anim of s.def === null ? ['idle'] : Object.keys(s.def.frames)) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  }
  return out;
}

function spritesOf(list: DrawList, key: string): SpriteOp[] {
  const ids = framesOf(key);
  const moving = list.levels.find((l) => l.z === Z)?.moving ?? [];
  return moving.filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id) && op.alpha === 1);
}

const fg = (id: string): Rgb => palette.color((species.byId(id) as { fg: string }).fg);

describe('T-980 a dark species\' creatures read against dark ground', () => {
  it('gives a rim to the dark species and none to the rest', () => {
    const text = palette.color('text');
    for (const id of ['yak', 'bear', 'mammoth', 'mole_hound']) {
      const c = fg(id);
      const rim = rimColor(c, text);
      expect(rim, id).not.toBeNull();
      expect(luminance(rim as Rgb), id).toBeGreaterThan(luminance(c));
      // Lifted CREATURE_RIM_LIFT of the way toward text.
      expect(((rim as Rgb) >> 16) & 0xff).toBe(Math.round(((c >> 16) & 0xff) + (((text >> 16) & 0xff) - ((c >> 16) & 0xff)) * CREATURE_RIM_LIFT));
    }
    for (const id of ['boar', 'cow', 'wolf', 'troll']) expect(rimColor(fg(id), text), id).toBeNull();
  });

  it('finds the rim just inside the outline', () => {
    const r = new Raster(7, 7);
    r.rect(1, 1, 5, 5, grey(255));
    const m = rimMask(r);
    const on = (x: number, y: number): number => m[y * 7 + x] as number;
    // The 5 x 5 square's edge is its outline; the ring inside it is the rim; the centre is neither.
    expect(on(1, 1)).toBe(0);
    expect(on(2, 2)).toBe(1);
    expect(on(3, 2)).toBe(1);
    expect(on(3, 3)).toBe(0);
    expect(Array.from(m).reduce((a, b) => a + b, 0)).toBe(8);
  });

  it('draws a yak with its rim, lit as its tile, and a cow without', () => {
    const s = new Scene();
    s.add('yak', 3, 4, 'wild');
    s.add('cow', 5, 4, 'wild');
    const list = s.build();
    const yak = spritesOf(list, 'creature:yak')[0];
    const cow = spritesOf(list, 'creature:cow')[0];
    expect(yak?.rim).toBe(shade(rimColor(fg('yak'), palette.color('text')) as number));
    expect(cow?.rim).toBeUndefined();
    // The raster backend draws the rim pixels in the rim colour, the rest in the yak's.
    const f = yak?.frame;
    if (f === undefined) throw new Error('no yak');
    const one = (op: SpriteOp): Raster => new RasterBackend(atlas).draw({ viewW: f.w, viewH: f.h, originX: 0, originY: 0, zoom: 1, background: 0, levels: [{ z: 0, layers: [], moving: [{ ...op, x: f.anchor.x, y: f.anchor.y }] }], top: [] });
    const withRim = one(yak as SpriteOp);
    const { rim: _rim, ...plain } = yak as SpriteOp;
    const without = one(plain);
    const m = rimMask(atlas.layerPixels(f));
    let lighter = 0;
    for (let i = 0; i < f.w * f.h; i += 1) {
      if (m[i] === 1) {
        if ((withRim.data[i * 4 + 1] as number) > (without.data[i * 4 + 1] as number)) lighter += 1;
      } else expect(withRim.data[i * 4], `px ${i}`).toBe(without.data[i * 4]);
    }
    expect(lighter).toBeGreaterThan(10);
  });
});

describe('T-997 dwarves wear their looks\' colours', () => {
  /** Two names whose looks wear different clothing colours. */
  function twoNames(): [string, string] {
    const first = 'Urist Testbeard';
    const look = appearanceOf(first, 'dwarf').clothing;
    for (let k = 0; k < 100; k += 1) {
      const name = `Dwarf ${k}`;
      if (appearanceOf(name, 'dwarf').clothing !== look) return [first, name];
    }
    throw new Error('no second look');
  }

  it('two dwarves in the same cloth get different tunic colours, each its looks\' dye on the cloth; leather and metal keep theirs', () => {
    const s = new Scene();
    const names = twoNames();
    const dwarves = names.map((name, k) => {
      const d = s.add('dwarf', 3 + k * 2, 4, 'fortress', name);
      const none = { head: 0, body: 0, arms: 0, legs: 0, feet: 0 };
      const clothing = { body: s.item('tunic', 'flax_cloth'), legs: 0, feet: s.item('boots', 'leather'), over: 0 };
      s.world.entities.add(d, C.Equipment, { weapon: 0, shield: 0, armor: { ...none, head: s.item('helm', 'iron') }, clothing, quiver: 0 } as Equipment);
      return d;
    });
    expect(dwarves).toHaveLength(2);
    const list = s.build();
    const tunics = spritesOf(list, 'gear:tunic').map((op) => op.tint);
    expect(tunics).toHaveLength(2);
    const linen = palette.color('linen_cream');
    const dyes = names.map((n) => DWARF_CLOTHES[appearanceOf(n, 'dwarf').clothing] as Rgb).map((d) => shade(tintPixel(linen, d)));
    expect(new Set(tunics)).toEqual(new Set(dyes));
    expect(tunics[0]).not.toBe(tunics[1]);
    for (const op of spritesOf(list, 'gear:boots')) expect(op.tint).toBe(shade(palette.color('leather_brown')));
    for (const op of spritesOf(list, 'gear:helm')) expect(op.tint).toBe(shade(palette.color('iron_gray')));
  });
});
