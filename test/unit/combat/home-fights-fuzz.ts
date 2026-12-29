/**
 * A hall over two caverns, with squads that are sent, called and held by chance: thieves, raids, sieges and a captain who calls a
 * dwarf out at the stair to the surface, beasts that come up the stairs from below, wounded who lie there, and orders that change
 * under all of it (review of 2026-12-29).
 *
 * Everything is drawn from the seed. Every day: no order goes on for nobody, no rule holds a dwarf that is over, nothing names what
 * is gone, and a save is the same game; now and then the saved game and the one that was never saved are played on side by side.
 */

import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z, type HeadlessGame } from '@app/headless';
import { C, type PartyAim } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { AnimalsSystem } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import { WATCH_HOURS } from '@systems/dwarves/constants';
import type { CavernMonsterInfo } from '@systems/threats/caverns';
import { CALL_DAYS, CALL_DUEL_DAYS } from '@systems/threats/constants';
import { arriveParty } from '@systems/threats/parties';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { checkInvariants, continueInvariantObservations, watchInvariants } from '../../scenarios/invariants';
import { stateDiff } from '../../scenarios/save-shadow';
import type { TestWorld } from '../../scenarios/test-world';
import { fieldSquad } from '../../scenarios/wild-squad-arena';
import { standAt } from '../sorties/raid-hall';
import { dice } from '../sorties/raids-fuzz';
import { G, G2, hallOverCavern, TOP } from '../threats/hall-over-cavern';

export interface HomeFightsRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
  /** What names somebody or something that is gone, by where it is written, and how often it was seen. */
  readonly stale: Record<string, number>;
  readonly story: string[];
}

/** The hall keeps wild animals off by an ocean's list (`surfaceWildlife: 'none'`) of no peril, which a save does not know. */
function keepWildOff(game: HeadlessGame): HeadlessGame {
  const animals = game.world.scheduler.inOrder().find((s) => s instanceof AnimalsSystem) as unknown as { options: object; brain: { quietRegion: boolean }; spawner: { biome: string; traits: string[] } };
  animals.options = { ...animals.options, spec: { biome: 'ocean', traits: [] } };
  animals.brain.quietRegion = false;
  animals.spawner.biome = 'ocean';
  animals.spawner.traits = [];
  return game;
}

/** Where a number that no save can hold is written. */
function unsavable(value: unknown, path: string): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [`${path}: ${value}`];
  if (value === null || typeof value !== 'object' || ArrayBuffer.isView(value)) return [];
  const parts: [unknown, unknown][] = value instanceof Map ? [...value] : value instanceof Set ? [...value].map((v, k) => [k, v]) : Object.entries(value);
  return parts.flatMap(([k, v]) => unsavable(v, `${path}.${String(k)}`));
}

/** What the checker says of a bare hall dressed by hand, and not of these rules. */
const NOT_OURS = /^(container\.no-work-tile|caravan\.present|wealth\.|stock\.)/;
const HISTORY = /(^23\.|^24\.|kill|bearers?$|lastBearer|crafterId|makerId|\.dead\b|told|tale|chronicle|memor|grief|visits|thoughts|relations|parents|mother|father|child|spouse|friend|grudge|history|log\b|digest|struck|story|sent\.|slayers|bloodied)/i;
const PARTIES = ['thief', 'bandits', 'ambush', 'raid', 'raid', 'siege'] as const;
const EDGES = ['n', 'e', 's', 'w'] as const;
const BEASTS = ['cave_crawler', 'blind_stalker', 'troll', 'giant_cave_spider'] as const;

export function playHomeFights(options: { readonly seed: number; readonly days: number; readonly beside?: number; readonly close?: number }): HomeFightsRun {
  const { seed, days } = options;
  const beside = options.beside ?? 6;
  const roll = dice(`home-fights/${seed}`);
  const pick = <T>(from: readonly T[]): T | undefined => (from.length === 0 ? undefined : from[roll(from.length)]);
  const made = hallOverCavern((['own', 'through', 'both'] as const)[roll(3)]!);
  const w: TestWorld = made.w;
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const stale: Record<string, number> = {};
  const story: string[] = [];
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  const now = (): string => (w.tick / TICKS_PER_DAY).toFixed(1);
  const tell = (what: string): void => { story.push(`${now()} ${what}`); count(what.split(' ')[0]!); };
  const fault = (text: string): void => {
    const plain = text.replace(/\d+/g, 'N');
    if (faults.length < 30 && !faults.some((f) => f.replace(/^day [\d.]+: /, '').replace(/ \|\| .*/, '').replace(/\d+/g, 'N') === plain)) faults.push(`day ${now()}: ${text} || ${story.slice(-7).join(' | ')}`);
  };
  const world = () => w.game.world;
  const ents = () => world().entities;
  const command = (cmd: Record<string, unknown>): string => { const r = world().applyCommand(cmd as never); return r.ok ? 'ok' : r.reason; };
  const threats = () => world().scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo>; pendingSpawns: unknown[]; keptOut?: unknown };
  const people = (): EntityId[] => ents().with(C.Attributes).filter((id) => ents().alive(id) && ents().get(id, C.Creature)?.faction === 'fortress' && ents().has(id, C.Position)).sort((a, b) => a - b);
  const foes = (): EntityId[] => ents().with(C.Hostile).filter((id) => ents().alive(id) && ents().has(id, C.Position)).sort((a, b) => a - b);
  const squads = (): EntityId[] => ents().with(C.Squad).slice().sort((a, b) => a - b);

  // ---------- the hall ----------
  w.digRoom(14, 16, TOP, 24, 12);
  w.digRoom(24, 14, TOP, 1, 2);
  const way = { x: 5, y: 9 };
  w.carve(w.index(way.x, way.y, TOP), TileKind.StairsUp);
  for (let z = TOP + 1; z < Z; z += 1) w.carve(w.index(way.x, way.y, z), TileKind.StairsUpDown);
  w.carve(w.index(way.x, way.y, Z), TileKind.StairsDown);
  for (let y = 9; y <= 28; y += 1) for (let x = 4; x <= 60; x += 1) w.discover(w.index(x, y, TOP));
  w.step(1);
  const doors = [w.build('door', w.index(24, 14, TOP), 'oak')];
  for (let k = 0; k < 6; k += 1) w.build('bed', w.index(15 + 2 * k, 26, TOP), 'oak');
  w.zone('hospital', Array.from({ length: 12 }, (_, k) => w.index(15 + k, 26, TOP)));
  w.zone('stockpile', Array.from({ length: 24 }, (_, k) => w.index(28 + (k % 8), 20 + Math.floor(k / 8), TOP)));
  w.zone('barracks', Array.from({ length: 30 }, (_, k) => w.index(15 + (k % 10), 17 + Math.floor(k / 10), TOP)));
  const kit = (['iron5-skilled', 'steel', 'copper', 'iron5'] as const);
  fieldSquad(w, kit[roll(4)]!, 20, 22, TOP);
  fieldSquad(w, kit[roll(4)]!, 30, 24, TOP);
  for (let k = 0; k < 8; k += 1) w.spawnDwarf({ at: w.index(16 + k, 20, TOP), ageYears: 30, skills: k < 2 ? { medicine: 6 } : k < 4 ? { mining: 4 } : {} });
  const keep = (): void => {
    const items = w.game.registry.table('items');
    const has = (type: string): number => ents().with(C.Item).filter((id) => ents().get(id, C.Item)?.type === items.index(type)).reduce((n, id) => n + (ents().get(id, C.Item)?.count ?? 0), 0);
    if (has('easy_meal') < 300) w.spawnItem('easy_meal', 'dimcap', w.index(29, 20, TOP), 300, 1);
    if (has('drink') < 300) w.spawnItem('drink', 'ale', w.index(31, 20, TOP), 300, 1);
    if (has('cage') < 3) w.spawnItem('cage', 'oak', w.index(34, 21, TOP), 3, 1);
    if (has('bandage') < 10) w.spawnItem('bandage', 'flax_cloth', w.index(33, 21, TOP), 10, 1);
    if (people().length < 14) w.spawnDwarf({ at: standAt(w, w.index(16 + roll(8), 20, TOP)), ageYears: 30, skills: { medicine: roll(6) } });
    for (const id of squads()) { const s = ents().get(id, C.Squad)!; if (s.members.length < 3 && roll(2) === 0) { const free = people().filter((p) => !ents().has(p, C.Soldier)); const more = pick(free); if (more !== undefined) command({ type: 'SetSquadMembers', squadId: id, members: [...s.members, more] }); } }
    if (squads().length < 2) { fieldSquad(w, 'iron5', 20, 22, TOP); count('new_squad'); }
  };

  // ---------- what may happen ----------
  const spots = (): TileIndex => pick([w.index(6 + roll(3), 12, TOP), w.index(14 + roll(40), 12, TOP), w.index(20 + roll(10), 20, TOP), w.index(14 + roll(40), 12, G), w.index(59, 13, TOP), w.index(7 + roll(6), 10, Z), w.index(14 + roll(40), 22, G2)])!;
  const hurt = (id: EntityId, part: string, amount: number, by: EntityId): void => { world().emit({ type: 'DamageDealt', defenderId: id, part, damageType: pick(['edge', 'pierce', 'blunt']), amount, attackerId: by, weaponId: 0 } as never); };
  const order = (what: Record<string, unknown>): string => command({ type: 'SquadOrder', squadId: pick(squads()) ?? 0, order: what });
  const snares = (): TileIndex[] => ents().with(C.Building).filter((id) => ents().alive(id)).map((id) => w.readers.of<BuildingsReader>('14').get(id)).flatMap((b) => (b?.typeId === 'cage_trap' && b.state === 'built' ? [b.origin] : []));
  const cages = (): EntityId[] => ents().with(C.Item).filter((id) => (ents().get(id, C.Item)?.occupantId ?? 0) !== 0);
  const deeds: readonly (readonly [number, () => void])[] = [
    [8, () => { const id = pick(foes()); if (id !== undefined) tell(`order kill ${id} ${order({ kind: 'kill', targetId: id })}`); }],
    [4, () => tell(`order station ${order({ kind: 'station', tile: spots() })}`)],
    [2, () => tell(`order patrol ${order({ kind: 'patrol', tiles: [spots(), spots()] })}`)],
    [2, () => tell(`order follow ${order({ kind: 'follow', dwarfId: pick(people()) ?? 0 })}`)],
    [2, () => tell(`order cancel ${order({ kind: 'cancel' })}`)],
    [4, () => tell(`stance ${command({ type: 'SetSquadStance', squadId: pick(squads()) ?? 0, stance: pick(['hold', 'pursue']) })}`)],
    [5, () => { const mode = pick(['off', 'train', 'active', 'active']); tell(`mode ${String(mode)} ${command({ type: 'SetSquadMode', squadId: pick(squads()) ?? 0, mode })}`); }],
    [2, () => tell(`post ${command({ type: 'SetSquadStation', squadId: pick(squads()) ?? 0, tile: roll(3) === 0 ? null : spots() })}`)],
    [2, () => { const id = pick(people()); const s = pick(squads()); if (id === undefined || s === undefined) return; const members = ents().get(s, C.Squad)!.members; tell(`draft ${id} ${command({ type: 'SetSquadMembers', squadId: s, members: members.includes(id) ? members.filter((m) => m !== id) : [...members.slice(0, 7), id] })}`); }],
    [4, () => { const level = pick(['calm', 'calm', 'watchful', 'hearth']); tell(`alert ${String(level)} ${command({ type: 'SetAlert', level })}`); }],
    [6, () => { if (foes().length > 24) return; const kind = pick(PARTIES)!; const size = kind === 'thief' ? 1 : kind === 'siege' ? 10 + roll(8) : 3 + roll(6);
      const breakers = kind === 'siege' || kind === 'raid' ? ['ram', 'sapper', 'picklock', 'powder'].filter(() => roll(4) === 0) : [];
      const called = kind === 'raid' && roll(2) === 0 ? pick(people()) : undefined;
      const aim: PartyAim | undefined = called === undefined ? undefined : { kind: 'call', tile: w.index(way.x + 4 + roll(4), way.y, Z), dwarfId: called, name: ents().get(called, C.Creature)?.name ?? '', captain: 'Gnash Miregrub' };
      const { pendingSpawns } = arriveParty(world() as never, w.game.registry, world().rngFor('18'), kind, kind === 'bandits' || kind === 'ambush' ? 'hillfolk' : 'gloam', size, pick(EDGES)!, w.tick, 60, 3, false, 3, breakers, undefined, false, aim);
      threats().pendingSpawns.push(...pendingSpawns); tell(`party ${kind} ${size} ${breakers.join('+')}${aim === undefined ? '' : ` calls ${called}`}`); }],
    [5, () => { for (const id of ents().with(C.Party)) { const P = ents().get(id, C.Party); if (P?.aim?.kind !== 'call' || P.aim.end !== undefined) continue; const dwarf = P.aim.dwarfId; let squadId = ents().get(dwarf, C.Soldier)?.squadId ?? 0;
      if (squadId === 0) { squadId = pick(squads()) ?? 0; command({ type: 'SetSquadMembers', squadId, members: [...(ents().get(squadId, C.Squad)?.members ?? []).slice(0, 7), dwarf] }); }
      const targetId = roll(5) === 0 ? 0 : P.captainIds?.[0] ?? 0; tell(`duel ${dwarf} ${targetId} ${command({ type: 'SquadOrder', squadId, order: { kind: 'duel', dwarfId: dwarf, targetId } })}`); return; } }],
    [5, () => { if (foes().length > 24) return; const cavern = roll(4) === 0 ? 2 : 1; const species = pick(BEASTS)!; const at = cavern === 1 ? w.index(13 + roll(45), 11 + roll(3), G) : w.index(13 + roll(45), 21 + roll(3), G2); const id = w.spawnCreature(species, at, 'hostile:cavern');
      ents().add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'lair', stealthed: species === 'blind_stalker', spotted: false, breakingDoorId: 0, breakingSince: 0 });
      threats().monsterInfo.set(id, { tier: cavern, species, lairTile: at, noTargetTicks: 0 }); tell(`beast ${species} in ${cavern}`); }],
    [4, () => tell(`keepout ${command({ type: 'KeepOutOfCavern', cavern: 1 + roll(2), on: roll(3) > 0 })}`)],
    [4, () => { const id = pick(people()); if (id !== undefined) { hurt(id, pick(['head', 'torso', 'left_arm', 'right_arm', 'left_leg'])!, 10 + roll(50), pick([0, ...foes()]) ?? 0); tell(`hurt ${id}`); } }],
    [2, () => { const id = pick(people()); if (id !== undefined && (ents().get(id, C.Worker)?.jobId ?? 0) === 0) { w.movement.teleport(id, standAt(w, w.index(14 + roll(40), 12, roll(4) === 0 ? TOP : G))); hurt(id, 'torso', 30 + roll(30), 0); tell(`lay ${id} below`); } }],
    [3, () => { const id = pick(foes()); if (id !== undefined) { hurt(id, pick(['right_arm', 'torso', 'left_leg'])!, 40 + roll(60), pick(people()) ?? 0); tell(`strike a foe`); } }],
    [3, () => { const id = pick(doors); tell(`door ${command({ type: 'SetDoorMode', buildingId: id, mode: pick(['open', 'locked', 'locked', 'lock_on_alert']) })}`); }],
    [2, () => { const [x, y, z] = pick([[way.x, 11, TOP], [57, 12, TOP], [6, 11, TOP], [24, 15, TOP]] as const)!; tell(`plan ${command({ type: 'PlaceBuilding', buildingType: 'door', origin: w.index(x, y, z), orientation: 0, materialChoice: 0 })}`); }],
    [3, () => { const P = ents().with(C.Party).find((id) => ents().get(id, C.Party)?.shutIn !== undefined); if (P !== undefined) tell(`answer ${command({ type: 'AnswerRaiders', partyId: P, answer: pick(['yes', 'no']) })}`); }],
    [2, () => { const id = pick(people()); if (id !== undefined && !ents().has(id, C.Patient)) { w.setNeed(id, pick(['rest', 'hunger', 'thirst'])!, 5); tell(`tire ${id}`); } }],
    [3, () => { const tile = pick([w.index(way.x, 10 + roll(3), TOP), w.index(6 + roll(6), 12, TOP), w.index(50 + roll(8), 12, TOP), w.index(14 + roll(40), 12, G), w.index(way.x + 1 + roll(5), way.y, Z)])!;
      if (snares().length < 5 && w.game.map.buildingAtTile(tile) === 0 && w.readers.pathing.passable(tile, 'walker')) { try { tell(`snare ${w.build('cage_trap', tile, 'iron')}`); } catch { count('snare_refused'); } } }],
    [3, () => { const [id, trap] = [pick(foes().filter((f) => (ents().get(f, C.Creature)?.cagedIn ?? 0) === 0)), pick(snares())]; if (id === undefined || trap === undefined) return;
      w.movement.teleport(id, trap); tell(`snatch ${id}`); }],
    [3, () => { const cage = pick(cages()); if (cage !== undefined) tell(`let out ${command({ type: 'ReleaseCaged', cageId: cage })}`); }],
    [1, () => { const cage = pick(cages()); if (cage !== undefined) { world().services.items?.destroy(cage, 'burnt'); tell('burn a cage'); } }],
  ];
  const total = deeds.reduce((n, [weight]) => n + weight, 0);
  const deed = (): void => { let k = roll(total); for (const [weight, act] of deeds) { if (k < weight) { act(); return; } k -= weight; } };

  // ---------- what must hold ----------
  const lines: string[] = [];
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(world().registrations.announcements);
  const died = new Set<EntityId>();
  const met = new Set<EntityId>();
  const hear = (game: HeadlessGame): void => { game.world.onEvents((events: readonly GameEvent[]) => { for (const e of events) {
    if (e.type === 'CreatureDied') died.add(Number(e['id']));
    if (/^(Squad|Soldier|Captain|Raiders|Cavern|Wounded|WentPast|MonsterSpawned|RaidArrived|RaidEnded|RaidShutOut|FightGivenUp|AnimalLostNerve|Lock|Tunnel|WallBroken|DoorBroken)/.test(e.type)) count(e.type === 'CaptainAnswered' ? `answered.${String(e['how'])}` : e.type);
    const line = log.announce(e, game.world.readers, game.tick);
    if (line !== null) lines.push(line.line.text);
  } }); };
  const known = new Set<EntityId>();
  const walk = (value: unknown, path: string, depth: number): void => {
    if (typeof value === 'number') { if (value > 1000 && known.has(value) && !ents().alive(value) && !HISTORY.test(path)) stale[path] = (stale[path] ?? 0) + 1; return; }
    if (value === null || typeof value !== 'object' || depth > 7 || ArrayBuffer.isView(value)) return;
    if (Array.isArray(value)) { for (const v of value) walk(v, `${path}[]`, depth + 1); return; }
    for (const [key, v] of Object.entries(value)) walk(v, `${path}.${/^\d+$/.test(key) ? '#' : key}`, depth + 1);
  };
  /** Since when something has held that ought to end by itself. */
  const since = new Map<string, number>();
  const lasts = (key: string, holds: boolean, ticks: number, text: () => string): void => {
    if (!holds) { since.delete(key); return; }
    const from = since.get(key);
    if (from === undefined) since.set(key, w.tick);
    else if (w.tick - from > ticks) { fault(text()); since.set(key, w.tick); }
  };
  const alert = (): string => world().fortress.alert;
  const look = (): void => {
    for (const id of people()) met.add(id);
    for (const id of met) if (!ents().alive(id) && !died.has(id)) fault(`dwarf ${id} is gone and did not die`);
    const quiet = foes().length === 0;
    for (const id of squads()) {
      const s = ents().get(id, C.Squad)!;
      for (const o of s.orders) if (o.kind === 'kill') lasts(`order ${id} ${o.targetId}`, ents().alive(o.targetId) && !ents().has(o.targetId, C.Position), TICKS_PER_DAY, () => `squad ${id} is to kill ${o.targetId}, who is nowhere (${JSON.stringify(ents().get(o.targetId, C.Creature))})`);
      lasts(`before ${id}`, s.modeBefore !== undefined && alert() === 'calm' && quiet, TICKS_PER_DAY, () => `squad ${id} does not stand down: ${JSON.stringify(s)}`);
      lasts(`by ${id}`, s.standBy !== undefined && s.standBy.over !== true, (WATCH_HOURS + 2) * TICKS_PER_HOUR, () => `squad ${id} stands by ${s.standBy?.memberId} for ever`);
      lasts(`stair ${id}`, s.stairEnd !== undefined && quiet, 200, () => `squad ${id} holds a stair that nobody is on`);
      lasts(`cover ${id}`, s.cover !== undefined && quiet, TICKS_PER_DAY, () => `squad ${id} hides from nobody`);
      const idle = s.mode === 'off' && alert() === 'calm' && s.orders.length === 0 && quiet && s.standBy === undefined && s.modeBefore === undefined;
      lasts(`off ${id}`, idle && s.members.some((m) => ents().get(m, C.Soldier)?.onDuty === true), 200, () => `squad ${id} is off and has some on duty`);
      for (const m of s.members) {
        const duel = ents().get(m, C.Soldier)?.duel;
        lasts(`duel ${m}`, duel !== undefined && !ents().alive(duel), 10, () => `${m} is to fight ${duel}, who is dead`);
        if (ents().get(m, C.Soldier)?.squadId !== id) fault(`${m} is of squad ${id} and does not know it`);
      }
    }
    for (const id of ents().with(C.Party)) {
      const P = ents().get(id, C.Party)!;
      lasts(`call ${id}`, P.aim?.kind === 'call' && P.aim.end === undefined && P.state !== 'gone', (CALL_DAYS + 3 * CALL_DUEL_DAYS + 3) * TICKS_PER_DAY, () => `the call of ${id} is never settled: ${JSON.stringify(P.aim)}`);
      lasts(`party ${id}`, P.state !== 'gone', 14 * TICKS_PER_DAY, () => `party ${id} does not end: ${JSON.stringify({ ...P, members: P.members.map((m) => [m, ents().get(m, C.Hostile)?.behaviorState, ents().get(m, C.Position), ents().get(m, C.Creature)?.cagedIn, ents().get(m, C.Hostile)?.leftBehind]) })}`);
    }
    for (const id of foes()) {
      const H = ents().get(id, C.Hostile)!;
      lasts(`stray ${id}`, H.partyId === 0 && H.moraleLoss !== undefined && H.loose === undefined && ents().get(id, C.Body)?.conscious !== false, 4 * TICKS_PER_DAY, () => `raider ${id} is of no party and stays: ${JSON.stringify(H)}`);
    }
    for (const id of people()) {
      const brain = ents().get(id, C.Brain) as unknown as { behavior: string; activity?: string; holds?: EntityId };
      lasts(`holds ${id}`, brain.holds !== undefined && !ents().alive(brain.holds), 50, () => `${id} holds the wound of one who is dead`);
      lasts(`wait ${id}`, brain.holds !== undefined, 2 * TICKS_PER_DAY, () => `${id} holds the wound of ${brain.holds} for two days`);
      lasts(`flee ${id}`, (brain.behavior === 'flee' || brain.behavior === 'retreat') && quiet && alert() === 'calm', 600, () => `${id} is in ${brain.behavior} with nobody about`);
    }
    for (const id of ents().allIds()) known.add(id);
    for (const type of ents().componentTypes()) if (!/^(Item|Creature|Skills|Attributes|Position|Motion|Mood|Family|Relations|Personality)$/.test(type.name)) for (const id of ents().with(type as never)) if (ents().alive(id)) walk(ents().get(id, type as never), type.name, 0);
    for (const s of world().scheduler.inOrder()) walk(s.serialize(), s.id, 0);
    for (const line of lines.splice(0)) if (/[{}]|undefined|NaN/.test(line)) fault(`line "${line}"`);
  };
  const watch = (): (() => void) => watchInvariants(w.game, (found) => { for (const f of found) if (!NOT_OURS.test(f.inv)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`); });

  hear(w.game);
  let release = watch();
  for (let day = 0; day < days && faults.length < 30; day += 1) {
    keep();
    for (let k = 2 + roll(4); k > 0; k -= 1) deed();
    w.step(1);
    const bad = [...ents().componentTypes().flatMap((t) => ents().with(t as never).flatMap((id) => unsavable(ents().get(id, t as never), `${t.name}{${id}}`))),
      ...world().scheduler.inOrder().flatMap((s) => unsavable(s.serialize(), s.id))];
    if (bad.length > 0) { fault(`the game cannot be saved: ${bad.slice(0, 4).join()}`); break; }
    const save = keepWildOff(roundTrip(w.game).game);
    if (save.hash() !== w.game.hash()) fault(`the save is not the game: ${stateDiff(w.game, save, 3).map((d) => JSON.stringify(d)).join().slice(0, 400)}`);
    if (day % beside === 0) {
      const n = TICKS_PER_DAY / 2 + 7;
      // `close`: the day whose two games are played tick by tick, to see where they part.
      for (let k = 0; k < n; k += options.close === day ? 1 : n) {
        const ticks = options.close === day ? 1 : n;
        w.step(ticks);
        save.step(ticks);
        if (options.close === day && save.hash() !== w.game.hash()) break;
      }
      count('beside');
      if (save.hash() !== w.game.hash()) fault(`the save plays on another way: ${stateDiff(w.game, save, 4).map((d) => JSON.stringify(d)).join().slice(0, 500)}`);
      if (roll(2) === 0) { release(); continueInvariantObservations(w.game, save); w.replaceGame(save); hear(save); release = watch(); }
    } else for (let left = TICKS_PER_DAY; left > 0; left -= 100) { w.step(100); if (roll(6) === 0) { deed(); w.step(1); } if (roll(4) === 0) look(); }
    look();
  }
  release();
  for (const f of checkInvariants(w.game)) if (!NOT_OURS.test(f.inv)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`);
  count('days', days);
  return { faults, counts, stale, story };
}
