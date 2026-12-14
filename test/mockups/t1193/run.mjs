// `node test/mockups/t1193/run.mjs [outDir]`: the T-1193 mock-ups (a summary of the key stocks on
// the main screen), one PNG per option and display, and the contact sheet. The game draws every
// picture: `played-halls` loaded on a 1280 x 800 window, in glyph mode (80 x 50 cells) and in
// graphics mode at Interface size 1 (80 columns) and 1.5 (the large-text grid, 53 columns). One Vite
// server; its transform of src/ui/screens/fortress.ts calls the option's drawing (`overlay.ts`)
// after the screen has drawn, and lays the boxes over the map out under a bar when there is one.
// Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const outDir = process.argv[2] ?? 'out/t1193-mockups-shots';

function swap(code, from, to) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in fortress.ts: ${from}`);
  return code.replace(from, to);
}

const hook = {
  name: 't1193-hook',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replace(/\\/g, '/').endsWith('src/ui/screens/fortress.ts')) return null;
    let next = swap(code, 'this.banner.draw(surface, layout.map, this.bannerScene())',
      'this.banner.draw(surface, ((globalThis as { __t1193?: { map(m: Rect): Rect } }).__t1193?.map(layout.map) ?? layout.map), this.bannerScene())');
    next = swap(next, '    this.drawStatus(surface, layout.status);\n',
      '    this.drawStatus(surface, layout.status);\n    (globalThis as { __t1193?: { draw(...a: unknown[]): void } }).__t1193?.draw(surface, layout, this.host.readers, this.host.registry);\n');
    return next;
  },
};

const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins: [hook] });
try {
  const screens = await server.ssrLoadModule('/test/mockups/t1193/screens.ts');
  const { encodePng } = await server.ssrLoadModule('/src/app/screenshot.ts');
  const { sheet } = await server.ssrLoadModule('/test/mockups/t1193/sheet.ts');
  mkdirSync(outDir, { recursive: true });
  const displays = [
    { key: 'ascii', display: 'glyphs', zoom: 1 },
    { key: 'gfx1', display: 'graphics', zoom: 1 },
    { key: 'gfx15', display: 'graphics', zoom: 1.5 },
  ];
  const options = (process.env.MOCKUP_OPTIONS ?? 'now,A,B,C,Clow').split(',');
  const shots = {};
  for (const d of displays) {
    for (const option of options) {
      const s = await screens.shot(option, { display: d.display, zoom: d.zoom, width: 1280, height: 800 });
      shots[`${option}-${d.key}`] = s;
      writeFileSync(`${outDir}/t1193-${option}-${d.key}.png`, encodePng(s.picture, deflateSync));
      console.log(`${option}-${d.key}: ${s.cols}x${s.rows} cells, ${s.picture.width}x${s.picture.height}`);
    }
  }
  const first = Object.values(shots)[0];
  console.log('stocks:', first.stocks.map((s) => `${s.word} ${s.n}${s.days === null ? '' : ` (${s.days}d)`} ${s.tone}`).join(', '));
  if (process.env.MOCKUP_LINES === '1') for (const [k, s] of Object.entries(shots)) console.log(`== ${k}\n${s.lines.join('\n')}`);
  writeFileSync(`${outDir}/t1193-sheet.png`, encodePng(sheet(shots), deflateSync));
} finally {
  await server.close();
}
