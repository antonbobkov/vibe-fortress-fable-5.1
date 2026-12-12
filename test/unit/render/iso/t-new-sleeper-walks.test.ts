/**
 * T-NEW (sleeper slides): a dwarf on its way to bed walks there and lies down only where it sleeps
 * (23 § Graphical mode › Creatures). 10 gives a dwarf the `sleep` activity when it sets out for its
 * bed, so the scene took it as asleep for the whole walk, and the graphical map slid a sleeper,
 * lying face up with its `z`, tile by tile across the fortress to its bed. A creature lying down
 * (asleep or fallen) never slides.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const Z = FLAT_TEST_SURFACE_Z;
const NOON = 12 * TICKS_PER_HOUR;

function framesOf(key: string, anims: readonly string[]): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (const anim of anims) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  }
  return out;
}

const LYING = framesOf('dwarf:body/adult', ['asleep', 'lying']);
const STANDING = framesOf('dwarf:body/adult', ['idle', 'walk']);

/** A tired dwarf ten tiles from a free bed, ticked until it sets out for it. */
function bedtime(): { w: TestWorld; dwarf: EntityId; bed: TileIndex } {
  const w = new TestWorld({ seed: 't-new-sleeper', world: 'flat-test', embark: 'none', startTick: NOON });
  const bed = w.index(30, 20, Z);
  w.build('bed', bed, 'oak');
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Knud Ironhand' });
  w.setNeed(dwarf, 'rest', 95);
  for (let t = 0; t < 400 && w.game.world.entities.get(dwarf, C.Brain)?.activity !== 'sleep'; t += 1) w.step(1);
  expect(w.game.world.entities.get(dwarf, C.Brain)?.activity).toBe('sleep');
  return { w, dwarf, bed };
}

function tileOf(w: TestWorld, id: EntityId): TileIndex {
  const p = w.game.world.entities.get(id, C.Position);
  if (p === undefined) throw new Error('no position');
  return w.index(p.x, p.y, p.z);
}

function bodyOps(list: DrawList): SpriteOp[] {
  return (list.levels.find((l) => l.z === Z)?.moving ?? []).filter((op): op is SpriteOp => op.kind === 'sprite' && (LYING.has(op.frame.id) || STANDING.has(op.frame.id)));
}

describe('T-NEW a dwarf walking to bed is not drawn asleep', () => {
  it('is asleep in the scene only once it lies where it sleeps, not on the walk there', () => {
    const { w, dwarf, bed } = bedtime();
    const scene = new SceneLayers(registry);
    let walked = 0;
    for (let t = 0; t < 600 && tileOf(w, dwarf) !== bed; t += 1) {
      scene.beginFrame(w.game.world.readers, {});
      const c = scene.creatures(tileOf(w, dwarf)).find((x) => x.entity === dwarf);
      expect(c?.asleep, `tick ${t}, on the way`).toBe(false);
      // The step colour still says where it is going: the state is `asleep` from the moment it sets out.
      expect(c?.state).toBe('asleep');
      walked += 1;
      w.step(1);
    }
    expect(walked).toBeGreaterThan(5);
    expect(tileOf(w, dwarf)).toBe(bed);
    w.step(2);
    scene.beginFrame(w.game.world.readers, {});
    expect(scene.creatures(bed).find((x) => x.entity === dwarf)?.asleep).toBe(true);
  });

  it('draws the walker standing, and lies it down on its bed when its last step has slid in', () => {
    const { w, dwarf, bed } = bedtime();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(w.game.world.readers.map);
    camera.resize(480, 320);
    camera.centreOn(25, 20, Z);
    let ms = 0;
    const draw = (reducedMotion = false): SpriteOp[] => {
      ms += 50;
      return bodyOps(renderer.build({ readers: w.game.world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs: ms }));
    };
    for (let t = 0; t < 600 && tileOf(w, dwarf) !== bed; t += 1) {
      const ops = draw();
      expect(ops.length).toBeGreaterThan(0);
      for (const op of ops) expect(LYING.has(op.frame.id), `tick ${t}`).toBe(false);
      w.step(1);
    }
    w.step(2);
    // The step onto the bed is still sliding in: it walks, then lies down where it sleeps.
    const arriving = draw();
    expect(arriving.every((op) => STANDING.has(op.frame.id))).toBe(true);
    ms += 1000;
    const still = draw();
    expect(still.every((op) => LYING.has(op.frame.id))).toBe(true);
    // Lying, it is drawn on its tile, whatever its memory of a step says.
    const x = still[0]?.x;
    w.step(1);
    expect(draw().map((op) => op.x)).toContain(x);
  });

  it('a fallen creature moved a tile is drawn on its new tile at once, not slid there', () => {
    const w = new TestWorld({ seed: 't-new-fallen', world: 'flat-test', embark: 'none', startTick: NOON });
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Knud Ironhand' });
    const entities = w.game.world.entities;
    const body = entities.get(dwarf, C.Body);
    if (body === undefined) throw new Error('no body');
    body.conscious = false;
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(w.game.world.readers.map);
    camera.resize(480, 320);
    camera.centreOn(20, 20, Z);
    const draw = (ms: number): SpriteOp[] => bodyOps(renderer.build({ readers: w.game.world.readers, view: { reducedMotion: false, animFrame: 0 }, camera, marks: [], animMs: ms }));
    const before = draw(100);
    // Carried to a bed a tile away (17's `carry_patient` sets it down there).
    w.game.world.services.movement?.teleport(dwarf, w.index(21, 20, Z));
    const after = draw(150);
    const settled = draw(2000);
    expect(after.length).toBeGreaterThan(0);
    expect(after.map((op) => [op.x, op.y])).toEqual(settled.map((op) => [op.x, op.y]));
    expect(after.map((op) => op.x)).not.toEqual(before.map((op) => op.x));
  });
});
