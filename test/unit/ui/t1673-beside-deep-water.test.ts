/** T-1673, 24 § Input model, Beside deep water: a dig that lets deep water in says so before the click and after it. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { TileKind } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import { precondition, TerrainFacts } from '@systems/terrain';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

/** A pond of the given depth in the ground below the beach, x 20–29 on row 20, and the screen over it. */
function beach(seed: string, level: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const facts = new TerrainFacts(w.game.registry);
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 42, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  for (let x = 20; x < 30; x += 1) {
    w.carve(w.index(x, 20, Z), TileKind.Open);
    w.carve(w.index(x, 20, Z - 1), TileKind.Floor);
    w.discover(w.index(x, 20, Z - 1));
    w.setFluid(w.index(x, 20, Z - 1), level);
  }
  return { w, f: new FortressScreen(host, keymap, strings), sent };
}

describe('T-1673 a channel by the sea', () => {
  it('counts the tiles that let deep water in while the box is drawn and once it is sent, and marks them all the same', () => {
    const { f, sent } = beach('t1673-deep', 7);
    const [a, b] = [{ x: 24, y: 21, z: Z }, { x: 33, y: 21, z: Z }];
    f.tool.choose('c');
    f.tool.anchor = a;
    f.tool.end = b;
    expect(f.statusRow2()).toMatch(/^Channel 10×1 .* · 6 beside deep water: it will run in, and whoever digs there may drown\.$/);
    f.commit(a, b);
    expect(f.statusRow2()).toBe('Channel: 10 designated · 6 beside deep water: it will run in, and whoever digs there may drown.');
    expect(sent.flatMap((c) => (c['tiles'] as number[] | undefined) ?? [])).toHaveLength(10);
  });

  it('says nothing beside a shallow stream', () => {
    const { f } = beach('t1673-shallow', 2);
    f.tool.choose('c');
    f.tool.anchor = { x: 24, y: 21, z: Z };
    f.tool.end = { x: 33, y: 21, z: Z };
    expect(f.statusRow2()).not.toContain('water');
    f.commit(f.tool.anchor, f.tool.end);
    expect(f.statusRow2()).not.toContain('water');
  });
});
