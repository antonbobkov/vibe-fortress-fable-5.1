/**
 * T-1322: the Civilizations panel's requests editor closes with the panel, `Esc` in it closes the
 * editor and leaves the panel open, and `[d]` and `[t]` keep their panel meaning there
 * (`panels.md` § Civilizations).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

function setup(seed: string): FortressScreen {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(FLAT_TEST_SURFACE_Z), submit: () => {},
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  f.key(press('c'));
  expect(f.ui.panel).toBe('civilizations');
  return f;
}

describe('T-1322 the requests editor does not outlive the Civilizations panel', () => {
  it('closing the panel with the editor open closes the editor: the panel reopens on its list and [d] opens the depot', () => {
    const f = setup('t1322-close');
    f.key(press('a'));
    expect(f.civilizations.choosingRequest).toBe(true);
    f.key(press('c'));
    expect(f.ui.panel).toBeNull();
    f.key(press('c'));
    expect(f.ui.panel).toBe('civilizations');
    expect(f.civilizations.choosingRequest).toBe(false);
    f.key(press('d'));
    expect(f.ui.panel).toBe('depot');
  });

  it('Esc in the editor closes the editor only, and the panel keeps its keys', () => {
    const f = setup('t1322-esc');
    f.key(press('+'));
    expect(f.civilizations.choosingRequest).toBe(true);
    f.key(press('Esc'));
    expect(f.civilizations.choosingRequest).toBe(false);
    expect(f.ui.panel).toBe('civilizations');
    // A second Esc closes the panel, as from its list.
    f.key(press('Esc'));
    expect(f.ui.panel).toBeNull();
  });

  it('[d] in the editor opens the depot panel, not Designate, and leaves no editor behind', () => {
    const f = setup('t1322-depot');
    f.key(press('a'));
    expect(f.civilizations.choosingRequest).toBe(true);
    f.key(press('d'));
    expect(f.ui.panel).toBe('depot');
    expect(f.tool.active).toBe(false);
    expect(f.civilizations.choosingRequest).toBe(false);
  });
});
