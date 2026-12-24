/**
 * T-1523 probe (T1523_PROBE=1, not in npm test): each seed (T1523_SEED, by commas) at each of its cadences or
 * timeline shifts (T1523_AT), played with no captain's artifact and with every raid's and siege's captain
 * given one: `drawn`, the strongest a schedule peril of 2 can draw, and `worst`, the strongest any can.
 * A `defence-year` seed plays its two years (`defence_year_seeds.ts`), a `three-years-p<peril>` one its
 * three. Each arm prints a line tagged `[t1523]` with the dwarves that raids and sieges killed, how many
 * of them the captain that bore the artifact did, the dwarves that died and those that live. The three-year
 * seeds bring the sweep's own tests along: run it with `-t T-1523`.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { C } from '@core/components';
import { playDefenceSeed } from './defence_year_seeds';
import { runThreeYearsSeed } from './three_years_seeds.test';

const ON = process.env['T1523_PROBE'] === '1';
const SEEDS = (process.env['T1523_SEED'] ?? 'defence-year').split(',');
const AT = (process.env['T1523_AT'] ?? '20').split(',').map(Number);
const ARMS = (process.env['T1523_ARMS'] ?? 'none,drawn,worst').split(',');
const TRAITS: Readonly<Record<string, readonly string[]>> = { drawn: ['killer'], worst: ['old_edge', 'killer'] };
const METALS = ['copper', 'copper', 'bronze', 'iron', 'steel'];

const forced = vi.hoisted(() => ({ arm: 'none', warned: 0, bearers: new Set<number>() }));

vi.mock('@systems/threats/captain-art', async (original) => {
  const real = await original<typeof import('@systems/threats/captain-art')>();
  const rollCaptainArt: typeof real.rollCaptainArt = (_registry, roll) => {
    if (forced.arm === 'none' || (roll.kind !== 'raid' && roll.kind !== 'siege')) return null;
    forced.warned += 1;
    const type = roll.tier < 2 ? 'mace' : 'axe';
    return { design: { type, material: METALS[roll.tier]!, traits: TRAITS[forced.arm]!, kind: 'dwarf', quirk: 'gloam_forged', name: `Gnash ${forced.warned}` }, quality: 2 };
  };
  const layCaptainArt: typeof real.layCaptainArt = (world, registry, captain, art, tier) => {
    const laid = real.layCaptainArt(world, registry, captain, art, tier);
    if (laid !== null) forced.bearers.add(captain);
    return laid;
  };
  return { ...real, rollCaptainArt, layCaptainArt };
});

/** The three-year seed's figures, in the fields the verdict reads of a defence-year row. */
function playThreeYearSeed(seed: string, at: number): Record<string, unknown> {
  const raiders = new Set<number>();
  let [raidKilled, captainKilled] = [0, 0];
  const r = runThreeYearsSeed(seed, Number(/-p(\d)/.exec(seed)?.[1] ?? 0), at, (w) => {
    const dwarf = w.game.registry.table('creatures').index('dwarf');
    w.game.world.onEvents((batch) => {
      for (const e of batch) {
        if (e.type === 'HostileSpawned' && ['raid', 'siege'].includes(w.game.world.entities.get(e['partyId'] as number, C.Party)?.purpose ?? '')) raiders.add(e['id'] as number);
        if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && e['species'] === dwarf && raiders.has(e['killerId'] as number)) {
          raidKilled += 1;
          if (forced.bearers.has(e['killerId'] as number)) captainKilled += 1;
        }
      }
    });
  });
  return { seed, watch: at, raids: r.raidsList.filter((x) => x.kind === 'raid' || x.kind === 'siege'), raidKilled, captainKilled, dwarfDeaths: r.dwarfDeaths, living: r.y3Pop, extinctDay: r.extinctDay };
}

describe.skipIf(!ON)('T-1523 a captain\'s artifact forced', () => {
  for (const seed of SEEDS) for (const at of AT) for (const arm of ARMS) {
    it(`${seed} at ${at}, ${arm}`, () => {
      Object.assign(forced, { arm, warned: 0, bearers: new Set<number>() });
      const row = { arm, ...(seed.startsWith('three-years') ? playThreeYearSeed(seed, at) : playDefenceSeed(seed, at)), warned: forced.warned, borne: forced.bearers.size };
      mkdirSync('out', { recursive: true });
      appendFileSync('out/t1523.jsonl', JSON.stringify(row) + '\n');
      console.log(`[t1523] ${JSON.stringify(row)}`);
    }, 1_800_000);
  }
});
