/**
 * T-1221: five founders asleep in the wagon showed a white `×5` and three 3 px `z`s, each of which
 * read as a blue `I` (23 § Graphical mode › Creatures). A tile of sleepers (two or more, every one
 * asleep) now shows one mark, a 5 px `z` and the count beside it (`z×5`), all in `dwarf_asleep`,
 * and its sleepers draw no `z` of their own; a lone sleeper shows the 5 px `z`; a tile where one of
 * the crowd is awake keeps the white count and each sleeper's own `z`.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, LineOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { digitKey, TIMES_KEY } from '@render/sprites/art/marks';
import { SLEEP_Z_RUNS, SLEEP_Z_SIZE } from '@render/sprites/art/sleep';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;
const NAMES = ['Urist Testbeard', 'Kol Ironhand', 'Bomrek Ash', 'Datan Oak', 'Fikod Stone', 'Litast Moss'];

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

/** `asleep` dwarves asleep and `awake` awake, all on the tile (20, 20) of a flat meadow at night or by day. */
function tileOf(asleep: number, awake = 0, night = false): DrawList {
  const hour = night ? 23 : START_HOUR;
  const w = new TestWorld({ seed: 't1221', world: 'flat-test', embark: 'none', startTick: hour * TICKS_PER_HOUR });
  const at = w.index(20, 20, Z);
  const e = w.game.world.entities;
  for (let k = 0; k < asleep + awake; k += 1) {
    const dwarf = w.spawnDwarf({ at, name: NAMES[k] as string });
    if (k >= asleep) continue;
    const brain = e.get(dwarf, C.Brain);
    if (brain === undefined) throw new Error('no brain');
    e.add(dwarf, C.Brain, { ...brain, behavior: 'need', activity: 'sleep', targetTile: at });
  }
  const camera = new IsoCamera(w.readers.map);
  camera.resize(320, 240);
  camera.turnBy(toTurn(0));
  camera.centreOn(20, 20, Z);
  return new IsoRenderer({ registry, palette, atlas }).build({ readers: w.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
}

const frameOf = (key: string): number => atlas.frame(atlas.resolve(key), 'idle', 0, 0).id;

function countOps(list: DrawList): SpriteOp[] {
  const ids = new Set([TIMES_KEY, ...Array.from({ length: 10 }, (_, d) => digitKey(d))].map(frameOf));
  return list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id)).sort((p, q) => p.x - q.x);
}

/** The `z`s drawn: the lines in `dwarf_asleep`, grouped by their top left. */
function zs(list: DrawList): { x: number; y: number; runs: string[] }[] {
  const asleep = palette.color('dwarf_asleep');
  const lines = list.levels.flatMap((l) => l.moving).filter((op): op is LineOp => op.kind === 'line' && op.color === asleep);
  const out: { x: number; y: number; runs: string[] }[] = [];
  for (let k = 0; k + SLEEP_Z_RUNS.length <= lines.length; k += SLEEP_Z_RUNS.length) {
    const group = lines.slice(k, k + SLEEP_Z_RUNS.length);
    const x = Math.min(...group.map((l) => l.x0));
    const y = Math.min(...group.map((l) => l.y0));
    out.push({ x, y, runs: group.map((l) => `${l.x0 - x}-${l.x1 - x},${l.y0 - y}`) });
  }
  expect(lines.length % SLEEP_Z_RUNS.length).toBe(0);
  return out;
}

const Z_RUNS = (): string[] => SLEEP_Z_RUNS.map(([a, b, y]) => `${a}-${b},${y}`);

describe('T-1221 a tile of sleepers shows one z×N mark', () => {
  it('the `z` is 5 px: a top bar, a diagonal of three and a bottom bar', () => {
    expect(SLEEP_Z_SIZE).toBe(5);
    expect(Z_RUNS()).toEqual(['0-4,0', '3-3,1', '2-2,2', '1-1,3', '0-4,4']);
  });

  it('a lone sleeper shows one 5 px `z` and no count', () => {
    const list = tileOf(1);
    const marks = zs(list);
    expect(marks).toHaveLength(1);
    expect(marks[0]?.runs).toEqual(Z_RUNS());
    expect(countOps(list)).toEqual([]);
  });

  it('five sleepers on a tile show one `z` and `×5` beside it, all in dwarf_asleep, and no white count', () => {
    for (const night of [false, true]) {
      const list = tileOf(5, 0, night);
      const marks = zs(list);
      expect(marks, `night ${night}`).toHaveLength(1);
      const count = countOps(list);
      expect(count.map((op) => op.frame.id)).toEqual([frameOf(TIMES_KEY), frameOf(digitKey(5))]);
      const asleep = palette.color('dwarf_asleep');
      // Not darkened by the night (the tint folds the light in), as the `z`'s lines are not.
      for (const op of count) expect(op.tint, `night ${night}`).toBe(asleep);
      // The `z` stands left of the times sign, level with the numerals' rows (a numeral's frame: its outline, then 5 rows).
      const z = marks[0] as { x: number; y: number };
      const times = count[0] as SpriteOp;
      expect(z.x + SLEEP_Z_SIZE).toBeLessThan(times.x - 1);
      expect(z.y).toBe(times.y - times.frame.anchor.y + 1);
    }
  });

  it('two sleepers on a tile show the one mark too, `z×2`', () => {
    const list = tileOf(2);
    expect(zs(list)).toHaveLength(1);
    expect(countOps(list).map((op) => op.frame.id)).toEqual([frameOf(TIMES_KEY), frameOf(digitKey(2))]);
  });

  it('a crowd with one awake keeps the white count and each shown sleeper its own `z`', () => {
    const list = tileOf(4, 1);
    const count = countOps(list);
    expect(count.map((op) => op.frame.id)).toEqual([frameOf(TIMES_KEY), frameOf(digitKey(5))]);
    // White: the overlays' numerals (a white tint by day is no tint at all).
    for (const op of count) expect(op.tint ?? palette.color('white')).toBe(palette.color('white'));
    expect(zs(list).length).toBeGreaterThan(0);
  });
});
