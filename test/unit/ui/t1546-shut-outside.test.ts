/**
 * T-1546 (play-test 35, finding 5): three dwarves, the Thane among them, stood outside the player's own new
 * wall before a raid, and nothing said so. When a wall, a door or a lock closes the last way in, an alert
 * names those it leaves outside, once for each closing, and the build tool counts them before the wall is placed.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { mayPart, sealedBy } from '@ui/seal-check';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

/** A wall across the map at y 20 with gaps at `gaps`, the hearth north of it, one dwarf home and `out` south of it; none of them moves. */
function fort(seed: string, gaps: readonly number[], out: readonly string[], home: readonly string[] = ['Asa Forgehall']) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 0; x < w.map.w; x += 1) if (!gaps.includes(x)) w.game.world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
  w.build('hearth', w.index(40, 14, Z), 'granite');
  const still = (id: EntityId): EntityId => { w.game.world.entities.add(id, C.Brain, { ...w.game.world.entities.get(id, C.Brain)!, behavior: 'idle' }); return id; };
  const inside = home.map((name, k) => still(w.spawnDwarf({ at: w.index(38 + k, 12, Z), name })));
  const outside = out.map((name, k) => still(w.spawnDwarf({ at: w.index(50 + k, 40, Z), name })));
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, keymap, strings);
  w.step(1);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  const put = (): void => { outside.forEach((id, k) => { if (w.game.world.entities.alive(id)) w.game.movement.teleport(id, w.index(50 + k, 40, Z)); }); };
  // Kept from walking in, so that the alert's grace runs out on them.
  const hold = (ticks: number): void => { for (let k = 0; k < ticks; k += 4) { put(); w.step(4); } };
  const lines = (): string[] => screen.log.lines.filter((l) => l.key?.startsWith('announce.shut_out') === true).map((l) => l.text);
  return { w, inside, outside, screen, lines, put, hold };
}

describe('T-1546 the dwarves shut outside are named', () => {
  it('a wall that closes the only way in names them, the titled first, and goes to them', () => {
    const f = fort('t1546-wall', [40], ['Jarl Stormfist', 'Dain Pinehammer']);
    expect(f.w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: f.outside[1] as EntityId, title: 'thane' })).toMatchObject({ ok: true });
    f.put();
    f.w.build('wall', f.w.index(40, 20, Z), 'granite');
    f.w.step(1);
    expect(f.lines()).toHaveLength(1);
    expect(f.lines()[0]).toMatch(/^Dain Pinehammer \(Thane\) and Jarl Stormfist are shut outside, at \(\d+,\d+,z32\) and near: open a way in for them\.$/);
    const line = f.screen.log.lines.find((l) => l.key === 'announce.shut_out.near');
    expect(line?.severity).toBe('alert');
    expect(line?.subject).toBe(f.outside[1]);
    f.w.step(120);
    expect(f.lines()).toHaveLength(1);
  });

  it('says nothing while there is a second way in, nor of a soldier under orders', () => {
    const two = fort('t1546-two', [40, 60], ['Jarl Stormfist']);
    two.w.build('wall', two.w.index(40, 20, Z), 'granite');
    two.w.step(1);
    expect(two.lines()).toEqual([]);
    const squad = fort('t1546-squad', [40], ['Jarl Stormfist']);
    squad.w.game.world.entities.add(squad.outside[0] as EntityId, C.Soldier, { squadId: 0, onDuty: true } as never);
    squad.w.build('wall', squad.w.index(40, 20, Z), 'granite');
    squad.w.step(1);
    expect(squad.lines()).toEqual([]);
  });

  it('a door locked by hand tells once for each closing, and names what to unlock', () => {
    const f = fort('t1546-door', [40], ['Jarl Stormfist']);
    const door = f.w.build('door', f.w.index(40, 20, Z), 'oak');
    f.w.step(1);
    expect(f.lines()).toEqual([]);
    const mode = (to: 'locked' | 'open'): void => { f.put(); f.w.submit({ type: 'SetDoorMode', buildingId: door, mode: to }); f.w.step(12); };
    mode('locked');
    expect(f.lines()).toHaveLength(1);
    expect(f.lines()[0]).toMatch(/^Jarl Stormfist is shut outside, at \(\d+,\d+,z32\): unlock Door #1 to let them in\.$/);
    mode('locked');
    f.w.step(60);
    const told = (): number => f.screen.log.lines.filter((l) => l.key === 'announce.shut_out.one').reduce((n, l) => n + l.count, 0);
    expect(told()).toBe(1);
    mode('open');
    mode('locked');
    expect(told()).toBe(2);
  });

  it('an alert\'s lock behind the last one in says nothing, and with every dwarf outside the older line stands alone', () => {
    const lock = (f: ReturnType<typeof fort>): void => {
      const door = f.w.build('door', f.w.index(40, 20, Z), 'oak');
      expect(f.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
      f.w.step(1);
      expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
      f.hold(ALERT_LOCK_GRACE_TICKS + 120);
    };
    const inside = fort('t1546-last-in', [40], []);
    lock(inside);
    expect(inside.lines()).toEqual([]);
    const none = fort('t1546-all-out', [40], ['Jarl Stormfist'], []);
    lock(none);
    expect(none.screen.log.lines.filter((l) => l.key === 'announce.fortress_shut_out')).toHaveLength(1);
    expect(none.lines()).toEqual([]);
  });

  it('both doors of an airlock locked at once by the alert name the one left outside', () => {
    const f = fort('t1546-airlock', [40], ['Jarl Stormfist']);
    const granite = f.w.game.registry.table('materials').index('granite');
    for (const [x, y] of [[39, 19], [41, 19], [39, 18], [41, 18]] as const) f.w.game.world.services.terrain.setKind(f.w.index(x, y, Z), TileKind.Wall, granite);
    for (const y of [20, 18]) {
      const door = f.w.build('door', f.w.index(40, y, Z), 'oak');
      expect(f.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
    }
    f.w.step(1);
    expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    f.hold(ALERT_LOCK_GRACE_TICKS + 120);
    expect(f.lines()).toHaveLength(1);
    expect(f.lines()[0]).toMatch(/^Jarl Stormfist is shut outside, at \(\d+,\d+,z32\): \[m\] \[1\] opens Door #[12] for them\.$/);
  });

  it('T-1557: a soldier sent out is named once it is wounded, once for each closing', () => {
    const f = fort('t1557-soldier', [40], ['Knud Coldward']);
    const knud = f.outside[0] as EntityId;
    const e = f.w.game.world.entities;
    expect(f.w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard', leaderId: knud }).ok).toBe(true);
    const door = f.w.build('door', f.w.index(40, 20, Z), 'oak');
    expect(f.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
    f.w.step(1);
    expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    f.hold(ALERT_LOCK_GRACE_TICKS + 120);
    expect(f.w.readers.of<BuildingsReader>('14').mechanismState(door)).toBe('locked');
    expect(f.lines()).toEqual([]);
    f.w.game.world.emit({ type: 'DamageDealt', defenderId: knud, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 9 });
    f.hold(60);
    expect(e.has(knud, C.Patient)).toBe(true);
    expect(f.lines()).toHaveLength(1);
    expect(f.lines()[0]).toMatch(/^Knud Coldward is wounded and shut outside, at \(\d+,\d+,z32\): \[m\] \[1\] opens Door #1 for them\.$/);
    expect(f.screen.log.lines.find((l) => l.key === 'announce.shut_out.wounded')?.count).toBe(1);
  });

  it('the build tool counts them before the click, and looks no farther than the tile on open ground', () => {
    const f = fort('t1546-preview', [40], ['Jarl Stormfist', 'Dain Pinehammer']);
    f.w.map.setFlag(f.w.index(40, 20, Z), TileFlag.Discovered, true);
    expect(sealedBy(f.w.readers, [f.w.index(40, 20, Z)])).toEqual({ ids: [], out: f.outside, home: 'hall' });
    expect(mayPart(f.w.readers, [f.w.index(40, 20, Z)])).toBe(true);
    expect(mayPart(f.w.readers, [f.w.index(30, 30, Z)])).toBe(false);
    f.screen.openPanel('build');
    f.screen.build.choose('c');
    f.screen.build.list.selected = f.screen.build.rows(f.screen.ctx).findIndex((row) => row.id === 'wall');
    f.screen.build.arm();
    f.screen.ui.cursor = { x: 40, y: 20 };
    expect(f.screen.statusRow2()).toContain('Wall · shuts 2 dwarves out');
    f.screen.place({ x: 40, y: 20, z: Z });
    expect(f.screen.log.lines.at(-1)?.text).toMatch(/shuts 2 dwarves out, at \(\d+,\d+,z32\)$/);
  });
});
