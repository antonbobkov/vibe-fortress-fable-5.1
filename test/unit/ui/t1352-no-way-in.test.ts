/**
 * T-1352: ten cave crawlers in a cavern walled off from the halls stood as a red "!10" and "Active: 10 cave
 * crawlers" for four years. Hostiles that cannot walk to the fortress are not counted; they show dim, "(no way
 * in)", and count again the moment a way opens. A raiding party's members always count.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { PanelContext } from '@ui/panels/context';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { statusFields, visibleHostiles } from '@ui/status';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function ctxOf(w: TestWorld): PanelContext {
  return { readers: w.readers, registry: w.game.registry, strings, submit: (cmd) => w.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
}

function hostile(w: TestWorld, at: number): number {
  const id = w.spawnCreature('gloam_warrior', at, 'hostile:gloam');
  w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  return id;
}

function threatsText(w: TestWorld): string {
  const s = surface(40, 30);
  drawThreatsPanel(s, { col: 0, row: 0, cols: 40, rows: 30 }, new ThreatsPanel(), ctxOf(w));
  return s.lines().join('\n');
}

describe('T-1352 hostiles with no way in', () => {
  it('are not in !n or Active, show dim as "(no way in)", and count again when a way opens', () => {
    const w = new TestWorld({ seed: 't1352', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(10, 10, z) });
    // A pocket under the surface, walled in by rock all round, seen.
    const deep = z - 3;
    w.digRoom(20, 20, deep, 3, 3);
    for (let y = 19; y <= 23; y += 1) for (let x = 19; x <= 23; x += 1) w.discover(w.index(x, y, deep));
    hostile(w, w.index(20, 20, deep));
    hostile(w, w.index(21, 21, deep));
    w.step(2);
    expect(visibleHostiles(w.readers)).toBe(0);
    expect(statusFields(w.readers, strings, z, 0).some((f) => f.startsWith('!'))).toBe(false);
    const text = threatsText(w);
    expect(text).toContain('Active: none');
    expect(text).toContain('2 goblin warriors (no way in)');
    // A stair dug down to the pocket opens a way: they count at once.
    w.carve(w.index(20, 20, z), TileKind.StairsDown);
    for (let k = 1; k < 3; k += 1) w.carve(w.index(20, 20, z - k), TileKind.StairsUpDown);
    w.carve(w.index(20, 20, deep), TileKind.StairsUp);
    w.step(2);
    expect(visibleHostiles(w.readers)).toBe(2);
    expect(statusFields(w.readers, strings, z, 0)).toContain('!2');
    expect(threatsText(w)).not.toContain('(no way in)');
  });
});
