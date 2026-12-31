/**
 * T-1903: the Warband preset's three fighters (Axe 5, Axe 5, Crossbow 5) as a squad that shoots, with one crossbow, 25 bolts and two axes
 * in store, on a stepped `flat-test` map. The game hands the weapons out; the order of the members is another each trial. The foes come
 * from 18 tiles north, and the squad is sent at each of them. The rule before is the same arena on the commit before it.
 */
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { calculateGearTier, calculatePartyComposition, spawnHostileMember } from '@systems/threats';
import { MORALE_START } from '@systems/threats/constants';
import { TestWorld } from './test-world';
import { makeSquad, onMap, standing } from './wild-squad-arena';

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;
const POST = { x: 46, y: 60 };

export interface WhoShootsResult {
  readonly foe: string; readonly seed: number; readonly outcome: 'won' | 'lost' | 'timeout'; readonly ticks: number; readonly dead: number; readonly killed: number;
  /** Whether the crossbow is with the one who can shoot, and how many of the three hold a weapon. */
  readonly marksman: boolean; readonly armed: number;
}

export function whoShootsTrial(foe: string, seed: number): WhoShootsResult {
  const w = new TestWorld({ seed: `t1903-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const post = w.index(POST.x, POST.y, Z);
  for (let k = 0; k < 2; k += 1) w.spawnItem('axe', 'iron', w.index(POST.x + k, POST.y + 2, Z), 1, 1);
  w.spawnItem('crossbow', 'oak', w.index(POST.x + 2, POST.y + 2, Z), 1, 1);
  w.spawnItem('bolt', 'iron', w.index(POST.x + 3, POST.y + 2, Z), 25, 1);
  const axe = { axe: 5, shield: 3, dodge: 2 };
  const fighters = [axe, axe, { crossbow: 5, dodge: 2 }].map((skills, k) => w.spawnDwarf({ at: w.index(POST.x + k, POST.y, Z), ageYears: 40, skills }));
  // Nobody fells trees, so that no axe is kept for it.
  for (const id of fighters) ent.get(id, C.Labors)?.enabled.fill(0);
  w.step(1);
  const order = ORDERS[seed % ORDERS.length] ?? ORDERS[0];
  const squadId = makeSquad(w, 'The Cold Bolts', order.map((k) => fighters[k] as EntityId), true, post);
  w.step(20);
  const weapon = (id: EntityId): EntityId => ent.get(id, C.Equipment)?.weapon ?? 0;
  const items = w.game.registry.table('items');
  const typeOf = (id: EntityId): string => { const item = ent.get(weapon(id), C.Item); return item === undefined ? '' : items.idOf(item.type); };
  const marksman = typeOf(fighters[2] as EntityId) === 'crossbow';
  const armed = fighters.filter((id) => typeOf(id) !== '').length;

  const [kind, size, peril] = foe.split(':') as [string, string, string];
  const at = (k: number): number => w.index(POST.x - 2 + 2 * k, POST.y - 18, Z);
  let foes: EntityId[];
  let partyId = 0;
  if (kind === 'ambush') {
    partyId = ent.create('party');
    ent.add(partyId, C.Party, {
      civ: 'gloam', purpose: 'ambush', members: [], leaderId: 0, state: 'engage', goalTile: post, goalEntity: 0, arrivedTick: w.tick,
      stateSince: w.tick, loot: [], edge: 'n', size: Number(size), morale: MORALE_START['ambush'] ?? 75, ambushSprung: true,
    } as Party);
    foes = calculatePartyComposition('ambush', Number(size), 0, Number(peril)).map((m, k) =>
      spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, m.species, m.role, at(k), calculateGearTier(Number(peril), 'ambush', m.isCaptain), m.isCaptain));
  } else {
    foes = Array.from({ length: Number(size) }, (_, k) => w.spawnCreature(kind, at(k), 'hostile:cavern'));
    for (const id of foes) ent.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  }
  w.step(1);
  for (const targetId of foes) if (ent.alive(targetId)) w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } });
  let outcome: WhoShootsResult['outcome'] = 'timeout';
  let ticks = TICKS_PER_DAY;
  for (let t = 1; t <= TICKS_PER_DAY; t += 1) {
    w.step(1);
    const state = ent.get(partyId, C.Party)?.state ?? 'gone';
    if (fighters.every((id) => !standing(w, id))) { outcome = 'lost'; ticks = t; break; }
    if (partyId !== 0 ? state === 'retreat' || state === 'gone' : foes.every((id) => !onMap(w, id))) { outcome = 'won'; ticks = t; break; }
  }
  w.step(TICKS_PER_DAY);
  return { foe, seed, outcome, ticks, dead: fighters.filter((id) => !ent.alive(id)).length, killed: foes.filter((id) => !ent.alive(id)).length, marksman, armed };
}
