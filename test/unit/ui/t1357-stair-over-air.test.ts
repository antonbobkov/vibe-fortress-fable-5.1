/** T-1357: a stair column that ends over open air (a shaft that broke into a cavern's air) says so when designated. */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { precondition, TerrainFacts } from '@systems/terrain';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function fixture() {
  const w = new TestWorld({ seed: 't1357-air', world: 'flat-test', embark: 'default' });
  const facts = new TerrainFacts(w.game.registry);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z),
    submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return { w, f: new FortressScreen(host, keymap, strings) };
}

function stairs(f: FortressScreen, x: number, y: number, top: number, bottom: number): Command[] {
  f.tool.choose('w');
  return f.commit({ x, y, z: top }, { x, y, z: bottom });
}

describe('T-1357 a stair that ends over open air says so', () => {
  it('a shaft broken into a cavern\'s air: the status row and the log name the level it ends at', () => {
    const { w, f } = fixture();
    const x = 30;
    const y = 30;
    // Cavern air at Z-3 and Z-4 under the column, its floor at Z-5; all discovered.
    for (let z = Z - 6; z <= Z; z += 1) for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) w.discover(w.index(x + dx, y + dy, z));
    for (const z of [Z - 3, Z - 4]) w.carve(w.index(x, y, z), TileKind.Open);
    w.carve(w.index(x, y, Z - 5), TileKind.Floor);
    w.step(1);
    const sent = stairs(f, x, y, Z, Z - 5);
    expect(sent.flatMap((c) => c['tiles'] as TileIndex[])).toContain(w.index(x, y, Z - 2));
    const text = `The stairs end over open air at z ${Z - 2}: there is no way down from them. Carve the shaft on below the air, or build stairs up to it.`;
    expect(f.statusRow2()).toBe(text);
    expect(f.log.lines.at(-1)?.text).toBe(text);
    expect(f.log.lines.at(-1)?.focus).toBe(w.index(x, y, Z - 2));
  });

  it('a shaft through solid rock says nothing of air', () => {
    const { w, f } = fixture();
    for (let z = Z - 6; z <= Z; z += 1) w.discover(w.index(30, 30, z));
    w.step(1);
    stairs(f, 30, 30, Z, Z - 5);
    expect(f.statusRow2()).not.toContain('open air');
    expect(f.log.lines.some((l) => l.text.includes('open air'))).toBe(false);
  });
});
