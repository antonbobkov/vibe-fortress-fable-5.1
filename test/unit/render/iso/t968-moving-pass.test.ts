/**
 * T-968: the moving pass asks each layer on the tiles it may draw on only (23 § Graphical mode ›
 * Performance; graphical-mode.md § Map layers). Played frame by frame, a renderer whose moving pass
 * asks every layer on every tile (`everyTile`, the pass as it was) and one that asks only where the
 * layers say draw the same lists: the same moving ops in the same order, the same creature boxes.
 */

import { describe, expect, it } from 'vitest';
import type { HeadlessGame } from '@app/headless';
import { IsoCamera } from '@render/iso/camera';
import { creatureBoxes } from '@render/iso/layers/creatures';
import type { DrawList } from '@render/iso/draw-list';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { isoAtlas, isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { itemToMove } from '../../../perf/graphics-frame';

function pair(game: HeadlessGame, centre: readonly [number, number], z: number, reducedMotion: boolean) {
  const registry = isoRegistry();
  const deps = { registry, palette: new Palette(registry), atlas: isoAtlas() };
  const every = new IsoRenderer({ ...deps, everyTile: true });
  const some = new IsoRenderer(deps);
  const camera = new IsoCamera(game.world.readers.map);
  camera.resize(1280, 720);
  camera.zoom = 2;
  camera.centreOn(centre[0], centre[1], z);
  let frame = 0;
  return {
    camera,
    /** One frame by both; `boxes` false where the every-tile pass shows none of the cut's tiles and so keeps the boxes of the frame before. */
    frame(boxes = true): void {
      frame += 1;
      const animMs = reducedMotion ? 0 : frame * 17;
      const f = { readers: game.world.readers, view: { reducedMotion, animFrame: Math.floor(animMs / 500) }, camera, marks: [], animMs };
      const a = every.build(f);
      const b = some.build(f);
      expect(movingOf(b), `frame ${frame}`).toEqual(movingOf(a));
      const boxesOf = (r: IsoRenderer): unknown => creatureBoxes(r.scene).map((x) => [x.x, x.y, x.key, x.target]);
      if (boxes) expect(boxesOf(some), `boxes, frame ${frame}`).toEqual(boxesOf(every));
      else expect(boxesOf(some)).toEqual([]);
    },
  };
}

const movingOf = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => x.key), l.moving]);

describe('T-968 the moving pass visits only the tiles that can move', () => {
  it('draws the played fixture as the every-tile pass does while it plays', async () => {
    const game = await isoFixture({ fixture: 'played-fortress.deepholm', ticks: 0 });
    for (const reduced of [false, true]) {
      const p = pair(game, [45, 93], 27, reduced);
      for (let f = 0; f < 12; f += 1) {
        p.frame();
        game.step(25);
      }
      // A turn and a level down, with the memory of the frames before.
      p.camera.turnBy(1);
      p.frame();
      // A level down, into the rock: no tile shows a creature, and the boxes are empty.
      p.camera.z -= 1;
      p.frame(false);
    }
  }, 120_000);

  it('draws the reference fortress as the every-tile pass does with an item moved each frame', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
    const item = itemToMove(game, 48, 77, 27);
    expect(item).not.toBeNull();
    const p = pair(game, [48, 77], 27, false);
    for (let f = 0; f < 6; f += 1) {
      game.world.services.items?.dropAt(item?.id as number, f % 2 === 0 ? (item?.to as number) : (item?.from as number));
      p.frame();
      game.step(10);
    }
  }, 120_000);
});
