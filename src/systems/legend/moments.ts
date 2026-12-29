/**
 * The hall's moments (24 § The hall's moments): what has happened in this hall that a dwarf with a
 * chisel might carve (03 § Engravings). One event makes one moment at the most, kept as its kind, its
 * tick and the few facts its sentence names. Content ids stay ids: the words are the UI's.
 */
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EventType } from '@core/event-types';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, Tick } from '@core/types';
import { MOMENTS_KEPT, MOMENTS_PER_KIND, TALLY_KILLS, TALLY_NAMES } from './constants';

/** What a moment's `what` names, by kind: the content table of its id, `word` for a plain word, or nothing. */
export const MOMENT_WHAT = {
  raid_shut: 'civ', raid_fled: 'civ', raid_wiped: 'civ', raid_looted: 'civ', siege: 'civ', thief: 'item',
  death_by: 'species', death: '', pet_died: 'species', kill: 'species', pet_kill: 'species', pet_stand: 'species', ratter: 'species', tally: '',
  cavern: '', vault: 'word', barrow: '', mere: '', bones: '', star: '', bats: '', fossil: '', vein: 'material', grove: '', grove_dark: '', hart: '',
  feast: '', feast_dry: '', names: '', arrivals: '', caravan: 'civ', caravan_lost: 'civ', thane: '', whim: 'whim', whim_missed: 'whim',
  study: 'building', masterwork: 'item', artifact: 'word', legendary: 'skill', metal: 'material', brew: 'material', meals: '',
  beast: 'species', beast_slain: 'species', pet: 'species', tame: 'species', born: 'species', fish: 'species', hunt: 'species', spit: '',
  fall: '', blast: '', trap: 'species', broke: '', limb: 'word', hearth: '', embers: '', lingerer: '', captain: '', risen: '', harvest: 'plant', year: '',
} as const;

export type MomentKind = keyof typeof MOMENT_WHAT;

export interface HallMoment {
  readonly k: MomentKind;
  readonly t: Tick;
  /** Whose moment it was, by name; absent: nobody's own. */
  readonly who?: string;
  /** How many; absent: not known, or no number. */
  readonly n?: number;
  readonly what?: string;
}

/** The kinds told once in a hall, or once for each `what`: the first of them is the story. */
const ONCE: ReadonlySet<MomentKind> = new Set<MomentKind>([
  'ratter', 'cavern', 'vault', 'mere', 'bones', 'star', 'bats', 'fossil', 'vein', 'grove', 'grove_dark', 'hart', 'caravan', 'study', 'metal', 'brew', 'meals',
  'tame', 'born', 'fish', 'hunt', 'spit', 'trap', 'hearth', 'harvest', 'pet_kill',
]);

export const MOMENT_EVENTS: readonly EventType[] = [
  'RaidEnded', 'ThiefEscaped', 'CreatureDied', 'KillRecorded', 'VerminKilled', 'CavernBreached', 'CavernOpened', 'VaultOpened', 'BarrowOpened',
  'MereKnown', 'RibsEntered', 'CraterEntered', 'RoostFound', 'FossilFound', 'VeinFound', 'GroveSeen', 'GroveDark', 'HartSeen', 'MidwinterFeast', 'NamesRead', 'ImmigrantsArrived',
  'CaravanArrived', 'CaravanLost', 'TitleAssigned', 'WhimJudged', 'StudyCompleted', 'MasterworkCreated', 'ArtifactMade', 'LegendaryReached',
  'ItemCrafted', 'BeastLeft', 'PetAdopted', 'AnimalTamed', 'AnimalBorn', 'FishCaught', 'HuntKill', 'SpatOn', 'Fell', 'Blasted',
  'TrapTriggered', 'SulkHappened', 'LimbLost', 'HearthLit', 'HearthMoved', 'LaidToRest', 'RevenantFell', 'RevenantRose', 'CropHarvested', 'YearPassed',
];

const num = (event: GameEvent, key: string): number => (typeof event[key] === 'number' ? (event[key] as number) : 0);
const str = (event: GameEvent, key: string): string => (typeof event[key] === 'string' ? (event[key] as string) : '');

/** The bodies a trap has closed on: its first is a scene. */
const TRAP_OUTCOMES: readonly string[] = ['hit', 'caged'];
/** How many levels a dwarf falls to be carved for it. */
const FALL_LEVELS = 2;

/** The moment an event makes, or null for one nobody would carve. */
export function momentOf(event: GameEvent, ctx: TickContext, registry: Registry): HallMoment | null {
  const entities = ctx.world.entities;
  const creatures = registry.table<{ id: string }>('creatures');
  const t = ctx.tick;
  const nameOf = (id: EntityId): string | undefined => entities.get(id, C.Creature)?.name;
  const speciesOf = (index: number): string => creatures.byIndex(index)?.id ?? '';
  const speciesOfId = (id: EntityId): string => speciesOf(entities.get(id, C.Creature)?.species ?? -1);
  const of = (k: MomentKind, facts: { who?: string | undefined; n?: number; what?: string } = {}): HallMoment | null => {
    if (facts.who === '' || facts.what === '') return null;
    return { k, t, ...(facts.who === undefined ? {} : { who: facts.who }), ...(facts.n === undefined ? {} : { n: facts.n }), ...(facts.what === undefined ? {} : { what: facts.what }) };
  };
  /** A scene of one of ours: none without the name. */
  const ours = (k: MomentKind, id: EntityId, facts: { n?: number; what?: string } = {}): HallMoment | null => {
    const who = nameOf(id);
    return who === undefined || entities.get(id, C.Creature)?.faction !== 'fortress' ? null : of(k, { who, ...facts });
  };
  // The union is wider than the events of `MOMENT_EVENTS`, which alone come here.
  const type: string = event.type;
  switch (type) {
    case 'RaidEnded': {
      const party = entities.get(num(event, 'partyId'), C.Party);
      if (party === undefined || party.purpose === 'caravan' || party.purpose === 'thief') return null;
      const outcome = str(event, 'outcome');
      // 18 § What an old hall is worth: a captain whose call was answered went home by his word, and nobody ran.
      if (outcome === 'withdrew' && party.aim?.kind === 'call') return null;
      // 18 § Party AI, Who drove them off: a beast that held them alone and died of it is the scene, not they.
      if (event['by'] === 'beast' && event['byFell'] === true) return of('pet_stand', { who: str(event, 'byName') || str(event, 'byWhat'), what: str(event, 'byWhat'), n: party.size });
      const foes = { n: party.size, what: party.civ };
      if (outcome === 'wiped') return of('raid_wiped', foes);
      if (outcome === 'looted') return of('raid_looted', foes);
      if (party.wreck !== undefined && party.breached !== true) return of('raid_shut', foes);
      return of(party.purpose === 'siege' ? 'siege' : 'raid_fled', foes);
    }
    case 'ThiefEscaped': return entities.get(num(event, 'partyId'), C.Party)?.purpose === 'thief' ? of('thief', { what: str(event, 'itemType'), n: Math.max(1, num(event, 'count')) }) : null;
    case 'CreatureDied': {
      if (event['faction'] !== 'fortress') return null;
      const who = str(event, 'name');
      if (num(event, 'species') === creatures.index('dwarf')) {
        const by = typeof event['killerSpecies'] === 'number' && str(event, 'mistake') === '' ? speciesOf(num(event, 'killerSpecies')) : '';
        return by === '' || by === 'dwarf' ? of('death', { who }) : of('death_by', { who, what: by });
      }
      return num(event, 'petOf') !== 0 ? of('pet_died', { who, what: speciesOf(num(event, 'species')) }) : null;
    }
    case 'KillRecorded': {
      if (event['hostile'] !== true || event['hunted'] === true) return null;
      const killer = entities.get(num(event, 'killerId'), C.Creature);
      if (killer?.faction !== 'fortress' || entities.has(num(event, 'killerId'), C.Summoned)) return null;
      const what = speciesOf(num(event, 'victimSpecies'));
      return of(speciesOf(killer.species) === 'dwarf' ? 'kill' : 'pet_kill', { who: killer.name, what });
    }
    case 'VerminKilled': return entities.has(num(event, 'by'), C.Tame) ? of('ratter', { what: str(event, 'species') }) : null;
    case 'CavernBreached': case 'CavernOpened': return event['hole'] === true ? null : of('cavern', { n: num(event, 'cavern') });
    case 'VaultOpened': return of('vault', { what: str(event, 'kind') });
    case 'BarrowOpened': return ours('barrow', num(event, 'byId')) ?? of('barrow');
    case 'MereKnown': return of('mere');
    case 'RibsEntered': return ours('bones', num(event, 'id'));
    case 'CraterEntered': return event['first'] === true ? ours('star', num(event, 'id')) : null;
    case 'RoostFound': return ours('bats', num(event, 'dwarfId'));
    case 'FossilFound': return ours('fossil', num(event, 'dwarfId'));
    case 'GroveSeen': return event['first'] === true ? ours('grove', num(event, 'dwarfId')) : null;
    case 'GroveDark': return of('grove_dark');
    case 'HartSeen': return event['first'] === true ? ours('hart', num(event, 'dwarfId')) : null;
    case 'VeinFound': return ours('vein', num(event, 'finderId'), { what: str(event, 'material') });
    case 'MidwinterFeast': return num(event, 'came') === 0 ? null : of(str(event, 'short') === 'ale' ? 'feast_dry' : 'feast', { n: num(event, 'came') });
    case 'NamesRead': return ours('names', num(event, 'readerId'), { n: num(event, 'count') });
    case 'ImmigrantsArrived': return num(event, 'count') > 0 ? of('arrivals', { n: num(event, 'count') }) : null;
    case 'CaravanArrived': return of('caravan', { what: str(event, 'civ') });
    case 'CaravanLost': return of('caravan_lost', { what: str(event, 'civ') });
    case 'TitleAssigned': return event['title'] === 'thane' ? ours('thane', num(event, 'dwarfId')) : null;
    case 'WhimJudged': return of(event['met'] === true ? 'whim' : 'whim_missed', { what: str(event, 'whimId') });
    case 'StudyCompleted': return str(event, 'workshopType') === '' ? null : ours('study', num(event, 'dwarfId'), { what: str(event, 'workshopType') });
    case 'MasterworkCreated': {
      const item = entities.get(num(event, 'itemId'), C.Item);
      const what = item === undefined ? '' : registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '';
      return what === '' ? null : ours('masterwork', num(event, 'crafterId'), { what });
    }
    case 'ArtifactMade': return ours('artifact', num(event, 'makerId'), { what: str(event, 'name') });
    case 'LegendaryReached': return ours('legendary', num(event, 'id'), { what: str(event, 'skill') });
    case 'ItemCrafted': return craftedFirst(event, ctx, registry, ours);
    case 'BeastLeft': return of(['slain', 'dawn'].includes(str(event, 'outcome')) ? 'beast_slain' : 'beast', { what: str(event, 'species') });
    case 'PetAdopted': return ours('pet', num(event, 'dwarfId'), { what: speciesOfId(num(event, 'animalId')) });
    case 'AnimalTamed': return of('tame', { what: speciesOfId(num(event, 'id')) });
    case 'AnimalBorn': return of('born', { what: str(event, 'species') });
    case 'FishCaught': return ours('fish', num(event, 'fisherId'), { what: str(event, 'species') });
    case 'HuntKill': return ours('hunt', num(event, 'hunterId'), { what: speciesOf(num(event, 'targetSpecies')) });
    case 'SpatOn': return ours('spit', num(event, 'id'));
    case 'Fell': return num(event, 'levels') < FALL_LEVELS || speciesOfId(num(event, 'id')) !== 'dwarf' ? null : ours('fall', num(event, 'id'), { n: num(event, 'levels') });
    case 'Blasted': return ours('blast', num(event, 'byId'), { n: num(event, 'kegs') });
    case 'TrapTriggered': {
      const caught = num(event, 'creatureId');
      return TRAP_OUTCOMES.includes(str(event, 'outcome')) && entities.has(caught, C.Hostile) ? of('trap', { what: speciesOfId(caught) }) : null;
    }
    case 'SulkHappened': return str(event, 'kind') === 'break' ? ours('broke', num(event, 'id')) : null;
    case 'LimbLost': return speciesOfId(num(event, 'id')) === 'dwarf' ? ours('limb', num(event, 'id'), { what: str(event, 'part').replace(/_/g, ' ').replace(/ [lr]$/, '') }) : null;
    case 'HearthLit': return of('hearth');
    case 'HearthMoved': return ours('embers', num(event, 'dwarfId'));
    case 'LaidToRest': return of('lingerer', { who: str(event, 'name') });
    case 'RevenantFell': return of('captain', { who: str(event, 'name') });
    case 'RevenantRose': return of('risen', { who: str(event, 'name') });
    case 'CropHarvested': return of('harvest', { what: str(event, 'species') });
    case 'YearPassed': return num(event, 'year') > 1 ? of('year', { n: num(event, 'year') - 1 }) : null;
    default: return null;
  }
}

/** The first bar, the first barrel and the first fine meals: other work of the benches is not carved. */
function craftedFirst(event: GameEvent, ctx: TickContext, registry: Registry,
  ours: (k: MomentKind, id: EntityId, facts?: { n?: number; what?: string }) => HallMoment | null): HallMoment | null {
  const item = ctx.world.entities.get(num(event, 'itemId'), C.Item);
  const type = item === undefined ? undefined : registry.table<{ id: string; category: string }>('items').byIndex(item.type);
  if (item === undefined || type === undefined) return null;
  const by = num(event, 'crafterId');
  if (type.id === 'fine_meal') return ours('meals', by);
  const kind: MomentKind | null = type.category === 'bar/metal' ? 'metal' : type.id === 'drink' ? 'brew' : null;
  return kind === null ? null : ours(kind, by, { what: registry.table<{ id: string }>('materials').byIndex(item.material)?.id ?? '' });
}

/** Whether a journal has this moment's story already: the same first, or the same kill by the same dwarf. */
function told(list: readonly HallMoment[], m: HallMoment): boolean {
  if (ONCE.has(m.k)) return list.some((x) => x.k === m.k && x.what === m.what && (m.k !== 'cavern' || x.n === m.n) && (m.k !== 'pet_kill' || x.who === m.who));
  if (m.k === 'kill') return list.some((x) => x.k === 'kill' && x.what === m.what && x.who === m.who);
  return false;
}

/**
 * The journal with a moment added: a first told once, `MOMENTS_PER_KIND` of a kind (the oldest goes),
 * `MOMENTS_KEPT` in all (the oldest of the fullest kind goes). The same list when it adds nothing.
 */
export function keepMoment(list: readonly HallMoment[], m: HallMoment): readonly HallMoment[] {
  if (told(list, m)) return list;
  const out = [...list, m];
  const count = (k: MomentKind): number => out.filter((x) => x.k === k).length;
  if (count(m.k) > MOMENTS_PER_KIND) out.splice(out.findIndex((x) => x.k === m.k), 1);
  if (out.length > MOMENTS_KEPT) {
    let fullest = out[0] as HallMoment;
    for (const x of out) if (count(x.k) > count(fullest.k)) fullest = x;
    out.splice(out.findIndex((x) => x.k === fullest.k), 1);
  }
  return out;
}

/** What the legend keeps beside the journal, for {@link allMoments}. */
export interface OlderRecords {
  readonly milestones: readonly { readonly id: string; readonly tick: Tick }[];
  readonly kills: readonly { readonly name: string; readonly count: number; readonly species?: string }[];
  readonly remembered: readonly { readonly name: string; readonly tick: Tick; readonly facts?: { readonly tick: Tick; readonly cause?: string; readonly killerSpecies?: string } }[];
  readonly lingered: readonly { readonly name: string }[];
}

/** The milestones that a hall older than its journal can still tell, as moments. */
const OLD_MILESTONES: Readonly<Record<string, { k: MomentKind; n?: number; what?: string }>> = {
  m_hearth: { k: 'hearth' }, m_cavern1: { k: 'cavern', n: 1 }, m_cavern2: { k: 'cavern', n: 2 }, m_sea: { k: 'cavern', n: 3 },
  m_raid: { k: 'raid_fled', what: 'gloam' }, m_siege: { k: 'siege', what: 'gloam' }, m_metal: { k: 'metal' },
};

/**
 * Every moment the hall can carve: the journal, and what its older records tell that the journal does
 * not hold (a hall played before the journal was kept): milestones, the dead of the coffins and slabs,
 * lingerers; and the few of the longest kill tallies, which are a scene of their own.
 */
export function allMoments(journal: readonly HallMoment[], old: OlderRecords): readonly HallMoment[] {
  const out: HallMoment[] = journal.slice();
  const has = (test: (m: HallMoment) => boolean): boolean => journal.some(test);
  for (const row of old.milestones) {
    const m = OLD_MILESTONES[row.id];
    if (m === undefined || has((x) => x.k === m.k && (m.n === undefined || x.n === m.n))) continue;
    if (m.k === 'raid_fled' && has((x) => x.k.startsWith('raid_'))) continue;
    out.push({ ...m, t: row.tick });
  }
  for (const dead of old.remembered) {
    if (has((x) => (x.k === 'death' || x.k === 'death_by') && x.who === dead.name)) continue;
    const by = dead.facts?.killerSpecies;
    out.push(by === undefined || by === 'dwarf' ? { k: 'death', t: dead.facts?.tick ?? dead.tick, who: dead.name } : { k: 'death_by', t: dead.facts?.tick ?? dead.tick, who: dead.name, what: by });
  }
  for (const gone of old.lingered) if (!has((x) => x.k === 'lingerer' && x.who === gone.name)) out.push({ k: 'lingerer', t: 0, who: gone.name });
  for (const doer of old.kills.filter((k) => k.count >= TALLY_KILLS && (k.species === undefined || k.species === 'dwarf')).slice(0, TALLY_NAMES)) {
    out.push({ k: 'tally', t: 0, who: doer.name, n: doer.count });
  }
  return out;
}
