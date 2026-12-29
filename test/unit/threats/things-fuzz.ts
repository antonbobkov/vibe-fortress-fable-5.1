/**
 * A walled hall with named artifacts, inspired masters, great beasts, sieges, thieves, traders and its own raids, all by chance,
 * looked at every day: what must hold whatever is ordered and whoever comes (review of 2026-12-26).
 *
 * Everything is drawn from the seed. Every day: each thing is in one place, no named thing is gone without a word, no work and no
 * creature is stuck, nothing names what is gone, and a save is the same game; now and then the saved game and the one that was
 * never saved are played on side by side.
 */

import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z, type HeadlessGame } from '@app/headless';
import { C, ItemFlag, type Item } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesSystem } from '@systems/dwarves';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { placeKey, type SortiesReader, type SortiesSystem } from '@systems/sorties';
import { PLACE_WAVE_BUILT } from '@systems/sorties/constants';
import type { BeastState } from '@systems/threats/beast-schedule';
import { arriveParty } from '@systems/threats/parties';
import { checkInvariants, continueInvariantObservations, watchInvariants } from '../../scenarios/invariants';
import { stateDiff } from '../../scenarios/save-shadow';
import { dice, faultsOf } from '../sorties/raids-fuzz';
import { fieldSquad } from '../../scenarios/wild-squad-arena';
import { raidHall, standAt } from '../sorties/raid-hall';

export interface ThingsRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
  /** What names somebody or something that is gone, by where it is written, and how often it was seen. */
  readonly stale: Record<string, number>;
  /** What was done, by day. */
  readonly story: string[];
}

/** What the bug hunt's checker says of a bare hall dressed by hand, and not of these rules. */
const NOT_OURS = /^(party\.active-over-10d|container\.no-work-tile|caravan\.present|dwarf\.retreat-without|wealth\.|stock\.)/;

/** Where the saved state keeps a name of the past on purpose. */
const HISTORY = /(^23\.|^24\.|kill|bearers?$|lastBearer|crafterId|makerId|\.dead\b|told|tale|chronicle|memor|grief|visits|thoughts|relations|parents|mother|father|child|spouse|friend|grudge|history|log\b|digest|struck|story|sent\.)/i;

export const BEASTS = ['hill_giant', 'hoard_drake', 'iron_boar', 'dawn_troll', 'black_hound', 'roc', 'rime_wyrm', 'old_root'] as const;
const PARTIES = ['thief', 'bandits', 'ambush', 'raid', 'siege'] as const;
const EDGES = ['n', 'e', 's', 'w'] as const;
/** The hall: a stone wall about it, its south half under a roof, a gate to the north and wooden walls to the west. */
const HALL = { x: 36, y: 34, w: 28, h: 30, roof: 48 } as const;
const GATE = { x: 48, y: 34 } as const;
const HOARD: readonly (readonly [string, string, number])[] = [
  ['bar', 'iron', 16], ['bar', 'steel', 16], ['bar', 'silver', 12], ['bar', 'gold', 8], ['bar', 'copper', 12], ['charcoal_bar', 'charcoal', 30],
  ['log', 'oak', 20], ['cut_gem', 'ruby', 6], ['leather_piece', 'leather', 12], ['raw_stone', 'granite', 20], ['cut_gem', 'garnet', 6],
];

const inBlock = (x: number, y: number, w: number, h: number): [number, number][] => Array.from({ length: w * h }, (_, k) => [x + (k % w), y + Math.floor(k / w)]);

export function playThings(options: { readonly seed: number; readonly days: number; /** Every so many days the save and the game are played on side by side. */ readonly beside?: number }): ThingsRun {
  const { seed, days } = options;
  const beside = options.beside ?? 7;
  const roll = dice(`things/${seed}`);
  const pick = <T>(from: readonly T[]): T | undefined => (from.length === 0 ? undefined : from[roll(from.length)]);
  const h = raidHall({ squad: (['iron5-skilled', 'steel', 'copper', 'iron5'] as const)[roll(4)]!, home: 10, near: ['beast_lair', 'goblin_camp'], peril: [2, 3, 4][roll(3)]!, startTick: (2 + roll(3)) * TICKS_PER_YEAR + roll(100) * TICKS_PER_DAY });
  const { w } = h;
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const stale: Record<string, number> = {};
  const story: string[] = [];
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  const now = (): string => (w.tick / TICKS_PER_DAY).toFixed(1);
  const tell = (what: string): void => { story.push(`${now()} ${what}`); count(what.split(' ')[0]!); };
  const fault = (text: string): void => {
    const plain = text.replace(/\d+/g, 'N');
    if (faults.length < 30 && !faults.some((f) => f.replace(/^day [\d.]+: /, '').replace(/ \|\| .*/, '').replace(/\d+/g, 'N') === plain)) faults.push(`day ${now()}: ${text} || ${story.slice(-6).join(' | ')}`);
  };
  const world = () => w.game.world;
  const ents = () => world().entities;
  const items = (): ItemsReader => world().readers.of<ItemsReader>('13');
  const core = (): ItemsSystem['core'] => (world().scheduler.byId('13') as ItemsSystem).core;
  const ideas = (): DwarvesSystem['inspirations'] => (world().scheduler.byId('10') as DwarvesSystem).inspirations;
  const raids = (): SortiesReader => (world().scheduler.byId('27') as SortiesSystem).reader();
  const threats = () => world().scheduler.byId('18') as unknown as { beasts: BeastState | null };
  const ctx = (id = '18'): TickContext => (world() as unknown as { tickContext(s: unknown): TickContext }).tickContext(world().scheduler.byId(id));
  const command = (cmd: Record<string, unknown>): string => { const r = world().applyCommand(cmd as never); return r.ok ? 'ok' : r.reason; };
  const at = (x: number, y: number): TileIndex => w.index(x, y, Z);
  const floorIn = (): TileIndex => { for (;;) { const t = at(HALL.x + 1 + roll(HALL.w - 2), HALL.y + 2 + roll(HALL.h - 4)); if (w.pathing.graph.passable(t, 'walker')) return t; } };
  const people = (): EntityId[] => ents().with(C.Attributes).filter((id) => ents().alive(id) && ents().get(id, C.Creature)?.faction === 'fortress' && ents().has(id, C.Position)).sort((a, b) => a - b);
  const arts = (): EntityId[] => ents().with(C.Item).filter((id) => ents().get(id, C.Item)?.art !== undefined).sort((a, b) => a - b);
  const foes = (): EntityId[] => ents().with(C.Hostile).filter((id) => ents().alive(id) && ents().has(id, C.Position)).sort((a, b) => a - b);

  // Every kind of place, as a game has it: `raidHall` has caves alone.
  (world().scheduler.byId('27') as SortiesSystem).wave = PLACE_WAVE_BUILT;

  // ---------- the hall ----------
  const wallAt = (x: number, y: number): boolean => (x === HALL.x || y === HALL.y || x === HALL.x + HALL.w - 1 || y === HALL.y + HALL.h - 1);
  for (const [x, y] of inBlock(HALL.x, HALL.y, HALL.w, HALL.h)) {
    if (wallAt(x, y) && !(x === GATE.x && y === GATE.y)) w.carve(at(x, y), TileKind.Wall);
    if (y >= HALL.roof) { w.placeFloorSlab(x, y, Z + 1, 1, 1); w.map.setFlag(at(x, y), TileFlag.Outdoor, false); }
  }
  w.step(1);
  let gate = w.build('door', at(GATE.x, GATE.y), roll(2) === 0 ? 'oak' : 'iron');
  w.build('hearth', at(52, 58), 'granite');
  const benches = ['forge', 'carpenter', 'mason', 'craftdwarf', 'leatherworks', 'runeforge'].map((type, k) => ({ type, x: 38 + 4 * (k % 3), y: k < 3 ? 58 : 50 }));
  const bench = (b: (typeof benches)[number]): void => { if (ents().with(C.Building).every((id) => !ents().get(id, C.Building)!.footprint.includes(at(b.x, b.y)))) try { w.build(b.type, at(b.x, b.y), 'granite'); } catch { count('no_bench'); } };
  for (const b of benches) bench(b);
  for (let k = 0; k < 8; k += 1) w.build('bed', at(54 + k, 50), 'oak');
  for (let k = 0; k < 4; k += 1) w.build('coffin', at(56 + k, 60), 'granite');
  for (let k = 0; k < 3; k += 1) w.build(['stone_fall_trap', 'cage_trap', 'stone_fall_trap'][k]!, at(47 + k, 32), 'granite');
  w.zone('stockpile', inBlock(55, 52, 6, 5).map(([x, y]) => at(x, y)));
  w.zone('stockpile', inBlock(40, 22, 4, 3).map(([x, y]) => at(x, y)));
  // A pool and an empty pit before the gate, and a well-lit yard with stores.
  for (const [x, y, wet] of [...inBlock(56, 26, 3, 3).map(([a, b]) => [a, b, 1] as const), ...inBlock(38, 28, 2, 2).map(([a, b]) => [a, b, 0] as const)]) {
    const t = at(x, y);
    const below = w.map.offset(t, 0, 0, -1);
    w.carve(below, TileKind.Floor);
    w.carve(t, TileKind.Open);
    w.map.setFlag(below, TileFlag.Outdoor, true);
    if (wet === 1) w.setFluid(below, 7);
  }
  const masters: EntityId[] = [];
  const master = (): void => {
    const skill = pick(['weaponsmithing', 'armorsmithing', 'carpentry', 'masonry', 'crafting', 'leatherworking', 'runesmithing'])!;
    
    masters.push(w.spawnDwarf({ at: standAt(w, at(44 + roll(8), 56)), ageYears: 40, skills: { [skill]: 14 + roll(6) } }));
  };
  master(); master(); master();

  const keep = (): void => {
    const table = w.game.registry.table('items');
    for (const [good, material, x] of [['easy_meal', 'dimcap', 44], ['drink', 'ale', 46]] as const) {
      const short = 600 - items().countAvailable({ type: table.index(good) });
      if (short > 0) w.spawnItem(good, material, at(x, 54), short, 1);
      if (roll(4) === 0) w.spawnItem(good, material, at(40 + roll(4), 22 + roll(3)), 20, 1);
    }
    for (const [type, material, n] of HOARD) if (table.has(type) && items().countAvailable({ type: table.index(type), materialId: w.game.registry.table('materials').index(material) }) < 4) w.spawnItem(type, material, at(55 + roll(6), 52 + roll(5)), n);
    if (people().length < 16) w.spawnDwarf({ at: standAt(w, at(44 + roll(8), 56)), ageYears: 30, skills: { medicine: roll(5), mining: 2, masonry: 3, carpentry: 3 } });
    if (raids().current() === undefined && raids().choices().squads.every((q) => q.goes.length < 3) && people().length < 26) { fieldSquad(w, roll(2) === 0 ? 'copper' : 'iron5-skilled', 44, 38, Z); count('new_squad'); }
    if (masters.filter((id) => ents().alive(id)).length < 2) master();
    if (ents().with(C.Tame).length < 4) { const [x, kind] = [42 + roll(6), pick(['goat', 'mule', 'dog', 'sheep'])!]; if (w.map.buildingAtTile(at(x, 44)) === 0) w.spawnTame(kind, at(x, 44)); }
    if (!ents().alive(gate) && roll(3) === 0 && w.map.kindAt(at(GATE.x, GATE.y)) === TileKind.Floor && w.readers.entities.at(at(GATE.x, GATE.y)).length === 0) try { gate = w.build('door', at(GATE.x, GATE.y), 'oak'); } catch { count('no_gate'); }
    if (roll(6) === 0) for (const b of benches) bench(b);
  };

  // ---------- what may happen ----------
  const deeds: readonly (readonly [number, () => void])[] = [
    [7, () => { ideas().season(ctx('10')); ideas().rest.clear(); ideas().day(ctx('10'), 27); if (ideas().all.length > 0) tell('idea'); }],
    [6, () => { const i = pick(ideas().all); if (i !== undefined) tell(`answer ${i.state} ${command({ type: 'AnswerInspiration', inspirationId: i.id, answer: pick(['yes', 'yes', 'yes', 'yes', 'later', 'no']) })}`); }],
    [3, () => { const i = pick(ideas().all); if (i !== undefined) for (const n of ideas().views().find((v) => v.id === i.id)?.needs ?? []) if (n.have < n.count && n.match !== 'fuel') { const type = n.match.split('|')[0]!; w.spawnItem(type, n.material ?? ({ cut_gem: 'ruby', rough_gem: 'ruby', shell_piece: 'shell' } as Record<string, string>)[type] ?? 'bone', at(55 + roll(6), 52 + roll(5)), n.count); tell('supply'); } }],
    [5, () => { const i = pick(ideas().all); if (i === undefined) return; const what = roll(6); const id = i.dwarfId; if (!ents().alive(id) || !ents().has(id, C.Position)) return;
      if (what === 0) { killCreature(ctx('17'), id, 'killed', 0); tell(`kill the maker of ${i.state}`); }
      else if (what === 1) { hurt(id, 'left_leg', 60, 0); tell('hurt the maker'); }
      else if (what === 2) { w.setNeed(id, 'hunger', 0); tell('starve the maker'); }
      else if (what === 3) tell(`draft the maker ${draft(id)}`);
      else if (what === 4) { for (const b of benches) for (const bId of ents().with(C.Building)) if (ents().get(bId, C.Building)!.footprint.includes(at(b.x, b.y)) && roll(2) === 0) tell(`take down ${b.type} ${command({ type: 'DeconstructBuilding', buildingId: bId })}`); }
      else { tell('cancel the work'); const jobId = ents().get(id, C.Worker)?.jobId ?? 0; if (jobId !== 0) command({ type: 'CancelJob', jobId }); } }],
    [5, () => { if (arts().length > 12) return; const design = core().designArtifact({ road: pick(['inspired', 'vault', 'captain'])!, budget: 2 + roll(4) } as never, world().rngFor('fuzz')); if (design === null) return;
      const mine = roll(3) > 0; const id = core().layArtifact(design, 2 + roll(4), mine ? floorIn() : at(20 + roll(20), 14 + roll(8)), { road: 'vault', ...(mine ? { how: 'vault' } : {}) } as never); if (id !== 0) tell(`lay ${design.name} ${design.type}${mine ? '' : ' outside'}`); }],
    [6, () => { const id = pick(arts()); const who = roll(5) === 0 ? 0 : pick(people()) ?? 0; if (id !== undefined) tell(`bearer ${name(id)} to ${who} ${command({ type: 'SetBearer', itemId: id, dwarfId: who })}`); }],
    [3, () => { const id = pick(arts()); if (id !== undefined) { const type = pick(['ForbidItem', 'ClaimItem', 'DumpItem', 'MeltItem', 'MoveToDepot', 'MoveToDepot', 'RemoveFromDepot'])!; tell(`${type} ${name(id)} ${command({ type, itemIds: [id] })}`); }; }],
    [2, () => { const id = pick(arts()); const t = id === undefined ? -1 : items().tileOf(id); if (t >= 0) { world().emit({ type: 'TileIgnited', tile: t, dwarfId: 0, set: true } as never); tell(`burn ${name(id!)}`); } }],
    [2, () => { const id = pick(people()); if (id !== undefined && people().length > 12) { killCreature(ctx('17'), id, pick(['killed', 'starved', 'bled'])!, pick([0, ...foes()]) ?? 0); tell(`kill ${id}`); } }],
    [3, () => { const id = pick(people()); if (id !== undefined) { hurt(id, pick(['head', 'torso', 'left_arm', 'right_arm', 'left_leg'])!, 10 + roll(60), 0); tell(`hurt ${id}`); } }],
    [3, () => { const id = pick(people()); if (id !== undefined) tell(`draft ${id} ${draft(id)}`); }],
    [5, () => { if (ents().with(C.Party).some((id) => ents().get(id, C.Party)?.beast !== undefined)) return; const species = pick(BEASTS)!; const marked = species === 'black_hound' ? pick(people()) : undefined;
      threats().beasts = { ...(threats().beasts ?? { nextTick: Number.MAX_SAFE_INTEGER }), coming: { species, edge: pick(EDGES)!, arrivalTick: w.tick + roll(3) * TICKS_PER_DAY, ...(marked === undefined ? {} : { marked, markedName: ents().get(marked, C.Creature)?.name ?? '' }) } }; tell(`beast ${species}`); }],
    [5, () => { const beast = beastNow(); if (beast === 0) return; const what = roll(4); if (what === 0) { killCreature(ctx('17'), beast, 'killed', pick(people()) ?? 0); tell('slay the beast'); } else if (what < 3) { world().emit({ type: 'AttackResolved', attackerId: pick(people()) ?? 0, defenderId: beast, outcome: 'missed', amount: 0 } as never); tell('strike at the beast'); } else { hurt(beast, 'torso', 200, pick(people()) ?? 0); tell('hurt the beast'); } }],
    [4, () => { if (foes().length > 30) return; const kind = pick(PARTIES)!; const size = kind === 'thief' ? 1 : kind === 'siege' ? 12 + roll(12) : 4 + roll(6);
      const breakers = kind === 'siege' || kind === 'raid' ? ['ram', 'ladder', 'sapper', 'picklock', 'powder'].filter(() => roll(3) === 0) : [];
      const away = items().artifacts().find((r) => r.away !== undefined && ['stolen', 'looted', 'carried_off'].includes(r.away.how)); const own = roll(3) > 0 || (kind !== 'raid' && kind !== 'siege') ? undefined : away?.away?.item ?? (() => { const design = core().designArtifact({ road: 'captain', budget: 2, material: 'iron' } as never, world().rngFor('fuzz')); return design === null ? undefined : { design, quality: 2, road: 'captain', fromTick: w.tick } as never; })();
      const sys = world().scheduler.byId('18') as unknown as { pendingSpawns: unknown[] };
      const { pendingSpawns } = arriveParty(world() as never, w.game.registry, world().rngFor('18'), kind, kind === 'bandits' || kind === 'ambush' ? 'hillfolk' : 'gloam', size, pick(EDGES)!, w.tick, 60, 3, false, 3, breakers, own);
      sys.pendingSpawns.push(...pendingSpawns); tell(`party ${kind} ${size} ${breakers.join('+')}${own === undefined ? '' : ' with an artifact'}`); }],
    [3, () => { const id = pick(foes()); if (id === undefined) return; if (roll(2) === 0) { killCreature(ctx('17'), id, 'killed', pick(people()) ?? 0); tell('kill a foe'); } else { hurt(id, pick(['right_arm', 'torso', 'left_leg'])!, 40 + roll(60), pick(people()) ?? 0); tell('hurt a foe'); } }],
    [3, () => tell(`gate ${command({ type: 'SetDoorMode', buildingId: gate, mode: pick(['open', 'locked', 'locked', 'lock_on_alert']) })}`)],
    [3, () => { const x = HALL.x + 1 + roll(HALL.w - 2); const y = pick([HALL.y + 12, HALL.y + 13, HALL.y - 3])!; tell(`wall ${command({ type: 'PlaceBuilding', buildingType: pick(['wall', 'wall', 'floor', 'door', 'stairs_up']), origin: at(x, y), orientation: 0, materialChoice: 0 })}`); }],
    [2, () => { const t = at(HALL.x + (roll(2) === 0 ? 0 : HALL.w - 1), HALL.y + 2 + roll(HALL.h - 4)); if (roll(2) === 0) { command({ type: 'Designate', kind: 'dig', priority: 1, tiles: [t] }); tell('dig the wall'); } else { w.carve(t, TileKind.Floor); tell('breach the wall'); } }],
    [1, () => { for (let k = 0; k < 6; k += 1) { const t = at(HALL.x + 1 + roll(HALL.w - 2), HALL.roof + roll(12)); const up = w.map.offset(t, 0, 0, 1); if (w.map.kindAt(t) === TileKind.Floor) { w.carve(up, TileKind.Open); w.map.setFlag(t, TileFlag.Outdoor, true); } } tell('open the roof'); }],
    [3, () => tell(`alert ${command({ type: 'SetAlert', level: pick(['calm', 'calm', 'watchful', 'hearth']) })}`)],
    [3, () => { const place = pick(raids().seen().filter((p) => p.known !== 'rumoured')); const can = raids().choices(); const squad = [...can.squads].sort((a, b) => b.goes.length - a.goes.length)[0]; if (place === undefined || squad === undefined || raids().current() !== undefined) return;
      const order = { place: place.key, way: 'storm', turnBack: 'never', first: [], squads: [squad.id], members: [], hands: [], beasts: [], confirmed: [] as string[] }; order.confirmed = raids().check(order as never).confirmations.map((c) => c.id); tell(`send ${command({ type: 'SendSortie', ...order })}`); }],
    [1, () => { const sys = world().scheduler.byId('27') as SortiesSystem; const place = pick(sys.inReach().filter((p) => raids().place(placeKey(p)) === undefined)); if (place !== undefined) sys.learn(place, 'known', 'traders', ctx('27'), 'hillfolk'); }],
    [1, () => { const t = world().scheduler.byId('20') as unknown as { active: unknown; arrive(c: TickContext, civ: string): void; }; if (t.active !== null) return; t.arrive(ctx('20'), pick(['hillfolk', 'mountainhome', 'wildwood'])!); tell('caravan'); }],
    [6, () => { const t = world().scheduler.byId('20') as unknown as { active: { depotId: EntityId; state: string; goods: EntityId[] } | null; sessionState: unknown; applyCommand(cmd: unknown, c: TickContext): { ok: boolean; reason?: string } }; if (t.active === null || t.active.state !== 'atDepot') return;
      const depotId = t.active.depotId; const loose = ents().with(C.Item).filter((id) => { const i = ents().get(id, C.Item)!; return i.carriedBy === 0 && i.containerId === 0 && i.reservedBy === 0 && (i.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Owned | ItemFlag.Installed)) === 0; });
      const mine = [...loose.filter((id) => ents().get(id, C.Item)?.art !== undefined).slice(0, 1), ...[pick(loose), pick(loose), pick(loose)].filter((id) => id !== undefined)];
      for (const id of new Set(mine)) { w.items.putIn(id, depotId); w.items.setFlag(id, ItemFlag.AtDepot, true); }
      const theirs = [...t.active.goods.filter((id) => ents().get(id, C.Item)?.art !== undefined), pick(t.active.goods)].filter((id) => id !== undefined && ents().alive(id));
      if (roll(2) === 0) { tell(`to the depot ${mine.map(name).join()}`); return; }
      t.sessionState = { depotId, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
      const said = t.applyCommand({ type: 'TradeOffer', give: [...new Set(mine)], take: [...new Set(theirs)] }, ctx('20')); t.sessionState = null; tell(`offer ${mine.map(name).join()} for ${theirs.map((id) => name(id!)).join()} ${said.ok ? 'ok' : said.reason ?? ''}`); }],
  ];
  const name = (id: EntityId): string => String(ents().get(id, C.Item)?.name ?? id);
  const hurt = (id: EntityId, part: string, amount: number, by: EntityId): void => { world().emit({ type: 'DamageDealt', defenderId: id, part, damageType: 'edge', amount, attackerId: by, weaponId: 0 } as never); };
  const beastNow = (): EntityId => { for (const id of ents().with(C.Party)) { const p = ents().get(id, C.Party); if (p?.beast !== undefined && p.state !== 'gone') return p.members.find((m) => ents().alive(m)) ?? 0; } return 0; };
  const draft = (id: EntityId): string => {
    const squad = pick(ents().with(C.Squad));
    if (squad === undefined) return 'no squad';
    const members = ents().get(squad, C.Squad)!.members;
    return command({ type: 'SetSquadMembers', squadId: squad, members: members.includes(id) ? members.filter((m) => m !== id) : [...members.slice(0, 7), id] });
  };
  const total = deeds.reduce((n, [weight]) => n + weight, 0);
  const deed = (): void => { let k = roll(total); for (const [weight, act] of deeds) { if (k < weight) { act(); return; } k -= weight; } };

  // ---------- what must hold ----------
  const died = new Set<EntityId>();
  const met = new Set<EntityId>();
  const lost = new Set<string>();
  const ended = new Set<number>();
  const visits = new Map<EntityId, string>();
  const hear = (game: HeadlessGame): void => { game.world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'CreatureDied') died.add(Number(e['id']));
      if (e.type === 'ArtifactLost') lost.add(String(e['name']));
      if (e.type === 'InspirationLapsed' || e.type === 'ArtifactMade' || (e.type === 'InspirationAnswered' && e['answer'] === 'no')) ended.add(Number(e['inspirationId']));
      if (e.type === 'BeastArrived') visits.set(Number(e['partyId']), String(e['species']));
      if (e.type === 'BeastLeft') { if (!visits.delete(Number(e['partyId']))) fault(`a ${String(e['species'])} left that had not come`); count(`beast.${String(e['outcome'])}`); }
      if (/^(Artifact|Inspiration|Beast|Bearer|Wall|OutdoorWrecked|RaidShutOut|YardLost|Breach|DoorBroken|ThiefEscaped|RaidEnded)/.test(e.type)) count(e.type === 'ArtifactLost' || e.type === 'ArtifactGained' ? `${e.type}.${String(e['how'])}` : e.type);
    }
  }); };
  const known = new Set<EntityId>();
  const listed = new Map<string, boolean>();
  const had = new Set<number>();
  /** Every number of the saved state that was somebody or something and is no more, by where it is written. */
  const walk = (value: unknown, path: string, depth: number): void => {
    if (typeof value === 'number') { if (value > 1000 && known.has(value) && !ents().alive(value) && !HISTORY.test(path)) stale[path] = (stale[path] ?? 0) + 1; return; }
    if (value === null || typeof value !== 'object' || depth > 7 || ArrayBuffer.isView(value)) return;
    if (Array.isArray(value)) { for (const v of value) walk(v, `${path}[]`, depth + 1); return; }
    for (const [key, v] of Object.entries(value)) walk(v, `${path}.${/^\d+$/.test(key) ? '#' : key}`, depth + 1);
  };
  const look = (): void => {
    for (const f of faultsOf(w.game, died, met)) if (!/^(job|building|party|container|dwarf|item\.on-|caravan)/.test(f)) fault(f);
    const held = new Map(items().artifacts().map((r) => [r.name, r.held === true]));
    for (const [n, mine] of listed) if (mine && held.get(n) !== true && !lost.has(n)) fault(`${n} was the hall's and is not, and nothing said so`);
    for (const n of listed.keys()) if (listed.get(n) === true && !held.has(n)) fault(`${n} was the hall's and is on the list no more`);
    listed.clear();
    for (const [n, mine] of held) listed.set(n, mine);
    lost.clear();
    const names = new Map<string, number>();
    for (const n of [...items().artifacts().map((r) => r.name), ...ideas().all.map((i) => i.design.name)]) names.set(n, (names.get(n) ?? 0) + 1);
    for (const [n, k] of names) if (k > 1) fault(`the name ${n} is given twice`);
    for (const id of arts()) {
      const it = ents().get(id, C.Item) as Item;
      const bearer = it.art?.bearerId ?? 0;
      if (bearer !== 0 && it.carriedBy !== bearer) fault(`${it.name} is borne by ${bearer} and in the hands of ${it.carriedBy}`);
      if (bearer !== 0 && !ents().alive(bearer)) fault(`${it.name} is borne by the dead`);
      if (items().artifacts().some((r) => r.itemId === id && r.held === true) && it.carriedBy !== 0 && ents().has(it.carriedBy, C.Hostile) && ents().get(it.carriedBy, C.Hostile) !== undefined) count('artifact_in_foes_hands');
      if (items().tileOf(id) < 0 && it.carriedBy !== 0 && !ents().has(it.carriedBy, C.Away) && (ents().get(it.carriedBy, C.Creature)?.cagedIn ?? 0) === 0) fault(`${it.name} is nowhere, with ${it.carriedBy}`);
    }
    for (const i of ideas().all) {
      had.add(i.id);
      if (!ents().alive(i.dwarfId)) fault(`idea ${i.design.name} is of one who is dead`);
      if (i.state === 'held' && w.tick > (i.holdUntil ?? 0) + TICKS_PER_DAY + 10) fault(`idea ${i.design.name} is held past its time`);
      if (i.state === 'working' && (i.jobBench ?? 0) !== 0 && !ents().alive(i.jobBench!)) fault(`idea ${i.design.name} is worked at a bench that is gone`);
    }
    for (const [party, species] of visits) {
      const P = ents().get(party, C.Party);
      if (P?.beast === undefined) fault(`the ${species} is gone and nothing said so`);
      else if (w.tick > P.beast.stayUntil + 2 * TICKS_PER_DAY) fault(`the ${species} stays past its time (${P.state}${P.beast.under === undefined ? '' : ' under'}, engaged ${String(P.beast.engaged)})`);
      else if (P.state !== 'gone' && !P.members.some((m) => ents().alive(m))) fault(`the ${species} is dead and its visit goes on`);
    }
    for (const id of ents().allIds()) known.add(id);
    for (const type of ents().componentTypes()) if (!/^(Item|Creature|Skills|Attributes|Position|Motion|Mood|Family|Relations|Personality)$/.test(type.name)) for (const id of ents().with(type as never)) if (ents().alive(id)) walk(ents().get(id, type as never), type.name, 0);
    for (const s of world().scheduler.inOrder()) walk(s.serialize(), s.id, 0);
  };
  /** What stands where a sample says a creature is. */
  const ground = (sample: string): string => {
    const m = /at \((\d+),(\d+),(\d+)\)/.exec(sample);
    if (m === null) return '';
    const t = w.index(Number(m[1]), Number(m[2]), Number(m[3]));
    const b = ents().get(w.map.buildingAtTile(t), C.Building);
    return ` [flags ${w.map.flags[t]}, ${b === undefined ? 'no building' : `${w.game.registry.table<{ id: string }>('buildings').byIndex(b.type)?.id} ${b.state}`}, with ${w.readers.entities.at(t).map((id) => ents().kind(id)).join()}]`;
  };
  const watch = (): (() => void) => watchInvariants(w.game, (found) => { for (const f of found) if (!NOT_OURS.test(f.inv)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}${ground(f.samples[0] ?? '')}`); });

  hear(w.game);
  let release = watch();
  let seen = 0;
  for (let day = 0; day < days && faults.length < 30; day += 1) {
    keep();
    for (let k = 2 + roll(4); k > 0; k -= 1) deed();
    w.step(1);
    const save = roundTrip(w.game, { worldMap: h.world }).game;
    if (save.hash() !== w.game.hash()) fault(`the save is not the game: ${stateDiff(w.game, save, 3).map((d) => JSON.stringify(d)).join().slice(0, 400)}`);
    if (day % beside === 0) {
      const n = TICKS_PER_DAY + 7;
      w.step(n);
      save.step(n);
      count('beside');
      if (save.hash() !== w.game.hash()) fault(`the save plays on another way: ${stateDiff(w.game, save, 4).map((d) => JSON.stringify(d)).join().slice(0, 500)}`);
      if (roll(2) === 0) { release(); continueInvariantObservations(w.game, save); w.replaceGame(save); hear(save); release = watch(); }
    } else for (let left = TICKS_PER_DAY / 2 + roll(TICKS_PER_DAY); left > 0; left -= 200) { w.step(Math.min(200, left)); if (roll(12) === 0) { deed(); w.step(1); } }
    look();
    for (const line of h.lines.slice(seen)) if (/[{}]|undefined|NaN/.test(line)) fault(`line "${line}"`);
    seen = h.lines.length;
  }
  release();
  for (const f of checkInvariants(w.game)) if (!NOT_OURS.test(f.inv)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`);
  count('days', days);
  return { faults, counts, stale, story };
}
