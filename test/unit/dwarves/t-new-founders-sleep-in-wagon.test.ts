/**
 * T-NEW founders-sleep-in-wagon (the owner, 2026-12-14: "start a new fortress, unpause with no
 * orders: all seven founders walk straight into the wagon and show as sleepers"). With no hearth hall
 * the wagon is the idle goal (10 § Behavior selection, step 9), and every idle founder stood on its
 * one centre tile, inside the 3×3 wagon, drawn as hidden outlines and at night as hidden sleepers'
 * `z`s, from the first hour to the day after. Now an idle dwarf stands round the wagon, each on a tile
 * of its own within `WAGON_STAND_RADIUS` and off the wagon's footprint; it still sleeps in the wagon
 * at night when there is no bed.
 */

import { describe, expect, it } from 'vitest';
import { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { HOURS_PER_DAY, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { WAGON_STAND_RADIUS } from '@systems/dwarves/constants';

function tileOf(game: HeadlessGame, id: number): TileIndex {
  const p = game.world.entities.get(id, C.Position) as { x: number; y: number; z: number };
  return game.map.index(p.x, p.y, p.z);
}

/** Steps to the given hour of the given day after the arrival (day 0 the arrival's, which starts at `START_HOUR`). */
function stepTo(game: HeadlessGame, arrivalTick: number, day: number, hour: number): void {
  const until = arrivalTick + (day * HOURS_PER_DAY + hour - START_HOUR) * TICKS_PER_HOUR;
  game.step(until - game.world.calendar.tick);
}

describe('T-NEW founders-sleep-in-wagon: idle founders stand round the wagon, not inside it', () => {
  it('with no orders the founders idle by day round the wagon, each on its own tile, and sleep in it at night', () => {
    const game = new HeadlessGame({ seed: 't-new-founders-wagon', world: 'flat-test', embark: 'default' });
    const a = game.arrival;
    if (a === null) throw new Error('no arrival');
    const map = game.map;
    const wagonTile = map.index(a.wagon.x, a.wagon.y, a.wagon.z);
    const buildings = game.world.readers.of<BuildingsReader>('14');
    const dwarves = game.world.readers.of<DwarvesReader>('10');
    const arrivalTick = game.world.calendar.tick;
    const wagonId = buildings.at(wagonTile);
    expect(wagonId).not.toBe(0);

    const checkDay = (): void => {
      const ids = dwarves.list();
      expect(ids.length).toBe(7);
      const tiles = ids.map((id) => tileOf(game, id));
      for (const [k, id] of ids.entries()) {
        const t = tiles[k] as TileIndex;
        expect(game.world.entities.get(id, C.Brain)?.activity).not.toBe('sleep');
        // Off the wagon's footprint (the bug: every founder on its centre tile, inside it).
        expect(buildings.at(t)).toBe(0);
        expect(map.zOf(t)).toBe(a.wagon.z);
        expect(Math.max(Math.abs(map.xOf(t) - a.wagon.x), Math.abs(map.yOf(t) - a.wagon.y))).toBeLessThanOrEqual(WAGON_STAND_RADIUS);
      }
      // Each on a tile of its own.
      expect(new Set(tiles).size).toBe(ids.length);
    };

    // Noon of the arrival day, and noon of the next: idle round the wagon.
    stepTo(game, arrivalTick, 0, 12);
    checkDay();
    // At night with no bed they sleep in the wagon, on the floor of its tile (§ Sleeping): fine.
    stepTo(game, arrivalTick, 1, 2);
    const asleep = dwarves.list().filter((id) => game.world.entities.get(id, C.Brain)?.activity === 'sleep');
    expect(asleep.length).toBeGreaterThan(0);
    for (const id of asleep) expect(game.world.entities.get(id, C.Brain)?.targetTile).toBe(wagonTile);
    stepTo(game, arrivalTick, 1, 12);
    checkDay();
  }, 60_000);
});
