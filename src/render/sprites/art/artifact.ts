/**
 * The mark of an artifact (13 § Artifacts; 23 § Graphical mode), drawn by code in the classic style,
 * with no random stream:
 *
 * - `mark:artifact`: a small four-pointed gold star with a dark outline, `idle` 1 frame, in its own
 *   colours. The items layer sets it over the topmost pixel of an artifact on the floor, the creatures
 *   layer over that of one held in the hand, or beside the head of whoever has one that does not show.
 */

import { defineSprite } from '../registry';
import type { Raster, Rgb } from '../raster';

const GOLD: Rgb = 0xffc832;
const GOLD_LIT: Rgb = 0xfff4b8;
const DARK: Rgb = 0x2a1c08;

/** The star's frame: an odd square, its middle the star's; its anchor is that middle. */
export const ARTIFACT_MARK_KEY = 'mark:artifact';
export const ARTIFACT_MARK_PX = 9;

/** A picture from rows of letters: ` ` nothing. */
function rows(r: Raster, picture: readonly string[], colors: Readonly<Record<string, Rgb>>): void {
  picture.forEach((line, y) => Array.from(line).forEach((ch, x) => {
    const c = colors[ch];
    if (c !== undefined) r.set(x, y, c);
  }));
}

const STAR = [
  '    o    ',
  '   oGo   ',
  '   oGo   ',
  ' ooGLGoo ',
  'oGGLLLGGo',
  ' ooGLGoo ',
  '   oGo   ',
  '   oGo   ',
  '    o    ',
];

defineSprite({
  key: ARTIFACT_MARK_KEY,
  size: { w: ARTIFACT_MARK_PX, h: ARTIFACT_MARK_PX },
  anchor: { x: 4, y: 4 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r) { rows(r, STAR, { o: DARK, G: GOLD, L: GOLD_LIT }); },
});
