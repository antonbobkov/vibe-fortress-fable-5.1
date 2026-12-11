/**
 * T-1107: a ward reads on the graphical map for as long as it lasts, and a hit it stops reads as
 * stopped (23 § Graphical mode › Creatures, Projectiles and effects). A warded creature wears the
 * ward's shell (`fx:ward/shell`) on every frame of its ward, after its cast's dome has closed, and
 * none after; a `DamageDealt` of amount 0 on a warded creature plays the shell's glance
 * (`fx:ward/glance`) where it was struck, and a spell bolt that struck it plays no impact; a hit that
 * hurts plays as before.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { loadContent } from '@content/loader';
import { C, type Creature, type Projectile } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, TileIndex } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS, ISO_WARD_SHELL_ALPHA } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { WARD_GLANCE_KEY, WARD_SHELL_KEY } from '@render/sprites/art/effects';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const species = registry.table<{ id: string }>('creatures');
const materials = registry.table<{ id: string }>('materials');
const spells = registry.table<{ id: string }>('spells');

const Z = 2;
/** The ward's cast and impact, less the impact's last frame: when the shell takes over. */
const CLOSING_MS = (4 + 6 - 1) * ISO_FRAME_MS;

function animFrames(key: string, anim: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * ISO_FRAME_MS, facing).id);
  return out;
}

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
    for (let y = 1; y <= 7; y += 1) for (let x = 1; x <= 7; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
    this.map = map;
    this.world = new World({ seed: 't1107', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    this.world.init();
    this.spatial = new SpatialIndex(map, this.world.entities);
    this.world.readers.setTileEntities((i) => this.spatial.at(i));
    this.world.readers.register('16', { lastEngagementTick: () => undefined, targetOf: () => 0, weaponOf: () => 0, onDuty: () => false });
  }

  tile(x: number, y: number): TileIndex {
    return this.map.index(x, y, Z);
  }

  add(speciesId: string, x: number, y: number, faction = 'fortress'): EntityId {
    const e = this.world.entities;
    const id = e.create('creature');
    e.add(id, C.Creature, { species: species.index(speciesId), name: speciesId, sex: 0, ageTicks: 0, faction, sizeClass: 1, bodyPlan: 0 } as unknown as Creature);
    e.add(id, C.Position, { x, y, z: Z });
    e.add(id, C.Body, { parts: [{ hp: 10, maxHp: 10, wounds: [], destroyed: false }], blood: 1, maxBlood: 1, pain: 0, conscious: true, permanent: [], diagnosed: false } as never);
    this.spatial.insert(id, this.tile(x, y));
    return id;
  }

  ward(id: EntityId, on: boolean): void {
    const e = this.world.entities;
    if (on) e.add(id, C.Spellbound, { effects: [{ kind: 'ward', value: 4, until: this.world.readers.calendar.tick + 600, sourceId: 0 }] });
    else e.remove(id, C.Spellbound);
  }

  wound(id: EntityId): void {
    (this.world.entities.get(id, C.Body) as { parts: { wounds: unknown[] }[] }).parts[0]?.wounds.push({ type: 'cut', severity: 'light', bleed: 0 });
  }

  bolt(from: readonly [number, number], line: readonly (readonly [number, number])[], target: EntityId): EntityId {
    const e = this.world.entities;
    const id = e.create('projectile');
    e.add(id, C.Projectile, {
      itemId: 0,
      from: this.tile(from[0], from[1]),
      to: this.tile(...(line.at(-1) as readonly [number, number])),
      progress: line.length - 1,
      shooterId: 0,
      targetId: target,
      hitRoll: 1,
      damage: 1,
      damageType: 'frost',
      spell: spells.index('frostbind'),
      line: line.map(([x, y]) => this.tile(x, y)),
    } as unknown as Projectile);
    const at = line.at(-2) as readonly [number, number];
    e.add(id, C.Position, { x: at[0], y: at[1], z: Z });
    return id;
  }

  build(animMs: number, reduced = false): DrawList {
    const camera = new IsoCamera(this.world.readers.map);
    camera.resize(640, 480);
    camera.centreOn(4, 4, Z);
    return this.renderer.build({ readers: this.world.readers, view: { reducedMotion: reduced }, camera, marks: [], animMs });
  }
}

function drawn(list: DrawList, key: string, anim: string): SpriteOp[] {
  const ids = animFrames(key, anim);
  const ops: readonly DrawOp[] = list.levels.find((l) => l.z === Z)?.moving ?? [];
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id));
}

/** The attack flash: a creature's frames washed red. */
function redWashes(list: DrawList): SpriteOp[] {
  const red = palette.color('red');
  const ops: readonly DrawOp[] = list.levels.find((l) => l.z === Z)?.moving ?? [];
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && op.tint === red && op.alpha === 0.55);
}

describe('T-1107 the ward stays readable after its dome', () => {
  it('draws the shell over a warded creature on every frame of its ward once the dome has closed, and none after', () => {
    const s = new Scene();
    const dwarf = s.add('dwarf', 4, 4);
    const other = s.add('dwarf', 2, 4);
    expect(drawn(s.build(1000), WARD_SHELL_KEY, 'shell')).toEqual([]);
    // Warded: the cast and the closing dome play first (T-1013's test), then the shell stays.
    s.ward(dwarf, true);
    expect(drawn(s.build(1000 + ISO_FRAME_MS), WARD_SHELL_KEY, 'shell')).toEqual([]);
    const at = 1000 + ISO_FRAME_MS + CLOSING_MS;
    for (let t = at; t < at + 40 * ISO_FRAME_MS; t += ISO_FRAME_MS) {
      const ops = drawn(s.build(t), WARD_SHELL_KEY, 'shell');
      expect(ops, `at ${t}`).toHaveLength(1);
      // Pulsing with the shimmer, light (not dimmed).
      expect(ops[0]?.alpha, `at ${t}`).toBe(ISO_WARD_SHELL_ALPHA[Math.floor(t / ISO_FRAME_MS) % 2]);
    }
    // Only the warded one; the ward over, no shell.
    s.ward(dwarf, false);
    expect(drawn(s.build(at + 41 * ISO_FRAME_MS), WARD_SHELL_KEY, 'shell')).toEqual([]);
    void other;
  });

  it('draws the shell at once on a creature first seen warded, and holds it still with Reduced motion', () => {
    const s = new Scene();
    const dwarf = s.add('dwarf', 4, 4);
    s.ward(dwarf, true);
    expect(drawn(s.build(1000), WARD_SHELL_KEY, 'shell')).toHaveLength(1);
    const r = new Scene();
    const d2 = r.add('dwarf', 4, 4);
    r.build(1000, true);
    r.ward(d2, true);
    for (const t of [1000, 1125, 1250]) {
      const ops = drawn(r.build(t, true), WARD_SHELL_KEY, 'shell');
      expect(ops).toHaveLength(1);
      expect(ops[0]?.alpha).toBe(ISO_WARD_SHELL_ALPHA[0]);
    }
  });
});

describe('T-1107 a hit the ward stops glances', () => {
  it('plays the glance and not the impact when a frost bolt strikes a warded creature for 0', () => {
    const s = new Scene();
    const hexer = s.add('dwarf', 1, 4, 'hostile:test');
    const dwarf = s.add('dwarf', 5, 4);
    s.ward(dwarf, true);
    const bolt = s.bolt([1, 4], [[2, 4], [3, 4], [4, 4], [5, 4]], dwarf);
    s.build(1000);
    s.build(1050);
    s.world.entities.destroy(bolt);
    s.renderer.onEvents([
      { type: 'DamageDealt', defenderId: dwarf, part: 'torso', damageType: 'frost', amount: 0, attackerId: hexer, weaponId: 0 },
      { type: 'AttackResolved', attackerId: hexer, defenderId: dwarf, targetId: dwarf, part: 'torso', damageType: 'frost', amount: 0, outcome: 'hit' },
    ] as never);
    const list = s.build(1100);
    expect(drawn(list, 'fx:frostbind', 'impact')).toEqual([]);
    expect(drawn(list, 'fx:hit', 'flash')).toEqual([]);
    // Nor the red of the attack flash over it: the glance is the picture of that attack.
    expect(redWashes(list)).toEqual([]);
    const glance = drawn(list, WARD_GLANCE_KEY, 'glance');
    expect(glance).toHaveLength(1);
    // Three frames, then gone.
    expect(drawn(s.build(1100 + 2 * ISO_FRAME_MS), WARD_GLANCE_KEY, 'glance')).toHaveLength(1);
    expect(drawn(s.build(1100 + 3 * ISO_FRAME_MS), WARD_GLANCE_KEY, 'glance')).toEqual([]);
  });

  it('plays the impact and the hurt, not the glance, when the hit still hurts, or the creature is not warded', () => {
    for (const warded of [true, false]) {
      const s = new Scene();
      const hexer = s.add('dwarf', 1, 4, 'hostile:test');
      const dwarf = s.add('dwarf', 5, 4);
      s.ward(dwarf, warded);
      const bolt = s.bolt([1, 4], [[2, 4], [3, 4], [4, 4], [5, 4]], dwarf);
      s.build(1000);
      s.build(1050);
      s.world.entities.destroy(bolt);
      const amount = warded ? 2 : 0;
      if (amount > 0) s.wound(dwarf);
      s.renderer.onEvents([
        { type: 'DamageDealt', defenderId: dwarf, part: 'torso', damageType: 'frost', amount, attackerId: hexer, weaponId: 0 },
        { type: 'AttackResolved', attackerId: hexer, defenderId: dwarf, targetId: dwarf, part: 'torso', damageType: 'frost', amount, outcome: 'hit' },
      ] as never);
      const list = s.build(1100);
      expect(redWashes(list).length, `warded ${warded}`).toBeGreaterThan(0);
      expect(drawn(list, 'fx:frostbind', 'impact'), `warded ${warded}`).toHaveLength(1);
      expect(drawn(list, WARD_GLANCE_KEY, 'glance'), `warded ${warded}`).toEqual([]);
      if (amount > 0) expect(drawn(list, 'fx:hit', 'flash')).toHaveLength(1);
    }
  });

  it('faces the glance toward who struck: a blow from the upper right flares on the back of the shell', () => {
    const s = new Scene();
    const dwarf = s.add('dwarf', 4, 4);
    const front = s.add('troll', 5, 4, 'hostile:test');
    const back = s.add('troll', 4, 3, 'hostile:test');
    s.ward(dwarf, true);
    s.build(1000);
    const frameOf = (by: EntityId): number | undefined => {
      s.renderer.onEvents([{ type: 'DamageDealt', defenderId: dwarf, part: 'torso', damageType: 'blunt', amount: 0, attackerId: by, weaponId: 0 } as never]);
      return drawn(s.build(2000 + by * 1000), WARD_GLANCE_KEY, 'glance')[0]?.frame.id;
    };
    const a = frameOf(front);
    const b = frameOf(back);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(a).not.toBe(b);
  });
});
