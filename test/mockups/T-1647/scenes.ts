/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647: the raids' mock-ups, NOT FOR MASTER: the scenes. */
import { C, cropPicture, hex, MOCK, Stage, TileFlag, TileKind, registry, type Picture } from './mock';
import { FarMap, MARK } from './map';
import { label } from '@ui/widgets';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { Raster } from '@render/sprites/raster';
import { Brush } from './draw';
import { regionPicture, WorldMapPicture } from '@render/world-map';
import { world } from './data';
import { byWant, onePage, tabbed } from './panel';
import { Odds, REF, SendScreen, side, StepScreen } from './send';
import * as T from './tale';
import { HOLDER, KIND_NAME, KINDS, mark } from './marks';
export type Out = (name: string, p: Picture) => void;
export const SCENES: Record<string, (out: Out) => Promise<void>> = {};
const D = `${(globalThis as any).__SAVES as string}/t-playtest-40-saves`;
export const SUMMER = `${D}/24-y4-su.deepholm`;
void C; void hex; void MOCK; void TileFlag; void TileKind; void registry;
SCENES['marks0'] = async (out) => {
  const s = await Stage.open(SUMMER, 'graphics', 2); s.shot();
  const atlas = s.game.mapPainter.spriteAtlas();
  const W = 11 * 40, H = 4 * 60; const rgb = new Uint8Array(W * H * 3).fill(110);
  const put = (r: any, x: number, y: number, f: number): void => { for (let yy = 0; yy < r.height * f; yy++) for (let xx = 0; xx < r.width * f; xx++) { const { c, a } = r.get(Math.floor(xx / f), Math.floor(yy / f)); if (a > 0) { const at = ((y + yy) * W + x + xx) * 3; rgb[at] = c >> 16; rgb[at + 1] = (c >> 8) & 255; rgb[at + 2] = c & 255; } } };
  KINDS.forEach((k, i) => { put(mark('A', k), i * 40, 4, 2); put(mark('B', k), i * 40, 44, 2); const h = HOLDER[k]; if (h) { const q = atlas.resolve(`creature:${h}`); const p = atlas.pixels(atlas.frame(q, 'idle', 0, 0)); console.log(h, p.width, p.height); put(p, i * 40, 90, 1); } });
  out('all', { width: W, height: H, rgb });
};

SCENES['map'] = async (out) => {
  for (const [mode, looks] of [['graphics', ['A', 'B', 'C']], ['glyphs', ['B']]] as const) for (const look of looks) {
    const s = await Stage.open(SUMMER, mode, 2);
    s.game.pushScreen(new FarMap(look, s.game)); out(`${look}-${mode}`, s.shot());
  }
};
export function panel(s: Stage, draw: unknown): void { MOCK.data['units'] = draw; MOCK.data['title'] = 'Our raids'; MOCK.data['icon'] = 'icon:raid/A/home'; }
/** The hall on a quiet day: nobody foreign on it, no log. */
export function quiet(s: Stage): void { for (const id of s.e.with(C.Hostile)) s.e.destroy(id); s.ui.log.lines.length = 0; s.hour(11); }
SCENES['panel'] = async (out) => {
  for (const mode of ['graphics', 'glyphs'] as const) {
    const s = await Stage.open(SUMMER, mode, 2); quiet(s); s.centre(70, 45, 27); s.key('u');
    for (const [n, d] of [['A1', tabbed(0)], ['A2', tabbed(1)], ['A3', tabbed(2)], ['B', onePage], ['C', byWant]] as const) { panel(s, d); out(`${n}-${mode}`, s.shot()); }
    MOCK.data = {};
  }
};
SCENES['who'] = async () => {
  const s = await Stage.open(SUMMER, 'glyphs', 2); const r = s.game.host.readers; const e = s.e;
  const kids = s.dwarves().filter((id) => e.get(id, C.Creature).child || e.get(id, C.Creature).adult === false).length; console.log('dwarves', s.dwarves().length, 'kids', kids, JSON.stringify(e.get(s.dwarves()[0] as number, C.Creature)));
  for (const q of r.of('16').squads()) { console.log(JSON.stringify(q).slice(0, 300)); for (const id of q.members) { const it = e.with(C.Item).filter((i: number) => e.get(i, C.Item).carriedBy === id || e.get(i, C.Item).wornBy === id || e.get(i, C.Item).equippedBy === id); console.log(id, e.get(id, C.Creature).name, it.map((i: number) => { const t = e.get(i, C.Item); return `${registry.table('materials').idOf(t.material)} ${registry.table('items').idOf(t.type)}`; }).join(', ')); } }
  const m = s.dwarves().filter((id) => !e.has(id, C.Soldier)).slice(0, 12); for (const id of m) console.log(id, e.get(id, C.Creature).name, JSON.stringify(e.get(id, C.Skills)).slice(0, 200));
  console.log(e.with(C.Creature).filter((i: number) => registry.table('creatures').idOf(e.get(i, C.Creature).species) === 'mule').length, 'mules');
};
SCENES['send'] = async (out) => {
  for (const mode of ['graphics', 'glyphs'] as const) {
    const s = await Stage.open(SUMMER, mode, 2); quiet(s); s.centre(70, 45, 27); s.key('u');
    panel(s, side({ run: 12 })); MOCK.data['title'] = 'Our raid on Cinder Hole'; MOCK.data['icon'] = 'icon:raid/A/cave'; out(`A-${mode}`, s.shot()); MOCK.data = {}; s.key('Esc');
    const show = (n: string, sc: any): void => { s.game.pushScreen(sc); out(`${n}-${mode}`, s.shot()); s.game.popScreen(); };
    show('B', new SendScreen(s.game, { run: 12 })); show('B5', new SendScreen(s.game, { run: 5 })); show('Bno', new SendScreen(s.game, { run: 12, refuse: REF }));
    show('C1', new StepScreen(s.game, 1, { run: 12 })); show('C2', new StepScreen(s.game, 2, { run: 12 })); show('odds', new Odds(s.game));
  }
};
SCENES['cave'] = async (out) => {
  for (const n of ['wakes', 'fight']) { const s = await Stage.open(SUMMER, 'graphics', 2); quiet(s); T.set(s, n); MOCK.data['bare'] = () => {}; s.centre(T.OX + 10, T.OY + 10, T.Z); out(n, s.shot()); }
};

SCENES['tale'] = async (out) => {
  const scene = async (n: string, mode: 'graphics' | 'glyphs', zoom: number, over: unknown, dx = 0, dy = 0): Promise<Picture> => { const s = await Stage.open(SUMMER, mode, zoom); quiet(s); T.set(s, n); MOCK.data['bare'] = over; s.centre(T.OX + 9 + dx, T.OY + 10 + dy, T.Z); s.shot(); s.shot(); const p = s.shot(); MOCK.data = {}; return p; };
  const none = (): void => {};
  out('A-graphics', await scene('fight', 'graphics', 2, T.viewA, 3, -1)); out('A-glyphs', await scene('fight', 'glyphs', 2, T.viewA, -7, 0));
  const big = await scene('fight', 'graphics', 2, none); const book = await scene('fight', 'graphics', 2, T.viewB);
  const w = T.HOLE.cols * 14, h = T.HOLE.rows * 14; T.paste(book, cropPicture(big, 500, 170, w, h), T.HOLE.col * 14, T.HOLE.row * 14); T.rim(book, T.HOLE.col * 14, T.HOLE.row * 14, w, h, 4, T.INK); out('B-graphics', book);
  const c = await scene('fight', 'graphics', 2, T.viewC, 1, 3); let k = 0;
  for (const [n] of T.LINES) { const q = await scene(n, 'graphics', 1, none); T.paste(c, cropPicture(q, ...(({ in: [980, 580], home: [930, 530], wakes: [832, 385] } as Record<string, [number, number]>)[n] ?? [800, 400]), T.THUMB.w, T.THUMB.h), T.THUMB.x(k), T.THUMB.y, k > 3 ? 0.45 : 1); T.rim(c, T.THUMB.x(k), T.THUMB.y, T.THUMB.w, T.THUMB.h, k === 3 ? 4 : 2, k === 3 ? 0xffd24a : 0x5a6270); k += 1; }
  out('C-graphics', c);
};

class Marks {
  readonly id = 'world_map' as const;
  constructor(readonly look: 'A' | 'B' | 'C', readonly game: any) {}
  key(): boolean { return true; }
  draw(s: any): void {
    s.mark({ kind: 'panel', rect: { col: 81, row: 0, cols: s.cols - 81, rows: s.rows }, title: '' });
    for (let r = 0; r < 30; r += 1) for (let c = 0; c < 81; c += 1) s.put(c, r, GLYPH_MAP_HOLE, s.theme.black, s.theme.black);
    KINDS.forEach((k, i) => { const col = 1 + (i % 5) * 16, row = 9 + Math.floor(i / 5) * 11; const w = KIND_NAME[k]; label(s, col + Math.floor((14 - w.length) / 2), row, w, { fg: s.theme.text, keys: false });
      const h = HOLDER[k]; if (this.look === 'C') { if (h === null) return void s.text(84, 3 + i * 2, '?', s.theme.text); const cr = registry.table('creatures').byId(h) as any; s.put(84, 3 + i * 2, s.glyphs.index('c'), s.color(cr.fg), s.theme.black); s.mark({ kind: 'icon', rect: { col: 84, row: 3 + i * 2, cols: 1, rows: 1 }, sprite: `creature:${h}` }); } else s.mark({ kind: 'icon', rect: { col: 84, row: 3 + i * 2, cols: 1, rows: 1 }, sprite: `icon:raid/${this.look}/${k}` });
    });
    KINDS.forEach((k, i) => label(s, 86, 3 + i * 2, KIND_NAME[k], { fg: s.theme.text, keys: false }));
  }
  paintPictures(target: any): void {
    const b = new Brush(target.ctx, this.game); b.box(0, 0, 81 * 14, 420, 0x0a0a0a); const pic = new WorldMapPicture(this.game.palette); const atlas = target.sprites(); const gr = ['mountain', 'cold_steppe', 'dark_forest', 'tundra', 'alpine', 'temperate_grassland', 'glacier', 'temperate_forest', 'taiga', 'temperate_hills'];
    KINDS.forEach((k, i) => { const X = (4 + (i % 5) * 16) * 14 + 8, Y = (2 + Math.floor(i / 5) * 11) * 14 + 1; const bio = gr[i] as string; const id = world.regions.findIndex((r: any) => r.biome === bio && !(r.site > 0)); const base = pic.regionRaster(atlas, regionPicture(world, id < 0 ? 0 : id) as never, 32, false);
      for (let y = 0; y < 3; y += 1) for (let x = 0; x < 3; x += 1) b.raster(base, X + x * 32, Y + y * 32);
      if (this.look !== 'C') { b.raster(mark(this.look, k), X + 32, Y + 32, 2); return; }
      const h = HOLDER[k]; if (h === null) { b.raster(mark('A', 'unknown'), X + 32, Y + 32, 2); return; }
      const q = atlas.pixels(atlas.frame(atlas.resolve(`creature:${h}`), 'idle', 0, 0)); const cr = registry.table('creatures').byId(h) as any; const tint = GREY.has(h) ? this.game.palette.color(cr.fg) : 0xffffff; const t = [(tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255];
      const small = q.width > 40 ? 2 : 1; const W = Math.floor(q.width / small), H = Math.floor(q.height / small); const r = new Raster(W, H);
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const { c, a } = q.get(x * small, y * small); if (a > 0) r.set(x, y, (Math.round((c >> 16) * t[0]!) << 16) | (Math.round(((c >> 8) & 255) * t[1]!) << 8) | Math.round((c & 255) * t[2]!)); }
      b.raster(r, X + 48 - Math.floor(W / 2), Y + 64 - H + 2);
    });
  }
}
const GREY = new Set(['cave_crawler', 'rime_wyrm']);
SCENES['marks'] = async (out) => { const s = await Stage.open(SUMMER, 'graphics', 2); for (const l of ['A', 'B', 'C'] as const) { s.game.pushScreen(new Marks(l, s.game)); out(l, cropPicture(s.shot(), 0, 14, 1400, 330)); s.game.popScreen(); } };
SCENES['markmap'] = async (out) => { const s = await Stage.open(SUMMER, 'graphics', 2); for (const l of ['A', 'B'] as const) { MARK.style = l; s.game.pushScreen(new FarMap('B', s.game)); out(l, cropPicture(s.shot(), 290, 280, 830, 380)); s.game.popScreen(); } MARK.style = 'A'; };
