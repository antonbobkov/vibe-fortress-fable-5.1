/**
 * T-938: the picture golden of the fluids and weather layers (23 § Graphical mode › Fluids, fire and
 * weather), through T-935's iso machinery (`iso-harness.ts`). The reference fortress's river, deep
 * and flowing, with a brook stepping down from level 6 to level 1 beside it, a magma pool at three
 * depths, a burning tree and burning grass, under rain (on a frame where drops fall and splash), at
 * two turns; then the same still, with Reduced motion; and a storm on the frame its stroke flashes.
 *
 * The brook, the pool and the fire are a direct setup on the fixture, and the river is taken to be
 * flowing and the weather to be the view's, through readers that say so: the fixture is clear and
 * its river settled. Rewritten only by `npm run golden:update -- iso/fluids-brook`; the PNGs go to
 * `out/golden-iso/`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FluidType, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import { ISO_FRAME_MS, ISO_STORM_SLOT } from '@render/constants';
import { stormStrikes } from '@render/iso/layers/weather';
import { drawView, hashOf, isoFixture, type IsoView, writePng } from './iso-harness';

const NAME = 'iso/fluids-brook';
const file = new URL('./fluids-brook.json', import.meta.url);

interface FluidsView extends IsoView {
  /** 06's weather state the view is drawn under. */
  readonly weather: string;
  /** The presentation clock, ms; 0 is Reduced motion. */
  readonly animMs: number | 'storm-flash';
}

interface FluidsGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly views: readonly FluidsView[];
}

/**
 * The readers as they are, but for the weather state and every liquid tile flowing; the lists of
 * active and burning tiles say the same (the fire is set on the map's flags alone).
 */
function inWeather(readers: ReaderSet, weather: string): ReaderSet {
  const map = readers.map;
  const tiles = (keep: (i: number) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < map.w * map.h * map.d; i += 1) if (keep(i)) out.push(i);
    return out;
  };
  const of = (id: string): unknown => {
    const r = readers.of<object>(id);
    if (id === '06') return new Proxy(r, { get: (t, p) => (p === 'state' ? () => weather : bound(t, p)) });
    if (id === '04') return new Proxy(r, { get: (t, p) => (p === 'isActive' ? () => true : p === 'activeTiles' ? () => tiles((i) => map.fluidLevelAt(i) > 0) : bound(t, p)) });
    if (id === '05') return new Proxy(r, { get: (t, p) => (p === 'burningTiles' ? () => tiles((i) => (map.flagsAt(i) & TileFlag.Burning) !== 0) : bound(t, p)) });
    return r;
  };
  return new Proxy(readers, { get: (t, p) => (p === 'of' ? of : bound(t, p)) });
}

function bound(t: object, p: string | symbol): unknown {
  const v = Reflect.get(t, p) as unknown;
  return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
}

/** The first storm frame, after the first, on which a stroke flashes. */
function stormFlashMs(): number {
  for (let slot = 1; ; slot += 1) if (stormStrikes(slot)) return (slot * ISO_STORM_SLOT + 1) * ISO_FRAME_MS;
}

const updating = (): boolean => process.env['DEEPHOLM_GOLDEN_UPDATE'] === NAME || process.env['DEEPHOLM_GOLDEN_UPDATE'] === 'all';

describe('T-938 the fluids picture golden', () => {
  it('fluids-brook matches test/golden/iso/fluids-brook.json', async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as FluidsGolden;
    const game = await isoFixture({ fixture: golden.fixture, ticks: 0 });
    const map = game.map;
    const z = 27;
    const pour = (x: number, y: number, level: number, type: FluidType): void => {
      const i = map.index(x, y, z);
      expect(map.kindAt(i)).toBe(TileKind.Floor);
      map.setKind(i, TileKind.Open, 0);
      map.fluid[i] = Map3D.packFluid(level, type);
    };
    // The brook: west of the river, stepping down from 6 by the bank to 1.
    for (let k = 0; k < 6; k += 1) pour(47 - k, 76, 6 - k, FluidType.Water);
    // The magma pool, at three bands.
    [[41, 78, 7], [42, 78, 7], [43, 78, 5], [41, 79, 6], [42, 79, 3], [43, 79, 1]].forEach(([x, y, l]) => pour(x as number, y as number, l as number, FluidType.Magma));
    // A tree and two tiles of grass alight.
    for (const [x, y] of [[39, 78], [36, 79], [37, 79]] as const) map.setFlag(map.index(x, y, z), TileFlag.Burning, true);
    expect(map.kindAt(map.index(39, 78, z))).toBe(TileKind.Tree);

    const flash = stormFlashMs();
    const views = golden.views.map((view, n) => {
      const animMs = view.animMs === 'storm-flash' ? flash : view.animMs;
      const r = drawView(inWeather(game.world.readers, view.weather), view, animMs);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/fluids-brook-${n}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 60_000);
});
