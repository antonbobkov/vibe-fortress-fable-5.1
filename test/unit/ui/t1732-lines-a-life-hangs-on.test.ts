/**
 * T-1732 (play-test 50): three lines on which a life hung went by like any other. The wounded shut outside is a danger line and
 * stops the clock, once in a fight for each alert; the stranger's knock stops it once; an ambush says on whom and where. The player's two
 * auto-pause settings rule all of them. T-1733: the restless dead of an old battlefield are told of on the first night of an autumn.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { Speed } from '@ui/status';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const state = { speed: 4 as Speed, centred: [] as number[] };
  const layout = computeLayout(120, 42, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => { w.submit(c); },
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; },
    pan: () => {}, changeZ: () => {}, centerOn: (x, y, z) => { state.centred.push(w.index(x, y, z)); }, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  screen.onEvents([]);
  return { w, state, host, screen };
}
const event = (e: Record<string, unknown>): GameEvent => e as unknown as GameEvent;

describe('T-1732 the wounded shut outside', () => {
  /** A dwarf out in the open behind a wall across the map, whose one door is then locked. */
  function shut(seed: string, danger = true, more: readonly string[] = []) {
    const f = setup(seed);
    const { w } = f;
    const granite = w.game.registry.table('materials').index('granite');
    for (let x = 0; x < w.map.w; x += 1) if (x !== 40) w.game.world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
    w.build('hearth', w.index(40, 14, Z), 'granite');
    const still = (id: EntityId): EntityId => { w.game.world.entities.add(id, C.Brain, { ...w.game.world.entities.get(id, C.Brain)!, behavior: 'idle' }); return id; };
    still(w.spawnDwarf({ at: w.index(38, 12, Z), name: 'Asa Forgehall' }));
    const jarl = still(w.spawnDwarf({ at: w.index(50, 40, Z), name: 'Jarl Stormfist' }));
    const others = more.map((name, k) => still(w.spawnDwarf({ at: w.index(54 + 2 * k, 40, Z), name })));
    const door = w.build('door', w.index(40, 20, Z), 'oak');
    w.step(1);
    f.screen.settings.autoPauseDanger = danger;
    w.game.world.onEvents((batch) => f.screen.onEvents(batch));
    const step = (n: number): void => { for (let k = 0; k < n; k += 1) { w.game.movement.teleport(jarl, w.index(50, 40, Z)); others.forEach((id, i) => { w.game.movement.teleport(id, w.index(54 + 2 * i, 40, Z)); }); w.step(1); } };
    w.submit({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    step(12);
    const told = f.state.speed;
    w.game.world.emit(event({ type: 'DamageDealt', defenderId: jarl, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 9 }));
    step(60);
    return { ...f, step, jarl, others, told, line: f.screen.log.lines.filter((l) => l.key === 'announce.shut_out.wounded') };
  }

  it('unhurt he is an alert and the clock runs on; wounded he is told of again, in red, and it stops, once', () => {
    const f = shut('t1732-door');
    expect(f.screen.log.lines.some((l) => l.key === 'announce.shut_out.one' && l.severity === 'alert')).toBe(true);
    expect(f.told).toBe(4);
    expect(f.line.map((l) => [l.severity, l.count, l.subject])).toEqual([['danger', 1, f.jarl]]);
    expect(f.line[0]!.text).toContain('Jarl Stormfist is wounded and shut outside, at (50,40,z32): unlock Door #1 to let them in.');
    expect(f.state.speed).toBe(0);
    f.state.speed = 4;
    f.w.game.world.emit(event({ type: 'PatientAdmitted', id: f.jarl }));
    f.step(4);
    expect(f.state.speed).toBe(4);
  });

  it('in a fight the first of them stops it and the others go to the log, until the alert changes (T-1889)', () => {
    const f = shut('t1732-fight', true, ['Dain Pinehammer', 'Orm Ashbrow', 'Lida Deepdelve']);
    const beast = f.w.spawnCreature('blind_stalker', f.w.index(100, 60, Z), 'hostile:cavern');
    f.screen.onEvents([event({ type: 'AttackResolved', attackerId: beast, defenderId: f.jarl, part: 0, damageType: 'cut', amount: 1, outcome: 'hit' })]);
    const wounded = (id: EntityId | undefined): number => {
      f.state.speed = 4;
      f.screen.onEvents([event({ type: 'PatientAdmitted', id })]);
      return f.state.speed;
    };
    expect(wounded(f.others[0])).toBe(0);
    expect(wounded(f.others[1])).toBe(4);
    expect(f.screen.log.lines.filter((l) => l.severity === 'danger' && l.text.startsWith('Orm Ashbrow is wounded and shut outside'))).toHaveLength(1);
    f.screen.onEvents([event({ type: 'AlertChanged', from: 'calm', to: 'hearth' })]);
    expect(wounded(f.others[2])).toBe(0);
  });

  it('with auto-pause on danger off the line is there and the clock runs on', () => {
    const f = shut('t1732-door-off', false);
    expect(f.line).toHaveLength(1);
    expect(f.state.speed).toBe(4);
  });
});

describe('T-1732 an ambush says on whom and where', () => {
  it('a dwarf by name and place, our raiders on the road, and a tile alone', () => {
    const { w, host, screen } = setup('t1732-ambush');
    w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' });
    const ketil = w.spawnDwarf({ at: w.index(52, 38, Z), name: 'Ketil Forgeroot' });
    const tile = w.index(52, 38, Z);
    const say = (fields: Record<string, unknown>, readers: ReaderSet = host.readers): string | undefined =>
      screen.log.announce(event({ type: 'AmbushSprung', partyId: 0, ...fields }), readers, w.tick)?.line.text;
    expect(say({ tile, onId: ketil })).toBe('An ambush has been sprung on Ketil Forgeroot, at (52,38,z32)!');
    expect(say({ tile })).toBe('An ambush has been sprung at (52,38,z32)!');
    const road = (state: string, way: string): ReaderSet => Object.assign(Object.create(host.readers) as ReaderSet, {
      has: (key: string) => key === '27' || host.readers.has(key as never),
      of: (key: string) => (key === '27' ? { current: () => ({ state, order: { way }, members: [ketil], hands: [] }) } : host.readers.of(key as never)),
    });
    expect(say({ tile, onId: ketil }, road('returning', 'storm'))).toBe('An ambush has been sprung on our raiders, coming home, at (52,38,z32)!');
    expect(say({ tile, onId: ketil }, road('leaving', 'scout'))).toBe('An ambush has been sprung on our scouts, on their way out, at (52,38,z32)!');
  });
});

describe('T-1733 the restless dead of an old battlefield', () => {
  const dusk = (day: number): number => (2 * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY + 20 * TICKS_PER_HOUR;

  it('are told of on the first night of the autumn, how many and where, and no more until one has a dwarf in reach', () => {
    const { w, host, screen } = setup('t1733-autumn');
    const vera = w.spawnDwarf({ at: w.index(30, 6, Z), name: 'Vera Runeshield' });
    const night = (day: number, more: Record<string, unknown> = {}): string | undefined =>
      screen.log.announce(event({ type: 'RestlessRose', count: 5, tile: w.index(40, 4, Z), ...more }), host.readers, dusk(day))?.line.text;
    expect(night(1)).toBe('Five restless dead are up on the old battlefield, to the north. They go no farther than 7 tiles from where they rose, and fall at dawn. So it will be every night until winter.');
    for (let day = 2; day <= DAYS_PER_SEASON; day += 1) expect(night(day)).toBeUndefined();
    const near = (tick: number): string | undefined => screen.log.announce(event({ type: 'RestlessNear', id: 999, targetId: vera, tile: w.index(30, 6, Z) }), host.readers, tick)?.line.text;
    expect(near(dusk(3))).toBe('A restless dead has Vera Runeshield in reach, at (30,6,z32).');
    expect(near(dusk(3) + 8 * TICKS_PER_HOUR)).toBeUndefined();
    expect(near(dusk(4))).toBeDefined();
  });
});

describe('a dwarf bleeds and there is no bandage or cloth (play-test 61)', () => {
  const play = (seed: string, danger: boolean, alert: boolean) => {
    const f = setup(seed);
    f.screen.settings.autoPauseDanger = danger;
    f.screen.settings.autoPauseAlert = alert;
    const [asa, jarl] = [f.w.spawnDwarf({ at: f.w.index(20, 20, Z), name: 'Asa Forgehall' }), f.w.spawnDwarf({ at: f.w.index(24, 20, Z), name: 'Jarl Stormfist' })] as const;
    f.w.game.world.onEvents((batch) => f.screen.onEvents(batch));
    /** A cut, and the speed five ticks after it. */
    const cut = (id: EntityId): number => {
      f.state.speed = 4;
      f.w.game.world.emit(event({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 9 }));
      f.w.step(5);
      return f.state.speed;
    };
    return { ...f, asa, jarl, cut };
  };

  it('stops the clock once for each of the wounded, by either auto-pause setting, and shows the line and the place', () => {
    const f = play('bleeding-stops', true, false);
    expect(f.cut(f.asa)).toBe(0);
    expect(f.screen.log.lines.some((l) => l.text.startsWith('Asa Forgehall is bleeding and there is no bandage or cloth'))).toBe(true);
    expect(f.state.centred).toContain(f.w.index(20, 20, Z));
    // Another dwarf stops it too, though the day's line only grows; a second cut of the first does not.
    expect(f.cut(f.jarl)).toBe(0);
    expect(f.cut(f.asa)).toBe(4);
    const g = play('bleeding-alert', false, true);
    expect(g.cut(g.asa)).toBe(0);
  });

  it('with both settings off the clock runs on', () => {
    const f = play('bleeding-off', false, false);
    expect(f.cut(f.asa)).toBe(4);
  });
});
