/**
 * T-NEW (level-switch): a change of level shows one level or the other, never a part of each and never
 * the level as it was at the last visit (23 § Graphical mode › Performance). The game's renderer
 * (paced) holds the view last drawn until every layer of the new one is built as the world is now: a
 * level seen before is kept, but its chunks have changed since, and shown at once it changed to what it
 * is a few chunks a frame. A jump to another place and level is drawn at once, whole: held, the old
 * level would be shown at the new place; a jump on one level draws what it brings into view as it is
 * now. A chunk that changes every frame does not hold the view for ever.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_JUMP_TILES } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

function scene() {
  const w = new TestWorld({ seed: 'level-switch', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  const camera = new IsoCamera(w.readers.map);
  camera.resize(960, 600);
  camera.centreOn(28, 20, Z);
  const frame = (r: IsoRenderer): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  /** What the camera's view drawn at once by a new renderer shows. */
  const whole = (): DrawList => frame(new IsoRenderer({ registry, palette, atlas }));
  const granite = registry.table('materials').index('granite');
  /** A tile dug out or walled up, and the renderer told of it as the game tells it. */
  const change = (r: IsoRenderer, x: number, y: number, z: number, kind: TileKind): void => {
    const i = w.index(x, y, z);
    w.carve(i, kind, granite);
    w.discover(i);
    r.onEvents([{ type: 'TilesChanged', tiles: [i] } as unknown as GameEvent]);
  };
  const isShown = (r: IsoRenderer): boolean => r.drawnView?.z === camera.z && r.drawnView.turn === camera.turn;
  /** Frames until the camera's view is shown: the list that shows it, and how many frames it took. */
  const untilShown = (r: IsoRenderer, each: () => void = () => undefined, cap = 3000): { list: DrawList; frames: number } => {
    for (let f = 1; f <= cap; f += 1) {
      each();
      const list = frame(r);
      if (isShown(r)) return { list, frames: f };
    }
    throw new Error('never shown');
  };
  return { w, camera, frame, whole, change, untilShown };
}

/** What a list draws: each level's layers by their ops, and its moving pictures. */
const drawn = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => x.ops), l.moving]);

/** A room dug on the level under the view, in chunks all over it. */
const DUG: readonly (readonly [number, number])[] = [...Array(12).keys()].flatMap((a) => [...Array(12).keys()].map((b) => [16 + 2 * a, 8 + 2 * b] as const));

describe('T-NEW (level-switch) a change of level is a picture of one level, as it is now', () => {
  for (const ahead of [false, true]) {
    it(`a level seen before and dug since is shown as it is in its first frame (${ahead ? 'the next levels built ahead' : 'nothing built ahead'})`, () => {
      const s = scene();
      const r = new IsoRenderer({ registry, palette, atlas, paced: true, ahead });
      s.frame(r);
      s.camera.changeZ(-1);
      s.untilShown(r);
      s.camera.changeZ(1);
      s.untilShown(r);
      for (const [x, y] of DUG) s.change(r, x, y, Z - 1, TileKind.Floor);
      for (let f = 0; f < 400 && !r.settled; f += 1) s.frame(r);
      s.camera.changeZ(-1);
      const { list, frames } = s.untilShown(r);
      expect(drawn(list)).toEqual(drawn(s.whole()));
      expect(r.settled).toBe(true);
      // Held while they are built, not built all in one frame.
      expect(frames).toBeGreaterThan(1);
    });
  }

  it('while it is held the view last drawn is shown as it was', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    s.frame(r);
    s.camera.changeZ(-1);
    s.untilShown(r);
    s.camera.changeZ(1);
    const before = s.untilShown(r).list;
    for (const [x, y] of DUG) s.change(r, x, y, Z - 1, TileKind.Floor);
    s.camera.changeZ(-1);
    for (let f = 0; f < 3000; f += 1) {
      const list = s.frame(r);
      if (r.drawnView?.z === Z - 1) return;
      expect(drawn(list)).toEqual(drawn(before));
    }
    throw new Error('never shown');
  });

  it('a jump to a place near by on another level is drawn at once, whole, never the old level at the new place', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    s.frame(r);
    s.camera.changeZ(-1);
    s.untilShown(r);
    for (const [x, y] of DUG) s.change(r, x, y, Z, TileKind.Floor);
    s.camera.centreOn(28 + ISO_JUMP_TILES + 1, 20, Z);
    const list = s.frame(r);
    expect(r.drawnView).toEqual({ turn: s.camera.turn, z: Z });
    expect(drawn(list)).toEqual(drawn(s.whole()));
  });

  it('a jump on the same level (the minimap) draws what it brings into view as it is now, and what was in view within the budget', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    s.camera.resize(200, 150);
    s.camera.centreOn(10, 10, Z);
    s.frame(r);
    s.camera.centreOn(38, 38, Z);
    s.frame(r);
    for (const [x, y] of [[8, 8], [10, 10], [12, 11], [14, 9]] as const) s.change(r, x, y, Z, TileKind.Floor);
    s.camera.centreOn(10, 10, Z);
    expect(drawn(s.frame(r))).toEqual(drawn(s.whole()));
    // Tiles dug in view, and a jump that keeps their chunks in view: built within the frame's budget, as without the jump.
    s.camera.resize(960, 600);
    s.camera.centreOn(28, 20, Z);
    s.frame(r);
    for (const [x, y] of DUG) s.change(r, x, y, Z, TileKind.Floor);
    s.camera.centreOn(28 + ISO_JUMP_TILES + 1, 20, Z);
    s.frame(r);
    expect(r.settled).toBe(false);
  });

  it('a chunk that changes every frame does not hold the view for ever, on a machine that builds a tile a frame', () => {
    const s = scene();
    let now = 0;
    // Every look at the clock is far past a frame's time: each frame builds one step.
    const r = new IsoRenderer({ registry, palette, atlas, paced: true, clock: () => (now += 1000) });
    s.camera.resize(200, 150);
    s.frame(r);
    s.camera.changeZ(-1);
    let n = 0;
    const flowing = (): void => {
      n += 1;
      s.change(r, 28, 20, Z - 1, n % 2 === 0 ? TileKind.Floor : TileKind.Open);
    };
    const { frames } = s.untilShown(r, flowing, 20000);
    expect(frames).toBeGreaterThan(1);
  });
});
