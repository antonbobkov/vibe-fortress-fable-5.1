/**
 * T-1477: in play-test 31 walls planned over the drop of a slope sat "no path" for days, and the
 * help blamed water, undug rock or something shut. A job with nothing to stand on beside it on its
 * level says so; one with ground beside it keeps the water, door and rock line (`panels.md` § Jobs).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { JobsReader } from '@systems/jobs';
import { jobBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

describe('T-1477 the no-path help of a wall with nothing to stand on beside it', () => {
  it('a wall over open air names the footing; a wall on the ground keeps the water, door and rock line', () => {
    const w = new TestWorld({ seed: 't1477-footing', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => w.submit(cmd),
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    const place = (at: TileIndex): void => {
      expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: at, orientation: 0, materialChoice: 0, priority: 4 }).ok).toBe(true);
    };
    // A level up from the flat ground is open air: a wall there is held by the ground under it.
    const air = w.index(20, 20, z + 1);
    const ground = w.index(30, 20, z);
    place(air);
    place(ground);
    const jobs = w.readers.of<JobsReader>('11');
    w.until(() => jobs.list().length >= 2, 200);
    const job = (at: TileIndex) => jobs.list().find((j) => j.data['anchorTile'] === at);
    const overAir = job(air);
    const onGround = job(ground);
    expect(overAir).toBeDefined();
    expect(onGround).toBeDefined();
    if (overAir === undefined || onGround === undefined) return;
    expect(jobs.standTiles(overAir.id)).toEqual([]);
    expect(jobs.standTiles(onGround.id).length).toBeGreaterThan(0);
    expect(jobBlockText(screen.ctx, { ...overAir, blockedReason: 'unreachable' }).long)
      .toBe('No path: nothing to stand on beside it. Build a floor next to it first, or plan it on the ground.');
    expect(jobBlockText(screen.ctx, { ...onGround, blockedReason: 'unreachable' }).long).toContain('undug rock or something shut');
  });
});
