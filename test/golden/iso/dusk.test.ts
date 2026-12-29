/**
 * T-1832: the picture golden of the outdoors' light (23 § Graphical mode › The cut, Lighting), through
 * T-935's iso machinery (`iso-harness.ts`): the reference fortress's ground by day, half way through
 * dusk (the day's view with the night's laid over it) and at night. The clock alone is set, on the
 * fixture's day. Rewritten only by `npm run golden:update -- iso/dusk`; the PNGs go to `out/golden-iso/`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '@core/constants';
import { ISO_TWILIGHT_AFTER, ISO_TWILIGHT_HOURS } from '@render/constants';
import { drawView, hashOf, isoFixture, type IsoView, writePng } from './iso-harness';

const NAME = 'iso/dusk';
const file = new URL('./dusk.json', import.meta.url);

interface DuskView extends IsoView {
  readonly time: 'day' | 'half' | 'night';
}

interface DuskGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly views: readonly DuskView[];
}

const updating = (): boolean => process.env['DEEPHOLM_GOLDEN_UPDATE'] === NAME || process.env['DEEPHOLM_GOLDEN_UPDATE'] === 'all';

it('T-1832 day, half dusk and night match test/golden/iso/dusk.json', async () => {
  const golden = JSON.parse(readFileSync(file, 'utf8')) as DuskGolden;
  const { readers } = (await isoFixture({ fixture: golden.fixture, ticks: 0 })).world;
  const cal = readers.calendar;
  const [rise, set] = readers.of<{ daylightHours(): readonly [number, number] }>('06').daylightHours();
  const half = set + ISO_TWILIGHT_HOURS * (ISO_TWILIGHT_AFTER - 0.5);
  const views = golden.views.map((view) => {
    const at = view.time === 'day' ? 12 : view.time === 'half' ? half : 23;
    const day = at >= rise && at < set;
    // The picture's clock alone: the hour, the ticks into it, and 06's flag.
    const calendar = new Proxy(cal, { get: (t, p) => (p === 'hour' ? Math.floor(at) : p === 'tick' ? Math.round((at % 1) * TICKS_PER_HOUR) : p === 'isDaylight' ? day : (Reflect.get(t, p) as unknown)) });
    const r = drawView(new Proxy(readers, { get: (t, p) => {
      const v = p === 'calendar' ? calendar : (Reflect.get(t, p) as unknown);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    } }), view, 1000);
    const hash = hashOf(r);
    if (updating() || hash !== view.hash) writePng(`out/golden-iso/dusk-${view.time}${updating() ? '' : '.actual'}.png`, r);
    return { ...view, hash };
  });
  if (updating()) {
    writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
    return;
  }
  expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
}, 60_000);
