/**
 * T-1129, T-1141: the graphical map's work and rest poses (23 § Graphical mode › Creatures › Work
 * poses). A dwarf working a job takes the pose of its kind of work, chosen from the job type's row
 * (its tool, its work tile, its skill), not from the job's id: a builder taps with a hammer, a mason
 * smoothing or engraving taps a chisel with a mallet (dust flies), a craftsdwarf works its hands at
 * its workshop, a farmer stoops over its plot, a fisher holds a rod over the water. Each faces the
 * tile it works at every turn, the carried thing put away; Reduced motion holds frame 0. A dwarf on
 * a chair sits, and one eating there lifts its hand to its mouth, facing the table. A walker in
 * water is cut at the surface with a ripple round it, and floats with its head out in deep water.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS, ISO_SWIM_SHOWN_PX } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { creatureBoxes, facingOf } from '@render/iso/layers/creatures';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { fluidHeightPx } from '@render/sprites/art/fluids';
import { CHIPS_KEY } from '@render/sprites/art/chips';
import { DWARF_FRAMES, HANDS_BUSY, HUMANOID_FRAMES, humanoidPose } from '@render/sprites/art/creatures-humanoid';
import { TOOL_IDS, TOOL_KEYS, toolKey } from '@render/sprites/art/gear-layers';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { type Chores, choresWorld, working, Z } from '../../../golden/iso/work-poses-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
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
const tools = new Map(TOOL_IDS.map((t) => [t, framesOf(toolKey(t))]));
const chips = framesOf(CHIPS_KEY);

interface Drawn {
  readonly ops: DrawOp[];
  readonly renderer: IsoRenderer;
}

function draw(w: Chores['w'], renderer: IsoRenderer, animMs: number, turn = 0, reducedMotion = false): Drawn {
  const camera = new IsoCamera(w.game.world.readers.map);
  camera.resize(800, 600);
  camera.turnBy(toTurn(turn));
  camera.centreOn(22, 16, Z);
  const list: DrawList = renderer.build({ readers: w.game.world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs });
  return { ops: [...(list.levels.find((l) => l.z === Z)?.moving ?? [])], renderer };
}

/** The sprites drawn for one creature: those anchored at its picture's anchor (inside its box). */
function opsOf(d: Drawn, id: EntityId): SpriteOp[] {
  const box = creatureBoxes(d.renderer.scene).find((b) => b.target === id);
  if (box === undefined) return [];
  const sprites = d.ops.filter((op): op is SpriteOp => op.kind === 'sprite');
  const lead = sprites.find((op) => body.has(op.frame.id) && op.x >= box.x && op.x <= box.x + box.w && op.y >= box.y && op.y <= box.y + box.h);
  if (lead === undefined) return [];
  return sprites.filter((op) => op.x === lead.x && op.y === lead.y);
}

function bodyOf(ops: readonly SpriteOp[]): [string, number, number] | undefined {
  return ops.map((op) => body.get(op.frame.id)).find((x) => x !== undefined);
}

let c: Chores;
const tile = (id: EntityId): TileIndex => {
  const p = c.w.game.world.entities.get(id, C.Position);
  return c.w.index(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0);
};
/** The facing toward `target` from where `id` stands, at a turn. */
const toward = (id: EntityId, target: TileIndex, turn: number): number => {
  const a = c.w.game.world.readers.map.unpack(tile(id));
  const b = c.w.game.world.readers.map.unpack(target);
  return facingOf(Math.sign(b.x - a.x), Math.sign(b.y - a.y), toTurn(turn));
};

beforeAll(() => {
  c = choresWorld('t1129-work-poses');
  const scene = new SceneLayers(registry);
  const posed = (): boolean => {
    scene.beginFrame(c.w.game.world.readers, {});
    return [c.builder, c.mason, c.crafter, c.farmer, c.fisher].every((id) => working(c.w, id)) && scene.seat(c.eater)?.eating === true;
  };
  c.w.until(posed, 1500);
  expect(posed()).toBe(true);
}, 120_000);

describe('T-1129 T-1141 the work and rest poses', () => {
  it('gives an adult dwarf two-frame tap, craft, tend and sit animations beside its swing, and a child none', () => {
    expect(DWARF_FRAMES).toEqual({ ...HUMANOID_FRAMES, work: 3, tap: 2, craft: 2, tend: 2, sit: 2, drink: 2, eat: 2, warm: 2, huddle: 2, chat: 2 });
    expect(atlas.resolve(BODY).def?.frames).toEqual(DWARF_FRAMES);
    expect(atlas.resolve('dwarf:body/child').def?.frames).toEqual(HUMANOID_FRAMES);
    expect([...HANDS_BUSY].sort()).toEqual(['craft', 'drink', 'eat', 'huddle', 'sit', 'tap', 'tend', 'warm', 'work']);
    // Each work tool is drawn only in the pose it is used in.
    expect(Object.keys(atlas.resolve(toolKey('hammer')).def?.frames ?? {})).toEqual(['tap']);
    expect(Object.keys(atlas.resolve(toolKey('chisel')).def?.frames ?? {})).toEqual(['tap']);
    expect(Object.keys(atlas.resolve(toolKey('rod')).def?.frames ?? {})).toEqual(['tend']);
    for (const key of TOOL_KEYS) {
      const def = atlas.resolve(key).def;
      expect(def?.tint, key).toBe('none');
      for (const [anim, n] of Object.entries(def?.frames ?? {})) {
        for (let f = 0; f < n; f += 1) for (const facing of [0, 3]) expect(atlas.pixels(atlas.frame(atlas.resolve(key), anim, f * ISO_FRAME_MS, facing)).empty(), `${key} ${anim} ${f} ${facing}`).toBe(false);
      }
    }
    // The tap is raised, then struck down in front; the stoop is lower than standing.
    expect(humanoidPose('adult', 'tap', 0, 0).handR.y).toBeLessThan(humanoidPose('adult', 'tap', 1, 0).handR.y);
    expect(humanoidPose('adult', 'tend', 0, 0).head.y).toBeGreaterThan(humanoidPose('adult', 'idle', 0, 0).head.y);
    // Seated, the eating hand goes up to the mouth and back.
    expect(humanoidPose('adult', 'sit', 1, 0).handR.y).toBeLessThan(humanoidPose('adult', 'sit', 0, 0).handR.y);
  });

  it('the scene picks the pose from the job type: tool, work tile, then skill', () => {
    const scene = new SceneLayers(registry);
    scene.beginFrame(c.w.game.world.readers, {});
    expect(scene.work(c.builder)).toMatchObject({ verb: 'tap', tool: 'hammer', target: c.wall, item: 0 });
    expect(scene.work(c.mason)).toMatchObject({ verb: 'tap', tool: 'chisel', target: c.smoothed, item: 0 });
    expect(scene.work(c.crafter)).toMatchObject({ verb: 'craft', tool: null, item: 0 });
    expect(scene.work(c.farmer)).toMatchObject({ verb: 'tend', tool: null, item: 0 });
    const fish = scene.work(c.fisher);
    expect(fish).toMatchObject({ verb: 'tend', tool: 'rod', item: 0 });
    // The rod is held over the water, not over the bank the fisher stands on.
    expect(c.w.map.fluidLevelAt(fish?.target as TileIndex)).toBeGreaterThan(0);
    // Resting is not work; a seat is not given to a worker.
    expect(scene.work(c.eater)).toBeNull();
    expect(scene.seat(c.eater)).toEqual({ eating: true, drink: false, table: c.table, fire: null });
    expect(scene.seat(c.builder)).toBeNull();
    expect(scene.work(c.wader)).toBeNull();
  });

  const cases: readonly [string, () => EntityId, string, string | null, () => TileIndex | null][] = [
    ['builder', () => c.builder, 'tap', 'hammer', () => c.wall],
    ['mason', () => c.mason, 'tap', 'chisel', () => c.smoothed],
    ['crafter', () => c.crafter, 'craft', null, () => null],
    ['farmer', () => c.farmer, 'tend', null, () => null],
    ['fisher', () => c.fisher, 'tend', 'rod', () => null],
    ['eater', () => c.eater, 'sit', 'bread', () => c.table],
  ];

  for (const [name, who, anim, tool, at] of cases) {
    it(`a ${name} plays ${anim}${tool === null ? '' : ` with its ${tool}`}, facing its work at every turn`, () => {
      const renderer = new IsoRenderer({ registry, palette, atlas });
      const id = who();
      const scene = new SceneLayers(registry);
      scene.beginFrame(c.w.game.world.readers, {});
      // A craftsdwarf at a workshop whose work tile is its middle, and a farmer on its plot, stand on
      // the tile they work: they keep the way they came.
      const worked = at() ?? scene.work(id)?.target ?? null;
      const target = worked === tile(id) ? null : worked;
      for (const turn of [0, 1, 2, 3]) {
        const seen = new Set<number>();
        const facings = new Set<number>();
        for (let k = 0; k < 10; k += 1) {
          const ops = opsOf(draw(c.w, renderer, 3000 + turn * 10000 + k * ISO_FRAME_MS, turn), id);
          const b = bodyOf(ops);
          expect(b?.[0], `turn ${turn} step ${k}`).toBe(anim);
          seen.add(b?.[1] as number);
          facings.add(b?.[2] as number);
          if (target !== null) expect(b?.[2], `turn ${turn} faces its work`).toBe(toward(id, target, turn));
          for (const [t, frames] of tools) {
            const held = ops.find((op) => frames.has(op.frame.id));
            if (t === tool) expect(frames.get(held?.frame.id as number)?.[0], `the ${t} in its hands`).toBe(anim);
            else expect(held, `no ${t}`).toBeUndefined();
          }
        }
        expect([...seen].sort()).toEqual([0, 1]);
        expect(facings.size, 'it does not turn while it works').toBe(1);
      }
    });
  }

  it('dust flies from the chisel on its strike, not from the hammer', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const near = (d: Drawn, id: EntityId): number => {
      const box = creatureBoxes(d.renderer.scene).find((b) => b.target === id);
      if (box === undefined) return 0;
      return d.ops.filter((op): op is SpriteOp => op.kind === 'sprite' && chips.has(op.frame.id) && Math.abs(op.x - (box.x + box.w / 2)) < 24 && Math.abs(op.y - (box.y + box.h / 2)) < 24).length;
    };
    let mason = 0;
    let builder = 0;
    for (let k = 0; k < 12; k += 1) {
      const d = draw(c.w, renderer, 3000 + k * ISO_FRAME_MS);
      const n = near(d, c.mason);
      if (n > 0) expect(bodyOf(opsOf(d, c.mason))?.[1], 'dust on the strike').toBe(1);
      mason += n;
      builder += near(d, c.builder);
    }
    expect(mason).toBeGreaterThan(0);
    expect(builder).toBe(0);
  });

  it('with Reduced motion each holds frame 0 of its pose, and nothing flies', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (const ms of [0, 250, 500, 750]) {
      const d = draw(c.w, renderer, ms, 0, true);
      for (const [, who, anim] of cases) expect(bodyOf(opsOf(d, who()))?.slice(0, 2)).toEqual([anim, 0]);
      expect(d.ops.some((op) => op.kind === 'sprite' && chips.has(op.frame.id))).toBe(false);
    }
  });

  it('a wader is cut at the surface with a ripple round it; in deep water it floats, its head out', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const shallow = opsOf(draw(c.w, renderer, 0, 0, true), c.wader);
    const lead = shallow[0] as SpriteOp;
    expect(lead.clip?.y1).toBe(lead.y - fluidHeightPx(c.w.map.fluidLevelAt(c.pool)));
    expect(shallow.every((op) => op.clip?.y1 === lead.clip?.y1)).toBe(true);
    const d = draw(c.w, renderer, 0, 0, true);
    expect(d.ops.some((op) => op.kind === 'diamond' && op.x === lead.x && op.y === (lead.clip?.y1 ?? 0))).toBe(true);
    // A dry dwarf is not cut.
    expect(opsOf(d, c.builder).every((op) => op.clip === undefined)).toBe(true);
    // Deep: drawn lower, the surface higher; the head still out.
    c.w.setFluid(tile(c.wader), 7);
    const deep = opsOf(draw(c.w, renderer, 0, 0, true), c.wader)[0] as SpriteOp;
    c.w.setFluid(tile(c.wader), 2);
    expect(deep.clip?.y1).toBe(lead.y - fluidHeightPx(7));
    // Its head, from its first opaque row, stands ISO_SWIM_SHOWN_PX over the surface.
    const px = atlas.pixels(deep.frame);
    let row = 0;
    while (row < deep.frame.h && ![...Array(deep.frame.w).keys()].some((i) => px.alphaAt(i, row) > 0)) row += 1;
    expect((deep.clip?.y1 ?? 0) - (deep.y - deep.frame.anchor.y + row)).toBe(ISO_SWIM_SHOWN_PX);
  });
});

describe('T-1129 a dwarf on its way walks', () => {
  it('a hungry dwarf walking to the chair is not drawn sitting', () => {
    const { w, eater } = choresWorld('t1129-walk');
    const renderer = new IsoRenderer({ registry, palette, atlas });
    let walked = false;
    for (let t = 0; t < 400 && !walked; t += 1) {
      w.step(1);
      const p = w.game.world.entities.get(eater, C.Position);
      const sc = new SceneLayers(registry);
      sc.beginFrame(w.game.world.readers, {});
      if (sc.seat(eater) !== null || p === undefined) continue;
      const b = bodyOf(opsOf({ ...draw(w, renderer, t * ISO_FRAME_MS), renderer }, eater));
      if (b?.[0] === 'walk') walked = true;
      expect(b?.[0]).not.toBe('sit');
    }
    expect(walked).toBe(true);
  });
});
