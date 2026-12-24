/**
 * Play-test 35: 69 of a season's 110 alerts were "Miasma spreads.", one for each heap and with nothing
 * named. A place has one line a day, with a count, and rot that lies beside the miasma's new tiles is
 * named (24 § Announcements and the log, Miasma).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TileIndex } from '@core/types';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function rotting() {
  const w = new TestWorld({ seed: 'miasma-one-line', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 22; x += 1) w.discover(w.index(x, y, Z));
  for (let k = 0; k < 40; k += 1) w.spawnDwarf({ at: w.index(40, 40, Z) });
  const log = new AnnouncementLog(strings, w.game.registry, { workshopIdleNotes: [], miasmaAdvised: true });
  log.register(w.game.world.registrations.announcements);
  const heap = (tile: TileIndex, material: string, n: number): void => {
    const id = w.spawnItem('raw_meat', material, tile, n);
    w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, rotStage: 2 });
  };
  const spread = (tile: TileIndex, tick: number) => log.announce({ type: 'MiasmaSpread', tiles: [tile] } as GameEvent, w.readers, tick);
  return { w, log, heap, spread };
}

describe('T-1550 miasma-one-line', () => {
  it('heap after heap in one place on one day is one line with a count; another place has its own', () => {
    const { w, log, heap, spread } = rotting();
    w.zone('stockpile', [10, 12, 14].map((x) => w.index(x, 10, Z)));
    w.zone('stockpile', [w.index(20, 20, Z)]);
    heap(w.index(10, 10, Z), 'boar_meat', 3);
    heap(w.index(12, 10, Z), 'deer_meat', 5);
    heap(w.index(14, 10, Z), 'boar_meat', 7);
    heap(w.index(20, 20, Z), 'boar_meat', 2);
    expect(spread(w.index(10, 10, Z), 100)?.folded).toBeUndefined();
    // No news, so no flash and no pause: the line grows.
    expect(spread(w.index(12, 10, Z), 200)?.folded).toBe(true);
    expect(spread(w.index(14, 10, Z), 300)?.folded).toBe(true);
    expect(spread(w.index(20, 20, Z), 400)?.folded).toBeUndefined();
    expect(log.lines.map((l) => lineText(l, strings).replace(/ \([A-Za-z]+\)/, ''))).toEqual([
      '! Miasma spreads from 7 rotten boar meat in Stockpile #1. ×3',
      '! Miasma spreads from 2 rotten boar meat in Stockpile #2.',
    ]);
    // The next day the place's line goes on, marked with its days.
    spread(w.index(10, 10, Z), 100 + TICKS_PER_DAY);
    spread(w.index(12, 10, Z), 200 + TICKS_PER_DAY);
    expect(log.lines.length).toBe(2);
    expect(lineText(log.lines[1]!, strings)).toMatch(/^! Miasma spreads from 5 rotten deer meat in Stockpile #1.*\. \(2 days\)$/);
  });

  it('rot beside the new tiles is named, where the line said only "Miasma spreads."', () => {
    const { w, heap, spread } = rotting();
    w.zone('stockpile', [w.index(10, 10, Z)]);
    heap(w.index(10, 10, Z), 'boar_meat', 3);
    expect(spread(w.index(11, 10, Z), 100)?.line.text).toMatch(/^Miasma spreads from 3 rotten boar meat in Stockpile #1/);
  });
});
