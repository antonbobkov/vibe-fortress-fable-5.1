import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

// Which process a test file runs in (docs/process/testing-strategy.md § Shared processes). Loading the game takes a
// test file longer than most of them run, so the files of one kind share their worker processes: the game is loaded once
// a process and stays compiled. Three kinds of file:
// - alone: a process of its own, as Vitest's default gives every file. The scenarios and the property tests, whose
//   modules keep state of their own between runs, the files that replace a module (`vi.mock`), and the files of ALONE;
// - art: a file that imports the graphics mode's code. Its process has all of it from the start (`test/setup-art.ts`),
//   so no file can lean on what another happened to load;
// - plain: the rest. Their processes never hold the graphics mode's code; `test/setup-shared.ts` fails a file that
//   loads it, as it does any file that leaves something changed behind it.

/** Folders whose files run alone. */
const ALONE_FOLDERS = ['test/scenarios/', 'test/property/'];

/** Files that run alone, each with what it does to its process that another file must not meet. */
export const ALONE: Readonly<Record<string, string>> = {};

/** A module replaced for one file would be replaced for the next, or is there already and is not replaced at all. */
const REPLACES = /\bvi\.(?:mock|doMock|resetModules)\(/;

/** Folders whose files run under jsdom, the rest under Node (T-1388). */
const JSDOM_FOLDERS = ['test/unit/render/', 'test/unit/ui/'];

const ROOT = resolve(import.meta.dirname, '..');
const TESTS = join(ROOT, 'test/');
/** The modules that register sprites when they are evaluated: a file that reaches one holds art. */
const ART = join(ROOT, 'src/render/sprites/art/');

const STATIC = /^(?:import|export)\s(?!type\b)([^'";]*?\bfrom\s*)?['"]([^'"]+)['"]/gm;
const DYNAMIC = /(?:await|=>)\s+import\(()\s*['"]([^'"]+)['"]\)/g;

/** What a module imports when it is evaluated: no types, and nothing behind an `import()` but a test's own. */
function importsOf(path: string): string[] {
  const out: string[] = [];
  const text = readFileSync(path, 'utf8');
  for (const m of [...text.matchAll(STATIC), ...(path.startsWith(TESTS) ? text.matchAll(DYNAMIC) : [])]) {
    const names = m[1];
    // `import { type A, type B } from`: types alone.
    if (names !== undefined && /^\{[^}]*\}\s*from\s*$/.test(names) && names.slice(1, names.indexOf('}')).split(',').every((n) => n.trim() === '' || n.trim().startsWith('type '))) continue;
    const spec = m[2] as string;
    const base = spec.startsWith('.') ? resolve(dirname(path), spec) : spec.startsWith('@') && spec.includes('/') ? join(ROOT, 'src', spec.slice(1)) : spec.startsWith('@') ? join(ROOT, 'src', spec.slice(1), 'index') : '';
    if (base === '') continue;
    const file = [base, `${base}.ts`, join(base, 'index.ts')].find((p) => p.endsWith('.ts') && existsSync(p));
    if (file !== undefined) out.push(file);
  }
  return out;
}

/** Whether a module reaches the sprites by its imports. */
function artReader(): (path: string) => boolean {
  const edges = new Map<string, string[]>();
  const known = new Map<string, boolean>();
  return (path) => {
    const seen = new Set<string>();
    const stack = [path];
    while (stack.length > 0) {
      const at = stack.pop() as string;
      if (seen.has(at) || known.get(at) === false) continue;
      if (at.startsWith(ART) || known.get(at) === true) {
        known.set(path, true);
        return true;
      }
      seen.add(at);
      let next = edges.get(at);
      if (next === undefined) edges.set(at, (next = importsOf(at)));
      stack.push(...next);
    }
    for (const at of seen) known.set(at, false);
    return false;
  };
}

export type Kind = 'alone' | 'art' | 'plain';

/** The test files of `npm test` by where they run: `node-alone`, `jsdom-plain` and so on. */
export function testProjects(): Map<string, string[]> {
  const readsArt = artReader();
  const out = new Map<string, string[]>();
  for (const folder of ['test/unit', 'test/scenarios', 'test/property', 'test/golden']) {
    for (const name of (readdirSync(join(ROOT, folder), { recursive: true }) as string[]).sort()) {
      if (!name.endsWith('.test.ts')) continue;
      const path = relative(ROOT, join(ROOT, folder, name)).split('\\').join('/');
      const alone = path in ALONE || ALONE_FOLDERS.some((f) => path.startsWith(f)) || REPLACES.test(readFileSync(join(ROOT, path), 'utf8'));
      const kind: Kind = alone ? 'alone' : readsArt(join(ROOT, path)) ? 'art' : 'plain';
      const key = `${JSDOM_FOLDERS.some((f) => path.startsWith(f)) ? 'jsdom' : 'node'}-${kind}`;
      let list = out.get(key);
      if (list === undefined) out.set(key, (list = []));
      list.push(path);
    }
  }
  return out;
}
