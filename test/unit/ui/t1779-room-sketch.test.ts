/**
 * T-1779: a bedroom in one box. The sketch (`src/ui/room-plan.ts`): a wall is left toward open ground,
 * the door hangs in it on the nearest way, the bed stands farthest from it, and another room like it
 * goes beside it, along the corridor and then across it. And the tool by keys on the fortress screen:
 * a box, `[r]`, `[x]`, the settings, and the plan shown before it is given.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag, TileKind, Designation } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { BuildingsReader } from '@systems/buildings';
import { computeLayout } from '@render/cellbuffer';
import { nextRoom, sketchRoom, type RoomChoice, type RoomSite, type RoomSketch } from '@ui/room-plan';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import type { Command } from '@core/commands';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

/** `#` rock, `.` floor, `~` rock beside water, `r` another room, `W` a built wall. */
function ground(rows: readonly string[]): RoomSite {
  const w = rows[0]!.length;
  const h = rows.length;
  const map = { w, h, d: 1, index: (x: number, y: number) => y * w + x, unpack: (i: number) => ({ x: i % w, y: Math.floor(i / w), z: 0 }),
    inBounds: (x: number, y: number, z: number) => z === 0 && x >= 0 && y >= 0 && x < w && y < h } as unknown as MapReader;
  const ch = (i: number): string => rows[Math.floor(i / w)]![i % w]!;
  return { map, diggable: (i) => '#~'.includes(ch(i)), open: (i) => '.r'.includes(ch(i)), taken: (i) => ch(i) === 'r', reached: () => true, wet: (i) => ch(i) === '~',
    floor: (i) => ch(i) === '.', holds: () => null };
}
const one: RoomChoice = { beds: 1, side: 'near' };
/** The sketch over the ground: `o` room, `+` door, `=` passage, `b` bed. */
function shown(rows: readonly string[], s: RoomSketch | null): string[] {
  const w = rows[0]!.length;
  const out = rows.map((r) => r.split(''));
  const put = (i: number, c: string): void => { out[Math.floor(i / w)]![i % w] = c; };
  s?.tiles.forEach((i) => put(i, 'o'));
  s?.beds.forEach((i) => put(i, 'b'));
  s?.door?.passage.forEach((i) => put(i, '='));
  if (s !== null && s.door !== null) put(s.door.tile, '+');
  return out.map((r) => r.join(''));
}
const pt = (x: number, y: number) => ({ x, y, z: 0 });

describe('T-1779 the sketch of a room', () => {
  it('leaves a wall toward the corridor the box lies against, and hangs the door in it', () => {
    const rows = ['#########', '#########', '#########', '#########', '.........', '#########'];
    expect(shown(rows, sketchRoom(ground(rows), pt(2, 1), pt(4, 3), one))).toEqual(['#########', '##boo####', '##ooo####', '###+#####', '.........', '#########']);
    // With the wall already left out of the box the same room comes of it, and a deeper rock is cut through.
    expect(shown(rows, sketchRoom(ground(rows), pt(2, 1), pt(4, 2), one))).toEqual(['#########', '##boo####', '##ooo####', '###+#####', '.........', '#########']);
    expect(shown(rows, sketchRoom(ground(rows), pt(2, 1), pt(4, 1), one))).toEqual(['#########', '##boo####', '###+#####', '###=#####', '.........', '#########']);
  });

  it('takes the side it is told, two beds, and no door when none is wanted; far from any way it says so', () => {
    const rows = ['#######', '#######', '#######', '#######', '#######'];
    const s = sketchRoom(ground(rows), pt(2, 1), pt(4, 2), { beds: 2, side: 'e' })!;
    expect(s.door).toMatchObject({ side: 'e', way: false });
    expect(s.beds).toHaveLength(2);
    expect(sketchRoom(ground(rows), pt(2, 1), pt(4, 2), { beds: 0, side: 'none' })).toMatchObject({ door: null, beds: [] });
  });

  it('a box with floor in it is kept as drawn: the rock is dug, its one gap gets the door, a built wall is left out', () => {
    const rows = ['#######', '#..W###', '#.#####', '##.####', '##.####'];
    const s = sketchRoom(ground(rows), pt(1, 1), pt(3, 2), one)!;
    expect(s.left).toEqual([10]);
    expect(s.digs).toEqual([16, 17]);
    expect(s.door).toMatchObject({ tile: 23, side: 's', passage: [] });
  });

  it('another like it stands beside it with one wall between, over the rooms there, then back, then across', () => {
    const rows = ['##############', '##############', '##############', '##############', '..............', '##############', '##############', '##############', '##############'];
    let ground0 = rows.slice();
    let last = sketchRoom(ground(ground0), pt(5, 1), pt(7, 2), one)!;
    const doors: number[] = [];
    for (let k = 0; k < 6; k += 1) {
      ground0 = ground0.map((r, y) => Array.from(r, (c, x) => (last.tiles.includes(y * 14 + x) || last.digs.includes(y * 14 + x) ? 'r' : c)).join(''));
      const next = nextRoom(ground(ground0), { rect: last.rect, door: last.door }, one);
      if (next === null) break;
      doors.push(next.door!.tile);
      last = next;
    }
    // Onward to x 9 to 11, back to x 1 to 3, across the way turned over, then beside it both ways.
    expect(doors).toEqual([3 * 14 + 10, 3 * 14 + 2, 5 * 14 + 2, 5 * 14 + 6, 5 * 14 + 10]);
  });

  it('is laid neither where water comes in nor into a cave', () => {
    const rows = ['##########~##', '##########~##', '#############', '#############', '.............', '#############'];
    const first = sketchRoom(ground(rows), pt(5, 1), pt(7, 2), one)!;
    const next = nextRoom(ground(rows), { rect: first.rect, door: first.door }, one)!;
    expect(next.rect).toMatchObject({ x0: 1, x1: 3 });
  });
});

const Z = FLAT_TEST_SURFACE_Z - 6;

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const terrain = w.game.world.services.terrain;
  for (let x = 20; x <= 50; x += 1) terrain.setKind(w.index(x, 40, Z), TileKind.Floor, w.map.materialAt(w.index(x, 40, Z)));
  for (let x = 19; x <= 51; x += 1) for (let y = 39; y <= 41; y += 1) terrain.setFlag(w.index(x, y, Z), TileFlag.Discovered, true);
  w.spawnDwarf({ at: w.index(30, 40, Z) });
  w.step(1);
  const sent: Command[] = [];
  const asked: string[] = [];
  const ui = defaultUiState(Z);
  ui.camX = 10; ui.camY = 25; ui.sidebar = true;
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => { sent.push(cmd); expect(w.game.world.applyCommand(cmd)).toEqual({ ok: true }); }, speed: () => 0,
    setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 60, true), precondition: (i) => w.map.kindAt(i) === TileKind.Wall,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (id, _params, reply) => { asked.push(id); reply(true); },
  };
  const screen = new FortressScreen(host, keymap, strings);
  screen.key(press('z'));
  screen.key(press('b'));
  const box = (x0: number, y0: number, x1: number, y1: number) => screen.commitZone({ x: x0, y: y0, z: Z }, { x: x1, y: y1, z: Z });
  return { w, screen, sent, box, asked, b: w.readers.of<BuildingsReader>('14') };
}

describe('T-1779 the bedroom tool', () => {
  it('one box and five presses of r are six rooms: dug, with a bed and a door each, and none meets another', () => {
    const h = hall('t1779-six');
    expect(h.screen.keyContexts()).toContain('room_plan');
    h.box(30, 37, 32, 39);
    expect(h.sent.map((c) => c.type)).toEqual(['Designate', 'PlanRoom']);
    expect(h.screen.statusRow2()).toBe('Planned: Bedroom 3×2, 7 to dig, a door on the south, a bed.');
    for (let k = 0; k < 5; k += 1) h.screen.key(press('r'));
    const plans = h.b.roomPlans();
    expect(plans).toHaveLength(6);
    expect(new Set(plans.flatMap((p) => p.digs)).size).toBe(42);
    expect(plans.map((p) => h.w.map.unpack(p.tiles[0]!).x)).toEqual([30, 34, 38, 42, 46, 50]);
    for (const p of plans) expect(p.pieces.map((x) => x.buildingType)).toEqual(['bed', 'door']);
  });

  it('T-1827: with only stone beds in stock the rooms get stone beds, as many as lie there; [b] chooses for good', () => {
    const h = hall('t1827-stone-beds');
    for (const x of [30, 31]) h.w.spawnItem('stone_bed', 'granite', h.w.index(x, 41, Z));
    h.w.step(1);
    const kinds = (): (string | undefined)[] => h.b.roomPlans().map((p) => p.pieces[0]?.buildingType);
    h.box(30, 37, 32, 39);
    h.w.step(1);
    for (let k = 0; k < 2; k += 1) { h.screen.key(press('r')); h.w.step(1); }
    expect(kinds()).toEqual(['stone_bed', 'stone_bed', 'bed']);
    h.screen.key(press('b'));
    h.screen.key(press('r'));
    expect(kinds()[3]).toBe('pallet');
  });

  it('x and undo take the last room back; w and d change what the next box plans; y goes back to the menu', () => {
    const h = hall('t1779-back');
    h.box(30, 37, 32, 39);
    h.screen.key(press('r'));
    h.screen.key(press('x'));
    expect(h.b.roomPlans()).toHaveLength(1);
    h.screen.key(press('z', { ctrl: true }));
    expect(h.b.roomPlans()).toHaveLength(0);
    expect(h.w.map.designationAt(h.w.index(31, 38, Z))).toBe(Designation.None);
    h.screen.key(press('w'));
    for (let k = 0; k < 5; k += 1) h.screen.key(press('d'));
    h.screen.key(press('3'));
    h.box(30, 42, 31, 43);
    expect(h.b.roomPlans()[0]).toMatchObject({ priority: 3 });
    expect(h.b.roomPlans()[0]!.pieces.map((x) => x.buildingType)).toEqual(['bed', 'bed']);
    h.screen.key(press('y'));
    expect(h.screen.keyContexts()).toContain('zones_panel');
  });

  it('T-1897: undo takes a room back in its turn with the tool put away, and one that is made it leaves', () => {
    const h = hall('t1779-turn');
    h.box(30, 37, 32, 39);
    const [plan] = h.b.roomPlans();
    h.screen.key(press('y'));
    h.screen.key(press('Esc'));
    h.screen.key(press('z', { ctrl: true }));
    expect(h.b.roomPlans()).toEqual([]);
    h.screen.history.add({ kind: 'room', planId: plan!.id, tick: 0 });
    h.screen.key(press('z', { ctrl: true }));
    expect(h.screen.statusRow2()).toBe('Nothing to undo.');
    h.screen.history.add({ kind: 'room', planId: plan!.id, tick: 0 });
    h.w.carve(plan!.id, TileKind.Floor, h.w.map.materialAt(plan!.id));
    h.w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'bedroom', tiles: [plan!.id] });
    h.screen.key(press('z', { ctrl: true }));
    expect(h.screen.statusRow2()).toBe('The room is already made. Nothing is taken back.');
  });

  it('over floor the zone is laid as ever; with g the whole room is dug and furnished, and r in its settings gives another', () => {
    const h = hall('t1779-floor');
    const terrain = h.w.game.world.services.terrain;
    for (const [x, y] of [[30, 38], [31, 38], [31, 39]] as const) { terrain.setKind(h.w.index(x, y, Z), TileKind.Floor, h.w.map.materialAt(h.w.index(30, 40, Z))); terrain.setFlag(h.w.index(x, y, Z), TileFlag.Discovered, true); }
    h.box(30, 37, 32, 38);
    expect(h.sent.map((c) => c.type)).toEqual(['CreateZone']);
    h.w.game.world.applyCommand({ type: 'RemoveZone', zoneId: h.b.zonesOfType('bedroom')[0]! });
    h.screen.key(press('b'));
    h.screen.key(press('g'));
    h.box(30, 37, 32, 38);
    const [plan] = h.b.roomPlans();
    expect(plan!.digs).toHaveLength(4);
    expect(plan!.pieces.at(-1)).toMatchObject({ buildingType: 'door', origin: h.w.index(31, 39, Z) });
    for (const t of plan!.digs) { terrain.clearDesignation?.(t); terrain.setKind(t, TileKind.Floor, h.w.map.materialAt(h.w.index(30, 40, Z))); terrain.setFlag(t, TileFlag.Discovered, true); }
    h.w.step(10);
    const [zone] = h.b.zonesOfType('bedroom');
    expect(h.b.zone(zone!)?.tiles).toHaveLength(6);
    h.screen.key(press('y'));
    h.screen.zones.selectZone(zone!);
    h.screen.key(press('r'));
    expect(h.b.roomPlans()).toHaveLength(1);
    expect(h.w.map.unpack(h.b.roomPlans()[0]!.tiles[0]!)).toMatchObject({ x: 34, y: 37 });
  });
});
