/**
 * T-1640: Chop and Gather take no tile nobody has seen (03 § Discovery), a blocked job takes a priority as an open one
 * does (11 § Commands), and an order refused for a whole group is told in one line (24 § Announcements and the log).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import type { Command } from '@core/commands';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import type { JobsReader } from '@systems/jobs';
import type { TerrainSystem } from '@systems/terrain';
import { DesignateTool } from '@ui/panels/designate';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const quiet = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function screenOf(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    // As the game is while paused: each command is applied, and refused, as it is given.
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { w.submit(cmd); w.game.world.commandPhase(true); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 0, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, keymap, strings);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  return screen;
}

describe('T-1640 orders that act', () => {
  it('Chop and Gather leave out the tiles nobody has seen; a dig is still planned blind', () => {
    const w = quiet('t1640-chop');
    const tree = w.index(20, 20, z);
    w.map.setKind(tree, TileKind.Tree, w.game.registry.table('materials').index('pine'));
    const unseen = w.index(21, 20, z);
    w.discover(unseen, false);
    const apply = (cmd: Command): unknown => w.game.world.applyCommand(cmd);
    expect(apply({ type: 'Designate', kind: 'chop', tiles: [tree, unseen], priority: 5 })).toEqual({ ok: true });
    expect([w.map.designationAt(tree), w.map.designationAt(unseen)]).toEqual([Designation.Chop, Designation.None]);
    for (const kind of ['chop', 'gather']) expect(apply({ type: 'Designate', kind, tiles: [unseen] })).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(apply({ type: 'Designate', kind: 'dig', tiles: [unseen] })).toEqual({ ok: true });

    const tool = new DesignateTool();
    tool.kind = 'gather';
    const plan = tool.plan({ map: w.readers.map, precondition: () => true, readers: w.readers } as never, { x: 20, y: 20, z }, { x: 21, y: 20, z });
    expect(plan.commands).toEqual([{ type: 'Designate', tiles: [tree], kind: 'gather', priority: tool.priority }]);
    expect(plan.skipped).toEqual([{ reason: 'ui.status.skip.unseen', n: 1 }]);
  });

  it('a mark of an older save on a tile nobody has seen goes on load, with its job', () => {
    const w = quiet('t1640-load');
    const rock = w.index(20, 20, z - 3);
    const dug = w.index(22, 20, z - 3);
    expect(w.map.hasFlag(rock, TileFlag.Discovered)).toBe(false);
    const core = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
    core.setDesignation(rock, Designation.Chop, 5);
    core.setDesignation(dug, Designation.Dig, 5);
    w.step(2);
    const at = (r: TestWorld['readers']): number[] => r.of<JobsReader>('11').list().map((j) => j.target.ref as number);
    expect(at(w.readers).sort()).toEqual([rock, dug].sort());
    const { game } = roundTrip(w.game);
    expect(game.world.map.designationAt(rock)).toBe(Designation.None);
    game.step(2);
    expect(at(game.world.readers)).toEqual([dug]);
  });

  it('digs that wait their turn take a priority, and their tiles with them', () => {
    const w = quiet('t1640-turn');
    const screen = screenOf(w);
    const tiles = [30, 31, 32, 33].map((x) => w.index(x, 20, z - 3));
    w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles, priority: 5 });
    w.spawnDwarf({ at: w.index(30, 24, z), skills: { mining: 5 } });
    w.step(60);
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.list().map((j) => j.state)).toEqual(['blocked', 'blocked', 'blocked', 'blocked']);
    screen.key(press('j'));
    screen.key(press('p'));
    expect(jobs.list().map((j) => j.priority)).toEqual([4, 4, 4, 4]);
    expect(tiles.map((t) => w.readers.map.designationPriorityAt(t))).toEqual([4, 4, 4, 4]);
    expect(screen.log.lines.filter((l) => l.text.startsWith('Refused'))).toEqual([]);
  });

  it('an order refused for every job of a group is one line, counted once a press', () => {
    const w = quiet('t1640-group');
    const screen = screenOf(w);
    const tiles = [30, 31, 32, 33].map((x) => w.index(x, 20, z - 3));
    w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles, priority: 5 });
    w.step(2);
    screen.key(press('j'));
    const real = w.game.world.applyCommand.bind(w.game.world);
    w.game.world.applyCommand = (cmd) => (cmd.type === 'SetJobPriority' ? { ok: false, reason: 'precondition_failed' } : real(cmd));
    screen.key(press('p'));
    const refused = (): (readonly [string, number])[] => screen.log.lines.filter((l) => l.text.startsWith('Refused')).map((l) => [l.text, l.count] as const);
    expect(refused()).toEqual([['Refused: that job is no longer waiting or under way', 1]]);
    screen.key(press('p'));
    expect(refused()).toEqual([['Refused: that job is no longer waiting or under way', 2]]);
  });
});
