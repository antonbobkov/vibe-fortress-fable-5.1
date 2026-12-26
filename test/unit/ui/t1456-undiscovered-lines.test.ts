/**
 * T-1456, while there (`reports/audits/2026-12-22-playtest-30.md`, finding 2): an unbreached
 * cavern's crawlers drowned and rotted, and the log told of it, the miasma "in the halls", while
 * the cavern was all undiscovered. A death or a miasma on a tile the player has not discovered has
 * no line (24 § Announcements and the log).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function announcer(w: TestWorld): AnnouncementLog {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log;
}

/** A tile the player has not discovered, indoors (where an item's place reads "the halls"). */
function hidden(w: TestWorld, x: number, y: number): TileIndex {
  const tile = w.index(x, y, Z);
  w.map.setFlag(tile, TileFlag.Discovered, false);
  w.map.setFlag(tile, TileFlag.Outdoor, false);
  return tile;
}

describe('T-1456 no line for a death or a miasma on an undiscovered tile', () => {
  it('a cave crawler drowned on an undiscovered tile has no line; on a discovered one it has', () => {
    const w = world('t1456-death');
    const log = announcer(w);
    const species = w.game.registry.table('creatures').index('cave_crawler');
    const died = (tile: TileIndex, id: number): GameEvent =>
      ({ type: 'CreatureDied', id, cause: 'drowned', killerId: 0, tile, species, name: '', faction: 'wild', petOf: 0, wornItems: [] }) as unknown as GameEvent;
    expect(log.announce(died(hidden(w, 20, 20), 90001), w.readers, 100)).toBeNull();
    const seen = log.announce(died(w.index(21, 20, Z), 90002), w.readers, 200);
    expect(seen?.line.text).toMatch(/drowned/);
    expect(log.lines.filter((l) => l.text.includes('drowned'))).toHaveLength(1);
  });

  it('miasma over undiscovered tiles only has no line, and rot on them is never named "in the halls"', () => {
    const w = world('t1456-miasma');
    const tile = hidden(w, 12, 12);
    w.forceTemperature(tile, 20);
    w.spawnItem('plant_food', 'turnip', tile, 20);
    w.step(20 * TICKS_PER_DAY + TICKS_PER_HOUR);
    const log = announcer(w);
    expect(log.announce({ type: 'MiasmaSpread', tiles: [tile] } as GameEvent, w.readers, w.tick)).toBeNull();
    // Spread onto a discovered tile too: the hidden rot is not named, and a line that could not name it would help nobody (T-1699).
    w.map.setFlag(w.index(13, 12, Z), TileFlag.Outdoor, false);
    expect(log.announce({ type: 'MiasmaSpread', tiles: [tile, w.index(13, 12, Z)] } as GameEvent, w.readers, w.tick + 1)).toBeNull();
  });
});
