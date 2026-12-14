/**
 * T-1186: a sheltering dwarf glances toward the danger (23 § Graphical mode › Creatures › Need
 * poses). The side is worked out once a frame for every huddler: from the hearth's middle toward the
 * nearest hostile the map shows, along x or y. A huddler by the fire faces it on the huddle's first
 * frame and that side on its second (the shiver); one with no fire near faces that side on both. With
 * none seen, or the raider hidden by stealth, it huddles as before; with Reduced motion it holds the
 * first frame facing the fire. Drawing reads the world and changes nothing in it.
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
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { creatureBoxes, facingOf } from '@render/iso/layers/creatures';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { type Needs, needsWorld, stage, Z } from '../../../golden/iso/need-poses-world';
import type { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const BODY = 'dwarf:body/adult';

/** Frame id -> [animation, frame, facing] of the adult dwarf's body. */
const body = new Map<number, [string, number, number]>();
{
  const s = atlas.resolve(BODY);
  for (const anim of Object.keys(s.def?.frames ?? {})) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) body.set(atlas.frame(s, anim, f * ISO_FRAME_MS, facing).id, [anim, f, facing]);
  }
}

/** The body frame drawn for one creature: [animation, frame, facing]. */
function bodyAt(w: TestWorld, renderer: IsoRenderer, id: EntityId, animMs: number, turn: number, reducedMotion = false): [string, number, number] | undefined {
  const camera = new IsoCamera(w.game.world.readers.map);
  camera.resize(800, 600);
  camera.turnBy(toTurn(turn));
  camera.centreOn(22, 15, Z);
  const list: DrawList = renderer.build({ readers: w.game.world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs });
  const ops = list.levels.find((l) => l.z === Z)?.moving ?? [];
  const box = creatureBoxes(renderer.scene).find((b) => b.target === id);
  if (box === undefined) return undefined;
  const lead = ops.find((op): op is SpriteOp => op.kind === 'sprite' && body.has(op.frame.id) && op.x >= box.x && op.x <= box.x + box.w && op.y >= box.y && op.y <= box.y + box.h);
  return lead === undefined ? undefined : body.get(lead.frame.id);
}

const tileOf = (w: TestWorld, id: EntityId): TileIndex => {
  const p = w.game.world.entities.get(id, C.Position);
  return w.index(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0);
};

/** The facing from `id` toward `target`, at a turn. */
function toward(w: TestWorld, id: EntityId, target: TileIndex, turn: number): number {
  const a = w.game.world.readers.map.unpack(tileOf(w, id));
  const b = w.game.world.readers.map.unpack(target);
  return facingOf(Math.sign(b.x - a.x), Math.sign(b.y - a.y), toTurn(turn));
}

function needOf(w: TestWorld, id: EntityId): ReturnType<SceneLayers['need']> {
  const scene = new SceneLayers(registry);
  scene.beginFrame(w.game.world.readers, {});
  return scene.need(id);
}

let n: Needs;
let raider: EntityId;

beforeAll(() => {
  n = needsWorld('t1186-huddle-glance');
  // A raider east of the hearth (20, 14), a little south: east is the side it lies farther along.
  raider = n.w.spawnCreature('gloam_warrior', n.w.index(31, 17, Z), 'hostile:gloam');
}, 120_000);

describe('T-1186 a sheltering dwarf glances toward the danger', () => {
  it('the scene gives every huddler the side of the nearest hostile shown, from the hearth', () => {
    expect(needOf(n.w, n.huddler)).toEqual({ pose: 'huddle', face: n.hearth, glance: [1, 0] });
    // The other poses have none.
    expect(needOf(n.w, n.warmer)).toEqual({ pose: 'warm', face: n.hearth });
  });

  it('a huddler by the fire faces it on the first frame and the raider’s side (east) on the shiver, at every turn', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    let differs = false;
    for (const turn of [0, 1, 2, 3]) {
      const fire = toward(n.w, n.huddler, n.hearth, turn);
      const east = facingOf(1, 0, toTurn(turn));
      if (fire !== east) differs = true;
      const frames = new Set<number>();
      for (let k = 0; k < 20; k += 1) {
        const b = bodyAt(n.w, renderer, n.huddler, 3000 + turn * 10000 + k * ISO_FRAME_MS, turn);
        expect(b?.[0], `turn ${turn} step ${k}`).toBe('huddle');
        frames.add(b?.[1] as number);
        expect(b?.[2], `turn ${turn} step ${k} frame ${b?.[1]}`).toBe(b?.[1] === 1 ? east : fire);
      }
      expect([...frames].sort()).toEqual([0, 1]);
    }
    expect(differs, 'the glance turns it away from the fire').toBe(true);
  });

  it('with Reduced motion it holds the first frame, facing the fire', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (const ms of [0, 250, 500, 750, 1500]) expect(bodyAt(n.w, renderer, n.huddler, ms, 0, true)).toEqual(['huddle', 0, toward(n.w, n.huddler, n.hearth, 0)]);
  });

  it('a huddler with no fire near faces the raider’s side on both frames', () => {
    stage(n.w, n.far, 'retreat', 'Retreating');
    try {
      expect(needOf(n.w, n.far)).toEqual({ pose: 'huddle', face: null, glance: [1, 0] });
      const renderer = new IsoRenderer({ registry, palette, atlas });
      for (const turn of [0, 1]) {
        for (let k = 0; k < 10; k += 1) {
          const b = bodyAt(n.w, renderer, n.far, 3000 + k * ISO_FRAME_MS, turn);
          expect(b?.slice(0, 1)).toEqual(['huddle']);
          expect(b?.[2]).toBe(facingOf(1, 0, toTurn(turn)));
        }
        expect(bodyAt(n.w, renderer, n.far, 0, turn, true)).toEqual(['huddle', 0, facingOf(1, 0, toTurn(turn))]);
      }
    } finally {
      stage(n.w, n.far, 'need', 'comfort');
    }
  });

  it('a raider hidden by stealth gives no side: the huddle faces the fire on both frames', () => {
    const entities = n.w.game.world.entities;
    entities.add(raider, C.Hostile, { partyId: 0, role: 'raider', behaviorState: 'advance', stealthed: true, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    try {
      expect(needOf(n.w, n.huddler)).toEqual({ pose: 'huddle', face: n.hearth });
      const renderer = new IsoRenderer({ registry, palette, atlas });
      for (let k = 0; k < 10; k += 1) expect(bodyAt(n.w, renderer, n.huddler, 3000 + k * ISO_FRAME_MS, 0)?.[2]).toBe(toward(n.w, n.huddler, n.hearth, 0));
      // Spotted, it is shown, and glanced at again.
      entities.add(raider, C.Hostile, { partyId: 0, role: 'raider', behaviorState: 'advance', stealthed: true, spotted: true, breakingDoorId: 0, breakingSince: 0 });
      expect(needOf(n.w, n.huddler)?.glance).toEqual([1, 0]);
    } finally {
      entities.remove(raider, C.Hostile);
    }
  });

  it('takes the nearest hostile’s side: one north of the hearth, nearer, turns the glance north', () => {
    const near = n.w.spawnCreature('gloam_warrior', n.w.index(21, 8, Z), 'hostile:gloam');
    try {
      expect(needOf(n.w, n.huddler)?.glance).toEqual([0, -1]);
    } finally {
      n.w.game.world.entities.destroy(near);
    }
    expect(needOf(n.w, n.huddler)?.glance).toEqual([1, 0]);
  });

  it('drawing the glance changes nothing in the world', () => {
    const before = n.w.hash();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    for (let k = 0; k < 10; k += 1) bodyAt(n.w, renderer, n.huddler, 3000 + k * ISO_FRAME_MS, k % 4);
    expect(n.w.hash()).toBe(before);
  });
});
