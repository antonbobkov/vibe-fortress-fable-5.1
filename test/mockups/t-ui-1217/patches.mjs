// T-1325 and T-1328 look mock-ups (not for master): the options' source patches, applied as Vite loads
// the game's files and each switched at draw time by `globalThis.__u17` (screens.ts sets it per
// picture; every picture is a new game). Nothing here changes the game on disk.
//
// T-1325 lower ground   below 'A'  every tile below the view's level drawn a quarter lighting step
//                                  darker for each level down (0.86, 0.74, 0.64, ...; at most 1 step)
//                       below 'B'  A, and a pale rim along the lip where the ground of the view's
//                                  level drops to the level below (the top edge of its side faces)
//                       below 'C'  text only: the hover line over open space with ground below says
//                                  how far down it is and which key goes there
// T-1328 front screens  front 'A'  New world: the setup, its preview grown to the screen's height,
//                                  centred on the screen. World map: map and panel centred together
//                                  (the gap split into two margins)
//                       front 'B'  New world: the preview fills the left of the screen at its full
//                                  height, the setup in a column on its right. World map: the panel
//                                  widens into the gap, so its lines wrap less
// Both: the seed's hint drops its second "[g] Generate".

const G = '(globalThis as unknown as { __u17?: Record<string, any> }).__u17';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

function renderer(code) {
  const f = 'renderer.ts';
  return swap(code, `  private lit(tile: Mutable<LayerTile>): LayerTile {`, `  private lit(tile: Mutable<LayerTile>): LayerTile {
    const __t = this.__lit0(tile) as Mutable<LayerTile>;
    const __o = ${G}?.below;
    if ((__o === 'A' || __o === 'B') && tile.z < this.ctx.viewZ) {
      const d = Math.min(4, this.ctx.viewZ - tile.z) * 0.25;
      __t.steps += d;
      if (__t.cutSteps !== undefined) __t.cutSteps += d;
    }
    return __t;
  }

  private __lit0(tile: Mutable<LayerTile>): LayerTile {`, f);
}

function terrain(code) {
  const f = 'terrain.ts';
  let c = swap(code, `  terrain(ctx, tile, t);
  // A web is strung`, `  terrain(ctx, tile, t);
  if (${G}?.below === 'B') __rim(ctx, tile, t.kind);
  // A web is strung`, f);
  c += `
// ---------- look mock-up: the lip where the ground drops a level ----------
function __rim(ctx: LayerContext, tile: LayerTile, kind: TileKind): void {
  if (kind !== TileKind.Floor && kind !== TileKind.Tree && kind !== TileKind.Sapling && kind !== TileKind.Shrub && kind !== TileKind.Boulder) return;
  if (tile.z < 1) return;
  const map = ctx.readers.map;
  const sides: [number, number, number][] = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const { du, dv } = viewDelta(dx, dy, ctx.turn);
    if (du + dv !== 1) continue;
    const x = tile.x + dx;
    const y = tile.y + dy;
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
    const n = map.index(x, y, tile.z);
    const under = map.index(x, y, tile.z - 1);
    if (map.kindAt(n) !== TileKind.Open) continue;
    const k = map.kindAt(under);
    if (k === TileKind.Wall || k === TileKind.Fortification) continue;
    sides.push([du, dv, 0]);
  }
  if (sides.length === 0) return;
  const rim = ctx.palette.dim(0xe4eeb0, tile.steps);
  ctx.flat(true);
  for (const [du] of sides) {
    // +u: the diamond's lower right edge; +v: its lower left, a pixel inside.
    if (du === 1) ctx.push({ kind: 'line', x0: tile.sx, y0: tile.sy + 11, x1: tile.sx + 15, y1: tile.sy, color: rim, alpha: 0.9, dash: 0 });
    else ctx.push({ kind: 'line', x0: tile.sx - 15, y0: tile.sy, x1: tile.sx, y1: tile.sy + 11, color: rim, alpha: 0.9, dash: 0 });
  }
  ctx.flat(false);
}
`;
  return c;
}

function fortress(code) {
  const f = 'fortress.ts';
  return swap(code, `    const summary = tileContents(this.host.readers, this.host.registry, this.strings, tile);
    const below = this.hoverBelow();`, `    const summary0 = tileContents(this.host.readers, this.host.registry, this.strings, tile);
    let summary = summary0;
    if (${G}?.below === 'C' && summary0 === 'Open space') {
      const map = this.host.readers.map;
      const p = map.unpack(tile);
      for (let z = p.z - 1; z >= Math.max(0, p.z - 8); z -= 1) {
        const i = map.index(p.x, p.y, z);
        if (map.kindAt(i) === 0) continue;
        summary = \`Open space · ground \${p.z - z === 1 ? '1 level' : \`\${p.z - z} levels\`} down, on z\${z}: [<] goes down\`;
        break;
      }
    }
    const below = this.hoverBelow();`, f);
}

function worldGen(code) {
  const f = 'world_gen.ts';
  let c = swap(code, `  draw(surface: Surface): void {
    this.last = surface;`, `  draw(surface: Surface): void {
    const __f = ${G}?.front;
    if (__f === 'A' || __f === 'B') { this.__draw(surface, __f); return; }
    this.last = surface;`, f);
  c = swap(c, `  /** Graphics mode: the preview's regions, as pictures, in its holes. */
  paintPictures(`, `  private __draw(surface: Surface, opt: 'A' | 'B'): void {
    this.last = surface;
    const s = this.strings;
    const t = surface.theme;
    const sideCols = opt === 'A' ? 48 : 52;
    let box: number;
    let ox: number;
    let oy: number;
    let fx: number;
    let fy: number;
    let sx: number;
    let sy: number;
    if (opt === 'A') {
      box = Math.max(10, Math.min(surface.rows - 12, surface.cols - sideCols - 6));
      const w = box + 2 + 3 + sideCols;
      const h = 4 + box + 2 + 1;
      ox = Math.max(0, Math.floor((surface.cols - w) / 2));
      oy = Math.max(0, Math.floor((surface.rows - h) / 2));
      fx = ox + 1; fy = oy;
      sx = ox + box + 5; sy = oy + 5;
    } else {
      box = Math.max(10, Math.min(surface.rows - 4, surface.cols - sideCols - 6));
      const w = box + 2 + 4 + sideCols;
      ox = Math.max(0, Math.floor((surface.cols - w) / 2));
      oy = Math.max(0, Math.floor((surface.rows - box - 2) / 2));
      fx = ox + box + 6; fy = oy + 1;
      sx = fx; sy = oy + 8;
    }
    label(surface, fx, fy, s.get('ui.worldgen.title'), { fg: t.key });
    label(surface, fx, fy + 1, s.get('ui.worldgen.seed'));
    textField(surface, fx + 6, fy + 1, 20, this.seed, () => this.setFocus('seed'));
    button(surface, fx + 31, fy + 1, 'r', s.get('ui.worldgen.random'), () => this.randomize());
    label(surface, fx, fy + 2, s.get('ui.worldgen.size'));
    let c = fx + 6;
    WORLD_SIZES.forEach((opt2, index) => {
      const mark = index === this.sizeIndex ? '(•)' : '( )';
      const n = label(surface, c, fy + 2, \`\${mark} \${s.get(\`ui.worldgen.size.\${opt2.id}\`)} \${opt2.size}\`);
      c += n + 3;
    });
    if (this.focus === 'size') surface.invert({ col: fx, row: fy + 2, cols: 4, rows: 1 });
    const gc = button(surface, fx, fy + 3, 'g', s.get('ui.worldgen.generate'), () => this.generate(), { focused: this.focus === 'generate' });
    if (this.focus === 'seed') label(surface, fx + gc + 3, fy + 3, '[Enter] done', { fg: t.dim });
    const bx = opt === 'A' ? ox + 1 : ox + 1;
    const by = opt === 'A' ? oy + 4 : oy;
    (this as unknown as { box(s: Surface, c: number, r: number, w: number, h: number): void }).box(surface, bx, by, box + 2, box + 2);
    const world = this.world;
    const sample = (q: number, r: number): number => {
      if (world === null) return -1;
      return Math.floor((r * world.size) / box) * world.size + Math.floor((q * world.size) / box);
    };
    const graphics = surface.mode === 'graphics' && world !== null;
    if (world !== null) {
      for (let r = 0; r < box; r += 1) {
        for (let q = 0; q < box; q += 1) {
          if (graphics) surface.put(bx + 1 + q, by + 1 + r, GLYPH_MAP_HOLE, t.black, t.black);
          else surface.cells.setCell(bx + 1 + q, by + 1 + r, this.preview.regionCell(world, sample(q, r)));
        }
      }
    }
    (this as unknown as { picture: unknown }).picture = graphics && world !== null ? { world, rect: { col: bx + 1, row: by + 1, cols: box, rows: box }, regionAt: sample, cursor: null } : null;
    if (this.stage.length > 0) {
      const caption = s.get('ui.worldgen.stage', { stage: this.stage });
      const n = label(surface, sx, sy, caption);
      bar(surface, sx + n + 1, sy, this.stagePct, 100, 10);
      label(surface, sx + n + 12, sy, \`\${this.stagePct}%\`);
    }
    if (world !== null) {
      const st = worldStats(world);
      label(surface, sx, sy + 2, \`\${s.get('ui.worldgen.land', { pct: st.landPct })}   \${s.get('ui.worldgen.mountains', { pct: st.mountainPct })}\`);
      label(surface, sx, sy + 3, \`\${s.get('ui.worldgen.rivers', { n: st.rivers })}    \${s.get('ui.worldgen.volcanoes', { n: st.volcanoes })}\`);
    }
    if (opt === 'A') {
      const foot = by + box + 2;
      button(surface, fx, foot, 'Enter', s.get('ui.worldgen.continue'), () => this.continue(), { enabled: world !== null });
      button(surface, fx + 35, foot, 'Esc', s.get('ui.worldgen.back'), () => this.host.back());
    } else {
      button(surface, sx, sy + 6, 'Enter', s.get('ui.worldgen.continue'), () => this.continue(), { enabled: world !== null });
      button(surface, sx, sy + 8, 'Esc', s.get('ui.worldgen.back'), () => this.host.back());
    }
  }

  /** Graphics mode: the preview's regions, as pictures, in its holes. */
  paintPictures(`, f);
  return c;
}

function worldMap(code) {
  const f = 'world_map.ts';
  let c = swap(code, `    const side = Math.min(SIDEBAR_COLS, Math.max(0, surface.cols - 20));
    this.panelCols = side;
    this.mapCols = surface.cols - side - 1;`, `    let side = Math.min(SIDEBAR_COLS, Math.max(0, surface.cols - 20));
    const __f = ${G}?.front;
    let __ox = 0;
    let __cols = surface.cols - side - 1;
    if ((__f === 'A' || __f === 'B') && __cols > this.world.size) {
      if (__f === 'A') { __ox = Math.floor((__cols - this.world.size) / 2); __cols = this.world.size; }
      else { __cols = this.world.size; side = surface.cols - __cols - 1; }
    }
    this.panelCols = side;
    this.mapCols = __cols;`, f);
  c = swap(c, `    const mapRect = { col: 0, row: 0, cols: this.mapCols, rows: this.mapRows };`, `    const mapRect = { col: __ox, row: 0, cols: this.mapCols, rows: this.mapRows };`, f);
  c = swap(c, `    for (let r = 0; r < surface.rows; r += 1) surface.put(this.mapCols, r, rule, surface.theme.border, surface.theme.black);
    const panel = { col: this.mapCols + 1, row: 0, cols: side, rows: surface.rows };`, `    for (let r = 0; r < surface.rows; r += 1) surface.put(__ox + this.mapCols, r, rule, surface.theme.border, surface.theme.black);
    const panel = { col: __ox + this.mapCols + 1, row: 0, cols: side, rows: surface.rows };`, f);
  c = swap(c, `    if (graphics) surface.mark({ kind: 'panel', rect: { col: this.mapCols, row: 0, cols: side + 1, rows: surface.rows + 1 } });`, `    if (graphics) surface.mark({ kind: 'panel', rect: { col: __ox + this.mapCols, row: 0, cols: side + 1, rows: surface.rows + 1 } });`, f);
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
  plugin('u17-renderer', (id) => id.endsWith('/src/render/iso/renderer.ts'), renderer),
  plugin('u17-terrain', (id) => id.endsWith('/src/render/iso/layers/terrain.ts'), terrain),
  plugin('u17-fortress', (id) => id.endsWith('/src/ui/screens/fortress.ts'), fortress),
  plugin('u17-world-gen', (id) => id.endsWith('/src/ui/screens/world_gen.ts'), worldGen),
  plugin('u17-world-map', (id) => id.endsWith('/src/ui/screens/world_map.ts'), worldMap),
];
