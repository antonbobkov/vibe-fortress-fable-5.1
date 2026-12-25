import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { BuildingsReader } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/**
 * T-1608: in play-test 40 a lever pulled before its link was done stood out of step with its bridge,
 * and with a ram at the door the next pull moved nothing and said nothing (19 § Levers).
 */
const Z = 32;

function gate(): { w: TestWorld; lever: number; state: (id: number) => string; pull: () => void } {
  const w = new TestWorld({ seed: 't1608', world: 'flat-test', embark: 'none' });
  const lever = w.build('lever', w.index(40, 40, Z), 'granite');
  w.spawnDwarf({ at: w.index(41, 40, Z), skills: { mechanics: 8 } });
  const state = (id: number): string => w.readers.of<BuildingsReader>('14').mechanismState(id);
  let pulls = 0;
  const pull = (): void => {
    expect(w.game.world.applyCommand({ type: 'PullLever', leverId: lever })).toEqual({ ok: true });
    pulls += 1;
    w.until(() => w.events('MechanismTriggered').filter((e) => e['sourceId'] === lever).length === pulls, 600);
    w.step(110);
  };
  return { w, lever, state, pull };
}

function link(w: TestWorld, lever: number, targets: readonly number[]): void {
  const b = w.game.world.entities.get(lever, C.Building)!;
  w.game.world.entities.add(lever, C.Building, { ...b, linkedIds: [...targets].sort((a, c) => a - c) });
}

describe('T-1608 a pull turns over what the lever is linked to', () => {
  it('a lever pulled before its link is done raises the bridge at the next pull', () => {
    const { w, lever, state, pull } = gate();
    const bridge = w.build('drawbridge', w.index(50, 40, Z), 'granite');
    pull();
    expect(state(lever)).toBe('on');
    expect(w.events('LeverIdle').map((e) => e['linked'])).toEqual([false]);
    const log = new AnnouncementLog(strings, w.game.registry, defaultUiState(Z));
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(w.events('LeverIdle')[0]!, w.readers, w.tick)?.line.text).toBe('Lever #1 was pulled. Nothing moved: it is linked to nothing.');
    w.spawnItem('mechanism', 'granite', w.index(42, 41, Z));
    for (const id of w.game.world.entities.with(C.Labors)) w.setLabor(id, 'mechanics', true);
    expect(w.game.world.applyCommand({ type: 'LinkMechanism', sourceId: lever, targetId: bridge })).toEqual({ ok: true });
    w.until(() => w.readers.of<BuildingsReader>('14').get(lever)?.linkedIds.includes(bridge) === true, 2000);
    expect([state(lever), state(bridge)]).toEqual(['on', 'lowered']);
    pull();
    expect(state(bridge)).toBe('raised');
    pull();
    expect(state(bridge)).toBe('lowered');
    expect(w.events('LeverIdle')).toHaveLength(1);
  });

  it('a raised bridge and a shut floodgate are out of step: the gate opens first, then turn over together', () => {
    const { w, lever, state, pull } = gate();
    const bridge = w.build('drawbridge', w.index(50, 40, Z), 'granite');
    const gateway = w.build('floodgate_building', w.index(46, 46, Z), 'granite');
    link(w, lever, [bridge]);
    pull();
    link(w, lever, [bridge, gateway]);
    expect([state(bridge), state(gateway)]).toEqual(['raised', 'closed']);
    pull();
    expect([state(bridge), state(gateway)]).toEqual(['raised', 'open']);
    pull();
    expect([state(bridge), state(gateway)]).toEqual(['lowered', 'closed']);
  });

  it('a second pull while the first is on its way turns it back', () => {
    const { w, lever, state } = gate();
    const bridge = w.build('drawbridge', w.index(50, 40, Z), 'granite');
    link(w, lever, [bridge]);
    const pulls = (): number => w.events('MechanismTriggered').length;
    for (const n of [1, 2]) {
      expect(w.game.world.applyCommand({ type: 'PullLever', leverId: lever })).toEqual({ ok: true });
      w.until(() => pulls() === n, 600);
    }
    expect(w.events('MechanismTriggered').map((e) => e['on'])).toEqual([true, false]);
    w.step(220);
    expect(state(bridge)).toBe('lowered');
  });

  it('an empty cage has nothing to let out, and the pull says so', () => {
    const { w, lever, pull } = gate();
    link(w, lever, [w.build('cage_building', w.index(46, 46, Z), 'oak')]);
    pull();
    expect(w.events('LeverIdle').map((e) => e['linked'])).toEqual([true]);
  });
});
