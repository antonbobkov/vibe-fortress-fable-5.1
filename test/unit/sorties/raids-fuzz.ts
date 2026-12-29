/**
 * A hall that sends raids by chance, looked at every day: what must hold whatever is ordered, and however a fight ends.
 *
 * The orders, the answers, the robbers and half of the fights' ends are drawn from the seed. Every day: each dwarf and each thing is in
 * one place, no list names the dead, a save is the same game; and now and then the saved game and the one that was never saved
 * are played on side by side.
 */

import { FLAT_TEST_SURFACE_Z as Z, type HeadlessGame } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { SortieTrials } from '@app/sortie-record';
import { C, ItemFlag } from '@core/components';
import { hash64 } from '@core/noise';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { PocketInput, PocketResult } from '@core/pocket';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import { placeKey, type SortiesReader, type SortiesSystem } from '@systems/sorties';
import { PLACE_WAVE_BUILT, RANSOM_GOODS } from '@systems/sorties/constants';
import { SORTIE_WAYS, TURN_BACKS } from '@systems/sorties/order';
import { spawnHostileMember } from '@systems/threats/parties';
import { checkInvariants } from '../../scenarios/invariants';
import { fieldSquad } from '../../scenarios/wild-squad-arena';
import { raidHall, standAt, type RaidHall } from './raid-hall';

export interface RaidsRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
}

/** Findings of the bug hunt's checker that this bare hall in the open gives without any raid; `flee-1d` is one who fell senseless as he ran, whose brain says so until he wakes. */
const NOT_OURS = /^(dwarf\.frozen|dwarf\.flee-1d|container\.no-work-tile|job\.|building\.|party\.|caravan\.|item\.on-)/;

/** A stream of the probe's own: nothing of the game's is drawn on. */
export function dice(seed: string): (n: number) => number {
  let k = 0;
  return (n) => Number(BigInt(`0x${hash64(`${seed}/${(k += 1)}`)}`) % BigInt(n)) % n;
}

/** The thing of the party's record that `id` has on him, and what is in those. */
function kitOf(input: PocketInput, ids: ReadonlySet<EntityId>): Set<EntityId> {
  const out = new Set<EntityId>();
  const items = input.party.rows.filter((r) => r.kind === 'item');
  const of = (r: (typeof items)[number], key: 'carriedBy' | 'containerId'): number => Number((r.components[C.Item.name] as Record<string, unknown>)[key] ?? 0);
  for (let more = true; more;) {
    more = false;
    for (const r of items) if (!out.has(r.id) && (ids.has(of(r, 'carriedBy')) || out.has(of(r, 'containerId')))) { out.add(r.id); more = true; }
  }
  return out;
}

/** What nobody has who is off the map (27 § Being away). */
const PUT_AWAY = [C.Position, C.Motion, C.Body, C.Needs, C.Brain, C.Labors, C.Worker, C.Mood, C.Equipment, C.Soldier, C.Tame, C.Rune, C.Spellbound, C.Patient];

const PEOPLE: ReadonlySet<string> = new Set(['camp', 'stockade', 'steading', 'hold']);

/** The end chance gives a fight: of the true one's making in what is taken, and all else drawn from the record's own seed. */
function byChance(result: PocketResult, input: PocketInput): PocketResult {
  const roll = dice(`end/${input.seed}`);
  if (roll(100) < 45) return result;
  const people = input.party.rows.filter((r) => r.components['Attributes'] !== undefined).map((r) => r.id);
  const beasts = input.party.rows.filter((r) => r.kind !== 'item' && r.components['Attributes'] === undefined).map((r) => r.id);
  const luck = [20, 50, 100][roll(3)] as number;
  const keep = PEOPLE.has(input.ground.kind);
  const [home, bodies, dead, left, taken]: EntityId[][] = [[], [], [], [], []] as never;
  for (const id of people) {
    if (roll(100) >= luck) home!.push(id);
    else (roll(2) === 0 && keep && input.holders.length > 0 ? taken! : roll(2) === 0 ? dead! : roll(2) === 0 ? bodies! : left!).push(id);
  }
  if (home!.length === 0) { dead!.push(...bodies!); bodies!.length = 0; }
  const strays = beasts.filter(() => home!.length === 0 || roll(4) === 0);
  const gone = new Set([...dead!, ...left!, ...taken!, ...strays]);
  const lost = kitOf(input, gone);
  const came = input.holders.length;
  const standing = came === 0 || roll(2) === 0 ? 0 : 1 + roll(came);
  const rowOf = (id: EntityId): PocketInput['party']['rows'][number] => input.party.rows.find((r) => r.id === id)!;
  const back = input.party.rows.filter((r) => !gone.has(r.id) && !lost.has(r.id));
  return {
    ...result,
    outcome: home!.length === 0 ? 'lost' : came === 0 ? result.outcome : standing === 0 ? 'won' : 'turned_back',
    home: home!, dead: [...bodies!, ...dead!].map((id) => ({ id, cause: 'killed', tile: 1 })), left: left!.map((id) => ({ id, tile: 1 })), taken: taken!.map((id) => ({ id, tile: 1, row: rowOf(id) })),
    bodies: bodies!, freed: home!.length > 0 && standing === 0 ? input.captives ?? [] : [], slain: came === 0 ? [] : result.slain,
    holders: { ...result.holders, came, dead: came - standing, fled: 0, down: 0, standing },
    ...(home!.length > 0 ? {} : { takings: [], remains: input.goods ?? [] }), ...(input.ours === undefined ? {} : { ours: home!.length === 0 ? [] : input.ours.filter(() => roll(2) === 0).map((o) => ({ key: o.key, count: o.count })) }),
    back, things: [...lost].map((id) => ({ id, tile: roll(5) === 0 ? -1 : 1 })),
  } as PocketResult;
}

const sorties = (game: HeadlessGame): SortiesSystem => game.world.scheduler.byId('27') as SortiesSystem;

/** Every kind of place, and the ends that chance gives. */
function arrange(game: HeadlessGame): void {
  const system = sorties(game);
  system.wave = PLACE_WAVE_BUILT;
  const real = system.port!;
  system.port = { record: (go) => real.record(go), ...(real.meets === undefined ? {} : { meets: real.meets }), open: (input) => { const fight = real.open(input); return { runTo: (t) => fight.runTo(t), seal: () => byChance(fight.seal(), input) }; } };
}

/** What of a game must hold on any day. */
export function faultsOf(game: HeadlessGame, died: ReadonlySet<EntityId>, met: Set<EntityId>): string[] {
  const out: string[] = [];
  const { entities } = game.world;
  const reader = game.world.readers.of<SortiesReader>('27');
  for (const f of checkInvariants(game)) if (!NOT_OURS.test(f.inv)) out.push(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`);
  const live = reader.current();
  const out_ = new Set(live === undefined || live.left === undefined || live.told !== undefined ? [] : [...live.members, ...live.hands, ...live.beasts]);
  const held = new Map(reader.held().map((h) => [h.id, h]));
  if (held.size !== reader.held().length) out.push('one is held twice');
  for (const id of held.keys()) if (!entities.alive(id) || !entities.has(id, C.Away)) out.push(`held ${id} is not away`);
  const led = new Set(reader.grudges().flatMap((l) => (l.closed === undefined ? (l.things ?? []).filter((t) => t.kind === 'animal' && t.home === undefined).map((t) => t.who ?? 0) : [])));
  // A party of robbers that has just left has its spoils in a note until it is gone.
  for (const id of entities.with(C.Away)) {
    if (!entities.alive(id)) continue;
    if (held.has(id) && out_.has(id)) out.push(`${id} is held and out with a raid`);
    if (!held.has(id) && !out_.has(id) && !led.has(id) && entities.has(id, C.Attributes)) out.push(`dwarf ${id} is away and nobody knows where`);
    for (const type of PUT_AWAY) if (entities.has(id, type as typeof C.Body)) out.push(`${id} is away and has a ${type.name} here`);
  }
  for (const id of entities.with(C.Attributes)) if (entities.get(id, C.Creature)?.faction === 'fortress') met.add(id);
  for (const id of met) if (!entities.alive(id) && !died.has(id)) out.push(`dwarf ${id} is gone and did not die`);
  for (const id of entities.with(C.Item)) {
    const item = entities.get(id, C.Item)!;
    if (item.carriedBy !== 0 && !entities.alive(item.carriedBy)) out.push(`item ${id} is carried by nobody`);
    if (item.containerId !== 0 && !entities.alive(item.containerId)) out.push(`item ${id} is in nothing`);
    if (item.ownerId !== 0 && !entities.alive(item.ownerId)) out.push(`item ${id} is owned by the dead`);
  }
  for (const id of entities.with(C.Equipment)) {
    const kit = entities.get(id, C.Equipment)!;
    for (const slot of [kit.weapon, kit.shield, kit.quiver, ...Object.values(kit.armor), ...Object.values(kit.clothing)]) if (slot !== 0 && entities.get(slot, C.Item)?.carriedBy !== id) out.push(`${id} has ${slot} on and does not carry it`);
  }
  for (const id of entities.with(C.Squad)) for (const m of entities.get(id, C.Squad)!.members) if (!entities.alive(m) || held.has(m)) out.push(`squad ${id} counts ${m}, who is dead or held`);
  const names = new Set<string>();
  const arts = new Set(entities.with(C.Item).filter((id) => entities.get(id, C.Item)?.art !== undefined));
  for (const r of game.world.readers.of<ItemsReader>('13').artifacts()) {
    if (names.has(r.name)) out.push(`${r.name} is on the list twice`);
    names.add(r.name);
    if (r.away === undefined && !arts.has(r.itemId)) out.push(`${r.name} is on the list and nowhere`);
    arts.delete(r.itemId);
  }
  // One sold is off the list at once, and lies among the merchants' goods until they go.
  for (const id of arts) if ((entities.get(id, C.Item)!.flags & ItemFlag.Merchant) !== 0) arts.delete(id);
  if (arts.size > 0) out.push(`artifacts ${[...arts].join()} are on no list`);
  for (const s of reader.sent()) {
    // The runner is home before the others, and may be dead by the time they are.
    const party = [...s.members, ...s.hands].filter((id) => id !== s.runner?.id || !died.has(id) || s.told?.home.includes(id) === true).sort((a, b) => a - b).join();
    if (s.told !== undefined && [...s.told.home, ...s.told.dead, ...(s.told.taken ?? [])].sort((a, b) => a - b).join() !== party) out.push(`raid ${s.id}: ${party} went, and ${JSON.stringify(s.told)} is told`);
    if (s.told !== undefined && s.order.way !== 'scout' && s.tale === undefined) out.push(`raid ${s.id} has no tale`);
    for (const l of s.tale?.lines ?? []) if (/\{|undefined|NaN/.test(JSON.stringify(l).replace(/^\{|\}$/g, '').replace(/:\{/g, ':'))) out.push(`raid ${s.id}: ${JSON.stringify(l)}`);
  }
  for (const l of reader.grudges()) if (l.closed === undefined && (l.things ?? []).length > 0 && l.things!.every((t) => t.home !== undefined)) out.push(`line ${l.id} (${l.kind}) is open and all of it is home`);
  for (const p of reader.places()) for (const h of held.values()) if (h.place === placeKey(p) && (p.emptyUntil ?? 0) > game.tick && h.due === undefined && live?.order.place !== h.place) out.push(`${h.id} is held where nobody is`);
  return [...new Set(out)];
}

export function playRaids(options: { readonly seed: number; readonly days: number; /** Every so many days the save and the game are played on side by side. */ readonly beside?: number }): RaidsRun {
  const { seed, days } = options;
  const beside = options.beside ?? 9;
  const roll = dice(`raids/${seed}`);
  const kinds = [['goblin_hold', 'settlement'], ['bandit_camp', 'goblin_camp'], ['old_hall', 'barrow_field'], ['beast_lair', 'goblin_camp'], ['settlement', 'bandit_camp']][roll(5)] as string[];
  const h: RaidHall = raidHall({ squad: (['iron5-skilled', 'steel', 'copper', 'iron5'] as const)[roll(4)]!, home: 10, near: kinds, peril: [2, 3, 4][roll(3)]!, startTick: roll(3) * TICKS_PER_YEAR + roll(30) * TICKS_PER_DAY });
  const { w } = h;
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  const died = new Set<EntityId>();
  const met = new Set<EntityId>();
  const hear = (game: HeadlessGame): unknown => game.world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'CreatureDied') died.add(e['id'] as EntityId);
      if (/^(Sortie|Captive|Ransom|Stray|Stranger|Grave|Grudge|PlaceSacked|BeastRobbed|ReprisalOwed)/.test(e.type)) count(e.type === 'SortieReturned' ? `home.${String(e['outcome'])}` : e.type);
    }
  });
  const fault = (text: string): void => {
    const plain = text.replace(/\d+/g, 'N');
    if (faults.length < 30 && !faults.some((f) => f.replace(/^day [\d.]+: /, '').replace(/\d+/g, 'N') === plain)) faults.push(`day ${(w.tick / TICKS_PER_DAY).toFixed(1)}: ${text}`);
  };
  arrange(w.game);
  hear(w.game);
  const world = () => w.game.world;
  const reader = (): SortiesReader => sorties(w.game).reader();
  const items = (): ItemsReader => world().readers.of<ItemsReader>('13');
  const ctx = (): TickContext => ({ world: world(), tick: w.game.tick, registry: w.game.registry, readers: w.readers, spawn: world().services.spawn, emit: (e: GameEvent) => world().events.emit(e as never) }) as unknown as TickContext;
  const pick = <T>(from: readonly T[]): T | undefined => (from.length === 0 ? undefined : from[roll(from.length)]);
  const some = <T>(from: readonly T[], most: number): T[] => { const left = [...from]; const out: T[] = []; for (let n = roll(most + 1); n > 0 && left.length > 0; n -= 1) out.push(...left.splice(roll(left.length), 1)); return out; };
  const command = (cmd: Record<string, unknown>): string => { const r = world().applyCommand(cmd as never); return r.ok ? 'ok' : r.reason; };
  const learn = (): void => {
    const unknown = sorties(w.game).inReach().filter((p) => reader().place(placeKey(p)) === undefined);
    const wanted = unknown.filter((p) => kinds.includes(p.kind));
    const place = pick(wanted.length > 0 ? wanted : unknown);
    if (place !== undefined) sorties(w.game).learn(place, 'known', 'traders', ctx(), 'hillfolk');
  };
  learn();
  learn();

  const keep = (): void => {
    for (const [good, material, at] of [['easy_meal', 'dimcap', 44], ['drink', 'ale', 46]] as const) {
      const short = 900 - items().countAvailable({ type: w.game.registry.table('items').index(good) });
      if (short > 0) w.spawnItem(good, material, w.index(at, 54, Z), short, 1);
    }
    for (const [good, material] of RANSOM_GOODS) if (items().countAvailable({ type: w.game.registry.table('items').index(good) }) < 20) w.spawnItem(good, material, w.index(48, 54, Z), 40, 1);
    const { adults } = reader().choices();
    if (adults < 14) w.spawnDwarf({ at: standAt(w, w.index(38 + roll(8), 50, Z)), ageYears: 30, skills: { medicine: roll(4), mining: roll(4) } });
    const fit = reader().choices().squads.filter((s) => s.goes.length >= 3);
    if (fit.length === 0 && reader().current() === undefined) fieldSquad(w, roll(2) === 0 ? 'copper' : 'iron5-skilled', 44, 38, Z);
    if (reader().choices().beasts.length < 2 && roll(4) === 0) w.spawnTame('mule', w.index(50, 52, Z));
  };

  /** An order; true when it is given. Those of a people first, who keep whom they take. */
  const send = (): boolean => {
    const known = reader().seen().filter((p) => p.known !== 'rumoured');
    const theirs = known.filter((p) => ['bandit_camp', 'goblin_camp', 'goblin_hold', 'settlement'].includes(p.kind));
    const place = pick(theirs.length > 0 && roll(3) > 0 ? theirs : known);
    if (place === undefined) return false;
    const now = reader().choices();
    const scout = roll(8) === 0;
    const order = {
      place: place.key, way: scout ? 'scout' : SORTIE_WAYS[roll(2)]!, turnBack: pick(TURN_BACKS)!, first: roll(2) === 0 ? ['captive'] : [],
      squads: scout ? [] : [...now.squads].sort((a, b) => b.goes.length - a.goes.length).map((s) => s.id).slice(0, 1 + roll(2)), members: scout ? now.scouts.slice(0, 1) : [],
      hands: scout ? [] : some(now.hands.map((x) => x.id), 2), beasts: scout ? [] : some(now.beasts.map((b) => b.id), 2), confirmed: [] as string[],
    };
    order.confirmed = reader().check(order as never).confirmations.map((c) => c.id);
    // The send screen reads the hall and has its fight tried; neither is of the hall.
    const before = w.game.hash();
    const trials = new SortieTrials(w.game);
    trials.key(order as never);
    if (!scout) trials.record(order as never);
    trials.worst(order as never);
    if (w.game.hash() !== before) fault('the send screen has changed the hall');
    const said = command({ type: 'SendSortie', ...order });
    count(`send.${said}`);
    if (said === 'ok') count(`to.${place.kind}`);
    return said === 'ok';
  };

  const rob = (): void => {
    const purpose = pick(['thief', 'raid', 'bandits'] as const)!;
    const { entities, services } = world();
    const loose = entities.with(C.Item).filter((id) => { const i = entities.get(id, C.Item)!; return i.carriedBy === 0 && i.containerId === 0 && i.reservedBy === 0; });
    const takes = [...loose.filter((id) => entities.get(id, C.Item)?.art !== undefined).slice(0, 1), ...some(loose, 3)];
    if (takes.length === 0) return;
    const party = entities.create('party');
    entities.add(party, C.Party, { civ: purpose === 'bandits' ? 'hillfolk' : 'gloam', purpose, members: [], leaderId: 0, state: 'retreat', outcome: 'repelled', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [...new Set(takes)], edge: 'n', size: 1 });
    const member = spawnHostileMember(world(), w.game.registry, world().rngFor('18'), party, purpose === 'thief' ? 'gloam_snatcher' : purpose === 'bandits' ? 'hillfolk_bandit' : 'gloam_warrior', purpose === 'thief' ? 'thief' : 'warriors', w.index(60, 0, Z), 1, false);
    for (const id of new Set(takes)) services.items!.attachToCarrier(id, member);
    count(`robbed.${purpose}`);
  };

  const treasure = (): void => {
    const i = world().services.items!;
    const rng = world().rngFor('18');
    const design = i.designArtifact?.({ road: 'inspired', budget: 4 } as never, rng);
    if (design !== undefined && design !== null) i.layArtifact!(design, 5, w.index(42, 48, Z), { road: 'inspired', how: 'made' } as never);
  };

  const orders = (): void => {
    const live = reader().current();
    if (live === undefined) { for (let k = 0; k < 4 && !send(); k += 1); } else if (live.state === 'mustering' || live.state === 'leaving') {
      if (roll(25) === 0) command({ type: 'CancelSortie', sortieId: live.id });
      else if (live.muster?.asks !== undefined && roll(2) === 0) command({ type: 'AnswerMuster', sortieId: live.id, answer: roll(3) === 0 ? 'wait' : 'go', without: live.muster.missing.map((m) => m.id) });
    } else if (live.state === 'waiting' && roll(2) === 0) count(`call_in.${command({ type: 'CallInSortie', sortieId: live.id })}`);
    for (const held of reader().held()) if (held.ransom !== undefined && held.due === undefined && roll(6) === 0) count(`pay.${command({ type: 'PayRansom', dwarfId: held.id })}`);
    if (roll(12) === 0) learn();
    if (roll(30) === 0) rob();
    if (roll(60) === 0) treasure();
  };

  let seen = 0;
  for (let day = 0; day < days && faults.length < 30; day += 1) {
    keep();
    orders();
    w.step(1);
    const save = roundTrip(w.game, { worldMap: h.world }).game;
    arrange(save);
    if (save.hash() !== w.game.hash()) fault(`the save of a raid ${reader().current()?.state ?? 'at home'} is not the game`);
    if (day % beside === 0) {
      const state = reader().current()?.state ?? 'at home';
      const n = TICKS_PER_DAY + 7;
      w.step(n);
      hear(save);
      save.step(n);
      count('beside');
      if (save.hash() !== w.game.hash()) fault(`a save of a raid ${state} plays on another way`);
      if (roll(2) === 0) w.replaceGame(save);
    } else w.step(TICKS_PER_DAY / 2 + roll(TICKS_PER_DAY));
    for (const f of faultsOf(w.game, died, met)) fault(f);
    for (const line of h.lines.slice(seen)) if (/[{}]|undefined|NaN/.test(line)) fault(`line "${line}"`);
    seen = h.lines.length;
  }
  count('days', Math.round(days));
  return { faults, counts };
}
