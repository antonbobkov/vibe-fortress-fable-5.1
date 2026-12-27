/**
 * T-1444 (play-test 29): in a raid the log said "Hospital #1 (ui.stockpile.preset.hospital) is full.":
 * a hospital keeps a stockpile filter for its supplies, which equals 13's `hospital` preset, and the
 * full note named that preset, which has no name because the Preset list never offers it. A zone that
 * is not a stockpile is named by its zone name alone now, and a stockpile names only the presets the
 * list offers (a filter equal to the hospital's reads Custom).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { hospitalFilter } from '@systems/items/stockpiles';
import { AnnouncementLog } from '@ui/announcements';
import { STOCKPILE_PRESET_ORDER, stockpileName, stockpilePresetName } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const full = (id: EntityId): GameEvent => ({ type: 'StockpileFull', id }) as unknown as GameEvent;

describe('T-1444 a full hospital is named by its zone name, with no string key', () => {
  it('"Hospital #1 is full."', () => {
    const w = new TestWorld({ seed: 't1444-hospital', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const hospital = w.zone('hospital', [w.index(30, 30, z), w.index(31, 30, z)]);
    w.step(1);
    // The hospital's supplies filter is the `hospital` preset: the one the Preset list leaves out.
    const filter = w.readers.of<{ stockpile(id: EntityId): { filter: ReturnType<typeof hospitalFilter> } | undefined }>('13').stockpile(hospital)?.filter;
    expect(filter?.categories).toEqual(hospitalFilter().categories);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    Object.assign(w.readers.of<object>('13'), { waitsForRoom: () => true }); // T-1793: something lies outside for want of its room.
    const text = log.announce(full(hospital), w.readers, 100)?.line.text;
    expect(text).toBe('Hospital #1 is full.');
    expect(text).not.toContain('ui.');
    expect(stockpileName({ readers: w.readers, strings }, hospital)).toBe('Hospital #1');
  });

  it('a stockpile whose filter equals the hospital\'s reads Custom', () => {
    const w = new TestWorld({ seed: 't1444-custom', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    expect(stockpilePresetName(strings, hospitalFilter())).toBe('Custom');
    const pile = w.zone('stockpile', [w.index(30, 30, z)]);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: hospitalFilter() })).toMatchObject({ ok: true });
    expect(stockpileName({ readers: w.readers, strings }, pile)).toBe('Stockpile #1 (Custom)');
  });

  it('every preset the list offers has its name', () => {
    expect(STOCKPILE_PRESET_ORDER).not.toContain('hospital');
    for (const id of STOCKPILE_PRESET_ORDER) expect(strings.has(`ui.stockpile.preset.${id}`), id).toBe(true);
  });
});
