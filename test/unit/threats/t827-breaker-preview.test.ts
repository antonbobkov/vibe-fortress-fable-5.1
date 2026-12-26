/**
 * T-827: the Threats panel's schedule preview names when each siege breaker can first come, at the
 * schedule peril (18 § Siege breakers; `threat-schedules.md` § Siege breakers): the later of the
 * role's first season and the first day a party it comes with is possible, roles of one date
 * together, a role whose renown floor is not reached marked with it. `serene_vale` and a peril-0
 * fortress (no raids or sieges) have no row.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { createEntityStore } from '@core/components';
import type { GameEvent } from '@core/events';
import { RngStream } from '@core/rng';
import type { InitContext, TickContext } from '@core/system';
import type { World } from '@core/world';
import type { LocalMapSpec } from '@systems/embark/spec';
import { ThreatsSystem } from '@systems/threats';
import { breakerPreview, breakersFor } from '@systems/threats/breakers';
import { RENOWN_GOODS_DIVISOR } from '@systems/threats/constants';
import type { BreakerPreview, ThreatsReader } from '@systems/threats/reader';
import { initScheduleAtEmbark } from '@systems/threats/schedule';
import { breakersPreviewText, drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { FLAT_TEST_LAYERS, FLAT_TEST_SPEC, HeadlessGame } from '@app/headless';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from '../ui/ui-fixture';

const registry = contentRegistry();
const YEAR = DAYS_PER_YEAR * TICKS_PER_DAY;
const SEASON = YEAR / 4;

/** Each role's first tick at `peril` from a schedule rolled at embark, as `{ role: [year, season] }`. */
function firsts(peril: number, traits: string[] = []): Record<string, [number, number]> {
  const schedule = initScheduleAtEmbark(registry, peril, traits, new RngStream(1));
  const out: Record<string, [number, number]> = {};
  for (const b of breakerPreview(registry, peril, traits, schedule)) out[b.role] = [Math.floor(b.tick / YEAR) + 1, Math.floor((b.tick % YEAR) / SEASON)];
  return out;
}

describe('T-827 breakerPreview: when each breaker can first come', () => {
  it('peril 4: picklocks spring Y2, rams autumn Y2, sappers Y3, powder autumn Y3, rockgnaws Y4', () => {
    expect(firsts(4)).toEqual({ picklock: [2, 0], ram: [2, 2], sapper: [3, 0], powder: [3, 2], rockgnaw: [4, 0], ladder: [2, 2], engine: [3, 0] });
  });

  it('peril 2: no sieges, so the ram and the rockgnaw come with the late raid; sappers and powder in Y5', () => {
    expect(firsts(2)).toEqual({ picklock: [3, 0], ram: [4, 0], sapper: [5, 0], powder: [5, 0], rockgnaw: [6, 0], ladder: [4, 0] });
  });

  it('peril 1: raids from autumn of Y2, the breakers each a year later than peril 2', () => {
    expect(firsts(1)).toEqual({ picklock: [4, 0], ram: [5, 0], sapper: [6, 0], powder: [6, 0], rockgnaw: [7, 0], ladder: [5, 0] });
  });

  it('peril 0 has no raid or siege to come with, and serene_vale never sees a breaker', () => {
    expect(firsts(0)).toEqual({});
    expect(firsts(4, ['serene_vale'])).toEqual({});
  });

  it('soonest first, and each date is the first on which breakersFor names the role', () => {
    for (const peril of [1, 2, 3, 4]) {
      const schedule = initScheduleAtEmbark(registry, peril, [], new RngStream(1));
      const preview = breakerPreview(registry, peril, [], schedule);
      expect(preview.map((b) => b.tick)).toEqual([...preview.map((b) => b.tick)].sort((a, b) => a - b));
      const sieges = (schedule.get('siege')?.earliestTick ?? -1) >= 0;
      for (const b of preview) {
        const kind = sieges && !['picklock', 'sapper', 'powder'].includes(b.role) ? 'siege' : 'raid';
        expect(breakersFor(registry, kind, peril, b.tick, 1e9, [], sieges)).toContain(b.role);
        expect(breakersFor(registry, kind, peril, b.tick - 1, 1e9, [], sieges)).not.toContain(b.role);
      }
    }
  });
});

describe('T-827 a step of renown moves the breakers to the next peril\'s calendar', () => {
  it('a peril-2 fortress lifted to peril 3 in Year 4 reads peril 3\'s rows, from the day sieges become possible', () => {
    const sys = new ThreatsSystem({ spec: { peril: 2, traits: [] } as unknown as LocalMapSpec });
    const entities = createEntityStore();
    const fortress = { wealthCached: 59 * RENOWN_GOODS_DIVISOR, name: 'TestFort' };
    const world = {
      entities, fortress, emit: () => {},
      // T-1569: the great beasts roll on a stream of their own.
      rngFor: () => new RngStream(1569),
      map: { w: 48, h: 48, columnSurfaceZ: () => 32, index: (x: number, y: number, z: number) => (z * 48 + y) * 48 + x, kindAt: () => 1, fluidLevelAt: () => 0, buildingAtTile: () => 0, hasFlag: () => false },
      services: { spawn: { creature: () => entities.create('creature'), item: () => entities.create('item') } },
    } as unknown as World;
    sys.init({ rng: new RngStream(42), registry, world, register: { panel: () => {}, announcement: () => {} } } as unknown as InitContext);
    const day = (tick: number): void => {
      const ctx = { tick, world, registry, readers: { has: () => false }, emit: (_e: GameEvent) => {} } as unknown as TickContext;
      sys.handle({ type: 'DayPassed', dayOfSeason: 1, season: 0, year: 4 }, ctx);
    };
    const years = (): Record<string, string> =>
      Object.fromEntries(sys.reader().breakerPreview().map((b) => [b.role, `${b.season} Y${b.year}`]));
    day(3 * YEAR);
    expect(years()).toEqual({ picklock: 'spring Y3', ram: 'spring Y4', sapper: 'spring Y5', powder: 'spring Y5', rockgnaw: 'spring Y6', ladder: 'spring Y4' });
    fortress.wealthCached = 100 * RENOWN_GOODS_DIVISOR;
    day(3 * YEAR + TICKS_PER_DAY);
    expect(sys.reader().schedulePeril()).toBe(3);
    // Sieges are possible from the day of the step, so the ram comes with them from then.
    expect(years()).toEqual({ picklock: 'autumn Y2', ram: 'spring Y4', sapper: 'spring Y4', powder: 'spring Y4', rockgnaw: 'spring Y5', ladder: 'spring Y3', engine: 'spring Y4' });
  });
});

describe('T-827 the Threats panel\'s Breakers row', () => {
  const reader = (preview: BreakerPreview[], renown: number): ThreatsReader =>
    ({ breakerPreview: () => preview, renown: () => renown }) as unknown as ThreatsReader;
  const peril2: BreakerPreview[] = [
    { role: 'picklock', season: 'spring', year: 3, renown: 10 },
    { role: 'ram', season: 'spring', year: 4, renown: 10 },
    { role: 'sapper', season: 'spring', year: 5, renown: 20 },
    { role: 'powder', season: 'spring', year: 5, renown: 25 },
    { role: 'rockgnaw', season: 'spring', year: 6, renown: 30 },
  ];

  it('names each role from its date, roles of one date together', () => {
    expect(breakersPreviewText(strings, reader(peril2, 40))).toBe(
      'Breakers: picklocks from Spring, Y3; rams from Spring, Y4; sappers and powder crews from Spring, Y5; rockgnaws from Spring, Y6.');
  });

  it('marks a role whose renown floor the fortress has not reached', () => {
    expect(breakersPreviewText(strings, reader(peril2, 22))).toBe(
      'Breakers: picklocks from Spring, Y3; rams from Spring, Y4; sappers and powder crews (renown 25) from Spring, Y5; rockgnaws (renown 30) from Spring, Y6.');
  });

  it('no row where no breaker comes', () => {
    expect(breakersPreviewText(strings, reader([], 0))).toBeNull();
    expect(breakersPreviewText(strings, null)).toBeNull();
  });

  it('the panel draws it under the sieges, wrapped under itself, at peril 4', () => {
    const spec = { ...FLAT_TEST_SPEC, peril: 4, traits: [] } as LocalMapSpec;
    const w = new TestWorld({ seed: 't827-panel', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec,
      systems: HeadlessGame.standardSystems(spec, FLAT_TEST_LAYERS) });
    w.step(1);
    const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings,
      submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    const s = surface(36, 40);
    drawThreatsPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, new ThreatsPanel(), ctx);
    const lines = s.lines().map((l) => l.trim());
    const at = lines.findIndex((l) => l.startsWith('Breakers:'));
    expect(at).toBeGreaterThan(lines.findIndex((l) => l.startsWith('Sieges')));
    const row = lines.slice(at, lines.findIndex((l, i) => i > at && l.startsWith('Ambushes'))).join(' ');
    expect(row).toBe('Breakers: picklocks (renown 10) from Spring, Y2; rams (renown 10) and ladders (renown 10) from Autumn, Y2.');
    // The later ones are named from the year before they can come (T-1704).
    expect(breakersPreviewText(strings, w.readers.of<ThreatsReader>('18'))).toContain('rockgnaws (renown 30) from Spring, Y4.');
  });
});
