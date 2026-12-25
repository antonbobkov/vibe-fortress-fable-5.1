/**
 * T-1628 (play-test 43, finding 3): a keg carried past the forge killed the Thane, and the log said "A blast has
 * torn open the rock." Every charge's and blast's line names its place, powder set off in somebody's hands names
 * who carried it, and an order whose powder will pass a fire says so when it is given.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z - 7;

/** A hall cut in the rock, x 30..60, y 40..44; the log listens from the start. */
function hall(seed: string, floor = Z) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  if (floor === Z) {
    w.digRoom(30, 40, Z, 31, 5);
    for (let x = 29; x <= 61; x += 1) for (let y = 39; y <= 45; y += 1) w.discover(w.index(x, y, Z));
  }
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(floor), submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, keymap, strings);
  w.step(1);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  return { w, screen, texts: (): string[] => screen.log.lines.map((l) => l.text) };
}

describe('T-1628 the blast lines name their place', () => {
  it.each([
    [{ type: 'ChargePacked', dwarfId: 0, kegs: 1 }, 'a dwarf has packed a charge at (33,41,z25).'],
    [{ type: 'FuseLit', dwarfId: 0 }, 'The fuse is lit at (33,41,z25).'],
    [{ type: 'ChargeMisfired', dwarfId: 0, slab: true }, "charge at (33,41,z25) went off early."],
    [{ type: 'ChargeDrowned', dwarfId: 0, kegs: 1 }, 'Water has reached the charge at (33,41,z25).'],
    [{ type: 'PowderSpoiled', itemType: 'powder_keg', count: 1 }, 'got wet at (33,41,z25)'],
    [{ type: 'Blasted', tiles: [], kegs: 1, cause: 'charge', byId: 0 }, 'A blast has torn open the rock at (33,41,z25).'],
    [{ type: 'Blasted', tiles: [], kegs: 1, cause: 'fire', byId: 0 }, 'Powder has gone off in the heat of a fire at (33,41,z25).'],
    [{ type: 'Blasted', tiles: [], kegs: 1, cause: 'trap', byId: 0 }, 'The blast trap at (33,41,z25) has gone off.'],
    [{ type: 'Blasted', tiles: [], kegs: 0, cause: 'rune', byId: 0 }, 'A burst rune has cut a passage at (33,41,z25).'],
  ] as const)('%o', (event, said) => {
    const f = hall('t1628-lines');
    f.w.game.world.emit({ ...event, tile: f.w.index(33, 41, Z) } as unknown as GameEvent);
    f.w.step(1);
    expect(f.texts().some((t) => t.toLowerCase().includes(said.toLowerCase())), f.texts().join('\n')).toBe(true);
  });

  it('a keg that goes off by a kitchen in the hands of a dwarf names the dwarf, who is dead of it', () => {
    const f = hall('t1628-carried');
    f.w.buildUnchecked('kitchen', f.w.index(40, 41, Z), 'granite');
    const at = f.w.index(44, 42, Z);
    const dain = f.w.spawnDwarf({ at, name: 'Dain Pinehammer' });
    const keg = f.w.spawnItem('powder_keg', 'blasting_powder', at);
    f.w.items.attachToCarrier(keg, dain);
    f.w.step(20);
    const line = f.screen.log.lines.find((l) => l.text.includes('gone off'));
    expect(line?.text).toMatch(/^The powder keg that Dain Pinehammer carried has gone off in the heat of a fire at \(\d+,\d+,z25\)\.$/);
    expect(line?.severity).toBe('alert');
  });
});

describe('T-1628 an order whose powder will pass a fire', () => {
  /** A wall across the hall at x 45 with one gap, a kitchen beside the gap or far from it, and a keg in the east end. */
  function split(seed: string, kitchenX: number) {
    const f = hall(seed);
    const granite = f.w.game.registry.table('materials').index('granite');
    for (let y = 40; y <= 43; y += 1) f.w.game.world.services.terrain.setKind(f.w.index(45, y, Z), TileKind.Wall, granite);
    f.w.buildUnchecked('kitchen', f.w.index(kitchenX, 40, Z), 'granite');
    f.w.spawnItem('powder_keg', 'blasting_powder', f.w.index(58, 42, Z));
    f.w.step(1);
    return f;
  }
  const arm = (screen: FortressScreen): void => {
    screen.openPanel('build');
    screen.build.choose('t');
    screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === 'blast_trap');
    expect(screen.build.list.selected).toBeGreaterThanOrEqual(0);
    screen.build.arm();
  };
  const planned = (w: TestWorld, tile: TileIndex): EntityId => w.readers.of<{ at(i: TileIndex): EntityId }>('14').at(tile);

  it('a blast trap past the kitchen says so, in the alert colour and in the log, and is placed all the same', () => {
    const f = split('t1628-trap', 46);
    arm(f.screen);
    f.screen.place({ x: 32, y: 42, z: Z });
    expect(f.screen.statusRow2()).toMatch(/The powder will pass the kitchen at \(\d+,\d+,z25\)\. It may go off\./);
    expect(f.screen.log.lines.at(-1)).toMatchObject({ severity: 'alert', focus: f.w.index(32, 42, Z) });
    f.w.step(1);
    expect(planned(f.w, f.w.index(32, 42, Z))).not.toBe(0);
  });

  it('says nothing when the way is clear of it', () => {
    const f = split('t1628-clear', 35);
    arm(f.screen);
    f.screen.place({ x: 50, y: 42, z: Z });
    expect(f.screen.statusRow2()).not.toContain('It may go off');
    expect(f.texts().some((t) => t.includes('It may go off'))).toBe(false);
  });

  it('a charge of the blast tool says it too, on a face packed from beside it', () => {
    const f = split('t1628-charge', 46);
    f.screen.tool.kind = 'blast';
    f.screen.commit({ x: 29, y: 42, z: Z }, { x: 29, y: 42, z: Z });
    expect(f.screen.statusRow2()).toMatch(/^The powder will pass the kitchen at/);
    f.screen.tool.kind = 'blast';
    f.screen.tool.charge = 'rune';
    const before = f.texts().length;
    f.screen.commit({ x: 29, y: 41, z: Z }, { x: 29, y: 41, z: Z });
    expect(f.texts().length).toBe(before);
  });
});
