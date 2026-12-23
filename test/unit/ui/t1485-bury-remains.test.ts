/**
 * T-1485: a stranger's remains (14 § Burial, Remains): Look's `[b] bury` orders and withdraws, the order survives a
 * save, a nameless skull is no remains, and the coffin says who is in it.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(120, 60, true);

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const skull = w.spawnItem('skull', 'skull_bone', w.index(30, 30, z));
  const plain = w.spawnItem('skull', 'skull_bone', w.index(32, 30, z));
  w.game.world.services.items?.setName?.(skull, 'Hrolf Notchbrow');
  w.step(1);
  const f = new FortressScreen(host, keymap, strings);
  const text = (): string => {
    const s = surface(120, 60);
    f.draw(s);
    return s.lines().join('\n');
  };
  return { w, f, sent, skull, plain, text, buildings: w.readers.of<BuildingsReader>('14') };
}

describe('T-1485 the order to bury a stranger\'s remains', () => {
  it('Look names the skull after him; [b] orders its burial, says what it waits for, and withdraws it', () => {
    const { f, sent, skull, text, buildings } = setup('t1485-look');
    f.openTarget({ kind: 'item', id: skull });
    expect(text()).toContain('the skull of Hrolf Notchbrow');
    expect(text()).toContain('[b] bury');
    expect(f.key(press('b'))).toBe(true);
    expect(sent).toEqual([{ type: 'BuryRemains', itemId: skull }]);
    expect(f.ui.panel).toBe('look');
    expect(text()).toContain('To be buried: waiting for a free coffin');
    f.key(press('b'));
    expect(sent[1]).toEqual({ type: 'BuryRemains', itemId: skull, cancel: true });
    expect(buildings.remainsOrdered(skull)).toBeNull();
    expect(text()).not.toContain('To be buried');
  });

  it('a nameless skull is no remains: no action in Look, and the command is refused', () => {
    const { w, f, plain, text, buildings } = setup('t1485-plain');
    f.openTarget({ kind: 'item', id: plain });
    expect(text()).not.toContain('[b] bury');
    expect(buildings.isRemains(plain)).toBe(false);
    expect(w.game.world.applyCommand({ type: 'BuryRemains', itemId: plain })).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(w.game.world.applyCommand({ type: 'BuryRemains', itemId: 99999 })).toEqual({ ok: false, reason: 'not_found' });
  });

  it('withdrawn before anyone has begun, the coffin is free again; a coffin kept for a dwarf since is not taken; the order plays on from a save', () => {
    const { w, skull, buildings } = setup('t1485-save');
    const urist = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Urist' });
    w.step(1);
    const apply = (cmd: Command): unknown => w.game.world.applyCommand(cmd);
    expect(apply({ type: 'SetLabor', dwarfId: urist, labor: 'hauling', on: false })).toEqual({ ok: true });
    const coffin = w.build('coffin', w.index(34, 34, z), 'granite');
    apply({ type: 'BuryRemains', itemId: skull });
    w.until(() => buildings.remainsOrdered(skull) === 'ready', 60);
    expect(apply({ type: 'BuryRemains', itemId: skull, cancel: true })).toEqual({ ok: true });
    w.step(20);
    expect(w.events('JobCancelled')).toHaveLength(1);
    apply({ type: 'BuryRemains', itemId: skull });
    w.until(() => buildings.remainsOrdered(skull) === 'ready', 60);
    apply({ type: 'AssignCoffin', coffinId: coffin, dwarfId: urist });
    w.until(() => buildings.remainsOrdered(skull) === 'waiting', 60);
    const loaded = roundTrip(w.game).game;
    expect(loaded.hash()).toBe(w.game.hash());
    expect(loaded.world.readers.of<BuildingsReader>('14').remainsOrdered(skull)).toBe('waiting');
  });

  it('buried: the log names him and the coffin says who it holds', () => {
    const { w, f, skull, text } = setup('t1485-buried');
    w.spawnDwarf({ at: w.index(28, 30, z) });
    const coffin = w.build('coffin', w.index(34, 34, z), 'granite');
    w.game.world.applyCommand({ type: 'BuryRemains', itemId: skull });
    w.until(() => w.events('RemainsBuried').length > 0, 1500);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(w.events('RemainsBuried')[0]!, w.readers, w.tick)?.line.text).toBe('The skull of Hrolf Notchbrow is buried.');
    f.openTarget({ kind: 'building', id: coffin });
    expect(text()).toContain('Holds Hrolf Notchbrow, a stranger');
  });
});
