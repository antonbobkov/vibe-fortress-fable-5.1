/** T-1729: the glyph Legend opens with Colours and marks, each row drawn as the compositor draws the map (`panels.md` § Help). */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { LOG_ROWS } from '@render/constants';
import { STATUS_ROWS, TICKS_PER_HOUR } from '@core/constants';
import type { Cell } from '@render/cellbuffer';
import { Compositor } from '@render/compositor';
import { LEGEND_MARKS } from '@render/legend-marks';
import { Palette } from '@render/palette';
import { helpGlyphRows } from '@ui/panels/help';
import { OVERLAY_ROWS } from '@ui/panels/overlays';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

describe('T-1729 the Legend says what the colours mean', () => {
  const w = new TestWorld({ seed: 't1729', world: 'flat-test', embark: 'none', startTick: 12 * TICKS_PER_HOUR });
  const compositor = new Compositor({ registry: w.game.registry, palette: new Palette(w.game.registry) });
  const rows = helpGlyphRows(w.game.registry, () => '?', strings, (samples) => compositor.legendCells(samples));
  const mark = (id: string): readonly Cell[] => rows.find((r) => r.cells !== undefined && r.text.trim() === strings.get(`ui.help.legend.mark.${id}`))?.cells ?? [];

  it('has the heading on top, a row for each mark and the overlays in their colours', () => {
    expect(rows[0]).toMatchObject({ heading: true, text: 'Colours and marks' });
    for (const { id, cells } of LEGEND_MARKS) expect(mark(id), id).toHaveLength(cells.length);
    const overlays = rows.filter((r) => r.category === 'Overlays' && r.heading !== true);
    expect(overlays).toHaveLength(OVERLAY_ROWS.length + 3);
    expect(overlays.every((r) => (r.cells?.length ?? 0) > 0)).toBe(true);
  });

  it('shows what the map shows: a hungry dwarf, a goblin, a locked door', () => {
    const dwarf = w.spawnDwarf({ at: w.index(12, 12, Z), name: 'Ketil Ironvein' });
    const brain = w.readers.entities.get(dwarf, C.Brain) as { behavior: string };
    brain.behavior = 'need';
    w.spawnCreature('gloam_warrior', w.index(14, 12, Z), 'hostile:gloam');
    w.carve(w.index(16, 11, Z), TileKind.Wall);
    w.carve(w.index(16, 13, Z), TileKind.Wall);
    const door = w.build('door', w.index(16, 12, Z), 'granite');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toEqual({ ok: true });
    const map = compositor.compose(w.readers, { camX: 10, camY: 10, z: Z, sidebarOpen: false, cursor: null, reducedMotion: true }, 20, 10 + LOG_ROWS + STATUS_ROWS);
    const at = (x: number): Pick<Cell, 'glyph' | 'fg'> => {
      const { glyph, fg } = map.get(compositor.layout.map.col + x - 10, compositor.layout.map.row + 2);
      return { glyph, fg };
    };
    expect(mark('need')[0]).toMatchObject(at(12));
    expect(mark('hostile')[0]).toMatchObject(at(14));
    expect(mark('locked')[0]).toMatchObject(at(16));
  });
});
