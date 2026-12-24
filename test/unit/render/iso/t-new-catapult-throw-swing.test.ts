/**
 * Play-test 31 (T-NEW catapult-throw-unseen): a goblin catapult's throw (18's `EngineShot`) plays its
 * arm's swing, as a blow does (23 › Creatures, the catapult), facing the face it threw at; with no throw
 * heard it rests.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { SpriteOp } from '@render/iso/draw-list';
// The painter's import registers the creature drawings (the catapult's among them).
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;
const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const Z = FLAT_TEST_SURFACE_Z;

/** Frame id -> [animation, frame, facing] of the catapult's key. */
function framesOf(key: string): Map<number, [string, number, number]> {
  const s = atlas.resolve(key);
  const out = new Map<number, [string, number, number]>();
  for (const anim of Object.keys(s.def?.frames ?? {})) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.set(atlas.frame(s, anim, f * ISO_FRAME_MS, facing).id, [anim, f, facing]);
  }
  return out;
}

describe('T-NEW catapult-throw-unseen: a catapult swings its arm in each throw', () => {
  it('rests with no throw heard, and plays its attack facing the face once an EngineShot is heard', () => {
    const frames = framesOf('creature:gloam_catapult');
    expect(frames.size).toBeGreaterThan(0);
    const w = new TestWorld({ seed: 'pt31-catapult', world: 'flat-test', embark: 'none', startTick: 12 * TICKS_PER_HOUR });
    const engine = w.spawnCreature('gloam_catapult', w.index(20, 20, Z), 'hostile:gloam');
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(w.game.world.readers.map);
    camera.resize(400, 300);
    camera.centreOn(20, 20, Z);
    const pose = (animMs: number): [string, number, number] | undefined => {
      const list = renderer.build({ readers: w.game.world.readers, view: { reducedMotion: false, animFrame: 0 }, camera, marks: [], animMs });
      const op = list.levels.flatMap((l) => l.moving).find((o): o is SpriteOp => o.kind === 'sprite' && frames.has(o.frame.id));
      return op === undefined ? undefined : frames.get(op.frame.id);
    };
    expect(pose(0)?.[0]).not.toBe('attack');
    expect(pose(500)?.[0]).not.toBe('attack');
    // A stone thrown at a face due east of it.
    const shot: GameEvent = { type: 'EngineShot', partyId: 1, id: engine, tile: w.index(30, 20, Z), from: w.index(20, 20, Z), hit: true } as unknown as GameEvent;
    renderer.onEvents([shot]);
    const swing = pose(1000);
    expect(swing?.[0]).toBe('attack');
    const east = swing?.[2];
    expect(east).toBeDefined();
    expect(pose(1000 + 10 * ISO_FRAME_MS)?.[0]).not.toBe('attack');
    // One throw, one swing: the next frames rest again, facing where it threw.
    expect(pose(1000 + 20 * ISO_FRAME_MS)?.[2]).toBe(east);
  });
});
