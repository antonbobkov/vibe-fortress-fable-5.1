/**
 * The third graphics play-test of 2026-12-10 (`reports/audits/2026-12-10-graphics-playtest-3.md`):
 * the art it fixed.
 *
 * - A Frostbind hit's first frames were a solid ball of light over the struck creature's chest,
 *   eighteen pixels across, so for a moment of every hex the dwarf it struck was not there: the
 *   flash is now see-through, the star and the rime opaque, so the struck creature shows through it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { ISO_FRAME_MS } from '@render/constants';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));

describe('graphics play-test 3, 2026-12-10: art', () => {
  const atlas = SpriteAtlas.build(registry, palette, null, { masks });

  it("a Frostbind hit's flash leaves most of the struck creature's body showing", () => {
    const sprite = atlas.resolve('fx:frostbind');
    const anchor = sprite.def?.anchor ?? { x: 0, y: 0 };
    expect(sprite.coverage).toBe('own');
    for (const f of [0, 1]) {
      const r = atlas.pixels(atlas.frame(sprite, 'impact', f * ISO_FRAME_MS, 0));
      // A dwarf's body over its tile's top centre: 9 px wide, from the floor to 18 px up.
      let box = 0;
      let opaque = 0;
      for (let y = anchor.y - 18; y <= anchor.y; y += 1) {
        for (let x = anchor.x - 4; x <= anchor.x + 4; x += 1) {
          box += 1;
          if ((r.data[(y * r.width + x) * 4 + 3] ?? 0) >= 200) opaque += 1;
        }
      }
      expect(opaque / box).toBeLessThan(0.3);
    }
  });
});
