/**
 * T-1370: a depot placed where no dwarf can reach it says so, naming the bridge; a building whose
 * site's trees are all out of reach says so in its panel; the Jobs panel's no-path help names a
 * floor over water as a bridge.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileKind } from '@core/map3d';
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
/** A channel two levels deep across the whole map: the north edge (every caravan's) on one side. */
const CHANNEL = [10, 11, 12, 13];
const NO_DWARF = 'Trade depot placed where no dwarf can reach it: build a floor across the water as a bridge, or dig a way.';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const terrain = w.game.world.services.terrain;
  for (const y of CHANNEL) for (let x = 0; x < w.map.w; x += 1) {
    terrain.setKind(w.index(x, y, z), TileKind.Open, 0);
    terrain.setKind(w.index(x, y, z - 1), TileKind.Open, 0);
  }
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => w.submit(cmd),
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return { w, screen: new FortressScreen(host, keymap, strings) };
}

function arm(screen: FortressScreen): void {
  screen.openPanel('build');
  screen.build.choose('s');
  screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === 'trade_depot');
  expect(screen.build.list.selected).toBeGreaterThanOrEqual(0);
  screen.build.arm();
}

describe('T-1370 a depot no dwarf can reach', () => {
  it('placing one on the bank no dwarf stands on says so, in the status row and the log; the dwarves\' bank does not', () => {
    const { w, screen } = setup('t1370-place');
    w.spawnDwarf({ at: w.index(30, 30, z) });
    // The connectivity labels follow the cut at the next step.
    w.step(1);
    arm(screen);
    // North of the channel the caravans come, and no dwarf.
    screen.place({ x: 45, y: 4, z });
    expect(screen.statusRow2().startsWith(NO_DWARF)).toBe(true);
    const line = screen.log.lines.at(-1);
    expect(line?.severity).toBe('alert');
    expect(line?.text).toBe(NO_DWARF);
    w.step(1);
    const depot = w.readers.of<BuildingsReader>('14').byType('trade_depot')[0] ?? 0;
    expect(line?.focus).toBe(w.readers.of<BuildingsReader>('14').get(depot)?.footprint[0]);
    // South of it the dwarves reach it; only the caravans' warning is given.
    const logged = screen.log.lines.length;
    screen.place({ x: 45, y: 25, z });
    expect(screen.statusRow2()).toMatch(/^Trade depot placed where Hillfolk, Wildwood and Mountainhome caravans from the north edge cannot reach it/);
    expect(screen.log.lines.slice(logged).map((l) => l.text).some((t) => t.includes('no dwarf'))).toBe(false);
  });

  it('a depot both sides reach is only placed, and with no dwarf at all nothing is said of dwarves', () => {
    const { w, screen } = setup('t1370-both');
    arm(screen);
    w.step(1);
    screen.place({ x: 45, y: 4, z });
    expect(screen.statusRow2()).toMatch(/^Trade depot placed( ·|$)/);
    w.spawnDwarf({ at: w.index(30, 5, z) });
    w.step(1);
    screen.place({ x: 60, y: 4, z });
    expect(screen.statusRow2()).toMatch(/^Trade depot placed( ·|$)/);
  });
});

describe('T-1370 a building whose trees no dwarf can reach', () => {
  /** A depot north of the channel over two trees, a woodcutter on the given side. */
  function site(seed: string, dwarfY: number) {
    const { w, screen } = setup(seed);
    const oak = w.game.registry.table('materials').index('oak');
    const trees = [w.index(45, 4, z), w.index(46, 5, z)];
    for (const t of trees) w.game.world.services.terrain.setKind(t, TileKind.Tree, oak);
    const dwarf = w.spawnDwarf({ at: w.index(30, dwarfY, z), skills: { woodcutting: 10 } });
    w.setLabor(dwarf, 'woodcutting');
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'trade_depot', origin: trees[0] as TileIndex, orientation: 0, priority: 5 }).ok).toBe(true);
    const id = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
    expect(w.readers.of<BuildingsReader>('14').get(id)?.state).toBe('planned');
    return { w, screen, trees, id };
  }

  it('says no dwarf can reach them when every felling it waits on is blocked with no path', () => {
    const { w, screen, trees, id } = site('t1370-panel', 30);
    const jobs = w.readers.of<JobsReader>('11');
    w.until(() => trees.every((t) => jobs.byKey(`chop:${t}`)?.blockedReason === 'unreachable'), 2000);
    screen.building.open(id);
    expect(screen.building.waiting(screen.ctx)).toBe('Waiting for 2 trees on its site to be felled: no dwarf can reach them');
    expect(screen.building.lines(screen.ctx).find((l) => l.id === 'waiting')?.text).toBe('Waiting for 2 trees on its site to be felled: no dwarf can reach them');
    // The Jobs panel's help for the chop names the bridge.
    const chop = jobs.byKey(`chop:${trees[0]}`);
    expect(chop).toBeDefined();
    if (chop !== undefined) expect(jobBlockText(screen.ctx, chop).long).toBe('No path: blocked by water, a locked door or undug rock. A Floor [b > Constructions] over water is a bridge.');
    // One tree left, still out of reach.
    w.game.world.services.terrain.setKind(trees[1] as TileIndex, TileKind.Floor, w.game.registry.table('materials').index('oak'));
    expect(screen.building.waiting(screen.ctx)).toBe('Waiting for a tree on its site to be felled: no dwarf can reach it');
  });

  it('a site its woodcutter reaches only waits for its trees', () => {
    const { w, screen, id } = site('t1370-reach', 5);
    w.step(200);
    screen.building.open(id);
    expect(screen.building.waiting(screen.ctx)).toBe('Waiting for 2 trees on its site to be felled');
  });
});
