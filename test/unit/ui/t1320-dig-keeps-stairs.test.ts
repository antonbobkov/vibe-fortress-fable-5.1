/**
 * T-1320: a dig box drawn across a planned stair shaft keeps the shaft's stair designations (and a
 * planned ramp or channel), which dig their tiles too, and counts them among the skipped tiles on
 * the status row (24 § Input model). Play-test 22: a workshop hall's dig box replaced the shaft's
 * stair on its level with plain dig, and the levels below were cut off for twelve days.
 */

import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { precondition, TerrainFacts } from '@systems/terrain';
import { DesignateTool } from '@ui/panels/designate';
import { strings } from './ui-fixture';

const registry = loadContent();
const facts = new TerrainFacts(registry);
const GRANITE = registry.table('materials').index('granite');

/** A 9×5×8 map of discovered granite wall. */
function rock(): Map3D {
  const map = new Map3D(9, 5, 8);
  for (let i = 0; i < map.kind.length; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = GRANITE;
    map.flags[i] = TileFlag.Discovered;
  }
  return map;
}

function plan(map: Map3D, key: string, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  const tool = new DesignateTool();
  tool.choose(key);
  return tool.plan({ map: map as unknown as MapReader, precondition: (i, k) => precondition(map, i, k, facts) }, a, b);
}

/** Applies a plan's `Designate` commands to the map, as 03 would. */
function apply(map: Map3D, p: ReturnType<typeof plan>): void {
  const ids: Record<string, Designation> = { dig: Designation.Dig, stairs_down: Designation.StairsDown, stairs_updown: Designation.StairsUpDown, stairs_up: Designation.StairsUp };
  for (const c of p.commands) for (const t of c['tiles'] as TileIndex[]) map.setDesignation(t, ids[c['kind'] as string] as Designation, 4);
}

describe('T-1320 a dig box keeps the stairs planned across it', () => {
  it('a hall dug across a shaft leaves the shaft\'s stair on its level, and the status row counts it', () => {
    const map = rock();
    // The shaft at (4, 2) from z6 down to z1, then a hall at z2 across it.
    apply(map, plan(map, 'w', { x: 4, y: 2, z: 6 }, { x: 4, y: 2, z: 1 }));
    const shaft = map.index(4, 2, 2);
    expect(map.designationAt(shaft)).toBe(Designation.StairsUpDown);
    const hall = plan(map, 'd', { x: 1, y: 1, z: 2 }, { x: 7, y: 3, z: 2 });
    const dug = hall.commands.flatMap((c) => c['tiles'] as TileIndex[]);
    expect(dug).not.toContain(shaft);
    expect(hall.designated).toBe(7 * 3 - 1);
    expect(hall.skipped).toEqual([{ reason: 'ui.status.skip.planned_stairs', n: 1 }]);
    apply(map, hall);
    expect(map.designationAt(shaft)).toBe(Designation.StairsUpDown);
    const reasons = hall.skipped.map((r) => strings.get('ui.status.skip_reason', { n: r.n, reason: strings.get(r.reason) })).join(', ');
    expect(strings.get('ui.status.designated_skipped', { tool: 'Dig', n: hall.designated, skipped: 1, reasons })).toBe('Dig: 20 designated, 1 skipped (1 planned stairs kept).');
  });

  it('keeps a planned ramp and channel too, while a plain dig is replaced as before', () => {
    const map = rock();
    const ramp = map.index(2, 2, 3);
    const channel = map.index(3, 2, 3);
    const dig = map.index(5, 2, 3);
    map.setDesignation(ramp, Designation.Ramp, 4);
    map.setDesignation(channel, Designation.Channel, 4);
    map.setDesignation(dig, Designation.Dig, 2);
    const box = plan(map, 'd', { x: 1, y: 2, z: 3 }, { x: 6, y: 2, z: 3 });
    const tiles = box.commands.flatMap((c) => c['tiles'] as TileIndex[]);
    expect(tiles).not.toContain(ramp);
    expect(tiles).not.toContain(channel);
    expect(tiles).toContain(dig);
    expect(box.skipped.map((r) => r.reason).sort()).toEqual(['ui.status.skip.planned_channel', 'ui.status.skip.planned_ramp']);
    expect(box.reprioritized).toBe(1);
  });

  it('a smooth or engrave box over a planned stair keeps it and says so', () => {
    const map = rock();
    const stair = map.index(4, 2, 3);
    map.setDesignation(stair, Designation.StairsUpDown, 4);
    for (const key of ['s', 'e']) {
      const box = plan(map, key, { x: 1, y: 2, z: 3 }, { x: 7, y: 2, z: 3 });
      expect(box.commands.flatMap((c) => c['tiles'] as TileIndex[])).not.toContain(stair);
      expect(box.skipped).toContainEqual({ reason: 'ui.status.skip.planned_stairs', n: 1 });
    }
  });
});
