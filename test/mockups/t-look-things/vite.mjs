// Mock-up helper (not for master): one Vite server in middleware mode with the given plugins.
import { createServer } from 'vite';
export function server(plugins = []) {
  return createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
}
