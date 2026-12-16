/**
 * T-966: the remaining sidebar panels, the trade session and the labor manager in graphics mode (24 §
 * Graphical interface › Graphical layouts); with them T-1011, the panels' icons (tabs, tools,
 * overlays, skills, zones). Each panel records its pictures in graphics mode (an icon or a portrait
 * in the blank cell before a row, a row's selection, a box's lever) and keeps every click region the
 * glyph layout has; glyph mode records none of the pictures. The render goldens are the glyph
 * layout's own guard.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import { drawMark, type MarkScene } from '@ui/graphical/widgets';
import { jobIcon } from '@ui/panels/jobs';
import { weaponIcon } from '@ui/panels/military';
import { panelIcon } from '@ui/panels/gfx';
import { OVERLAY_ROWS } from '@ui/panels/overlays';
import { ZONE_KINDS } from '@ui/panels/zones';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { tabs } from '@ui/widgets';
import { workshopAndStockpile } from '../../../golden/iso/t961-site';
import { someOrders, tradeSession } from '../../../golden/iso/t966-site';
import { press, registry, surface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);

/** The default embark with a carpenter, a stockpile and three orders, a few days on, in a mode. */
async function gameIn(mode: 'glyphs' | 'graphics'): Promise<{ game: Game; workshop: EntityId }> {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed: 't966-panels', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  const { workshop } = workshopAndStockpile(game);
  game.host.step(2);
  someOrders(game, workshop);
  game.host.step(600);
  return { game, workshop };
}

const inside = (r: Rect, box: Rect): boolean => r.col >= box.col && r.row >= box.row && r.col + r.cols <= box.col + box.cols && r.row + r.rows <= box.row + box.rows;

/** The frame's surface after `open` and a render. */
function frame(game: Game, open: () => void): Surface {
  open();
  game.render();
  const s = game.uiSurface;
  if (s === null) throw new Error('no frame');
  return s;
}

/** The click regions inside a box, as rectangles. */
function hitRects(s: Surface, box: Rect): Rect[] {
  return s.hits.map((h) => h.rect).filter((r) => inside(r, box));
}

/**
 * Rects with their rows numbered in order, top first: graphics lays a short panel over the map under
 * the stock bar (T-1222), a row lower than glyph mode, a band of keys at its foot moved up; the
 * order of its rows stays.
 */
function ranked(rs: readonly Rect[]): Rect[] {
  const rows = [...new Set(rs.map((r) => r.row))].sort((p, q) => p - q);
  return rs.map((r) => ({ ...r, row: rows.indexOf(r.row) }));
}

/** The sprites of the icon marks inside a box. */
function icons(s: Surface, box: Rect): string[] {
  return s.marks.filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon' && inside(m.rect, box)).map((m) => m.sprite);
}

const pictures = (s: Surface, box: Rect): UiMark[] => s.marks.filter((m) => (m.kind === 'icon' || m.kind === 'portrait') && inside(m.rect, box));

/** The sidebar panels this task draws, how each is opened, and the pictures it must show in graphics mode. */
/**
 * `moves`: the graphics layout moves the panel's words past two-cell pictures (Build), or its right
 * column a cell right (Designate), its head to three rows (Labors) or its list a row shorter
 * (Orders), so its clicks are its own (`t1057-two-cell-pictures`, `t-gui-playtest-fixes`,
 * `t1079-gui-panel-toggles`); a panel that only shifts keeps as many clicks of the same sizes (`sameShape`).
 */
const PANELS: readonly { id: string; keys?: readonly string[]; moves?: boolean; sameShape?: boolean; expect: (sprites: string[], s: Surface, box: Rect) => void }[] = [
  { id: 'designate', moves: true, sameShape: true, expect: (sprites) => {
    for (const tool of ['dig', 'channel', 'stairs', 'ramp', 'smooth', 'engrave', 'remove', 'chop', 'gather', 'harvest', 'traffic', 'harvest_ice', 'ignite', 'blast']) expect(sprites).toContain(`icon:tool/${tool}`);
  } },
  { id: 'build', keys: ['w'], moves: true, expect: (sprites) => {
    expect(sprites).toContain('building:carpenter');
  } },
  { id: 'zones', expect: (sprites) => {
    for (const kind of ZONE_KINDS) expect(sprites).toContain(`icon:zone/${kind.id}`);
  } },
  { id: 'labors', moves: true, expect: (sprites, s, box) => {
    expect(sprites.filter((k) => k.startsWith('icon:labor/')).length).toBeGreaterThan(2);
    expect(s.marks.filter((m) => m.kind === 'portrait' && inside(m.rect, box))).toHaveLength(7);
  } },
  { id: 'orders', moves: true, expect: (sprites, s, box) => {
    // Each order is a card one row tall, its output's picture before it; its inputs are in its tooltip (T-1255).
    expect(sprites).toEqual(expect.arrayContaining(['item:bed', 'item:barrel', 'item:bucket']));
    expect(sprites).not.toContain('item:log');
    // The standing orders are folded to their rule's line, with no switches, until it is clicked (T-1255).
    expect(s.marks.filter((m) => m.kind === 'toggle' && inside(m.rect, box))).toHaveLength(0);
  } },
  { id: 'stocks', expect: (sprites) => {
    expect(sprites).toContain('item-cat:food');
  } },
  { id: 'military', keys: ['+'], moves: true, expect: (sprites) => {
    // At 1280 × 800 it lies over the map and its squad's lines scroll, with a scrollbar's clicks (T-1254): the barracks row is below the fold.
    expect(sprites).toEqual(expect.arrayContaining(['icon:panel/military', 'icon:skill/armor_use', 'icon:overlay/squad_stations']));
  } },
  { id: 'animals', expect: (sprites) => {
    expect(sprites.some((k) => k.startsWith('creature:'))).toBe(true);
  } },
  { id: 'civilizations', expect: (sprites) => {
    expect(sprites).toContain('creature:human');
  } },
  { id: 'mood', expect: (sprites, s, box) => {
    expect(sprites).toContain('icon:status/spirit');
    expect(s.marks.some((m) => m.kind === 'portrait' && inside(m.rect, box))).toBe(true);
  } },
  { id: 'log', expect: (sprites, s, box) => {
    expect(sprites.some((k) => k.startsWith('icon:log/'))).toBe(true);
    expect(s.marks.some((m) => m.kind === 'card' && inside(m.rect, box))).toBe(true);
  } },
  { id: 'overlays', expect: (sprites, s, box) => {
    for (const row of OVERLAY_ROWS) expect(sprites).toContain(`icon:overlay/${row.name}`);
    expect(s.marks.filter((m) => m.kind === 'toggle' && inside(m.rect, box))).toHaveLength(OVERLAY_ROWS.length);
  } },
  { id: 'calendar', expect: (sprites) => {
    expect(sprites.some((k) => k.startsWith('icon:status/weather/'))).toBe(true);
  } },
];

describe('T-966 the remaining panels in graphics mode', () => {
  it('each panel puts its pictures before its rows in graphics mode, none in glyph mode, and keeps every click region', async () => {
    const glyph = await gameIn('glyphs');
    const gfx = await gameIn('graphics');
    for (const panel of PANELS) {
      const open = (game: Game) => () => {
        game.fortress.openPanel(null);
        game.fortress.openPanel(panel.id);
        for (const k of panel.keys ?? []) game.handleKey(press(k));
      };
      const a = frame(glyph.game, open(glyph.game));
      const box = glyph.game.compositor.layout.sidebar as Rect;
      expect(pictures(a, box), panel.id).toEqual([]);
      const aHits = hitRects(a, box);
      const b = frame(gfx.game, open(gfx.game));
      const shown = gfx.game.compositor.layout.sidebar as Rect;
      const sprites = icons(b, shown);
      // The panel's own picture before its title.
      const own = panelIcon(panel.id);
      if (own !== null) expect(sprites, panel.id).toContain(own);
      panel.expect(sprites, b, shown);
      if (panel.moves !== true) expect(ranked(hitRects(b, shown)), panel.id).toEqual(ranked(aHits));
      const shape = (rs: Rect[]): string[] => rs.map((r) => `${r.cols}x${r.rows}`);
      if (panel.sameShape === true) expect(shape(hitRects(b, shown)), panel.id).toEqual(shape(aHits));
    }
  }, 120000);

  it('the creature view starts each skill row with its skill\'s picture (T-1011)', async () => {
    const { game } = await gameIn('graphics');
    const s = frame(game, () => { game.fortress.openPanel(null); game.handleKey(press('u')); game.handleKey(press('Enter')); });
    const box = game.compositor.layout.sidebar as Rect;
    const lines = s.lines();
    const skillRows = s.marks.filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon' && m.sprite.startsWith('icon:skill/') && inside(m.rect, box));
    expect(skillRows.length).toBeGreaterThan(0);
    for (const m of skillRows) {
      const id = m.sprite.slice('icon:skill/'.length);
      const name = registry.table<{ id: string; name: string }>('skills').byId(id)?.name ?? id;
      // The picture sits in the row's indent, before the skill's name.
      expect(Array.from(lines[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + 2 + name.length).join('')).toBe(`  ${name}`);
    }
  }, 60000);

  it('the trade session draws each good as a row over its two lines with its picture, its merchants\' faces over their column, and keeps its clicks', async () => {
    const glyph = await gameIn('glyphs');
    const gfx = await gameIn('graphics');
    const a = frame(glyph.game, () => glyph.game.pushScreen(tradeSession(glyph.game)));
    const b = frame(gfx.game, () => gfx.game.pushScreen(tradeSession(gfx.game)));
    const all = { col: 0, row: 0, cols: b.cols, rows: b.rows };
    expect(pictures(a, all)).toEqual([]);
    expect(a.marks.some((m) => m.kind === 'row')).toBe(false);
    const rows = b.marks.filter((m): m is Extract<UiMark, { kind: 'row' }> => m.kind === 'row');
    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(rows.every((m) => m.rect.rows === 2)).toBe(true);
    // The chosen goods (two cloth on theirs, one of ours) are ticked; the cursor's row is selected.
    expect(rows.filter((m) => m.marked)).toHaveLength(2);
    expect(rows.filter((m) => m.selected)).toHaveLength(1);
    const sprites = icons(b, all);
    expect(sprites).toEqual(expect.arrayContaining(['item:cloth', 'item:log', 'item:short_sword']));
    // Each good's picture is in the blank after its row's mark.
    for (const m of rows) expect(b.marks.some((i) => i.kind === 'icon' && i.rect.row === m.rect.row && i.rect.col === m.rect.col + 1)).toBe(true);
    // Two merchants over theirs, the trader over ours, on the row under the title, each named in its tooltip.
    const faces = b.marks.filter((m) => m.kind === 'portrait');
    expect(faces).toHaveLength(3);
    expect(faces.every((m) => m.rect.row === 2 && b.tooltipAt(m.rect.col, m.rect.row) !== null)).toBe(true);
    // The same clicks, on the same rows; a quantity's buttons one cell further in, past the good's two-cell picture.
    const onSecond = (r: Rect): boolean => rows.some((m) => r.row === m.rect.row + 1 && r.col >= m.rect.col && r.col < m.rect.col + m.rect.cols);
    const shifted = hitRects(a, all).map((r) => (onSecond(r) ? { ...r, col: r.col + 1 } : r));
    expect(hitRects(b, all)).toEqual(shifted);
  }, 120000);

  it('the labor manager heads each column with its labor\'s picture and each dwarf\'s row with its portrait, its clicks kept', async () => {
    const glyph = await gameIn('glyphs');
    const gfx = await gameIn('graphics');
    const a = frame(glyph.game, () => glyph.game.openLaborManager({}));
    const b = frame(gfx.game, () => gfx.game.openLaborManager({}));
    const all = { col: 0, row: 0, cols: b.cols, rows: b.rows };
    expect(pictures(a, all)).toEqual([]);
    const sprites = icons(b, all);
    const labors = registry.table<{ id: string }>('labors').ids();
    expect(sprites.filter((k) => k.startsWith('icon:labor/'))).toEqual(labors.map((id) => `icon:labor/${id}`));
    // The info line's skill, the dwarf at the cursor's best of the labor at the cursor.
    expect(sprites.some((k) => k.startsWith('icon:skill/'))).toBe(true);
    expect(b.marks.filter((m) => m.kind === 'portrait')).toHaveLength(7);
    // The cursor's dwarf row, its labor's head picture and its cell are on brass.
    expect(b.marks.filter((m) => m.kind === 'row' && m.selected)).toHaveLength(3);
    // The head is three rows, not nine (T-1079), so the clicks move up, but there are as many.
    expect(hitRects(b, all).length).toBe(hitRects(a, all).length);
  }, 120000);
});

describe('T-966 pictures of a row', () => {
  it('a job is pictured by its labor, else by its kind where that has a picture', () => {
    expect(jobIcon({ registry }, 'dig')).toBe('icon:labor/mining');
    expect(jobIcon({ registry }, 'haul_to_stockpile')).toBe('icon:labor/hauling');
    expect(jobIcon({ registry }, 'build')).toBe('icon:job/build');
    expect(jobIcon({ registry }, null)).toBeNull();
  });

  it('a squad\'s weapon is its class\'s skill, or the military\'s for any weapon', () => {
    expect(weaponIcon('spear')).toBe('icon:skill/spear');
    expect(weaponIcon('any')).toBe('icon:panel/military');
  });
});

describe('T-1011 a tab\'s picture', () => {
  it('in graphics mode a tab with an icon takes two cells more and its mark names the icon; glyph mode is unchanged', () => {
    const items = [{ key: '1', label: 'Dwarves', icon: 'icon:panel/units' }, { key: '2', label: 'All' }];
    const glyph = surface(40, 2);
    const n = tabs(glyph, 1, 0, items, 0, () => {});
    expect(glyph.lines()[0]?.trimEnd()).toBe(' [1] Dwarves   [2] All');
    expect(glyph.marks.filter((m) => m.kind === 'tab').every((m) => m.kind === 'tab' && m.icon === undefined)).toBe(true);
    const gfx = surface(40, 2);
    gfx.mode = 'graphics';
    const chosen: number[] = [];
    expect(tabs(gfx, 1, 0, items, 0, (k) => chosen.push(k))).toBe(n + 2);
    expect(gfx.lines()[0]?.trimEnd()).toBe('   [1] Dwarves   [2] All');
    const marks = gfx.marks.filter((m): m is Extract<UiMark, { kind: 'tab' }> => m.kind === 'tab');
    expect(marks[0]).toMatchObject({ rect: { col: 1, cols: 13 }, icon: 'icon:panel/units', active: true });
    expect(marks[1]?.icon).toBeUndefined();
    // The picture's cells are the tab's: a click on them chooses it.
    gfx.hitAt(1, 0)?.action();
    expect(chosen).toEqual([0]);
  });

  it('a tab mark with an icon draws the icon in its first cell', () => {
    const drawn: { r: Rect; key: string }[] = [];
    const pen = { fill: () => {}, outline: () => {}, shaded: () => {}, ctx: {} };
    const scene = {
      pen, theme: { outline: 0, brass: 0, plateTop: 0, plateBottom: 0, plateLit: 0 }, cell: 16, unit: 1,
      stone: () => {}, icon: (r: Rect, key: string) => { drawn.push({ r, key }); return true; },
    } as unknown as MarkScene;
    drawMark(scene, { kind: 'tab', rect: { col: 4, row: 2, cols: 10, rows: 1 }, active: false, icon: 'icon:panel/units' });
    drawMark(scene, { kind: 'tab', rect: { col: 4, row: 2, cols: 10, rows: 1 }, active: true });
    expect(drawn).toEqual([{ r: { col: 4, row: 2, cols: 1, rows: 1 }, key: 'icon:panel/units' }]);
  });
});
