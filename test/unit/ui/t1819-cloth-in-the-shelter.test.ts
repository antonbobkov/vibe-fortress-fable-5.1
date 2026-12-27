/** T-1819: Military says before the doors are locked whether whoever bleeds in the shelter can be bandaged, and a hospital outside the doors says so. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { outsideTheDoors, shelterCloth } from '@ui/shelter-cloth';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

/** A wall across the map with a door at (40, 20) that locks on alert, the hearth hall north of it, two dwarves within. */
function halves(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 0; x < w.map.w; x += 1) if (x !== 40) w.game.world.services.terrain.setKind(w.index(x, 20, z), TileKind.Wall, granite);
  const door = w.build('door', w.index(40, 20, z), 'oak');
  w.build('hearth', w.index(40, 16, z), 'granite');
  expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  for (const k of [0, 1]) w.spawnDwarf({ at: w.index(38 + k, 17, z) });
  const square = (x: number, y: number): TileIndex[] => [0, 1, 2, 3].map((k) => w.index(x + (k % 2), y + (k >> 1), z));
  const layout = computeLayout(100, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c),
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  screen.openPanel('military');
  const sidebar = (): string => { const s = surface(100, 60); screen.draw(s); return s.lines().map((l) => l.split('│')[1] ?? '').join(' ').replace(/\s+/g, ' '); };
  return { w, door, square, sidebar };
}

describe('T-1819 the cloth on the wrong side of the door', () => {
  it('Military says it while there is none, while it lies outside, before the doors shut and after; not with a piece inside', () => {
    const { w, door, sidebar } = halves('t1819-military');
    w.step(1);
    expect(sidebar()).toContain('No bandage or cloth in the fortress: whoever bleeds cannot be bandaged.');
    w.spawnItem('cloth', 'wool', w.index(46, 26, z), 3);
    expect(shelterCloth(w.readers)).toBe('outside');
    expect(sidebar()).toContain('No bandage or cloth in the shelter: whoever bleeds behind the shut doors cannot be bandaged. Keep some in a hospital inside them.');
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.until(() => w.readers.of<BuildingsReader>('14').mechanismState(door) === 'locked', ALERT_LOCK_GRACE_TICKS + 2 * TICKS_PER_HOUR);
    expect(sidebar()).toContain('No bandage or cloth in the shelter: it lies outside the locked doors, and whoever bleeds in here cannot be bandaged.');
    w.spawnItem('cloth', 'wool', w.index(44, 14, z), 1);
    expect(shelterCloth(w.readers)).toBe('inside');
    expect(sidebar()).not.toContain('No bandage');
  });

  it('a hospital outside the doors is told apart from one inside', () => {
    const { w, square } = halves('t1819-hospital');
    w.step(1);
    const out = square(50, 30);
    const within = square(50, 12);
    const at = (tiles: TileIndex[]): boolean => outsideTheDoors(w.readers, w.zone('hospital', tiles) as EntityId, tiles);
    expect(at(out)).toBe(true);
    expect(at(within)).toBe(false);
  });
});
