/** T-1673, 24 § Input model, Beside deep water: a dig that lets deep water in says so before the click and after it. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { FLUID_FROZEN_BIT, TileKind } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import { precondition, TerrainFacts } from '@systems/terrain';
import { waterStopped } from '@ui/panels/look';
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

function freeze(w: TestWorld, x: number, on: boolean): void {
  const t = w.index(x, 20, Z - 1);
  w.map.fluid[t] = on ? (w.map.fluid[t] as number) | FLUID_FROZEN_BIT : (w.map.fluid[t] as number) & ~FLUID_FROZEN_BIT;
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

  it('T-1968: beside deep ice it says that the water will run in when it thaws, and beside a frozen puddle nothing', () => {
    for (const [level, said] of [[7, true], [2, false]] as const) {
      const { w, f } = beach(`t1968-${level}`, level);
      for (let x = 20; x < 30; x += 1) freeze(w, x, true);
      f.tool.choose('c');
      f.tool.anchor = { x: 24, y: 21, z: Z };
      f.tool.end = { x: 33, y: 21, z: Z };
      const line = '6 beside ice: when it thaws, the water will run in.';
      expect(f.statusRow2().endsWith(` · ${line}`)).toBe(said);
      f.commit(f.tool.anchor, f.tool.end);
      if (said) expect(f.statusRow2()).toBe(`Channel: 10 designated · ${line}`);
      else expect(f.statusRow2()).not.toContain('ice');
      // Half of it thawed: each tile is counted once, as what it lies beside today.
      if (!said) continue;
      for (let x = 20; x < 27; x += 1) freeze(w, x, false);
      f.tool.anchor = { x: 24, y: 21, z: Z };
      f.tool.end = { x: 33, y: 21, z: Z };
      expect(f.statusRow2()).toContain('3 beside deep water: it will run in, and whoever digs there may drown · 3 beside ice');
    }
  });

  it('T-1754: the first such dig brings the hint on how far water runs, once', () => {
    const { f } = beach('t1754-hint', 7);
    f.tool.choose('c');
    f.commit({ x: 24, y: 21, z: Z }, { x: 25, y: 21, z: Z });
    f.commit({ x: 26, y: 21, z: Z }, { x: 27, y: 21, z: Z });
    expect(f.log.lines.filter((l) => l.text.includes('Water runs along its own level'))).toHaveLength(1);
  });

  it('T-1754: Look says of the still, thin end of a run that it goes no farther, and not of a pool', () => {
    const { w } = beach('t1754-look', 7);
    const tunnel = Array.from({ length: 30 }, (_, k) => w.index(30 + k, 20, Z - 1));
    for (const t of tunnel) { w.carve(t, TileKind.Floor); w.discover(t); }
    w.step(400);
    const wet = tunnel.filter((t) => w.map.fluidLevelAt(t) > 0);
    expect(wet.length).toBeLessThan(tunnel.length);
    expect(waterStopped(w.readers, wet[wet.length - 1] as number)).toBe(true);
    expect(waterStopped(w.readers, w.index(20, 20, Z - 1))).toBe(false);
    // With no dry way on, it is a pool like another.
    for (const t of tunnel.slice(wet.length)) w.carve(t, TileKind.Wall);
    expect(waterStopped(w.readers, wet[wet.length - 1] as number)).toBe(false);
  });
});
