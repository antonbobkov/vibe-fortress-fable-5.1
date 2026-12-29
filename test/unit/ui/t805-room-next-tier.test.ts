/** T-805: the room inspector says the next tier, the enclosure multiplier and one step that raises the score. */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TileFlag, TileKind } from '@core/map3d';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { BuildingsReader } from '@systems/buildings';
import { drawZonesPanel, roomRaiseLines, ZoneTool } from '@ui/panels/zones';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const NBSP = / /g;
const zz = FLAT_TEST_SURFACE_Z - 7;

function fixture() {
  const w = new TestWorld({ seed: 't805-rooms', world: 'flat-test', embark: 'none' });
  w.digRoom(30, 30, zz, 3, 3);
  const tiles = Array.from({ length: 9 }, (_, n) => w.index(30 + (n % 3), 30 + Math.floor(n / 3), zz));
  const room = w.zone('barracks', tiles);
  const sent: Command[] = [];
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
    submit: (cmd) => sent.push(cmd), notice: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
  const tool = new ZoneTool(); tool.selected = room;
  const b = w.readers.of<BuildingsReader>('14');
  const panel = (): string => {
    const s = surface(60, 40);
    drawZonesPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, tool, ctx);
    return s.lines().map((l) => l.trimEnd()).join('\n').replace(NBSP, ' ');
  };
  return { w, room, tiles, ctx, tool, b, panel };
}

describe('T-805 the room inspector says what the next tier needs', () => {
  it('an enclosed room shows ×1.5 on its parts, the next tier and the gap, and smoothing as the step', () => {
    const f = fixture();
    const score = f.b.roomScore(f.room)!;
    // 9 rough stone floor tiles (1 each), 16 rough walls (0), size 9, enclosed: (9 + 9) × 1.5 = 27.
    expect(score).toMatchObject({ enclosed: true, tier: 1 });
    expect(score.score).toBe(27);
    expect(f.b.roomDiagnostics(f.room)).toMatchObject({ rough: 25, smoothGain: 50, plainSmoothed: 0 });
    const text = f.panel();
    expect(text).toContain('Room: Modest (score 27)');
    expect(text).toContain('tiles 9 walls 0 furn. 0 size 9 · x1.5 enclosed');
    expect(text).toContain('Decent at 60: 33 to go');
    expect(text).not.toContain('enclose it');
    expect(text).toContain('Raises it: smooth 25 tiles (+75)');
  });

  it('an open room says how far the next tier is and to enclose it, without the multiplier', () => {
    const f = fixture();
    f.w.map.setKind(f.w.index(29, 29, zz), TileKind.Floor, f.w.map.materialAt(f.w.index(29, 29, zz)));
    const score = f.b.roomScore(f.room)!;
    expect(score).toMatchObject({ enclosed: false, tier: 0, score: 18 });
    const text = f.panel();
    expect(text).toContain('tiles 9 walls 0 furn. 0 size 9\n');
    expect(text).not.toContain('x1.5 enclosed');
    expect(text).toContain('Modest at 20: 2 to go · enclose it for x1.5');
    expect(text).toContain('Not enclosed: 1 open border tile');
    expect(text).toContain('Raises it: smooth 24 tiles (+48)');
  });

  it('offers the best step first: what closes the gap, then what brings most, engraving by the hands there are (T-1741)', () => {
    const f = fixture();
    for (const t of f.tiles) f.w.map.setFlag(t, TileFlag.Smoothed, true);
    // Nine smoothed floors: a masterwork on each adds 45; an engraver who never did it makes 0.27 of a tier, × 9 × 1.5.
    expect(f.b.roomDiagnostics(f.room)).toMatchObject({ plainSmoothed: 9, engraveMax: 45, rough: 16 });
    expect(f.panel()).toContain('Raises it: smooth 16 tiles (+48)');
    for (let x = 29; x <= 33; x += 1) for (let y = 29; y <= 33; y += 1) {
      const t = f.w.index(x, y, zz);
      if (f.w.map.kindAt(t) === TileKind.Wall) f.w.map.setFlag(t, TileFlag.Smoothed, true);
    }
    // (27 + 32 + 9) x 1.5 = 102: 48 to Fine at 150, and 31 tiles more would bring 93.
    const text = f.panel().replace(/\s+/g, ' ');
    expect(text).toContain('Raises it: dig it wider: 31 more tiles would count (about +93)');
    expect(text).toContain('Or: engrave 25 tiles (about +7)');
  });

  it('a legend engraves for more than a novice', () => {
    const f = fixture();
    for (const t of f.tiles) f.w.map.setFlag(t, TileFlag.Smoothed, true);
    f.w.spawnDwarf({ at: f.tiles[0]!, skills: { engraving: 20 } });
    f.w.step(1);
    // Nine floors at 3.5, x 1.5.
    expect(f.panel().replace(/\s+/g, ' ')).toContain('engrave 9 tiles (about +48)');
  });

  it('a zone smaller than the floor round it: a larger one comes first, with the score it brings (T-1741)', () => {
    const f = fixture();
    f.w.digRoom(40, 30, zz, 6, 6);
    for (let k = 0; k < 36; k += 1) f.w.map.setFlag(f.w.index(40 + (k % 6), 30 + Math.floor(k / 6), zz), TileFlag.Discovered, true);
    const small = f.w.zone('barracks', [f.w.index(42, 32, zz), f.w.index(43, 32, zz)]);
    f.tool.selected = small;
    const before = f.b.roomScore(small)!.score;
    expect(f.b.roomGrowth(small)).toEqual({ tiles: 34, gain: (36 + 36) * 1.5 - before });
    expect(f.panel().replace(/\s+/g, ' ')).toContain('Raises it: make the zone larger [e]: 34 more tiles would count (about +104)');
  });

  it('a room that lacks its furniture shows its needs and not the way up', () => {
    const f = fixture();
    f.w.digRoom(40, 30, zz, 2, 2);
    const bedroom = f.w.zone('bedroom', [f.w.index(40, 30, zz), f.w.index(41, 30, zz)]);
    f.tool.selected = bedroom;
    const text = f.panel();
    expect(text).toContain('Needs a bed');
    expect(text).not.toContain(' to go');
    expect(text).not.toContain('Raises it');
  });

  it('a room at the size cap with every tile worked names statues and fine furniture; royal has no next tier', () => {
    const f = fixture();
    const big = Array.from({ length: 40 }, (_, n) => f.w.index(10 + (n % 8), 10 + Math.floor(n / 8), zz));
    f.w.digRoom(10, 10, zz, 8, 5);
    for (const t of big) { f.w.map.setFlag(t, TileFlag.Smoothed, true); f.w.map.setFlag(t, TileFlag.Engraved, true); }
    for (let x = 9; x <= 18; x += 1) for (let y = 9; y <= 15; y += 1) {
      const t = f.w.index(x, y, zz);
      if (f.w.map.kindAt(t) === TileKind.Wall) { f.w.map.setFlag(t, TileFlag.Smoothed, true); f.w.map.setFlag(t, TileFlag.Engraved, true); }
    }
    const hall = f.w.zone('barracks', big);
    f.tool.selected = hall;
    expect(f.panel().replace(/\s+/g, ' ')).toContain('Raises it: statues and fine furniture (poor work adds nothing)');
    // A royal room has no tier above it, so neither line shows.
    const royal = { ...f.b.roomScore(hall)!, score: 1200, tier: 5 as const };
    expect(roomRaiseLines(f.ctx, royal, f.b.roomDiagnostics(hall)!, f.b.roomGrowth(hall)!)).toEqual([]);
  });
});
