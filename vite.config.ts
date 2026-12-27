import { defineConfig, transformWithEsbuild, type Plugin } from 'vite';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const r = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export const aliases: Record<string, string> = {
  '@platform': r('./src/platform'),
  '@core': r('./src/core'),
  '@content': r('./src/content'),
  '@systems': r('./src/systems'),
  '@render': r('./src/render'),
  '@ui': r('./src/ui'),
  '@app': r('./src/app'),
};

/**
 * What each module of the page's first script weighs by itself, minified and zipped, for `scripts/build-check.mjs`, which
 * prints it by part and takes the file away. Only the bundler knows it: the source map leaves the JSON tables out.
 */
const firstLoadWeights = (): Plugin => ({
  name: 'first-load-weights',
  apply: 'build',
  async writeBundle(options, bundle) {
    const chunks = Object.values(bundle).filter((part) => part.type === 'chunk');
    const names = new Set(chunks.filter((chunk) => chunk.isEntry).map((chunk) => chunk.fileName));
    const weights: Record<string, number> = {};
    for (const name of names) {
      const chunk = chunks.find((one) => one.fileName === name);
      for (const imported of chunk?.imports ?? []) names.add(imported);
      for (const [id, { code }] of Object.entries(chunk?.modules ?? {})) {
        if (code === null || code === '') continue;
        const small = await transformWithEsbuild(code, 'module.js', { minify: true, target: 'es2022', sourcemap: false });
        weights[id.replace(/\\/g, '/').replace(r('./').replace(/\\/g, '/'), '')] = gzipSync(small.code).length;
      }
    }
    writeFileSync(join(options.dir ?? 'dist', 'first-load.json'), JSON.stringify(weights));
  },
});

export default defineConfig({
  plugins: [firstLoadWeights()],
  base: './',
  resolve: { alias: aliases },
  build: { target: 'es2022', outDir: 'dist', sourcemap: true, assetsInlineLimit: 0 },
  // Agent worktrees live under .claude/; watching them reloads the page on every agent build and
  // can crash the watcher on a file a test holds open (EBUSY).
  // `warmup`: the game is imported once the menu is up, so a new server is asked for its modules late.
  server: { port: 5173, warmup: { clientFiles: ['./src/app/game.ts', './src/app/graphics-kit.ts'] }, watch: { ignored: ['**/.claude/**', '**/dist/**', '**/coverage/**'] } },
});
