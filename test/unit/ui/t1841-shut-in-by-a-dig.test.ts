/**
 * T-1841 (play-test 61): a box over the rock round a pit's four ramps took the walls they leaned on, the Thane stood
 * in the pit, and the first word of it was that she was dying of thirst. The box says it before the click, and who
 * has no way home is named within the hour, with a cut that lets them out.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesReader } from '@systems/dwarves';
import { unitsActivity } from '@ui/panels/units';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { homeLabels, homeOf } from '@ui/seal-check';
import { labelOf } from '@ui/shut-out';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z - 7;

/** A hall x 30..50, y 40..46 with its hearth and stores; under it, at (44..45, 43..44) a level down, four ramps up to its floor. */
function pit(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(30, 40, Z, 21, 7);
  const terrain = w.game.world.services.terrain;
  const at = (x: number, y: number, z = Z - 1): TileIndex => w.index(x, y, z);
  const set = (t: TileIndex, kind: TileKind): void => { terrain.setKind(t, kind, w.map.materialAt(t)); };
  for (const [x, y] of [[44, 43], [45, 43], [44, 44], [45, 44]] as const) { set(at(x, y, Z), TileKind.Open); set(at(x, y), TileKind.Ramp); }
  for (let x = 29; x <= 57; x += 1) for (let y = 39; y <= 48; y += 1) for (const z of [Z, Z - 1]) w.discover(w.index(x, y, z));
  w.build('hearth', w.index(34, 42, Z), 'granite');
  const id = w.spawnDwarf({ at: at(44, 43), name: 'Frida Oakhand' });
  w.spawnDwarf({ at: at(33, 45, Z), name: 'Dain Pinehammer' });
  w.spawnItem('drink', 'ale', w.index(36, 45, Z), 20);
  w.spawnItem('easy_meal', 'granite', w.index(37, 45, Z), 20);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z - 1), submit: () => {},
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(160, 42, true), precondition: (i) => w.map.kindAt(i) === TileKind.Wall || w.map.kindAt(i) === TileKind.Ramp,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, keymap, strings);
  w.step(1);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  /** Time passes with her held where she stands. */
  const hold = (ticks: number, who: readonly EntityId[] = [id]): void => {
    const stood = who.map((d) => ({ ...w.game.world.entities.get(d, C.Position)! }));
    for (let k = 0; k < ticks; k += 2) { who.forEach((d, n) => { const p = stood[n]!; w.game.movement.teleport(d, w.index(p.x, p.y, p.z)); }); w.step(2); }
  };
  /** The rock round the ramps goes, x 43..46, y 42..45. */
  const digRound = (): void => { for (let x = 43; x <= 46; x += 1) for (let y = 42; y <= 45; y += 1) if (w.map.kindAt(at(x, y)) === TileKind.Wall) set(at(x, y), TileKind.Floor); };
  /** The status row's words for a dig box: while it is drawn, and once it is sent. */
  const box = (a: readonly [number, number], b: readonly [number, number]): { drawn: string; sent: string } => {
    screen.openPanel('designate');
    screen.tool.choose('d');
    const [from, to] = [{ x: a[0], y: a[1], z: Z - 1 }, { x: b[0], y: b[1], z: Z - 1 }];
    screen.tool.anchor = from;
    screen.tool.end = to;
    const seen = screen as unknown as { boxBesideWater(text: string, a: typeof from, b: typeof to): string; message: { text: string } | null };
    const drawn = seen.boxBesideWater('Dig', from, to);
    screen.commit(from, to);
    return { drawn, sent: seen.message?.text ?? '' };
  };
  const notes = () => screen.log.lines.filter((l) => l.key?.startsWith('announce.no_way_home.') === true);
  const isHome = (): boolean => homeLabels(w.readers, homeOf(w.readers)!.footprint).has(labelOf(w.readers, id));
  return { w, screen, id, at, set, hold, digRound, box, notes, isHome };
}

describe('T-1841 a dig box says that it leaves no way up', () => {
  it('counts the ramps that lose the wall they lean on, before the click and after it', () => {
    const f = pit('t1841-box');
    const { drawn, sent } = f.box([43, 42], [46, 45]);
    expect(drawn).toBe('Dig · 4 ramps lose the wall they lean on: no way up from here.');
    expect(sent).toBe('Dig: 12 designated, 4 skipped (4 ramps kept: a box of ramps alone levels them) · 4 ramps lose the wall they lean on: no way up from here.');
  });

  it('says nothing while one ramp keeps a wall, or another way leads up', () => {
    const f = pit('t1841-kept');
    expect(f.box([43, 42], [45, 45]).drawn).toBe('Dig');
    const g = pit('t1841-stair');
    g.set(g.at(47, 43), TileKind.StairsUp);
    g.set(g.at(47, 43, Z), TileKind.StairsDown);
    expect(g.box([43, 42], [46, 45]).drawn).toBe('Dig');
  });

  it('counts the walls marked before with the box', () => {
    const f = pit('t1841-two');
    const rest = [42, 43, 44, 45].map((y) => f.at(46, y));
    expect(f.w.game.world.applyCommand({ type: 'Designate', tiles: rest, kind: 'dig', priority: 5 })).toMatchObject({ ok: true });
    expect(f.box([43, 42], [45, 45]).drawn).toBe('Dig · 4 ramps lose the wall they lean on: no way up from here.');
  });
});

describe('T-1841 who has no way home is named', () => {
  it('within the hour, once, as a note with the place and a cut that lets her out', () => {
    const f = pit('t1841-note');
    f.hold(TICKS_PER_HOUR + 2);
    expect(f.notes()).toEqual([]);
    f.digRound();
    f.hold(TICKS_PER_HOUR + 2);
    const [line] = f.notes();
    expect(line).toMatchObject({ severity: 'alert', focus: f.at(44, 43), subject: f.id });
    expect(line?.text).toMatch(new RegExp(`^Frida Oakhand is shut in at \\(44,43,z${Z - 1}\\), with no way home\\. Channel the floor at \\(\\d+,\\d+,z${Z}\\), \\[d\\] \\[c\\]: it leaves a ramp to climb out by\\.$`));
    expect(unitsActivity(f.screen.ctx, f.id)).toBe('Cut off');
    f.hold(5 * TICKS_PER_HOUR);
    expect(f.notes().reduce((n, l) => n + l.count, 0)).toBe(1);
    expect(f.screen.log.lines.some((l) => l.key?.startsWith('announce.cut_off.') === true)).toBe(false);
    // The advice holds: what it says to cut is a way home.
    const [, x, y] = /Channel the floor at \((\d+),(\d+),/.exec(line!.text)!.map(Number) as [number, number, number];
    f.set(f.at(x, y, Z), TileKind.Open);
    f.set(f.at(x, y), TileKind.Ramp);
    f.w.step(2);
    expect(f.isHome()).toBe(true);
  });

  it('is quiet about what was built or shut on purpose, food and drink of their own, and a way that is marked to be dug', () => {
    // A miner who walls himself off in a side room.
    const walled = pit('t1841-walled');
    walled.w.digRoom(52, 42, Z, 3, 3);
    walled.w.digRoom(51, 43, Z, 1, 1);
    walled.w.game.movement.teleport(walled.id, walled.w.index(53, 43, Z));
    walled.w.build('wall', walled.w.index(51, 43, Z), 'granite');
    walled.hold(3 * TICKS_PER_HOUR);
    expect(walled.isHome()).toBe(false);
    expect(walled.notes()).toEqual([]);
    const locked = pit('t1841-locked');
    locked.w.digRoom(52, 42, Z, 3, 3);
    locked.w.digRoom(51, 43, Z, 1, 1);
    locked.w.game.movement.teleport(locked.id, locked.w.index(53, 43, Z));
    const door = locked.w.build('door', locked.w.index(51, 43, Z), 'oak');
    expect(locked.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toMatchObject({ ok: true });
    locked.hold(3 * TICKS_PER_HOUR);
    expect(locked.isHome()).toBe(false);
    expect(locked.notes()).toEqual([]);
    const fed = pit('t1841-fed');
    fed.digRound();
    fed.w.spawnItem('drink', 'ale', fed.at(43, 42), 5);
    fed.w.spawnItem('easy_meal', 'granite', fed.at(43, 43), 5);
    fed.hold(TICKS_PER_HOUR + 2);
    expect(fed.notes()).toEqual([]);
    const marked = pit('t1841-marked');
    marked.digRound();
    expect(marked.w.game.world.applyCommand({ type: 'Designate', tiles: [marked.at(47, 43, Z)], kind: 'channel', priority: 5 })).toMatchObject({ ok: true });
    marked.hold(TICKS_PER_HOUR + 2, [marked.id, ...marked.w.readers.of<DwarvesReader>('10').list().filter((d) => d !== marked.id)]);
    expect(marked.isHome()).toBe(false);
    expect(marked.notes()).toEqual([]);
  });
});
