/**
 * T-1382: the game pauses at the first death of a fight, not at every death. Later deaths of the
 * same fight go to the log and the Alerts tab without a pause, each saying how many have fallen
 * since the pause; a death outside a fight pauses as before; a fight ends when no hostile is on the
 * map, or after a quiet day.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { CalendarReader, ReaderSet } from '@core/readers';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { FIGHT_QUIET_TICKS } from '@ui/constants';
import type { Speed } from '@ui/status';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string, dwarves = 5) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ids: EntityId[] = [];
  const names: string[] = [];
  for (let k = 0; k < dwarves; k += 1) {
    names.push(`Dwarf${String(k).padStart(2, '0')} Stone`);
    ids.push(w.spawnDwarf({ at: w.index(10 + k, 10, z), name: names[k] as string }));
  }
  const raider = w.spawnCreature('gloam_warrior', w.index(10, 14, z), 'hostile:gloam');
  // The screen's clock: the tick the readers report, moved by the test without running the world.
  const clock = { tick: w.tick };
  const calendar = new Proxy(w.readers.calendar, { get: (target, key) => key === 'tick' ? clock.tick : Reflect.get(target, key) as unknown }) as CalendarReader;
  const readers = new Proxy(w.readers, { get: (target, key) => key === 'calendar' ? calendar : Reflect.get(target, key) as unknown }) as ReaderSet;
  const layout = computeLayout(80, 42, true);
  const state = { speed: 1 as Speed };
  const host: FortressHost = {
    readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  const blow = (defender: EntityId): GameEvent => ({ type: 'AttackResolved', attackerId: raider, defenderId: defender, part: 0, damageType: 'cut', amount: 1, outcome: 'hit' } as unknown as GameEvent);
  const died = (k: number, cause = 'killed'): GameEvent => ({
    type: 'CreatureDied', id: ids[k], cause, killerId: cause === 'killed' ? raider : 0, ...(cause === 'killed' ? { killerName: 'goblin warrior' } : {}),
    tile: w.index(10 + k, 10, z), species: dwarf, name: names[k], faction: 'fortress',
  } as unknown as GameEvent);
  const texts = (): string[] => screen.log.lines.map((l) => l.text);
  const draw = (): string[] => { const s = surface(80, 42); screen.draw(s); return s.lines(); };
  return { w, screen, state, ids, names, raider, clock, blow, died, texts, draw };
}

describe('T-1382 the game pauses at the first death of a fight', () => {
  it('pauses at the first death; the later deaths of the fight count the fallen since the pause and do not pause', () => {
    const f = setup('t1382-fight');
    f.screen.onEvents([f.blow(f.ids[0] as number), f.died(0)]);
    expect(f.state.speed).toBe(0);
    const first = f.screen.pinned;
    expect(first?.text).toMatch(/^Dwarf00 Stone has been killed by/);
    expect(first?.text).not.toContain('Fallen');
    // The player reads the line and lets the fight run on.
    f.state.speed = 1;
    f.clock.tick += 100;
    f.screen.onEvents([f.blow(f.ids[1] as number), f.died(1)]);
    expect(f.state.speed).toBe(1);
    f.clock.tick += 100;
    f.screen.onEvents([f.blow(f.ids[2] as number), f.died(2, 'bled_out')]);
    expect(f.state.speed).toBe(1);
    const lines = f.screen.log.lines.filter((l) => l.severity === 'danger');
    expect(lines.map((l) => l.text)).toEqual([
      expect.stringMatching(/^Dwarf00 Stone has been killed by .*\.$/),
      expect.stringMatching(/^Dwarf01 Stone has been killed by .*\. Fallen since the pause: 1\.$/),
      'Dwarf02 Stone has bled to death. Fallen since the pause: 2.',
    ]);
    // The later deaths keep their death's key: the legend reads them as deaths.
    expect(lines.map((l) => l.key)).toEqual(['announce.died.killed_by', 'announce.died.killed_by', 'announce.died.bled_out']);
    // The strip still shows the line that paused; the later ones are in the log, newest last.
    expect(f.screen.pinned).toBe(first);
  });

  it('a death outside a fight pauses, though a raider is on the map', () => {
    const f = setup('t1382-outside');
    f.screen.onEvents([f.blow(f.ids[0] as number), f.died(0)]);
    f.state.speed = 1;
    // Hunger in the middle of the fight is no death of the fight.
    f.screen.onEvents([f.died(1, 'starvation')]);
    expect(f.state.speed).toBe(0);
    expect(f.texts()).toContain('Dwarf01 Stone has starved to death.');
    f.state.speed = 1;
    // A fight's next death is still a later one.
    f.screen.onEvents([f.blow(f.ids[2] as number), f.died(2)]);
    expect(f.state.speed).toBe(1);
    // With no blow struck, a killed dwarf is no fight's (a trap, an accident): it pauses.
    const g = setup('t1382-no-blow');
    g.screen.onEvents([g.died(0)]);
    expect(g.state.speed).toBe(0);
  });

  it('a fight ends when no hostile is on the map: the next fight pauses at its first death', () => {
    const f = setup('t1382-gone');
    f.screen.onEvents([f.blow(f.ids[0] as number), f.died(0)]);
    f.state.speed = 1;
    f.w.game.world.entities.destroy(f.raider);
    f.clock.tick += 50;
    f.screen.onEvents([{ type: 'HourPassed', hour: 1 } as GameEvent]);
    // A second raid: its first blow and its first death.
    const raider = f.w.spawnCreature('gloam_warrior', f.w.index(12, 14, z), 'hostile:gloam');
    const blow: GameEvent = { type: 'AttackResolved', attackerId: raider, defenderId: f.ids[1] as number, part: 0, damageType: 'cut', amount: 1, outcome: 'hit' } as unknown as GameEvent;
    f.screen.onEvents([blow, f.died(1, 'bled_out')]);
    expect(f.state.speed).toBe(0);
    expect(f.texts().some((t) => t.includes('Fallen'))).toBe(false);
  });

  it('a fight ends after a quiet day: the next death of the raid pauses again', () => {
    const f = setup('t1382-quiet');
    f.screen.onEvents([f.blow(f.ids[0] as number), f.died(0)]);
    f.state.speed = 1;
    f.clock.tick += FIGHT_QUIET_TICKS - 1;
    f.screen.onEvents([f.blow(f.ids[1] as number), f.died(1)]);
    expect(f.state.speed).toBe(1);
    f.clock.tick += FIGHT_QUIET_TICKS + 1;
    f.screen.onEvents([{ type: 'HourPassed', hour: 2 } as GameEvent]);
    f.screen.onEvents([f.blow(f.ids[2] as number), f.died(2)]);
    expect(f.state.speed).toBe(0);
    expect(f.texts().filter((t) => t.includes('Fallen since the pause'))).toHaveLength(1);
  });

  it('with the auto-pause off, a later death counts the fallen of the fight', () => {
    const f = setup('t1382-no-pause');
    f.screen.settings.autoPauseDanger = false;
    f.screen.onEvents([f.blow(f.ids[0] as number), f.died(0), f.blow(f.ids[1] as number), f.died(1)]);
    expect(f.state.speed).toBe(1);
    expect(f.texts().some((t) => /^Dwarf01 Stone has been killed by .*\. Fallen in this fight: 2\.$/.test(t))).toBe(true);
  });

  it('a later death of a title holder keeps its count when its titles are named', () => {
    const f = setup('t1382-titled');
    f.screen.onEvents([f.blow(f.ids[0] as number), f.died(0)]);
    f.state.speed = 1;
    f.screen.onEvents([f.blow(f.ids[1] as number), f.died(1), { type: 'TitleAssigned', title: 'thane', dwarfId: 0, previousId: f.ids[1] } as unknown as GameEvent]);
    expect(f.state.speed).toBe(1);
    expect(f.texts().some((t) => /^Dwarf01 Stone, Thane, has been killed by .*\. Fallen since the pause: 1\.$/.test(t))).toBe(true);
  });
});
