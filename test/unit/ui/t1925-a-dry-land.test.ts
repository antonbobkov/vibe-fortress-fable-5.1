/** T-1925: what a dry land lives on is said: on the supplies page, in the site's Water and Climate rows, by one hint; and the filter leaves one land. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { WorldMapCompositor } from '@render/world-map';
import { localMapSpec, siteSignature, siteSummary, type LocalMapSpec } from '@systems/embark';
import { generate } from '@systems/worldgen';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { EmbarkScreen } from '@ui/screens/embark';
import { WorldMapScreen } from '@ui/screens/world_map';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, palette, press, registry, strings, surface } from './ui-fixture';

const world = generate('cave-b', 32, registry);
const specs: LocalMapSpec[] = [world, generate('t1925', 64, registry)].flatMap((of) =>
  of.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier').map((r) => localMapSpec(of, r.id, registry)));
const site = (what: string, test: (spec: LocalMapSpec) => boolean): LocalMapSpec => {
  const found = specs.find(test);
  if (found === undefined) throw new Error(`no ${what} in these worlds`);
  return found;
};
const coasts = (spec: LocalMapSpec): number => spec.seaEdges?.length ?? 0;
const desert = site('desert by the sea', (s) => s.biome === 'desert' && coasts(s) > 0);
const forest = site('forest by a river', (s) => s.biome === 'temperate_forest' && s.river !== null && coasts(s) === 0 && !s.traits.includes('glasslands'));

function mapScreen(): WorldMapScreen {
  return new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
}

const row = (spec: LocalMapSpec, name: string): string => mapScreen().siteRows(siteSummary(spec, registry)).find(([label]) => label === name)?.[1] ?? '';

describe('T-1925 the site summary', () => {
  it('the Water row says of the sea that it can be drunk and fished, and of a river nothing of the kind', () => {
    expect(row(desert, 'Water')).toMatch(/^the sea to the [a-z, ]+, with a sandy shore; good to drink and full of fish/);
    expect(row(forest, 'Water')).not.toContain('good to drink');
  });

  it('the Climate row says where the summer is too hot for every crop in the open', () => {
    expect(row(desert, 'Climate')).toContain('; too hot in summer for any crop in the open');
    expect(row(forest, 'Climate')).not.toContain('too hot');
    // Pumpkins stand a summer whose mean is their most, and no crop one a degree over it.
    const at = (summerC: number): boolean => {
      const { climate } = siteSummary({ ...desert, tempC: (desert.tempC ?? 0) + summerC - siteSummary(desert, registry).climate.summerC }, registry);
      expect(climate.summerC).toBe(summerC);
      return climate.summerTooHot;
    };
    expect([at(32), at(33)]).toEqual([false, true]);
  });
});

describe('T-1925 the supplies page', () => {
  const page = (spec: LocalMapSpec): string[] => {
    const screen = new EmbarkScreen(registry, 't1925', { name: 'Burntfield', peril: 1, tempC: 20, signature: siteSignature(spec, registry) },
      { embark: () => {}, back: () => {}, confirm: (_id, _params, answer) => answer(true) }, keymap, strings);
    screen.key(press('2'));
    const s = surface(160, 90);
    screen.draw(s);
    return s.lines();
  };

  it('over the goods of a desert stands what is scarce there, and each good of it is marked', () => {
    const lines = page(desert);
    expect(lines.find((line) => line.includes('Scarce here'))?.trim()).toMatch(/^Scarce here \(dear from caravans\): wood, clay, honey, peat[^.]*\.$/);
    const marked = lines.filter((line) => line.includes('☼') && line.includes('scarce here'));
    expect(marked.some((line) => /\bbucket\b/i.test(line))).toBe(true);
    expect(marked.some((line) => /iron|copper/i.test(line))).toBe(false);
  });

  it('a forest has all that the wagon could bring, so nothing is said', () => {
    expect(page(forest).join('\n')).not.toMatch(/scarce here/i);
  });
});

describe('T-1925 the hint of a dry land', () => {
  /** The tips of a hall on this site, each hour of some days of its first year. */
  const tips = (spec: LocalMapSpec, days: readonly number[]): string[] => {
    const w = new TestWorld({ seed: 't1925-hint', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.step(1);
    const r = w.readers;
    const at = (day: number, hour: number): ReaderSet => ({
      has: r.has.bind(r), entities: r.entities, map: r.map, pathing: r.pathing,
      of: (id: string) => (id === '03' ? Object.assign(Object.create(r.of<object>('03')) as object, { spec: () => spec }) : r.of(id)),
      calendar: { tick: (day - 1) * TICKS_PER_DAY + hour * (TICKS_PER_DAY / 24), hour, year: 1, season: Math.floor((day - 1) / DAYS_PER_SEASON), dayOfSeason: ((day - 1) % DAYS_PER_SEASON) + 1 },
    } as unknown as ReaderSet);
    const log = new AnnouncementLog(strings, registry);
    const engine = new HintEngine(registry, defaultUiState(Z), log);
    for (const day of days) for (let hour = 0; hour < 24; hour += 1) engine.onEvents([{ type: 'HourPassed' } as GameEvent], at(day, hour));
    return log.lines.map((line) => line.text).filter((text) => text.includes('Few trees grow here'));
  };

  it('tells a desert by the sea of the sea, the caravans and the first cavern, once, and not before day 6', () => {
    expect(tips(desert, [2, 5])).toEqual([]);
    expect(tips(desert, [6, 7, 20])).toEqual(['☼ Few trees grow here. The sea is good to drink and full of fish. Ask the caravans for logs in [c]. The first cavern has trees, soil and water.']);
  });

  it('says nothing of a sea that is not there, and nothing at all in a forest by a river', () => {
    expect(tips({ ...desert, seaEdges: [] }, [6])).toEqual(['☼ Few trees grow here. Ask the caravans for logs in [c]. The first cavern has trees, soil and water.']);
    expect(tips(forest, [3, 6, 12, 20, 27, 30, 56])).toEqual([]);
  });
});

describe('T-1925 the filter leaves one land', () => {
  const on = (screen: WorldMapScreen): string[] => registry.table('biomes').ids().filter((id) => !screen.filter.excludedBiomes.includes(id)).sort();
  const draw = (screen: WorldMapScreen) => { const s = surface(160, 90); screen.draw(s); return s; };
  const clickOn = (screen: WorldMapScreen, text: string): void => {
    const s = draw(screen);
    const y = s.lines().findIndex((line) => line.includes(text));
    expect(y, text).toBeGreaterThan(-1);
    const x = Array.from(s.lines()[y] as string).join('').indexOf(text);
    screen.pointerDown({ col: x + 1, row: y, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  };

  it('two lands alone are three clicks from the open filter, and a second [o] brings every land back', () => {
    const screen = mapScreen();
    const all = on(screen);
    screen.key(press('f'));
    clickOn(screen, 'desert');
    clickOn(screen, 'only this land');
    expect(on(screen)).toEqual(['desert']);
    clickOn(screen, 'badlands');
    expect(on(screen)).toEqual(['badlands', 'desert']);
    // The list's cursor is on the badlands now: [o] leaves them alone, and again brings all back.
    expect(screen.key(press('o'))).toBe(true);
    expect(on(screen)).toEqual(['badlands']);
    expect(draw(screen).lines().join('\n')).toContain('all lands');
    screen.key(press('o'));
    expect(on(screen)).toEqual(all);
  });
});
