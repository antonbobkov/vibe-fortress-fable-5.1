/** T-1928: with the Stairs tool held the status row says what lies under the cursor, as far as the hall has seen it. */
import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { precondition, TerrainFacts } from '@systems/terrain';
import { CAVERN_BANDS } from '@systems/terrain/api';
import { stairColumn } from '@ui/stair-column';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, registry, strings } from './ui-fixture';

/** The lowest level of the first cavern's band: its floor in this test, two levels of air over it. */
const FLOOR = (CAVERN_BANDS[1] as readonly [number, number])[0];

/** Rock down to a cave of air over a floor at (30, 30), seen from `top` down; the column beside it, (31, 30), is rock to the cave's floor. */
function cave(seen: boolean): { w: TestWorld; f: FortressScreen; row: (x: number, z: number) => string } {
  const w = new TestWorld({ seed: 't1928', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const facts = new TerrainFacts(w.game.registry);
  w.carve(w.index(30, 30, FLOOR), TileKind.Floor);
  w.carve(w.index(31, 30, FLOOR), TileKind.Floor);
  w.carve(w.index(30, 30, FLOOR + 1), TileKind.Open);
  w.carve(w.index(30, 30, FLOOR + 2), TileKind.Open);
  for (let z = FLOOR; z <= FLOOR + 6; z += 1) for (const x of [30, 31]) w.discover(w.index(x, 30, z), seen);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  f.tool.choose('w');
  return { w, f, row: (x, z) => { f.ui.z = z; f.ui.cursor = { x, y: 30 }; return f.statusRow2(); } };
}

describe('T-1928 the way down a cave', () => {
  it('over rock, a cave\'s air and its floor: each level down to the first floor, and a stair that would end in the air', () => {
    const { row } = cave(true);
    expect(row(30, FLOOR + 6)).toMatch(new RegExp(`^Below: rock to z${FLOOR + 3}, open air z${FLOOR + 2} to z${FLOOR + 1}, cave floor z${FLOOR}\\. · Stairs`));
    // One level over the air, a stair cut in the rock has nothing under it.
    expect(row(30, FLOOR + 3)).toMatch(new RegExp(`^Below: open air to z${FLOOR + 1}, cave floor z${FLOOR}\\. A stair here ends over open air at z${FLOOR + 2}\\. · Stairs`));
    expect(row(30, FLOOR + 1)).toMatch(new RegExp(`^Below: cave floor z${FLOOR}\\. · Stairs`));
    // Beside it the rock goes down to the floor: the place to choose, seen from above.
    expect(row(31, FLOOR + 6)).toMatch(new RegExp(`^Below: rock to z${FLOOR + 1}, floor z${FLOOR}\\. · Stairs`));
  });

  it('between the corners of a shaft too, and not where the rock goes down to the floor', () => {
    const { f, row } = cave(true);
    f.tool.anchor = { x: 30, y: 30, z: FLOOR + 6 };
    expect(row(30, FLOOR)).toMatch(new RegExp(`^A stair here ends over open air at z${FLOOR + 2}\\. · Stairs 1×1×7`));
    f.tool.anchor = { x: 31, y: 30, z: FLOOR + 6 };
    expect(row(31, FLOOR)).toMatch(/^Stairs 1×1×7/);
  });

  it('gives away nothing that nobody has seen', () => {
    const { w, row } = cave(false);
    expect(row(30, FLOOR + 6)).toMatch(/^Below: not seen yet\. · Stairs/);
    expect(row(30, FLOOR + 3)).toMatch(/^Below: not seen yet\. · Stairs/);
    // Solid rock beside it reads the same.
    expect(stairColumn(w.readers.map, registry, strings, 40, 30, FLOOR + 6)).toBe('Below: not seen yet.');
    // The cave seen from below, and the rock over it not.
    for (const z of [FLOOR, FLOOR + 1, FLOOR + 2]) w.discover(w.index(30, 30, z));
    expect(row(30, FLOOR + 6)).toMatch(new RegExp(`^Below: not seen yet to z${FLOOR + 3}, open air z${FLOOR + 2} to z${FLOOR + 1}, cave floor z${FLOOR}\\.`));
  });

  it('only the Stairs tool says it', () => {
    const { f, row } = cave(true);
    f.tool.choose('d');
    expect(row(30, FLOOR + 6)).not.toContain('Below');
  });
});
