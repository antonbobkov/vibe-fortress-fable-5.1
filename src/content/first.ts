/**
 * The few tables the first screens need, without the rest of the content
 * (`01-architecture/architecture-overview.md` § The parts of the page): the main menu and the intro are up before
 * `loader.ts` and what it loads have come. The rows are the loader's own, checked when it loads them (`firstStrings.json`
 * is the part of `strings.json` that the first screens draw, written by the same export); `contentHash` is empty,
 * since nothing made from this registry is ever saved.
 */

import { makeTable, Registry, type Row } from '../core/registry';
import deepIntroJson from './deepIntro.json';
import firstStringsJson from './firstStrings.json';
import glyphsJson from './glyphs.json';
import introJson from './intro.json';
import keymapJson from './keymap.json';
import paletteJson from './palette.json';

export function firstContent(): Registry {
  return new Registry(
    new Map([['palette', makeTable('palette', structuredClone(paletteJson) as Row[])]]),
    new Map<string, unknown>([['glyphs', glyphsJson], ['keymap', keymapJson], ['intro', introJson], ['deepIntro', deepIntroJson], ['strings', firstStringsJson]]),
    '',
  );
}
