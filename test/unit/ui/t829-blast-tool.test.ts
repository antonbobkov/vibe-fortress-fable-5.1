/**
 * T-829: the blast tool (24 § Designations; 03 § Blasting): one charge a box on its first corner's
 * tile, of the panel's kegs; `[S-k]` again adds a keg, round from the cap to one; an open tile is
 * skipped by its kind.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { MapReader } from '@core/readers';
import { precondition, TerrainFacts } from '@systems/terrain';
import { BLAST_CAP_KEGS } from '@systems/terrain/constants';
import { DESIGNATE_KINDS, DesignateTool } from '@ui/panels/designate';

const registry = loadContent();
const facts = new TerrainFacts(registry);
const GRANITE = registry.table('materials').index('granite');

function rock(): Map3D {
  const map = new Map3D(5, 5, 4);
  for (let i = 0; i < map.kind.length; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = GRANITE;
    map.flags[i] = TileFlag.Discovered;
  }
  return map;
}

describe('T-829 the blast tool', () => {
  it('is on the panel on [S-k], and choosing it again adds a keg, round from the cap', () => {
    expect(DESIGNATE_KINDS.find((k) => k.id === 'blast')).toEqual({ key: 'k', id: 'blast', designation: Designation.Blast });
    const tool = new DesignateTool();
    tool.choose('k');
    expect(tool.kind).toBe('blast');
    expect(tool.kegs).toBe(1);
    for (let n = 2; n <= BLAST_CAP_KEGS; n += 1) {
      tool.choose('k');
      expect(tool.kegs).toBe(n);
    }
    tool.choose('k');
    expect(tool.kegs).toBe(1);
    tool.setKegs(99);
    expect(tool.kegs).toBe(BLAST_CAP_KEGS);
  });

  it('sends one charge, on the first corner, with its kegs', () => {
    const map = rock();
    const ctx = { map: map as unknown as MapReader, precondition: (i: number, d: Designation) => precondition(map, i, d, facts) };
    const tool = new DesignateTool();
    tool.choose('k');
    tool.choose('k');
    const plan = tool.plan(ctx, { x: 1, y: 1, z: 2 }, { x: 3, y: 3, z: 2 });
    expect(plan.commands).toEqual([{ type: 'Designate', tiles: [map.index(1, 1, 2)], kind: 'blast', priority: tool.priority, kegs: 2 }]);
    expect(plan.designated).toBe(1);
    // Open air takes no charge, and the box says why.
    map.kind[map.index(1, 1, 2)] = TileKind.Open;
    const skipped = tool.plan(ctx, { x: 1, y: 1, z: 2 }, { x: 3, y: 3, z: 2 });
    expect(skipped.commands).toEqual([]);
    expect(skipped.skipped).toEqual([{ reason: `ui.kind.${TileKind.Open}`, n: 1 }]);
  });
});
