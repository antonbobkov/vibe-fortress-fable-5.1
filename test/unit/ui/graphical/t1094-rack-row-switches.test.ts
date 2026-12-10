/**
 * T-1094: the drying rack's rows in the building panel draw their `[x]` / `[ ]` box as a slide
 * switch in graphics mode (24 § Graphical interface › Marks, Toggle), on as the row is, and no key
 * cap is drawn there; glyph mode's cells and marks are as they were.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import type { Rect } from '@render/cellbuffer';
import { drawnMarks } from '@ui/graphical/widgets';
import { BuildingPanel, drawBuildingPanel } from '@ui/panels/building';
import type { PanelContext } from '@ui/panels/context';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { TestWorld } from '../../../scenarios/test-world';
import { strings, surface } from '../ui-fixture';

const Z = 25;
const COLS = 60;
const ROWS = 40;

type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const inside = (r: Rect, box: Rect): boolean => r.col >= box.col && r.row >= box.row && r.col + r.cols <= box.col + box.cols && r.row + r.rows <= box.row + box.rows;

function rack(): { panel: BuildingPanel; ctx: PanelContext } {
  const w = new TestWorld({ seed: 't1094-rack', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(10, 10, Z, 8, 5);
  for (let y = 9; y <= 15; y += 1) for (let x = 9; x <= 18; x += 1) w.discover(w.index(x, y, Z));
  const id = w.build('drying_rack', w.index(12, 12, Z), 'oak');
  // Two rows on, the others off.
  expect(w.game.world.applyCommand({ type: 'SetRackDrying', buildingId: id, rows: ['dry_peat', 'dry_meat'] })).toEqual({ ok: true });
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
    submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
  const panel = new BuildingPanel();
  panel.open(id);
  return { panel, ctx };
}

function draw(mode: 'glyphs' | 'graphics', panel: BuildingPanel, ctx: PanelContext): Surface {
  const s = surface(COLS, ROWS);
  s.mode = mode;
  drawBuildingPanel(s, { col: 0, row: 0, cols: COLS, rows: ROWS }, panel, ctx);
  return s;
}

describe('T-1094 the drying rack\'s rows are switches in graphics mode', () => {
  it('graphics: each row\'s box is a switch over its three cells, on as the row is, with no key cap drawn', () => {
    const { panel, ctx } = rack();
    const rows = panel.lines(ctx).filter((line) => line.id.startsWith('rack:row:'));
    expect(rows.length).toBeGreaterThan(2);
    const s = draw('graphics', panel, ctx);
    const lines = s.lines();
    const toggles = s.marks.filter((m): m is Of<'toggle'> => m.kind === 'toggle');
    expect(toggles).toHaveLength(rows.length);
    for (const line of rows) {
      const caption = line.text.slice(4, 24);
      const row = lines.findIndex((l) => l.includes(caption));
      expect(row, caption).toBeGreaterThanOrEqual(0);
      const box = toggles.find((m) => m.rect.row === row);
      expect(box, caption).toBeDefined();
      expect(box?.look).toBe('switch');
      expect(box?.rect.cols).toBe(3);
      expect(box?.on).toBe(line.text.startsWith('[x]'));
      // The switch stands over the box's cells.
      expect(lines[row]?.slice(box?.rect.col, (box?.rect.col ?? 0) + 3)).toMatch(/^\[[x ]\]$/);
      expect(drawnMarks(s.marks).some((m) => m.kind === 'keycap' && box !== undefined && inside(m.rect, box.rect))).toBe(false);
    }
    expect(toggles.filter((m) => m.on)).toHaveLength(2);
  });

  it('glyphs: the rows are as they were, with no toggle mark', () => {
    const { panel, ctx } = rack();
    const s = draw('glyphs', panel, ctx);
    expect(s.marks.filter((m) => m.kind === 'toggle')).toEqual([]);
    const text = s.lines().join('\n');
    for (const line of panel.lines(ctx).filter((l) => l.id.startsWith('rack:row:'))) expect(text).toContain(line.text.slice(0, 24));
  });
});
