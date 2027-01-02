/** T-M8-09: verify the static release's asset shape and complete bundled glyph coverage. */
import { readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Buffer } from 'node:buffer';
import ts from 'typescript';
import { gzipSync } from 'node:zlib';
import { missingGlyphs } from './font-coverage.mjs';

/**
 * The most the browser may fetch before the main menu is up (the page, its script and what that imports, the stylesheet
 * and the font), zipped, in KB of 1,000 bytes. A build over it fails: something that belongs behind the menu is reached
 * from `src/app/main.ts` (T-1714, `01-architecture/performance-budget.md` § The first load). Words cannot fill it: the
 * game's stand in `src/ui/strings.ts`, which comes with the game, and `strings:check` holds them there (T-1828). Raise
 * it only for what the menu itself needs.
 */
export const FIRST_LOAD_MAX_KB = 200;

/** The parts of the first script the build's report names, each by the modules in it; the first that fits is taken. */
const PARTS = [
  ['words', /(?:strings[^/]*|-lines|string-table|firstStrings)\.(?:ts|json)$/i],
  ['keys', /\/keymap\.(?:ts|json)$/],
  ['the intro and the menu', /\/(?:ui\/(?:screens|widgets)\/|content\/(?:deepIntro|intro)\.json)/],
  ['colours and glyphs', /^src\/content\//],
  ['drawing', /^src\/(?:render|ui)\//],
  ['saves, settings and start-up', /^src\//],
];

/**
 * What the script weighs by part, `[name, KB]`, from the modules' own weights (`vite.config.ts`, `firstLoadWeights`).
 * Zipped together they weigh less than apart, so each has its share of the script.
 */
export function partsOf(weights, scriptBytes) {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  const by = new Map(PARTS.map(([name]) => [name, 0]));
  for (const [file, bytes] of Object.entries(weights)) {
    const name = PARTS.find(([, fits]) => fits.test(file))?.[0] ?? 'the rest';
    by.set(name, (by.get(name) ?? 0) + (bytes / sum) * scriptBytes);
  }
  return Array.from(by).filter(([, bytes]) => bytes > 0).map(([name, bytes]) => [name, bytes / 1000]).sort((a, b) => b[1] - a[1]);
}

/** The build's word on its first load: by part, the heaviest modules, and the room left. */
export function firstLoadReport({ page, font, script, weights }) {
  const kb = (n) => (n / 1000).toFixed(1);
  const total = page + font + script;
  const lines = [`first load: ${kb(total)} KB zipped of at most ${FIRST_LOAD_MAX_KB}, room for ${kb(FIRST_LOAD_MAX_KB * 1000 - total)} KB`];
  lines.push(`  ${kb(font).padStart(6)}  the font`, ...(weights === null ? [`  ${kb(script).padStart(6)}  the script`] : partsOf(weights, script).map(([name, size]) => `  ${size.toFixed(1).padStart(6)}  ${name}`)), `  ${kb(page).padStart(6)}  the page and its style`);
  if (weights !== null) {
    const sum = Object.values(weights).reduce((a, b) => a + b, 0);
    const heaviest = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 6);
    lines.push(`  heaviest: ${heaviest.map(([file, bytes]) => `${file.replace(/^src\//, '')} ${kb((bytes / sum) * script)}`).join(', ')}`);
  }
  return lines.join('\n');
}

/** The modules' weights, as the build leaves them beside the page (`vite.config.ts`). */
const WEIGHTS = 'first-load.json';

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
  // And the one each save is tried on (`app/save-worker.ts`).
  for (const chunk of ['game', 'graphics-kit', 'fight-worker', 'save-worker']) if (!scripts.some((file) => file.startsWith(`${chunk}-`))) throw new Error(`${chunk} is not a chunk of its own`);
  if (files.some((file) => ![css, font, ...scripts, ...scripts.map((s) => `${s}.map`)].includes(file))) throw new Error('unexpected build asset');
  if (!html.includes(`./assets/${css}`)) throw new Error('HTML lacks relative bundle/css references');
  const stylesheet = readFileSync(join(directory, 'assets', css), 'utf8');
  if (!stylesheet.includes(font) || !stylesheet.includes('DeepholmMono')) throw new Error('CSS lacks the bundled font');
  const read = (file) => readFileSync(join(directory, 'assets', file), 'utf8');
  if (scripts.some((file) => read(file).includes('__deepholm')) !== testBuild) throw new Error('test hook does not match build mode');
  const first = new Set([js]);
  for (const file of first) for (const [, imported] of read(file).matchAll(/(?:^|[;}\n])\s*import\s*(?:[^'"();]*from\s*)?["']\.\/([^"']+\.js)["']/g)) first.add(imported);
  const zipped = (...paths) => paths.reduce((sum, path) => sum + gzipSync(readFileSync(join(directory, path))).length, 0);
  let weights = null;
  try {
    weights = JSON.parse(readFileSync(join(directory, WEIGHTS), 'utf8'));
  } catch {
    // Checked a second time: the first has taken it away.
  }
  const load = { page: zipped('index.html', `assets/${css}`), font: zipped(`assets/${font}`), script: zipped(...Array.from(first, (file) => `assets/${file}`)), weights };
  const report = firstLoadReport(load);
  if (load.page + load.font + load.script > FIRST_LOAD_MAX_KB * 1000) throw new Error(`the first load is too heavy (FIRST_LOAD_MAX_KB in scripts/build-check.mjs): ${[...first].join(', ')}\n${report}`);
  // The CP437 table has no imports; compile its types away using the existing dev dependency.
  const source = readFileSync(new URL('../src/render/cp437.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  const { CP437 } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  const extras = JSON.parse(readFileSync(new URL('../src/content/glyphs.json', import.meta.url), 'utf8'));
  const chars = [...CP437, ...extras.map((row) => row.char)];
  const missing = missingGlyphs(readFileSync(join(directory, 'assets', font)), chars);
  if (missing.length) throw new Error(`font missing glyphs: ${missing.join(' ')}`);
  const release = /<meta name="release" content="(\d+)"/.exec(html)?.[1];
  return { mode: testBuild ? 'test' : 'production', release: release === undefined ? null : Number(release), glyphSlots: chars.length, firstLoad: report,
    assets: [js, ...scripts.filter((file) => file !== js), css, font].map((file) => ({ file, bytes: statSync(join(directory, 'assets', file)).size })) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { firstLoad, ...rest } = await verifyBuild('dist', process.argv.includes('--test'));
    console.log(`build-check: ${JSON.stringify(rest)}\nbuild-check: ${firstLoad}`);
  } finally {
    // The site is what is in `dist`.
    rmSync(join('dist', WEIGHTS), { force: true });
  }
}
