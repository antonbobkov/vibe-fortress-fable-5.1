// T-1302, T-1303, T-1307 look mock-ups (not for master): the options' source patches, applied as Vite
// loads the game's files and each switched at draw time by `globalThis.__l4` (screens.ts sets it per
// picture; every picture is a new game). Nothing here changes the game on disk.
//
// T-1302 glyph strip  edge 'A'  the map centred in a view wider than it (camX negative, the void split
//                               west and east)
//                     edge 'B'  a rule: the first column beyond the map's east edge drawn as a
//                               `│` in the panel border's colour, the rest black
//                     edge 'C'  a hatch: every cell beyond the map's east edge a dim `░`
//                     edge 'D'  B and C: the rule, and the hatch beyond it
// T-1303 caps         caps 'A'  while a panel lies over the map, the stocks cap ends a cell left of
//                               the panel's close cap (the two side by side, a cell apart)
//                     caps 'B'  while a panel lies over the map, the stocks cap stands left of the
//                               panel's left edge
// T-1307 bandage      bandage 'A'  a rolled bandage: a short pale roll lying on its side, its loose
//                                  end unrolled flat beside it
//                     bandage 'B'  a folded strip: two flat layers of linen, a fold line and a
//                                  pale edge

const G = '(globalThis as unknown as { __l4?: Record<string, any> }).__l4';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`look mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

function compositor(code) {
  const f = 'compositor.ts';
  let c = swap(code, `        if (!map.inBounds(x, y, ui.z)) {
          cells.set(rect.col + col, rect.row + row, GLYPH_NONE, this.black, this.black);
          continue;
        }`, `        if (!map.inBounds(x, y, ui.z)) {
          cells.set(rect.col + col, rect.row + row, GLYPH_NONE, this.black, this.black);
          const __e = ${G}?.edge;
          if (y >= 0 && (x >= map.w || x < 0)) {
            const rule = x === map.w || x === -1;
            if (__e === 'B' && rule) cells.set(rect.col + col, rect.row + row, this.glyphOf('│'), this.palette.color('panel_border'), this.black);
            if (__e === 'C') cells.set(rect.col + col, rect.row + row, this.glyphOf('░'), 0x1c2228, this.black);
            if (__e === 'D') cells.set(rect.col + col, rect.row + row, this.glyphOf(rule ? '│' : '░'), rule ? this.palette.color('panel_border') : 0x1c2228, this.black);
          }
          continue;
        }`, f);
  return c;
}

function glyphView(code) {
  const f = 'map-view-glyph.ts';
  return swap(code, `  const lo = 0 - before;
  return`, `  const lo = 0 - before;
  if (${G}?.edge === 'A' && before === 0 && extent < size) return -Math.floor((size - extent) / 2);
  return`, f);
}

function fortress(code) {
  const f = 'fortress.ts';
  return swap(code, `drawStockBar(surface, layout.map, stockEntries(`, `(globalThis as unknown as { __l4over?: unknown }).__l4over = layout.over === true ? layout.sidebar : null;
    drawStockBar(surface, layout.map, stockEntries(`, f);
}

function stockBar(code) {
  const f = 'stock-bar.ts';
  let c = swap(code, `  const room = bar.cols - 1 - keyCols - 2;`, `  const __over = (globalThis as unknown as { __l4over?: Rect | null }).__l4over ?? null;
  const __caps = ${G}?.caps;
  const __keyAt = __over === null || graphics === false ? bar.col + bar.cols - 1 - keyCols
    : __caps === 'A' ? __over.col + __over.cols - keyCols - 1 - 1 - keyCols
    : __caps === 'B' ? __over.col - 1 - keyCols
    : bar.col + bar.cols - 1 - keyCols;
  const room = __keyAt - bar.col - 2;`, f);
  c = swap(c, `  label(s, bar.col + bar.cols - 1 - keyCols, bar.row, key, { bg: t.panelBg });`, `  label(s, __keyAt, bar.row, key, { bg: t.panelBg });`, f);
  return c;
}

function goods(code) {
  const f = 'items-goods.ts';
  let c = swap(code, `  bandage: {
    head: 6,
    scale: 1.3,
    draw: (k) => {`, `  bandage: {
    head: 6,
    scale: 1.3,
    get shine() { return ${G}?.bandage === 'B' ? (true as const) : undefined; },
    draw: (k) => {
      if (${G}?.bandage === 'A' || ${G}?.bandage === 'B') { __bandage(k, ${G}?.bandage); return; }`, f);
  c += `
// ---------- look mock-up: bandages ----------
function __bandage(k: Pen, mode: 'A' | 'B'): void {
  if (mode === 'A') {
    // A fat roll lying on its side, its end toward the viewer showing the turns of linen as pale rings
    // round a small core, and its loose end a thin ribbon unrolled off its side in a wave.
    const q = k.at(-0.05, -0.02, 0, 45);
    q.add(pRod(-0.06, 0.06, 0, 0.085, 0.085), (p, n) => {
      if (Math.abs(n.x) < 0.7) return n.z > 0.3 ? W : L;
      const r = len2(p.y, p.z - 0.085);
      return r < 0.018 ? M : Math.abs(r - 0.05) < 0.007 ? L : W;
    });
    k.part().add(pSlab([[0.0, 0.02], [0.08, 0.05], [0.16, 0.03], [0.24, 0.07], [0.26, 0.12], [0.17, 0.09], [0.09, 0.11], [0.0, 0.08]], 0, 0.012), (_p, n) => (n.z > 0.7 ? W : L));
    return;
  }
  // Folded: a ribbon of linen folded back and forth in three layers, each a little short of the one under it.
  k.add(pBox(0, 0, 0, 0.32, 0.15, 0.024, 0.01), (_p, n) => (n.z > 0.9 ? L : W));
  // The folds' edges pale (the linen's lit rim), the faces a step darker, so the layers stand apart.
  k.at(-0.03, 0, 0.024).part().add(pBox(0, 0, 0, 0.27, 0.15, 0.024, 0.01), (_p, n) => (n.z > 0.9 ? L : W));
  k.at(-0.06, 0, 0.048).part().add(pBox(0, 0, 0, 0.21, 0.15, 0.024, 0.01), (_p, n) => (n.z > 0.9 ? L : W));
}
`;
  return c;
}

const plugin = (name, test, fn) => ({
  name,
  enforce: 'pre',
  transform(code, id) {
    return test(id.replace(/\\/g, '/')) ? { code: fn(code), map: null } : null;
  },
});

export const plugins = [
  plugin('l4-compositor', (id) => id.endsWith('/src/render/compositor.ts'), compositor),
  plugin('l4-glyph-view', (id) => id.endsWith('/src/render/map-view-glyph.ts'), glyphView),
  plugin('l4-fortress', (id) => id.endsWith('/src/ui/screens/fortress.ts'), fortress),
  plugin('l4-stock-bar', (id) => id.endsWith('/src/ui/stock-bar.ts'), stockBar),
  plugin('l4-goods', (id) => id.endsWith('/src/render/sprites/art/items-goods.ts'), goods),
];
