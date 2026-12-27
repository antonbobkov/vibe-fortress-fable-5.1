/**
 * What the page's first load reaches (`01-architecture/architecture-overview.md` § The parts of the page): the modules
 * and JSON tables that a module brings through static imports. A dynamic `import()` is another part of the page, and a
 * type-only import is erased. The sources are read as text, as `strings:check` reads them.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

/** The page's own script. */
export const FIRST_ENTRY = 'src/app/main.ts';

const isFile = (path) => existsSync(path) && statSync(path).isFile();

/** The file a specifier names, or null for a package, a stylesheet or an asset. */
function resolveSpec(dir, from, spec) {
  const alias = /^@(platform|core|content|systems|render|ui|app)(\/.*)?$/.exec(spec);
  if (alias === null && !spec.startsWith('.')) return null;
  const base = alias !== null ? join(dir, 'src', alias[1], alias[2] ?? '') : join(dirname(from), spec);
  return [base, `${base}.ts`, join(base, 'index.ts')].find((path) => /\.(ts|json)$/.test(path) && isFile(path)) ?? null;
}

/** The specifiers of a module's runtime imports: `import … from`, `export … from` and bare imports. */
export function staticSpecs(source) {
  const out = [];
  for (const [, word, typeOnly, clause, , spec] of source.matchAll(/^[ \t]*(import|export)\s+(type\s+)?([^'";()=]*?)\s*(from\s*)?['"]([^'"\n]+)['"]/gm)) {
    if (typeOnly !== undefined || (word === 'export' && !/^[{*]/.test(clause))) continue;
    const named = /^\{([^}]*)\}$/.exec(clause.trim());
    if (named !== null && named[1].split(',').every((name) => /^\s*(type\s.*)?$/.test(name))) continue;
    out.push(spec);
  }
  return out;
}

/** Every file reached from `entry`, each with the one that brought it (null for the entry): paths from `dir`, with `/`. */
export function reachedFrom(dir, entry = FIRST_ENTRY) {
  const name = (path) => relative(dir, path).replace(/\\/g, '/');
  const by = new Map();
  if (!isFile(join(dir, entry))) return by;
  by.set(entry, null);
  for (const file of by.keys()) {
    if (!file.endsWith('.ts')) continue;
    for (const spec of staticSpecs(readFileSync(join(dir, file), 'utf8'))) {
      const target = resolveSpec(dir, join(dir, file), spec);
      if (target !== null && !by.has(name(target))) by.set(name(target), file);
    }
  }
  return by;
}

/** How `file` is reached: `main.ts > launch.ts > front.ts`. */
export function wayTo(by, file) {
  const way = [];
  for (let at = file; at !== null && at !== undefined; at = by.get(at)) way.unshift(at);
  return way.join(' > ');
}
