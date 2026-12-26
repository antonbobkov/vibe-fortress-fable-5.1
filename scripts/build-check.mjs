/** T-M8-09: verify the static release's asset shape and complete bundled glyph coverage. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Buffer } from 'node:buffer';
import ts from 'typescript';
import { gzipSync } from 'node:zlib';
import { missingGlyphs } from './font-coverage.mjs';

/**
 * What the browser fetches before the main menu is up (the page, its script and what that imports, the stylesheet and
 * the font), zipped, in KB of 1,000 bytes, as last measured. A build a tenth over it fails: something that belongs
 * behind the menu is reached from `src/app/main.ts` (T-1714, `01-architecture/performance-budget.md` § The first load).
 * Raise it only for what the menu itself needs.
 */
export const FIRST_LOAD_KB = 278;

export async function verifyBuild(directory = 'dist', testBuild = false) {
  const files = readdirSync(join(directory, 'assets'));
  const one = (extension) => {
    const matches = files.filter((file) => file.endsWith(extension));
    if (matches.length !== 1) throw new Error(`expected one ${extension} asset, got ${matches.length}`);
    return matches[0];
  };
  const css = one('.css');
  const font = one('.ttf');
  const html = readFileSync(join(directory, 'index.html'), 'utf8');
  // The entry bundle is the script the page loads; the others are the parts it imports once the menu
  // is up (`01-architecture/architecture-overview.md` § The parts of the page).
  const scripts = files.filter((file) => file.endsWith('.js'));
  const entries = scripts.filter((file) => html.includes(`./assets/${file}`));
  if (entries.length !== 1) throw new Error(`expected one entry bundle, got ${entries.length}`);
  const js = entries[0];
  // So is the thread the hall's raids are fought on beforehand (`app/fight-worker.ts`).
  for (const chunk of ['game', 'graphics-kit', 'fight-worker']) if (!scripts.some((file) => file.startsWith(`${chunk}-`))) throw new Error(`${chunk} is not a chunk of its own`);
  if (files.some((file) => ![css, font, ...scripts, ...scripts.map((s) => `${s}.map`)].includes(file))) throw new Error('unexpected build asset');
  if (!html.includes(`./assets/${css}`)) throw new Error('HTML lacks relative bundle/css references');
  const stylesheet = readFileSync(join(directory, 'assets', css), 'utf8');
  if (!stylesheet.includes(font) || !stylesheet.includes('DeepholmMono')) throw new Error('CSS lacks the bundled font');
  const read = (file) => readFileSync(join(directory, 'assets', file), 'utf8');
  if (scripts.some((file) => read(file).includes('__deepholm')) !== testBuild) throw new Error('test hook does not match build mode');
  const first = new Set([js]);
  for (const file of first) for (const [, imported] of read(file).matchAll(/(?:^|[;}\n])\s*import\s*(?:[^'"();]*from\s*)?["']\.\/([^"']+\.js)["']/g)) first.add(imported);
  const zipped = [join(directory, 'index.html'), ...[css, font, ...first].map((file) => join(directory, 'assets', file))].map((file) => gzipSync(readFileSync(file)).length);
  const firstLoadKb = Math.round(zipped.reduce((sum, bytes) => sum + bytes, 0) / 1000);
  if (firstLoadKb > FIRST_LOAD_KB * 1.1) throw new Error(`the first load is ${firstLoadKb} KB zipped, more than a tenth over ${FIRST_LOAD_KB} (FIRST_LOAD_KB in scripts/build-check.mjs): ${[...first].join(', ')}`);
  // The CP437 table has no imports; compile its types away using the existing dev dependency.
  const source = readFileSync(new URL('../src/render/cp437.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  const { CP437 } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  const extras = JSON.parse(readFileSync(new URL('../src/content/glyphs.json', import.meta.url), 'utf8'));
  const chars = [...CP437, ...extras.map((row) => row.char)];
  const missing = missingGlyphs(readFileSync(join(directory, 'assets', font)), chars);
  if (missing.length) throw new Error(`font missing glyphs: ${missing.join(' ')}`);
  return { mode: testBuild ? 'test' : 'production', glyphSlots: chars.length, firstLoadKb,
    assets: [js, ...scripts.filter((file) => file !== js), css, font].map((file) => ({ file, bytes: statSync(join(directory, 'assets', file)).size })) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(`build-check: ${JSON.stringify(await verifyBuild('dist', process.argv.includes('--test')))}`);
}
