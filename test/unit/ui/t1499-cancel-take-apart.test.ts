/**
 * `[x]` on a take-apart job in Jobs takes the building's mark with the job (11 § Cancellation), so the
 * job is not made again; and a coffin that holds a body no longer offers `[w] keep for` (`panels.md`
 * § Building), which `AssignCoffin` refuses.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { computeLayout } from '@render/cellbuffer';
import { JobsSystem } from '@systems/jobs';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { w.submit(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return { w, f: new FortressScreen(host, keymap, strings) };
}

describe('[x] on a take-apart job in Jobs', () => {
  it('leaves the building standing and unmarked, and the job does not come back until it is marked again', () => {
    const { w, f } = setup('cancel-take-apart');
    f.openPanel('jobs');
    const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
    const jobs = () => f.jobs.allJobs(f.ctx).filter((j) => board.typeId(j) === 'deconstruct');
    const bed = w.build('bed', w.index(30, 20, z), 'oak');
    w.submit({ type: 'DeconstructBuilding', buildingId: bed });
    w.step(3);
    expect(jobs()).toHaveLength(1);
    f.key(press('x'));
    w.step(5);
    expect(jobs()).toEqual([]);
    const b = w.game.world.entities.get(bed, C.Building);
    expect([b?.state, b?.settings['deconstruct']]).toEqual(['built', undefined]);
    w.submit({ type: 'DeconstructBuilding', buildingId: bed });
    w.step(3);
    expect(jobs()).toHaveLength(1);
  });
});

describe('the panel of a coffin', () => {
  it('offers [w] keep for while it is free, and not once it holds a body', () => {
    const { w, f } = setup('coffin-keep-for');
    const coffin = w.build('coffin', w.index(30, 20, z), 'granite');
    f.building.open(coffin);
    const offered = () => f.building.lines(f.ctx).some((l) => l.key === 'w');
    expect(offered()).toBe(true);
    const b = w.game.world.entities.get(coffin, C.Building)!;
    w.game.world.entities.add(coffin, C.Building, { ...b, settings: { ...b.settings, occupantId: 12345 } });
    expect(f.building.lines(f.ctx).some((l) => l.text === strings.get('ui.building.coffin_holds'))).toBe(true);
    expect(offered()).toBe(false);
  });
});
