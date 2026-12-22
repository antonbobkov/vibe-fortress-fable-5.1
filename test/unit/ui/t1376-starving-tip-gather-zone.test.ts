/**
 * T-1376: the starving tip's ripe shrubs name the Gather zone, the standing tool that picks them
 * each time they fruit, before the one-shot designation; shrubs a Gather zone already holds are not
 * counted, since the zone marks them at the turn of the day.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function fortress(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dwarf = w.spawnDwarf({ at: w.index(10, 10, z) });
  const ui = defaultUiState(z);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const hints = new HintEngine(w.game.registry, ui, log);
  const bramble = w.game.registry.table('materials').index('bramble');
  const shrubs = [20, 21, 22, 23].map((x) => w.index(x, 20, z));
  for (const tile of shrubs) w.game.world.services.terrain.setKind(tile, TileKind.Shrub, bramble);
  const tip = (): string[] => {
    hints.onEvents([{ type: 'Starving', id: dwarf, need: 'hunger' } as GameEvent], w.readers);
    return log.lines.filter((line) => line.category === 'hint').map((line) => line.text);
  };
  return { w, shrubs, tip, dwarf: dwarf as EntityId };
}

describe('T-1376 the starving tip names the Gather zone', () => {
  it('ripe shrubs and no Gather zone: [z] then [g] first, the one-shot [d] then [g] after', () => {
    const f = fortress('t1376-tip');
    expect(f.tip()).toEqual(['☼ Dwarves are starving, and there is food at hand: 4 ripe shrubs to gather: a Gather zone ([z] then [g]) picks its shrubs each time they fruit, or [d] then [g] once.']);
  });

  it('shrubs a Gather zone holds are not counted', () => {
    const f = fortress('t1376-zone');
    f.w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'gather', tiles: f.shrubs.slice(0, 3) });
    expect(f.tip()).toEqual(['☼ Dwarves are starving, and there is food at hand: 1 ripe shrub to gather: a Gather zone ([z] then [g]) picks its shrubs each time they fruit, or [d] then [g] once.']);
  });
});
