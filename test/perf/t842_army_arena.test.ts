/**
 * T-842: the army against the raid it draws. A fortress of 80 dwarves at renown 60 (
 * 18 § Renown: the step at which a peril-2 fortress first reads peril 3's rows, 18 § Schedule peril)
 * meets the raid or the siege that renown draws, at region peril 2 (schedule peril 3) and 4, made by
 * the threats system's own composition (`calculatePartyComposition`, `calculateGearTier`).
 *
 * The fortress: a yard closed by a ring of rock on the flat test map, the hearth in it, ten civilians
 * standing for the rest of the fortress, and a gatehouse: a corridor three wide and four deep let into
 * the ring's north side, its iron gate locked at the inner end, with arrow slits (fortifications) on
 * either side and yard behind them: across a ditch one tile wide from the corridor (`T842_GATEHOUSE`
 * `gallery`, the default), or in the corridor's own side walls (`slits`). Ten iron bars lie outside
 * the mouth, the stock a raid loots. The party comes from the north edge, all at once.
 *
 * Armies (`T842_ARMIES`), 15 to 20% of 80 dwarves at most:
 * - `none`: the locked gate alone;
 * - `spears3`: the sweep's squad, three Novices (2) with iron spears and iron mail shirts;
 * - `iron12`, `steel12`: twelve soldiers (15%) in two squads of six, Proficient (10, a year of drill,
 *   16 § Training) in the weapon, shield, dodge and armour, with axe, shield, helm, mail shirt and
 *   greaves of the metal;
 * - `steel16`: sixteen such soldiers (20%);
 * - `steel12+marks`, `iron12+marks`: twelve and four Proficient marksdwarves in helm, mail shirt and
 *   greaves with crossbows and 40 bolts each, all of the metal, one a squad, each behind a slit of the
 *   gatehouse (16, 20%); `steel10+6marks`: ten and six.
 * `T842_STANCE=hold` puts every squad on hold (T-1593).
 * `T842_BOLTS=<n>` makes the marksdwarves one squad with one stack of n bolts in the yard for all of them (T-1597), in
 * place of 40 each at the slits. Its station is the gatehouse; with the gate locked they stand in the yard behind it,
 * where few of them have a line of fire.
 * `h2` (T-1713): the Hearthguard of play-test 47's save H2, each as he is, in plate of steel; `m<n>:<weapon>/<shield>/<dodge>/<armour>/<agility>[/plate]`:
 * so many soldiers in steel with these levels and this Agility (`m6:20/20/20/20/100/plate`), and Strength and Toughness 70.
 * A suffix `@<skill>` sets the trained skill (`steel12@14`). Every melee squad is stationed at the
 * gatehouse mouth (`T842_POST=gate` stations it in the yard, three steps behind the gate, `behind` one step behind it).
 * `inside` and `doorway` leave the gate out, so that the way in is an open doorway one tile wide: the station is the tile
 * inside it, or the doorway itself.
 *
 * A row counts the party's end (`outcome`) and whether it broke on its morale or its losses before its
 * loiter time was out (`broken`, with or without loot), the units of loot carried off, the dwarves dead
 * a day after with no medic (and how many died after the party broke), raiders killed, the gate and
 * the ram. `T842_TRACE=1` prints a line every 400 ticks and one for each death.
 *
 * Needs (hunger, thirst, rest) are held at zero: the arena measures the fight, not the larder. A trial
 * ends a day after the party is gone, or after 14 days. One JSON row a trial goes to `T842_OUT`
 * (default `.vite/t842-army-arena.jsonl`). A measurement, not a gate: it runs only with `T842_ARENA=1`.
 *
 *   T842_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t842_army_arena.test.ts
 *
 * `T842_N` trials a variant (default 24, `T842_FROM` (0) the first seed), `T842_THREATS` the threats
 * (default `p2-raid,p2-siege,p4-raid,p4-siege`), `T842_ARMIES` the armies.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { calculateGearTier } from '@systems/threats/gear';
import { calculatePartyComposition, findEdgeTiles, spawnHostileMember } from '@systems/threats/parties';
import { MORALE_START } from '@systems/threats/constants';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, standing, type Kit } from '../scenarios/wild-squad-arena';

const RUN = process.env['T842_ARENA'] === '1';
const OUT = process.env['T842_OUT'] ?? '.vite/t842-army-arena.jsonl';
const N = Number(process.env['T842_N'] ?? 24);
const FROM = Number(process.env['T842_FROM'] ?? 0);
const THREATS = (process.env['T842_THREATS'] ?? 'p2-raid,p2-siege,p4-raid,p4-siege').split(',');
const ARMIES = (process.env['T842_ARMIES'] ?? 'none,spears3,iron12,steel12,steel12+marks').split(',');
const POST = process.env['T842_POST'] ?? 'mouth';
const STANCE = process.env['T842_STANCE'] ?? 'pursue';
const TRACE = process.env['T842_TRACE'] === '1';
const BOLTS = Number(process.env['T842_BOLTS'] ?? 0);
/** T-1746: the marksdwarves in their own clothes. */
const BARE = process.env['T842_BARE'] === '1';
const Z = FLAT_TEST_SURFACE_Z;

/** The fortress: 80 dwarves (people 16) and the goods and trade of a settled fortress, renown 60 (18 § Renown). */
export const RENOWN = 60;
export const POPULATION = 80;
const CIVILIANS = 10;
const MAX_TICKS = 14 * TICKS_PER_DAY;

interface Threat { kind: 'raid' | 'siege'; regionPeril: number; schedulePeril: number; year: number; size: number; breakers: string[] }

/**
 * threat-schedules.md at renown 60: a peril-2 region reads peril 3's rows (raids 8 + 0.35 r, at most
 * 20; sieges 14 + 0.45 r, at most 32), in Year 5 (T-802's fortress stepped on day 557); a peril-4
 * region its own (raids 10 + 0.4 r, at most 24; sieges 18 + 0.5 r, at most 40), in Year 3. Both bring
 * hexers; the sieges bring the ram (peril 3 from Year 3, peril 4 from Year 2 autumn); no raid does,
 * since sieges come at both. A peril-1 region reads peril 2's rows (raids 6 + 0.3 r, at most 16).
 */
export const THREAT: Record<string, Threat> = {
  'p1-raid': { kind: 'raid', regionPeril: 1, schedulePeril: 2, year: 5, size: Math.min(16, Math.round(6 + 0.3 * RENOWN)), breakers: [] },
  'p2-raid': { kind: 'raid', regionPeril: 2, schedulePeril: 3, year: 5, size: Math.min(20, Math.round(8 + 0.35 * RENOWN)), breakers: [] },
  'p2-siege': { kind: 'siege', regionPeril: 2, schedulePeril: 3, year: 5, size: Math.min(32, Math.round(14 + 0.45 * RENOWN)), breakers: ['ram'] },
  'p4-raid': { kind: 'raid', regionPeril: 4, schedulePeril: 4, year: 3, size: Math.min(24, Math.round(10 + 0.4 * RENOWN)), breakers: [] },
  'p4-siege': { kind: 'siege', regionPeril: 4, schedulePeril: 4, year: 3, size: Math.min(40, Math.round(18 + 0.5 * RENOWN)), breakers: ['ram'] },
};

interface Army { melee: number; level: number; metal: string; weapon: string; skill: string; full: boolean; shield: boolean; marks: number; each?: readonly Soldier[]; plate?: boolean }

/** One of an army whose soldiers are given one by one. */
interface Soldier { readonly weapon: string; readonly skill: string; readonly levels: readonly [weapon: number, shield: number, dodge: number, armour: number]; readonly agi: number; readonly str: number; readonly tou: number }

const HEARTHGUARD: readonly Soldier[] = [
  { weapon: 'warhammer', skill: 'hammer', levels: [8, 20, 20, 20], agi: 100, str: 79, tou: 63 },
  { weapon: 'warhammer', skill: 'hammer', levels: [3, 20, 20, 20], agi: 100, str: 65, tou: 56 },
  { weapon: 'warhammer', skill: 'hammer', levels: [9, 20, 20, 20], agi: 100, str: 82, tou: 71 },
  { weapon: 'spear', skill: 'spear', levels: [15, 14, 20, 20], agi: 100, str: 81, tou: 80 },
  { weapon: 'spear', skill: 'spear', levels: [7, 8, 8, 8], agi: 66, str: 55, tou: 58 },
  { weapon: 'short_sword', skill: 'sword', levels: [6, 6, 6, 6], agi: 76, str: 52, tou: 64 },
];

function army(name: string): Army {
  const [base, at] = name.split('@') as [string, string | undefined];
  const lvl = at === undefined ? undefined : Number(at);
  const own = { level: 0, metal: 'steel', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 0 };
  if (base === 'h2') return { ...own, melee: 6, plate: true, each: HEARTHGUARD };
  const given = /^m(\d+):(.*)$/.exec(base);
  if (given !== null) {
    const [weapon = 0, shield = 0, dodge = 0, armour = 0, agi = 50] = (given[2] as string).split('/').map(Number);
    const one: Soldier = { weapon: 'axe', skill: 'axe', levels: [weapon, shield, dodge, armour], agi, str: 70, tou: 70 };
    return { ...own, melee: Number(given[1]), plate: base.endsWith('/plate'), each: Array.from({ length: Number(given[1]) }, () => one) };
  }
  switch (base) {
    case 'none': return { melee: 0, level: 0, metal: 'iron', weapon: 'axe', skill: 'axe', full: false, shield: false, marks: 0 };
    case 'spears3': return { melee: 3, level: lvl ?? 2, metal: 'iron', weapon: 'spear', skill: 'spear', full: false, shield: false, marks: 0 };
    case 'iron12': return { melee: 12, level: lvl ?? 10, metal: 'iron', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 0 };
    case 'steel12': return { melee: 12, level: lvl ?? 10, metal: 'steel', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 0 };
    case 'steel16': return { melee: 16, level: lvl ?? 10, metal: 'steel', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 0 };
    case 'steel12+marks': return { melee: 12, level: lvl ?? 10, metal: 'steel', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 4 };
    case 'iron12+marks': return { melee: 12, level: lvl ?? 10, metal: 'iron', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 4 };
    case 'steel10+6marks': return { melee: 10, level: lvl ?? 10, metal: 'steel', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 6 };
    case 'marks4': return { melee: 0, level: lvl ?? 10, metal: 'iron', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 4 };
    case 'steel8+marks': return { melee: 8, level: lvl ?? 10, metal: 'steel', weapon: 'axe', skill: 'axe', full: true, shield: true, marks: 4 };
    default: throw new Error(`t842: unknown army ${name}`);
  }
}

// The yard: x 38..56, y 36..54; the gatehouse x 46..48, y 36..39; the gate (47, 40).
const X0 = 38, X1 = 56, Y0 = 36, Y1 = 54;
const GATE = { x: 47, y: 40 };
/**
 * `gallery` (the default): the slits stand back across a ditch one tile wide from the corridor, so
 * no raider can stand beside them; `floor` (T-1746): the same with a floor in place of the ditch; `slits`: the corridor's own side walls are the slits; `above` (T-1746): the slits stand one
 * level up, on the corridor's side walls, each side's archers in a room of their own that only the slits look out of.
 */
const GATEHOUSE = process.env['T842_GATEHOUSE'] ?? 'gallery';
const GALLERY = GATEHOUSE === 'gallery' || GATEHOUSE === 'floor';
const SX = GALLERY ? [44, 50] : [45, 49];
const ABOVE = GATEHOUSE === 'above';
const SLITS = [37, 38, 39].flatMap((y) => SX.map((x) => [x, y] as const));
const MARK_POSTS = [[SX[0]! - 1, 37], [SX[0]! - 1, 39], [SX[1]! + 1, 37], [SX[1]! + 1, 39], [SX[0]! - 1, 38], [SX[1]! + 1, 38]] as const;

/** The level the marksdwarves stand on. */
const MARK_Z = ABOVE ? Z + 1 : Z;

export interface Trial {
  threat: string; army: string; post: string; gatehouse: string; seed: number; outcome: string; ticks: number;
  hostiles: number; killed: number; fled: number; gateBroken: boolean; gateTick: number | null; ramDropped: boolean; loot: number;
  soldiersDead: number; marksDead: number; civiliansDead: number; soldiers: number; marks: number;
  hitsGiven: number; hitsTaken: number; damageTaken: number; shots: number; shotHits: number;
  /** Fortress dead by what struck the last blow (species/role). */
  killers: Record<string, number>;
  /** Raiders killed by the fortress role that struck the blow. */
  kills: Record<string, number>;
  firstContact: number | null; brokeAt: number | null;
  /** The party broke on its morale or its losses (18 § Morale), with loot or without; else it went home on its loiter time, or won. */
  broken: boolean;
  /** Soldiers and marksdwarves who died after the party broke (of their wounds, with no medic). */
  diedAfterBreak: number;
  stance: string;
  /** Things of the fortress that stood outside and the raid wrecked. */
  wrecked: number;
  /**
   * Blows at arm's length at a melee soldier on its feet (hits, misses and blocks): all, those that came while the foe it
   * held stood out of its reach, so that it had no answer to give, and those of the last at one that held no foe at all.
   */
  struck: number; struckNoAnswer: number; struckNoFoe: number;
  /** Blows of the melee soldiers, those struck from a tile that holds more than `CROWD_FREE`, and the sum of the crowd's percent over them. */
  blows: number; crowded: number; crowdPercent: number;
  /** Soldiers put to flight by a Dread, the blows at them while it lasted, those they struck then, and the dead of those struck so. */
  dreaded: number; struckInDread: number; blowsInDread: number; deadInDread: number;
  /** The raiders' missiles: loosed, those that hit one of the fortress, and those that hit one of their own. */
  foeShots: number; foeShotHits: number; foeOwnHits: number;
  /** Missiles of the fortress that hit one of its own. */
  ownHits: number;
  /** The most raiders, and the most soldiers, on their feet on one tile once they have met (a look every 20 ticks). */
  mostOnTile: number; mostOfOurs: number;
}

/** `one` puts all the melee soldiers in one squad, larger than the game allows (`SQUAD_MAX_SIZE`): for comparison only. */
export interface TrialOptions {
  readonly one?: boolean;
  /** T-1727: so many traps in the gatehouse's corridor (at most `TRAP_AT`), and a party that has heard of the gateway. */
  readonly traps?: number; readonly wary?: boolean;
}
/** From the gate out, so that every way to it crosses one. */
const TRAP_AT = [[47, 39], [46, 38], [47, 38], [48, 38], [47, 37], [46, 37], [48, 37], [46, 36], [47, 36], [48, 36], [46, 39], [48, 39]] as const;

export function armyTrial(threatName: string, armyName: string, seed: number, post = POST, stance = STANCE, options: TrialOptions = {}): Trial {
  const threat = THREAT[threatName];
  if (threat === undefined) throw new Error(`t842: unknown threat ${threatName}`);
  const spec = army(armyName);
  const w = new TestWorld({ world: 'flat-test', seed: `t842-${threatName}-${armyName}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.build('hearth', w.index(47, 48, Z), 'granite');
  const slit = new Set(SLITS.map(([x, y]) => `${x},${y}`));
  const wall = (x: number, y: number): void => {
    const t: TileIndex = w.index(x, y, Z);
    w.carve(t, slit.has(`${x},${y}`) ? TileKind.Fortification : TileKind.Wall);
    w.setBuildingBlock(t, true);
  };
  for (let x = X0; x <= X1; x++) {
    for (let y = Y0; y <= Y1; y++) {
      const ring = x === X0 || x === X1 || y === Y0 || y === Y1;
      if (ring && !(y === Y0 && x >= 46 && x <= 48)) wall(x, y);
    }
  }
  const slits = [...slit];
  if (ABOVE) slit.clear();
  for (let y = 37; y <= 40; y++) { wall(SX[0]!, y); wall(SX[1]!, y); }
  if (ABOVE) {
    // The room behind the slits: its floor lies on rock at the corridor's level.
    for (const side of [-1, 1]) for (let y = 36; y <= 40; y++) for (let k = 0; k <= 2; k++) {
      const x = (side < 0 ? SX[0]! : SX[1]!) + side * k;
      wall(x, y);
      const up = w.index(x, y, Z + 1);
      w.carve(up, slits.includes(`${x},${y}`) ? TileKind.Fortification : k === 1 && y > 36 && y < 40 ? TileKind.Floor : TileKind.Wall);
    }
  }
  for (let x = SX[0]! + 1; x < SX[1]!; x++) if (x !== GATE.x) wall(x, 40);
  if (GATEHOUSE === 'floor') for (let y = 37; y <= 39; y++) for (const x of [45, 49]) w.carve(w.index(x, y, Z), TileKind.Floor);
  if (GATEHOUSE === 'gallery') {
    for (let y = 37; y <= 39; y++) for (const x of [45, 49]) w.carve(w.index(x, y, Z), TileKind.Open);
  }
  const open = post === 'inside' || post === 'doorway';
  if (!open) {
    const door = w.build('door', w.index(GATE.x, GATE.y, Z), 'iron');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  }
  for (let k = 0; k < 10; k++) w.spawnItem('bar', 'iron', w.index(42 + k, 34, Z), 1, 1);
  TRAP_AT.slice(0, options.traps ?? 0).forEach(([x, y], k) => {
    const weapon = k % 5 === 2 || k % 5 === 4;
    w.build(weapon ? 'weapon_trap' : 'stone_fall_trap', w.index(x, y, Z), weapon ? 'iron' : 'granite');
  });

  // The army.
  const soldiers: EntityId[] = [];
  const marks: EntityId[] = [];
  const civilians: EntityId[] = [];
  const STATION_Y: Record<string, number> = { gate: 43, behind: 41, inside: 41, doorway: 40, mouth: 37 };
  const stationY = STATION_Y[post];
  if (stationY === undefined) throw new Error(`t842: unknown post ${post}`);
  const station = w.index(47, stationY, Z);
  const L = spec.level;
  for (let k = 0; k < spec.melee; k++) {
    // At the mouth the soldiers start in the gatehouse, outside the locked gate; at any other post, in the yard.
    const at = post !== 'mouth' ? w.index(40 + (k % 14), 43 + Math.floor(k / 14), Z) : w.index(46 + (k % 3), 36 + (Math.floor(k / 3) % 4), Z);
    const one = spec.each?.[k];
    const [weapon, shield, dodge, armour] = one?.levels ?? [L, L, L, L];
    const id = w.spawnDwarf({ at, skills: { [one?.skill ?? spec.skill]: weapon, shield, dodge, armor_use: armour } });
    if (one !== undefined) ent.add(id, C.Attributes, { ...ent.get(id, C.Attributes)!, agi: one.agi, str: one.str, tou: one.tou });
    soldiers.push(id);
  }
  for (let k = 0; k < spec.marks; k++) {
    const [x, y] = MARK_POSTS[k]!;
    marks.push(w.spawnDwarf({ at: w.index(x, y, MARK_Z), skills: { crossbow: L, dodge: L, armor_use: L } }));
  }
  for (let k = 0; k < CIVILIANS; k++) civilians.push(w.spawnDwarf({ at: w.index(41 + k, 51, Z) }));
  for (let s = 0; s * 6 < soldiers.length; s++) makeSquad(w, `Guard ${s + 1}`, soldiers.slice(s * 6, s * 6 + 6), false, station);
  if (options.one === true) {
    const [first, ...others] = [...ent.with(C.Squad)];
    ent.get(first!, C.Squad)!.members = soldiers.slice();
    for (const id of others) ent.destroy(id);
    for (const id of soldiers) ent.add(id, C.Soldier, { ...ent.get(id, C.Soldier)!, squadId: first! });
  }
  if (BOLTS > 0 && marks.length > 0) makeSquad(w, 'Bolts', marks, true, w.index(47, 39, Z));
  else marks.forEach((id, k) => { const [x, y] = MARK_POSTS[k]!; makeSquad(w, `Bolts ${k + 1}`, [id], true, w.index(x, y, MARK_Z)); });
  if (stance === 'hold') for (const squadId of [...ent.with(C.Squad)]) w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  w.step(1);
  const kitOf = (one?: Soldier): Kit => {
    const m = spec.metal;
    const armour: Kit = spec.full ? { head: ['helm', m], body: [spec.plate === true ? 'breastplate' : 'mail_shirt', m], legs: ['greaves', m] } : { body: ['mail_shirt', m] };
    return { weapon: [one?.weapon ?? spec.weapon, m], ...(spec.shield ? { shield: ['shield', m] } : {}), ...armour };
  };
  soldiers.forEach((id, k) => {
    const p = ent.get(id, C.Position)!;
    equip(w, id, w.index(p.x, p.y, p.z), kitOf(spec.each?.[k]));
  });
  for (const id of marks) {
    const p = ent.get(id, C.Position)!;
    const tile = w.index(p.x, p.y, p.z);
    const m = spec.metal;
    equip(w, id, tile, { weapon: ['crossbow', m], ...(BARE ? {} : { head: ['helm', m], body: ['mail_shirt', m], legs: ['greaves', m] }) });
    if (BOLTS > 0) continue;
    const quiver = w.spawnItem('bolt', m, tile, 40, 1);
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    ent.add(id, C.Equipment, { ...ent.get(id, C.Equipment)!, quiver });
  }
  if (BOLTS > 0) w.spawnItem('bolt', spec.metal, w.index(47, 45, Z), BOLTS, 1);
  // Let the soldiers reach their posts before the party comes.
  w.step(200);

  // The party, by the threats system's own composition and gear.
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, {
    civ: 'gloam', purpose: threat.kind, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: threat.size, morale: MORALE_START[threat.kind] ?? 100,
    ...(threat.breakers.length > 0 ? { breakers: threat.breakers.slice() } : {}),
    ...(options.wary === true ? { wary: true } : {}),
  });
  const planned = calculatePartyComposition(threat.kind, threat.size, RENOWN, threat.schedulePeril, false, threat.year, threat.breakers);
  const tiles = findEdgeTiles(w.map, 'n', planned.length);
  const rng = w.game.world.rngFor('18');
  const raiders: EntityId[] = [];
  const roleOf = new Map<EntityId, string>();
  planned.forEach((p, i) => {
    const id = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, p.species, p.role, tiles[i]!, calculateGearTier(threat.regionPeril, threat.kind, p.isCaptain), p.isCaptain);
    raiders.push(id);
    roleOf.set(id, p.species === 'trollkin' ? `trollkin${p.role === 'ram' ? '-ram' : ''}` : p.species.replace('gloam_', ''));
  });

  const soldierSet = new Set(soldiers), markSet = new Set(marks), civSet = new Set(civilians), raiderSet = new Set(raiders);
  const fortRole = (id: EntityId): string => (soldierSet.has(id) ? 'soldier' : markSet.has(id) ? 'marks' : civSet.has(id) ? 'civilian' : 'other');
  const t = { hitsGiven: 0, hitsTaken: 0, damageTaken: 0, shots: 0, shotHits: 0, struck: 0, struckNoAnswer: 0, struckNoFoe: 0, blows: 0, crowded: 0, crowdPercent: 0, dreaded: 0, struckInDread: 0, blowsInDread: 0, deadInDread: 0, foeShots: 0, foeShotHits: 0, foeOwnHits: 0, ownHits: 0, mostOnTile: 0, mostOfOurs: 0, wrecked: 0 };
  /** The tick at which each soldier's Dread ends. */
  const dreadUntil = new Map<EntityId, number>();
  const inDread = (id: EntityId): boolean => w.tick <= (dreadUntil.get(id) ?? -1);
  const beside = (a: EntityId, b: EntityId): boolean => {
    const p = ent.get(a, C.Position), q = ent.get(b, C.Position);
    return p !== undefined && q !== undefined && p.z === q.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1;
  };
  const killers: Record<string, number> = {};
  const kills: Record<string, number> = {};
  const lastBlow = new Map<EntityId, EntityId>();
  /** Where each creature stood at the last step (a dead one has no position), for the trace. */
  const lastAt = new Map<EntityId, string>();
  let outcome = 'timeout';
  let gateTick: number | null = null;
  let ramDropped = false;
  let firstContact: number | null = null;
  let loot = 0;
  /** When each soldier or marksdwarf died, from the party's arrival. */
  const deathTicks: number[] = [];
  const died = new Set<EntityId>();
  const start = w.tick;
  const unsub = w.game.world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      const ty = e.type;
      if (ty === 'AttackResolved') {
        const a = Number(e['attackerId']), d = Number(e['defenderId']);
        const fa = soldierSet.has(a) || markSet.has(a), fd = soldierSet.has(d) || markSet.has(d) || civSet.has(d);
        if ((fa && raiderSet.has(d)) || (raiderSet.has(a) && fd)) firstContact ??= w.tick - start;
        if (raiderSet.has(d) && soldierSet.has(a)) {
          t.blows += 1;
          if (inDread(a)) t.blowsInDread += 1;
          const crowd = w.movement.crowdPercentAt(w.movement.tileOf(a));
          t.crowdPercent += crowd;
          if (crowd > 100) t.crowded += 1;
        }
        if (raiderSet.has(a) && soldierSet.has(d) && beside(a, d) && ent.get(d, C.Body)?.conscious === true) {
          const held = ent.get(d, C.Soldier)?.targetId ?? 0;
          t.struck += 1;
          if (inDread(d)) t.struckInDread += 1;
          if (held === 0) t.struckNoFoe += 1;
          if (held === 0 || !beside(d, held)) t.struckNoAnswer += 1;
        }
        if (e['outcome'] === 'hit') {
          if (raiderSet.has(a) && raiderSet.has(d)) t.foeOwnHits += 1;
          if (raiderSet.has(a) && fd && !beside(a, d)) t.foeShotHits += 1;
          if (fa && fd) t.ownHits += 1;
          if (fa && raiderSet.has(d)) { t.hitsGiven += 1; if (markSet.has(a)) t.shotHits += 1; }
          if (raiderSet.has(a) && fd) { t.hitsTaken += 1; t.damageTaken += Number(e['amount'] ?? 0); }
        }
        if (Number(e['amount'] ?? 0) > 0) lastBlow.set(d, a);
      } else if (ty === 'PutToFlight' && soldierSet.has(Number(e['id']))) {
        const id = Number(e['id']);
        t.dreaded += 1;
        for (const f of ent.get(id, C.Spellbound)?.effects ?? []) if (f.kind === 'flee') dreadUntil.set(id, Math.max(dreadUntil.get(id) ?? 0, f.until));
      } else if (ty === 'ProjectileFired' && markSet.has(Number(e['shooterId']))) t.shots += 1;
      else if (ty === 'ProjectileFired' && raiderSet.has(Number(e['shooterId']))) t.foeShots += 1;
      else if (ty === 'CreatureDied') {
        const id = Number(e['id']);
        if (TRACE && (raiderSet.has(id) || soldierSet.has(id) || markSet.has(id) || civSet.has(id))) {
          const k0 = Number(e['killerId'] ?? 0) || (lastBlow.get(id) ?? 0);
          const pk = ent.get(k0, C.Position);
          console.log(`t842 ${w.tick - start} died ${roleOf.get(id) ?? fortRole(id)} at ${lastAt.get(id) ?? '?'} by ${roleOf.get(k0) ?? fortRole(k0)}${pk ? ` (${pk.x},${pk.y})` : ''} cause ${String(e['cause'])}`);
        }
        const k = Number(e['killerId'] ?? 0) || (lastBlow.get(id) ?? 0);
        if (soldierSet.has(id) || markSet.has(id) || civSet.has(id)) {
          if (soldierSet.has(id) && inDread(id)) t.deadInDread += 1;
          if (soldierSet.has(id) || markSet.has(id)) deathTicks.push(w.tick - start);
          const key = `${fortRole(id)}<${roleOf.get(k) ?? String(e['cause'] ?? 'other')}`;
          killers[key] = (killers[key] ?? 0) + 1;
        } else if (raiderSet.has(id)) {
          died.add(id);
          const key = `${roleOf.get(id)}<${raiderSet.has(k) ? 'own' : fortRole(k)}`;
          kills[key] = (kills[key] ?? 0) + 1;
        }
      } else if (ty === 'RaidEnded' && Number(e['partyId']) === partyId) outcome = String(e['outcome']);
      else if (ty === 'DoorBroken') { gateTick ??= w.tick - start; if (TRACE) console.log(`t842 ${w.tick - start} gate broken`); }
      else if (ty === 'OutdoorWrecked') t.wrecked += 1;
      else if (ty === 'RamDropped') { ramDropped = true; if (TRACE) console.log(`t842 ${w.tick - start} ram dropped`); }
      else if (ty === 'ThiefEscaped' && raiderSet.has(Number(e['id']))) loot += Number(e['count'] ?? 1);
    }
  });

  const dwarves = [...soldiers, ...marks, ...civilians];
  let goneAt: number | null = null;
  let brokeAt: number | null = null;
  let broken = false;
  while (w.tick - start < MAX_TICKS) {
    if (TRACE) {
      for (const id of [...soldiers, ...raiders]) {
        const p = ent.get(id, C.Position);
        if (p !== undefined) lastAt.set(id, `(${p.x},${p.y})`);
      }
    }
    w.step(TRACE ? 1 : 20);
    if (TRACE && (w.tick - start) % 20 !== 0) continue;
    if ((w.tick - start) % 200 === 0) {
      for (const id of dwarves) {
        if (!ent.alive(id)) continue;
        w.setNeed(id, 'hunger', 0); w.setNeed(id, 'thirst', 0); w.setNeed(id, 'rest', 0);
      }
    }
    if (firstContact !== null) {
      const most = (ids: EntityId[]): number => {
        const on = new Map<string, number>();
        for (const id of ids) { const p = standing(w, id) ? ent.get(id, C.Position) : undefined; if (p !== undefined) on.set(`${p.x},${p.y},${p.z}`, (on.get(`${p.x},${p.y},${p.z}`) ?? 0) + 1); }
        return Math.max(0, ...on.values());
      };
      t.mostOnTile = Math.max(t.mostOnTile, most(raiders));
      t.mostOfOurs = Math.max(t.mostOfOurs, most(soldiers));
    }
    const P = ent.get(partyId, C.Party);
    if (TRACE && (w.tick - start) % 400 === 0) {
      const live = (ids: EntityId[]): number => ids.filter((id) => standing(w, id)).length;
      const ys = raiders.filter((id) => ent.alive(id)).map((id) => ent.get(id, C.Position)).filter((p) => p !== undefined).map((p) => p.y);
      console.log(`t842 ${w.tick - start} state ${P?.state} morale ${P?.morale} raiders ${live(raiders)} (y ${Math.min(...ys)}..${Math.max(...ys)}) soldiers ${live(soldiers)} marks ${live(marks)} civ ${live(civilians)} at ${soldiers.filter((id) => ent.alive(id)).map((id) => lastAt.get(id)).join(' ')}`);
    }
    if (brokeAt === null && (P === undefined || P.state === 'retreat' || P.state === 'gone')) {
      brokeAt = w.tick - start;
      // 18 § Morale: a party that goes before its loiter time is out has broken, on its morale or its losses.
      const lost = raiders.filter((id) => !ent.alive(id) || ent.get(id, C.Position) === undefined || ent.get(id, C.Body)?.conscious === false).length;
      broken = P !== undefined && ((P.morale ?? 100) < 50 || lost * 2 >= raiders.length);
    }
    if (goneAt === null && (P === undefined || P.state === 'gone')) goneAt = w.tick;
    if (goneAt !== null && w.tick - goneAt >= TICKS_PER_DAY) break;
  }
  unsub();
  const dead = (ids: EntityId[]): number => ids.filter((id) => !ent.alive(id)).length;
  const killed = died.size;
  const onMap = raiders.filter((id) => ent.alive(id) && ent.get(id, C.Position) !== undefined).length;
  return {
    threat: threatName, army: armyName, post, gatehouse: GATEHOUSE, seed, outcome, ticks: w.tick - start,
    hostiles: raiders.length, killed, fled: raiders.length - killed - onMap,
    gateBroken: gateTick !== null, gateTick, ramDropped, loot,
    soldiersDead: dead(soldiers), marksDead: dead(marks), civiliansDead: dead(civilians), soldiers: soldiers.length, marks: marks.length,
    ...t, stance, killers, kills, firstContact, brokeAt,
    broken,
    diedAfterBreak: deathTicks.filter((d) => brokeAt !== null && d > brokeAt).length,
  };
}

describe.skipIf(!RUN)('T-842 the army against the raid it draws', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    if (process.env['T842_APPEND'] !== '1') writeFileSync(OUT, '');
    for (const threat of THREATS) {
      for (const a of ARMIES) {
        for (let i = FROM; i < FROM + N; i += 1) {
          const t0 = Date.now();
          appendFileSync(OUT, JSON.stringify({ ...armyTrial(threat, a, i), ms: Date.now() - t0 }) + '\n');
        }
      }
    }
  }, 86_400_000);
});
