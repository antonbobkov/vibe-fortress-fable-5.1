/**
 * T-1699 (play-test 48): a want that stays is told on the day it begins and on the third day, and then stands in the
 * Jobs panel; the hall's rot is told seldom, and with the cure that helps; a kitchen's stale food is eaten first.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { computeLayout } from '@render/cellbuffer';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const day = (n: number): number => (10 + n) * TICKS_PER_DAY;

describe('T-1699 a want that stays', () => {
  it('two weeks without a hospital: told on the first and the third day, one line that says where it waits', () => {
    const w = world('t1699-hospital');
    for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const told: number[] = [];
    for (let n = 0; n < 14; n += 1) {
      log.append('note', `Note of day ${n}.`, day(n));
      const done = log.hospitalAlert(w.readers, day(n), true);
      expect(done).not.toBeNull();
      if (log.lines.at(-1) === done?.line) told.push(n + 1);
    }
    expect(told).toEqual([1, 3]);
    const lines = log.lines.filter((l) => l.key === 'announce.no_hospital');
    expect(lines.map((l) => lineText(l, strings))).toEqual(['! No hospital: [z] [o] makes one. It waits in Jobs [j]. (14 days)']);
    // A save keeps the run: the day after the load goes on with it.
    const again = new AnnouncementLog(strings, w.game.registry);
    again.register(w.game.world.registrations.announcements);
    again.lines.push(...fromSaved(defaultUiState(Z), toSaved(defaultUiState(Z), log.lines)));
    again.hospitalAlert(w.readers, day(14), true);
    expect(again.lines.filter((l) => l.key === 'announce.no_hospital').map((l) => l.days)).toEqual([15]);
  });

  it('stands in the Jobs panel while it lasts, and writes nothing into the log', () => {
    const w = world('t1699-jobs');
    for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    const ui = defaultUiState(Z);
    ui.patientSeen = true;
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui, submit: () => {}, speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {},
      centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => computeLayout(200, 60, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    const f = new FortressScreen(host, keymap, strings);
    f.openPanel('jobs');
    const shown = (): string => {
      const s = surface(200, 60);
      f.draw(s);
      return s.lines().join('\n');
    };
    const text = shown();
    expect(text).toContain('Waits for you: 1');
    expect(text).toContain('No hospital: [z] [o] makes one.');
    expect(f.log.lines).toEqual([]);
    // A hospital made is gone from it at once, not at the next midnight.
    const id = w.zone('hospital', [w.index(30, 30, Z)]);
    f.onEvents([{ type: 'ZoneChanged', id } as never]);
    expect(shown()).not.toContain('No hospital');
  });

  it('of the food lying in a kitchen the stale is eaten before the fresh', () => {
    const w = world('t1699-leftovers');
    const kitchen = w.build('kitchen', w.index(20, 20, Z));
    w.step(1);
    const tiles = w.game.world.entities.get(kitchen, C.Building)!.footprint;
    const fresh = w.spawnItem('easy_meal', 'turnip', tiles[0]!, 4);
    const stale = w.spawnItem('easy_meal', 'turnip', tiles[2]!, 4);
    w.game.world.entities.add(stale, C.Item, { ...w.game.world.entities.get(stale, C.Item)!, rotStage: 1 });
    const dwarf = w.spawnDwarf({ at: w.index(18, 20, Z) });
    w.setNeed(dwarf, 'hunger', 85);
    const units = (): number[] => [fresh, stale].map((id) => w.game.world.entities.get(id, C.Item)?.count ?? 0);
    w.until(() => units().join() !== '4,4', TICKS_PER_DAY);
    expect(units()).toEqual([4, 3]);
  });
});
