/**
 * T-NEW (work swing): a dwarf working a job done with a pick or an axe swings it at the face or the
 * tree it works (23 § Graphical mode › Creatures): the `work` animation, facing the tile it works at
 * every turn of the camera, the tool in its hands, and chips and dust in the struck material's
 * colour from the step the stroke lands on. With Reduced motion it holds the tool wound up, and
 * nothing flies.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { facingOf } from '@render/iso/layers/creatures';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { CHIPS_KEY } from '@render/sprites/art/chips';
import { DWARF_FRAMES, HUMANOID_FRAMES, humanoidPose } from '@render/sprites/art/creatures-humanoid';
import { gearKey } from '@render/sprites/art/gear-layers';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const Z = FLAT_TEST_SURFACE_Z;
const NOON = 12 * TICKS_PER_HOUR;
const BODY = 'dwarf:body/adult';

/** Frame id -> [animation, frame, facing] of a key. */
function framesOf(key: string): Map<number, [string, number, number]> {
  const s = atlas.resolve(key);
  const out = new Map<number, [string, number, number]>();
  for (const anim of Object.keys(s.def?.frames ?? {})) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.set(atlas.frame(s, anim, f * ISO_FRAME_MS, facing).id, [anim, f, facing]);
  }
  return out;
}

const body = framesOf(BODY);
const pick = framesOf(gearKey('pick'));
const chips = framesOf(CHIPS_KEY);

/** A miner holding an iron pick, beside a granite wall designated to dig, ticked until it works the face. */
function miner(): { w: TestWorld; dwarf: EntityId; face: TileIndex } {
  const w = new TestWorld({ seed: 't-new-work-swing', world: 'flat-test', embark: 'none', startTick: NOON });
  const granite = registry.table('materials').index('granite');
  const face = w.index(21, 20, Z);
  w.carve(face, TileKind.Wall, granite);
  const at = w.index(20, 20, Z);
  const dwarf = w.spawnDwarf({ at, name: 'Knud Ironhand', skills: { mining: 1 } });
  w.setLabor(dwarf, 'mining');
  const tool = w.spawnItem('pick', 'iron', at);
  w.game.world.services.items?.attachToCarrier(tool, dwarf);
  const worker = w.game.world.entities.get(dwarf, C.Worker);
  if (worker === undefined) throw new Error('no worker');
  w.game.world.entities.add(dwarf, C.Worker, { ...worker, toolId: tool });
  w.pathing.connectivity.rebuildDirty();
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [face], priority: 1 } as never).ok).toBe(true);
  w.until((t) => t.readers.of<JobsReader>('11').forWorker(dwarf)?.state === 'working', 400);
  expect(w.readers.of<JobsReader>('11').forWorker(dwarf)?.state).toBe('working');
  return { w, dwarf, face };
}

function draw(w: TestWorld, renderer: IsoRenderer, animMs: number, turn = 0, reducedMotion = false): SpriteOp[] {
  const camera = new IsoCamera(w.game.world.readers.map);
  camera.resize(320, 240);
  camera.turnBy(toTurn(turn));
  camera.centreOn(20, 20, Z);
  const list: DrawList = renderer.build({ readers: w.game.world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs });
  return (list.levels.find((l) => l.z === Z)?.moving ?? []).filter((op): op is SpriteOp => op.kind === 'sprite');
}

describe('T-NEW a worker swings its tool at its work', () => {
  it('gives an adult dwarf and its gear a three-frame work swing, and a child none', () => {
    expect(DWARF_FRAMES).toMatchObject({ ...HUMANOID_FRAMES, work: 3 });
    expect(atlas.resolve(BODY).def?.frames).toEqual(DWARF_FRAMES);
    expect(atlas.resolve(gearKey('pick')).def?.frames).toEqual(DWARF_FRAMES);
    expect(atlas.resolve('dwarf:body/child').def?.frames).toEqual(HUMANOID_FRAMES);
    // Wound up over the head, struck down in front, eased back.
    const up = humanoidPose('adult', 'work', 0, 0);
    const down = humanoidPose('adult', 'work', 1, 0);
    expect(up.handR.y).toBeLessThan(down.handR.y);
    expect(up.weapon).toBeLessThan(-90);
    expect(down.weapon).toBeGreaterThan(0);
    // From behind the blow goes into the picture, at the face beyond it.
    expect(humanoidPose('adult', 'work', 1, 3).weapon).toBeLessThan(0);
  });

  it('the scene says what a dwarf works with and where', () => {
    const { w, dwarf, face } = miner();
    const scene = new SceneLayers(registry);
    scene.beginFrame(w.game.world.readers, {});
    const work = scene.work(dwarf);
    expect(work?.tool).toBe('pick');
    expect(work?.target).toBe(face);
    expect(work?.item).toBe(w.game.world.entities.get(dwarf, C.Worker)?.toolId);
  });

  it('swings the pick at the face it digs, facing it at every turn, with chips on the strike', () => {
    const { w } = miner();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const granite = palette.color(registry.table<{ id: string; color: string }>('materials').byId('granite')?.color ?? '');
    for (const turn of [0, 1, 2, 3]) {
      const seen = new Set<number>();
      let flew = 0;
      // A whole stroke and more, a frame each step, past the walk's last step.
      for (let k = 0; k < 10; k += 1) {
        const ops = draw(w, renderer, 2000 + turn * 10000 + k * ISO_FRAME_MS, turn);
        const b = ops.map((op) => body.get(op.frame.id)).find((x) => x !== undefined);
        expect(b?.[0], `turn ${turn} step ${k}`).toBe('work');
        seen.add(b?.[1] as number);
        // It faces the face: east of it, whatever way the camera is turned.
        expect(b?.[2]).toBe(facingOf(1, 0, toTurn(turn)));
        const held = ops.find((op) => pick.has(op.frame.id));
        expect(held, 'the pick in its hands').toBeDefined();
        expect(pick.get(held?.frame.id as number)?.[0]).toBe('work');
        const c = ops.filter((op) => chips.has(op.frame.id));
        if (c.length > 0) {
          flew += 1;
          expect(b?.[1], 'chips fly from the strike on').not.toBe(0);
          expect(c[0]?.tint).toBe(granite);
        }
      }
      expect([...seen].sort()).toEqual([0, 1, 2]);
      expect(flew).toBeGreaterThan(0);
    }
  });

  it('with Reduced motion holds the tool wound up, and nothing flies', () => {
    const { w } = miner();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (const ms of [0, 250, 500]) {
      const ops = draw(w, renderer, ms, 0, true);
      const b = ops.map((op) => body.get(op.frame.id)).find((x) => x !== undefined);
      expect(b?.slice(0, 2)).toEqual(['work', 0]);
      expect(ops.some((op) => chips.has(op.frame.id))).toBe(false);
    }
  });

  it('a miner walking with its pick holds it; one with no job and no tool holds nothing', () => {
    const { w, dwarf } = miner();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const board = w.readers.of<JobsReader>('11');
    const job = board.forWorker(dwarf);
    // The job done, it stands idle with its pick in hand.
    w.until((t) => t.readers.of<JobsReader>('11').forWorker(dwarf) === undefined, 4000);
    expect(job).toBeDefined();
    const idle = draw(w, renderer, 50000);
    expect(idle.map((op) => body.get(op.frame.id)?.[0]).find((x) => x !== undefined)).not.toBe('work');
    expect(idle.some((op) => pick.has(op.frame.id))).toBe(true);
    const worker = w.game.world.entities.get(dwarf, C.Worker);
    if (worker === undefined) throw new Error('no worker');
    w.game.world.entities.add(dwarf, C.Worker, { ...worker, toolId: 0 });
    expect(draw(w, renderer, 60000).some((op) => pick.has(op.frame.id))).toBe(false);
  });
});
