/**
 * T-1325: lower ground under the view's level says where it is. The hover line over an open tile of
 * the view's level whose ground lies a level or more down names that level and the key that goes
 * there (`fortress-screen.md` § Status row 3), and a box drawn on such open air, which marks nothing,
 * says the same after its refusal (24 § Input model). A tile with ground of its own, a creature in
 * view below, and a column down to a wall say what they said before.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import { precondition, TerrainFacts } from '@systems/terrain';
import { FortressScreen, groundBelow, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function fixture(seed: string): { w: TestWorld; f: FortressScreen } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const facts = new TerrainFacts(w.game.registry);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z + 1),
    submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 60, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  for (let dx = 0; dx < 8; dx += 1) for (let dy = 0; dy < 8; dy += 1) for (let z = Z - 2; z <= Z + 2; z += 1) w.discover(w.index(20 + dx, 20 + dy, z));
  return { w, f: new FortressScreen(host, keymap, strings) };
}

describe('T-1325 lower ground says where it is', () => {
  it('the hover line over open air on ground a level down names the level and [<]', () => {
    const { f } = fixture('t1325-hover');
    f.ui.z = Z + 1;
    f.ui.cursor = { x: 22, y: 22 };
    expect(f.hoverLine()).toBe(`Open space · ground 1 level down, on z${Z}: [<] goes down`);
    f.ui.z = Z + 2;
    expect(f.hoverLine()).toBe(`Open space · ground 2 levels down, on z${Z}: [<] goes down`);
  });

  it('a tile with ground of its own, and open air over a wall, say what they said', () => {
    const { w, f } = fixture('t1325-own');
    f.ui.z = Z;
    f.ui.cursor = { x: 22, y: 22 };
    expect(f.hoverLine()).not.toContain('ground');
    const granite = w.game.registry.table('materials').index('granite');
    w.carve(w.index(23, 22, Z), TileKind.Wall, granite);
    expect(groundBelow(w.readers.map, w.index(23, 22, Z + 1))).toBeNull();
    expect(groundBelow(w.readers.map, w.index(22, 22, Z + 1))).toBe(Z);
    f.ui.z = Z + 1;
    f.ui.cursor = { x: 23, y: 22 };
    expect(f.hoverLine()).toBe('Open space');
  });

  it('a dig box on open air over the ground says where the ground is', () => {
    const { f } = fixture('t1325-box');
    f.tool.choose('d');
    f.commit({ x: 20, y: 20, z: Z + 1 }, { x: 23, y: 23, z: Z + 1 });
    expect(f.statusRow2()).toMatch(new RegExp(`The ground here is a level down, on z${Z}: press \\[<\\]\\.$`));
  });

  it('T-1786: a fishing zone over a sunk lake is sent to the bank, not to the lake\'s bed', () => {
    const { w, f } = fixture('t1786-lake');
    for (let x = 20; x < 28; x += 1) for (let y = 20; y < 28; y += 1) w.setFluid(w.index(x, y, Z), 7);
    f.zones.kind = 'fishing';
    f.commitZone({ x: 21, y: 21, z: Z + 1 }, { x: 24, y: 24, z: Z + 1 });
    expect(f.statusRow2()).toContain('Mark the bank, not the water.');
    expect(f.statusRow2()).not.toContain('a level down');
  });
});
