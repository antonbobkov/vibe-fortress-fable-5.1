/**
 * T-1942, `panels.md` § Stocks, the Artifacts tab: a named piece that lies on the ground since its bearer fell is listed
 * under "Not recovered" with where it lies, from the hour it fell, and is no longer there once a stockpile holds it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import { ItemFlag } from '@core/components';
import type { TileIndex } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import type { PanelContext } from '@ui/panels/context';
import { drawStocksPanel, StocksPanel } from '@ui/panels/stocks';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const GRUBDELVE: ArtifactDesign = { type: 'short_sword', material: 'steel', traits: ['killer'], name: 'Grubdelve' };

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const focused: TileIndex[] = [];
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: (t) => { focused.push(t); }, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  const panel = new StocksPanel();
  panel.artifacts.setTab(1);
  const draw = (): string[] => {
    const s = surface(46, 40);
    drawStocksPanel(s, { col: 0, row: 0, cols: 46, rows: 40 }, panel, ctx);
    return s.lines().map((line) => line.trim().replace(/ {2,}/g, ' '));
  };
  return { w, core, ctx, panel, focused, draw };
}

describe('T-1942 Stocks lists a named piece not recovered', () => {
  it('from the hour its bearer fell, with where it lies, and until it lies in a stockpile', () => {
    const h = hall('t1942-stocks');
    const at = h.w.index(20, 12, Z);
    const id = h.core.layArtifact(GRUBDELVE, 3, at, { road: 'captain', from: 'a goblin captain', flags: ItemFlag.Foreign });
    const lines = h.draw();
    expect(lines[0]).toMatch(/\[1\] Goods \[2\] Artifacts/);
    const head = lines.findIndex((l) => l.startsWith('Not recovered (1)'));
    expect(head).toBeGreaterThan(0);
    expect(lines[head + 1]).toContain('Grubdelve, steel short sword');
    expect(lines[head + 2]).toContain('(20,12,z32)');
    h.panel.artifacts.move(1, h.ctx);
    expect(lines.join('\n')).not.toContain('Away');
    const home = h.w.index(10, 10, Z);
    const zoneId = h.w.zone('stockpile', [home]);
    h.w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: 'weapons_and_armor' } as never);
    h.w.spawnDwarf({ at: h.w.index(12, 10, Z) });
    for (let i = 0; i < 20 && h.w.readers.map.index(10, 10, Z) !== h.core.tileOf(id); i += 1) h.w.step(50);
    h.w.step(20);
    expect(h.draw().join('\n')).toContain('in the stockpile (10,10,z32)');
    expect(h.draw().join('\n')).not.toContain('Not recovered');
  });
});
