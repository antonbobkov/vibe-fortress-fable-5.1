/** 21 § Arrival: newcomers who find no way in wait, with every wave after them, and the player is told. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { ImmigrationReader } from '@systems/immigration/reader';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

/** Seven dwarves behind a wall with no gate, two ticks before Year 1's first wave. */
function walled(): TestWorld {
  const w = new TestWorld({ seed: 'shut-out', world: 'flat-test', embark: 'none', startTick: 28 * TICKS_PER_DAY - 2, spec: { ...FLAT_TEST_SPEC, peril: 0, traits: [] } });
  for (let d = -5; d <= 5; d += 1) for (const [x, y] of [[43 + d + 5, 43], [43 + d + 5, 53], [43, 43 + d + 5], [53, 43 + d + 5]] as const) w.carve(w.index(x, y, z), TileKind.Wall);
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  return w;
}

describe('newcomers and a hall with no way in', () => {
  it('say so once, are in the panel, and come when there is one', () => {
    const w = walled();
    w.step(300);
    // A gate shut for an hour or two is not worth a word.
    expect(w.events('ImmigrantsWaiting')).toHaveLength(0);
    w.step(TICKS_PER_DAY);
    const said = w.events('ImmigrantsWaiting');
    expect(said).toHaveLength(1);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(said[0]!, w.readers, w.tick)?.line.text).toBe('Newcomers are on the road, and find no way in: nothing leads from the edge of the map to your hall.');
    const waiting = { count: said[0]!['count'], kind: 'no_way' };
    expect(w.readers.of<ImmigrationReader>('21').waiting()).toEqual(waiting);
    expect(roundTrip(w.game).game.world.readers.of<ImmigrationReader>('21').waiting()).toEqual(waiting);
    expect(w.events('ImmigrantsArrived')).toHaveLength(0);
    w.carve(w.index(48, 43, z), TileKind.Floor);
    w.until(() => w.events('ImmigrantsArrived').length > 0, 1000);
    expect(w.readers.of<ImmigrationReader>('21').waiting()).toBeNull();
  });
});
