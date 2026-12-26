/**
 * T-1705, T-1706: what lies within reach of a hall, and what it has heard of after so many years, by the rule alone: three caravans
 * a year, nothing in stock, no losses and no tracks. The tables of `27-sorties.md` § Places of a region and § What the hall knows.
 * Not part of `npm test`: `T1705=1`, worlds of standard size `T1705_WORLDS` (10), every `T1705_STEP`-th region (17), `T1705_NEWS=0`
 * for the places alone. All the waves are built.
 */
import { describe, it } from 'vitest';
import { HeadlessGame } from '@app/headless';
import { TICKS_PER_YEAR, WORLD_SIZE_STANDARD } from '@core/constants';
import type { TickContext } from '@core/system';
import { contentRegistry } from '@content/loader';
import { placeKey, placesInReach, SortiesSystem } from '@systems/sorties';
import { generate } from '@systems/worldgen';

const registry = contentRegistry();
const WORLDS = Number(process.env['T1705_WORLDS'] ?? 10);
const STEP = Number(process.env['T1705_STEP'] ?? 17);
const WAVE = 5;
const YEARS = [1, 2, 3, 5];
const KINDS = ['beast_cave', 'old_hall', 'barrow_field', 'beast_lair', 'goblin_camp', 'bandit_camp', 'settlement', 'goblin_hold'];

describe.runIf(process.env['T1705'] === '1')('T-1705 what a hall hears of', () => {
  it('counts', () => {
    const count = new Map<string, number>();
    const add = (key: string): void => { count.set(key, (count.get(key) ?? 0) + 1); };
    const pct = (a: string, b: string): string => ((100 * (count.get(a) ?? 0)) / Math.max(1, count.get(b) ?? 0)).toFixed(0);
    for (let k = 0; k < WORLDS; k += 1) {
      const map = generate(`t1705-${k}`, WORLD_SIZE_STANDARD, registry);
      const homes = Object.values(map.civHomes);
      for (const { id, peril } of map.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier' && !homes.includes(r.id)).filter((_, i) => i % STEP === 0)) {
        add('halls');
        if (peril >= 2) add('perilous');
        const reach = placesInReach(map, id, registry, WAVE);
        const kinds = (most: number): Set<string> => new Set(reach.filter((p) => p.travel <= most).map((p) => p.kind));
        for (const most of [3, 5, 8, 12]) for (const kind of kinds(most)) {
          add(`${kind} ${most}`);
          if (kind === 'goblin_hold' && peril >= 2) add(`peril hold ${most}`);
        }
        add(`n ${Math.min(30, reach.length)}`);
        if (process.env['T1705_NEWS'] === '0') continue;
        const system = new SortiesSystem({ spec: { regionId: id }, world: map });
        system.wave = WAVE;
        const game = new HeadlessGame({ seed: map.seed, world: 'empty', worldMap: map, systems: [system] });
        const heard = (): Set<string> => new Set(system.reader().seen().map((p) => placeKey(p)));
        for (let year = 1; year <= 5; year += 1) {
          for (const [n, civ] of (['hillfolk', 'wildwood', 'hillfolk'] as const).entries()) {
            const tick = Math.floor((year - 1 + (n + 0.5) / 3) * TICKS_PER_YEAR);
            system.handle({ type: 'CaravanAtDepot', civ, partyId: 1, depotId: 1 } as never, { world: game.world, tick, emit: () => undefined } as unknown as TickContext);
          }
          if (!YEARS.includes(year)) continue;
          const keys = heard();
          for (const kind of KINDS) for (const most of [3, 12]) if (reach.some((p) => p.kind === kind && p.travel <= most && keys.has(placeKey(p)))) add(`heard ${kind} ${most} y${year}`);
        }
      }
    }
    console.log(`[t1705] halls ${count.get('halls')}, at peril 2 or more ${count.get('perilous')}; kind: in reach within 3, 5, 8, 12`);
    for (const kind of KINDS) console.log(`[t1705] ${kind}: ${[3, 5, 8, 12].map((m) => pct(`${kind} ${m}`, 'halls')).join(' ')} | heard of those within 3 after ${YEARS.join(', ')} years: ${YEARS.map((y) => pct(`heard ${kind} 3 y${y}`, `${kind} 3`)).join(' ')} | of those within 12: ${YEARS.map((y) => pct(`heard ${kind} 12 y${y}`, `${kind} 12`)).join(' ')}`);
    console.log(`[t1705] hold for halls at peril 2 or more, within 3, 5, 8, 12: ${[3, 5, 8, 12].map((m) => pct(`peril hold ${m}`, 'perilous')).join(' ')}`);
  }, 3_600_000);
});
