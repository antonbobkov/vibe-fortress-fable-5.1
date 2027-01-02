/**
 * T-1954: modules that import each other are loaded in an order that any import elsewhere may change. What one of them reads
 * of another while it loads may then not be there yet, and is silently missing: the battering ram was not among the
 * wreckers when `breakers.ts` came first.
 */
import { globSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';
import ts from 'typescript';
import { expect, it, vi } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');

/** The modules of `src/` by path, or others given as texts. */
function sources(): Map<string, string> {
  return new Map(globSync('src/**/*.ts', { cwd: ROOT }).map((f) => f.split('\\').join('/')).filter((f) => !f.endsWith('.d.ts')).sort().map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));
}

/** What each module takes at run time from other modules: the local name, and the module it comes from. */
function imports(path: string, text: string, all: ReadonlyMap<string, string>): { names: Map<string, string>; from: Set<string> } {
  const names = new Map<string, string>();
  const from = new Set<string>();
  for (const m of text.matchAll(/^(?:import|export)\s+(type\s+)?(?:([^;'"()=]*?)\s+from\s+)?['"]([^'"]+)['"]/gm)) {
    const spec = m[3] as string;
    const base = spec.startsWith('.') ? normalize(join(dirname(path), spec)).split('\\').join('/') : spec.startsWith('@') ? `src/${spec.slice(1)}` : spec;
    const to = [`${base}.ts`, `${base}/index.ts`].find((p) => all.has(p));
    if (to === undefined || m[1] !== undefined) continue;
    const clause = (m[2] ?? '').replace(/[{}]/g, ',').split(',').map((s) => s.trim()).filter((s) => s !== '');
    const values = clause.filter((s) => !s.startsWith('type '));
    if (clause.length > 0 && values.length === 0) continue;
    from.add(to);
    for (const v of values) names.set(v.split(/\s+as\s+/).pop() as string, to);
  }
  return { names, from };
}

/** The sets of modules that import each other, by Tarjan's walk. */
function circles(graph: ReadonlyMap<string, ReadonlySet<string>>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const out: string[][] = [];
  const visit = (v: string): void => {
    index.set(v, index.size);
    low.set(v, index.get(v) as number);
    stack.push(v);
    for (const w of graph.get(v) ?? []) {
      if (!index.has(w)) visit(w);
      if (stack.includes(w)) low.set(v, Math.min(low.get(v) as number, low.get(w) as number));
    }
    if (low.get(v) === index.get(v)) {
      const of = stack.splice(stack.indexOf(v));
      if (of.length > 1) out.push(of);
    }
  };
  for (const v of graph.keys()) if (!index.has(v)) visit(v);
  return out;
}

/** The names a module of a circle reads of the others while it loads, outside every function; those of its own functions that it calls then count. */
function readWhileLoading(all: ReadonlyMap<string, string>): string[] {
  const of = new Map(Array.from(all, ([path, text]) => [path, imports(path, text, all)]));
  const found: string[] = [];
  for (const circle of circles(new Map(Array.from(of, ([path, { from }]) => [path, from])))) {
    for (const path of circle) {
      const names = of.get(path)?.names ?? new Map<string, string>();
      const file = ts.createSourceFile(path, all.get(path) as string, ts.ScriptTarget.Latest, true);
      const own = new Map<string, ts.Node>();
      for (const s of file.statements) if (ts.isFunctionDeclaration(s) && s.name !== undefined && s.body !== undefined) own.set(s.name.text, s.body);
      const gone = new Set<ts.Node>();
      const walk = (n: ts.Node): void => {
        if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
        // What a function or a field of an instance reads, it reads later; a function called on the spot, now.
        if (ts.isFunctionLike(n) && !(ts.isParenthesizedExpression(n.parent) && ts.isCallExpression(n.parent.parent))) return;
        if (ts.isPropertyDeclaration(n) && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword) !== true) return;
        if (ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) {
          const to = names.get(n.text);
          if (to !== undefined && circle.includes(to)) found.push(`${path} reads ${n.text} of ${to}`);
          const body = own.get(n.text);
          if (body !== undefined && !gone.has(body)) { gone.add(body); ts.forEachChild(body, walk); }
        }
        ts.forEachChild(n, walk);
      };
      for (const s of file.statements) walk(s);
    }
  }
  return found;
}

it('finds what a module of a circle reads of another while it loads, by itself or in a function it calls then', () => {
  const two = new Map([
    ['src/a.ts', "import { B, type T } from './b';\nexport const A = 1;\nexport const LIST = [B];\nexport const later = (): number => B;\n"],
    ['src/b.ts', "import { A } from './a';\nexport const B = 2;\nfunction sum(): number { return A + 1; }\nexport const SUM = sum();\nexport const use = (): number => A;\n"],
    ['src/c.ts', "import { A } from './a';\nexport const C = A;\n"],
  ]);
  expect(readWhileLoading(two).sort()).toEqual(['src/a.ts reads B of src/b.ts', 'src/b.ts reads A of src/a.ts']);
});

it('no module of the game reads a name of its own circle while it loads', () => {
  expect(readWhileLoading(sources())).toEqual([]);
});

it('the ram is among the wreckers, also when breakers.ts is the first to be loaded', async () => {
  vi.resetModules();
  await import('@systems/threats/breakers');
  const { WRECKERS } = await import('@systems/threats/wreck');
  expect([...WRECKERS]).toEqual(['warriors', 'ram', 'ladder']);
});
