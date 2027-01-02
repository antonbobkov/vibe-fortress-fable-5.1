/**
 * T-1971, 24 § Announcements and the log: a letter that a line offers as the game stops for it is the main screen's, whatever
 * panel is open; the player's own typing and the panel's own keys that the line names after it are left alone.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { FORTRESS_PANEL_KEYS, type KeySpec } from '@ui/keymap';
import { offeredKeys } from '@ui/offered-keys';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { Speed } from '@ui/status';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const state = { speed: 4 as Speed, centred: [] as number[] };
  const layout = computeLayout(160, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; },
    pan: () => {}, changeZ: () => {}, centerOn: (x, y, z) => { state.centred.push(w.index(x, y, z)); }, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  return { w, state, screen, ui: host.ui };
}
const ev = (e: Record<string, unknown>): GameEvent => e as unknown as GameEvent;

/** A hall called to its midwinter feast at `hall`, with a soldier and the panel of `key` open. */
function feast(key: string) {
  const f = setup(`t1971-${key}`);
  const hall = f.w.index(40, 30, Z);
  const orm = f.w.spawnDwarf({ at: f.w.index(10, 10, Z), name: 'Orm Grimwall' });
  f.w.step(1);
  const { entities } = f.w.game.world;
  entities.add(orm, C.Brain, { ...entities.get(orm, C.Brain)!, activity: 'feast', targetTile: hall });
  Object.assign(f.w.readers.of<object>('10'), { feasting: () => ({ until: 1e9, guests: [], tile: hall }), midwinter: () => null });
  f.screen.key(press(key));
  f.screen.onEvents([ev({ type: 'MidwinterCalled', hall: 1, tile: hall })]);
  expect(f.screen.log.lines.at(-1)!.text).toContain('[v] watch, [Space] go on.');
  expect(f.state.speed).toBe(0);
  return f;
}

describe('T-1971 the key a line offers as the game stops', () => {
  for (const [name, key] of [['units', 'u'], ['military', 'm']] as const) {
    it(`[v] shows the hall with ${name} open`, () => {
      const f = feast(key);
      expect(f.ui.panel).toBe(name);
      f.state.centred.length = 0;
      expect(f.screen.key(press('v'))).toBe(true);
      expect(f.state.centred).toHaveLength(1);
      expect(f.ui.panel).toBeNull();
    });
  }

  it('is the panel\'s own again after another key or a click', () => {
    for (const first of [(f: ReturnType<typeof feast>) => void f.screen.key(press('ArrowDown')), (f: ReturnType<typeof feast>) => f.screen.pointerDown({ col: 60, row: 30, button: 1 } as never)]) {
      const f = feast('m');
      first(f);
      f.state.centred.length = 0;
      f.screen.key(press('v'));
      expect(f.ui.panel).toBe('military');
      expect(f.state.centred).toEqual([]);
    }
  });

  it('a panel the line names opens over another, and stays when it is open', () => {
    for (const from of ['o', 'm']) {
      const f = setup(`t1971-panel-${from}`);
      f.w.spawnDwarf({ at: f.w.index(10, 10, Z) });
      f.w.step(1);
      f.screen.key(press(from));
      const line = f.screen.log.append('danger', 'The cloth is outside: [m] [1] opens the doors.', f.w.tick);
      (f.screen as unknown as { hold(l: typeof line): void }).hold(line);
      f.screen.key(press('m'));
      expect([from, f.ui.panel]).toEqual([from, 'military']);
    }
  });

  it('a word being typed keeps its letters', () => {
    const f = setup('t1971-typing');
    f.w.step(1);
    f.screen.key(press('s'));
    f.screen.stocks.filter.focused = true;
    const line = f.screen.log.append('danger', 'It burns. [v] watch.', f.w.tick);
    (f.screen as unknown as { hold(l: typeof line): void }).hold(line);
    f.screen.key(press('v'));
    expect([f.ui.panel, f.screen.stocks.filter.value]).toEqual(['stocks', 'v']);
  });
});

it('T-1971 a line offers its first keys, not those of the panel it names first', () => {
  const opens = (spec: KeySpec): boolean => FORTRESS_PANEL_KEYS.some((p) => p.key === spec.key);
  const keys = (text: string): string[] => offeredKeys(text, opens).map((spec) => spec.key);
  expect(keys(' [v] watch, [Space] go on.')).toEqual(['v', 'Space']);
  expect(keys('[m] [3] sends the civilians to shelter, Active [v] wakes the squads.')).toEqual(['m']);
  expect(keys('In Jobs [j], [p] makes a job sooner.')).toEqual(['j']);
  expect(keys('The beast is in [m]. [x] Leave her there.')).toEqual(['m', 'x']);
  expect(keys('[m] then [3] locks the doors; burn them [b > Special].')).toEqual(['m', 'b']);
});
