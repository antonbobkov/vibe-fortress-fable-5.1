/**
 * T-1180: the graphical map's need and leisure poses (23 § Graphical mode › Creatures › Need poses).
 * A dwarf standing at its needs takes a pose chosen from 10's errand: drinking (a mug in its hand)
 * and eating (a bite of bread) at its errand's tile, warming its hands at the hearth, huddled when
 * it shelters, talking (a speech puff over it while its hand is up). The warmers and the sheltering
 * face the hearth's middle, a talker the dwarf it talks to, a dwarf on a chair by the fire with no
 * table turns to the fire; a seated meal shows its mug or bread over the beard. Reduced motion holds
 * frame 0. A dwarf walking to its drink walks.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { creatureBoxes, facingOf } from '@render/iso/layers/creatures';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { DWARF_BEARD_STYLES, DWARF_FRAMES, HANDS_BUSY, humanoidPose } from '@render/sprites/art/creatures-humanoid';
import { toolKey } from '@render/sprites/art/gear-layers';
import { TALK_KEY } from '@render/sprites/art/talk';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { type Needs, needsWorld, stage, Z } from '../../../golden/iso/need-poses-world';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const BODY = 'dwarf:body/adult';
const NEW_POSES = ['drink', 'eat', 'warm', 'huddle', 'chat'] as const;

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
const mug = framesOf(toolKey('mug'));
const bread = framesOf(toolKey('bread'));
const talk = framesOf(TALK_KEY);
const beards = new Map<number, string>();
for (const name of DWARF_BEARD_STYLES) for (const id of framesOf(`dwarf:beard/${name}`).keys()) beards.set(id, name);

interface Drawn {
  readonly ops: DrawOp[];
  readonly renderer: IsoRenderer;
}

function draw(w: TestWorld, renderer: IsoRenderer, animMs: number, turn = 0, reducedMotion = false, centre: readonly [number, number] = [20, 14]): Drawn {
  const camera = new IsoCamera(w.game.world.readers.map);
  camera.resize(800, 600);
  camera.turnBy(toTurn(turn));
  camera.centreOn(centre[0], centre[1], Z);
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

/** The speech puffs drawn over one creature: a puff whose tail is within a few px of its picture's top right. */
function puffsOf(d: Drawn, id: EntityId): SpriteOp[] {
  const box = creatureBoxes(d.renderer.scene).find((b) => b.target === id);
  if (box === undefined) return [];
  const mid = box.x + box.w / 2;
  return d.ops.filter((op): op is SpriteOp => op.kind === 'sprite' && talk.has(op.frame.id) && op.x > mid && op.x <= mid + 8 && op.y <= box.y + 2 && op.y >= box.y - 8);
}

function bodyOf(ops: readonly SpriteOp[]): [string, number, number] | undefined {
  return ops.map((op) => body.get(op.frame.id)).find((x) => x !== undefined);
}

let n: Needs;
const tileOf = (w: TestWorld, id: EntityId): TileIndex => {
  const p = w.game.world.entities.get(id, C.Position);
  return w.index(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0);
};
/** The facing toward `target` from where `id` stands, at a turn. */
const toward = (id: EntityId, target: TileIndex, turn: number): number => {
  const a = n.w.game.world.readers.map.unpack(tileOf(n.w, id));
  const b = n.w.game.world.readers.map.unpack(target);
  return facingOf(Math.sign(b.x - a.x), Math.sign(b.y - a.y), toTurn(turn));
};

beforeAll(() => {
  n = needsWorld('t1180-need-poses');
}, 120_000);

describe('T-1180 the need and leisure poses', () => {
  it('gives an adult dwarf two-frame drink, eat, warm, huddle and chat animations, its hands busy but a talker\'s; the mug and bread drawn only at a meal', () => {
    for (const a of NEW_POSES) expect(DWARF_FRAMES[a], a).toBe(2);
    expect(atlas.resolve(BODY).def?.frames).toEqual(DWARF_FRAMES);
    for (const a of NEW_POSES) expect(HANDS_BUSY.has(a), a).toBe(a !== 'chat');
    expect(Object.keys(atlas.resolve(toolKey('mug')).def?.frames ?? {}).sort()).toEqual(['drink', 'sit']);
    expect(Object.keys(atlas.resolve(toolKey('bread')).def?.frames ?? {}).sort()).toEqual(['eat', 'sit']);
    // The drink is tipped up to the face, the bite raised to the mouth; the arms reach out to the fire; the huddle crouches.
    expect(humanoidPose('adult', 'drink', 1, 0).handR.y).toBeLessThan(humanoidPose('adult', 'drink', 0, 0).handR.y);
    expect(humanoidPose('adult', 'eat', 1, 0).handR.y).toBeLessThan(humanoidPose('adult', 'eat', 0, 0).handR.y);
    expect(humanoidPose('adult', 'warm', 0, 0).handL.x).toBeGreaterThan(humanoidPose('adult', 'idle', 0, 0).handL.x + 4);
    expect(humanoidPose('adult', 'huddle', 0, 0).head.y).toBeGreaterThan(humanoidPose('adult', 'idle', 0, 0).head.y + 1);
    expect(humanoidPose('adult', 'chat', 0, 0).handR.y).toBeLessThan(humanoidPose('adult', 'chat', 1, 0).handR.y);
  });

  it('the scene picks the pose from 10\'s errand, and what each turns to', () => {
    const scene = new SceneLayers(registry);
    scene.beginFrame(n.w.game.world.readers, {});
    expect(scene.need(n.warmer)).toEqual({ pose: 'warm', face: n.hearth });
    expect(scene.need(n.warmer2)).toEqual({ pose: 'warm', face: n.hearth });
    expect(scene.need(n.huddler)).toEqual({ pose: 'huddle', face: n.hearth });
    expect(scene.need(n.talker)).toEqual({ pose: 'chat', face: tileOf(n.w, n.talker2) });
    expect(scene.need(n.talker2)).toEqual({ pose: 'chat', face: tileOf(n.w, n.talker) });
    expect(scene.need(n.drinker)).toEqual({ pose: 'drink', face: null });
    expect(scene.need(n.eater)).toEqual({ pose: 'eat', face: null });
    // Comfort far from the fire has no pose; a seat by the fire with no table turns to it.
    expect(scene.need(n.far)).toBeNull();
    expect(scene.seat(n.sitter)).toEqual({ eating: false, drink: false, table: null, fire: n.hearth });
    // Off its errand's tile it has none: a drinker whose drink is elsewhere.
    stage(n.w, n.drinker, 'need', 'thirst', n.w.index(2, 2, Z));
    scene.beginFrame(n.w.game.world.readers, {});
    expect(scene.need(n.drinker)).toBeNull();
    stage(n.w, n.drinker, 'need', 'thirst');
  });

  const cases: readonly [string, () => EntityId, string, 'mug' | 'bread' | null, () => TileIndex | null][] = [
    ['warmer', () => n.warmer, 'warm', null, () => n.hearth],
    ['second warmer', () => n.warmer2, 'warm', null, () => n.hearth],
    ['sheltering dwarf', () => n.huddler, 'huddle', null, () => n.hearth],
    ['talker', () => n.talker, 'chat', null, () => tileOf(n.w, n.talker2)],
    ['other talker', () => n.talker2, 'chat', null, () => tileOf(n.w, n.talker)],
    ['drinker', () => n.drinker, 'drink', 'mug', () => null],
    ['eater', () => n.eater, 'eat', 'bread', () => null],
    ['dwarf on the hearth\'s chair', () => n.sitter, 'sit', null, () => n.hearth],
  ];

  for (const [name, who, anim, prop, at] of cases) {
    it(`a ${name} plays ${anim}${prop === null ? '' : ` with its ${prop}`}${anim === 'drink' || anim === 'eat' ? '' : ', facing its fire or its partner at every turn'}`, () => {
      const renderer = new IsoRenderer({ registry, palette, atlas });
      const id = who();
      const target = at();
      for (const turn of [0, 1, 2, 3]) {
        const seen = new Set<number>();
        const facings = new Set<number>();
        let puffs = 0;
        for (let k = 0; k < 14; k += 1) {
          const d = draw(n.w, renderer, 3000 + turn * 10000 + k * ISO_FRAME_MS, turn);
          const ops = opsOf(d, id);
          const b = bodyOf(ops);
          expect(b?.[0], `turn ${turn} step ${k}`).toBe(anim);
          seen.add(b?.[1] as number);
          facings.add(b?.[2] as number);
          if (target !== null) expect(b?.[2], `turn ${turn} faces it`).toBe(toward(id, target, turn));
          const m = ops.find((op) => mug.has(op.frame.id));
          const br = ops.find((op) => bread.has(op.frame.id));
          if (prop === 'mug') expect(mug.get(m?.frame.id as number)?.slice(0, 2), 'the mug in its hand').toEqual([anim, b?.[1]]);
          else expect(m, 'no mug').toBeUndefined();
          if (prop === 'bread') expect(bread.get(br?.frame.id as number)?.slice(0, 2), 'the bread in its hand').toEqual([anim, b?.[1]]);
          else expect(br, 'no bread').toBeUndefined();
          const puff = puffsOf(d, id).length;
          // The puff over a talker on the beat its hand is up, and over no one else.
          if (anim === 'chat') expect(puff, `turn ${turn} step ${k}`).toBe(b?.[1] === 0 ? 1 : 0);
          else expect(puff).toBe(0);
          puffs += puff;
        }
        if (anim !== 'sit') expect([...seen].sort()).toEqual([0, 1]);
        if (anim === 'chat') expect(puffs).toBeGreaterThan(0);
        expect(facings.size, 'it does not turn while it stands at its needs').toBe(1);
      }
    });
  }

  it('a dwarf on a comfort errand far from the fire stands idle', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (let k = 0; k < 4; k += 1) expect(bodyOf(opsOf(draw(n.w, renderer, 3000 + k * ISO_FRAME_MS), n.far))?.[0]).toBe('idle');
  });

  it('with Reduced motion each holds frame 0 of its pose, and a talker its puff', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (const ms of [0, 250, 500, 750]) {
      const d = draw(n.w, renderer, ms, 0, true);
      for (const [, who, anim] of cases) expect(bodyOf(opsOf(d, who()))?.slice(0, 2)).toEqual([anim, 0]);
      expect(puffsOf(d, n.talker)).toHaveLength(1);
      expect(puffsOf(d, n.talker2)).toHaveLength(1);
    }
  });

  it('a seated meal shows its bread, or its mug at a drink, drawn over the beard', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (const [activity, prop] of [['hunger', bread], ['thirst', mug]] as const) {
      stage(n.w, n.sitter, 'need', activity);
      const ops = opsOf(draw(n.w, renderer, 3000 + 5 * ISO_FRAME_MS), n.sitter);
      expect(bodyOf(ops)?.[0]).toBe('sit');
      const beard = ops.findIndex((op) => beards.has(op.frame.id));
      const held = ops.findIndex((op) => prop.has(op.frame.id));
      expect(beard, 'a bearded dwarf').toBeGreaterThanOrEqual(0);
      expect(held, activity).toBeGreaterThan(beard);
    }
    stage(n.w, n.sitter, 'need', 'comfort');
  });
});

describe('T-1180 a thirsty dwarf walks to its drink, then drinks', () => {
  it('draws walk on its way and drink at its drink\'s tile, with its mug', () => {
    const w = new TestWorld({ seed: 't1180-drink-walk', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const id = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Sigrid Alemug' });
    const drinkTile = w.index(18, 12, Z);
    w.spawnItem('drink', 'ale', drinkTile, 20);
    w.pathing.connectivity.rebuildDirty();
    w.setNeed(id, 'thirst', 90);
    const renderer = new IsoRenderer({ registry, palette, atlas });
    let walked = false;
    let drank = false;
    for (let t = 0; t < 600 && !drank; t += 1) {
      w.step(1);
      const scene = new SceneLayers(registry);
      scene.beginFrame(w.game.world.readers, {});
      const need = scene.need(id);
      const ops = opsOf(draw(w, renderer, t * ISO_FRAME_MS, 0, false, [14, 11]), id);
      const b = bodyOf(ops);
      const brain = w.game.world.entities.get(id, C.Brain);
      if (need === null) {
        expect(b?.[0], `tick ${t}`).not.toBe('drink');
        if (brain?.activity === 'thirst' && b?.[0] === 'walk') walked = true;
        continue;
      }
      expect(need.pose).toBe('drink');
      expect(brain?.targetTile).toBe(tileOf(w, id));
      // The step onto the drink's tile may still be sliding in.
      if (b?.[0] !== 'drink') continue;
      expect(ops.some((op) => mug.has(op.frame.id))).toBe(true);
      drank = true;
    }
    expect(walked).toBe(true);
    expect(drank).toBe(true);
  });
});
