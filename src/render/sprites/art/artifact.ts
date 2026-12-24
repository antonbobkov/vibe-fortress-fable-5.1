/**
 * The mark of an artifact (13 § Artifacts; 23 § Graphical mode), drawn by code in the classic style,
 * with no random stream:
 *
 * - `mark:artifact`: a small four-pointed gold star with a dark outline, `idle` 1 frame, in its own
 *   colours. The items layer sets it over the topmost pixel of an artifact on the floor, the creatures
 *   layer over that of one held in the hand, or beside the head of whoever has one that does not show.
 * - `fx:inspired` (10 § Inspiration): a pale round thought with two small puffs under it and the same
 *   star in it, `idle` 1 frame: over the head of a dwarf whose idea waits for an answer.
 * - `fx:inspired_work`: a gold glint that opens and scatters, `idle` 4 frames, at the hands of a dwarf
 *   that makes an artifact.
 */

import { defineSprite } from '../registry';
import type { Raster, Rgb } from '../raster';

const GOLD: Rgb = 0xffc832;
const GOLD_LIT: Rgb = 0xfff4b8;
const DARK: Rgb = 0x2a1c08;
const PALE: Rgb = 0xf2efe4;
const PALE_EDGE: Rgb = 0x8f86a8;
const GOLD_ON_PALE: Rgb = 0xd89a10;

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

/** The idea's frame; its anchor is under its lowest puff, which the layer sets a pixel over the head's top. */
export const INSPIRED_KEY = 'fx:inspired';
export const INSPIRED_W = 13;
export const INSPIRED_H = 15;

const IDEA = [
  '   eeeeeee   ',
  '  ePPPGPPPe  ',
  ' ePPPPGPPPPe ',
  'ePPPPGGGPPPPe',
  'ePPGGGGGGGPPe',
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
  key: INSPIRED_KEY,
  size: { w: INSPIRED_W, h: INSPIRED_H },
  anchor: { x: 6, y: INSPIRED_H },
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r) { rows(r, IDEA, { e: PALE_EDGE, P: PALE, G: GOLD_ON_PALE }); },
});

/** The glint's frame: an odd square, its middle the glint's; its anchor is that middle. */
export const INSPIRED_WORK_KEY = 'fx:inspired_work';
export const INSPIRED_WORK_PX = 11;

const GLINT: readonly (readonly string[])[] = [
  ['           ', '           ', '           ', '           ', '     G     ', '    GLG    ', '     G     ', '           ', '           ', '           ', '           '],
  ['           ', '           ', '     G     ', '     G     ', '    GLG    ', '  GGLLLGG  ', '    GLG    ', '     G     ', '     G     ', '           ', '           '],
  ['     G     ', '     G     ', '     L     ', '   G L G   ', '    LLL    ', 'GGLLLLLLLGG', '    LLL    ', '   G L G   ', '     L     ', '     G     ', '     G     '],
  ['     G     ', '  G     G  ', '           ', '     L     ', '           ', 'G  L   L  G', '           ', '     L     ', '           ', '  G     G  ', '     G     '],
];

defineSprite({
  key: INSPIRED_WORK_KEY,
  size: { w: INSPIRED_WORK_PX, h: INSPIRED_WORK_PX },
  anchor: { x: 5, y: 5 },
  facings: 1,
  frames: { idle: 4 },
  tint: 'none',
  draw(r, params) { rows(r, GLINT[params.frame] ?? [], { G: GOLD, L: GOLD_LIT }); },
});
