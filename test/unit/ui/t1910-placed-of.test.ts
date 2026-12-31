/**
 * T-1910 (play-test 71): placed doors say what they will be made of, and the build tool of any material gives the finest piece of
 * the cheapest there is, never the iron door (`fortress-screen.md` § Build tool). A door's page says what its material does in a siege.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { TileKind } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { CellPointer } from '@ui/screen';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(80, 42, true);

interface Fixture {
  readonly w: TestWorld;
  readonly screen: FortressScreen;
  readonly sent: Command[];
  now: number;
}

/** A fortress screen over a flat world; commands reach the world, which applies them on its next step. */
function setup(seed: string): Fixture {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const sent: Command[] = [];
  const clock = { now: 1000 };
  const host: FortressHost = {
    readers: w.readers,
    registry: w.game.registry,
    ui: defaultUiState(z),
    submit: (cmd) => { sent.push(cmd); w.submit(cmd); },
    speed: () => 0,
    setSpeed: () => {},
    pan: () => {},
    changeZ: () => {},
    centerOn: () => {},
    home: () => {},
    zoom: () => {},
    layout: () => LAYOUT,
    precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements,
    now: () => clock.now,
  };
  const screen = new FortressScreen(host, keymap, strings);
  return { w, screen, sent, get now() { return clock.now; }, set now(value: number) { clock.now = value; } };
}

/** The map cell of a tile. */
function at(f: Fixture, x: number, y: number, button = 0): CellPointer {
  return { col: LAYOUT.map.col + x - f.screen.ui.camX, row: LAYOUT.map.row + y - f.screen.ui.camY, button, shift: false, ctrl: false, alt: false, meta: false };
}

/** Drag the left button from one tile to another. */
function drag(f: Fixture, from: readonly [number, number], to: readonly [number, number]): void {
  f.screen.pointerMove(at(f, from[0], from[1]));
  f.screen.pointerDown(at(f, from[0], from[1]));
  f.screen.pointerMove(at(f, to[0], to[1]));
}

function release(f: Fixture, x: number, y: number): void {
  f.screen.pointerUp(at(f, x, y));
}

/** The build tool on a furniture type, chosen through the panel's keys. */
function choose(f: Fixture, category: string, type: string): void {
  if (f.screen.ui.panel !== 'build') f.screen.key(press('b'));
  f.screen.key(press(category.toUpperCase(), { shift: true }));
  const rows = f.screen.build.rows(f.screen.ctx);
  const index = rows.findIndex((r) => r.id === type);
  expect(index, type).toBeGreaterThanOrEqual(0);
  for (let k = 0; k < index; k += 1) f.screen.key(press('ArrowDown'));
  expect(f.screen.build.current(f.screen.ctx)?.id).toBe(type);
  f.screen.key(press('Enter'));
}

/** Doorways at y 20, and what is in stock. */
function yard(seed: string, stock: readonly (readonly [string, string, number, number?])[], doorways = [20, 21, 22]): Fixture {
  const f = setup(seed);
  for (const x of doorways) for (const y of [19, 21]) f.w.game.world.services.terrain.setKind(f.w.index(x, y, z), TileKind.Wall, 1);
  stock.forEach(([item, material, count, quality], k) => {
    f.w.spawnItem(item, material, f.w.index(10 + 2 * k, 10, z), count, quality);
  });
  f.w.step(1);
  return f;
}
const materialOf = (f: Fixture, id: number): string => f.w.game.registry.table<{ id: string }>('materials').byIndex(f.w.readers.of<BuildingsReader>('14').get(id as never)?.material ?? 0)?.id ?? '';

describe('T-1910 what a placement will be made of', () => {
  it('one door names its wood, and the next the iron that is all there is left', () => {
    const f = yard('t1910-said', [['door', 'iron', 1], ['door', 'pine', 1]]);
    choose(f, 'f', 'door');
    drag(f, [20, 20], [20, 20]);
    release(f, 20, 20);
    expect(f.screen.statusRow2()).toBe('Door placed: pine');
    f.w.step(1);
    drag(f, [21, 20], [21, 20]);
    release(f, 21, 20);
    expect(f.screen.statusRow2()).toBe('Door placed: iron');
    f.w.step(1);
    drag(f, [22, 20], [22, 20]);
    release(f, 22, 20);
    expect(f.screen.statusRow2()).toBe('Door placed');
  });

  it('three in one drag name both', () => {
    const f = yard('t1910-drag', [['door', 'oak', 2], ['door', 'iron', 1]]);
    choose(f, 'f', 'door');
    drag(f, [20, 20], [22, 20]);
    release(f, 22, 20);
    expect(f.screen.statusRow2()).toBe('Door \u00d73 placed: oak and iron');
  });

  it('of any material the finest pine door is given, not the finer iron one; of iron the iron one', () => {
    const f = yard('t1910-finest', [['door', 'iron', 1, 5], ['door', 'pine', 1, 0], ['door', 'pine', 1, 3]]);
    choose(f, 'f', 'door');
    const any = f.screen.build.materials(f.screen.ctx)[0];
    expect(any?.best?.quality).toBe(3);
    drag(f, [20, 20], [20, 20]);
    release(f, 20, 20);
    const items = f.w.readers.of<ItemsReader>('13');
    const piece = f.sent.find((c) => c.type === 'PlaceBuilding')?.['pieceId'] as never;
    expect(f.w.game.registry.table<{ id: string }>('materials').byIndex(items.get(piece)?.material ?? 0)?.id).toBe('pine');
    expect(f.screen.statusRow2()).toBe('Door placed: pine');
  });

  it('a door\'s page says how long it holds against a ram', () => {
    const f = yard('t1910-ram', [['door', 'iron', 1], ['door', 'pine', 1], ['door', 'granite', 1]]);
    f.w.spawnDwarf({ at: f.w.index(18, 20, z) });
    const buildings = f.w.readers.of<BuildingsReader>('14');
    const said: Record<string, string> = {};
    for (const [k, id] of ['iron', 'pine', 'granite'].entries()) {
      const origin = f.w.index(20 + k, 20, z);
      f.w.submit({ type: 'PlaceBuilding', buildingType: 'door', origin, orientation: 0, materialChoice: id } as never);
      f.w.until(() => buildings.get(buildings.at(origin))?.state === 'built', 4000);
      const door = buildings.at(origin);
      expect(materialOf(f, door)).toBe(id);
      f.screen.building.open(door);
      said[id] = f.screen.building.lines(f.screen.ctx, () => undefined).find((l) => l.id === 'ram')?.text ?? '';
    }
    expect(said).toEqual({
      iron: 'A ram breaks it in two days. No picklock opens it.',
      pine: 'A ram breaks it in half a day. A stone one holds a day, a metal one two.',
      granite: 'A ram breaks it in a day. A metal one holds two.',
    });
  });
});
