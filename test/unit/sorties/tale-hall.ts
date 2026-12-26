/** T-1651: a hall that has raids behind it, each with a fight of `sortie-caves.ts` for its own, told as it came home. */

import { Pocket } from '@app/pocket';
import { saveGame } from '@app/game-save';
import type { Film } from '@core/film';
import type { PocketInput, PocketResult } from '@core/pocket';
import type { TickContext } from '@core/system';
import type { Sortie } from '@systems/sorties';
import { TICKS_PER_DAY } from '@core/constants';
import { sortieOn, sortieParty, type SortieCave, type SortieParty } from '../../scenarios/sortie-caves';
import { raidHall, type RaidHall } from './raid-hall';

export interface Told {
  readonly party: SortieParty;
  readonly cave: SortieCave;
  readonly n: number;
  readonly turnBack?: number;
}

const GREEN: SortieParty = { size: 5, skill: 'green', armour: 'leather', hands: ['medic'], mules: 1 };
/** Three fights worth telling: the place taken with one dead, a party that turned back, and one of which nobody came home. */
export const WON: Told = { party: GREEN, cave: { beast: 'cave_crawler', strength: 6 }, n: 1, turnBack: 2 };
export const TURNED: Told = { party: GREEN, cave: { beast: 'warg', strength: 7 }, n: 1, turnBack: 2 };
export const LOST: Told = { party: { size: 4, skill: 'green', armour: 'leather' }, cave: { beast: 'cave_crawler', strength: 9 }, n: 1 };

export interface TaleHall {
  readonly h: RaidHall;
  readonly fights: readonly { readonly input: PocketInput; readonly result: PocketResult }[];
  /** `film`: as the road hands it on; without, a tale from before there were films. */
  tell(input: PocketInput, result: PocketResult, film?: Film): number;
  save(): Promise<Uint8Array>;
}

const parties = new Map<string, ReturnType<typeof sortieParty>>();
const partyOf = (p: SortieParty): ReturnType<typeof sortieParty> => {
  const key = JSON.stringify(p);
  if (!parties.has(key)) parties.set(key, sortieParty(p));
  return parties.get(key) as ReturnType<typeof sortieParty>;
};

export function fightOf({ party, cave, n, turnBack }: Told): { input: PocketInput; result: PocketResult } {
  const input = sortieOn(partyOf(party), cave, n, { turnBack: turnBack ?? 0 });
  return { input, result: new Pocket(input).seal() };
}

export function taleHall(tales: readonly Told[] = []): TaleHall {
  const h = raidHall({ minDays: 1 });
  const system = h.system() as unknown as { sorties: Sortie[]; tell(s: Sortie, ctx: TickContext): void };
  const { game } = h.w;
  const ctx = { world: game.world, readers: h.w.readers, registry: game.registry, tick: game.tick, emit: () => {} } as unknown as TickContext;
  const tell = (input: PocketInput, result: PocketResult, film?: Film): number => {
    const id = system.sorties.length + 1;
    const sortie = {
      id, order: h.order({ turnBack: (input.turnBack ?? 0) > 0 ? 'third' : 'never' }), state: result.outcome === 'lost' ? 'lost' : 'home',
      members: input.party.squads.flatMap((s) => [...s.members]), hands: [...input.party.hands], beasts: (input.party.beasts ?? []).map((b) => b.id),
      supplies: { meals: 1, drinks: 1 }, ordered: game.tick, since: game.tick, left: input.startTick - TICKS_PER_DAY, input, result, ...(film === undefined ? {} : { film }),
      told: { outcome: result.outcome, tick: game.tick, home: [...result.home], dead: result.dead.map((d) => d.id), beasts: [] },
    } as unknown as Sortie;
    system.sorties.push(sortie);
    system.tell(sortie, ctx);
    return id;
  };
  const fights = tales.map(fightOf);
  for (const { input, result } of fights) tell(input, result);
  return { h, fights, tell, save: () => saveGame(game, { worldMap: h.world } as Parameters<typeof saveGame>[1]) };
}
