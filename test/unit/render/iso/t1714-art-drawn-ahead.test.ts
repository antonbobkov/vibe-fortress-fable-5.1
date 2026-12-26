/** T-1714: an atlas whose frames were drawn ahead, between the menu's frames, is the atlas drawn at once. */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import '@app/graphics-kit';

import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { drawAhead, SpriteAtlas } from '@render/sprites/atlas';

it('T-1714: drawn ahead or at once, the pages are the same', () => {
  const registry = loadContent();
  const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));
  const palette = new Palette(registry);
  const build = (): SpriteAtlas => SpriteAtlas.build(registry, palette, null, { masks });
  const once = build();
  let steps = 0;
  for (const _step of drawAhead()) steps += 1;
  const ahead = build();
  expect(steps).toBeGreaterThan(1000);
  expect(ahead.stats.frames).toBe(once.stats.frames);
  expect(ahead.pages.map((p, k) => Buffer.compare(Buffer.from(p.data.buffer), Buffer.from((once.pages[k] as typeof p).data.buffer)))).toEqual(once.pages.map(() => 0));
  // The colours the rows name are read again after a change of the palette.
  const key = ahead.keys.all().find((k) => { const { fg } = ahead.resolve(k); return fg !== null && fg !== new Palette(registry, { colorblind: true }).color(ahead.keys.row(k)?.fg as string); }) as string;
  const before = ahead.resolve(key).fg;
  palette.setColorblind(true);
  ahead.recolour();
  expect(ahead.resolve(key).fg).not.toBe(before);
  palette.setColorblind(false);
  // Taken out as they were used: the next build draws its own.
  expect(build().stats.ms).toBeGreaterThan(ahead.stats.ms);
}, 60_000);
