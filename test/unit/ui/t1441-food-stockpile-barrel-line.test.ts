import { describe, expect, it } from 'vitest';
import { InProcessHost } from '@app/sim-host';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import type { BuildingsReader } from '@systems/buildings';
import { ZoneTool, drawZonesPanel } from '@ui/panels/zones';
import type { PanelContext } from '@ui/panels/context';
import { strings, surface } from './ui-fixture';

async function fixture() {
  const h = new InProcessHost(() => 0); await h.newGame({ seed: 't1441-barrel-line', embark: 'none' });
  const tile = h.world.map.index(30, 30, z);
  h.submit({ type: 'CreateZone', zoneType: 'stockpile', tiles: [tile, tile + 1, tile + 2] });
  const zoneId = h.readers.of<BuildingsReader>('14').zoneAt(tile);
  const tool = new ZoneTool(); tool.selected = zoneId;
  const notices: string[] = [];
  const ctx: PanelContext = { readers: h.readers, registry: h.headless.registry, strings, shiftLetters: new Set<string>(),
    submit: (cmd) => h.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false, notice: (text) => notices.push(text) };
  return { h, tool, ctx, zoneId, notices, tile };
}

function panel(f: Awaited<ReturnType<typeof fixture>>): string {
  const s = surface(40, 48);
  drawZonesPanel(s, { col: 0, row: 0, cols: 40, rows: 48 }, f.tool, f.ctx);
  return s.lines().join(' ').replace(/\s+/g, ' ');
}

const LINE = strings.get('ui.stockpile.no_barrels_notice');
const START = strings.get('ui.stockpile.no_barrels').slice(0, 30);

describe('T-1441 a Food stockpile drawn before there are barrels says what barrels are for', () => {
  it('choosing the Food preset with no barrel in the fortress gives the barrel line, and the editor keeps it', async () => {
    const f = await fixture();
    expect(panel(f)).not.toContain(START);
    f.tool.stockpile.choosePreset(f.ctx, f.zoneId, 'food');
    expect(f.notices).toEqual([LINE]);
    expect(LINE).toContain('[o]');
    expect(panel(f)).toContain(START);
  });

  it('says nothing for a Wood stockpile, nor for a Food stockpile once an empty barrel is to be had', async () => {
    const f = await fixture();
    f.tool.stockpile.choosePreset(f.ctx, f.zoneId, 'wood');
    expect(f.notices).toEqual([]);
    expect(panel(f)).not.toContain(START);
    const registry = f.h.headless.registry;
    f.h.world.services.spawn.item(registry.table('items').index('barrel'), registry.table('materials').index('oak'), f.h.world.map.index(20, 20, z), 1, 1);
    f.tool.stockpile.choosePreset(f.ctx, f.zoneId, 'food');
    expect(f.notices).toEqual([]);
    expect(panel(f)).not.toContain(START);
  });
});
