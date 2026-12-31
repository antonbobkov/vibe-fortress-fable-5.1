/**
 * The words of a raid's coming and going: the threats panel's "Coming" line, the line of a raid's
 * end with its counts, what a thief or a raider escaped with, and the note that the alert can come
 * down (18 § Player-facing behavior, `ui-screens/panels.md` § Threats).
 */

import { dayIndexOf } from '@core/calendar';
import { C, ItemFlag, type BreachPlan, type Party } from '@core/components';
import { TileKind } from '@core/map3d';
import { greatBeastRow } from '@systems/threats/beast-schedule';
import { TUNNEL_CLOSE_TILES } from '@systems/threats/constants';
import { packTicks } from '@systems/threats/powder';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { pickTicksOf } from '@systems/buildings/breaking';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { attacksFromRange } from '@systems/combat/threats';
import { sizeBandOf, type ComingParty, type ThreatsReader } from '@systems/threats';
import type { ItemsReader } from '@systems/items/reader';
import type { MagicReader } from '@systems/magic';
import type { Said } from './announcements';
import { artifactWords, capitalize, isProperName, listText, materialItemName, speciesPlural, withArticle } from './messages';
import { bayDoing } from './bay-lines';
import type { Strings } from './strings';

interface NamedRow {
  readonly id: string;
  readonly name: string;
  readonly plural?: string;
  readonly category?: string;
}

/** How many goods of one name a theft line lists before "and n more". */
const THEFT_GROUPS_LISTED = 3;

/** A civilization by its name without the article, as the panels write it ("Goblins", "Hillfolk"). */
export function civWords(registry: Registry, civ: string): string {
  const name = registry.hasTable('civilizations') ? registry.table<NamedRow>('civilizations').byId(civ)?.name ?? civ : civ;
  return capitalize(name.replace(/^the /, ''));
}

/** Several of a civilization in a sentence: "a horde of goblins"; its name where it has no word for them. */
function civPeople(strings: Strings, registry: Registry, civ: string): string {
  return strings.has(`ui.civ.people.${civ}`) ? strings.get(`ui.civ.people.${civ}`) : civWords(registry, civ);
}

/** A civilization before a noun: "goblin raid"; its name where it has no word for that. */
export function civAdjective(strings: Strings, registry: Registry, civ: string): string {
  return strings.has(`ui.civ.adjective.${civ}`) ? strings.get(`ui.civ.adjective.${civ}`) : civWords(registry, civ);
}

/** "tomorrow", "today", "in 3 days": when a tick comes, counted in days from `now`. */
export function whenWords(strings: Strings, tick: number, now: number): string {
  const days = dayIndexOf(tick) - dayIndexOf(now);
  if (days <= 0) return strings.get('ui.threats.when_today');
  if (days === 1) return strings.get('ui.threats.when_tomorrow');
  return strings.get('ui.threats.when_days', { n: days });
}

/** The first year a goblin raid may come to a region; null for a quiet one, where nobody comes in arms (18 § Schedule; `serene_vale` keeps only its thieves). */
export function firstRaidYear(registry: Registry, peril: number, traits: readonly string[]): number | null {
  if (traits.includes('serene_vale')) return null;
  const rows = registry.derived<readonly { readonly kind: string; readonly peril: number; readonly earliest: { readonly year: number } | null }[]>('threatSchedules');
  return rows.find((r) => r.kind === 'raid' && r.peril === peril)?.earliest?.year ?? null;
}

/**
 * When a warned party comes, as the Coming line says it ("tomorrow", or "today" when fog shortened
 * the lead): the party of the warning's kind, civilization and edge that 18 lists as coming.
 * "tomorrow" when 18 lists none.
 */
export function warningWhen(strings: Strings, readers: ReaderSet, warning: Readonly<Record<string, unknown>>): string {
  const beast = warning['kind'] === 'beast' && readers.has('18') ? readers.of<ThreatsReader>('18').beasts()?.coming ?? null : null;
  if (beast !== null) return whenWords(strings, beast.arrivalTick, readers.calendar.tick);
  const coming = readers.has('18')
    ? readers.of<ThreatsReader>('18').coming().filter((c) => c.kind === warning['kind'] && c.civ === warning['civ'] && c.edge === warning['edge']).pop()
    : undefined;
  return coming === undefined ? strings.get('ui.threats.when_tomorrow') : whenWords(strings, coming.arrivalTick, readers.calendar.tick);
}

/** A warning's size band as a noun: "a few", "a band", "a horde" (18 § Arrival and warning). */
export function sizeWords(strings: Strings, sizeBand: string): string {
  return strings.has(`ui.threats.size.${sizeBand}`) ? strings.get(`ui.threats.size.${sizeBand}`) : sizeBand;
}

/**
 * The threats panel's line for a warned party: "Coming: a horde of goblins from the north, tomorrow.",
 * "Coming: a goblin siege, a horde, from the east, in 2 days." The size is the warning's band, never a count.
 * `cause`: the far place it comes for (18 § The answer).
 */
export function comingText(strings: Strings, registry: Registry, coming: ComingParty, now: number, cause = ''): string {
  const edge = strings.has(`ui.edge.${coming.edge}`) ? strings.get(`ui.edge.${coming.edge}`) : coming.edge;
  const when = whenWords(strings, coming.arrivalTick, now);
  // The Coming line names only what the warning added to its kind: a siege's trollkin go unsaid.
  const comes = withWords(strings, 'coming', bringing(coming));
  if (coming.kind === 'siege') return strings.get('ui.threats.coming_siege', { civ: civAdjective(strings, registry, coming.civ), band: sizeWords(strings, coming.sizeBand), edge, with: comes, when });
  const said = strings.get('ui.threats.coming', { party: strings.get(`ui.threats.band_${coming.sizeBand}`, { civ: civPeople(strings, registry, coming.civ) }), edge, with: comes, when });
  return cause === '' ? said : strings.get('ui.threats.coming_cause', { coming: said, place: cause });
}

/** The roles a warning names: its breakers, then a bone-caller (25 § Hexers). */
export function bringing(warned: { readonly breakers?: readonly string[]; readonly bonecaller?: unknown }): readonly string[] {
  return [...(warned.breakers ?? []), ...(warned.bonecaller === true ? ['bonecaller'] : [])];
}

/**
 * 25 § Hexers, The bone-caller: the Threats panel's lines under a party that has one in view: how many
 * more its rune will raise and how many it has standing, and the bodies it could find.
 */
export function bonecallerLines(strings: Strings, readers: ReaderSet, party: Party): string[] {
  if (!readers.has('25') || !readers.has('13')) return [];
  const magic = readers.of<MagicReader>('25');
  const callers = party.members.filter((m) => onMap(readers, m) && memberShown(readers, m) && readers.entities.get(m, C.Hostile)?.role === 'bonecaller');
  if (callers.length === 0) return [];
  const lines = callers.map((m) => {
    const spell = magic.spellOf(readers.entities.get(m, C.Equipment)?.weapon ?? 0);
    const left = spell === undefined ? 0 : Math.floor((magic.rune(m)?.current ?? 0) / (spell.cost * 1000));
    return strings.get('ui.threats.bonecaller', { left, risen: magic.risenOf(m).length });
  });
  const n = readers.of<ItemsReader>('13').bodiesInTheOpen();
  return [...lines, strings.get(n === 0 ? 'ui.threats.bonecaller_bodies' : 'ui.threats.bonecaller_bodies.burn', { n })];
}

/** An artifact on a creature: its item, "Mirebrow, an iron mace", and every sentence of what it does. */
export interface CarriedArtifact { readonly itemId: EntityId; readonly artifact: string; readonly lines: readonly string[] }

/** 13 § Artifacts: the artifacts a creature has on it, used, spare or looted. */
export function carriedArtifacts(strings: Strings, registry: Registry, readers: ReaderSet, id: EntityId): CarriedArtifact[] {
  if (!readers.has('13')) return [];
  const items = readers.of<ItemsReader>('13');
  const out: CarriedArtifact[] = [];
  for (const { itemId, name } of items.artifactList?.() ?? []) {
    const item = itemId === 0 ? undefined : readers.entities.get(itemId, C.Item);
    const parts = item?.carriedBy === id ? items.artifactParts(itemId) : null;
    if (item === undefined || parts === null) continue;
    const artifact = artifactWords(strings, name, registry.table<NamedRow>('items').byIndex(item.type), registry.table<NamedRow>('materials').byIndex(item.material)?.name ?? '');
    out.push({ itemId, artifact, lines: [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])].map((p) => p.line) });
  }
  return out;
}

/** The names of the artifacts foes have left in the field: on a body nobody has stripped, or on the ground and not taken up since. */
function fieldArtifacts(readers: ReaderSet): string[] {
  if (!readers.has('13')) return [];
  return (readers.of<ItemsReader>('13').artifactList?.() ?? []).filter(({ itemId }) => {
    const item = itemId === 0 ? undefined : readers.entities.get(itemId, C.Item);
    return item !== undefined && (item.flags & ItemFlag.Foreign) !== 0 && (item.carriedBy === 0 || readers.entities.has(item.carriedBy, C.Corpse));
  }).map((r) => r.name);
}

/** 18 § Artifacts in captains' hands: what the captains of a party in view carry, while they are on the map and up. */
export function captainArtifacts(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): CarriedArtifact[] {
  return (party.captainIds ?? []).filter((m) => onMap(readers, m) && memberShown(readers, m)).flatMap((m) => carriedArtifacts(strings, registry, readers, m));
}

/** The Threats panel's words for what a warned party's captain carries, and each sentence of it; null for one that carries nothing. */
export function comingArtifact(strings: Strings, registry: Registry, coming: ComingParty): { readonly text: string; readonly lines: readonly string[] } | null {
  const a = coming.artifact;
  if (a === undefined) return null;
  const artifact = artifactWords(strings, a.name, registry.table<NamedRow>('items').byId(a.itemType), registry.table<NamedRow>('materials').byId(a.material)?.name ?? '');
  // Furniture is carried along, not used.
  const along = registry.table<{ id: string; category: string }>('items').byId(a.itemType)?.category.startsWith('furniture/') === true;
  return { text: strings.get(along ? 'ui.threats.captain_seat_coming' : 'ui.threats.captain_artifact_coming', { artifact }), lines: a.lines };
}

/** 18 § Siege breakers: a warning that names trollkin, as {@link withWords} says it: a siege's, or a party's with a ram. */
export function withRam(warning: Readonly<Record<string, unknown>>): boolean {
  return warning['kind'] === 'siege' || (Array.isArray(warning['breakers']) && warning['breakers'].includes('ram'));
}

/**
 * 18 § Siege breakers: what a warned party brings besides its raiders, as the warning and the
 * Coming line say it: ", with trollkin" for a siege, ", with trollkin and a ram" for a party with a
 * ram, and nothing for a party with neither.
 */
export function withWords(strings: Strings, kind: string, breakers: readonly string[]): string {
  const parts: string[] = [];
  if (withRam({ kind, breakers })) parts.push(strings.get('ui.breaker.trollkin'));
  for (const role of breakers) if (strings.has(`ui.breaker.${role}`)) parts.push(strings.get(`ui.breaker.${role}`));
  if (parts.length === 0) return '';
  const list = parts.length === 1 ? parts[0] as string
    : strings.get('announce.list_and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
  return strings.get('ui.breaker.with', { list });
}

/**
 * 18 § Siege breakers: a face a breaker works, by its side of the hearth and its material: "north
 * door (granite)", "east wall (oak)". The side is the hearth's compass point toward the face (the
 * map's centre with no hearth); `kind` is `door`, `wall`, `hatch` (the picklock's, T-823),
 * `rock` (thin rock a powder charge is packed against, T-826) or `bridge` (a raised drawbridge's
 * span, T-870) or `gate` (a floodgate, § Party AI, Shut in).
 */
export function faceWords(strings: Strings, registry: Registry, readers: ReaderSet, tile: number, kind: string, material: string): string {
  const what = strings.get(kind === 'wall' ? 'ui.breaker.face_wall' : kind === 'hatch' ? 'ui.breaker.face_hatch' : kind === 'rock' ? 'ui.breaker.face_rock' : kind === 'bridge' ? 'ui.breaker.face_bridge' : kind === 'gate' ? 'ui.breaker.face_gate' : 'ui.breaker.face_door', { side: sideWords(strings, readers, tile) });
  const name = registry.hasTable('materials') ? registry.table<NamedRow>('materials').byId(material)?.name : undefined;
  return name === undefined ? what : strings.get('ui.breaker.face_of', { face: what, material: name.toLowerCase() });
}

/**
 * 18 § Siege breakers: the hearth's compass point toward a tile, "north" (the map's centre with no
 * hearth): the side of a face, or of a tunnel (T-824).
 */
export function sideWords(strings: Strings, readers: ReaderSet, tile: number): string {
  const map = readers.map;
  const b = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const hearth = b === null ? 0 : b.hearth();
  const at = hearth === 0 ? undefined : b?.get(hearth)?.footprint[0];
  const h = at === undefined ? { x: Math.floor(map.w / 2), y: Math.floor(map.h / 2) } : map.unpack(at);
  const f = map.unpack(tile);
  const dx = f.x - h.x, dy = f.y - h.y;
  const side = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'n' : 's') : (dx > 0 ? 'e' : 'w');
  return strings.get(`ui.edge.${side}`);
}

/**
 * 18 § Siege breakers, the sapper (T-824): the Threats panel's tunnel line, once the tunnel has been
 * heard: "Tunnel: east, near, heading for the hearth.", "Tunnel: east, close, …" (`TUNNEL_CLOSE_TILES`
 * or fewer tiles left), "Tunnel open: east of the hearth." Null before it is heard.
 */
function tunnelLine(strings: Strings, readers: ReaderSet, plan: BreachPlan): string | null {
  const route = plan.route;
  if (route === undefined || route.length < 2 || plan.heard !== true) return null;
  const side = sideWords(strings, readers, route[Math.min(route.length - 1, Math.max(1, plan.step ?? 1))] as number);
  if (plan.broke === true) return strings.get('ui.threats.tunnel_open', { side });
  let left = 0;
  for (let i = Math.max(1, plan.step ?? 1); i < route.length; i += 1) {
    const a = route[i - 1] as number, t = route[i] as number;
    if (readers.map.kindAt(t) === TileKind.Wall || readers.map.unpack(a).z !== readers.map.unpack(t).z) left += 1;
  }
  return strings.get('ui.threats.tunnel', { side, near: strings.get(left <= TUNNEL_CLOSE_TILES ? 'ui.threats.tunnel_close' : 'ui.threats.tunnel_near') });
}

/**
 * 18 § Player-facing behavior, the end of a raid: the tile inside the hall that a party's tunnel came
 * out on, while neither it nor the tunnel's last tile has been walled up or has a door or a hatch;
 * null for a party that broke no tunnel through.
 */
export function tunnelLeftOpen(readers: ReaderSet, partyId: number): number | null {
  const breach = readers.has('18') ? readers.of<ThreatsReader>('18').party(partyId)?.breach : undefined;
  const b = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  for (const plan of Object.values(breach ?? {})) {
    const ends = plan.broke === true ? (plan.route ?? []).slice(-2) : [];
    if (ends.length > 0 && !ends.some((t) => readers.map.kindAt(t) === TileKind.Wall || (b !== null && b.at(t) !== 0 && b.mechanismState(b.at(t)) !== ''))) return ends[ends.length - 1] as number;
  }
  return null;
}

/**
 * 18 § Siege breakers: the Threats panel's lines for a party's breakers, under its makeup: "Ram at
 * the north door (granite): 40% broken.", "Ram making for the north door (granite).", "Ram
 * dropped."; "Picklock at the north door (oak): 40% picked.", "Picklock out of it: …". One line a
 * role; none for a role with no plan yet.
 */
export function breakerLines(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): string[] {
  return breakerRows(strings, registry, readers, party).map((row) => row.text);
}

/** Whether a breaker of the party has work left: a ram dropped or a picklock gone has a line, and none. */
export function breakersAtWork(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): boolean {
  return breakerRows(strings, registry, readers, party).some((row) => !row.spent);
}

interface BreakerRow { readonly text: string; readonly spent: boolean }

function breakerRows(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): BreakerRow[] {
  const out: BreakerRow[] = [];
  const say = (text: string, spent = false): void => void out.push({ text, spent });
  if (party.state === 'retreat') return out;
  const b = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  for (const role of party.breakers ?? []) {
    const plan = party.breach?.[role];
    if (plan === undefined) continue;
    // T-823: the picklock is out of it once no picklock of the party stands (dead, caged, running);
    // T-824: the sappers so too, before their tunnel is through; T-825: the rockgnaw, and once it
    // has slipped its chain the panel says so.
    if (plan.loose === true) {
      say(strings.get('ui.threats.rockgnaw_loose'), true);
      continue;
    }
    // 18 § Siege breakers, ladders: a line a ladder.
    if (role === 'ladder') {
      out.push(...ladderLines(strings, registry, readers, party));
      continue;
    }
    // T-826: the powder crew's charge.
    if (role === 'powder') {
      const line = powderLine(strings, registry, readers, party, plan);
      if (line !== null) say(line, plan.outcome !== undefined || plan.dropped === true);
      continue;
    }
    const digger = role === 'sapper' || role === 'rockgnaw';
    if (plan.dropped === true || ((role === 'picklock' || (digger && plan.broke !== true)) && !roleStands(readers, party, role))) {
      say(strings.get(`ui.threats.${role}_dropped`), true);
      continue;
    }
    if (plan.kind === 'tunnel' || plan.route !== undefined) {
      const line = tunnelLine(strings, readers, plan);
      if (line !== null) say(line);
      continue;
    }
    const target = plan.targetId === 0 || b === null ? undefined : b.get(plan.targetId);
    if (target === undefined || plan.tile < 0) continue;
    const material = registry.table<{ id: string }>('materials').byIndex(target.material)?.id ?? '';
    const face = faceWords(strings, registry, readers, plan.tile, plan.kind, material);
    const progress = role === 'picklock' ? { done: plan.done ?? 0, need: Math.max(1, pickTicksOf(target, registry)) }
      : b?.breakProgress(plan.targetId) ?? null;
    if (!plan.working && (progress === null || progress.done === 0)) say(strings.get(`ui.threats.${role}_making_for`, { face }));
    else say(strings.get(`ui.threats.${role}_at`, { face, percent: progress === null ? 0 : Math.min(99, Math.floor((progress.done * 100) / progress.need)) }));
  }
  return out;
}

/**
 * 18 § Siege breakers, ladders: the Threats panel's line for each of a party's ladders: "Ladder crew
 * making for the north wall (granite).", "Ladder going up against …", "Ladder up against …!",
 * "Ladder pushed down at …", "Ladder broken.", "Ladder dropped."; none for one with no wall yet.
 */
function ladderLines(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): BreakerRow[] {
  const out: BreakerRow[] = [];
  for (let k = 0; ; k += 1) {
    const plan = party.breach?.[k === 0 ? 'ladder' : `ladder:${k}`];
    if (plan === undefined) return out;
    if (plan.ladder === 'broken' || plan.ladder === 'dropped') {
      out.push({ text: strings.get(`ui.threats.ladder_${plan.ladder}`), spent: true });
      continue;
    }
    if (plan.tile < 0) continue;
    const material = plan.material === undefined ? '' : registry.table<{ id: string }>('materials').byIndex(plan.material)?.id ?? '';
    const face = faceWords(strings, registry, readers, plan.tile, 'wall', material);
    const key = plan.ladder === 'up' ? 'ladder_up' : plan.ladder === 'down' ? 'ladder_down' : plan.working ? 'ladder_raising' : 'ladder_making_for';
    out.push({ text: strings.get(`ui.threats.${key}`, { face }), spent: false });
  }
}

/**
 * 18 § Siege breakers, the powder crew (T-826): the Threats panel's line for its charge: "Powder crew
 * making for the north door (iron).", "Charge at the north door (iron): 40% packed.", "The fuse is lit
 * at the north door (iron)!", and after it, the blast (a drawbridge brought down), an early blast or a drowned charge; "Powder
 * crew out of it: caged, fallen or fled." once its keg is down. Null before it has a face.
 */
function powderLine(strings: Strings, registry: Registry, readers: ReaderSet, party: Party, plan: BreachPlan): string | null {
  if (plan.outcome !== undefined) {
    const material = plan.material === undefined ? '' : registry.table<{ id: string }>('materials').byIndex(plan.material)?.id ?? '';
    // A drawbridge is brought down, not blown open: whether the way is open is the channel's (T-870).
    const key = plan.outcome === 'blown' && plan.kind === 'bridge' ? 'ui.threats.powder_blown_bridge' : `ui.threats.powder_${plan.outcome}`;
    return strings.get(key, { face: plan.tile < 0 ? '' : faceWords(strings, registry, readers, plan.tile, plan.kind, material) });
  }
  if (plan.dropped === true) return strings.get('ui.threats.powder_dropped');
  if (plan.tile < 0) return null;
  const material = plan.material === undefined ? '' : registry.table<{ id: string }>('materials').byIndex(plan.material)?.id ?? '';
  const face = faceWords(strings, registry, readers, plan.tile, plan.kind, material);
  if (plan.litAt !== undefined) return strings.get('ui.threats.powder_lit', { face });
  if (!roleStands(readers, party, 'blaster') && !roleStands(readers, party, 'porter')) return strings.get('ui.threats.powder_dropped');
  const need = packTicks(plan.kegs ?? 1);
  const done = plan.done ?? 0;
  if (done === 0) return strings.get('ui.threats.powder_making_for', { face });
  return strings.get('ui.threats.powder_at', { face, percent: Math.min(99, Math.floor((done * 100) / need)) });
}

/** A member of the role (a picklock, a sapper) is alive, awake, out of a cage and not running (18 § Siege breakers, T-823). */
function roleStands(readers: ReaderSet, party: Party, role: string): boolean {
  return party.members.some((m) => {
    const h = readers.entities.get(m, C.Hostile);
    if (h?.role !== role || h.nerveLost === true || h.behaviorState === 'flee' || !readers.entities.alive(m)) return false;
    return (readers.entities.get(m, C.Creature)?.cagedIn ?? 0) === 0 && readers.entities.get(m, C.Body)?.conscious !== false;
  });
}

/**
 * A party by its purpose in a line: "goblin raid", "goblin siege", "bandit raid", "ambush", "thief", "restless
 * dead"; a party of one kind of the dead who rise by its kind, "drowned dead", where the readers are given.
 */
export function partyWords(strings: Strings, registry: Registry, party: Party, readers?: ReaderSet): string {
  const kind = readers === undefined ? undefined : deadKind(readers, party);
  if (kind !== undefined) return speciesPlural(registry.table<NamedRow>('creatures').byIndex(kind));
  if (party.purpose === 'beast') return beastPartyName(registry, party);
  const key = `announce.party.${party.purpose}`;
  return strings.get(strings.has(key) ? key : 'announce.party.raid', { civ: civAdjective(strings, registry, party.civ) });
}

/** 18 § Great beasts: a beast's party of one is the beast, "hill giant". */
function beastPartyName(registry: Registry, party: Party): string {
  const species = party.beast?.species ?? '';
  return registry.table<NamedRow>('creatures').byId(species)?.name ?? species;
}

/** The species of a party of the dead who rise (18 § Party composition), when its members on the map are of one. */
function deadKind(readers: ReaderSet, party: Party): number | undefined {
  if (party.purpose !== 'restless') return undefined;
  const kinds = new Set(party.members.filter((m) => onMap(readers, m)).map((m) => readers.entities.get(m, C.Creature)?.species));
  return kinds.size === 1 ? [...kinds][0] : undefined;
}

/** A member still on the map: alive and not caught in a cage (18 § Party AI). */
function onMap(readers: ReaderSet, m: number): boolean {
  return readers.entities.alive(m) && (readers.entities.get(m, C.Creature)?.cagedIn ?? 0) === 0;
}

/**
 * What a party is doing, in words: approach "coming", engage "attacking", loiter "waiting" ("shooting" while
 * a member shoots from where it waits, `partyShooting`, or
 * "waiting with loot" while a member on the map holds some of its loot), retreat "leaving". A state with no
 * word reads as itself.
 */
export function partyDoingWords(strings: Strings, readers: ReaderSet, party: Party, registry: Registry): string {
  // 18 § Party AI: those who lie senseless do nothing, whatever the party is about.
  const shown = party.members.filter((m) => onMap(readers, m) && memberShown(readers, m));
  if (party.purpose !== 'beast' && shown.length > 0 && shown.every((m) => readers.entities.get(m, C.Body)?.conscious === false)) {
    return strings.get(shown.filter((m) => frozenDown(readers, m)).length * 2 > shown.length ? 'ui.threats.doing.frozen' : 'ui.threats.doing.down');
  }
  // 18 § Great beasts: a beast is told by what it does, "eating", "asleep".
  const beast = party.purpose === 'beast' ? readers.entities.get(party.leaderId, C.Hostile) : undefined;
  if (beast !== undefined && party.state !== 'retreat') {
    const own = `ui.threats.doing.beast.${beast.behaviorState}`;
    if (strings.has(own)) return strings.get(own);
  }
  // 18 § Party AI, Shut in: at bay, breaking out, or going by our word.
  const bay = bayDoing(strings, party);
  if (bay !== null) return bay;
  if (party.state === 'loiter' && partyShooting(readers, registry, party)) return strings.get('ui.threats.doing.shooting');
  if (party.state === 'loiter') {
    const holding = party.loot.some((id) => {
      const carrier = readers.entities.get(id, C.Item)?.carriedBy ?? party.animalCarriers?.[id] ?? 0;
      return carrier !== 0 && party.members.includes(carrier) && onMap(readers, carrier);
    });
    if (holding) return strings.get('ui.threats.doing.looting');
  }
  const key = `ui.threats.doing.${party.state}`;
  return strings.has(key) ? strings.get(key) : party.state;
}

/**
 * A waiting party is shooting when a member the map shows, still on it, attacks from range (a launcher
 * in hand or a natural ranged attack) and holds a target (16's `targetOf`): a band at a locked door
 * shooting through the slits into the hall.
 */
export function partyShooting(readers: ReaderSet, registry: Registry, party: Party): boolean {
  if (!readers.has('16')) return false;
  const combat = readers.of<CombatReader>('16');
  return party.members.some((m) => onMap(readers, m) && memberShown(readers, m) && combat.targetOf(m) !== 0 &&
    attacksFromRange(readers.entities, registry, m));
}

/** A member the map shows: not stealthed, or spotted (18 § Stealth). One it hides is never counted. */
export function memberShown(readers: ReaderSet, m: number): boolean {
  const h = readers.entities.get(m, C.Hostile);
  return h?.stealthed !== true || h.spotted === true;
}

/**
 * The threats panel's line for a party in view, named as the log names it, with the members still
 * on the map ("7 of 10" when some are dead, fled or caged) and what it is doing: "Active: goblin
 * raid, 7 of 10, attacking", "Active: bandit raid, 4, waiting with loot". A member the map hides is left out
 * of both numbers, as in Look's `Party` row: a thief pair with one spotted reads "thief, 1, coming".
 */
export function partyActiveText(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): string {
  if (party.purpose === 'beast') return strings.get('ui.threats.active_beast', { party: partyWords(strings, registry, party), doing: partyDoingWords(strings, readers, party, registry) });
  const count = partyCountWords(strings, readers, party, (m) => memberShown(readers, m));
  return strings.get('ui.threats.active_party', { party: partyWords(strings, registry, party, readers), count, doing: partyDoingWords(strings, readers, party, registry) });
}

/**
 * What a party in view is made of, by species, counted: "6 warriors, 3 archers, 2 trollkin, a
 * captain, a hexer" (the species' names less the party's civilization, which the Active line
 * names). Only the members the Active line counts are in it: on the map and shown. The kinds come
 * most first, and kinds of as many in the creature table's order. '' when none is left.
 */
export function partyMakeupText(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): string {
  // A party named by its one kind has nothing more to say of it.
  if (party.purpose === 'beast' || deadKind(readers, party) !== undefined) return '';
  const creatures = registry.table<NamedRow>('creatures');
  const kinds = new Map<number, number>();
  for (const m of party.members) {
    if (!memberShown(readers, m) || !onMap(readers, m)) continue;
    const species = readers.entities.get(m, C.Creature)?.species;
    if (species !== undefined) kinds.set(species, (kinds.get(species) ?? 0) + 1);
  }
  const prefix = `${civAdjective(strings, registry, party.civ).toLowerCase()} `;
  const bare = (name: string): string => (name.toLowerCase().startsWith(prefix) && name.length > prefix.length ? name.slice(prefix.length) : name);
  return [...kinds]
    .sort(([a, na], [b, nb]) => nb - na || a - b)
    .map(([species, n]) => {
      const row = creatures.byIndex(species);
      return n === 1 ? withArticle(strings, bare(row?.name ?? strings.get('ui.creature.unknown'))) : `${n} ${bare(speciesPlural(row))}`;
    })
    .join(', ');
}

/**
 * How many of a party's members are still on the map: "10", or "7 of 10" when some are dead, fled
 * or caged, or its size in words ("a horde") while it is still walking in. Only the members `counted` keeps are counted (Look leaves out those the map hides).
 */
export function partyCountWords(strings: Strings, readers: ReaderSet, party: Party, counted: (m: number) => boolean = () => true): string {
  // 18 § Arrival and warning: while some have still to step onto the map, the whole party by its band.
  const partyId = readers.entities.get(party.leaderId, C.Hostile)?.partyId ?? 0;
  const toCome = ARRIVED_KINDS.includes(party.purpose) && readers.has('18') ? readers.of<ThreatsReader>('18').stillToCome(partyId) : 0;
  if (toCome > 0) return sizeWords(strings, sizeBandOf(party.members.length + toCome));
  const members = party.members.filter(counted);
  const total = members.length;
  const here = members.filter((m) => onMap(readers, m)).length;
  return here === total ? String(total) : strings.get('ui.threats.party_of', { n: here, total });
}

/**
 * 24 § Graphical interface › The alert moment: the raiders the map shows, the members of an active
 * raid, siege, bandits' or ambush party ({@link RAIDER_PURPOSES}) that are
 * on the map, alive and out of a cage, and shown (a stealthed member not yet spotted is not).
 */
export function raidersShown(readers: ReaderSet): EntityId[] {
  if (!readers.has('18')) return [];
  const threats = readers.of<ThreatsReader>('18');
  const out: EntityId[] = [];
  for (const id of threats.activeParties()) {
    const party = threats.party(id);
    if (party === undefined || party.state === 'gone' || !RAIDER_PURPOSES.has(party.purpose)) continue;
    for (const m of party.members) if (onMap(readers, m) && memberShown(readers, m) && readers.entities.has(m, C.Position)) out.push(m);
  }
  return out;
}

/** Whether a raid is on the map: a raider of {@link raidersShown}. The map view's edges are red while one is, or while the hearth alert stands. */
export function raidOnMap(readers: ReaderSet): boolean {
  return raidersShown(readers).length > 0;
}

/**
 * Where a party is now, for a click that centres on it: its leader's tile, else its first member's
 * still on the map, of those the map shows (the Threats panel's Active line, the banner's Go there);
 * null with none.
 */
export function partyLeadTile(readers: ReaderSet, party: Party): TileIndex | null {
  for (const m of [party.leaderId, ...party.members]) {
    if (m === 0 || !readers.entities.alive(m) || !memberShown(readers, m)) continue;
    const p = readers.entities.get(m, C.Position);
    if (p !== undefined) return readers.map.index(p.x, p.y, p.z);
  }
  return null;
}

/**
 * The raid banner's line under the arrival's words: the party, how many of it are on the map and
 * what it is doing, then what it is made of and its morale while it has not broken: "Bandit raid:
 * 2, attacking · 2 bandits · morale shaken".
 */
export function bannerPartyText(strings: Strings, registry: Registry, readers: ReaderSet, party: Party, morale: string): string {
  if (party.purpose === 'beast') return strings.get('ui.banner.beast', { party: capitalize(partyWords(strings, registry, party)), doing: partyDoingWords(strings, readers, party, registry) });
  const count = partyCountWords(strings, readers, party, (m) => memberShown(readers, m));
  let text = strings.get('ui.banner.party', { party: capitalize(partyWords(strings, registry, party)), count, doing: partyDoingWords(strings, readers, party, registry) });
  const makeup = partyMakeupText(strings, registry, readers, party);
  if (makeup !== '') text += strings.get('ui.banner.makeup', { makeup });
  if (morale !== '' && party.state !== 'retreat') text += strings.get('ui.banner.morale', { word: morale });
  return text;
}

/** "14 goods", "a stolen item". */
export function goodsWords(strings: Strings, n: number): string {
  return n === 1 ? strings.get('announce.goods_one') : strings.get('announce.goods', { n });
}

/** Whether it is the cold that has laid a raider low: more than half of its pain is frostbite's (17 § Wound creation, Heat and cold). */
function frozenDown(readers: ReaderSet, m: EntityId): boolean {
  const wounds = readers.entities.get(m, C.Body)?.parts.flatMap((part) => part.wounds) ?? [];
  const pain = (type?: string): number => wounds.reduce((sum, w) => sum + (type === undefined || w.type === type ? w.pain : 0), 0);
  return pain('frost') * 2 > pain();
}

/**
 * `RaidEnded` by its outcome, with the party's counts: "The goblin raid is over: 6 raiders fled
 * with 14 goods, 3 fell.", "The goblin raid was driven off: 4 raiders fled, 5 fell, 1 caught.",
 * "The goblin siege was destroyed: all 22 fell.", "The bandit raid has withdrawn: 5 raiders left
 * empty-handed." A thief's end says only that it went with nothing (its theft has its own line);
 * the restless dead go back to their rest. Null when the party is gone from the readers, which
 * keeps the plain line. The words come with their string key (T-725).
 */
export function raidEndedText(strings: Strings, registry: Registry, readers: ReaderSet, partyId: number, outcome: string): Said | null {
  if (!readers.has('18')) return null;
  const party = readers.of<ThreatsReader>('18').party(partyId);
  if (party === undefined) return null;
  const said = (key: string, params: Readonly<Record<string, string | number>> = {}): Said => ({ key, text: strings.get(key, params) });
  // One its party left lying senseless has neither fled nor fallen (18 § Party AI, Left behind).
  const left = party.members.filter((m) => readers.entities.alive(m) && (readers.entities.get(m, C.Creature)?.cagedIn ?? 0) === 0 && readers.entities.get(m, C.Hostile)?.leftBehind !== undefined);
  const down = left.length;
  const frozen = left.filter((m) => frozenDown(readers, m)).length;
  if (party.purpose === 'thief') return outcome === 'looted' ? null : said(down > 0 ? 'announce.raid_ended.thief_down' : 'announce.raid_ended.thief');
  const total = party.members.length;
  const gone = Math.min(total, party.despawnedCount ?? 0);
  // Those who laid all down and went by the hall's word have not fled (18 § Party AI, Shut in).
  const byWord = Math.min(gone, party.shutIn?.home ?? 0);
  const fled = gone - byWord;
  // A member in a cage when its party ended (18 § Party AI) is caught, not fled or fallen.
  const caught = party.members.filter((m) => readers.entities.alive(m) && (readers.entities.get(m, C.Creature)?.cagedIn ?? 0) !== 0).length;
  const fell = Math.max(0, total - gone - caught - down);
  const goods = party.escapedLootCount ?? 0;
  const raiders = (n: number): string => strings.get(n === 1 ? 'announce.raid_ended.raider' : 'announce.raid_ended.raiders', { n });
  const parts: string[] = [];
  if (fled > 0) {
    if (goods > 0) parts.push(strings.get('announce.raid_ended.fled_with', { who: raiders(fled), goods: goodsWords(strings, goods) }));
    else if (outcome === 'withdrew') parts.push(strings.get('announce.raid_ended.left', { who: raiders(fled) }));
    else parts.push(strings.get('announce.raid_ended.fled', { who: raiders(fled) }));
  }
  if (byWord > 0) parts.push(strings.get(parts.length === 0 ? 'announce.raid_ended.by_word_first' : 'announce.raid_ended.by_word', { n: byWord, who: raiders(byWord) }));
  if (fell > 0) {
    if (fell === total && total > 1) parts.push(strings.get('announce.raid_ended.all_fell', { n: fell }));
    else parts.push(strings.get(parts.length === 0 ? 'announce.raid_ended.fell_first' : 'announce.raid_ended.fell', { n: fell, who: raiders(fell) }));
  }
  if (caught > 0) parts.push(strings.get(parts.length === 0 ? 'announce.raid_ended.caught_first' : 'announce.raid_ended.caught', { n: caught, who: raiders(caught) }));
  if (frozen > 0) parts.push(strings.get(parts.length === 0 ? 'announce.raid_ended.frozen_first' : 'announce.raid_ended.frozen', { n: frozen, who: raiders(frozen) }));
  if (down > frozen) parts.push(strings.get(parts.length === 0 ? 'announce.raid_ended.down_first' : 'announce.raid_ended.down', { n: down - frozen, who: raiders(down - frozen) }));
  const key = `announce.raid_ended.${outcome}`;
  if (parts.length === 0 || !strings.has(key)) return null;
  return said(key, { party: partyWords(strings, registry, party), counts: parts.join(', ') });
}

/**
 * The purposes of a party that is a raid at the fortress (24 § Graphical interface › The alert
 * moment): its members are raiders, ringed and tagged on the map, and the map's edges are red while
 * one is there. The creatures layer keeps the same list (`render/` does not read `ui/`).
 */
export const RAIDER_PURPOSES: ReadonlySet<string> = new Set(['raid', 'siege', 'bandits', 'ambush']);

/** The kinds of `RaidArrived` that are announced (a thief comes unseen), and `AmbushSprung`: a raid at the fortress. */
const ARRIVED_KINDS: readonly unknown[] = ['raid', 'siege', 'bandits'];

/** Whether an event is a raid's danger line: `RaidArrived` of a raid, a siege or bandits, or `AmbushSprung`; a great beast's `BeastArrived` is one like them. */
export function raidArrival(event: Readonly<Record<string, unknown>>): boolean {
  return event['type'] === 'AmbushSprung' || event['type'] === 'BeastArrived' || (event['type'] === 'RaidArrived' && ARRIVED_KINDS.includes(event['kind']));
}

/**
 * 18 § Registrations: what a raid's or an ambush's danger line adds while the alert is Calm, with
 * the player's keys: "The alert is Calm: [m] [3] sends the civilians to shelter.", and, while no
 * squad with members is Active, "…; Active [v] fetches the squads from their beds …", or with no such squad at all
 * "…; [m] [+] makes a squad."; with every soldier away on a raid of ours, "No soldier is at home.". Null under Watch or Hearth, when every squad stands to already.
 */
export function calmTail(strings: Strings, readers: ReaderSet): string | null {
  if (!readers.has('16')) return null;
  const combat = readers.of<CombatReader>('16');
  if (combat.alert() !== 'calm') return null;
  const squads = combat.squads().filter((squad) => squad.members.length > 0);
  // 27 § Being away: a squad on a raid of ours is woken by nothing.
  const away = new Set(readers.has('10') ? readers.of<DwarvesReader>('10').away?.() ?? [] : []);
  const manned = squads.filter((squad) => squad.members.some((id) => !away.has(id)));
  const key = squads.length === 0 ? 'announce.raid_calm_tail.no_squad'
    : manned.length === 0 ? 'announce.raid_calm_tail.away'
    : manned.some((squad) => squad.mode === 'active') ? 'announce.raid_calm_tail' : 'announce.raid_calm_tail.squads';
  return strings.get(key);
}

/**
 * 16 § Combat log, Help for a lone fight (T-1872): under a Calm alert, with a dwarf among `ours` and no soldier, and nobody
 * on the way or sent at one of `foes`, how to send a squad: a kill order puts it on duty wherever it stands. By what the
 * squads at home are at: their drill, nothing, or a duty too far off; with every one on Hold, which goes to no kill, that it
 * must be let go first. '' with a soldier in it, and in a hall with no squad at home.
 */
export function helpTail(strings: Strings, readers: ReaderSet, ours: readonly EntityId[], foes: readonly EntityId[]): string {
  if (!readers.has('16')) return '';
  const combat = readers.of<CombatReader>('16');
  const { entities } = readers;
  if (combat.alert() !== 'calm' || !ours.some((id) => entities.has(id, C.Labors)) || ours.some((id) => entities.has(id, C.Soldier))) return '';
  const away = new Set(readers.has('10') ? readers.of<DwarvesReader>('10').away?.() ?? [] : []);
  const manned = combat.squads().filter((squad) => squad.members.some((id) => !away.has(id)));
  if (manned.length === 0) return '';
  const coming = (id: EntityId): boolean => foes.includes(combat.targetOf(id)) || ours.includes(combat.aidOf(id)?.who ?? 0);
  if (manned.some((squad) => squad.members.some(coming) || squad.orders.some((o) => o.kind === 'kill' && foes.includes(o.targetId)))) return '';
  const free = manned.filter((squad) => squad.stance !== 'hold');
  const mode = free.length === 0 ? 'hold' : free.some((squad) => squad.mode === 'train') ? 'train' : manned.every((squad) => squad.mode === 'off') ? 'off' : 'far';
  return strings.get(`announce.engagement.help.${mode}`);
}

/**
 * 18 § Registrations: what the arrival of a great beast adds. No squad goes to one that nobody has struck but on a
 * kill order, Active or not, so the raid's advice is none here. One that lets everyone be says so, the black hound in
 * words of its own for the dwarf it wants (`name`); one that minds its ground says that, and under a Calm alert how the
 * civilians are kept off it. Null for any other event.
 */
export function beastTail(strings: Strings, registry: Registry, readers: ReaderSet, event: Readonly<Record<string, unknown>>, name = ''): string | null {
  if (event['type'] !== 'BeastArrived') return null;
  const id = String(event['species']);
  const row = greatBeastRow(registry, id);
  if (row === undefined) return null;
  if (!beastMinds(registry, id)) {
    const own = `announce.beast.${id}.lets_be`;
    return strings.get(strings.has(own) ? own : 'announce.beast.lets_be', { days: row.stayDays, name });
  }
  const said = strings.get('announce.beast.keeps_off', { stay: strings.get(row.manner?.includes('nights') === true ? 'ui.beast.nights' : 'ui.beast.days', { n: row.stayDays }) });
  return readers.has('16') && readers.of<CombatReader>('16').alert() === 'calm' ? `${said} ${strings.get('announce.raid_calm_tail')}` : said;
}

/** Whether a great beast goes for whoever comes near it, struck or not: its temper is not neutral (18 § Great beasts). */
export function beastMinds(registry: Registry, id: string): boolean {
  const species = greatBeastRow(registry, id)?.species ?? '';
  return (registry.table<{ id: string; temper: string }>('creatures').byId(species)?.temper ?? 'neutral') !== 'neutral';
}

/**
 * Whether a raid's end leaves the alert up with nothing to raise it for: the alert is Watchful or
 * Hearth, the party that ended was no thief's, and no other threat party but a thief is still on
 * the map.
 */
export function raidGone(readers: ReaderSet, partyId: number): boolean {
  if (!readers.has('18') || !readers.has('16')) return false;
  if (readers.of<CombatReader>('16').alert() === 'calm') return false;
  const threats = readers.of<ThreatsReader>('18');
  const ended = threats.party(partyId);
  if (ended !== undefined && (ended.purpose === 'thief' || ended.purpose === 'caravan')) return false;
  return nobodyRaids(readers, partyId);
}

/** Whether no threat party but a thief's is on the map, `partyId` aside. */
export function nobodyRaids(readers: ReaderSet, partyId = 0): boolean {
  const threats = readers.of<ThreatsReader>('18');
  return (threats.activeParties?.() ?? []).every((id) => {
    if (id === partyId) return true;
    const p = threats.party(id);
    return p === undefined || p.state === 'gone' || p.purpose === 'thief' || p.purpose === 'caravan';
  });
}

/**
 * 18 § Player-facing behavior, "The alert can come down": the line said when the raids on the map are
 * gone. With a warned party still to come (`threats.coming()`, the soonest), it says what comes and to
 * keep the alert: "The goblin raid is gone, but a band of goblins comes from the south, tomorrow: keep the
 * alert."; with none, "The goblin raid is gone: [m] [1] lowers the alert.". While the alert is Hearth it also
 * names the artifacts the raid left in the field, which wait for that. The key is the string's.
 */
export function raidGoneLine(strings: Strings, registry: Registry, readers: ReaderSet, partyId: number): { text: string; key: string } {
  const party = readers.has('18') ? readers.of<ThreatsReader>('18').party(partyId) : undefined;
  // 27 § The word: a line that says raid says whose it is.
  const gone = party === undefined ? strings.get('announce.party.raid', { civ: civAdjective(strings, registry, 'gloam') }) : partyWords(strings, registry, party, readers);
  const coming = readers.has('18') ? readers.of<ThreatsReader>('18').coming()[0] : undefined;
  if (coming === undefined) {
    const left = readers.of<CombatReader>('16').alert() === 'hearth' ? fieldArtifacts(readers) : [];
    const key = left.length === 0 ? 'announce.raid_gone' : 'announce.raid_gone_left';
    return { text: strings.get(key, { gone, list: listText(strings, left, 'and') }), key };
  }
  const edge = strings.has(`ui.edge.${coming.edge}`) ? strings.get(`ui.edge.${coming.edge}`) : coming.edge;
  const when = whenWords(strings, coming.arrivalTick, readers.calendar.tick);
  const comes = withWords(strings, 'coming', bringing(coming));
  if (coming.kind === 'siege') {
    const key = 'announce.raid_gone_coming_siege';
    return { text: strings.get(key, { gone, civ: civAdjective(strings, registry, coming.civ), band: sizeWords(strings, coming.sizeBand), edge, with: comes, when }), key };
  }
  const key = 'announce.raid_gone_coming';
  return { text: strings.get(key, { gone, party: strings.get(`ui.threats.band_${coming.sizeBand}`, { civ: civPeople(strings, registry, coming.civ) }), edge, with: comes, when }), key };
}

/** One stolen thing as `ThiefEscaped` names it: its name, singular, and how many. */
export interface Stolen {
  readonly name: string;
  readonly plural: string;
  readonly n: number;
  /** A name that takes no article of its own: "the body of Dagny Copperspark". */
  readonly whole?: boolean;
}

/** What one `ThiefEscaped` took, from the event's content ids (the item is gone when the line is made). */
export function stolenOf(strings: Strings, registry: Registry, fields: Readonly<Record<string, unknown>>): Stolen | null {
  const species = fields['species'];
  if (typeof fields['animalId'] === 'number' && typeof species === 'string' && species !== '') {
    const name = registry.table<NamedRow>('creatures').byId(species)?.name ?? species.replace(/_/g, ' ');
    return { name, plural: name, n: 1 };
  }
  const whose = fields['whose'];
  if (typeof whose === 'string' && whose !== '') {
    // As `corpseName`: a proper name is whose body it is; a kind is what it was.
    if (isProperName(registry, whose)) {
      const name = strings.get('announce.theft.body', { whose });
      return { name, plural: name, n: 1, whole: true };
    }
    const name = strings.get('ui.item.corpse', { whose });
    return { name, plural: `${name}s`, n: 1 };
  }
  const type = fields['itemType'];
  if (typeof type !== 'string' || type === '') return null;
  const row = registry.table<NamedRow>('items').byId(type) ?? { id: type, name: type.replace(/_/g, ' ') };
  const materialId = fields['material'];
  const material = typeof materialId === 'string' && materialId !== '' ? registry.table<NamedRow>('materials').byId(materialId)?.name ?? '' : '';
  const n = typeof fields['count'] === 'number' && fields['count'] > 0 ? fields['count'] : 1;
  // A dish by its own name, a rotten one too (T-1677).
  const dish = fields['dish'];
  if (typeof dish === 'string' && dish !== '') return { name: dish, plural: dish, n };
  const name = materialItemName(material, row, 1);
  const plural = materialItemName(material, row, 2);
  // "bones", "iron boots", "charcoal": what has no singular of its own takes no article.
  return { name, plural, n, ...(name === plural ? { whole: true } : {}) };
}

/**
 * The goods of a theft line: one kind by itself ("an iron short sword", "6 iron bars"); more,
 * counted and listed by kind in the order they went, up to {@link THEFT_GROUPS_LISTED} ("14 goods:
 * iron bars ×6, oak logs ×7 and an iron short sword", "… and 2 more kinds").
 */
export function stolenGoodsText(strings: Strings, stolen: readonly Stolen[]): string {
  const groups: Stolen[] = [];
  for (const s of stolen) {
    const at = groups.findIndex((g) => g.name === s.name);
    if (at < 0) groups.push({ ...s });
    else groups[at] = { ...groups[at] as Stolen, n: (groups[at] as Stolen).n + s.n };
  }
  const one = (g: Stolen): string => g.whole === true ? g.name : withArticle(strings, g.name);
  const total = groups.reduce((sum, g) => sum + g.n, 0);
  const only = groups.length === 1 ? groups[0] : undefined;
  if (only !== undefined) return only.n === 1 ? one(only) : `${only.n} ${only.plural}`;
  const word = (g: Stolen): string => g.n === 1 ? one(g) : strings.get('announce.theft.many_of', { n: g.n, name: g.plural });
  const shown = groups.slice(0, THEFT_GROUPS_LISTED).map(word);
  const rest = groups.length - shown.length;
  const list = rest > 0
    ? strings.get('announce.list_and', { list: shown.join(', '), last: strings.get('announce.theft.more_kinds', { n: rest }) })
    : strings.get('announce.list_and', { list: shown.slice(0, -1).join(', '), last: shown[shown.length - 1] as string });
  return strings.get('announce.theft.goods', { n: total, list });
}

/** Who escaped, by the party's purpose: a thief, bandits, or raiders (a raid, a siege, an ambush). */
export function theftKey(readers: ReaderSet, partyId: unknown): string {
  const purpose = typeof partyId === 'number' && readers.has('18') ? readers.of<ThreatsReader>('18').party(partyId)?.purpose : undefined;
  if (purpose === undefined || purpose === 'thief') return 'announce.thief_escaped';
  return purpose === 'bandits' ? 'announce.thief_escaped.bandits' : 'announce.thief_escaped.raiders';
}
