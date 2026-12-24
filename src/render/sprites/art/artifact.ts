/**
 * The marks of artifacts and of inspiration (13 § Artifacts, 10 § Inspiration; 23 § Graphical mode),
 * drawn by code in the classic style, with no random stream:
 *
 * - `mark:artifact`: a small four-pointed gold star with a dark outline, `idle` 1 frame, in its own
 *   colours. The items layer sets it at the upper right of an artifact on the floor or in a stockpile,
 *   the creatures layer at the head of one held in the hand, or over the shoulder of a captain.
 * - `fx:inspired`: a pale round puff with two small puffs under it and the same star in it, `idle` 1
 *   frame: the idea over the head of a dwarf whose offer waits for an answer.
 */

import { defineSprite } from '../registry';
import type { Raster, Rgb } from '../raster';

const GOLD: Rgb = 0xffc832;
const GOLD_LIT: Rgb = 0xfff4b8;
const DARK: Rgb = 0x2a1c08;
const PALE: Rgb = 0xf2efe4;
const PALE_EDGE: Rgb = 0x8f86a8;

/** The star's frame: an odd square, its middle the star's; its anchor is that middle. */
export const ARTIFACT_MARK_KEY = 'mark:artifact';
export const ARTIFACT_MARK_PX = 9;

/** The idea's frame; its anchor is under its lowest puff, which the layer sets a pixel over the head's top. */
export const INSPIRED_KEY = 'fx:inspired';
export const INSPIRED_W = 13;
export const INSPIRED_H = 15;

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

const IDEA = [
  '   eeeeeee   ',
  '  ePPPGPPPe  ',
  ' ePPPPGPPPPe ',
  'ePPPPGGGPPPPe',
  'ePPGGGLGGGPPe',
  'ePPPPGGGPPPPe',
  ' ePPPPGPPPPe ',
  '  ePPPGPPPe  ',
  '   eeeeeee   ',
  '             ',
  '     ee      ',
  '    ePPe     ',
  '     ee      ',
  '             ',
  '      e      ',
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

defineSprite({
  key: INSPIRED_KEY,
  size: { w: INSPIRED_W, h: INSPIRED_H },
  anchor: { x: 6, y: INSPIRED_H },
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r) { rows(r, IDEA, { e: PALE_EDGE, P: PALE, G: 0xd89a10, L: 0xd89a10 }); },
});
