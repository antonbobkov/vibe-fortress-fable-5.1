/**
 * T-943 and T-985: the effects layer of the graphical map (23 § Graphical mode › Projectiles and
 * effects). A bolt's sprite turns with its flight and the camera and flies half a level up; a
 * spell's cast, flight and impact follow what the readers show (a blow by its caster, its bolt
 * alive, its bolt gone); a blow plays its weapon class's arc, a natural attack its bite, claw, gore
 * or blow; a bleeding wound flashes, sprays and stains, and the stain goes when its tile changes.
 * T-1013: every `Blasted` plays its blast at its tile, a burst rune's in its own colours, and a
 * support spell's impact lands where its events say. T-1014: a stain is drawn under the creature
 * standing on it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Creature, type Item, type Projectile } from '@core/components';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { ISO_STAIN_DAYS } from '@render/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, TileIndex } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { FLIGHT_LIFT_PX, stainsOf } from '@render/iso/layers/effects';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { swingKey } from '@render/sprites/art/effects';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const species = registry.table<{ id: string; attacks?: { name: string; type: string; range?: number }[] }>('creatures');
const items = registry.table<{ id: string }>('items');
const materials = registry.table<{ id: string }>('materials');
const spells = registry.table<{ id: string }>('spells');

const Z = 2;

/** The frame ids of one animation of a key, in every facing. */
function animFrames(key: string, anim: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  return out;
}

/** Granite rock, discovered, with a room of floors on level 2 (x 1…7, y 1…7). */
class Scene {
  readonly world: World;
  readonly map: Map3D;
  readonly spatial: SpatialIndex;
  readonly renderer = new IsoRenderer({ registry, palette, atlas });
  /** What the fake 16 says: each creature's last blow, target and weapon. */
  readonly blows = new Map<EntityId, number>();
  readonly targets = new Map<EntityId, EntityId>();
  readonly weapons = new Map<EntityId, EntityId>();

  constructor() {
    const map = new Map3D(10, 10, 4);
    const granite = materials.index('granite');
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    for (let y = 1; y <= 7; y += 1) for (let x = 1; x <= 7; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
    this.map = map;
    this.world = new World({ seed: 't943', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    this.world.init();
    this.spatial = new SpatialIndex(map, this.world.entities);
    this.world.readers.setTileEntities((i) => this.spatial.at(i));
    this.world.readers.register('16', {
      lastEngagementTick: (id: EntityId) => this.blows.get(id),
      targetOf: (id: EntityId) => this.targets.get(id) ?? 0,
      weaponOf: (id: EntityId) => this.weapons.get(id) ?? 0,
      onDuty: () => false,
    });
  }

  tile(x: number, y: number): TileIndex {
    return this.map.index(x, y, Z);
  }

  add(speciesId: string, x: number, y: number, faction = 'wild'): EntityId {
    const e = this.world.entities;
    const id = e.create('creature');
    e.add(id, C.Creature, { species: species.index(speciesId), name: speciesId, sex: 0, ageTicks: 0, faction, sizeClass: 1, bodyPlan: 0 } as unknown as Creature);
    e.add(id, C.Position, { x, y, z: Z });
    e.add(id, C.Body, { parts: [{ hp: 10, maxHp: 10, wounds: [], destroyed: false }], blood: 1, maxBlood: 1, pain: 0, conscious: true, permanent: [], diagnosed: false } as never);
    this.spatial.insert(id, this.tile(x, y));
    return id;
  }

  move(id: EntityId, x: number, y: number): void {
    const p = this.world.entities.get(id, C.Position) as { x: number; y: number; z: number };
    const from = this.tile(p.x, p.y);
    this.world.entities.add(id, C.Position, { x, y, z: Z });
    this.spatial.move(id, from, this.tile(x, y));
  }

  wound(id: EntityId, bleed: number): void {
    (this.world.entities.get(id, C.Body) as { parts: { wounds: unknown[] }[] }).parts[0]?.wounds.push({ type: 'cut', severity: 'light', bleed });
  }

  item(itemId: string, x: number, y: number, material = 'iron'): EntityId {
    const e = this.world.entities;
    const id = e.create('item');
    e.add(id, C.Item, { type: items.index(itemId), material: materials.index(material), quality: 0, wear: 0, carriedBy: 0, containedIn: 0 } as unknown as Item);
    e.add(id, C.Position, { x, y, z: Z });
    return id;
  }

  /** A projectile from `from` along `line` (world x, y on level 2), at `progress`. */
  projectile(from: readonly [number, number], line: readonly (readonly [number, number])[], progress: number, extra: Partial<Projectile> = {}): EntityId {
    const e = this.world.entities;
    const id = e.create('projectile');
    const at = progress === 0 ? from : (line[progress - 1] as readonly [number, number]);
    e.add(id, C.Projectile, {
      itemId: 0,
      from: this.tile(from[0], from[1]),
      to: this.tile(...(line.at(-1) as readonly [number, number])),
      progress,
      shooterId: 0,
      targetId: 0,
      hitRoll: 0,
      damage: 1,
      damageType: 'pierce',
      line: line.map(([x, y]) => this.tile(x, y)),
      ...extra,
    } as Projectile);
    e.add(id, C.Position, { x: at[0], y: at[1], z: Z });
    return id;
  }

  advance(id: EntityId, progress: number): void {
    const p = this.world.entities.get(id, C.Projectile) as Projectile;
    p.progress = progress;
    const at = this.map.unpack(p.line[progress - 1] as TileIndex);
    this.world.entities.add(id, C.Position, at);
  }

  camera(turn = 0): IsoCamera {
    const camera = new IsoCamera(this.world.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(turn));
    camera.centreOn(4, 4, Z);
    return camera;
  }

  build(animMs: number, options: { turn?: number; reduced?: boolean } = {}): DrawList {
    return this.renderer.build({ readers: this.world.readers, view: { reducedMotion: options.reduced ?? false }, camera: this.camera(options.turn ?? 0), marks: [], animMs });
  }

  /** World px of a tile's top centre under a turn. */
  at(x: number, y: number, turn = 0): { x: number; y: number } {
    const p = this.camera(turn).projection;
    const v = p.viewOf(x, y);
    const c = p.projectView(v.u + 0.5, v.v + 0.5, Z);
    return { x: c.sx, y: c.sy };
  }
}

function moving(list: DrawList): readonly DrawOp[] {
  return list.levels.find((l) => l.z === Z)?.moving ?? [];
}

function drawn(list: DrawList, key: string, anim: string): SpriteOp[] {
  const ids = animFrames(key, anim);
  return moving(list).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id));
}

describe('T-943 the effects layer: missiles and spells', () => {
  it("turns a bolt's sprite along its flight and with the camera, half a level up", () => {
    // East (world +x) is the view's +u, +v, −u, −v under turns 0 … 3: on the screen down-right,
    // down-left, up-left, up-right, the `fly` frames 2, 6, 10 and 14 (k × 22.5° clockwise from the right).
    const expected = [2, 6, 10, 14];
    for (const turn of [0, 1, 2, 3]) {
      const s = new Scene();
      const bolt = s.item('bolt', 2, 4);
      s.projectile([2, 4], [[3, 4], [4, 4], [5, 4], [6, 4]], 2, { itemId: bolt });
      const ops = drawn(s.build(1000, { turn, reduced: true }), 'fx:ammo/bolt', 'fly');
      expect(ops, `turn ${turn}`).toHaveLength(1);
      const s0 = atlas.resolve('fx:ammo/bolt');
      expect(ops[0]?.frame.id, `turn ${turn}`).toBe(atlas.frame(s0, 'fly', (expected[turn] as number) * 125, 0).id);
      // At its tile (4, 4), lifted half a level; with Reduced motion it does not slide.
      const c = s.at(4, 4, turn);
      expect(ops[0]).toMatchObject({ x: Math.round(c.x), y: Math.round(c.y) - FLIGHT_LIFT_PX });
    }
  });

  it('slides a missile from its last place to its new one over a tick, and turns a sling stone its stone colour', () => {
    const s = new Scene();
    const stone = s.item('sling_stone', 1, 4, 'granite');
    const id = s.projectile([1, 4], [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4]], 1, { itemId: stone });
    s.build(1000);
    s.advance(id, 4);
    const from = s.at(2, 4);
    const to = s.at(5, 4);
    // Seen moved at 1100: from its last place, halfway 25 ms on, there at a tick (50 ms).
    expect(drawn(s.build(1100), 'fx:ammo/sling_stone', 'fly')[0]).toMatchObject({ x: Math.round(from.x), y: Math.round(from.y) - FLIGHT_LIFT_PX });
    const half = drawn(s.build(1125), 'fx:ammo/sling_stone', 'fly')[0];
    expect(half).toMatchObject({ x: Math.round((from.x + to.x) / 2), y: Math.round((from.y + to.y) / 2) - FLIGHT_LIFT_PX });
    expect(half?.tint).toBe(palette.color((registry.table<{ id: string; color: string }>('materials').byId('granite') as { color: string }).color));
    expect(drawn(s.build(1150), 'fx:ammo/sling_stone', 'fly')[0]).toMatchObject({ x: Math.round(to.x), y: Math.round(to.y) - FLIGHT_LIFT_PX });
  });

  it("plays a spell's cast at its caster, its flight with a trail while its bolt flies, and its impact where the bolt ends", () => {
    const s = new Scene();
    const caster = s.add('dwarf', 1, 4, 'fortress');
    const foe = s.add('troll', 6, 4, 'hostile:test');
    const staff = s.item('staff', 1, 4, 'oak');
    s.weapons.set(caster, staff);
    s.targets.set(caster, foe);
    s.world.readers.register('25', { spellOf: (item: EntityId) => (item === staff ? { id: 'emberbolt', kind: 'bolt', range: 8 } : undefined), summonsOf: () => [] });
    s.build(1000);
    expect(drawn(s.build(1100), 'fx:emberbolt', 'cast')).toEqual([]);
    // The blow: the cast, at the caster's tile.
    s.blows.set(caster, 100);
    const cast = drawn(s.build(1200), 'fx:emberbolt', 'cast');
    expect(cast).toHaveLength(1);
    expect(cast[0]).toMatchObject({ x: s.at(1, 4).x, y: s.at(1, 4).y });
    // The bolt flies: the orb and its trail behind it.
    const bolt = s.projectile([1, 4], [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4]], 3, { spell: spells.index('emberbolt') as never, targetId: foe, hitRoll: 1, damageType: 'ember' });
    // First seen at 1300 it slides up from three places back; a tick later it is at its place, its trail behind it.
    s.build(1300);
    const flying = s.build(1350);
    expect(drawn(flying, 'fx:emberbolt', 'fly')).toHaveLength(1);
    expect(drawn(flying, 'fx:emberbolt', 'trail')).toHaveLength(4);
    expect(drawn(flying, 'fx:emberbolt', 'impact')).toEqual([]);
    // It is gone: the impact on its target, on the rest of its path.
    s.world.entities.destroy(bolt);
    const landed = s.build(1400);
    expect(drawn(landed, 'fx:emberbolt', 'fly')).toEqual([]);
    const impact = drawn(landed, 'fx:emberbolt', 'impact');
    expect(impact).toHaveLength(1);
    expect(impact[0]).toMatchObject({ x: s.at(6, 4).x, y: s.at(6, 4).y });
    // Six frames, then nothing.
    expect(drawn(s.build(1400 + 6 * 125), 'fx:emberbolt', 'impact')).toEqual([]);
  });

  it("plays a spell that does not fly on its target once its cast is done, and Firebloom's orb to the tile it blooms on", () => {
    const s = new Scene();
    const caster = s.add('dwarf', 1, 4, 'fortress');
    const foe = s.add('troll', 5, 4, 'hostile:test');
    const staff = s.item('staff', 1, 4, 'oak');
    s.weapons.set(caster, staff);
    s.targets.set(caster, foe);
    let spell = { id: 'daze', kind: 'single', range: 6 };
    s.world.readers.register('25', { spellOf: () => spell, summonsOf: () => [] });
    s.build(1000);
    s.blows.set(caster, 100);
    s.renderer.onEvents([{ type: 'SpellCast', casterId: caster, spellId: 'daze', targetId: foe, tile: s.tile(5, 4), burned: false } as never]);
    expect(drawn(s.build(1100), 'fx:daze', 'cast')).toHaveLength(1);
    expect(drawn(s.build(1100 + 3 * 125), 'fx:daze', 'impact')).toEqual([]);
    const daze = drawn(s.build(1100 + 4 * 125), 'fx:daze', 'impact');
    expect(daze).toHaveLength(1);
    expect(daze[0]).toMatchObject({ x: s.at(5, 4).x, y: s.at(5, 4).y });
    // Firebloom: the orb flies on the simulation's ticks and blooms on the delay's last.
    spell = { id: 'firebloom', kind: 'burst', range: 8 };
    const tick = s.world.readers.calendar.tick;
    s.blows.set(caster, tick);
    expect(drawn(s.build(3000), 'fx:firebloom', 'fly')).toHaveLength(1);
    s.world.run(20);
    const bloom = s.build(3100);
    expect(drawn(bloom, 'fx:firebloom', 'fly')).toEqual([]);
    expect(drawn(bloom, 'fx:firebloom', 'impact')[0]).toMatchObject({ x: s.at(5, 4).x, y: s.at(5, 4).y });
  });
});

describe('T-985 the effects layer: blows, hits, blood and blasts', () => {
  it("plays a blow's weapon class arc, and a natural attack's bite, claw, gore or blow, toward its target", () => {
    const cases: readonly [string, string | null, string][] = [
      ['dwarf', 'short_sword', 'fx:swing/sword'],
      ['dwarf', 'axe', 'fx:swing/axe'],
      ['dwarf', 'crossbow', 'fx:swing/blow'],
      ['wolf', null, 'fx:swing/bite'],
      ['bear', null, 'fx:swing/claw'],
      ['boar', null, 'fx:swing/gore'],
      ['dwarf', null, 'fx:swing/blow'],
    ];
    for (const [who, weapon, key] of cases) {
      const s = new Scene();
      const striker = s.add(who, 3, 4);
      const foe = s.add('troll', 4, 4, 'hostile:test');
      if (weapon !== null && items.has(weapon)) s.weapons.set(striker, s.item(weapon, 3, 4));
      s.targets.set(striker, foe);
      s.build(1000);
      s.blows.set(striker, 50);
      const ops = drawn(s.build(1100), key, 'swing');
      expect(ops, `${who} ${weapon ?? 'unarmed'}`).toHaveLength(1);
      // Facing its target, east: the view's +u under turn 0.
      expect(ops[0]?.frame.id).toBe(atlas.frame(atlas.resolve(key), 'swing', 0, 0).id);
      // Three frames, then gone; a ranged shot (a target not beside it) swings nothing.
      expect(drawn(s.build(1000 + 100 + 3 * 125), key, 'swing')).toEqual([]);
      s.move(foe, 7, 4);
      s.blows.set(striker, 60);
      expect(drawn(s.build(2000), key, 'swing')).toEqual([]);
    }
    expect(swingKey(null, species.byId('bear')?.attacks?.[0])).toBe('fx:swing/claw');
  });

  it('flashes a hit, sprays and stains on a bleeding wound, and clears the stain when its tile changes', () => {
    const s = new Scene();
    const wolf = s.add('wolf', 3, 4);
    s.build(1000);
    s.wound(wolf, 0);
    const bruise = s.build(1100);
    expect(drawn(bruise, 'fx:hit', 'flash')).toHaveLength(1);
    expect(drawn(bruise, 'fx:blood/spray', 'spray')).toEqual([]);
    expect(stainsOf(s.renderer.scene).size).toBe(0);
    s.wound(wolf, 1);
    const cut = s.build(1200);
    expect(drawn(cut, 'fx:blood/spray', 'spray')).toHaveLength(1);
    const tile = s.tile(3, 4);
    const stain = stainsOf(s.renderer.scene).get(tile);
    expect(stain).toBeDefined();
    s.move(wolf, 5, 4);
    const left = drawn(s.build(2000), stain?.key ?? '', 'stain');
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ x: s.at(3, 4).x, y: s.at(3, 4).y });
    // The floor is smoothed into another stone: the stain goes.
    s.map.setKind(tile, TileKind.Floor, materials.index('marble'));
    expect(drawn(s.build(3000), stain?.key ?? '', 'stain')).toEqual([]);
    expect(stainsOf(s.renderer.scene).has(tile)).toBe(false);
  });

  it(`lets a stain dry away after ISO_STAIN_DAYS (${ISO_STAIN_DAYS}) days`, () => {
    const s = new Scene();
    const wolf = s.add('wolf', 3, 4);
    s.build(1000);
    s.wound(wolf, 1);
    s.build(1100);
    s.move(wolf, 5, 4);
    expect(stainsOf(s.renderer.scene).size).toBe(1);
    s.world.run(ISO_STAIN_DAYS * TICKS_PER_DAY);
    s.build(2000);
    expect(stainsOf(s.renderer.scene).size).toBe(0);
  });

  it("plays a blast at every Blasted's tile, whatever set it off, a burst rune's in its own colours", () => {
    for (const [cause, key] of [
      ['charge', 'fx:blast'],
      ['misfire', 'fx:blast'],
      ['fire', 'fx:blast'],
      ['jolt', 'fx:blast'],
      ['trap', 'fx:blast'],
      ['rune', 'fx:blast/rune'],
    ] as const) {
      const s = new Scene();
      s.build(1000);
      expect(drawn(s.build(1100), key, 'burst')).toEqual([]);
      const tile = s.tile(4, 3);
      s.renderer.onEvents([{ type: 'Blasted', tile, tiles: [tile], kegs: 1, cause, byId: 0 } as never]);
      const ops = drawn(s.build(1200), key, 'burst');
      expect(ops, cause).toHaveLength(1);
      expect(ops[0]).toMatchObject({ x: s.at(4, 3).x, y: s.at(4, 3).y });
      // Six frames, then nothing; an event is played once.
      expect(drawn(s.build(1200 + 6 * 125), key, 'burst')).toEqual([]);
    }
  });
});

describe('T-1013 the effects layer: the events of a blast and of a spell', () => {
  it("plays Mend's impact on its SpellCast's patient, not on the nearest wounded", () => {
    const s = new Scene();
    const caster = s.add('dwarf', 1, 4, 'fortress');
    const near = s.add('dwarf', 2, 4, 'fortress');
    const patient = s.add('dwarf', 6, 4, 'fortress');
    s.wound(near, 0);
    s.wound(patient, 0);
    const staff = s.item('staff', 1, 4, 'oak');
    s.weapons.set(caster, staff);
    s.world.readers.register('25', { spellOf: () => ({ id: 'mend', kind: 'mend', range: 6 }), summonsOf: () => [] });
    s.build(1000);
    s.blows.set(caster, 100);
    s.renderer.onEvents([{ type: 'SpellCast', casterId: caster, spellId: 'mend', targetId: patient, tile: s.tile(6, 4), burned: false } as never]);
    expect(drawn(s.build(1100), 'fx:mend', 'cast')).toHaveLength(1);
    const ops = drawn(s.build(1100 + 4 * 125), 'fx:mend', 'impact');
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ x: s.at(6, 4).x, y: s.at(6, 4).y });
  });

  it('plays Ward on every creature it wards, and nothing without the events', () => {
    const s = new Scene();
    const caster = s.add('dwarf', 1, 4, 'fortress');
    const a = s.add('dwarf', 3, 4, 'fortress');
    const b = s.add('dwarf', 4, 6, 'fortress');
    s.world.readers.register('25', { spellOf: () => ({ id: 'ward', kind: 'ward', range: 6 }), summonsOf: () => [] });
    s.weapons.set(caster, s.item('staff', 1, 4, 'oak'));
    s.build(1000);
    s.blows.set(caster, 100);
    s.build(1100);
    expect(drawn(s.build(1100 + 4 * 125), 'fx:ward', 'impact')).toEqual([]);
    s.blows.set(caster, 200);
    s.renderer.onEvents([
      { type: 'SpellCast', casterId: caster, spellId: 'ward', targetId: caster, tile: s.tile(1, 4), burned: false },
      { type: 'Warded', id: caster },
      { type: 'Warded', id: a },
      { type: 'Warded', id: b },
    ] as never);
    s.build(2000);
    const ops = drawn(s.build(2000 + 4 * 125), 'fx:ward', 'impact');
    expect(ops.map((o) => [o.x, o.y]).sort()).toEqual([s.at(1, 4), s.at(3, 4), s.at(4, 6)].map((p) => [p.x, p.y]).sort());
  });
});

describe('T-1014 the effects layer: a stain under what stands on it', () => {
  it('draws a stain under a standing creature, before it', () => {
    const s = new Scene();
    const wolf = s.add('wolf', 3, 4);
    s.build(1000);
    s.wound(wolf, 1);
    const list = s.build(1100);
    const stain = stainsOf(s.renderer.scene).get(s.tile(3, 4));
    expect(stain).toBeDefined();
    const ops = moving(list);
    const stainOp = drawn(list, stain?.key ?? '', 'stain')[0];
    expect(stainOp).toMatchObject({ x: s.at(3, 4).x, y: s.at(3, 4).y });
    const wolfFrames = new Set([...animFrames('creature:wolf', 'idle'), ...animFrames('creature:wolf', 'hurt')]);
    const wolfAt = ops.findIndex((op) => op.kind === 'sprite' && wolfFrames.has(op.frame.id));
    expect(wolfAt).toBeGreaterThanOrEqual(0);
    expect(ops.indexOf(stainOp as DrawOp)).toBeLessThan(wolfAt);
  });

  it('T-1036: draws a stain under a sword dropped on it, the sword drawn again over it; the stain dries away and the sword stays', () => {
    const s = new Scene();
    const wolf = s.add('wolf', 3, 4);
    s.build(1000);
    s.wound(wolf, 1);
    s.build(1100);
    s.move(wolf, 5, 4);
    const key = stainsOf(s.renderer.scene).get(s.tile(3, 4))?.key ?? '';
    expect(drawn(s.build(2000), key, 'stain')).toHaveLength(1);
    // A sword dropped on the stain: 13's render-dirty signal names its chunk, which is built again with the sword in it.
    const chunk = s.world.readers.map.chunkOf(s.tile(3, 4));
    s.world.readers.register('13', { value: () => 0, stockpileAt: () => 0, renderChangesSince: (g: number) => ({ generation: 1, chunks: g < 1 ? [chunk] : [] }) });
    const sword = s.item('short_sword', 3, 4);
    Object.assign(s.world.entities.get(sword, C.Item) as Item, { containerId: 0, count: 1 });
    s.spatial.insert(sword, s.tile(3, 4));
    const swordFrame = atlas.frame(atlas.resolve('item:short_sword'), 'idle', 0, 0).id;
    const isSword = (op: DrawOp): boolean => op.kind === 'sprite' && op.frame.id === swordFrame;
    const list = s.build(3000);
    expect(list.levels.some((l) => l.layers.some((x) => x.ops.some(isSword))), 'the sword in its static layer').toBe(true);
    const ops = moving(list);
    const stain = drawn(list, key, 'stain');
    expect(stain).toHaveLength(1);
    const stainAt = ops.indexOf(stain[0] as DrawOp);
    expect(ops.findIndex((op, n) => n > stainAt && isSword(op)), 'the sword drawn again after the stain').toBeGreaterThan(stainAt);
    s.world.run(ISO_STAIN_DAYS * TICKS_PER_DAY);
    const dry = s.build(4000);
    expect(drawn(dry, key, 'stain')).toEqual([]);
    expect(dry.levels.some((l) => l.layers.some((x) => x.ops.some(isSword)))).toBe(true);
  });

  it('T-1809: an opened vault glints on each thing laid in it, the nearest to the hole first, three times', () => {
    const s = new Scene();
    const e = s.world.entities;
    const lay = (x: number, y: number): EntityId => {
      const id = e.create('item');
      e.add(id, C.Item, { type: items.index('ring'), material: materials.index('gold'), quality: 2, wear: 0, count: 1, containerId: 0, ownerId: 0, flags: 0, crafterId: 0, rotStart: 0, rotStage: 0, reservedBy: 0, carriedBy: 0 } as Item);
      e.add(id, C.Position, { x, y, z: Z });
      s.spatial.insert(id, s.tile(x, y));
      return id;
    };
    const waits = [lay(3, 3), lay(6, 3)];
    s.world.readers.register('03', { spec: () => undefined, charges: () => [], fuseZoneAt: () => 0, oreSigns: () => [], vaultsFound: () => [{ index: 0, tile: s.tile(2, 3), kind: 'tomb', opened: true, waits }] });
    s.build(1000);
    s.renderer.onEvents([{ type: 'VaultOpened', vault: 0, kind: 'tomb', tile: s.tile(2, 3), centre: s.tile(4, 3) } as never]);
    const glints = (ms: number): number => drawn(s.build(ms), 'fx:inspired_work', 'idle').length;
    expect([1100, 1300, 1700, 2500, 2800, 6000].map(glints)).toEqual([0, 1, 2, 0, 1, 0]);
  });
});
