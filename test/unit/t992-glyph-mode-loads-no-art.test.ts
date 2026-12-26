/**
 * T-992: glyph mode loads no art (`01-architecture/graphical-mode.md` § Loading). The modules the
 * entry point and the game reach through static imports include no art module under
 * `render/sprites/art/`, and not the graphical map painter, its renderer or its layers: those come with
 * `app/graphics-kit.ts`, which only a dynamic import reaches. Type-only imports are erased and do not count.
 *
 * T-1714: the entry point's own are the front's alone (`01-architecture/architecture-overview.md` § The parts of
 * the page): not the game, the content, the simulation or a screen of the fortress.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const ALIASES: Record<string, string> = {
  '@platform': 'src/platform',
  '@core': 'src/core',
  '@content': 'src/content',
  '@systems': 'src/systems',
  '@render': 'src/render',
  '@ui': 'src/ui',
  '@app': 'src/app',
};

function resolveSpec(from: string, spec: string): string | null {
  let base: string;
  const alias = Object.keys(ALIASES).find((a) => spec === a || spec.startsWith(`${a}/`));
  if (alias !== undefined) base = join(ROOT, ALIASES[alias] as string, spec.slice(alias.length));
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec);
  else return null; // a package
  for (const candidate of [base, `${base}.ts`, join(base, 'index.ts')]) {
    if (existsSync(candidate) && candidate.endsWith('.ts')) return candidate;
  }
  return null; // json, css
}

/** The runtime imports of a module: `import … from`, `export … from` and bare imports, less the type-only ones. */
function staticImports(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const out: string[] = [];
  const re = /^\s*(import|export)\s+(type\s+)?([^'";]*?)\s*(?:from\s+)?['"]([^'"]+)['"]/gm;
  for (let m = re.exec(source); m !== null; m = re.exec(source)) {
    const [, , typeOnly, clause = '', spec = ''] = m;
    if (typeOnly !== undefined) continue;
    if (m[1] === 'export' && !/\bfrom\b/.test(m[0])) continue;
    const named = /^\{([^}]*)\}$/.exec(clause.trim());
    if (named !== null && named[1]!.split(',').every((s) => s.trim() === '' || s.trim().startsWith('type '))) continue;
    const target = resolveSpec(file, spec);
    if (target !== null) out.push(target);
  }
  // An eager glob is a static import of every file it matches.
  if (/import\.meta\.glob\([^)]*eager:\s*true/.test(source)) out.push(join(ROOT, 'src/render/sprites/art/(eager glob)'));
  return out;
}

function reachable(entry: string): Set<string> {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    if (file.includes('(eager glob)')) continue;
    queue.push(...staticImports(file));
  }
  return new Set([...seen].map((f) => relative(ROOT, f).replace(/\\/g, '/')));
}

describe('T-992 glyph mode loads no art', () => {
  const front = reachable(join(ROOT, 'src/app/main.ts'));
  const reached = new Set([...front, ...reachable(join(ROOT, 'src/app/game.ts'))]);

  it('T-1714: the front reaches the menu and the intro, and nothing of what comes behind them', () => {
    for (const f of ['src/app/front.ts', 'src/ui/screens/main_menu.ts', 'src/ui/screens/intro_deep.ts', 'src/ui/graphical/painter.ts', 'src/app/parts.ts']) expect(front.has(f), f).toBe(true);
    // A system's constants may be read; they import nothing.
    const behind = [...front].filter((f) => f === 'src/app/game.ts' || f === 'src/content/loader.ts' || (f.startsWith('src/systems/') && !f.endsWith('/constants.ts')) || f.startsWith('src/ui/panels/') || f === 'src/ui/messages.ts');
    expect(behind).toEqual([]);
  });

  it('the walk reaches the glyph path', () => {
    for (const f of ['src/app/game.ts', 'src/render/compositor.ts', 'src/ui/screens/fortress.ts', 'src/ui/graphical/portraits.ts', 'src/app/graphics-slot.ts']) {
      expect(reached.has(f), f).toBe(true);
    }
  });

  it('no art module, no map painter is reached by a static import', () => {
    const graphics = [...reached].filter(
      (f) =>
        f.startsWith('src/render/sprites/art/') ||
        f.startsWith('src/render/iso/layers/') ||
        ['src/render/iso/painter.ts', 'src/render/iso/renderer.ts', 'src/render/iso/map-view-iso.ts', 'src/app/graphics-kit.ts'].includes(f),
    );
    expect(graphics).toEqual([]);
  });

  it('the graphics kit reaches the painters and every art module', () => {
    const kit = reachable(join(ROOT, 'src/app/graphics-kit.ts'));
    expect(kit.has('src/render/iso/painter.ts')).toBe(true);
    expect(kit.has('src/ui/graphical/painter.ts')).toBe(true);
    expect([...kit].some((f) => f.startsWith('src/render/sprites/art/'))).toBe(true);
  });
});
