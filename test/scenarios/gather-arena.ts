/**
 * T-1902: soldiers called from a drink, a meal and their post to a kill, on a stepped `flat-test` map.
 *
 * - `cave`: a hall four levels down, a door in its east wall, a passage of twenty steps and a cave with the monsters in it, 30 steps
 *   from the squad's station by the door. The first soldier stands at the station; the others are up to 25 steps farther back,
 *   every second one thirsty and every third hungry, with drink and food at the hall's far end.
 * - `cavern`: the same with no passage: the door opens on one cave, whose monsters are as far off.
 * - `field`: the open ground; a goblin raid comes from the north for a hearth and five civilians, and the squads are sent after all of it when it is
 *   within `FIELD_AT` tiles of the station. The soldiers stand as scattered as in the hall.
 * - `far`: `cave` with a winding passage of some ninety steps.
 * `late` and `laters`: the last so many soldiers eat and are hungry again, the first of them until a share of `late` ticks is over, the last until all are (T-1918).
 * - `rescue`: `cave`, with a miner in it whom the monsters can see.
 */
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { calculateGearTier, calculatePartyComposition, findEdgeTiles, spawnHostileMember } from '@systems/threats';
import { MORALE_START } from '@systems/threats/constants';
import { TestWorld } from './test-world';
import { equip, makeSquad, onMap, standing, type Kit } from './wild-squad-arena';

export type GatherSite = 'cave' | 'cavern' | 'field' | 'rescue' | 'far';
/** Three Novices with a spear each and no armour (the play-test's), five Novices in iron, five Skilled in iron. */
export const GATHER_SQUADS = {
  spears3: { n: 3, level: 2, weapon: 'spear', armour: false },
  iron3: { n: 3, level: 2, weapon: 'axe', armour: true },
  iron5: { n: 5, level: 2, weapon: 'axe', armour: true },
  iron5skilled: { n: 5, level: 8, weapon: 'axe', armour: true },
  iron10: { n: 10, level: 5, weapon: 'axe', armour: true },
} as const;
export type GatherSquad = keyof typeof GATHER_SQUADS;

const Z = FLAT_TEST_SURFACE_Z - 4;
const TOP = FLAT_TEST_SURFACE_Z;
const POST = { x: 45, y: 59 };
const FIELD_AT = 45;
const LONGEST = 2 * TICKS_PER_DAY;

export interface GatherResult {
  readonly site: GatherSite; readonly squad: GatherSquad; readonly squads: number; readonly foe: string; readonly seed: number;
  readonly outcome: 'won' | 'lost' | 'timeout'; readonly ticks: number; readonly fighters: number;
  /** Fighters, others of the hall and foes dead a day after the fight. */
  readonly dead: number; readonly others: number; readonly killed: number;
  /** The tick of the first blow at a fighter, and how many fighters stood within ten tiles of him then; -1 with none. */
  readonly struckAt: number; readonly struckWith: number;
  /** The tick the party set out, when it gathered; -1 when it did not. */
  readonly setOut: number;
  /** How long the first of them stood within ten tiles of a waking foe with no comrade within ten tiles of him, in ticks, and the blood they lost. */
  readonly alone: number; readonly blood: number;
}

/** A small seeded generator for where they stand (test code; the game's streams are untouched). */
function lcg(seed: number): () => number {
  let s = (seed * 2654435761 + 12345) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** `foe`: a species and how many, `cave_crawler:2`; on the field a raid's size and peril, `raid:6:1`. `squads` shares the soldiers out among so many. */
export function gatherTrial(site: GatherSite, squad: GatherSquad, squads: number, foe: string, seed: number, log?: (line: string) => void, late = 0, laters = 1): GatherResult {
  const w = new TestWorld({ seed: `t1902-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const rand = lcg(seed);
  const spec = GATHER_SQUADS[squad];
  const field = site === 'field';
  const z = field ? TOP : Z;
  if (!field) {
    w.digRoom(20, 56, z, 28, 7);
    if (site === 'far') {
      for (const [x, y, wide, high] of [[48, POST.y, 5, 1], [52, 20, 1, 40], [52, 20, 9, 1], [60, 20, 1, 36], [60, 55, 10, 1]] as const) {
        w.digRoom(x, y, z, wide, high);
        for (let dx = 0; dx < wide; dx += 1) for (let dy = 0; dy < high; dy += 1) w.discover(w.index(x + dx, y + dy, z));
      }
    } else w.digRoom(48, POST.y, z, 21, 1);
    if (site === 'cavern') w.digRoom(49, 52, z, 20, 15);
    w.digRoom(69, 52, z, 16, 15);
    for (let x = 20; x <= 84; x += 1) for (let y = 52; y <= 66; y += 1) if (x < 48 ? y >= 56 && y <= 62 : x < 69 && site !== 'cavern' ? y === POST.y : x > 48 || y === POST.y) w.discover(w.index(x, y, z));
    w.build('door', w.index(48, POST.y, z), 'granite');
  }
  w.zone('stockpile', [w.index(21, 57, z), w.index(22, 57, z), w.index(21, 61, z), w.index(22, 61, z)]);
  w.spawnItem('drink', 'ale', w.index(21, 57, z), 20);
  w.spawnItem('easy_meal', 'dimcap', w.index(21, 61, z), 20);
  const fighters: EntityId[] = [];
  for (let k = 0; k < spec.n; k += 1) {
    const at = k === 0 ? w.index(POST.x, POST.y, z) : w.index(21 + Math.floor(rand() * 24), 56 + Math.floor(rand() * 7), z);
    fighters.push(w.spawnDwarf({ at, ageYears: 40, skills: { [spec.weapon]: spec.level, shield: spec.level, dodge: spec.level, armor_use: spec.level } }));
  }
  const post = w.index(POST.x, POST.y, z);
  const size = Math.ceil(spec.n / squads);
  const ids = Array.from({ length: squads }, (_, s) => makeSquad(w, `Guard ${s + 1}`, fighters.slice(s * size, (s + 1) * size), false, post));
  const others: EntityId[] = field ? Array.from({ length: 5 }, (_, k) => w.spawnDwarf({ at: w.index(44 + k, 75, z), ageYears: 40 })) : site === 'rescue' ? [w.spawnDwarf({ at: w.index(70, 53, z), ageYears: 40 })] : [];
  const kit: Kit = { weapon: [spec.weapon, 'iron'], ...(spec.armour ? { shield: ['shield', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'], legs: ['greaves', 'iron'] } : {}) };
  for (const id of fighters) equip(w, id, w.movement.tileOf(id), kit);
  w.step(1);
  fighters.forEach((id, k) => {
    if (k > 0 && k % 2 === 1) w.setNeed(id, 'thirst', 60);
    else if (k > 0) w.setNeed(id, 'hunger', 60);
  });
  const foes: EntityId[] = [];
  const [kind, a, b] = foe.split(':');
  if (!field) {
    for (let k = 0; k < Number(a); k += 1) {
      const id = w.spawnCreature(kind as string, w.index(76 + Math.floor(rand() * 6), 56 + Math.floor(rand() * 7), z), 'hostile:cavern');
      ent.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
      foes.push(id);
    }
  } else {
    w.build('hearth', w.index(46, 77, z), 'granite');
    const partyId = ent.create('party');
    ent.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: Number(a), morale: MORALE_START['raid'] ?? 100 } as Party);
    const planned = calculatePartyComposition('raid', Number(a), 0, Number(b));
    const tiles = findEdgeTiles(w.map, 'n', planned.length);
    planned.forEach((m, k) => foes.push(spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, m.species, m.role, tiles[k] as number, calculateGearTier(Number(b), 'raid', m.isCaptain), m.isCaptain)));
  }
  const party = field ? ent.get(foes[0] as EntityId, C.Hostile)?.partyId ?? 0 : 0;

  const at = (id: EntityId): { x: number; y: number; z: number } | undefined => ent.get(id, C.Position);
  const apart = (p: { x: number; y: number }, q: { x: number; y: number }): number => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
  let struckAt = -1;
  let struckWith = 0;
  const ours = new Set(fighters);
  const off = w.game.world.onEvents((events) => {
    for (const e of events) {
      if (struckAt !== -1 || e.type !== 'AttackResolved' || !ours.has(Number(e['defenderId'])) || !foes.includes(Number(e['attackerId']))) continue;
      const p = at(Number(e['defenderId']));
      struckAt = w.tick;
      struckWith = p === undefined ? 0 : fighters.filter((id) => { const q = at(id); return q !== undefined && standing(w, id) && apart(p, q) <= 10; }).length;
    }
  });
  if (field) for (let t = 0; t < LONGEST && !foes.some((id) => { const p = at(id); return p !== undefined && apart(p, POST) <= FIELD_AT; }); t += 1) w.step(1);
  const from = w.tick;
  for (const squadId of ids) for (const targetId of foes) if (ent.alive(targetId)) w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } });
  let outcome: GatherResult['outcome'] = 'timeout';
  let setOut = -1;
  let ticks = LONGEST;
  let alone = 0;
  const sitters = fighters.slice(fighters.length - laters);
  for (let t = 1; t <= LONGEST; t += 1) {
    if (t % 5 === 1) sitters.forEach((id, k) => { if (t < (late * (k + 1)) / laters && ent.alive(id)) w.setNeed(id, 'hunger', 80); });
    w.step(1);
    const close = fighters.filter((id) => { const p = at(id); return p !== undefined && standing(w, id) && foes.some((f) => { const q = at(f); return q !== undefined && standing(w, f) && apart(p, q) <= 10; }); });
    if (close.length === 1 && !fighters.some((id) => { const [p, q] = [at(id), at(close[0] as EntityId)]; return id !== close[0] && standing(w, id) && p !== undefined && q !== undefined && apart(p, q) <= 10; })) alone += 1;
    const g = ent.get(ids[0] as EntityId, C.Squad)?.gather;
    if (setOut === -1 && g?.closed === true && g.tile !== -1) setOut = w.tick - from;
    if (log !== undefined && t % 10 === 0) {
      const say = (id: EntityId): string => { const p = at(id); return p === undefined || !ent.alive(id) ? 'dead' : `${p.x},${p.y}${standing(w, id) ? '' : 'U'}${ent.get(id, C.Brain)?.behavior === 'need' ? 'n' : ''}`; };
      log(`${t} S ${fighters.map(say).join(' ')} F ${foes.map(say).join(' ')} ${JSON.stringify(g ?? null)}`);
    }
    const state = field ? ent.get(party, C.Party)?.state ?? 'gone' : '';
    if (fighters.every((id) => !standing(w, id))) { outcome = 'lost'; ticks = t; break; }
    if (field ? state === 'retreat' || state === 'gone' : foes.every((id) => !onMap(w, id))) { outcome = 'won'; ticks = t; break; }
  }
  const blood = fighters.reduce((sum, id) => { const body = ent.get(id, C.Body); return sum + (body === undefined || !ent.alive(id) ? 100 : 100 - Math.round((100 * body.blood) / body.maxBlood)); }, 0);
  w.step(TICKS_PER_DAY);
  off();
  return {
    site, squad, squads, foe, seed, outcome, ticks, fighters: fighters.length, dead: fighters.filter((id) => !ent.alive(id)).length,
    others: others.filter((id) => !ent.alive(id)).length, killed: foes.filter((id) => !ent.alive(id)).length, struckAt: struckAt === -1 ? -1 : struckAt - from, struckWith, setOut, alone, blood,
  };
}
