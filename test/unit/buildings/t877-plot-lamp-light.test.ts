/**
 * T-877: 14 refuses a farm plot whose tiles are partly lit and partly dark (14 § Zones), and reads
 * crop light for it (`buildings.cropLitAt`), the light 07's plot kind is read by. A built lamp sets
 * the `lit` flag over its 3×3 but gives no crop light, so a cave plot partly under a lamp is one
 * light, and a sunlit plot that runs onto dark tiles under a lamp is two.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import type { PlantsReader } from '@systems/plants';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A `w`×`h` block of tiles from (x, y), made dark when `dark`. */
function block(w: TestWorld, x: number, y: number, width: number, height: number, dark: boolean): TileIndex[] {
  const tiles: TileIndex[] = [];
  for (let dy = 0; dy < height; dy += 1) for (let dx = 0; dx < width; dx += 1) {
    const tile = w.index(x + dx, y + dy, Z);
    if (dark) w.game.world.services.terrain.setFlag(tile, TileFlag.Lit, false);
    tiles.push(tile);
  }
  return tiles;
}

describe('T-877 a farm plot is one crop light, whatever a lamp lights', () => {
  it('a 5×3 dark plot with a lamp over one end is taken, and is a cave plot', () => {
    const w = new TestWorld({ seed: 't877-cave', embark: 'none' });
    const tiles = block(w, 20, 20, 5, 3, true);
    // The lamp stands just west of the plot; its 3×3 lights the plot's first column.
    w.build('statue', w.index(19, 21, Z), 'glowstone');
    expect(tiles.filter((t) => w.map.hasFlag(t, TileFlag.Lit)).length, 'tiles the lamp lit').toBe(3);
    const result = w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles });
    expect(result).toEqual({ ok: true });
    const zoneId = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastCreatedZone;
    expect(w.readers.of<PlantsReader>('07').plotKind(zoneId)).toBe('cave');
  });

  it('a dark plot resized onto the lamp-lit tiles is taken', () => {
    const w = new TestWorld({ seed: 't877-resize', embark: 'none' });
    const tiles = block(w, 20, 20, 5, 3, true);
    w.build('statue', w.index(19, 21, Z), 'glowstone');
    const zoneId = w.zone('farm_plot', tiles.filter((t) => !w.map.hasFlag(t, TileFlag.Lit)));
    expect(w.game.world.applyCommand({ type: 'ResizeZone', zoneId, tiles })).toEqual({ ok: true });
    expect(w.readers.of<PlantsReader>('07').plotKind(zoneId)).toBe('cave');
  });

  it('a sunlit plot that runs onto dark tiles under a lamp is refused', () => {
    const w = new TestWorld({ seed: 't877-mixed', embark: 'none' });
    const dark = block(w, 30, 30, 3, 3, true);
    const lit = block(w, 33, 30, 3, 3, false);
    w.build('statue', w.index(31, 31, Z), 'glowstone');
    // Every tile carries the `lit` flag now: the lamp's 3×3 and the daylight beside it.
    const tiles = [...dark.filter((t) => t !== w.index(31, 31, Z)), ...lit];
    expect(tiles.every((t) => w.map.hasFlag(t, TileFlag.Lit))).toBe(true);
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles })).toEqual({ ok: false, reason: 'bad_zone_tiles' });
    // Each light alone is taken.
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles: lit }).ok).toBe(true);
  });
});
