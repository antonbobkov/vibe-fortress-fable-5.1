/**
 * T-1150: on the graphical map a dwarf bends to take a thing up and to set it down (the tend pose's
 * two frames, once), steps up and down a stair or a ramp along the slope between the two levels,
 * and drops when it falls, faster as it goes, in its hurt pose (23 § Graphical mode › Creatures).
 * Reduced motion draws none of it: the dwarf stands on its tile.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_FALL_MS, ISO_FRAME_MS, ISO_STEP_TWEEN_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { carryKeyOf } from '@render/sprites/art/carried';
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
const BODY = 'dwarf:body/adult';

/** Frame id -> [animation, frame] of a key, in every facing. */
function framesOf(key: string): Map<number, [string, number]> {
  const s = atlas.resolve(key);
  const out = new Map<number, [string, number]>();
  for (const anim of Object.keys(s.def?.frames ?? {})) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.set(atlas.frame(s, anim, f * ISO_FRAME_MS, facing).id, [anim, f]);
  }
  return out;
}

const body = framesOf(BODY);
const barrelFrames = framesOf(carryKeyOf('container/barrel'));

interface Seen {
  /** The body's animation and frame, and where it is drawn (world px). */
  readonly pose: [string, number] | undefined;
  readonly x: number;
  readonly y: number;
  /** Where the carried barrel is drawn, or null. */
  readonly barrel: { x: number; y: number } | null;
  /** The level whose moving pictures it is drawn with. */
  readonly level: number | undefined;
}

class Stage {
  readonly w = new TestWorld({ seed: 't1150', world: 'flat-test', embark: 'none', startTick: NOON });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });
  readonly dwarf: EntityId;

  constructor(x: number, y: number, z: number) {
    this.dwarf = this.w.spawnDwarf({ at: this.w.index(x, y, z), name: 'Knud Ironhand' });
  }

  camera(z = Z): IsoCamera {
    const camera = new IsoCamera(this.w.game.world.readers.map);
    camera.resize(400, 300);
    camera.centreOn(20, 20, z);
    return camera;
  }

  draw(animMs: number, reducedMotion = false, z = Z): Seen {
    const list: DrawList = this.renderer.build({ readers: this.w.game.world.readers, view: { reducedMotion, animFrame: 0 }, camera: this.camera(z), marks: [], animMs });
    const ops = list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite');
    const lead = ops.find((op) => body.has(op.frame.id));
    const barrel = ops.find((op) => barrelFrames.has(op.frame.id));
    const level = list.levels.find((l) => lead !== undefined && l.moving.includes(lead))?.z;
    return { pose: lead === undefined ? undefined : body.get(lead.frame.id), x: lead?.x ?? NaN, y: lead?.y ?? NaN, barrel: barrel === undefined ? null : { x: barrel.x, y: barrel.y }, level };
  }

  /** Where the middle of a tile's floor is drawn, world px. */
  at(x: number, y: number, z: number): { x: number; y: number } {
    const p = this.camera().projection;
    const v = p.viewOf(x, y);
    const s = p.projectView(v.u + 0.5, v.v + 0.5, z);
    return { x: s.sx, y: s.sy };
  }

  /** Carve a tile and mark it discovered. */
  carve(x: number, y: number, z: number, kind: TileKind): void {
    const i = this.w.index(x, y, z);
    this.w.carve(i, kind);
    this.w.discover(i);
  }

  move(x: number, y: number, z: number): void {
    this.w.game.world.services.movement?.teleport(this.dwarf, this.w.index(x, y, z));
  }

  carry(item: EntityId): void {
    this.w.items.attachToCarrier(item, this.dwarf);
    (this.w.game.world.entities.get(this.dwarf, C.Worker) as { carrying: EntityId }).carrying = item;
  }

  drop(item: EntityId, x: number, y: number): void {
    this.w.items.dropAt(item, this.w.index(x, y, Z));
    (this.w.game.world.entities.get(this.dwarf, C.Worker) as { carrying: EntityId }).carrying = 0;
  }
}

describe('T-1150 a dwarf bends to take things up and set them down, and climbs and falls', () => {
  it('bends to take a thing up (stooped, then the hands at the floor) before it carries it, and after setting it down', () => {
    const s = new Stage(20, 20, Z);
    const barrel = s.w.spawnItem('barrel', 'oak', s.w.index(20, 20, Z));
    expect(s.draw(0).pose?.[0]).toBe('idle');
    s.carry(barrel);
    const first = s.draw(1000);
    expect(first.pose).toEqual(['tend', 0]);
    // The thing is at its hands on the floor while it bends.
    expect(first.barrel).not.toBeNull();
    expect(first.barrel?.y).toBeGreaterThan(first.y - 4);
    expect(s.draw(1000 + ISO_FRAME_MS).pose).toEqual(['tend', 1]);
    const after = s.draw(1000 + 2 * ISO_FRAME_MS);
    expect(after.pose?.[0]).toBe('idle');
    // Up in its arms once it has stood.
    expect(after.barrel?.y).toBeLessThan(after.y - 4);
    s.drop(barrel, 20, 20);
    const down = s.draw(3000);
    expect(down.pose).toEqual(['tend', 1]);
    expect(down.barrel).toBeNull();
    expect(s.draw(3000 + ISO_FRAME_MS).pose).toEqual(['tend', 0]);
    expect(s.draw(3000 + 2 * ISO_FRAME_MS).pose?.[0]).toBe('idle');
  });

  it('does not bend for a thing used up in its hands (eaten, drunk)', () => {
    const s = new Stage(20, 20, Z);
    const barrel = s.w.spawnItem('barrel', 'oak', s.w.index(20, 20, Z));
    s.carry(barrel);
    s.draw(0);
    s.draw(1000);
    s.w.game.world.entities.destroy(barrel);
    (s.w.game.world.entities.get(s.dwarf, C.Worker) as { carrying: EntityId }).carrying = 0;
    expect(s.draw(2000).pose?.[0]).toBe('idle');
  });

  it('with Reduced motion does not bend: it stands, holding the thing at once', () => {
    const s = new Stage(20, 20, Z);
    const barrel = s.w.spawnItem('barrel', 'oak', s.w.index(20, 20, Z));
    s.draw(0, true);
    s.carry(barrel);
    const seen = s.draw(1000, true);
    expect(seen.pose).toEqual(['idle', 0]);
    expect(seen.barrel?.y).toBeLessThan(seen.y - 4);
  });

  it('steps up a stair between the two levels\' heights, walking, and is on its tile with Reduced motion', () => {
    for (const reduced of [false, true]) {
      const s = new Stage(20, 20, Z - 1);
      s.carve(20, 20, Z - 1, TileKind.StairsUp);
      s.carve(20, 20, Z, TileKind.StairsDown);
      s.draw(0, reduced);
      s.move(20, 20, Z);
      const low = s.at(20, 20, Z - 1);
      const high = s.at(20, 20, Z);
      const start = s.draw(1000, reduced);
      const mid = s.draw(1000 + ISO_STEP_TWEEN_MS / 2, reduced);
      if (reduced) {
        expect(mid).toMatchObject({ x: high.x, y: high.y, pose: ['idle', 0] });
        continue;
      }
      expect(start).toMatchObject(low);
      expect(mid.y).toBe(Math.round((low.y + high.y) / 2));
      expect(mid.pose?.[0]).toBe('walk');
      expect(s.draw(1000 + ISO_STEP_TWEEN_MS, reduced)).toMatchObject(high);
    }
  });

  it('coming down a stair, is drawn with the level its feet are still at, so that level does not cover it', () => {
    const s = new Stage(20, 20, Z);
    s.carve(20, 20, Z - 1, TileKind.StairsUp);
    s.carve(20, 20, Z, TileKind.StairsDown);
    s.draw(0);
    s.move(20, 20, Z - 1);
    expect(s.draw(1000).level).toBe(Z);
    const mid = s.draw(1000 + ISO_STEP_TWEEN_MS / 2);
    expect(mid.level).toBe(Z);
    expect(mid.y).toBe(Math.round((s.at(20, 20, Z).y + s.at(20, 20, Z - 1).y) / 2));
    // Down, it is with its own level (seen from there: the stair over it hides it from the level above).
    expect(s.draw(1000 + ISO_STEP_TWEEN_MS, false, Z - 1)).toMatchObject({ ...s.at(20, 20, Z - 1), level: Z - 1 });
  });

  it('slides in from a level above the view that was not drawn: coming down a stair into view', () => {
    const s = new Stage(20, 20, Z + 1);
    s.carve(20, 20, Z + 1, TileKind.StairsDown);
    s.carve(20, 20, Z, TileKind.StairsUp);
    // The view's level is Z: the dwarf on Z + 1 is not drawn.
    expect(s.draw(0).pose).toBeUndefined();
    s.move(20, 20, Z);
    s.draw(1000);
    const mid = s.draw(1000 + ISO_STEP_TWEEN_MS / 2);
    // Drawn with the view's level, never above it, half way down from the level above.
    expect(mid.level).toBe(Z);
    expect(mid.y).toBe(Math.round((s.at(20, 20, Z + 1).y + s.at(20, 20, Z).y) / 2));
  });

  it('steps up a ramp along its slope: across and up together', () => {
    const s = new Stage(20, 20, Z - 1);
    s.carve(20, 20, Z - 1, TileKind.Ramp);
    s.carve(20, 20, Z, TileKind.Open);
    s.draw(0);
    s.move(21, 20, Z);
    const from = s.at(20, 20, Z - 1);
    const to = s.at(21, 20, Z);
    s.draw(1000);
    const mid = s.draw(1000 + ISO_STEP_TWEEN_MS / 2);
    expect(mid.x).toBe(Math.round((from.x + to.x) / 2));
    expect(mid.y).toBe(Math.round((from.y + to.y) / 2));
  });

  it('drops when it falls, over a few frames and faster as it goes, in its hurt pose; with Reduced motion it is below at once', () => {
    for (const reduced of [false, true]) {
      const s = new Stage(20, 20, Z);
      for (let z = Z - 2; z <= Z; z += 1) s.carve(21, 20, z, TileKind.Open);
      s.carve(21, 20, Z - 3, TileKind.Floor);
      s.draw(0, reduced);
      s.move(21, 20, Z);
      const heard: GameEvent[] = [];
      s.w.game.world.services.movement?.fall(s.dwarf, { tick: 0, emit: (e) => heard.push(e) });
      expect(heard).toEqual([expect.objectContaining({ type: 'Fell', levels: 3 })]);
      s.renderer.onEvents(heard);
      const top = s.at(20, 20, Z);
      const bottom = s.at(21, 20, Z - 3);
      const ms = ISO_FALL_MS * Math.sqrt(3);
      if (reduced) {
        expect(s.draw(1000 + ms / 2, true)).toMatchObject(bottom);
        continue;
      }
      const start = s.draw(1000);
      expect(start).toMatchObject({ ...top, pose: ['hurt', 0] });
      const half = s.draw(1000 + ms / 2);
      expect(half.pose).toEqual(['hurt', 0]);
      // Half way across, but three quarters of the way down: 1 − t² of the drop is left.
      const across = s.at(20, 20, Z - 3);
      expect(half.y).toBe(Math.round(bottom.y + (across.y - bottom.y) / 2 + (top.y - across.y) * 0.75));
      // Still in the upper half of its drop: it falls faster as it goes.
      expect(half.y).toBeLessThan((top.y + bottom.y) / 2);
      expect(s.draw(1000 + ms)).toMatchObject(bottom);
      expect(s.draw(1000 + ms).pose?.[0]).not.toBe('hurt');
    }
  });
});
