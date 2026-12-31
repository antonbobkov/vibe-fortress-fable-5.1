/**
 * T-1888: squads whose posts lie behind a hatch or a door that locks on the alert are told of in the log, in one line for an alarm.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

/** A hall north of a wall whose one door locks on the alert, two squads in it, and their post beyond the door. */
function hall(seed: string, names = ['The Cold Bolts', 'The Iron Shields']) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 0; x < w.map.w; x += 1) if (x !== 40) w.game.world.services.terrain.setKind(w.index(x, 30, Z), TileKind.Wall, granite);
  w.build('hearth', w.index(40, 14, Z), 'granite');
  const door = w.build('door', w.index(40, 30, Z), 'oak');
  expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squads: EntityId[] = [];
  const members: EntityId[] = [];
  names.forEach((name, k) => {
    w.submit({ type: 'CreateSquad', name });
    w.step(1);
    const squadId = combat.squads().find((s) => s.name === name)?.id ?? 0;
    const id = w.spawnDwarf({ at: w.index(36 + 2 * k, 18, Z), ageYears: 40 });
    members.push(id);
    for (const cmd of [{ type: 'SetSquadMembers', squadId, members: [id] }, { type: 'SetSquadMode', squadId, mode: 'off' }, { type: 'SetSquadStation', squadId, tile: w.index(40, 40, Z) }] as const) {
      expect(w.game.world.applyCommand(cmd).ok).toBe(true);
    }
    squads.push(squadId);
  });
  const layout = computeLayout(120, 42, true);
  const state = { speed: 1 };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c),
    speed: () => 1, setSpeed: (s) => { state.speed = s; }, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  screen.onEvents([]);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  /** Soldiers kept in the hall while the door still stands open. */
  const step = (n: number): void => { for (let t = 0; t < n; t += 1) { members.forEach((id, k) => { w.game.movement.teleport(id, w.index(36 + 2 * k, 18, Z)); }); w.step(1); } };
  const alert = (level: 'calm' | 'watchful' | 'hearth'): void => {
    expect(w.game.world.applyCommand({ type: 'SetAlert', level }).ok).toBe(true);
    step(2);
  };
  const alarm = (): void => {
    alert('hearth');
    for (let t = 0; t < ALERT_LOCK_GRACE_TICKS + 2 * TICKS_PER_HOUR && w.readers.of<BuildingsReader>('14').mechanismState(door) !== 'locked'; t += 1) step(1);
    expect(w.readers.of<BuildingsReader>('14').mechanismState(door)).toBe('locked');
    step(2 * TICKS_PER_HOUR);
  };
  const told = () => screen.log.lines.filter((l) => l.key?.startsWith('announce.post_cut_off') === true);
  return { w, screen, state, door, squads, alert, alarm, step, told };
}

describe('T-1888 squads cut off from their posts', () => {
  it('one line for the alarm names both squads, the door and the key; the next alarm has its own', () => {
    const f = hall('t1888-two');
    f.alarm();
    expect(f.told().map((l) => [l.severity, l.text])).toEqual([['alert', 'The Cold Bolts and The Iron Shields cannot get to their posts: the south door is locked. [m] [1] opens it.']]);
    expect(f.told()[0]?.focus).toBe(f.w.index(40, 30, Z));
    f.step(3 * TICKS_PER_HOUR);
    expect(f.told()).toHaveLength(1);
    f.alert('calm');
    f.alarm();
    expect(f.told().reduce((n, l) => n + l.count, 0)).toBe(2);
  });

  it('a squad posted out there later joins the line, and one with its post in the hall is not named', () => {
    const f = hall('t1888-later');
    const [first, second] = f.squads as [EntityId, EntityId];
    expect(f.w.game.world.applyCommand({ type: 'SetSquadStation', squadId: second, tile: f.w.index(44, 20, Z) }).ok).toBe(true);
    f.alarm();
    expect(first).toBeLessThan(second);
    expect(f.told().map((l) => l.text)).toEqual(['The Cold Bolts cannot get to its post: the south door is locked. [m] [1] opens it.']);
    expect(f.w.game.world.applyCommand({ type: 'SetSquadStation', squadId: second, tile: f.w.index(44, 40, Z) }).ok).toBe(true);
    f.step(TICKS_PER_HOUR + 1);
    expect(f.told().map((l) => l.text)).toEqual(['The Cold Bolts and The Iron Shields cannot get to their posts: the south door is locked. [m] [1] opens it.']);
  });

  it('a squad on hold keeps its post with a kill order given, and is named; one that pursues goes for the kill', () => {
    const f = hall('t1888-kill');
    const foe = f.w.spawnCreature('gloam_warrior', f.w.index(100, 44, Z), 'hostile:gloam');
    f.squads.forEach((squadId, k) => {
      expect(f.w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: k === 0 ? 'hold' : 'pursue' }).ok).toBe(true);
      expect(f.w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: foe } }).ok).toBe(true);
    });
    f.alarm();
    expect(f.told().map((l) => l.text)).toEqual(['The Cold Bolts cannot get to its post: the south door is locked. [m] [1] opens it.']);
  });

  it('a fortress loaded under the alert is not told again', () => {
    const f = hall('t1888-load');
    f.alarm();
    const lines = [...f.screen.log.lines];
    f.screen.resetSession();
    f.screen.log.lines.push(...lines);
    f.step(2 * TICKS_PER_HOUR);
    expect(f.told()).toHaveLength(1);
  });

  it('a fortress loaded in a new alarm is told of it, whatever an earlier alarm said', () => {
    const f = hall('t1888-load-next');
    f.alarm();
    f.alert('calm');
    f.step(TICKS_PER_HOUR);
    f.alert('hearth');
    const lines = [...f.screen.log.lines];
    expect(f.told().reduce((n, l) => n + l.count, 0)).toBe(1);
    f.screen.resetSession();
    f.screen.log.lines.push(...lines);
    f.step(ALERT_LOCK_GRACE_TICKS + 3 * TICKS_PER_HOUR);
    expect(f.told().reduce((n, l) => n + l.count, 0)).toBe(2);
  });

  it('a squad that has got to its post since is no longer named when another joins the line', () => {
    const f = hall('t1888-there');
    const [first, second] = f.squads as [EntityId, EntityId];
    expect(f.w.game.world.applyCommand({ type: 'SetSquadStation', squadId: second, tile: f.w.index(44, 20, Z) }).ok).toBe(true);
    f.alarm();
    expect(f.told().map((l) => l.text)).toEqual(['The Cold Bolts cannot get to its post: the south door is locked. [m] [1] opens it.']);
    // The first is given a post in the hall, the second one beyond the door.
    expect(f.w.game.world.applyCommand({ type: 'SetSquadStation', squadId: first, tile: f.w.index(44, 20, Z) }).ok).toBe(true);
    expect(f.w.game.world.applyCommand({ type: 'SetSquadStation', squadId: second, tile: f.w.index(44, 40, Z) }).ok).toBe(true);
    f.step(TICKS_PER_HOUR + 1);
    expect(f.told().map((l) => l.text)).toEqual(['The Iron Shields cannot get to its post: the south door is locked. [m] [1] opens it.']);
  });

  it('a squad with half its members at the post is not cut off from it', () => {
    const f = hall('t1888-half', ['The Cold Bolts']);
    const squadId = f.squads[0] as EntityId;
    const there = f.w.spawnDwarf({ at: f.w.index(40, 40, Z), ageYears: 40 });
    const { members } = f.w.readers.of<CombatReader>('16').squad(squadId)!;
    expect(f.w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [...members, there] }).ok).toBe(true);
    f.alarm();
    expect(f.w.readers.pathing.labelOf(f.w.index(40, 40, Z), 'walker')).not.toBe(f.w.readers.pathing.labelOf(f.w.index(36, 18, Z), 'walker'));
    expect(f.told()).toHaveLength(0);
  });
});
