import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Which process a test file runs in (docs/process/testing-strategy.md § Shared processes). Loading the game takes a
// test file longer than most of them run, so the files share their worker processes: the game is loaded once a process
// and stays compiled. Alone, in a process of its own as Vitest's default gives every file, run the scenarios and the
// property tests, whose modules keep state of their own between runs, the files that replace a module (`vi.mock`), and
// the files of ALONE.

/** Folders whose files run alone. */
const ALONE_FOLDERS = ['test/scenarios/', 'test/property/'];

/** Files that run alone, each with what it needs or does that it cannot share with another. */
export const ALONE: Readonly<Record<string, string>> = {
  'test/unit/content.test.ts': 'loads the content registry anew',
  'test/unit/slices.test.ts': 'loads the content registry anew',
  'test/unit/t992-glyph-mode-loads-no-art.test.ts': 'looks at what is loaded before the graphics are',
  'test/unit/ui/t992-graphics-loads-lazily.test.ts': 'looks at what is loaded before the graphics are',
  'test/unit/render/sprites/art/t-951-art-creatures-humanoid.test.ts': 'counts the sprites its own art module registers',
  'test/unit/render/sprites/art/t-new-art-effects.test.ts': 'counts the sprites its own art module registers',
};

/** A module replaced for one file would be replaced for the next, or is there already and is not replaced at all. */
const REPLACES = /\bvi\.(?:mock|doMock|resetModules)\(/;

/** Folders whose files run under jsdom, the rest under Node (T-1388). */
const JSDOM_FOLDERS = ['test/unit/render/', 'test/unit/ui/'];

const ROOT = resolve(import.meta.dirname, '..');

/** The projects, in the order they are played: the files that run alone first, for the longest are among them. */
export const PROJECTS = ['node-alone', 'jsdom-alone', 'node', 'jsdom'] as const;

export type ProjectName = (typeof PROJECTS)[number];

/** The project of a test file, by its path from the repository's root and its text. */
export function projectOf(path: string, text: string): ProjectName {
  const alone = path in ALONE || ALONE_FOLDERS.some((f) => path.startsWith(f)) || REPLACES.test(text);
  return `${JSDOM_FOLDERS.some((f) => path.startsWith(f)) ? 'jsdom' : 'node'}${alone ? '-alone' : ''}`;
}

/** The test files of `npm test` by project. */
export function testProjects(): Map<ProjectName, string[]> {
  const out = new Map<ProjectName, string[]>(PROJECTS.map((name) => [name, []]));
  for (const folder of ['test/unit', 'test/scenarios', 'test/property', 'test/golden']) {
    for (const name of (readdirSync(join(ROOT, folder), { recursive: true }) as string[]).sort()) {
      if (!name.endsWith('.test.ts')) continue;
      const path = `${folder}/${name.split('\\').join('/')}`;
      (out.get(projectOf(path, readFileSync(join(ROOT, path), 'utf8'))) as string[]).push(path);
    }
  }
  return out;
}
