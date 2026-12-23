/**
 * T-1478: `[x]` on a build job in Jobs cancels the plan (11 § Cancellation, `panels.md` § Jobs), so
 * the job is not made again; a job of a building that stands is cancelled alone.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { JobsSystem } from '@systems/jobs';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup() {
  const w = new TestWorld({ seed: 't1478-jobs', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { w.submit(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  f.openPanel('jobs');
  const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
  const buildJobs = () => f.jobs.allJobs(f.ctx).filter((j) => board.typeId(j) === 'build');
  return { w, f, board, buildJobs, buildings: w.readers.of<BuildingsReader>('14') };
}

describe('T-1478 [x] on a build job in Jobs', () => {
  it('cancels the plans of the row, and their jobs do not come back', () => {
    const { w, f, buildJobs, buildings } = setup();
    const at = [w.index(20, 20, z), w.index(24, 20, z)];
    for (const origin of at) w.submit({ type: 'PlaceBuilding', buildingType: 'wall', origin, orientation: 0, materialChoice: 0 });
    w.step(3);
    expect(at.map((t) => buildings.get(buildings.at(t))?.state)).toEqual(['planned', 'planned']);
    expect(buildJobs()).toHaveLength(2);
    expect(f.jobs.selectedRow(f.ctx)?.jobs).toHaveLength(2);
    f.key(press('x'));
    w.step(5);
    expect(at.map((t) => buildings.at(t))).toEqual([0, 0]);
    expect(buildJobs()).toEqual([]);
  });

  it("cancels only the job of a workshop that stands", () => {
    const { w, f, board, buildings } = setup();
    const shop = w.build('carpenter', w.index(30, 20, z), 'oak');
    const id = board.create('t1478-craft', { type: 'craft', target: { kind: 'building', ref: shop }, workTile: 'adjacent' });
    expect(f.jobs.cancel(f.ctx)).toEqual([{ type: 'CancelJob', jobId: id }]);
    expect(buildings.get(shop)?.state).toBe('built');
  });
});
