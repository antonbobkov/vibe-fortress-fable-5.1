/**
 * T-1343: a resting dwarf now and then turns round on the spot, a little dance (the owner, 2026-12-17;
 * 23 § Graphical mode › Creatures › The twirl). The twirl's tick in each game hour is a hash of the
 * dwarf and the hour against `ISO_TWIRL_PERMILLE` (`ISO_TWIRL_HAPPY_PERMILLE` content or talking), so
 * a replay twirls the same dwarves at the same moments; it turns through the four facings twice and
 * stands as it was. Never while it walks, works, sits or holds a mug or bread; never in the hour it is
 * first seen; never with Reduced motion. Drawing it changes nothing in the world.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS, ISO_TWIRL_HAPPY_PERMILLE, ISO_TWIRL_PERMILLE, ISO_TWIRL_STEPS, ISO_TWIRL_WINDOW_TICKS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { creatureBoxes, twirlStep, twirlTick } from '@render/iso/layers/creatures';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { type Needs, needsWorld, Z } from '../../../golden/iso/need-poses-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

/** Frame id -> [animation, facing] of the adult dwarf's body. */
const body = new Map<number, [string, number]>();
{
  const s = atlas.resolve('dwarf:body/adult');
  for (const anim of Object.keys(s.def?.frames ?? {})) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) body.set(atlas.frame(s, anim, f * ISO_FRAME_MS, facing).id, [anim, facing]);
  }
}

/** The world's readers with the calendar's tick read as `tick`: the frame of a later moment, the world untouched. */
function at(readers: ReaderSet, tick: number): ReaderSet {
  const calendar = new Proxy(readers.calendar, { get: (t, k) => (k === 'tick' ? tick : Reflect.get(t, k, t)) });
  return new Proxy(readers, { get: (t, k) => (k === 'calendar' ? calendar : Reflect.get(t, k, t)) });
}

/** The body drawn for one dwarf at a tick and a frame clock: [animation, facing]. */
function drawn(n: Needs, renderer: IsoRenderer, id: EntityId, tick: number, animMs: number, reducedMotion = false): [string, number] | undefined {
  const camera = new IsoCamera(n.w.game.world.readers.map);
  camera.resize(800, 600);
  camera.centreOn(20, 14, Z);
  const list: DrawList = renderer.build({ readers: at(n.w.game.world.readers, tick), view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs });
  const ops = list.levels.find((l) => l.z === Z)?.moving ?? [];
  const box = creatureBoxes(renderer.scene).find((b) => b.target === id);
  if (box === undefined) return undefined;
  const lead = ops.find((op): op is SpriteOp => op.kind === 'sprite' && body.has(op.frame.id) && op.x >= box.x && op.x <= box.x + box.w && op.y >= box.y && op.y <= box.y + box.h);
  return lead === undefined ? undefined : body.get(lead.frame.id);
}

/** The first game hour after `from` in which dwarf `id` twirls, and its tick. */
function nextTwirl(n: Needs, id: EntityId, from: number): { hour: number; tick: number } {
  const glad = (n.w.game.world.readers.of<{ tier(id: EntityId): number }>('15').tier(id)) >= 3;
  for (let hour = from + 1; ; hour += 1) {
    const tick = twirlTick(id, hour, glad ? ISO_TWIRL_HAPPY_PERMILLE : ISO_TWIRL_PERMILLE);
    if (tick !== null) return { hour, tick };
  }
}

let n: Needs;
let hour0: number;

beforeAll(() => {
  n = needsWorld('t1343-twirl');
  hour0 = Math.floor(n.w.game.world.readers.calendar.tick / TICKS_PER_HOUR);
}, 120_000);

describe('T-1343 a resting dwarf twirls now and then', () => {
  it('the twirl ticks fall at the set rates, one at most an hour, inside the hour', () => {
    for (const permille of [ISO_TWIRL_PERMILLE, ISO_TWIRL_HAPPY_PERMILLE]) {
      let twirls = 0;
      const hours = 4000;
      const ids = 25;
      for (let id = 1; id <= ids; id += 1) {
        for (let hour = 0; hour < hours; hour += 1) {
          const tick = twirlTick(id as EntityId, hour, permille);
          if (tick === null) continue;
          twirls += 1;
          expect(Math.floor(tick / TICKS_PER_HOUR)).toBe(hour);
        }
      }
      const rate = (twirls * 1000) / (hours * ids);
      expect(rate, `‰ ${permille}`).toBeGreaterThan(permille * 0.9);
      expect(rate, `‰ ${permille}`).toBeLessThan(permille * 1.1);
    }
  });

  it('a twirl turns through the four facings twice and stands as it was', () => {
    for (const dir of [1, 3]) {
      for (const from of [0, 1, 2, 3]) {
        const seen = Array.from({ length: ISO_TWIRL_STEPS }, (_, k) => twirlStep(from, dir, k));
        expect(new Set(seen)).toEqual(new Set([0, 1, 2, 3]));
        expect(seen.at(-1)).toBe(from);
        expect(twirlStep(from, dir, ISO_TWIRL_STEPS)).toBeNull();
      }
    }
  });

  it('an idle dwarf twirls at its tick: every facing, then back as it stood; not before, not again that hour', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const first = drawn(n, renderer, n.far, hour0 * TICKS_PER_HOUR + 1, 1000);
    expect(first?.[0]).toBe('idle');
    const still = first?.[1] as number;
    const { tick } = nextTwirl(n, n.far, hour0);
    // Just before its tick, it stands as it was.
    expect(drawn(n, renderer, n.far, tick - 1, 2000)).toEqual(['idle', still]);
    const facings: number[] = [];
    for (let k = 0; k < ISO_TWIRL_STEPS; k += 1) facings.push((drawn(n, renderer, n.far, tick, 3000 + k * ISO_FRAME_MS) as [string, number])[1]);
    expect(new Set(facings)).toEqual(new Set([0, 1, 2, 3]));
    expect(facings.at(-1)).toBe(still);
    expect(drawn(n, renderer, n.far, tick, 3000 + ISO_TWIRL_STEPS * ISO_FRAME_MS)).toEqual(['idle', still]);
    // Once an hour: later in the window it does not start again.
    for (let k = 1; k < ISO_TWIRL_WINDOW_TICKS; k += 1) expect(drawn(n, renderer, n.far, tick + k, 5000 + k * ISO_FRAME_MS)?.[1]).toBe(still);
  });

  it('never in the hour it is first seen, nor with Reduced motion', () => {
    const { hour, tick } = nextTwirl(n, n.far, hour0);
    // First seen at its twirl's tick: that hour is passed over.
    const fresh = new IsoRenderer({ registry, palette, atlas });
    const still = drawn(n, fresh, n.far, tick, 1000)?.[1];
    for (let k = 0; k < ISO_TWIRL_STEPS; k += 1) expect(drawn(n, fresh, n.far, tick + 1, 1000 + k * ISO_FRAME_MS)?.[1]).toBe(still);
    // Reduced motion: seen the hour before, still no twirl.
    const reduced = new IsoRenderer({ registry, palette, atlas });
    drawn(n, reduced, n.far, (hour - 1) * TICKS_PER_HOUR, 0, true);
    for (let k = 0; k < ISO_TWIRL_STEPS; k += 1) expect(drawn(n, reduced, n.far, tick, k * ISO_FRAME_MS, true)?.[1]).toBe(still);
  });

  it('never with a mug or bread in hand, nor seated', () => {
    for (const id of [n.drinker, n.eater, n.sitter]) {
      const renderer = new IsoRenderer({ registry, palette, atlas });
      const pose = drawn(n, renderer, id, hour0 * TICKS_PER_HOUR + 1, 1000);
      const { tick } = nextTwirl(n, id, hour0);
      for (let k = 0; k < ISO_TWIRL_STEPS; k += 1) expect(drawn(n, renderer, id, tick, 2000 + k * ISO_FRAME_MS)?.[1], `id ${id} step ${k}`).toBe(pose?.[1]);
    }
  });

  it('never while it walks: a step at its tick walks on, facing the step', () => {
    const renderer = new IsoRenderer({ registry, palette, atlas });
    drawn(n, renderer, n.far, hour0 * TICKS_PER_HOUR + 1, 1000);
    const { tick } = nextTwirl(n, n.far, hour0);
    const entities = n.w.game.world.entities;
    const p = entities.get(n.far, C.Position);
    if (p === undefined) throw new Error('no position');
    const from = n.w.index(p.x, p.y, p.z);
    const to = n.w.index(p.x + 1, p.y, p.z);
    entities.add(n.far, C.Position, { ...p, x: p.x + 1 });
    n.w.spatial.move(n.far, from, to);
    try {
      const walk = drawn(n, renderer, n.far, tick, 2000);
      expect(walk?.[0]).toBe('walk');
      for (let k = 1; k < 3; k += 1) expect(drawn(n, renderer, n.far, tick, 2000 + k * 40)).toEqual(walk);
    } finally {
      entities.add(n.far, C.Position, p);
      n.w.spatial.move(n.far, to, from);
    }
  });

  it('drawing the twirl changes nothing in the world', () => {
    const before = n.w.hash();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const { tick } = nextTwirl(n, n.far, hour0);
    drawn(n, renderer, n.far, hour0 * TICKS_PER_HOUR + 1, 0);
    for (let k = 0; k < ISO_TWIRL_STEPS; k += 1) drawn(n, renderer, n.far, tick, 1000 + k * ISO_FRAME_MS);
    expect(n.w.hash()).toBe(before);
  });
});
