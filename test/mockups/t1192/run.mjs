// `node test/mockups/t1192/run.mjs [outDir]`: the T-1192 mock-ups (the farm plot panel marks the
// crops that cannot grow there), one PNG per option and display, and the contact sheet. The game
// draws every picture: `played-halls` loaded on a 1280 x 800 window, in glyph mode and in graphics
// mode at Interface size 1 and 1.5, a surface farm plot's panel open with this season's crop list
// open. One Vite server; its transforms hand the open list's options to the option (`overlay.ts`),
// teach the dropdown a dim option, a rule and a mark, and draw C's hover line.
// Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const outDir = process.argv[2] ?? 'out/t1192-mockups-shots';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in ${file}: ${from}`);
  return code.replace(from, to);
}

const hook = {
  name: 't1192-hook',
  enforce: 'pre',
  transform(code, id) {
    const file = id.replace(/\\/g, '/');
    if (file.endsWith('src/ui/panels/zones.ts')) {
      return swap(code, '  const options = tool.farmOptions(ctx);\n  const highlighted = tool.farmRow(ctx);\n',
        '  const highlighted = tool.farmRow(ctx);\n  const __hook = (globalThis as { __t1192?: { options(o: DropdownOption[], ...a: unknown[]): DropdownOption[] } }).__t1192;\n' +
        '  const options = __hook === undefined ? tool.farmOptions(ctx) : __hook.options(tool.farmOptions(ctx), ctx, zone, highlighted, tool.farmMenus[highlighted]);\n', file);
    }
    if (file.endsWith('src/ui/widgets/dropdown.ts')) {
      return swap(code, '    const n = label(s, col, r, `${mark}${option.label}`, { bg: t.panelBg, width: listWidth });\n',
        '    const __o = option as { dim?: boolean; rule?: boolean; mark?: string };\n' +
        '    if (__o.rule === true) { label(s, col, r, `── ${option.label} `.padEnd(listWidth, \'─\'), { fg: t.border, bg: t.panelBg, width: listWidth, keys: false }); return; }\n' +
        '    let n = label(s, col, r, `${mark}${option.label}`, { bg: t.panelBg, width: listWidth, ...(__o.dim === true ? { fg: t.dim } : {}) });\n' +
        '    if (__o.mark !== undefined) n += label(s, col + n, r, ` ${__o.mark}`, { fg: t.bad, bg: t.panelBg, width: Math.max(1, listWidth - n), keys: false });\n', file);
    }
    if (file.endsWith('src/ui/screens/fortress.ts')) {
      return swap(code, '    this.drawStatus(surface, layout.status);\n',
        '    this.drawStatus(surface, layout.status);\n    (globalThis as { __t1192?: { after(s: Surface): void } }).__t1192?.after(surface);\n', file);
    }
    return null;
  },
};

const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins: [hook] });
try {
  const screens = await server.ssrLoadModule('/test/mockups/t1192/screens.ts');
  const { encodePng } = await server.ssrLoadModule('/src/app/screenshot.ts');
  const { sheet } = await server.ssrLoadModule('/test/mockups/t1192/sheet.ts');
  mkdirSync(outDir, { recursive: true });
  const displays = [
    { key: 'ascii', display: 'glyphs', zoom: 1 },
    { key: 'gfx1', display: 'graphics', zoom: 1 },
    { key: 'gfx15', display: 'graphics', zoom: 1.5 },
  ];
  const options = (process.env.MOCKUP_OPTIONS ?? 'now,A,B,C').split(',');
  const shots = {};
  for (const d of displays) {
    for (const option of options) {
      const s = await screens.shot(option, { display: d.display, zoom: d.zoom, width: 1280, height: 800 });
      shots[`${option}-${d.key}`] = s;
      writeFileSync(`${outDir}/t1192-${option}-${d.key}.png`, encodePng(s.picture, deflateSync));
      console.log(`${option}-${d.key}: ${s.cols}x${s.rows} cells, sidebar ${JSON.stringify(s.sidebar)}, ${s.plot}`);
    }
  }
  if (process.env.MOCKUP_LINES === '1') for (const [k, s] of Object.entries(shots)) console.log(`== ${k}\n${s.lines.join('\n')}`);
  writeFileSync(`${outDir}/t1192-sheet.png`, encodePng(sheet(shots), deflateSync));
} finally {
  await server.close();
}
