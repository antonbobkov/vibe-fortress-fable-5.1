/**
 * T-1794: the small lines of play-test 57: whose the priority is that [+] steps, one press for a room's beds and
 * doors, what a box over rock or beside a slope is told, whose a thing is, which tiles of the Thane's wish are left.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { Command } from '@core/commands';
import type { TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesReader } from '@systems/dwarves';
import type { PanelContext } from '@ui/panels/context';
import { missingText } from '@ui/panels/rooms';
import { StocksPanel } from '@ui/panels/stocks';
import { whimLine } from '@ui/panels/units';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import type { TreeNode } from '@ui/widgets';
import { keymap, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const sent: Command[] = [];
  const state = { speed: 1 };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => { sent.push(c); w.submit(c); },
    speed: () => state.speed as 1, setSpeed: (s) => { state.speed = s; }, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: (i, k) => k === Designation.Chop && w.map.kindAt(i) === TileKind.Tree,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0, prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: host.submit, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false } as unknown as PanelContext;
  return { w, screen, sent, state, ctx };
}
const press = (key: string) => ({ key, repeat: false, shift: false, ctrl: false, alt: false, meta: false });

describe('T-1794 small lines of play-test 57', () => {
  it('[+] over the dig tool says that it is the priority, and the next fortress begins at 5', () => {
    const { screen, state } = setup('t1794-plus');
    screen.openPanel('designate');
    screen.tool.choose('d');
    screen.key(press('+'));
    expect(state.speed).toBe(1);
    expect(screen.statusRow2()).toBe('The tool\'s priority is 6 (normal). Close the tool, and [+] [-] change the speed again.');
    screen.resetSession();
    expect(screen.tool.priority).toBe(5);
  });

  it('a stockpile drawn over rock says to dig first; trees a level down are counted', () => {
    const { w, screen } = setup('t1794-rock');
    screen.openPanel('zones');
    screen.zones.choose('s');
    screen.commitZone({ x: 10, y: 10, z: z - 3 }, { x: 13, y: 12, z: z - 3 });
    expect(screen.statusRow2()).toBe('Stockpile: this is rock. Dig it first, [d].');
    w.game.world.services.terrain.setKind(w.index(20, 20, z - 1), TileKind.Tree, 0);
    w.map.setFlag(w.index(20, 20, z - 1), TileFlag.Discovered, true);
    screen.openPanel('designate');
    screen.tool.choose('t');
    screen.commit({ x: 18, y: 18, z }, { x: 22, y: 22, z });
    expect(screen.statusRow2()).toContain(`1 of them stands a level down, on z${z - 1}: press [<].`);
  });

  it('[End] goes to where a dangerous animal came in, when no danger is newer', () => {
    const { w, screen } = setup('t1794-end');
    const at = w.index(30, 12, z);
    const boar = w.spawnCreature('boar', at, 'wild');
    screen.onEvents([{ type: 'AnimalSpawned', id: boar, species: 'boar' }]);
    expect(screen.statusRow2()).toBe('Paused. [End] goes to the animal.');
    screen.goToDanger();
    expect(screen.ui.mark).toEqual({ x: 30, y: 12, z });
  });

  it('Stocks names the one dwarf who owns what cannot be used', () => {
    const { w, ctx } = setup('t1794-owned');
    const dwarf = w.spawnDwarf({ at: w.index(12, 12, z), name: 'Frode Ironfoot' });
    const spear = w.spawnItem('spear', 'copper', w.index(14, 12, z));
    w.spawnItem('spear', 'copper', w.index(15, 12, z));
    w.game.world.services.items!.setOwner(spear, dwarf);
    const panel = new StocksPanel();
    const expand = (nodes: readonly TreeNode[]): void => { for (const n of nodes) { panel.tree.expanded.add(n.id); expand(n.children); } };
    expand(panel.visibleForest(ctx));
    for (let k = 0; k < 20 && panel.selectedNode(ctx) !== `item:${spear}`; k += 1) panel.move(1, ctx);
    expect(panel.useLine(ctx).text).toBe('Usable 0 of 1: 1 owned by Frode Ironfoot');
  });

  it('the wish for an engraved bedroom names the walls not marked, once some of it is', () => {
    const { w, ctx } = setup('t1794-wish');
    const thane = w.spawnDwarf({ at: w.index(12, 12, z) });
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' });
    const tiles: TileIndex[] = [w.index(20, 11, z), w.index(21, 11, z)];
    const wall = w.index(22, 11, z);
    w.game.world.services.terrain.setKind(wall, TileKind.Wall, w.map.materialAt(w.index(22, 11, z - 1)));
    const room = w.zone('bedroom', tiles);
    w.build('bed', tiles[0] as TileIndex, 'oak');
    w.game.world.applyCommand({ type: 'AssignRoom', zoneId: room, dwarfId: thane });
    for (const t of [...tiles, wall]) w.map.setFlag(t, TileFlag.Smoothed, true);
    (w as unknown as { dwarves: { whim: unknown } }).dwarves.whim = { id: 'whim_engraved_room', setTick: 0 };
    const line = (): string => whimLine(ctx, w.readers.of<DwarvesReader>('10').whim()!).replace(/\u00a0/g, ' ');
    expect(line()).not.toContain('Not marked');
    for (const t of tiles) w.map.setFlag(t, TileFlag.Engraved, true);
    expect(line()).toContain('2 of 3 tiles engraved, not yet. Engrave them with Designate [d]. Not marked: 1 in the east wall.');
  });

  it('beds and doors are ordered in one press', () => {
    const { ctx } = setup('t1794-room');
    expect(missingText(ctx, [{ type: 'bed', recipeId: 'x', quantity: 3 }, { type: 'door', recipeId: 'y', quantity: 2 }])).toBe('3 (bed), 2 (door)');
  });
});
