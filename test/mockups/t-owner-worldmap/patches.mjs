// World map size mock-ups (owner 2026-12-17, not for master): the options' source patches, applied as
// Vite loads the game's files and each switched at draw time by `globalThis.__wm` (screens.ts sets it
// per picture; every picture is a new game). Nothing here changes the game on disk.
//
//   frontZoom  the interface's cell size on every screen, whatever the Interface size setting:
//              'auto' (16 px cells at 1920 x 1080) or 0.75 (12 px cells)
//   stretchText  letters drawn over their cell below 16 px (the 8 px font at 1.5x in 12 px cells,
//              1.75x in 14 px; a pixel of air above and below; its pixels uneven), not at 1x in
//              the cell's middle
//   fill       the world map and New world's preview draw the whole world as tall as the screen
//              allows, each region floor(height / world size) px (14 px in a maximised browser
//              window, 16 px full screen), not one region a cell; the panel takes the rest
//   perCell    one region a cell, the whole world (needs cells of 14 px or less)
//   panelCols  the world map's panel at most this many columns, map and panel centred together
//   cellPx     the cell's device px under frontZoom (the mock-up knows it; the game would ask the atlas)

const G = '(globalThis as unknown as { __wm?: Record<string, any> }).__wm';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

// The interface's cell size apart from the Interface size setting.
function game(code) {
  const f = 'game.ts';
  return swap(code, `  private requestedZoom(widthPx: number, heightPx: number): number {
    const zoom = this.userSettings.zoom;`, `  private requestedZoom(widthPx: number, heightPx: number): number {
    const __f = ${G}?.frontZoom;
    if (__f !== undefined && this.display === 'graphics') return __f === 'auto' ? graphicsAutoZoom(widthPx, heightPx) : __f;
    const zoom = this.userSettings.zoom;`, f);
}

// A frame painted at its own px a region, offset in px: the target's context shifted.
const PAINT = `
function __wmPaint(comp: any, target: any, frame: any, f: { regionPx: number; ox: number; oy: number; clear: [number, number, number, number] }): void {
  const ctx = target.ctx;
  // The holes the world does not cover: black, not the last screen's pixels.
  ctx.fillStyle = '#000000';
  ctx.fillRect(...f.clear);
  const shifted = new Proxy(ctx, {
    get(t: any, p: string | symbol) {
      if (p === 'drawImage') return (img: any, ...a: number[]) => (a.length === 8 ? t.drawImage(img, a[0], a[1], a[2], a[3], (a[4] as number) + f.ox, (a[5] as number) + f.oy, a[6], a[7]) : t.drawImage(img, (a[0] as number) + f.ox, (a[1] as number) + f.oy, ...a.slice(2)));
      if (p === 'fillRect') return (x: number, y: number, w: number, h: number) => t.fillRect(x + f.ox, y + f.oy, w, h);
      const v = t[p];
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t: any, p: string | symbol, v: unknown) { t[p] = v; return true; },
  });
  comp.paintPicture({ ...target, ctx: shifted, cellPx: f.regionPx }, frame);
}
`;

function worldMap(code) {
  const f = 'world_map.ts';
  code = swap(code, `  draw(surface: Surface): void {
    this.last = surface;`, `  private __fill: { regionPx: number; ox: number; oy: number; clear: [number, number, number, number] } | null = null;

  private __drawFill(surface: Surface, wm: Record<string, any>): void {
    this.last = surface;
    const size = this.world.size;
    const cell = wm.cellPx as number;
    const regionPx = wm.perCell === true ? cell : Math.max(4, Math.floor((surface.rows * cell) / size));
    const mapCols = Math.ceil((size * regionPx) / cell);
    const rest = surface.cols - 1 - mapCols;
    const side = wm.panelCols !== undefined ? Math.min(wm.panelCols as number, rest) : rest;
    const ox = Math.max(0, Math.floor((rest - side) / 2));
    this.panelCols = side;
    this.mapCols = size;
    this.mapRows = size;
    this.camX = 0;
    this.camY = 0;
    const matches = this.matches();
    const animation = this.host.animation?.() ?? { animFrame: 0, reducedMotion: true };
    const holes = { col: ox, row: 0, cols: mapCols, rows: surface.rows };
    this.compositor.compose(surface.cells, holes, this.world, { camX: 0, camY: 0, cursor: this.cursor, animFrame: animation.animFrame, reducedMotion: animation.reducedMotion, ruined: (id) => this.ruined(id), holes: true });
    // The world centred down the map's height when it is shorter than the screen.
    const oy = Math.max(0, Math.floor((surface.rows * cell - size * regionPx) / 2));
    this.__fill = { regionPx, ox: ox * cell, oy, clear: [ox * cell, 0, mapCols * cell, surface.rows * cell] };
    this.picture = { ...this.pictureFrame({ col: 0, row: 0, cols: size, rows: size }, matches), cursorLit: animation.reducedMotion || (animation.animFrame & 1) === 0 };
    surface.hit(holes, () => {});
    const rule = surface.glyphs.index('│');
    for (let r = 0; r < surface.rows; r += 1) surface.put(ox + mapCols, r, rule, surface.theme.border, surface.theme.black);
    const panel = { col: ox + mapCols + 1, row: 0, cols: side, rows: surface.rows };
    surface.mark({ kind: 'panel', rect: { col: ox + mapCols, row: 0, cols: side + 1, rows: surface.rows + 1 } });
    if (this.mode === 'filter') this.drawFilter(surface, panel);
    else if (this.mode === 'legend') this.drawLegend(surface, panel);
    else this.drawRegion(surface, panel);
  }

  draw(surface: Surface): void {
    const __o = ${G};
    this.__fill = null;
    if (__o !== undefined && (__o.fill === true || __o.perCell === true) && surface.mode === 'graphics') {
      this.__drawFill(surface, __o);
      return;
    }
    this.last = surface;`, f);
  code = swap(code, `  paintPictures(target: WorldPictureTarget): void {
    if (this.picture !== null) this.compositor.paintPicture(target, this.picture);`, `  paintPictures(target: WorldPictureTarget): void {
    if (this.picture !== null && this.__fill !== null) return __wmPaint(this.compositor, target, this.picture, this.__fill);
    if (this.picture !== null) this.compositor.paintPicture(target, this.picture);`, f);
  return code + PAINT;
}

function worldGen(code) {
  const f = 'world_gen.ts';
  code = swap(code, `  private drawWide(surface: Surface): void {
    const s = this.strings;
    const box = Math.max(10, Math.min(surface.rows - 4, surface.cols - FRONT_SIDE_COLS - 6));`, `  private __fill: { regionPx: number; ox: number; oy: number; clear: [number, number, number, number] } | null = null;

  private drawWide(surface: Surface): void {
    const s = this.strings;
    const __o = ${G};
    this.__fill = null;
    const __on = __o !== undefined && (__o.fill === true || __o.perCell === true) && surface.mode === 'graphics' && this.world !== null;
    const __size = this.world?.size ?? 64;
    const __cell = (__o?.cellPx as number | undefined) ?? 16;
    const __rpx = !__on ? 0 : __o.perCell === true ? __cell : Math.floor(((surface.rows - 4) * __cell) / __size);
    const box = __on ? Math.ceil((__size * __rpx) / __cell) : Math.max(10, Math.min(surface.rows - 4, surface.cols - FRONT_SIDE_COLS - 6));`, f);
  code = swap(code, `    this.drawPreview(surface, ox + 1, oy, box, box);
    this.drawSetup(surface, side, oy + 1, Math.min(surface.cols - 1, side + FRONT_SIDE_COLS));`, `    this.drawPreview(surface, ox + 1, oy, box, box);
    if (__on && this.world !== null) {
      const w = this.world;
      this.__fill = { regionPx: __rpx, ox: (ox + 2) * __cell, oy: (oy + 1) * __cell + Math.floor((box * __cell - __size * __rpx) / 2), clear: [(ox + 2) * __cell, (oy + 1) * __cell, box * __cell, box * __cell] };
      this.picture = { world: w, rect: { col: 0, row: 0, cols: w.size, rows: w.size }, regionAt: (c, r) => r * w.size + c, cursor: null };
    }
    this.drawSetup(surface, side, oy + 1, Math.min(surface.cols - 1, side + FRONT_SIDE_COLS));`, f);
  code = swap(code, `  paintPictures(target: WorldPictureTarget): void {
    if (this.picture !== null) this.preview.paintPicture(target, this.picture);`, `  paintPictures(target: WorldPictureTarget): void {
    if (this.picture !== null && this.__fill !== null) return __wmPaint(this.preview, target, this.picture, this.__fill);
    if (this.picture !== null) this.preview.paintPicture(target, this.picture);`, f);
  return code + PAINT;
}

function atlas(code) {
  return swap(code, `    if (fillsCell(chars[g] ?? ' ')) {`, `    if (!fillsCell(chars[g] ?? ' ') && ${G}?.stretchText === true && cellPx < 16) {
      // A letter over the cell's width and all but a pixel above and below it, nearest design pixel.
      const hh = cellPx - 2;
      for (let y = 0; y < hh; y += 1) {
        const dy = Math.floor((y * design) / hh);
        for (let x = 0; x < cellPx; x += 1) {
          if (mask[dy * design + Math.floor((x * design) / cellPx)] === 1) on(left + x, y + 1);
        }
      }
      return;
    }
    if (fillsCell(chars[g] ?? ' ')) {`, 'atlas.ts');
}

// A 14 px level (0.875) besides the game's, for option B.
function constants(code) {
  return swap(code, 'export const ZOOM_LEVELS: readonly [0.75, 1, 1.5, 2] = [0.75, 1, 1.5, 2];', 'export const ZOOM_LEVELS = [0.75, 0.875, 1, 1.5, 2] as unknown as readonly [0.75, 1, 1.5, 2];', 'constants.ts');
}

// Below Interface size 1 the minimap keeps its size on screen too (more, smaller cells), as above it.
function minimap(code) {
  return swap(code, 'return scale > 1 ? Math.max(1, Math.round(GUI_MINIMAP_COLS / scale)) : GUI_MINIMAP_COLS;', 'return scale > 1 || (' + G + '?.frontZoom !== undefined && scale < 1) ? Math.max(1, Math.round(GUI_MINIMAP_COLS / scale)) : GUI_MINIMAP_COLS;', 'minimap.ts');
}

const plugin = (name, test, fn) => ({
  name,
  enforce: 'pre',
  transform(code, id) {
    return test(id.replace(/\\/g, '/')) ? { code: fn(code), map: null } : null;
  },
});

export const plugins = [
  plugin('wm-constants', (id) => id.endsWith('/src/core/constants.ts'), constants),
  plugin('wm-minimap', (id) => id.endsWith('/src/ui/graphical/minimap.ts'), minimap),
  plugin('wm-atlas', (id) => id.endsWith('/src/render/atlas.ts'), atlas),
  plugin('wm-game', (id) => id.endsWith('/src/app/game.ts'), game),
  plugin('wm-world-gen', (id) => id.endsWith('/src/ui/screens/world_gen.ts'), worldGen),
  plugin('wm-world-map', (id) => id.endsWith('/src/ui/screens/world_map.ts'), worldMap),
];
