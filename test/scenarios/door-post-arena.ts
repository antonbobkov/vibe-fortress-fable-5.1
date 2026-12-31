/**
 * T-1904: a squad on `hold` at a post behind the hall's one door, and a sprung goblin ambush before it, on a stepped `flat-test` map.
 *
 * All on one level in the rock: a cave (the outside), a wall with a door in it that anybody opens, a room of fifteen by nine behind it,
 * and a passage from the room's far wall to the hall where the soldiers are when it springs. `called`: they come up the passage
 * one after another to their post; `posted`: they stand there already. The passage opens at a random place of the wall.
 *
 * The post is `line:<d>`, `d` tiles straight behind the door, `side:<k>`, `k` tiles to the side of the tile two behind it,
 * or `wall:<k>`, `k` tiles to the side of the tile straight behind it, along the wall.
 */
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { calculateGearTier, calculatePartyComposition, spawnHostileMember } from '@systems/threats';
import { MORALE_START } from '@systems/threats/constants';
import { GATHER_SQUADS, type GatherSquad } from './gather-arena';
import { TestWorld } from './test-world';
import { equip, makeSquad, standing, type Kit } from './wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z - 4;
const DOOR = { x: 47, y: 55 };

export interface DoorPostResult {
  readonly post: string; readonly start: string; readonly squad: GatherSquad; readonly foe: string; readonly seed: number;
  readonly outcome: 'won' | 'lost' | 'timeout'; readonly ticks: number; readonly fighters: number; readonly dead: number; readonly killed: number;
  /** Missiles that hit a fighter, and blows at arm's length that did. */
  readonly shot: number; readonly struck: number;
}

export function doorPostTrial(post: string, start: string, squad: GatherSquad, foe: string, seed: number): DoorPostResult {
  const w = new TestWorld({ seed: `t1904-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const rng = w.game.world.rngFor('18');
  let s = (seed * 2654435761 + 12345) >>> 0;
  const rand = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const spec = GATHER_SQUADS[squad];
  const passage = DOOR.x - 6 + Math.floor(rand() * 13);
  w.digRoom(32, 36, Z, 31, 19);
  w.digRoom(DOOR.x, DOOR.y, Z, 1, 1);
  w.digRoom(DOOR.x - 7, DOOR.y + 1, Z, 15, 9);
  w.digRoom(passage, DOOR.y + 10, Z, 1, 8);
  w.digRoom(DOOR.x - 10, DOOR.y + 18, Z, 21, 7);
  for (let x = 32; x <= 62; x += 1) for (let y = 36; y <= 79; y += 1) w.discover(w.index(x, y, Z));
  w.build('door', w.index(DOOR.x, DOOR.y, Z), 'granite');
  const [way, by] = post.split(':') as [string, string];
  const at = way === 'line' ? w.index(DOOR.x, DOOR.y + Number(by), Z) : w.index(DOOR.x + Number(by), DOOR.y + (way === 'wall' ? 1 : 2), Z);
  const fighters: EntityId[] = [];
  for (let k = 0; k < spec.n; k += 1) {
    const from = start === 'posted' ? at : w.index(DOOR.x - 9 + Math.floor(rand() * 19), DOOR.y + 18 + Math.floor(rand() * 7), Z);
    fighters.push(w.spawnDwarf({ at: from, ageYears: 40, skills: { [spec.weapon]: spec.level, shield: spec.level, dodge: spec.level, armor_use: spec.level } }));
  }
  const kit: Kit = { weapon: [spec.weapon, 'iron'], ...(spec.armour ? { shield: ['shield', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'], legs: ['greaves', 'iron'] } : {}) };
  for (let k = 0; k * 6 < fighters.length; k += 1) {
    const squadId = makeSquad(w, `Guard ${k + 1}`, fighters.slice(k * 6, k * 6 + 6), false, at);
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  }
  w.step(1);
  for (const id of fighters) equip(w, id, w.movement.tileOf(id), kit);
  w.step(start === 'posted' ? 60 : 1);

  const [kind, size, peril] = foe.split(':') as ['ambush' | 'raid', string, string];
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, {
    civ: 'gloam', purpose: kind, members: [], leaderId: 0, state: 'engage', goalTile: w.index(DOOR.x, DOOR.y + 20, Z), goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: Number(size), morale: MORALE_START[kind] ?? 100, ...(kind === 'ambush' ? { ambushSprung: true } : {}),
  } as Party);
  const foes = calculatePartyComposition(kind, Number(size), 0, Number(peril)).map((m) => {
    const tile = w.index(DOOR.x - 4 + Math.floor(rand() * 9), DOOR.y - 3 - Math.floor(rand() * 7), Z);
    return spawnHostileMember(w.game.world, w.game.registry, rng, partyId, m.species, m.role, tile, calculateGearTier(Number(peril), kind, m.isCaptain), m.isCaptain);
  });
  w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' });
  const ours = new Set(fighters);
  const theirs = new Set(foes);
  let shot = 0;
  let struck = 0;
  const off = w.game.world.onEvents((events) => {
    for (const e of events) {
      if (e.type !== 'AttackResolved' || e['outcome'] !== 'hit' || !ours.has(Number(e['defenderId'])) || !theirs.has(Number(e['attackerId']))) continue;
      const [a, b] = [ent.get(Number(e['attackerId']), C.Position), ent.get(Number(e['defenderId']), C.Position)];
      if (a !== undefined && b !== undefined && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 1) shot += 1;
      else struck += 1;
    }
  });
  let outcome: DoorPostResult['outcome'] = 'timeout';
  let ticks = TICKS_PER_DAY;
  for (let t = 1; t <= TICKS_PER_DAY; t += 1) {
    w.step(1);
    const state = ent.get(partyId, C.Party)?.state ?? 'gone';
    if (fighters.every((id) => !standing(w, id))) { outcome = 'lost'; ticks = t; break; }
    if (state === 'retreat' || state === 'gone') { outcome = 'won'; ticks = t; break; }
  }
  w.step(TICKS_PER_DAY);
  off();
  return { post, start, squad, foe, seed, outcome, ticks, fighters: fighters.length, dead: fighters.filter((id) => !ent.alive(id)).length, killed: foes.filter((id) => !ent.alive(id)).length, shot, struck };
}
