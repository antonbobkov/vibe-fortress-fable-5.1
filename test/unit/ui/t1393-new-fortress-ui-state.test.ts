/**
 * T-1393: play-test 28 played three fortresses in one session; the first admitted patients, and
 * the next two had "No hospital" from Spring 2 with seven dwarves and no wound. A new fortress
 * (`resetHints`, on a new embark and on a load with no `ui` section) keeps nothing of the one before
 * it: its first patient, its deepsilver found, and every other field of its UI state but the view
 * (24 § State).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, resetFortressState, type UiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => w.submit(cmd),
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return { w, screen: new FortressScreen(host, keymap, strings) };
}

/** A day passes: the screen's log lines of it (the hospital's alert is asked on `DayPassed`). */
function day(w: TestWorld, screen: FortressScreen): string[] {
  const logged = screen.log.lines.length;
  w.step(1);
  screen.onEvents([{ type: 'DayPassed' }]);
  return screen.log.lines.slice(logged).map((l) => l.text);
}

describe('T-1393 a new fortress keeps nothing of the one before it', () => {
  it('an earlier fortress\'s patient does not bring "No hospital" to the next one', () => {
    const { w, screen } = setup('t1393-hospital');
    // The fortress before admitted a patient: the alert holds in it.
    screen.ui.patientSeen = true;
    expect(day(w, screen).some((t) => t.startsWith('No hospital'))).toBe(true);
    // A new embark: seven dwarves, no wound, no patient.
    screen.resetHints();
    expect(screen.ui.patientSeen).toBe(false);
    expect(day(w, screen).some((t) => t.startsWith('No hospital'))).toBe(false);
    expect(day(w, screen).some((t) => t.startsWith('No hospital'))).toBe(false);
  });

  it('nor its deepsilver found, its hints, or any other field but the view', () => {
    const { screen } = setup('t1393-fields');
    const ui = screen.ui;
    Object.assign(ui, {
      camX: 12, camY: 7, zoom: 2, panel: 'stocks', overlays: ['zones'], cursor: { x: 3, y: 4 },
      deepFound: true, patientSeen: true, wildlifeAlerted: true, miasmaAdvised: true, waterFroze: true,
      hintsShown: ['hint_food'], hintPending: ['hint_beds'], hintBareSince: [[1, 2]], hintUnreachableSince: [[3, 4]],
      hintWalks: { beds: [1], food: [2] }, foodTold: { food: 40, tick: 50 }, workshopIdleNotes: [9], breaches: [[1, 99]],
    } satisfies Partial<UiState>);
    screen.resetHints();
    const fresh = defaultUiState(ui.z);
    const view = ['camX', 'camY', 'z', 'zoom', 'panel', 'sidebar', 'overlays', 'cursor', 'mark'];
    for (const key of Object.keys(fresh) as (keyof UiState)[]) {
      if (view.includes(key)) continue;
      expect([key, ui[key]]).toEqual([key, fresh[key]]);
    }
    // The view stays where it is: the embark centres it.
    expect([ui.camX, ui.camY, ui.zoom, ui.panel, ui.overlays, ui.cursor]).toEqual([12, 7, 2, 'stocks', ['zones'], { x: 3, y: 4 }]);
  });

  it('a field it clears is a new list, not the default\'s shared one', () => {
    const ui = defaultUiState(Z);
    resetFortressState(ui);
    ui.hintsShown.push('hint_food');
    expect(defaultUiState(Z).hintsShown).toEqual([]);
  });
});
