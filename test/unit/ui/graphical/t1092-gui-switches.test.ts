/**
 * T-1092: every check box wider than a cell is a slide switch in graphics mode (24 § Graphical
 * interface › Marks, Toggle): the Overlays panel's boxes, the stockpile editor's category tiles and
 * materials checklist, the world map's filter and the `toggle` widget. No lever is drawn any more, a
 * partly-on category's switch has its knob mid-way, and a key cap a list or label reads in a box's
 * brackets is not drawn under its switch. Glyph mode is unchanged.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { presetFilter } from '@systems/items';
import { generate } from '@systems/worldgen';
import { drawMark, drawnMarks, type MarkScene } from '@ui/graphical/widgets';
import { OVERLAY_ROWS } from '@ui/panels/overlays';
import type { WorldMapScreen } from '@ui/screens/world_map';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { toggle } from '@ui/widgets';
import { registry, surface as glyphSurface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';
import { workshopAndStockpile } from '../../../golden/iso/t961-site';

const masks = fontMasks(registry);

type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const inside = (r: Rect, box: Rect): boolean => r.col >= box.col && r.row >= box.row && r.col + r.cols <= box.col + box.cols && r.row + r.rows <= box.row + box.rows;
const marksOf = <K extends UiMark['kind']>(marks: readonly UiMark[], kind: K, box?: Rect): Of<K>[] =>
  marks.filter((m): m is Of<K> => m.kind === kind && (box === undefined || inside(m.rect, box)));

function game(mode: 'glyphs' | 'graphics', seed: string): Game {
  const g = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  g.changeSettings({ hints: false });
  if (mode === 'graphics') g.startDisplay('graphics');
  return g;
}

async function fortress(mode: 'glyphs' | 'graphics'): Promise<Game> {
  const g = game(mode, 't1092-switches');
  await g.start({ embark: 'default' });
  g.host.step(2);
  return g;
}

function frame(g: Game, open: () => void = () => {}): Surface {
  open();
  g.render();
  const s = g.uiSurface;
  if (s === null) throw new Error('no frame');
  return s;
}

/** Every toggle is a switch, and no key cap inside one is drawn (though the label may record one). */
function expectSwitches(s: Surface, toggles: readonly Of<'toggle'>[]): void {
  const drawn = drawnMarks(s.marks);
  for (const m of toggles) {
    expect(m.look).toBe('switch');
    expect(m.rect.cols).toBe(3);
    expect(marksOf(drawn, 'keycap').some((k) => inside(k.rect, m.rect))).toBe(false);
  }
}

describe('T-1092 the remaining levers are switches', () => {
  it('the Overlays panel: each box a switch, on as its overlay is, no key cap drawn; glyph mode has no toggles', async () => {
    const gfx = await fortress('graphics');
    const glyph = await fortress('glyphs');
    const b = frame(gfx, () => gfx.fortress.openPanel('overlays'));
    const a = frame(glyph, () => glyph.fortress.openPanel('overlays'));
    const side = gfx.compositor.layout.sidebar as Rect;
    const switches = marksOf(b.marks, 'toggle', side);
    expect(switches).toHaveLength(OVERLAY_ROWS.length);
    expectSwitches(b, switches);
    // The label read `[■]` and `[ ]` as keys; the painter leaves those caps out under the switch.
    expect(marksOf(b.marks, 'keycap').some((k) => switches.some((m) => inside(k.rect, m.rect)))).toBe(true);
    for (const m of switches) expect(m.on).toBe((b.lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + 3) === '[■]');
    expect(marksOf(a.marks, 'toggle')).toHaveLength(0);
    expect(a.lines().some((line) => line.includes('[■] designations') || line.includes('[ ] designations'))).toBe(true);
  }, 60000);

  it('the stockpile editor: every category tile\'s box a switch, a partial one with `part`; the materials checklist\'s boxes switches', async () => {
    const gfx = await fortress('graphics');
    const { stockpile } = workshopAndStockpile(gfx);
    const wood = presetFilter('wood');
    if (wood === null) throw new Error('no wood preset');
    const r = gfx.host.world.applyCommand({ type: 'SetStockpileFilter', zoneId: stockpile, filter: { ...wood, categories: [...wood.categories, 'food/meat'] } });
    expect(r.ok).toBe(true);
    gfx.host.step(1);
    const b = frame(gfx, () => { gfx.fortress.openPanel('zones'); gfx.fortress.zones.selectZone(stockpile); });
    const side = gfx.compositor.layout.sidebar as Rect;
    const tiles = marksOf(b.marks, 'toggle', side);
    // Every visible tile has a switch, the partial Food one too (it had none before).
    expect(tiles.length).toBe(marksOf(b.marks, 'row', side).filter((m) => m.rect.rows === 2).length);
    expectSwitches(b, tiles);
    // The tile's tooltip reads its row as the tree draws it, its box last ("▸ Food [▪]").
    const box = (m: Of<'toggle'>): string => (b.tooltipAt(m.rect.col, m.rect.row)?.text ?? '').slice(-3);
    for (const m of tiles) {
      expect(m.part === true).toBe(box(m) === '[▪]');
      expect(m.on).toBe(box(m) === '[■]');
    }
    expect(tiles.filter((m) => m.part === true)).toHaveLength(1);
    expect(tiles.filter((m) => m.on)).toHaveLength(1);
    // The materials checklist.
    const c = frame(gfx, () => { gfx.fortress.zones.stockpile.materialsOpen = true; });
    const boxes = marksOf(c.marks, 'toggle', side);
    expect(boxes.length).toBeGreaterThan(5);
    expectSwitches(c, boxes);
    for (const m of boxes) expect(m.on).toBe((c.lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + 3) === '[■]');
  }, 60000);

  it('the world map\'s filter: each biome\'s and trait\'s box a switch with no key cap drawn; glyph mode has no toggles', async () => {
    for (const mode of ['graphics', 'glyphs'] as const) {
      const g = game(mode, 't1092-world');
      await g.showMainMenu();
      g.openWorldMap(generate('t1092-world', 64, g.registry));
      const screen = g.topScreen as unknown as WorldMapScreen;
      screen.toggle('filter');
      screen.filter.excludedBiomes = ['tundra'];
      const s = frame(g);
      const toggles = marksOf(s.marks, 'toggle');
      if (mode === 'glyphs') {
        expect(toggles).toHaveLength(0);
        continue;
      }
      expect(toggles.length).toBeGreaterThan(10);
      expectSwitches(s, toggles);
      for (const m of toggles) expect(m.on).toBe((s.lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + 3) === '[x]');
      expect(toggles.filter((m) => !m.on).length).toBeGreaterThan(0);
    }
  }, 60000);

  it('the toggle widget\'s box is a switch', () => {
    const s = glyphSurface(20, 2);
    toggle(s, 0, 0, true, 'Hints');
    expect(marksOf(s.marks, 'toggle')).toEqual([{ kind: 'toggle', rect: { col: 0, row: 0, cols: 3, rows: 1 }, on: true, look: 'switch' }]);
  });

  it('a box wider than a cell is never a lever: with no look it is drawn as the switch; a part switch has its knob mid-way', () => {
    const fills: { x: number; y: number; w: number; h: number; c: number }[] = [];
    const pen = { fill: (x: number, y: number, w: number, h: number, c: number) => fills.push({ x, y, w, h, c }), outline: () => {}, shaded: () => {}, ctx: {} };
    const theme = { outline: 1, trough: 2, good: 0x00ff00, iron: 4, ironLight: 5, plateShade: 6, black: 0 };
    const scene = { pen, theme, cell: 16, unit: 1, cells: { cols: 3, rows: 1, fg: [], bg: [] } } as unknown as MarkScene;
    const draw = (m: Of<'toggle'>): typeof fills => { fills.length = 0; drawMark(scene, m); return fills.slice(); };
    const rect = { col: 0, row: 0, cols: 3, rows: 1 };
    const plain = draw({ kind: 'toggle', rect, on: true });
    expect(plain).toEqual(draw({ kind: 'toggle', rect, on: true, look: 'switch' }));
    expect(Math.max(...plain.map((f) => f.x + f.w))).toBeLessThanOrEqual(32);
    const knob = (fs: typeof fills, c: number): number => (fs.find((f) => f.c === c) as { x: number }).x;
    const on = knob(plain, 5);
    const off = knob(draw({ kind: 'toggle', rect, on: false, look: 'switch' }), 4);
    const part = draw({ kind: 'toggle', rect, on: false, look: 'switch', part: true });
    const mid = knob(part, 5);
    expect(mid).toBeGreaterThan(off);
    expect(mid).toBeLessThan(on);
    // Its track is neither the off trough nor the full green.
    expect(part.some((f) => f.c === 0x00ff00 || f.c === 2)).toBe(false);
  });

  it('drawnMarks leaves out a key cap inside a toggle and keeps every other mark', () => {
    const cap = (col: number): UiMark => ({ kind: 'keycap', rect: { col, row: 0, cols: 3, rows: 1 } });
    const sw: UiMark = { kind: 'toggle', rect: { col: 0, row: 0, cols: 3, rows: 1 }, on: true, look: 'switch' };
    const row: UiMark = { kind: 'row', rect: { col: 0, row: 0, cols: 20, rows: 1 }, selected: false, marked: false };
    expect(drawnMarks([row, cap(0), cap(10), sw])).toEqual([row, cap(10), sw]);
    const none = [row, cap(0)];
    expect(drawnMarks(none)).toBe(none);
  });
});
