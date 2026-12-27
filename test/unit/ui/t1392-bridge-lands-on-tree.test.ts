/**
 * T-1392: in play-test 28 a one-tile floor over the brook landed on a willow on the far bank, and
 * everything north stayed "no path" for eight days with nothing naming the tree. Placing a floor
 * over open space whose far end is a tree says so; the Jobs panel's no-path help names the bridge
 * when the job lies past it (14 § Constructions, A span of floor; `panels.md` § Jobs).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { jobBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
/** A channel two levels deep across the whole map: the north bank on one side, the dwarves' on the other. */
const CHANNEL = [10, 11, 12, 13];
const TREE_LINE = 'The floor ends at a willow on the far bank: fell it [d] [t] to cross.';

/** A channel two levels deep, or (`brook`) one level deep and full of water, as the play-test's brook was. */
function setup(seed: string, brook = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const terrain = w.game.world.services.terrain;
  const rock = w.game.world.map.materialAt(w.index(0, 0, z - 2));
  for (const y of CHANNEL) for (let x = 0; x < w.map.w; x += 1) {
    terrain.setKind(w.index(x, y, z), TileKind.Open, 0);
    terrain.setKind(w.index(x, y, z - 1), brook ? TileKind.Floor : TileKind.Open, brook ? rock : 0);
    if (brook) w.setFluid(w.index(x, y, z - 1), 7);
  }
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => w.submit(cmd),
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const willow = w.game.registry.table('materials').index('willow');
  const tree = (x: number, y: number): TileIndex => {
    const t = w.index(x, y, z);
    terrain.setKind(t, TileKind.Tree, willow);
    return t;
  };
  return { w, screen: new FortressScreen(host, keymap, strings), tree };
}

function armFloor(screen: FortressScreen): void {
  screen.openPanel('build');
  screen.build.choose('c');
  screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === 'floor');
  expect(screen.build.list.selected).toBeGreaterThanOrEqual(0);
  screen.build.arm();
}

describe('T-1392 a bridge floor that lands on a tree', () => {
  it('a span dragged across the channel onto a tree names the tree, in the status row and the log at the tree', () => {
    const { w, screen, tree } = setup('t1392-drag');
    const willow = tree(45, 9);
    w.step(1);
    armFloor(screen);
    screen.placeMany({ x: 45, y: 13, z }, { x: 45, y: 10, z });
    expect(screen.statusRow2().startsWith(TREE_LINE)).toBe(true);
    const line = screen.log.lines.at(-1);
    expect([line?.severity, line?.text, line?.focus]).toEqual(['alert', TREE_LINE, willow]);
  });

  it('one floor placed at a time says so when the one that lands is placed; open ground beyond says nothing', () => {
    const { w, screen, tree } = setup('t1392-click');
    tree(45, 9);
    w.step(1);
    armFloor(screen);
    // Out from the south bank, one tile after another: the last lands on the willow.
    for (const y of [13, 12, 11]) {
      screen.place({ x: 45, y, z });
      expect(screen.statusRow2()).not.toContain('willow');
      w.step(1);
    }
    screen.place({ x: 45, y: 10, z });
    expect(screen.statusRow2().startsWith(TREE_LINE)).toBe(true);
    // A span beside it, with open ground on the far bank.
    const logged = screen.log.lines.length;
    screen.placeMany({ x: 50, y: 13, z }, { x: 50, y: 10, z });
    expect(screen.statusRow2()).toMatch(/^Floor ×4 placed( ·|$)/);
    expect(screen.log.lines.length).toBe(logged);
    // A floor on the ground beside a tree is no bridge.
    tree(60, 20);
    screen.place({ x: 60, y: 21, z });
    expect(screen.statusRow2()).not.toContain('willow');
  });

  it('the Jobs panel names the bridge over the brook for a job past it, until the tree is felled', () => {
    const { w, screen, tree } = setup('t1392-jobs', true);
    const terrain = w.game.world.services.terrain;
    const granite = w.game.registry.table('materials').index('granite');
    // A bridge built across the channel, landing on a willow.
    for (const y of CHANNEL) terrain.setKind(w.index(45, y, z), TileKind.Floor, granite);
    const willow = tree(45, 9);
    // North of it a depot over two oaks, a woodcutter south.
    const oak = w.game.registry.table('materials').index('oak');
    const oaks = [w.index(45, 4, z), w.index(46, 5, z)];
    for (const t of oaks) terrain.setKind(t, TileKind.Tree, oak);
    const dwarf = w.spawnDwarf({ at: w.index(30, 30, z), skills: { woodcutting: 10 } });
    w.setLabor(dwarf, 'woodcutting');
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'trade_depot', origin: oaks[0] as TileIndex, orientation: 0, priority: 5 }).ok).toBe(true);
    const id = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
    expect(w.readers.of<BuildingsReader>('14').get(id)?.state).toBe('planned');
    const jobs = w.readers.of<JobsReader>('11');
    w.until(() => oaks.every((t) => jobs.byKey(`chop:${t}`)?.blockedReason === 'unreachable'), 2000);
    const chop = jobs.byKey(`chop:${oaks[0]}`);
    expect(chop).toBeDefined();
    // T-1807: a floor nobody built, over a hollow, is no bridge.
    if (chop !== undefined) expect(jobBlockText(screen.ctx, chop).long).not.toContain('willow');
    for (const y of CHANNEL) terrain.setFlag(w.index(45, y, z), TileFlag.Constructed, true);
    // The bridges are read anew when the ways on the map change.
    terrain.setKind(w.index(5, 5, z), TileKind.Wall, granite);
    w.step(1);
    if (chop !== undefined) expect(jobBlockText(screen.ctx, chop).long).toBe(`No path: the bridge at (45,10,z${z}) lands on a willow: fell it [d] [t].`);
    // Felled, the way is open and the help no longer names it.
    terrain.setKind(willow, TileKind.Floor, granite);
    w.step(1);
    const after = jobs.byKey(`chop:${oaks[0]}`);
    if (after !== undefined && after.blockedReason === 'unreachable') expect(jobBlockText(screen.ctx, after).long).not.toContain('bridge at');
  });
});
