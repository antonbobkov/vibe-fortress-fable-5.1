// `node test/mockups/t1169/run.mjs [outDir]`: the T-1169 mock-ups, one PNG per option and Interface
// size, and the sheet. The game draws every picture: `played-halls` loaded in graphics mode on a
// 1280 x 800 window at Interface size 1 and 1.5, its carpenter's workshop (five orders) open, then
// `[n]`, `↓` (Buckler), `Enter`. One Vite server per option; an option's server transforms
// src/ui/panels/orders.ts as it loads it, and that transform is the whole of the option:
//   A  `Enter` in Add order opened from a workshop goes back to the Workshop panel (as `Esc` does);
//      its Orders rows show "+N more" and then the newest orders, the new one lit.
//   B  `Enter` lands on the Orders list as now, the new order selected; in graphics mode each order
//      is a card like a recipe's: the output's picture two cells square, the row's words, the inputs' pictures.
//   C  A for the workshop's `Enter`, B for the Orders panel (`[o] its orders`, `o` from the map).
// Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const outDir = process.argv[2] ?? 'out/t1169-mockups-shots';

function server(plugins) {
  return createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
}

function swap(code, from, to) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in orders.ts: ${from}`);
  return code.replace(from, to);
}

/** `Enter` remembers the new order; A and C then go back to the workshop it was added at. */
function added(code, back) {
  return swap(code, '    ctx.notice?.(this.addedText(ctx, recipe, qty, p.workshopId));\n    p.open = false;\n    return cmd;', [
    '    ctx.notice?.(this.addedText(ctx, recipe, qty, p.workshopId));',
    '    const __back = p.fromWorkshop && ctx.readers.entities.has(p.workshopId, C.Workshop);',
    '    (globalThis as { __t1169New?: { workshopId: number; select: boolean } }).__t1169New = { workshopId: p.workshopId, select: true };',
    '    p.open = false;',
    `    if (${back ? '__back' : 'false'}) { p.fromWorkshop = false; ctx.openPanel('workshop'); }`,
    '    return cmd;',
  ].join('\n'));
}

/** A: the Workshop panel's Orders rows after `Enter`: "+N more", then the newest orders, the new one lit. */
function workshopTail(code) {
  let next = swap(code, '  const allFit = orderLines.reduce((n, o) => n + o.lines.length, 0) <= WORKSHOP_ORDER_ROWS;', [
    '  const __new = (globalThis as { __t1169New?: { workshopId: number } }).__t1169New;',
    '  if (__new !== undefined && __new.workshopId === id) {',
    '    const fits = orderLines.reduce((n, o) => n + o.lines.length, 0) <= WORKSHOP_ORDER_ROWS;',
    '    const room = fits ? WORKSHOP_ORDER_ROWS : WORKSHOP_ORDER_ROWS - 1;',
    '    const tail: typeof orderLines = [];',
    '    let used = 0;',
    '    for (let k = orderLines.length - 1; k >= 0; k -= 1) {',
    '      const o = orderLines[k] as (typeof orderLines)[number];',
    '      if (used + o.lines.length > room) break;',
    '      tail.unshift(o); used += o.lines.length;',
    '    }',
    '    let at = foot + 1;',
    '    if (!fits) { label(s, col, at, strings.get(\'ui.workshop.more_orders\', { n: orderLines.length - tail.length }), { fg: t.dim, width }); at += 1; }',
    '    tail.forEach((o, n) => {',
    '      o.lines.forEach((line, m) => label(s, col, at + m, line, { fg: statusColor(s, panel.status(ctx, o.row).kind), width, keys: false }));',
    '      const cells = { col, row: at, cols: width, rows: o.lines.length };',
    '      if (n === tail.length - 1) { s.invert(cells); if (graphics) s.mark({ kind: \'row\', rect: cells, selected: true, marked: false }); }',
    '      at += o.lines.length;',
    '    });',
    '  } else {',
    '  const allFit = orderLines.reduce((n, o) => n + o.lines.length, 0) <= WORKSHOP_ORDER_ROWS;',
  ].join('\n'));
  next = swap(next, '  const actions = foot + 1 + WORKSHOP_ORDER_ROWS;', '  }\n  const actions = foot + 1 + WORKSHOP_ORDER_ROWS;');
  return next;
}

/** B: the Orders list's rows as cards in graphics mode, and the new order selected after `Enter`. */
function orderCards(code) {
  let next = swap(code, '    // A row too long for the panel ("×1 Brew drink · waiting for plant (0)") wraps its status under itself.', [
    '    const __new = (globalThis as { __t1169New?: { workshopId: number; select: boolean } }).__t1169New;',
    '    if (__new !== undefined && __new.select) {',
    '      __new.select = false;',
    '      let last = -1;',
    '      rows.forEach((r, k) => { if (r.kind === \'live\' && r.entry.workshopId === __new.workshopId) last = k; });',
    '      if (last >= 0) panel.list.selected = last;',
    '    }',
    '    const __cards = new Map<number, (cols: number) => RecipeCard>();',
    '    if (gfx) grouped.forEach((g, k) => {',
    '      const order = orderOf[k];',
    '      if (order === undefined) return;',
    '      const recipe = reader.recipe(order.kind === \'live\' ? order.entry.order.recipe : order.done.recipeId);',
    '      if (recipe === undefined) return;',
    '      const status = panel.status(ctx, order);',
    '      const memo = new Map<number, RecipeCard>();',
    '      const make = (cols: number): RecipeCard => {',
    '        let c = memo.get(cols);',
    '        if (c === undefined) {',
    '          c = recipeCard(ctx, recipe, status.kind === \'in_progress\' || status.kind === \'queued\', keepCounts(panel.rowText(ctx, order)), status.long, cols);',
    '          memo.set(cols, c);',
    '        }',
    '        return c;',
    '      };',
    '      __cards.set(k, make);',
    '      grouped[k] = { ...g, lines: (cols) => make(cols).lines };',
    '    });',
    '    // A row too long for the panel ("×1 Brew drink · waiting for plant (0)") wraps its status under itself.',
  ].join('\n'));
  next = swap(next, [
    '        rowMark(s, cells, selected);',
    '        const order = orderOf[k];',
  ].join('\n'), [
    '        const __card = __cards.get(k)?.(cells.cols);',
    '        if (__card !== undefined) {',
    '          const tone = __card.makeable ? \'trade\' : panel.status(ctx, orderOf[k] as OrderRow).kind === \'stocked\' || panel.status(ctx, orderOf[k] as OrderRow).kind === \'done\' ? \'note\' : \'alert\';',
    '          if (selected) s.mark({ kind: \'row\', rect: cells, selected: true, marked: false });',
    '          else s.mark({ kind: \'card\', rect: cells, tone });',
    '          for (const icon of __card.icons) {',
    '            const side = icon.cells ?? 1;',
    '            if (icon.line < cells.rows) drawIcon(s, cells.col + icon.at, cells.row + icon.line, icon.icon, side, Math.min(side, cells.rows - icon.line));',
    '          }',
    '          s.tooltip(cells, __card.tooltip);',
    '          return;',
    '        }',
    '        rowMark(s, cells, selected);',
    '        const order = orderOf[k];',
  ].join('\n'));
  return next;
}

function option(name, edit) {
  return {
    name: `mockup-t1169-${name}`,
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').endsWith('src/ui/panels/orders.ts')) return null;
      return edit(code);
    },
  };
}

const OPTIONS = {
  now: [],
  A: [option('A', (c) => workshopTail(added(c, true)))],
  B: [option('B', (c) => orderCards(added(c, false)))],
  C: [option('C', (c) => orderCards(workshopTail(added(c, true))))],
};

/** The pictures each option's server draws: an id, the keys after the workshop opens. */
const SHOTS = {
  now: [['add-order', ['n', '↓']], ['enter', ['n', '↓', 'Enter']], ['its-orders', ['o']]],
  A: [['enter', ['n', '↓', 'Enter']]],
  B: [['enter', ['n', '↓', 'Enter']], ['its-orders', ['o']], ['all-orders', ['Esc', 'o']]],
  C: [['enter', ['n', '↓', 'Enter']], ['its-orders', ['o']]],
};

const ZOOMS = [1, 1.5];

mkdirSync(outDir, { recursive: true });
const shots = {};
let encode = null;
let sheetOf = null;
for (const [name, plugins] of Object.entries(OPTIONS)) {
  const s = await server(plugins);
  try {
    const m = await s.ssrLoadModule('/test/mockups/t1169/screens.ts');
    if (name === 'now') {
      const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
      encode = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 9 }));
      sheetOf = (await s.ssrLoadModule('/test/mockups/t1169/sheet.ts')).sheet;
    }
    for (const [id, keys] of SHOTS[name]) for (const zoom of ZOOMS) {
      const r = await m.open({ width: 1280, height: 800, zoom, keys });
      const file = `${outDir}/${name}-${id}-1280x800-s${zoom}.png`;
      writeFileSync(file, encode(r.picture));
      shots[`${name}-${id}-${zoom}`] = r;
      console.log(file, r.panel, `${r.workshop}: ${r.orders} orders`);
    }
  } finally { await s.close(); }
}
writeFileSync(`${outDir}/sheet.png`, encode(sheetOf(shots, ZOOMS)));
console.log('wrote', `${outDir}/sheet.png`);
