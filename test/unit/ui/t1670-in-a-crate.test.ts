import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { computeLayout } from '@render/cellbuffer';
import { AnnouncementLog } from '@ui/announcements';
import { drawAnimalsPanel, tameDetail } from '@ui/panels/animals';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import type { AnimalsReader } from '@systems/animals';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

/** T-1670: the starving line and the Animals panel say that an animal is still in its crate, not how much grass there is. */
const z = FLAT_TEST_SURFACE_Z;

it('a cow in its crate: the alert, the Pasture column and the line under the list', () => {
  const w = new TestWorld({ seed: 't1670-ui', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const cow = w.spawnTame('cow', w.index(20, 20, z), { sex: 0 });
  const crate = w.spawnItem('cage', 'iron', w.index(20, 20, z));
  ent.add(cow, C.Creature, { ...ent.get(cow, C.Creature)!, cagedIn: crate });
  w.items.setOccupant?.(crate, cow);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const said = (): string | undefined => log.announce({ type: 'AnimalStarving', id: cow }, w.readers, w.tick)?.line.text;
  // T-1792: with no pasture on the map there is none to give.
  expect(said()).toBe('The cow is starving in its crate, and there is no pasture: draw one on grass, [z] [p].');
  const pasture = w.zone('pasture', Array.from({ length: 51 }, (_, n) => w.index(30 + (n % 17), 30 + Math.floor(n / 17), z)));
  expect(said()).toBe('The cow is starving in its crate. Give it a pasture: [n] [p].');
  expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: cow, zoneId: pasture }).ok).toBe(true);
  expect(said()).toBe('The cow is starving in its crate: no dwarf with animal care has let it out yet.');

  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: () => {},
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  f.openPanel('animals');
  const s = surface(36, 24);
  drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 24 }, f.animals, f.ctx);
  expect(s.lines().find((l) => l.includes('cow'))).toMatch(/cow +crate /);
  expect(tameDetail(f.ctx, w.readers.of<AnimalsReader>('08'), [cow])).toContain('1 cow · in a crate · pasture #1');
});

it('play-test 48: the hall\'s own animal that starves in its crate stands on no tile, and has its line; a stranger\'s has none', () => {
  const w = new TestWorld({ seed: 't48-crate', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const sheep = w.game.registry.table('creatures').index('sheep');
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const died = (faction: string): ReturnType<AnnouncementLog['announce']> =>
    log.announce({ type: 'CreatureDied', id: 900, name: '', species: sheep, faction, cause: 'starvation', killerId: 0, tile: -1 } as never, w.readers, w.tick);
  expect(died('wild')).toBeNull();
  const told = died('fortress');
  expect(told?.line.text).toBe('A sheep has starved to death.');
  expect(told?.line.focus).toBeUndefined();
});
