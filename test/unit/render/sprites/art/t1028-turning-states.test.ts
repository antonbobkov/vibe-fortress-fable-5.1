/**
 * T-1028: a one-tile building whose states are not symmetric (the hatch's lid open to one side, a
 * trap's axle, frame or fuse) has two drawings, so its picture turns with the camera while the sun
 * stays on the screen's left (23 § Graphical mode › Buildings, The sprite atlas).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { ART_MODULES } from '@render/iso/painter';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry = loadContent();
const atlas = SpriteAtlas.build(registry, new Palette(registry), null, { masks: fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry)) });

/** The open lid's plain face greys: white lit as the lower left side (0.8) and as the lower right (0.6). */
const LOWER_LEFT = 204;
const LOWER_RIGHT = 153;

/** The pixels of one grey level in a frame as shown, and their mean x less the anchor's. */
function grey(key: string, anim: string, facing: number, level: number): { n: number; dx: number } {
  const f = atlas.frame(atlas.resolve(key), anim, 0, facing);
  const px = atlas.pixels(f);
  let n = 0;
  let sx = 0;
  for (let y = 0; y < px.height; y += 1) {
    for (let x = 0; x < px.width; x += 1) {
      const at = (y * px.width + x) * 4;
      if (px.data[at + 3] !== 255 || px.data[at] !== level || px.data[at + 1] !== level || px.data[at + 2] !== level) continue;
      n += 1;
      sx += x;
    }
  }
  return { n, dx: n === 0 ? 0 : sx / n - f.anchor.x };
}

describe('T-1028 one-drawing buildings whose states are not symmetric turn with the camera', () => {
  it('the hatch\'s open lid moves between the screen\'s sides across the four facings; its lighter side face stays on the left', () => {
    // Facing 0: the lid stands on the back left edge, its face toward the lower right; 1: back right,
    // facing the lower left; 2: front right, facing the lower right; 3: front left, facing the lower left.
    const side: number[] = [];
    for (const facing of [0, 1, 2, 3]) {
      const left = grey('building:hatch', 'open', facing, LOWER_LEFT);
      const right = grey('building:hatch', 'open', facing, LOWER_RIGHT);
      const face = facing % 2 === 1 ? left : right;
      const other = facing % 2 === 1 ? right : left;
      expect(face.n, `facing ${facing}`).toBeGreaterThan(30);
      expect(other.n, `facing ${facing}`).toBeLessThan(face.n / 4);
      side.push(Math.sign(face.dx));
    }
    expect(side).toEqual([-1, 1, 1, -1]);
    // Four pictures, not one shown at every turn.
    const ids = [0, 1, 2, 3].map((facing) => atlas.frame(atlas.resolve('building:hatch'), 'open', 0, facing).id);
    expect(new Set(ids).size).toBe(4);
  });

  it('the hatch, the weapon trap, the stone-fall trap and the blast trap have two drawings that differ in every state; the plate, the cage trap and the spike trap are symmetric and have one', () => {
    const turned = ['hatch', 'weapon_trap', 'stone_fall_trap', 'blast_trap'];
    for (const id of turned) {
      const def = SPRITES.get(`building:${id}`);
      expect(def?.facings, id).toBe(2);
      for (const anim of Object.keys(def?.frames ?? {})) {
        const s = atlas.resolve(`building:${id}`);
        const front = atlas.pixels(atlas.frame(s, anim, 0, 0));
        const back = atlas.pixels(atlas.frame(s, anim, 0, 3));
        expect(Buffer.from(front.data).equals(Buffer.from(back.data)), `${id} ${anim}`).toBe(false);
      }
    }
    for (const id of ['pressure_plate', 'cage_trap', 'spike_trap']) expect(SPRITES.get(`building:${id}`)?.facings, id).toBe(1);
  });
});
