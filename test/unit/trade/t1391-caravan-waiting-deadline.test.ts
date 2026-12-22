/**
 * T-1391: play-test 28's first caravan waited at the edge for a depot and left after three days
 * with no warning. The waiting line says how long it waits, the day before it gives up it says it
 * leaves tomorrow (once), and the Civilizations panel says where it waits and for how long
 * (20 § Movement step 2).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { DEPOT_WAIT_DAYS, type TradeReader } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { drawCivilizationsPanel, TRADE_CIVILIZATIONS } from '@ui/panels/civilizations';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from '../ui/ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => w.submit(cmd),
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  return { w, log, f, trade: w.readers.of<TradeReader>('20') };
}

function panel(f: FortressScreen): string {
  const s = surface(36, 40);
  drawCivilizationsPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, f.civilizations, f.ctx, () => {});
  return s.lines().map((line) => line.trim()).join(' ');
}

describe('T-1391 a caravan waiting at the edge for a depot says when it leaves', () => {
  it('the waiting line names the days, the day before it gives up it says so once, and then it leaves', () => {
    const { w, log, trade } = setup('t1391-warn');
    w.until(() => w.events('CaravanWaiting').length > 0, 20 * TICKS_PER_DAY);
    const waiting = w.events('CaravanWaiting')[0] as GameEvent;
    // The event was seen at the end of the tick it came on.
    const waitedFrom = w.tick - 1;
    expect(waiting['days']).toBe(DEPOT_WAIT_DAYS);
    const civ = (waiting['civ'] as string) === 'hillfolk' ? 'Hillfolk' : String(waiting['civ']);
    expect(log.announce(waiting, w.readers, w.tick)?.line.text).toBe(`The ${civ} caravan waits at the edge for a trade depot: it leaves in 3 days.`);
    expect(trade.activeCaravan()).toMatchObject({ state: 'waiting', daysRemaining: DEPOT_WAIT_DAYS, edge: 'n' });

    // Not before its last day.
    w.step((DEPOT_WAIT_DAYS - 1) * TICKS_PER_DAY - 1);
    expect(w.events('CaravanLeaving')).toHaveLength(0);
    w.until(() => w.events('CaravanLeaving').length > 0, 2 * TICKS_PER_DAY);
    const leaving = w.events('CaravanLeaving')[0] as GameEvent;
    expect(leaving).toMatchObject({ civ: waiting['civ'], partyId: waiting['partyId'], reason: 'waiting' });
    expect(w.tick - waitedFrom).toBeGreaterThanOrEqual((DEPOT_WAIT_DAYS - 1) * TICKS_PER_DAY);
    expect(trade.activeCaravan()).toMatchObject({ state: 'waiting', daysRemaining: 1 });
    const line = log.announce(leaving, w.readers, w.tick);
    expect(line?.line.text).toBe(`The ${civ} caravan leaves tomorrow: build a trade depot it can reach.`);
    expect(line?.severity).toBe('alert');

    // It leaves the next day, with no second warning.
    w.until(() => w.events('CaravanDeparted').length > 0, 2 * TICKS_PER_DAY);
    expect(w.events('CaravanDeparted')[0]?.['reason']).toBe('no_depot');
    expect(w.tick - waitedFrom).toBe(DEPOT_WAIT_DAYS * TICKS_PER_DAY);
    expect(w.events('CaravanLeaving')).toHaveLength(1);
  });

  it('a caravan that finds a depot in time is never told it leaves tomorrow', () => {
    const { w, trade } = setup('t1391-found');
    w.until(() => w.events('CaravanWaiting').length > 0, 20 * TICKS_PER_DAY);
    w.build('trade_depot', w.index(45, 8, z), 'granite');
    w.step(TICKS_PER_DAY + 1);
    expect(trade.activeCaravan()?.state).not.toBe('waiting');
    w.step(3 * TICKS_PER_DAY);
    expect(w.events('CaravanLeaving').filter((e) => e['reason'] === 'waiting')).toHaveLength(0);
  });

  it('the Civilizations panel says where the caravan waits and how long it has left', () => {
    const { w, f, trade } = setup('t1391-panel');
    w.until(() => w.events('CaravanWaiting').length > 0, 20 * TICKS_PER_DAY);
    f.openPanel('civilizations');
    f.civilizations.selected = TRADE_CIVILIZATIONS.indexOf(trade.activeCaravan()!.civ);
    expect(panel(f)).toContain('Waiting at the north edge for a trade depot: leaves in 3 days.');
    w.step(2 * TICKS_PER_DAY);
    expect(panel(f)).toContain('Waiting at the north edge for a trade depot: leaves in 1 day.');
  });
});
