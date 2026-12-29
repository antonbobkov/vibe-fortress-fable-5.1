/** T-1838 (play-test 61), 18 § Player-facing behavior, Keep out: a beast about in a cavern where one of ours is stops the game, once a danger. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { Speed } from '@ui/status';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { G, hallOverCavern, TOP } from '../threats/hall-over-cavern';
import { keymap, press, strings } from './ui-fixture';

function setup() {
  const { w, beast } = hallOverCavern();
  w.spawnDwarf({ at: w.index(8, 12, TOP) });
  const state = { speed: 4 as Speed, centred: [] as number[] };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(G), submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; },
    pan: () => {}, changeZ: () => {}, centerOn: (x, y, z) => { state.centred.push(w.index(x, y, z)); }, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const send = (type: string, more: Record<string, unknown> = {}): void => screen.onEvents([{ type, ...more } as unknown as GameEvent]);
  /** The game runs at full speed, and a beast is told of. */
  const told = (id: EntityId): number => { state.speed = 4; send('MonsterSpawned', { id, cavern: 1, how: 'woke' }); return state.speed; };
  const day = (n: number): void => w.game.world.calendar.setTick(n * TICKS_PER_DAY);
  const ivar = (): EntityId => { const id = w.spawnDwarf({ at: w.index(52, 12, G), name: 'Ivar Boarroot' }); w.step(1); return id; };
  return { w, beast, state, screen, send, told, day, ivar, last: () => screen.log.lines.at(-1)! };
}

describe('T-1838 the cavern\'s warning leaves time to act', () => {
  it('stops the game, names who is there and shows him; the key still works, and the danger stops it no second time', () => {
    const f = setup();
    const ivar = f.ivar();
    f.day(3);
    expect(f.told(f.beast(20))).toBe(0);
    expect(f.last().text).toBe('A cave crawler is about in cavern 1, and can walk in. Ivar Boarroot is down there. [h] Nobody goes there until it is gone. [Space] goes on.');
    expect(f.screen.pinned).toBe(f.last());
    const at = f.w.game.world.entities.get(ivar, C.Position)!;
    expect(f.state.centred).toEqual([f.w.index(at.x, at.y, at.z)]);
    // The next days bring more of them, while the first is still about.
    f.day(4);
    const second = f.beast(24);
    expect(f.told(second)).toBe(4);
    f.day(5);
    f.send('HourPassed', { hour: 1 });
    expect(f.told(second)).toBe(4);
    f.screen.key(press('h'));
    f.w.step(1);
    expect(f.w.readers.of<{ keptOutOf(): readonly number[] }>('18').keptOutOf()).toEqual([1]);
  });

  it('stops it again for the next danger, once the cavern was free', () => {
    const f = setup();
    f.ivar();
    const first = f.beast(20);
    expect(f.told(first)).toBe(0);
    f.w.game.world.entities.destroy(first);
    f.w.step(1);
    f.send('HourPassed', { hour: 1 });
    f.day(6);
    expect(f.told(f.beast(20))).toBe(0);
  });

  it('runs on with nobody below, till a second beast of the day finds somebody there; and with the pauses off', () => {
    const f = setup();
    f.w.step(1);
    expect(f.told(f.beast(20))).toBe(4);
    expect(f.last().text).not.toContain('[Space]');
    f.ivar();
    expect(f.told(f.beast(24))).toBe(0);
    const g = setup();
    g.screen.settings.autoPauseDanger = false;
    g.ivar();
    expect(g.told(g.beast(20))).toBe(4);
    expect(g.last().text).toContain('Ivar Boarroot is down there.');
    expect(g.last().text).not.toContain('[Space]');
  });
});
