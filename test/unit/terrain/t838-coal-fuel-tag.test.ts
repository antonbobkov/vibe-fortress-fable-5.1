import { describe, it, expect } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FIXED_SCALE } from '@core/fixed';
import { expectedOreCount } from '@systems/terrain/generate/minerals';

const registry = contentRegistry();
type MineralRow = { id: string; count: number; tags?: readonly string[] };
type MaterialRow = { id: string; burnable: boolean; tags?: readonly string[] };
const minerals = registry.table<MineralRow>('minerals');
const materials = registry.table<MaterialRow>('materials');

describe('T-838 the coal minerals are tagged fuel', () => {
  it('bituminous coal and lignite carry the tag fuel, and no other mineral does', () => {
    const fuel = minerals.rows.filter((row) => row?.tags?.includes('fuel') === true).map((row) => row.id).sort();
    expect(fuel).toEqual(['bituminous_coal', 'lignite']);
    for (const id of fuel) expect(materials.byId(id)?.tags).toContain('fuel');
  });

  it('a coal ore is not burnable; the coal bar it smelts to is', () => {
    expect(materials.byId('bituminous_coal')?.burnable).toBe(false);
    expect(materials.byId('lignite')?.burnable).toBe(false);
    expect(materials.byId('coal')?.burnable).toBe(true);
  });

  it('glasslands halves the coal veins and leaves the other ores alone', () => {
    const at = (id: string, traits: readonly string[]): number => {
      const row = minerals.byId(id);
      if (row === undefined) throw new Error(id);
      return expectedOreCount(row, FIXED_SCALE, traits);
    };
    expect(at('bituminous_coal', [])).toBe(4 * FIXED_SCALE);
    expect(at('bituminous_coal', ['glasslands'])).toBe(2 * FIXED_SCALE);
    expect(at('lignite', ['glasslands'])).toBe(Math.floor((3 * FIXED_SCALE) / 2));
    expect(at('hematite', ['glasslands'])).toBe(at('hematite', []));
  });
});
