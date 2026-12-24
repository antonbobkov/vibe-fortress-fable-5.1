/**
 * T-1523 probe (T1523_PROBE=1, not in npm test): one `defence_year` seed at one watch cadence
 * (T1523_SEED, T1523_WATCH), played with no captain's artifact and with every raid's captain given
 * one: `drawn`, the strongest its schedule peril (2) can draw, and `worst`, the strongest any can.
 * Each arm prints the seed's row (`defence_year_seeds.ts`) tagged `[t1523]`, with the arm, whether the
 * captain bore it, and the dwarves a captain killed.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { beforeEach, describe, it, vi } from 'vitest';
import { DEFENCE_YEAR_SEEDS, playDefenceSeed } from './defence_year_seeds';

const ON = process.env['T1523_PROBE'] === '1';
const SEED = process.env['T1523_SEED'] ?? DEFENCE_YEAR_SEEDS[0]!;
const WATCH = Number(process.env['T1523_WATCH'] ?? 20);
const ARMS = (process.env['T1523_ARMS'] ?? 'none,drawn,worst').split(',');
const TRAITS: Readonly<Record<string, readonly string[]>> = { drawn: ['killer'], worst: ['old_edge', 'killer'] };

const forced = vi.hoisted(() => ({ arm: 'none', warned: 0, borne: 0 }));

vi.mock('@systems/threats/captain-art', async (original) => {
  const real = await original<typeof import('@systems/threats/captain-art')>();
  const rollCaptainArt: typeof real.rollCaptainArt = (_registry, roll) => {
    if (forced.arm === 'none' || roll.kind !== 'raid') return null;
    forced.warned += 1;
    return { design: { type: 'axe', material: 'iron', traits: TRAITS[forced.arm]!, kind: 'dwarf', quirk: 'gloam_forged', name: `Gnash ${forced.warned}` }, quality: 2 };
  };
  const layCaptainArt: typeof real.layCaptainArt = (...args) => {
    const laid = real.layCaptainArt(...args);
    if (laid !== null) forced.borne += 1;
    return laid;
  };
  return { ...real, rollCaptainArt, layCaptainArt };
});

describe.skipIf(!ON)('T-1523 a captain\'s artifact on the defence-year seeds', () => {
  beforeEach(() => Object.assign(forced, { warned: 0, borne: 0 }));
  for (const arm of ARMS) {
    it(`${SEED} at cadence ${WATCH}, ${arm}`, () => {
      forced.arm = arm;
      const row = { arm, ...playDefenceSeed(SEED, WATCH), warned: forced.warned, borne: forced.borne };
      mkdirSync('out', { recursive: true });
      appendFileSync('out/t1523.jsonl', JSON.stringify(row) + '\n');
      console.log(`[t1523] ${JSON.stringify(row)}`);
    }, 1_800_000);
  }
});
