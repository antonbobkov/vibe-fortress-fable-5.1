/** T-1894, 14 § Rooms: a room open only over a corner is told to build a wall there, where no door fits. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { BuildingsReader } from '@systems/buildings';
import { onRuleHolds } from '@systems/buildings/constructions';
import type { PanelContext } from '@ui/panels/context';
import { drawZonesPanel, ZoneTool } from '@ui/panels/zones';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z - 7;
const LINE = 'Open at a corner: build a wall there';

/** A hall of 3 by 3 at (30, 30), with `dig` dug beside it. */
function hall(dig: (w: TestWorld) => void) {
  const w = new TestWorld({ seed: 't1894', world: 'flat-test', embark: 'none' });
  w.digRoom(30, 30, Z, 3, 3);
  dig(w);
  const room = w.zone('barracks', Array.from({ length: 9 }, (_, n) => w.index(30 + (n % 3), 30 + Math.floor(n / 3), Z)));
  const b = w.readers.of<BuildingsReader>('14');
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
    submit: () => 0, notice: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
  const tool = new ZoneTool();
  tool.selected = room;
  const text = (): string => {
    const s = surface(60, 40);
    drawZonesPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, tool, ctx);
    return s.lines().join('\n').replace(/\u00a0/g, ' ');
  };
  return { w, room, b, text };
}

describe('T-1894 a room open at a corner', () => {
  it('says to build a wall where another room touches it at the corner, and a wall there closes it', () => {
    const f = hall((w) => { w.digRoom(33, 33, Z, 3, 3); });
    const gap = f.w.index(33, 33, Z);
    expect(f.b.roomDiagnostics(f.room)).toMatchObject({ openBorder: [gap], corners: [gap] });
    expect(onRuleHolds(f.w.map, 'floor_between_walls', gap)).toBe(false);
    expect(f.text()).toContain('Not enclosed: 1 open border tile');
    expect(f.text()).toContain(LINE);
    f.w.discover(gap);
    f.w.build('wall', gap);
    expect(f.b.roomDiagnostics(f.room)?.openBorder).toEqual([]);
  });

  it('counts the corners when there is more than one', () => {
    const f = hall((w) => { w.digRoom(33, 33, Z, 3, 3); w.digRoom(27, 27, Z, 3, 3); });
    expect(f.text()).toContain('Open at 2 corners: build a wall at each');
  });

  it('says nothing of a corner at a way in, a side dug open, or a passage where a door fits', () => {
    // A passage in the middle of a side; the whole east side open, its corners with it; a passage that ends at the corner.
    for (const dig of [
      (w: TestWorld) => { w.digRoom(33, 31, Z, 4, 1); },
      (w: TestWorld) => { w.digRoom(33, 29, Z, 2, 5); },
      (w: TestWorld) => { w.digRoom(33, 33, Z, 4, 1); },
    ]) {
      const f = hall(dig);
      expect(f.b.roomDiagnostics(f.room)!.openBorder.length).toBeGreaterThan(0);
      expect(f.b.roomDiagnostics(f.room)!.corners).toEqual([]);
      expect(f.text()).not.toContain('Open at');
    }
  });
});
