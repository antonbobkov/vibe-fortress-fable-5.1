/** T-1534: under the Hearth alert the Military panel names the squads that still chase foes outside (`panels.md` § Military). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

describe('T-1534 squads on pursue under Hearth', () => {
  it('are named with the key that holds them, and no longer once they hold', () => {
    const w = new TestWorld({ seed: 't1534', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (const [k, name] of ['The Hearthguard', 'The Cold Bolts'].entries()) {
      const id = w.spawnDwarf({ at: w.index(10 + k, 10, Z) });
      w.game.world.applyCommand({ type: 'CreateSquad', name });
      w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: w.readers.of<CombatReader>('16').squads()[k]!.id, members: [id] });
    }
    const layout = computeLayout(100, 60, true);
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => { w.submit(c); },
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => layout, precondition: () => false,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
      prompt: () => {}, laborManager: () => {},
    };
    const screen = new FortressScreen(host, keymap, strings);
    const panel = (): string => { const s = surface(100, 60); screen.draw(s); return s.lines().map((l) => l.split('│')[1] ?? '').join(' ').replace(/\s+/g, ' '); };
    screen.openPanel('military');
    expect(panel()).not.toContain('foes they see outside');
    screen.key(press('3'));
    w.step(1);
    expect(panel()).toContain('Under Hearth The Hearthguard and The Cold Bolts still chase the foes they see outside: [i] holds them at their post. They go out to nobody who is fought there: a kill order sends them, [S-k].');
    screen.key(press('i'));
    w.step(1);
    expect(panel()).toContain('Under Hearth The Cold Bolts still chases the foes it sees outside: [i] holds it at its post. It goes out to nobody who is fought there: a kill order sends it, [S-k].');
  });
});
