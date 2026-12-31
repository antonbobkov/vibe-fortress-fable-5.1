/**
 * T-1419: 18's numbers pinned at their values. The tuning table against `threats/constants.ts`
 * (object-valued rows parsed by hand), the schedule and cavern rows of `threat-schedules.md` read
 * apart from the exporter and compared with the content field by field, the cavern's initial
 * counts, and morale, spotting, loitering, renown and the siege's trollkin at literal values.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { EntityId } from '@core/types';
import { CANDLE_SPOT_BONUS } from '@systems/buildings/constants';
import * as K from '@systems/threats/constants';
import { checkSpotted, fortressTargets, loiterDays } from '@systems/threats/ai';
import { cavernCap, initialSpawns, type CavernSpawnRow } from '@systems/threats/caverns';
import { moraleBroken, moraleOf, shakeByOwnFire, shakeByTrap, steadyByFoeFelled, steadyByLoot } from '@systems/threats/morale';
import { calculatePartyComposition } from '@systems/threats/parties';
import { calculatePartySize, renownSample, smoothRenown, type ThreatScheduleRow } from '@systems/threats/schedule';
import type { Party } from '@core/components';
import cavernSpawns from '@content/cavernSpawns.json';
import partyCompositions from '@content/partyCompositions.json';
import threatSchedules from '@content/threatSchedules.json';
import { TestWorld } from '../../scenarios/test-world';
import { tuningConstants } from '../system-constants';

const doc = (path: string): string => readFileSync(new URL(`../../../docs/${path}`, import.meta.url), 'utf8');
const SPEC = doc('02-systems/18-threats-monsters-and-raids.md');
const CONTENT = doc('03-content/threat-schedules.md');

/** The value cell of the tuning row whose name cell is `name` (backticks included). */
function cell(name: string): string {
  const line = SPEC.split('\n').find((l) => l.startsWith(`| ${name} |`));
  if (line === undefined) throw new Error(`no row ${name}`);
  return (line.split('|')[2] as string).trim();
}

/** "a 1, b 2" as a record. */
function pairs(text: string): Record<string, number> {
  return Object.fromEntries(text.split(',').map((p) => {
    const [k, v] = p.trim().split(/\s+/);
    return [k as string, Number(v)];
  }));
}

/** The rows of the first table after `heading` in the content file, as cells. */
function tableAfter(heading: string): string[][] {
  const at = CONTENT.indexOf(heading);
  if (at < 0) throw new Error(`no ${heading}`);
  const lines = CONTENT.slice(at).split('\n');
  const start = lines.findIndex((l) => l.startsWith('|'));
  const out: string[][] = [];
  for (let i = start + 2; i < lines.length && (lines[i] as string).startsWith('|'); i += 1) {
    out.push((lines[i] as string).split('|').slice(1, -1).map((c) => c.trim()));
  }
  return out;
}

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

function earliest(text: string): ThreatScheduleRow['earliest'] {
  if (text === '—' || text === '') return null;
  const m = /^year (\d+) (spring|summer|autumn|winter)(?: day (\d+))?$/.exec(text);
  if (m === null) throw new Error(`earliest "${text}"`);
  return { year: Number(m[1]), season: SEASONS.indexOf(m[2] as string), ...(m[3] !== undefined ? { day: Number(m[3]) } : {}) };
}

function perils(text: string): number[] {
  const m = /^(\d)(?:–(\d))?$/.exec(text);
  if (m === null) throw new Error(`peril "${text}"`);
  const lo = Number(m[1]);
  const hi = m[2] === undefined ? lo : Number(m[2]);
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

const KINDS: readonly [string, string, number][] = [
  ['thief', '### Thieves', 0],
  ['bandits', '### Bandits', 0],
  ['ambush', '### Ambushes', 0],
  ['raid', '### Raids', 1],
  ['siege', '### Sieges', 1],
];

describe('T-1419 18 § Tuning constants', () => {
  it('every number row of 18 § Tuning constants is the constant in threats/constants.ts', () => {
    const rows = tuningConstants('02-systems/18-threats-monsters-and-raids.md');
    // T-1576: `OPEN_HALL_TICKS`. T-1486: `REVENANT_SHIFT` and `REVENANT_SEARCH`. T-1490: the barrow keeper's reach by night and day, its truce's ring and its balk. T-1492: `MIST_DAYS_MIN` and `MIST_DAYS_MAX`. T-1495: `RESTLESS_LEASH` and `SHUT_DOOR_SEARCH`. T-1519: the artifacts' renown cap, the captain's and the siege's chance, their peril and year, and the return's. T-1569: the great beasts' six and `FIRST_ROLL_DAYS`. T-1571: the seven of a beast that flies and the charger's ground. T-1563: the six of wrecking that are one number. T-1573: how near a hidden beast shows its eyes. T-1562: `MORALE_TRAP_HEARD`. T-NEW: the two of the dead that draw a bone-caller. T-1691: `REPRISAL_WARNING_DAYS`, on a row of its own since `LULL_DAYS` is a pair. T-1658: `RENOWN_HOLD_TAKEN`. T-1732: `AMBUSH_ON_TILES`. T-1727: `MORALE_TRAP_PARTY`. T-1745: `MORALE_TRAP_FLOOR` and `MORALE_TRAP_FOE`. T-1749: the three of `SIEGE_TALK`. T-1742: `PYRE_FEAR` and `PYRE_FEAR_DAYS`. T-1737: `LEFT_FROST_HOURS`. T-1751: the ten of `SHUT_IN` and `RENOWN_WORD_KEPT`. T-1738: `OLD_HALL_RENOWN` and `AIM_PERMILLE`. T-1751: the ten of `SHUT_IN` and `RENOWN_WORD_KEPT`. T-1762: `CAVE_FAR_SHORE` and `CAVE_BALK_TICKS`. T-1782: `CAVE_HOME_LEAST`, `CAVE_ENOUGH_DAYS`, `CAVE_WAY_TICKS` and `CAVE_HEARS_LEVELS`. T-1816: `WEB_HELD_LINE`, `WEB_LINE_REST_DAYS` and `WEB_PATCH_TILES`. T-1887: `DOOR_NEAR_SEARCH`.
    expect(rows.length).toBe(201);
    expect([K.REVENANT_SHIFT, K.REVENANT_SEARCH]).toEqual([5, 3000]);
    const values: Record<string, number> = { ...(K as unknown as Record<string, number>), CANDLE_SPOT_BONUS };
    for (const row of rows) expect([row.name, values[row.name]]).toEqual([row.name, row.value]);
  });

  it('the rows of lists and pairs, by hand', () => {
    expect(K.MORALE_START).toEqual(pairs(cell('`MORALE_START`')));
    expect(K.MORALE_CASUALTY).toEqual(pairs(cell('`MORALE_CASUALTY`')));
    expect([...K.DEEP_THRESHOLDS]).toEqual(cell('`DEEP_THRESHOLDS`').split(',').map(Number));
    const hexers = Object.fromEntries(cell('`HEXER_FIRST_YEAR`').split(';').map((p) => {
      const m = /peril (\d): year (\d)/.exec(p) as RegExpExecArray;
      return [Number(m[1]), Number(m[2])];
    }));
    expect(K.HEXER_FIRST_YEAR).toEqual(hexers);
    expect([K.RESTLESS_PER_NIGHT_MIN, K.RESTLESS_PER_NIGHT_MAX]).toEqual(cell('`RESTLESS_PER_NIGHT`').split('–').map(Number));
    expect([K.ENGINE_RANGE, K.ENGINE_MIN_RANGE]).toEqual(cell('`ENGINE_RANGE`, `ENGINE_MIN_RANGE`').split(',').map(Number));
    expect([K.ENGINE_TAKEN_LOGS, K.ENGINE_WRECK_LOGS]).toEqual(cell('`ENGINE_TAKEN_LOGS`, `ENGINE_WRECK_LOGS`').split(',').map(Number));
    expect([...K.LULL_DAYS]).toEqual(cell('`LULL_DAYS`').split(',').map(Number));
    const slashed = (name: string): number[] => cell(name).split('/').map(Number);
    expect([K.WRECK_NOTHING_TICKS.raid, K.WRECK_NOTHING_TICKS.siege]).toEqual(slashed('`WRECK_NOTHING_TICKS`'));
    expect([K.WRECK_SHARE_PERCENT.raid, K.WRECK_SHARE_PERCENT.siege]).toEqual(slashed('`WRECK_SHARE_PERCENT`'));
    expect([K.WRECK_TICKS.building, K.WRECK_TICKS.torch, K.WRECK_TICKS.crops, K.WRECK_TICKS.fence]).toEqual(slashed('`WRECK_TICKS`'));
  });
});

describe('T-1419 threat-schedules.md read apart from the exporter', () => {
  const rows = threatSchedules as unknown as (ThreatScheduleRow & { extra?: { trollkin?: string } })[];

  for (const [kind, heading, warningDays] of KINDS) {
    it(`each ${kind} row of the table is the content row, field by field`, () => {
      const table = tableAfter(heading);
      let seen = 0;
      for (const cells of table) {
        const [peril, early, interval, base, perRenown, max, trollkin] = cells as string[];
        for (const p of perils(peril as string)) {
          const row = rows.find((r) => r.kind === kind && r.peril === p);
          expect(row, `${kind} ${p}`).toBeDefined();
          const off = earliest(early as string) === null;
          const [lo, hi] = off ? [0, 0] : (interval as string).split('–').map(Number);
          expect({ peril: p, earliest: row!.earliest, intervalDays: row!.intervalDays, base: row!.base,
            perRenown: row!.perRenown, max: row!.max, warningDays: row!.warningDays }).toEqual({
            peril: p, earliest: earliest(early as string), intervalDays: [lo, hi], base: off ? 0 : Number(base),
            perRenown: off ? 0 : Math.round(Number(perRenown) * 1000), max: off ? 0 : Number(max), warningDays });
          if (kind === 'siege' && !off) expect(row!.extra?.trollkin).toBe(trollkin);
          seen += 1;
        }
      }
      expect(seen).toBe(5);
    });
  }

  it('the named rows at their values: peril-4 siege 18 / 0.50 / 40, 168–224, year 2 autumn; thief and bandit earliest dates', () => {
    const row = (kind: string, peril: number) => rows.find((r) => r.kind === kind && r.peril === peril)!;
    expect(row('siege', 4)).toMatchObject({ base: 18, perRenown: 500, max: 40, intervalDays: [168, 224], earliest: { year: 2, season: 2 } });
    expect(row('thief', 4).earliest).toEqual({ year: 1, season: 0, day: 14 });
    expect(row('thief', 0).earliest).toEqual({ year: 2, season: 0 });
    // No armed party comes to a quiet region (T-1565).
    expect(row('bandits', 0).earliest).toBeNull();
    expect(row('bandits', 1).earliest).toEqual({ year: 1, season: 2 });
    // size = min(max, round(base + renown × perRenown)): a peril-4 siege of renown 0, 30 and 60.
    const s = row('siege', 4);
    expect([0, 30, 60].map((r) => calculatePartySize(s.base, s.perRenown, s.max, r))).toEqual([18, 33, 40]);
  });

  it('each cavern row is the content row; caverns start with the table\'s initial count', () => {
    const table = tableAfter('## Cavern monsters');
    const spawns = cavernSpawns as CavernSpawnRow[];
    expect(table.length).toBe(spawns.length);
    table.forEach((cells, i) => {
      const [tier, species, initial, cap, respawn] = cells as string[];
      expect(spawns[i]).toEqual({ tier: Number(tier), species: (species as string).replace(/`/g, ''),
        initial: (initial as string).replace(/`/g, ''), cap: Number(cap), respawnPermille: Number(respawn) });
    });
    expect(spawns.map((r) => [r.species, r.cap, r.respawnPermille])).toEqual([
      ['cave_crawler', 3, 30], ['giant_cave_spider', 3, 30], ['blind_stalker', 3, 30], ['troll', 2, 20], ['magma_wyrm', 1, 0], ['blind_stalker', 2, 20], ['troll', 2, 20]]);
    expect(spawns.map((r) => initialSpawns(r.initial))).toEqual([
      { packs: 2, min: 1, max: 1 }, { packs: 2, min: 1, max: 1 }, { packs: 2, min: 1, max: 1 }, { packs: 1, min: 1, max: 1 },
      { packs: 0, min: 1, max: 1 }, { packs: 1, min: 1, max: 1 }, { packs: 1, min: 1, max: 1 }]);
    expect([3, 4, 6, 10].map((c) => cavernCap(c, ['fungal_depths']))).toEqual([5, 6, 9, 15]);
    expect(cavernCap(3, [])).toBe(3);
  });

  it('a party\'s archers are the composition table\'s share of its size', () => {
    for (const kind of ['ambush', 'raid', 'siege']) {
      const share = (partyCompositions as { kind: string; roles: { role: string; fraction: number }[] }[])
        .find((c) => c.kind === kind)!.roles.find((r) => r.role === 'archers')!.fraction;
      for (const size of [5, 10, 17]) {
        const archers = calculatePartyComposition(kind, size, 0, 4).filter((m) => m.role === 'archers').length;
        expect([kind, size, archers]).toEqual([kind, size, Math.round((size * share) / 1000)]);
      }
    }
  });
});

describe('T-1419 18 at literal values', () => {
  const party = (purpose: string, morale?: number): Party => ({ purpose, state: 'engage', members: [], ...(morale === undefined ? {} : { morale }) }) as unknown as Party;

  it('morale: a raid at 21 holds, at 20 and 19 it breaks; it starts siege 100, ambush 75, bandits 60', () => {
    expect(moraleBroken(party('raid', 21), false)).toBe(false);
    expect(moraleBroken(party('raid', 20), false)).toBe(true);
    expect(moraleBroken(party('raid', 19), false)).toBe(true);
    expect(['siege', 'raid', 'ambush', 'bandits'].map((p) => moraleOf(party(p)))).toEqual([100, 90, 75, 60]);
    const raid = party('raid');
    shakeByTrap(raid);
    expect(moraleOf(raid)).toBe(87);
    shakeByOwnFire(raid);
    expect(moraleOf(raid)).toBe(85);
    steadyByFoeFelled(raid);
    expect(moraleOf(raid)).toBe(90);
    steadyByLoot(raid);
    expect(moraleOf(raid)).toBe(92);
  });

  it('a raid loiters 2 days, a siege 5', () => {
    expect(loiterDays('raid')).toBe(2);
    expect(loiterDays('ambush')).toBe(2);
    expect(loiterDays('siege')).toBe(5);
  });

  it('renown from a known wealth and population: goods / 700 with food at 10%, trade / 400, 0.2 a dwarf', () => {
    expect(renownSample({ goods: 7000, food: 7000 }, 4000, 50)).toEqual({ goods: 11, trade: 10, people: 10 });
    // The exponential mean over 28 days: 2 / 29 of the step.
    const next = smoothRenown({ goods: 0, trade: 0, people: 0 }, { goods: 29, trade: 58, people: 0 });
    expect(next.goods).toBeCloseTo(2, 10);
    expect(next.trade).toBeCloseTo(4, 10);
  });

  it('a siege brings 3 + renown / 12 trollkin at peril 4, at most 8; 2 + renown / 15, at most 6, at peril 3', () => {
    const trollkin = (renown: number, peril: number): number =>
      calculatePartyComposition('siege', 20, renown, peril).filter((m) => m.species === 'trollkin').length;
    expect([0, 11, 12, 60, 120].map((r) => trollkin(r, 4))).toEqual([3, 3, 4, 8, 8]);
    expect([0, 15, 60, 120].map((r) => trollkin(r, 3))).toEqual([2, 3, 6, 6]);
  });

  it('spotting: a dwarf sees a stealthed raider at 6 tiles, not 7; a war dog at 10, not 11', () => {
    const w = new TestWorld({ seed: 't1419-spot', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ctx = { world: w.game.world, registry: w.game.registry, readers: w.game.world.readers, tick: w.tick, emit: () => {} } as never;
    const e = w.game.world.entities;
    const dwarf = w.spawnDwarf({ at: w.index(10, 30, Z) });
    const dog = w.spawnTame('dog', w.index(10, 50, Z), { trained: 'war' });
    const targets = fortressTargets(ctx);
    expect(targets.find((t) => t.id === dwarf)?.spotRadius).toBe(6);
    expect(targets.find((t) => t.id === dog)?.spotRadius).toBe(10);
    const sees = (who: EntityId, x: number, y: number): boolean => {
      const tile = w.index(x, y, Z);
      const only = targets.filter((t) => t.id === who);
      return checkSpotted(0 as EntityId, tile, ctx, only);
    };
    expect([5, 6, 7].map((d) => sees(dwarf, 10 + d, 30))).toEqual([true, true, false]);
    expect([9, 10, 11].map((d) => sees(dog, 10 + d, 50))).toEqual([true, true, false]);
    expect(e.alive(dwarf)).toBe(true);
  });
});
