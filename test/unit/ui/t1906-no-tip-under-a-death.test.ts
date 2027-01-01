/**
 * T-1906 (play-test 70, cost 8), 24 § Hints, A fight and a death: a tip about seeds stood right under the third death of a
 * spring. A hint waits while the hall is fought and for six hours after a death; what is about the danger comes at once.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

/** A hall in summer, whose clock the test turns by hours from noon of the season's third day. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dwarves = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(20 + k, 20, FLAT_TEST_SURFACE_Z) }));
  const wolf = w.spawnCreature('wolf', w.index(23, 20, FLAT_TEST_SURFACE_Z), 'wild');
  w.step(1);
  const r = w.readers;
  const at = (hour: number): ReaderSet => ({
    has: r.has.bind(r), of: r.of.bind(r), entities: r.entities, map: r.map, pathing: r.pathing,
    calendar: { tick: 40_000 + hour * TICKS_PER_HOUR, hour: (12 + hour) % 24, year: 1, season: 1, dayOfSeason: 3 },
  } as unknown as ReaderSet);
  const ui = defaultUiState(FLAT_TEST_SURFACE_Z);
  const log = new AnnouncementLog(strings, registry);
  const engine = new HintEngine(registry, ui, log);
  // What this bare hall always lacks is no matter here.
  for (const id of ['hint_dig', 'hint_still', 'hint_food', 'hint_hunter', 'hint_shelter', 'hint_depot', 'hint_hospital']) engine.known(id);
  /** The tips of one hour, with its events. */
  const hour = (n: number, ...events: object[]): string[] => {
    const before = log.lines.length;
    engine.onEvents([...events, { type: 'HourPassed' }] as GameEvent[], at(n));
    return log.lines.slice(before).filter((line) => line.text.startsWith('☼')).map((line) => line.text);
  };
  const death = { type: 'CreatureDied', id: dwarves[0], faction: 'fortress', species: registry.table('creatures').index('dwarf') };
  const blow = { type: 'AttackResolved', attackerId: wolf, defenderId: dwarves[1], outcome: 'miss' };
  return { ui, hour, death, blow, dwarves, wolf };
}

const tip = (id: string): unknown => expect.stringContaining(`☼ ${strings.get(`hint.${id}`).split(/[.{]/)[0]!}`);
const HARVEST = { type: 'CropHarvested' };
const LITTER = { type: 'AnimalBorn', species: 'dog' };

describe('T-1906 no tip under a death', () => {
  it('with nobody dead and no fight a tip comes at once', () => {
    const f = hall('t1906-plain');
    expect(f.hour(0, HARVEST)).toEqual([tip('hint_seeds')]);
    expect(f.ui.hintQuiet).toBeNull();
    expect('hintQuiet' in toSaved(f.ui, [])).toBe(false);
  });

  it('a tip due in the hour of a death comes six hours later, and two of them an hour apart', () => {
    const f = hall('t1906-death');
    expect(f.hour(0, f.death, HARVEST, LITTER)).toEqual([]);
    // A save between keeps them.
    const ui = defaultUiState(FLAT_TEST_SURFACE_Z);
    fromSaved(ui, toSaved(f.ui, []));
    expect(ui.hintQuiet).toEqual(f.ui.hintQuiet);
    for (let n = 1; n < 6; n += 1) expect(f.hour(n)).toEqual([]);
    expect(f.hour(6)).toEqual([expect.stringContaining('dog')]);
    expect(f.hour(7)).toEqual([tip('hint_seeds')]);
    expect(f.hour(8)).toEqual([]);
    expect(f.ui.hintQuiet).toBeNull();
  });

  it('the tip about the alert comes at once, in the hour of a death too', () => {
    const f = hall('t1906-alert');
    expect(f.hour(0, f.death, { type: 'ThreatWarning', kind: 'raid' }, HARVEST)).toEqual([tip('hint_alert')]);
  });

  it('a tip waits while a dwarf is fought, and comes an hour after the last blow; dwarves who spar hold up nothing', () => {
    const f = hall('t1906-fight');
    expect(f.hour(0, f.blow, HARVEST)).toEqual([]);
    expect(f.hour(1, f.blow)).toEqual([]);
    expect(f.hour(2)).toEqual([tip('hint_seeds')]);
    const g = hall('t1906-spar');
    expect(g.hour(0, { type: 'AttackResolved', attackerId: g.dwarves[1], defenderId: g.dwarves[2], outcome: 'hit' }, HARVEST)).toEqual([tip('hint_seeds')]);
  });
});
