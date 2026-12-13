// `node test/mockups/widgets/run.mjs [outDir]`: the T-1162 mock-ups' sheet and one PNG per option and window.
// Two Vite servers: the game as it is, and the game with the camera bar, the gauge and the minimap docked
// at the bottom of the panel's column (option B), the only change made by a transform of
// src/ui/screens/fortress.ts as the server loads it: the panel is drawn that many rows shorter, and the
// boxes are laid out in the strip under it instead of in the map view.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

process.env.MOCKUP_SAVE ??= 'test/fixtures/reference-fortress.deepholm';
const outDir = process.argv[2] ?? 'out/t1162-mockups-shots';

function server(plugins) {
  return createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
}

function swap(code, from, to) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in fortress.ts: ${from}`);
  return code.replace(from, to);
}

const dock = {
  name: 'mockup-dock-boxes',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replace(/\\/g, '/').endsWith('src/ui/screens/fortress.ts')) return null;
    let next = swap(code, 'if (layout.sidebar !== null) this.drawSidebar(surface, layout.sidebar);', [
      'const __foot = (() => {',
      '  const sb = layout.sidebar;',
      "  if (sb === null || surface.mode !== 'graphics' || this.settings.minimap === false) return null;",
      '  const world = this.host.readers.map;',
      '  const l = minimapLayout(sb, world.w, world.h);',
      '  if (l === null) return null;',
      '  const top = (l.camera === null ? l.box.row : l.camera.box.row) - 1;',
      '  return { col: sb.col, row: top, cols: sb.cols, rows: sb.row + sb.rows - top };',
      '})();',
      'if (layout.sidebar !== null) this.drawSidebar(surface, __foot === null ? layout.sidebar : { ...layout.sidebar, rows: __foot.row - layout.sidebar.row });',
      'if (__foot !== null) {',
      '  surface.fill(__foot, surface.theme.black);',
      "  for (let r = __foot.row; r < __foot.row + __foot.rows; r += 1) surface.put(__foot.col, r, surface.glyphs.index('│'), surface.theme.border, surface.theme.black);",
      '}',
    ].join('\n'));
    next = swap(next, 'this.minimap.draw(surface, layout.map, boxes', 'this.minimap.draw(surface, __foot ?? layout.map, boxes');
    return next;
  },
};

mkdirSync(outDir, { recursive: true });
const b = [];
const sb = await server([dock]);
try {
  const m = await sb.ssrLoadModule('/test/mockups/widgets/sheet.ts');
  for (const [width, height] of m.WINDOWS) b.push(await m.screen({ width, height, zoom: 1, minimap: true, keys: m.KEYS }));
} finally { await sb.close(); }

const s = await server([]);
try {
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const m = await s.ssrLoadModule('/test/mockups/widgets/sheet.ts');
  const rows = await m.options(b);
  const enc = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 9 }));
  for (const o of rows) for (const [i, [w, h]] of m.WINDOWS.entries()) writeFileSync(`${outDir}/widgets-${o.id}-${w}x${h}.png`, enc(o.shots[i].picture));
  writeFileSync(`${outDir}/widgets-sheet.png`, enc(m.sheet(rows)));
  for (const o of rows) console.log(o.id, o.shots.map((x) => x.note).join(' | '));
  console.log('wrote', outDir);
} finally { await s.close(); }
