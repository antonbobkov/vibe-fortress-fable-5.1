/**
 * T-1645: the fights of the small map's measures (the dwarf raids' design § 11, measure 2) and a hall to send them from.
 * The hall is the flat test map with every system of the game; the party is `wild-squad-arena`'s, whole squads as they
 * stand; the holders are 18's own compositions.
 */
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { partyOf } from '@app/pocket';
import type { PocketHolder, PocketInput } from '@core/pocket';
import { calculateGearTier } from '@systems/threats/gear';
import { calculatePartyComposition } from '@systems/threats/parties';
import { TestWorld } from './test-world';
import { fieldSquad, type ArenaSquad } from './wild-squad-arena';

export type PocketFight = 'cave' | 'camp' | 'hold';

interface FightRow { readonly squads: readonly ArenaSquad[]; readonly ground: 'cave' | 'stockade'; readonly holders: readonly PocketHolder[]; readonly turnBack: number }

function goblins(kind: 'raid' | 'siege', size: number, peril: number, year: number): PocketHolder[] {
  return calculatePartyComposition(kind, size, 40, peril, false, year, [], 0).slice(0, size)
    .map((m) => ({ kind: 'raider', species: m.species, role: m.role, gearTier: calculateGearTier(peril, kind, m.isCaptain), captain: m.isCaptain }));
}

/** `cave`: 7 against four crawlers and a spider; `camp`: 7 against 13 goblins; `hold`: 14 against 40 behind a gap in a wall. */
export const FIGHTS: Record<PocketFight, FightRow> = {
  cave: {
    squads: ['iron5-skilled'], ground: 'cave', turnBack: 3,
    holders: ['cave_crawler', 'cave_crawler', 'cave_crawler', 'cave_crawler', 'giant_cave_spider'].map((species) => ({ kind: 'beast', species, asleep: true })),
  },
  camp: { squads: ['iron5-skilled'], ground: 'stockade', turnBack: 3, holders: goblins('raid', 13, 2, 3) },
  hold: { squads: ['iron5-skilled', 'iron5-skilled'], ground: 'stockade', turnBack: 6, holders: goblins('siege', 40, 4, 3) },
};

export interface Sending { readonly hall: TestWorld; readonly squadIds: readonly number[] }

export function hallWith(squads: readonly ArenaSquad[], seed = 't1645-hall'): Sending {
  const hall = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const squadIds = squads.flatMap((squad, k) => {
    const s = fieldSquad(hall, squad, 46, 40 + 12 * k, FLAT_TEST_SURFACE_Z);
    return s.bolts === 0 ? [s.guard] : [s.guard, s.bolts];
  });
  hall.step(5);
  return { hall, squadIds };
}

/** The record of fight `n` of a kind for the party as it stands. `turnBack` 0 fights on to the end. */
export function inputFor(sending: Sending, fight: PocketFight, n: number, turnBack = FIGHTS[fight].turnBack): PocketInput {
  const row = FIGHTS[fight];
  return {
    version: 1, seed: `t1645|sortie.fight|${fight}|${n}`, ground: { kind: row.ground, seed: `t1645|${fight}|${n}` },
    startTick: sending.hall.tick + 2400, party: partyOf(sending.hall.game, sending.squadIds), holders: row.holders, turnBack,
  };
}
