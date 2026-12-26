// ROOT=<worktree> node run.mjs <abs script.ts> args... : a script's main(args), loaded with the game's aliases
import { createRequire } from 'node:module';
const root = process.env.ROOT ?? process.cwd();
const require = createRequire(root + '/package.json');
const { createServer } = await import(root + '/node_modules/vite/dist/node/index.js');
const server = await createServer({ root, configFile: root + '/vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try { const m = await server.ssrLoadModule(process.argv[2]); await m.main(process.argv.slice(3)); } finally { await server.close(); }
process.exit(0);
