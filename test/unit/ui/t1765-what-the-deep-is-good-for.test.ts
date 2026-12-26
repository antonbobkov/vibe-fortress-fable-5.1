/**
 * T-1765: the deep says what it is good for: Look gives one use of each plant, tree and web of the caverns, the first web
 * seen has its hint, and Help begins with what lies down there.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import type { PlantsReader } from '@systems/plants';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { helpLaterRows } from '@ui/panels/help';
import { useLine } from '@ui/panels/look';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = 17;

function world(): { w: TestWorld; use: (id: string, kind: TileKind) => string | null } {
  const w = new TestWorld({ seed: 't1765', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tile = w.index(20, 20, Z);
  return {
    w, use: (id, kind) => {
      w.carve(tile, kind, w.game.registry.table('materials').index(id));
      w.discover(tile);
      expect(w.readers.of<PlantsReader>('07').speciesAt(tile)).toBe(id);
      return useLine(w.readers, w.game.registry, strings, tile);
    },
  };
}

describe('T-1765 what the deep is good for', () => {
  it('Look says one use of every plant and tree that grows in the dark, and none of an oak', () => {
    const { w, use } = world();
    const rows = w.game.registry.table<{ id: string; kind: string; light?: string; caverns?: unknown; rarePermille?: unknown }>('plants');
    let told = 0;
    for (let k = 0; k < rows.size; k += 1) {
      const row = rows.byIndex(k);
      if (row === undefined || (row.caverns === undefined && row.rarePermille === undefined)) continue;
      expect(use(row.id, row.kind === 'shrub' ? TileKind.Shrub : TileKind.Tree), row.id).toMatch(/\.$/);
      told += 1;
    }
    expect(told).toBe(8);
    expect(use('stalk_fern', TileKind.Tree)).toBe('Wood, as any tree gives: fell it [d] [t].');
    expect(use('lanternwood', TileKind.Tree)).toBe('Its wood shines, and so does a chair or a door made of it. Felled, it is gone: none grows again.');
    expect(use('dimcap_patch', TileKind.Shrub)).toBe('Food: gather it [d] [g]. Now and then its seed comes with it, for a farm plot that wants no sun.');
    expect(use('sporecloth_patch', TileKind.Shrub)).toMatch(/^Fibre for cloth/);
    expect(use('oak', TileKind.Tree)).toBeNull();
  });

  it('a web is silk, in Look and in the hint on the first one seen', () => {
    const { w } = world();
    const [plain, web] = [w.index(22, 20, Z), w.index(23, 20, Z)];
    for (const t of [plain, web]) { w.carve(t, TileKind.Floor); w.discover(t); }
    w.map.setFlag(web, TileFlag.Web, true);
    expect(useLine(w.readers, w.game.registry, strings, web)).toMatch(/^Web silk, for cloth: a Gather zone \[z\]/);
    expect(useLine(w.readers, w.game.registry, strings, plain)).toBeNull();
    const ui = defaultUiState(FLAT_TEST_SURFACE_Z);
    const hints = new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry));
    hints.onEvents([{ type: 'TilesDiscovered', tiles: [plain] }, { type: 'HourPassed', hour: 0 }], w.readers);
    expect(ui.hintsShown).not.toContain('hint_web');
    hints.onEvents([{ type: 'TilesDiscovered', tiles: [web] }, { type: 'HourPassed', hour: 0 }], w.readers);
    expect(ui.hintsShown).toContain('hint_web');
  });

  it('Help says what lies in the caverns before what lives there', () => {
    const rows = helpLaterRows(strings).map((r) => r.text);
    const at = rows.indexOf('Caverns');
    expect(rows[at + 1]).toMatch(/^Wood, food, silk and ores/);
    expect(rows).toHaveLength(new Set(rows).size);
  });
});
