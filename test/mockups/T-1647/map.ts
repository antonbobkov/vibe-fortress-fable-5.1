/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647, mock-up code, NOT FOR MASTER: the far map, three ways. */
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { regionPicture, WorldMapPicture } from '@render/world-map';
import { hash01, Raster } from '@render/sprites/raster';
import { label } from '@ui/widgets';
import { at, biomeAt, cost, HALL, inReach, isSea, PLACES, REACH, regionId, road, SIZE, world, type Place } from './data';
import { Brush, icon, keys, pick, rule, say, sign } from './draw';
import { KIND_GLYPH, mark, type Kind } from './marks';

export const MARK: { style: 'A' | 'B' } = { style: 'A' };
const signOf = (s: any, k: Kind, col: number, row: number): void => sign(s, `icon:raid/${MARK.style}/${k}`, KIND_GLYPH[k][0], KIND_GLYPH[k][1], col, row);
const title = (p: Place): string => (p.kind === 'unknown' ? `${p.name.charAt(0).toUpperCase()}${p.name.slice(1)}` : p.name);

/** All that is known of one place. */
export function about(s: any, col: number, row: number, cols: number, p: Place): number {
  icon(s, `icon:raid/${MARK.style}/${p.kind}`, col, row, 3, 3); const g = s.mode === 'graphics' ? 4 : 0;
  say(s, col + g, row, cols - g, title(p), 'key'); say(s, col + g, row + 1, cols - g, p.kind === 'unknown' ? 'only heard of' : `${p.what}, ${p.state}`, 'dim');
  say(s, col + g, row + 2, cols - g, p.days > REACH ? `${p.days} days ${p.way}: too far to walk` : `${p.days} days ${p.way}, home again in ${2 * p.days + 1}`, p.days > REACH ? 'alert' : 'value');
  row += 4;
  const line = (a: string, b: string, t: any = 'text'): void => { say(s, col, row, cols, a, 'dim'); row = say(s, col + 7, row, cols - 7, b, t); };
  line('There', p.who); line('Holds', p.holds, p.want === undefined ? 'text' : 'good');
  if (p.ours !== undefined) row = say(s, col + 7, row, cols - 7, p.ours, 'gold');
  if (p.note !== undefined) row = say(s, col, row, cols, p.note, 'dim');
  return row;
}
export function listOf(s: any, col: number, row: number, cols: number, sel: string): number {
  for (const p of PLACES) {
    if (p.name === sel && s.mode === 'graphics') pick(s, col - 1, row, cols + 1);
    signOf(s, p.kind, col, row);
    const far = p.days > REACH; const heard = p.kind === 'unknown';
    label(s, col + 2, row, title(p), { fg: far || heard ? s.theme.dim : s.theme.text, keys: false, width: cols - 13 });
    const r = far ? `${p.days} too far` : `${p.days} days ${p.way.padEnd(2)}`; label(s, col + cols - r.length, row, r, { fg: far ? s.theme.alert : s.theme.value, keys: false });
    if (p.name === sel && s.mode !== 'graphics') pick(s, col, row, cols);
    row += 1;
  }
  return row;
}

export class FarMap {
  readonly id = 'world_map' as const;
  constructor(readonly look: 'A' | 'B' | 'C', readonly game: any, readonly sel = 'Cinder Hole') {}
  key(): boolean { return true; }
  private cols = 0; private rows = 0;
  draw(s: any): void {
    const g = s.mode === 'graphics'; const t = s.theme;
    this.rows = s.rows; this.cols = this.look === 'A' ? SIZE : s.cols - (g ? 41 : 40);
    if (g) for (let r = 0; r < s.rows; r += 1) for (let c = 0; c < this.cols; c += 1) s.put(c, r, GLYPH_MAP_HOLE, t.black, t.black);
    else this.glyphs(s);
    const col = this.cols + (g ? 0 : 1); const cols = s.cols - col;
    if (g) s.mark({ kind: 'panel', rect: { col, row: 0, cols, rows: s.rows + 1 }, title: 'Far places' }); else for (let r = 0; r < s.rows; r += 1) s.put(this.cols, r, s.glyphs.index('│'), t.border, t.black);
    const wide = this.look === 'A'; const x = col + 2; const w = (wide ? 44 : cols - 4);
    label(s, col + 1, 0, 'Far places', { fg: t.key, keys: false });
    let row = about(s, x, 2, w, at(this.sel));
    row = rule(s, x, row + 1, w, 'All we have heard of'); row = listOf(s, x, row, w, this.sel);
    row = rule(s, x, row + 1, w);
    row = say(s, x, row, w, this.look === 'C' ? 'The red line is as far as our dwarves can walk: 12 days.' : 'Bright land is as far as our dwarves can walk: 12 days.', 'dim'); 
    const f = s.rows - 4;
    keys(s, x, f, [['Enter', 'send a party'], ['s', 'scouts']]); keys(s, x, f + 1, [['↑↓', 'next place'], ['Esc', 'back']]);
  }
  /** Glyph mode: a region is two cells by two. */
  private glyphs(s: any): void {
    const comp = this.game.worldMapCompositor; const n = 2; const cx = HALL.x - Math.floor(this.cols / n / 2), cy = HALL.y - Math.floor(this.rows / n / 2);
    const pal = this.game.palette;
    for (let r = 0; r < this.rows; r += 1) for (let c = 0; c < this.cols; c += 1) {
      const x = cx + Math.floor(c / n), y = cy + Math.floor(r / n); if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const cell = comp.regionCell(world, regionId(x, y)); s.put(c, r, cell.glyph, inReach(x, y) ? pal.dim(cell.fg, 1) : pal.dim(cell.fg, 3), s.theme.black);
    }
    const p = at(this.sel);
    for (const [x, y] of road(p).slice(1, -1)) { const c = (x - cx) * n, r = (y - cy) * n; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) s.put(c + a, r + b, s.glyphs.index('∙'), s.color('world_cursor'), s.theme.black); }
    const words = (q: { x: number; y: number; side: string }, name: string, sub: string, fg: number): void => {
      const c = (q.x - cx) * n, r = (q.y - cy) * n; const len = Math.max(name.length, sub.length);
      const put = (w: string, k: number, f: number): void => { const c0 = q.side === 'r' ? c + 3 : q.side === 'l' ? c - 1 - w.length : c + 1 - Math.floor(w.length / 2); const r0 = q.side === 'b' ? r + 2 + k : q.side === 't' ? r - 2 + k : r + k; s.text(c0, r0, w, f, s.theme.black); };
      void len; put(name, 0, fg); if (sub !== '') put(sub, 1, s.theme.value);
    };
    const mk = (x: number, y: number, k: Kind, on: boolean): void => { const c = (x - cx) * n, r = (y - cy) * n; const fg = s.color(KIND_GLYPH[k][1]); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) s.put(c + a, r + b, s.glyphs.index(KIND_GLYPH[k][0]), on ? s.theme.black : fg, on ? s.color('world_cursor') : s.theme.black); };
    for (const q of PLACES) { mk(q.x, q.y, q.kind, q === p); words(q, title(q), q.days > REACH ? 'too far' : `${q.days} days`, q === p ? s.theme.key : q.kind === 'unknown' ? s.theme.dim : s.theme.text); }
    mk(HALL.x, HALL.y, 'home', false); words({ ...HALL, side: 'r' }, 'Our hall', '', s.theme.key);
  }
  paintPictures(target: any): void {
    const b = new Brush(target.ctx, this.game); const w = this.cols * target.cellPx, h = this.rows * target.cellPx;
    if (this.look === 'A') this.old(b, target); else if (this.look === 'B') this.close(b, target, w, h); else this.drawn(b, w, h);
  }
  private label(b: Brush, q: { side: string }, px: number, py: number, u: number, name: string, sub: string, fg: number, subFg: number, rim: number): void {
    const go = (w: string, k: number, c: number): void => { if (w === '') return; const wide = b.width(w); const x = q.side === 'r' ? px + u + 5 : q.side === 'l' ? px - wide - 5 : px + Math.floor((u - wide) / 2); const y = q.side === 'b' ? py + u + 4 + k * 15 : q.side === 't' ? py - 34 + k * 15 : py + (sub === '' ? Math.floor((u - 14) / 2) : 1) + k * 15; if (rim !== 0) b.box(x - 3, y - 2, wide + 5, 17, rim, 0.86); b.text(w, x, y, c, rim); };
    go(name, 0, fg); if (sub !== '') go(sub, 1, subFg);
  }
  /** A: the embark map as it stands, the land out of reach dimmed, the marks a region wide. */
  private old(b: Brush, target: any): void {
    const cell = target.cellPx; const pal = this.game.palette; const p = at(this.sel);
    this.game.worldMapCompositor.paintPicture(target, { world, rect: { col: 0, row: 0, cols: this.cols, rows: this.rows }, regionAt: (c: number, r: number) => (c < SIZE && r < SIZE ? r * SIZE + c : -1), matches: (i: number) => inReach(i % SIZE, Math.floor(i / SIZE)), cursor: { col: p.x, row: p.y }, cursorLit: false });
    void pal;
    for (const [x, y] of road(p).slice(1, -1)) { b.box(x * cell + 4, y * cell + 4, 6, 6, 0); b.box(x * cell + 5, y * cell + 5, 4, 4, 0xffe070); }
    const small = (k: Kind, x: number, y: number): void => { const m = mark(MARK.style, k); b.raster(m, x * cell - 1, y * cell - 1); };
    for (const q of PLACES) small(q.kind, q.x, q.y); small('home', HALL.x, HALL.y);
  }
  /** B: close up, 32 px a region, the names on the map. */
  private close(b: Brush, target: any, w: number, h: number): void {
    const U = 32; const x0 = Math.round(HALL.x * U + U / 2 - w / 2), y0 = Math.round(HALL.y * U + U / 2 - h / 2) + 40; const pal = this.game.palette; const c = this.game.theme;
    const pic = new WorldMapPicture(pal); const atlas = target.sprites(); const p = at(this.sel);
    const near = (x: number, y: number): boolean => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => inReach(x + dx, y + dy)));
    for (let y = Math.floor(y0 / U); y * U < y0 + h; y += 1) for (let x = Math.floor(x0 / U); x * U < x0 + w; x += 1) {
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) { b.box(x * U - x0, y * U - y0, U, U, 0); continue; }
      const bright = inReach(x, y) || (isSea(x, y) && near(x, y));
      b.raster(pic.regionRaster(atlas, regionPicture(world, regionId(x, y)) as never, U, false), x * U - x0, y * U - y0, 1, bright ? (isSea(x, y) ? 0.8 : 1) : 0.42);
    }
    // The edge of reach, on the land.
    for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) if (inReach(x, y)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!inReach(x + dx, y + dy) && !isSea(x + dx, y + dy)) {
      const X = x * U - x0, Y = y * U - y0; const v = dx !== 0; const ex = X + (dx > 0 ? U - 1 : -1), ey = Y + (dy > 0 ? U - 1 : -1);
      if (v) { b.box(ex - 1, Y - 1, 4, U + 2, 0); b.box(ex, Y, 2, U, 0xc9963e); } else { b.box(X - 1, ey - 1, U + 2, 4, 0); b.box(X, ey, U, 2, 0xc9963e); }
    }
    this.path(b, road(p), U, x0, y0, 0xffe070, 0);
    for (const q of PLACES) if (q !== p) b.raster(mark(MARK.style, q.kind), q.x * U - x0, q.y * U - y0, 2);
    b.raster(mark(MARK.style, 'home'), HALL.x * U - x0, HALL.y * U - y0, 2);
    pic['cursorFrame' as never] as never;
    (pic as any).cursorFrame({ ctx: b.ctx, createCanvas: this.game.createCanvas }, p.x * U - x0, p.y * U - y0, U, false);
    b.raster(mark(MARK.style, p.kind), p.x * U - x0, p.y * U - y0, 2);
    for (const q of PLACES) this.label(b, q, q.x * U - x0, q.y * U - y0, q === p && q.side !== 'b' ? U : U, q === p && q.side === 'l' ? `${title(q)} ` : title(q), q.days > REACH ? 'too far' : q === p ? `${q.days} days ` : `${q.days} days`, q === p ? c.key : q.kind === 'unknown' ? 0xd8d4cc : 0xffffff, q.days > REACH ? c.alert : c.value, 0);
    this.label(b, { side: 'r' }, HALL.x * U - x0, HALL.y * U - y0, U, 'Our hall', '', c.key, 0, 0);
  }
  private path(b: Brush, r: [number, number][], U: number, x0: number, y0: number, c: number, rim: number): void {
    for (let k = 0; k + 1 < r.length; k += 1) { const [ax, ay] = r[k] as [number, number], [bx, by] = r[k + 1] as [number, number]; for (const f of [0, 0.5]) { if (k === 0 && f === 0) continue; const X = Math.round((ax + (bx - ax) * f + 0.5) * U) - x0, Y = Math.round((ay + (by - ay) * f + 0.5) * U) - y0; b.box(X - 4, Y - 4, 8, 8, rim); b.box(X - 2, Y - 2, 4, 4, c); } }
  }
  /** C: a map drawn by hand on parchment: only what the hall has heard of. */
  private drawn(b: Brush, w: number, h: number): void {
    const G = 2, R = 16, W = Math.ceil(w / G), H = Math.ceil(h / G); const r = new Raster(W, H); const INK = 0x4a3420, PALE = 0x8a6c48;
    const x0 = Math.round(HALL.x * R + 8 - W / 2), y0 = Math.round(HALL.y * R + 8 - H / 2) + 20;
    const soft = (k: number, x: number, y: number): number => { const a = Math.floor(x), d = Math.floor(y), u = x - a, v = y - d, e = u * u * (3 - 2 * u), f = v * v * (3 - 2 * v); return (hash01(k, a, d) * (1 - e) + hash01(k, a + 1, d) * e) * (1 - f) + (hash01(k, a, d + 1) * (1 - e) + hash01(k, a + 1, d + 1) * e) * f; };
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const n = hash01(5, x, y) * 0.45 + soft(6, x / 9, y / 9) * 0.35 + soft(7, x / 60, y / 60) * 0.7; const e = Math.min(x, y, W - 1 - x, H - 1 - y); const k = 0.9 + n * 0.1 - (e < 10 ? (10 - e) * 0.022 : 0); r.set(x, y, (Math.round(0xdc * k) << 16) | (Math.round(0xc4 * k) << 8) | Math.round(0x94 * k)); }
    const heard = (x: number, y: number): boolean => { const q = isSea(x, y) ? 99 : (cost[regionId(x, y)] as number); return q <= REACH + 4; };
    const nearH = (x: number, y: number, n: number): boolean => { for (let a = -n; a <= n; a += 1) for (let d = -n; d <= n; d += 1) if (heard(x + a, y + d)) return true; return false; };
    const ln = (ax: number, ay: number, bx: number, by: number, c: number): void => r.line(Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), c);
    for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) {
      const X = x * R - x0, Y = y * R - y0; if (X < -R || Y < -R || X > W || Y > H) continue; const q = (n: number): number => hash01(41, x, y, n);
      if (isSea(x, y)) { if (nearH(x, y, 1)) for (let k = 0; k < 2; k += 1) { const wx = X + 2 + Math.floor(q(k) * 7), wy = Y + 4 + k * 7; ln(wx, wy, wx + 2, wy - 1, 0x6a8aa0); ln(wx + 2, wy - 1, wx + 5, wy, 0x6a8aa0); } continue; }
      if (!heard(x, y)) continue; const c = inReach(x, y) ? INK : PALE; const bi = biomeAt(x, y);
      const j = Math.floor(q(9) * 4);
      if (bi === 'alpine' || bi === 'mountain') { ln(X + 1 + j, Y + 13, X + 6 + j, Y + 3, c); ln(X + 6 + j, Y + 3, X + 11 + j, Y + 13, c); ln(X + 7 + j, Y + 6, X + 8 + j, Y + 12, c); ln(X + 9 + j, Y + 9, X + 9 + j, Y + 12, c); if (q(3) > 0.5) { ln(X, Y + 13, X + 2, Y + 9, c); } } else if (/forest|taiga/.test(bi)) for (let k = 0; k < 2; k += 1) { const tx = X + 3 + k * 7 + Math.floor(q(k) * 3), ty = Y + 6 + Math.floor(q(k + 4) * 7); ln(tx, ty, tx, ty + 3, c); if (bi === 'taiga') { ln(tx - 2, ty + 1, tx, ty - 3, c); ln(tx + 2, ty + 1, tx, ty - 3, c); ln(tx - 2, ty + 1, tx + 2, ty + 1, c); } else { ln(tx - 1, ty - 3, tx + 1, ty - 3, c); ln(tx - 2, ty - 2, tx - 2, ty - 1, c); ln(tx + 2, ty - 2, tx + 2, ty - 1, c); ln(tx - 1, ty, tx + 1, ty, c); } }
      else if (bi === 'temperate_hills') { ln(X + 2, Y + 10, X + 5, Y + 6, c); ln(X + 5, Y + 6, X + 9, Y + 6, c); ln(X + 9, Y + 6, X + 12, Y + 10, c); } else if (bi === 'wetland') for (let k = 0; k < 3; k += 1) { const tx = X + 2 + k * 5, ty = Y + 5 + Math.floor(q(k) * 6); ln(tx, ty, tx, ty + 3, 0x4a6a70); ln(tx - 1, ty + 4, tx + 2, ty + 4, 0x4a6a70); } else if (q(1) > 0.35) { const tx = X + 3 + Math.floor(q(2) * 9), ty = Y + 5 + Math.floor(q(3) * 8); r.set(tx - 1, ty - 1, c); r.set(tx, ty, c); r.set(tx + 1, ty - 1, c); }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (isSea(x + dx, y + dy)) { const wob = (n: number): number => Math.round(q(20 + n + dx * 3 + dy * 7) * 2 - 1); const px = dx > 0 ? X + R : X, py = dy > 0 ? Y + R : Y; for (const o of [0, 1]) { if (dx !== 0) { ln(px + o * -dx, Y, px + wob(1) + o * -dx, Y + 8, INK); ln(px + wob(1) + o * -dx, Y + 8, px + o * -dx, Y + R, INK); } else { ln(X, py + o * -dy, X + 8, py + wob(2) + o * -dy, INK); ln(X + 8, py + wob(2) + o * -dy, X + R, py + o * -dy, INK); } } }
      if (inReach(x, y)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!inReach(x + dx, y + dy) && !isSea(x + dx, y + dy)) for (let k = 0; k < R; k += 1) if (k % 6 < 4) { const px = dx !== 0 ? X + (dx > 0 ? R : 0) : X + k, py = dy !== 0 ? Y + (dy > 0 ? R : 0) : Y + k; r.set(px, py, 0xa8281e); r.set(px + (dx !== 0 ? 1 : 0), py + (dy !== 0 ? 1 : 0), 0xa8281e); }
    }
    b.raster(r, 0, 0, G);
    const U = R * G, ox = x0 * G, oy = y0 * G; const p = at(this.sel); const PAP = 0xdcc494;
    this.path(b, road(p), U, ox, oy, 0xa8281e, PAP);
    for (const q of [...PLACES.map((z) => ({ x: z.x, y: z.y, kind: z.kind })), { ...HALL, kind: 'home' as Kind }]) { b.box(q.x * U - ox + 1, q.y * U - oy + 1, 30, 30, PAP); b.raster(mark(MARK.style, q.kind), q.x * U - ox, q.y * U - oy, 2); }
    b.frame(p.x * U - ox - 5, p.y * U - oy - 5, U + 10, U + 10, 3, 0xa8281e);
    for (const q of PLACES) this.label(b, q, q.x * U - ox, q.y * U - oy, U, q === p ? `${title(q)} ` : title(q), q.days > REACH ? 'too far' : q === p ? `${q.days} days ` : `${q.days} days`, q === p ? 0xa8281e : q.kind === 'unknown' ? 0x7a6040 : 0x2a1c10, q.days > REACH ? 0xa8281e : 0x6a4c2c, PAP);
    this.label(b, { side: 'r' }, HALL.x * U - ox, HALL.y * U - oy, U, 'Our hall', '', 0x2a1c10, 0, PAP);
  }
}
