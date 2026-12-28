/** T-1828: the page's first load holds the front's words alone (`01-architecture/content-pipeline.md` § Strings). */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Front } from '@app/front';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { firstContent } from '@content/first';
import { loadContent } from '@content/loader';
import { DEFAULT_USER_SETTINGS } from '@ui/settings';
import { FIRST_STRINGS } from '@ui/strings-first';
import { Strings, UI_STRINGS } from '@ui/strings';
// @ts-expect-error -- a plain .mjs script, no declarations
import { FIRST_LOAD_MAX_KB, firstLoadReport } from '../../scripts/build-check.mjs';
// @ts-expect-error -- a plain .mjs script, no declarations
import { firstLoadWords } from '../../scripts/strings-check.mjs';

const made: string[] = [];
afterEach(() => { for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true }); });

/** A small page: a front that draws a menu, a game behind it, and the two tables. `over` replaces files of it. */
function page(over: Record<string, string> = {}): string[] {
  const dir = mkdtempSync(join(tmpdir(), 't1828-'));
  made.push(dir);
  const files: Record<string, string> = {
    'src/app/main.ts': "import { menu } from './front';\nvoid import('./game');\nmenu();\n",
    'src/app/front.ts': "import { FIRST_STRINGS } from '@ui/strings-first';\nimport type { Strings } from '@ui/strings';\nconst entry = (id: string) => s.get(`ui.menu.${id}`);\nexport const menu = () => [s.get('ui.menu.title'), entry('load'), s.get('intro.leave')];\n",
    'src/app/game.ts': "import { UI_STRINGS } from '@ui/strings';\ns.get('ui.load.title');\n",
    'src/ui/strings-first.ts': "export const FIRST_STRINGS: X = Object.freeze({\n  'ui.menu.title': 'Deepholm',\n  'ui.menu.load': 'Load',\n});\n",
    'src/ui/strings.ts': "import { FIRST_STRINGS } from './strings-first';\nexport const UI_STRINGS: X = Object.freeze({\n  ...FIRST_STRINGS,\n  'ui.load.title': 'Load',\n  'ui.menu.rename': 'Rename',\n});\n",
    'src/content/strings.json': '{ "intro.leave": "They left.", "hint.dig": "Dig." }',
    'src/content/firstStrings.json': '{ "intro.leave": "They left." }',
    ...over,
  };
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), text); }
  return firstLoadWords(dir) as string[];
}

describe('T-1828 which side of the page a word is on', () => {
  it('is right in the game', () => {
    expect(firstLoadWords()).toEqual([]);
    expect(page()).toEqual([]);
  });

  it("names a word of the game's that stands in the first load's table", () => {
    expect(page({ 'src/ui/strings-first.ts': "export const FIRST_STRINGS: X = Object.freeze({\n  'ui.menu.title': 'Deepholm',\n  'ui.menu.load': 'Load',\n  'ui.menu.abandon': 'Abandon',\n  'ui.look.title': 'Look',\n});\n" })).toEqual([
      'ui.menu.abandon is not drawn before the game has come: it belongs in src/ui/strings.ts, not in src/ui/strings-first.ts',
      'ui.look.title is not drawn before the game has come: it belongs in src/ui/strings.ts, not in src/ui/strings-first.ts',
    ]);
  });

  it("names a word the menu draws that stands in the game's table, after a template too", () => {
    const front = "import { FIRST_STRINGS } from '@ui/strings-first';\nconst entry = (id: string) => s.get(`ui.menu.${id}`);\nexport const menu = () => [s.get('ui.menu.title'), entry('load'), entry('rename'), s.get('ui.load.title'), s.get('hint.dig')];\n";
    expect(page({ 'src/app/front.ts': front }).map((line) => line.split(' is ')[0])).toEqual(['ui.load.title', 'ui.menu.rename', 'hint.dig']);
  });

  it("names a file of the game's words that the first load reaches, and by what way", () => {
    expect(page({ 'src/app/front.ts': "import { FIRST_STRINGS } from '@ui/strings-first';\nimport { Strings } from '@ui/strings';\nexport const menu = () => [s.get('ui.menu.title'), s.get('ui.menu.load')];\n" })).toEqual([
      "src/ui/strings.ts is the game's, and the page's first load brings it: src/app/main.ts > src/app/front.ts > src/ui/strings.ts",
    ]);
  });
});

describe('T-1828 the front with its own words', () => {
  const registry = loadContent();
  const strings = new Strings(registry);
  const masks = fontMasksByChar(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), registry);
  const KEY = /\b(?:ui|intro|deep_intro)\.[a-z_]+/;

  it('says each as the game does', () => {
    const brought = firstContent().derived<Record<string, string>>('strings');
    for (const [key, text] of [...Object.entries(FIRST_STRINGS), ...Object.entries(brought)]) expect(strings.get(key), key).toBe(text);
    for (const key of Object.keys(FIRST_STRINGS)) expect(UI_STRINGS[key]).toBe(FIRST_STRINGS[key]);
  });

  it('draws no key in place of a word: the menu, every choice and trouble, and both intros', () => {
    let now = 0;
    const seen = (introStyle: 'deep' | 'hall'): string[] => {
      const front = new Front({ canvas: new RasterCanvas(1280, 800, masks), createCanvas: rasterCanvasFactory(masks), width: 1280, height: 800, devicePixelRatio: 1, registry: firstContent(), settings: { ...DEFAULT_USER_SETTINGS, display: 'glyphs', introStyle }, keymapOverrides: [], newest: { fortress: 'Emberhall', year: 2 }, reload: () => {}, now: () => now });
      const out: string[] = [];
      const look = (): void => { front.render(); out.push(front.text().join('\n')); };
      look();
      for (const item of front.menu.items()) if (item.id !== 'intro') { front.menu.choose(item.id); look(); }
      for (const why of ['offline', 'newer', 'broken', 'slow', null] as const) { front.trouble(why); look(); }
      now = 0;
      front.playIntro();
      for (; front.moving; now += 500) look();
      return out;
    };
    const texts = [...seen('deep'), ...seen('hall')];
    expect(texts.length).toBeGreaterThan(60);
    expect(texts.filter((text) => KEY.test(text))).toEqual([]);
    const all = texts.join(' ').replace(/\s+/g, ' ');
    for (const word of ['one moment', 'no connection', 'Any key or click to skip', 'Year 2']) expect(all).toContain(word);
  });
});

it('T-1828 the build says what the first load weighs by part, and the room left', () => {
  const report = firstLoadReport({ page: 1000, font: 70_000, script: 60_000, weights: { 'src/ui/strings-first.ts': 1000, 'src/ui/keymap.ts': 9000, 'src/render/atlas.ts': 20_000 } }) as string;
  expect(report).toContain(`131.0 KB zipped of at most ${FIRST_LOAD_MAX_KB}, room for ${(FIRST_LOAD_MAX_KB - 131).toFixed(1)} KB`);
  expect(report).toMatch(/70\.0 {2}the font\n +40\.0 {2}drawing\n +18\.0 {2}keys\n +2\.0 {2}words\n/);
});
