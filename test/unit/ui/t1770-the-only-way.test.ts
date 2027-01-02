/**
 * T-1770 (the daily life review): a weapon rack set in the only doorway of the store rooms shut half the hall from its
 * drink, and the first word of it was a dwarf dying of thirst two days later. The build tool says what a placement
 * shuts off, and within the hour one line names the thing that keeps dwarves from the stores.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { unitsActivity } from '@ui/panels/units';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { isCutOff } from '@ui/shut-in';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const TOP = FLAT_TEST_SURFACE_Z;
const Z = TOP - 7;

/** Past the build tool's `SEAL_PREVIEW_TICKS`: it looks anew. */
const SEAL = 60;

/** A hall in the rock with its hearth, x 30..50, y 40..44, a doorway at (51,42) and a store room behind it, x 52..55, with the drink and the food. */
function hall(seed: string, names: readonly string[] = ['Dain Pinehammer']) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(30, 40, Z, 21, 5);
  w.digRoom(51, 42, Z, 1, 1);
  w.digRoom(52, 40, Z, 4, 5);
  for (let x = 29; x <= 57; x += 1) for (let y = 39; y <= 46; y += 1) w.discover(w.index(x, y, Z));
  w.build('hearth', w.index(34, 42, Z), 'granite');
  const ids = names.map((name, k) => w.spawnDwarf({ at: w.index(36 + k, 41, Z), name }));
  w.spawnItem('drink', 'ale', w.index(54, 41, Z), 20);
  w.spawnItem('easy_meal', 'granite', w.index(54, 43, Z), 20);
  const screenOf = () => {
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.submit(cmd); },
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(160, 42, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    return new FortressScreen(host, keymap, strings);
  };
  const screen = screenOf();
  w.step(1);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  /** Time passes with every dwarf held where it stood. */
  const hold = (ticks: number): void => {
    const at = ids.map((id) => ({ ...w.game.world.entities.get(id, C.Position)! }));
    for (let k = 0; k < ticks; k += 2) { ids.forEach((id, n) => { const p = at[n]!; w.game.movement.teleport(id, w.index(p.x, p.y, p.z)); }); w.step(2); }
  };
  const lines = (of: FortressScreen = screen) => of.log.lines.filter((l) => l.key?.startsWith('announce.cut_off.') === true);
  const mode = (door: EntityId, to: 'locked' | 'open'): void => { expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: to })).toMatchObject({ ok: true }); };
  const arm = (key: string, id: string): void => {
    screen.openPanel('build');
    screen.build.choose(key);
    screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === id);
    screen.build.arm();
  };
  return { w, screen, screenOf, ids, hold, lines, mode, arm };
}

describe('T-1770 what shuts dwarves from the stores is named', () => {
  it('a rack finished in the only doorway is told within the hour, once, and marks who is cut off', () => {
    const f = hall('t1770-rack', ['Dain Pinehammer', 'Lida Crageye']);
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines()).toEqual([]);
    const rack = f.w.build('weapon_rack', f.w.index(51, 42, Z), 'oak');
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines().map((l) => l.text)).toEqual([`Weapon rack #1 at (51,42,z${Z}) shuts Dain Pinehammer and Lida Crageye off from the drink and food. [u] lists them first.`]);
    expect(f.lines()[0]).toMatchObject({ severity: 'alert', focus: f.w.index(51, 42, Z), subject: f.ids[0] });
    expect(unitsActivity(f.screen.ctx, f.ids[1]!)).toBe('Cut off');
    f.hold(10 * TICKS_PER_HOUR);
    expect(f.lines().reduce((n, l) => n + l.count, 0)).toBe(1);
    (f.w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: EntityId): void } }).buildings.remove(rack);
    f.hold(TICKS_PER_HOUR + 2);
    expect(isCutOff(f.w.readers, f.ids[0]!)).toBe(false);
  });

  it('T-1958 a tree that stands in the only way is named with what to do, and felled it lets them through', () => {
    const f = hall('t1958-tree', ['Dain Pinehammer', 'Lida Crageye']);
    f.w.carve(f.w.index(51, 42, Z), TileKind.Tree, f.w.game.registry.table('materials').index('maple'));
    f.w.spawnItem('axe', 'iron', f.w.index(40, 42, Z), 1);
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines().map((l) => l.text)).toEqual([`A maple at (51,42,z${Z}) shuts Dain Pinehammer and Lida Crageye off from the drink and food. Fell it: [d] [t]. [u] lists them first.`]);
    expect(f.lines()[0]).toMatchObject({ severity: 'alert', focus: f.w.index(51, 42, Z), subject: f.ids[0] });
    expect(unitsActivity(f.screen.ctx, f.ids[1]!)).toBe('Cut off');
    // Dying of it, the two shut in together are one line, which says what to do.
    for (const id of f.ids) f.w.setNeed(id, 'thirst', 100);
    f.hold(TICKS_PER_DAY);
    const dying = f.screen.log.lines.filter((l) => l.key === 'announce.thirsting_shut_in').map((l) => l.text);
    expect(dying).toContain(`2 dwarves are dying of thirst, shut in with no way to drink: Dain and Lida. A maple at (51,42,z${Z}) is in the way. Fell it: [d] [t].`);
    expect(dying.length).toBeLessThanOrEqual(2);
    for (const id of f.ids) f.w.setNeed(id, 'thirst', 0);
    expect(f.w.game.world.applyCommand({ type: 'Designate', kind: 'chop', tiles: [f.w.index(51, 42, Z)], priority: 3 })).toMatchObject({ ok: true });
    for (const id of f.ids) f.w.setLabor(id, 'woodcutting');
    f.w.until((w) => w.map.kindAt(w.index(51, 42, Z)) !== TileKind.Tree, 2000);
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.ids.map((id) => isCutOff(f.w.readers, id))).toEqual([false, false]);
    expect(f.lines()).toHaveLength(1);
  });

  it('a door locked on a dwarf is told; the same door locked again on it within the week is meant', () => {
    const f = hall('t1770-door');
    const door = f.w.build('door', f.w.index(51, 42, Z), 'oak');
    f.mode(door, 'locked');
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines().map((l) => l.text)).toEqual([`Door #1 at (51,42,z${Z}) is locked, and shuts Dain Pinehammer off from the drink and food. [u] lists them first.`]);
    f.mode(door, 'open');
    f.hold(8 * TICKS_PER_HOUR);
    expect(isCutOff(f.w.readers, f.ids[0]!)).toBe(false);
    f.mode(door, 'locked');
    f.hold(2 * TICKS_PER_HOUR);
    expect(f.lines().reduce((n, l) => n + l.count, 0)).toBe(1);
    expect(isCutOff(f.w.readers, f.ids[0]!)).toBe(true);
  });

  it('dwarves with stores of their own are not cut off, and a door locked under an alert waits for the calm', () => {
    const own = hall('t1770-own');
    own.w.spawnItem('drink', 'ale', own.w.index(40, 41, Z), 5);
    own.w.spawnItem('easy_meal', 'granite', own.w.index(41, 41, Z), 5);
    own.mode(own.w.build('door', own.w.index(51, 42, Z), 'oak'), 'locked');
    own.hold(2 * TICKS_PER_HOUR);
    expect(own.lines()).toEqual([]);
    const f = hall('t1770-alert');
    const door = f.w.build('door', f.w.index(51, 42, Z), 'oak');
    expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' })).toMatchObject({ ok: true });
    f.mode(door, 'locked');
    f.hold(3 * TICKS_PER_HOUR);
    expect(f.lines()).toEqual([]);
    expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' })).toMatchObject({ ok: true });
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines()).toHaveLength(1);
  });

  it('a stair dug away is told by its place', () => {
    const f = hall('t1770-stair');
    const { w } = f;
    w.map.setKind(w.index(51, 42, Z), TileKind.Wall, w.map.materialAt(w.index(51, 42, Z)));
    w.digRoom(40, 42, Z - 1, 16, 1);
    w.digRoom(55, 42, Z, 1, 1);
    for (const [x, z, kind] of [[40, Z - 1, TileKind.StairsUp], [40, Z, TileKind.StairsDown], [55, Z - 1, TileKind.StairsUp], [55, Z, TileKind.StairsDown]] as const) {
      w.game.world.services.terrain.setKind(w.index(x, 42, z), kind, w.map.materialAt(w.index(x, 42, z)));
    }
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines()).toEqual([]);
    const top = w.index(40, 42, Z);
    w.game.world.services.terrain.setKind(top, TileKind.Floor, w.map.materialAt(top));
    w.game.world.emit({ type: 'JobCompleted', jobId: 1, jobType: 'dig', workerId: f.ids[0]!, target: top });
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines().map((l) => l.text)).toEqual([`The way at (40,42,z${Z}) is gone: Dain Pinehammer has no other to the drink and food. [u] lists them first.`]);
  });

  it('a floodgate built shut, a hatch locked and a bridge raised are told in their own words', () => {
    const gate = hall('t1770-gate');
    // Past the first hour, which reads what stands: the events tell of these.
    gate.hold(TICKS_PER_HOUR + 2);
    gate.w.build('floodgate_building', gate.w.index(51, 42, Z), 'oak');
    gate.hold(TICKS_PER_HOUR + 2);
    expect(gate.lines().map((l) => l.text)).toEqual([`Floodgate #1 at (51,42,z${Z}) is closed, and shuts Dain Pinehammer off from the drink and food. [u] lists them first.`]);
    const f = hall('t1770-hatch');
    const { w } = f;
    w.map.setKind(w.index(51, 42, Z), TileKind.Wall, w.map.materialAt(w.index(51, 42, Z)));
    w.digRoom(40, 42, Z - 1, 16, 1);
    for (const [x, z, kind] of [[40, Z - 1, TileKind.StairsUp], [40, Z, TileKind.StairsDown], [55, Z - 1, TileKind.StairsUp], [55, Z, TileKind.StairsDown]] as const) {
      w.game.world.services.terrain.setKind(w.index(x, 42, z), kind, w.map.materialAt(w.index(x, 42, z)));
    }
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.w.game.world.applyCommand({ type: 'SetHatchMode', buildingId: w.build('hatch', w.index(40, 42, Z), 'oak'), mode: 'locked' })).toMatchObject({ ok: true });
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines().map((l) => l.text)).toEqual([`Hatch #1 at (40,42,z${Z}) is locked, and shuts Dain Pinehammer off from the drink and food. [u] lists them first.`]);
    const b = hall('t1770-bridge');
    const bridge = b.w.build('drawbridge', b.w.index(45, 42, Z), 'granite');
    const foot = b.w.readers.of<BuildingsReader>('14').get(bridge)!.footprint;
    const at = foot.map((t) => b.w.map.unpack(t));
    // Walls beside the bridge, so that it is the only way over.
    for (let y = 40; y <= 44; y += 1) for (const x of new Set(at.map((p) => p.x))) if (!foot.includes(b.w.index(x, y, Z))) b.w.game.world.services.terrain.setKind(b.w.index(x, y, Z), TileKind.Wall, b.w.map.materialAt(b.w.index(x, y, Z)));
    b.hold(TICKS_PER_HOUR + 2);
    expect(b.lines()).toEqual([]);
    const store = (b.w.game.world.scheduler.byId('14') as unknown as { buildings: { applyMechanism(id: EntityId, on: boolean, ctx: TickContext, rng: null): void } }).buildings;
    store.applyMechanism(bridge, true, { world: b.w.game.world, readers: b.w.readers, emit: (e: GameEvent) => b.w.game.world.emit(e) } as unknown as TickContext, null);
    b.hold(TICKS_PER_HOUR + 2);
    expect(b.w.readers.of<BuildingsReader>('14').mechanismState(bridge)).toBe('raised');
    expect(b.lines().map((l) => l.text)[0]).toMatch(/^Drawbridge #1 at \(\d+,\d+,z25\) is raised, and shuts Dain Pinehammer off from the drink and food\./);
  });

  it('a hall loaded with the rack already there is told of it, unless its log has the line', () => {
    const f = hall('t1770-load');
    f.w.build('weapon_rack', f.w.index(51, 42, Z), 'oak');
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines()).toHaveLength(1);
    const fresh = f.screenOf();
    const kept = f.screenOf();
    kept.log.lines.push(...f.lines());
    f.w.game.world.onEvents((batch) => { fresh.onEvents(batch); kept.onEvents(batch); });
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.lines(fresh)).toHaveLength(1);
    expect(f.lines(kept).reduce((n, l) => n + l.count, 0)).toBe(1);
  });

  it('the ghost says what it would shut: the rooms, the way out, a part with no room in it, and no nook', () => {
    const f = hall('t1770-ghost');
    const row = (x: number, y: number): string => (f.screen as unknown as { wouldSeal(t: readonly number[]): string }).wouldSeal([f.w.index(x, y, Z)]);
    f.arm('f', 'weapon_rack');
    expect(row(40, 42)).toBe('');
    expect(row(51, 42)).toBe('shuts the way to 20 tiles beyond');
    f.w.zone('stockpile', [52, 53].flatMap((x) => [40, 41].map((y) => f.w.index(x, y, Z))));
    f.w.zone('stockpile', [54, 55].flatMap((x) => [40, 41].map((y) => f.w.index(x, y, Z))));
    f.w.step(SEAL);
    expect(row(51, 42)).toBe('shuts off Stockpile #1 and 1 more room');
    // A nook of one tile is not worth a word; the only stair to the surface is.
    f.w.digRoom(40, 45, Z, 1, 2);
    f.w.digRoom(29, 42, Z, 1, 1);
    for (let z = Z; z <= TOP; z += 1) f.w.game.world.services.terrain.setKind(f.w.index(28, 42, z), z === Z ? TileKind.StairsUp : z === TOP ? TileKind.StairsDown : TileKind.StairsUpDown, f.w.map.materialAt(f.w.index(28, 42, Z)));
    f.w.step(SEAL);
    expect(row(40, 45)).toBe('');
    expect(row(29, 42)).toBe('shuts the way out of the hall');
  });
});
