/**
 * T-1413: a paved floor has no room value (14 § Constructions): it scores as the floor it covers,
 * so paving a rough granite floor adds nothing and paving an engraved one keeps its engraving.
 */
import { describe, expect, it } from 'vitest';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 25;

describe('T-1413 a paved floor scores as the floor it covers', () => {
  it('natural, smoothed, engraved and paved tiles; the engraved one paved over', () => {
    const w = new TestWorld({ seed: 't1413', world: 'flat-test' });
    w.digRoom(30, 30, Z, 4, 1);
    for (let y = 29; y <= 31; y += 1) for (let x = 29; x <= 34; x += 1) w.discover(w.index(x, y, Z));
    const [natural, smoothed, engraved, paved] = rect(w, 30, 30, Z, 4, 1) as [TileIndex, TileIndex, TileIndex, TileIndex];
    const zone = w.zone('barracks', [natural, smoothed, engraved, paved]);
    w.map.setFlag(smoothed, TileFlag.Smoothed, true);
    w.map.setFlag(engraved, TileFlag.Smoothed, true);
    w.map.setFlag(engraved, TileFlag.Engraved, true);
    const tiles = (): number | undefined => w.readers.of<BuildingsReader>('14').roomScore(zone)?.parts.tiles;
    // Rough granite 1, smoothed 3, engraved 3 + quality (no record: 0), rough 1.
    expect(tiles()).toBe(1 + 3 + 3 + 1);
    w.build('paved_floor', paved, 'granite');
    expect(w.map.hasFlag(paved, TileFlag.Constructed)).toBe(true);
    expect(tiles()).toBe(1 + 3 + 3 + 1);
    w.build('paved_floor', engraved, 'granite');
    expect(tiles()).toBe(1 + 3 + 3 + 1);
    // A chair on the paved floor (the floor is then under it, 14 § Placement) does not make it a constructed floor.
    const chair = w.build('chair', paved, 'granite');
    expect(w.map.buildingAtTile(paved)).toBe(chair);
    expect(tiles()).toBe(1 + 3 + 3 + 1);
  });
});
