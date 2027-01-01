/**
 * Threats panel: active threats, schedule preview, caverns, and the Deep gauge (`ui-screens/panels.md` § Threats).
 * Spec: 18 § Player-facing behavior, § Renown, § Schedule, § The Deep.
 */

import type { Rect } from '@render/cellbuffer';
import { C, type Party } from '@core/components';
import type { AnimalsReader } from '@systems/animals';
import { NEAR_DWARF_RADIUS } from '@systems/animals/constants';
import type { SchedulePreview, ThreatsReader } from '@systems/threats';
import { BANDIT_REPUTATION_LIMIT } from '@systems/threats/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { TradeReader } from '@systems/trade';
import type { TerrainReader, VaultSeen } from '@systems/terrain';
import { CAVERN_BANDS } from '@systems/terrain/api';
import type { FarShore } from '@systems/terrain/far-shore';
import { farShorePrice, overMagma, paleFrom } from '../great-moments';
import { keepOutView, onlyBelow } from '../keep-out';
import type { Surface } from '../surface';
import { bar, button, label, scrolledBody, scrollKey, scrollView, separator, wrapHang, wrapLabel, type ScrollView } from '../widgets';
import type { Strings } from '../strings';
import { seasonName } from './calendar';
import { accel, whileWorldStands, type PanelContext } from './context';
import type { KeyPress } from '@platform/input';
import type { EntityId, TileIndex } from '@core/types';
import { dayIndexOf } from '@core/calendar';
import { hostilesSeen } from '../status';
import type { Rgb } from '@render/palette';
import { capitalize, listText, speciesPlural, withArticle } from '../messages';
import { roomsInSoil, sappersFrom, soilRoomsText } from '../soil-rooms';
import { beastComingLines, beastHereLines, beastHidden, beastHiddenText, beastOutlookText, beastSendsText, outlookOf, type BeastLine } from '../beast-lines';
import { omenOnly } from '@systems/sorties';
import { spentTraps } from '../spent-traps';
import { placeWords } from '../sorties/words';
import { standsInRooms } from './look-artifact';
import { dayWords } from './look-lingerer';
import { hallCanWork } from '../hall-can-work';
import { atVein, hollowDoorLines } from '../hollow-lines';
import { bonecallerLines, breakerLines, breakersAtWork, captainArtifacts, comingArtifact, comingText, memberShown, partyActiveText, partyLeadTile, partyMakeupText } from '../raid-lines';
import { aimComing, aimHere, callToAnswer } from '../aim-lines';
import { frostLines, waitLines, wreckLines } from '../wreck-lines';
import { bayView, type BayView } from '../bay-lines';
import { openHallSaid } from '../open-hall';
import { freeForStranger } from '../seal-check';
import { moraleOf } from '@systems/threats/morale';
import { markPortrait } from '../graphical/portraits';
import { creatureNameOf } from '../creature-name';
import { fortressLabels, reachesFortress } from '../cavern-reach';

/** The Deep's line under its gauge, by level (18 § The Deep): `ui.threats.deep_quote.<level>`, the last for every level above. */
export function deepQuote(level: number, strings: Strings): string {
  return strings.get(`ui.threats.deep_quote.${Math.max(0, Math.min(DEEP_QUOTE_LAST, level))}`);
}

/** The highest level with a line of its own. */
const DEEP_QUOTE_LAST = 5;

/** A schedule preview's season and year as the panel writes it: "from Autumn, Y2". */
export function shortSchedule(strings: Strings, value: SchedulePreview | null | undefined): string {
  if (value === undefined) return strings.get('ui.threats.schedule_unknown');
  if (value === null) return strings.get('ui.threats.schedule_never');
  return strings.get('ui.threats.schedule_from', { season: seasonName(strings, value.season), year: value.year });
}

/**
 * The schedule preview's breakers row (18 § Siege breakers): each role that can come at the schedule
 * peril, from when, roles of the same date together, soonest first: "Breakers: picklocks from Spring,
 * Y2; rams from Autumn, Y2; sappers and powder crews from Spring, Y5." A role whose renown floor the
 * fortress has not reached says so: "sappers (renown 20)". Null where no breaker comes. With `year`,
 * the present one, a role is left out until the year before it can come.
 */
export function breakersPreviewText(strings: Strings, threats: ThreatsReader | null, year = Infinity): string | null {
  const preview = (threats?.breakerPreview() ?? []).filter((b) => b.year <= year + 1);
  if (preview.length === 0) return null;
  const renown = threats?.renown() ?? 0;
  const groups: { when: string; roles: string[] }[] = [];
  for (const b of preview) {
    const when = shortSchedule(strings, b);
    const group = groups.find((g) => g.when === when);
    const name = strings.get(`ui.threats.breaker_role.${b.role}`);
    const role = renown < b.renown ? strings.get('ui.threats.breaker_renown', { role: name, renown: b.renown }) : name;
    if (group !== undefined) group.roles.push(role);
    else groups.push({ when, roles: [role] });
  }
  const list = groups.map((g) => strings.get('ui.threats.breaker_group', { roles: listText(strings, g.roles, 'and'), when: g.when }));
  return strings.get('ui.threats.breakers', { list: list.join('; ') });
}

/**
 * The renown line (18 § Renown): renown and what it is made of, in whole points, "Renown 48: goods 30,
 * trade 6, people 12"; deeds are named once there are any.
 */
export function renownText(strings: Strings, threats: ThreatsReader | null): string {
  const renown = Math.round(threats?.renown() ?? 0);
  const p = threats?.renownParts() ?? { goods: 0, trade: 0, people: 0, deeds: 0 };
  const parts = { renown, goods: Math.round(p.goods), trade: Math.round(p.trade), people: Math.round(p.people), deeds: Math.round(p.deeds) };
  return strings.get(p.deeds > 0 ? 'ui.threats.renown_deeds' : 'ui.threats.renown', parts);
}

/**
 * The line under the renown (18 § Schedule peril): what renown has made of the schedule, and the
 * renown at which it next reads a higher peril; the plain line where renown cannot move it; and in a
 * region of peril 0 that no armed party comes at all, or none but `owed`, those the goblins owe (§ The answer).
 */
export function attentionText(strings: Strings, peril: number, threats: ThreatsReader | null, owed = ''): string {
  if (peril === 0) return owed === '' ? strings.get('ui.threats.attention_quiet') : strings.get('ui.threats.attention_quiet_owed', { owed });
  const now = threats?.schedulePeril() ?? peril;
  const at = threats?.nextPerilRenown() ?? null;
  if (now > peril) {
    return at === null
      ? strings.get('ui.threats.attention_drawn', { now })
      : strings.get('ui.threats.attention_drawn_next', { now, at, next: now + 1 });
  }
  return at === null ? strings.get('ui.threats.attention') : strings.get('ui.threats.attention_next', { at, next: now + 1 });
}

/** 18 § The answer: the raids the goblins owe, each with its place and its first day. */
const owedOf = (ctx: PanelContext, threats: ThreatsReader | null): readonly { readonly place: string; readonly date: string }[] =>
  (threats?.answer?.() ?? { owed: [] }).owed.map((o) => ({ place: placeWords(ctx, o.place), date: dayWords(o.notBefore) }));

/** The same in a line; '' for none. */
const owedText = (ctx: PanelContext, threats: ThreatsReader | null): string =>
  owedOf(ctx, threats).map((o) => ctx.strings.get('ui.threats.owed_for', o)).join(ctx.strings.get('ui.threats.owed_and'));

/** The dangerous species on the map: its name, how many, and whether one is within NEAR_DWARF_RADIUS of a dwarf. */
export interface WildlifeRow { readonly name: string; readonly count: number; readonly near: boolean }

export function wildlifeRows(ctx: PanelContext): WildlifeRow[] {
  if (!ctx.readers.has('08')) return [];
  const animals = ctx.readers.of<AnimalsReader>('08');
  const creatures = ctx.registry.table<{ id: string; name: string }>('creatures');
  const dwarves = ctx.readers.has('10') ? ctx.readers.of<{ list(): number[] }>('10').list() : [];
  const spots = dwarves.map((id) => ctx.readers.entities.get(id, C.Position)).filter((p) => p !== undefined);
  const rows = new Map<string, { count: number; near: boolean }>();
  for (const id of animals.wildList()) {
    const species = ctx.readers.entities.get(id, C.Creature)?.species ?? 0;
    const row = creatures.byIndex(species);
    if (row === undefined || !animals.isDangerous(row.id)) continue;
    const at = ctx.readers.entities.get(id, C.Position);
    const near = at !== undefined && spots.some((p) => p !== undefined && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) <= NEAR_DWARF_RADIUS && p.z === at.z);
    const old = rows.get(row.id) ?? { count: 0, near: false };
    rows.set(row.id, { count: old.count + 1, near: old.near || near });
  }
  return Array.from(rows, ([id, v]) => ({ name: creatures.byId(id)?.name ?? id, ...v })).sort((a, b) => a.name.localeCompare(b.name));
}

/** A breached cavern's monsters and how many can walk to the halls: "5 monsters, 1 can reach the halls", "no monsters". */
export function cavernMonstersText(ctx: PanelContext, threats: ThreatsReader | null, cavern: number): string {
  const ids = threats?.cavernMonsters(cavern) ?? [];
  if (ids.length === 0) return ctx.strings.get('ui.threats.cavern_no_monsters');
  const labels = hallLabels(ctx);
  const reach = ids.filter((id) => reachesFortress(ctx.readers, id, labels)).length;
  return ctx.strings.get('ui.threats.cavern_monsters', { n: ids.length, reach: reach === 0 ? ctx.strings.get('ui.threats.reach_none') : reach });
}

/** The hearth's tile, or one in the middle of the map without one. */
function hearthTile(ctx: PanelContext): TileIndex {
  const { map } = ctx.readers;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  return buildings?.get(buildings.hearth())?.footprint[0] ?? map.index(map.w >> 1, map.h >> 1, 0);
}

/** The level of the ground over the hearth, or in the middle of the map without one. */
function surfaceAtHearth(ctx: PanelContext): number {
  const { map } = ctx.readers;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const hearth = buildings?.get(buildings.hearth())?.footprint[0];
  const at = hearth === undefined ? { x: map.w >> 1, y: map.h >> 1 } : map.unpack(hearth);
  return map.columnSurfaceZ(at.x, at.y);
}

/** 18 § Cavern monsters, Keep out: the rows of a breached cavern; returns how many it took. */
function drawKeepOut(s: Surface, ctx: PanelContext, col: number, row: number, width: number, rows: number, cavern: number): number {
  if (rows <= 0 || !ctx.readers.has('18')) return 0;
  const view = keepOutView(ctx.readers, cavern);
  let used = 0;
  const line = (text: string, fg: number): number => {
    const n = used >= rows ? 0 : wrapLabel(s, col + 3, row + used, text, { fg, width: width - 3, maxRows: rows - used, keys: false });
    used += n;
    return n;
  };
  const many = view.beasts.length > 1 ? '_many' : '';
  if (view.kept) line(ctx.strings.get(`ui.threats.kept_out${many}`), s.theme.alert);
  if (view.below.length > 0) {
    const n = line(ctx.strings.get(view.kept ? 'ui.threats.kept_out_below' : 'ui.threats.below', { n: view.below.length }), view.beasts.length > 0 ? s.theme.alert : s.theme.text);
    const first = tileOf(ctx, view.below[0] as EntityId);
    if (first !== null && n > 0) s.hit({ col, row: row + used - n, cols: width, rows: n }, () => ctx.focusOn(first));
  }
  const able = view.kept || (view.beasts.length > 0 && ctx.readers.of<ThreatsReader>('18').shutOff(cavern).size > 0);
  if (!able) return used;
  if (!view.kept) for (const what of onlyBelow(ctx.readers, cavern)) line(ctx.strings.get(`announce.keep_out.no_${what}`), s.theme.bad);
  if (used < rows) {
    button(s, col + 3, row + used, 'h', ctx.strings.get(view.kept ? 'ui.threats.let_in' : `ui.threats.keep_out${many}`), () => ctx.submit({ type: 'KeepOutOfCavern', cavern, on: !view.kept }));
    used += 1;
  }
  return used;
}

/** The far shore as an aim with its price: "Goes on: 2 floors at (70,24,z17). Across the water: 2 cave crawlers.", those of the cavern's who could then walk to the hall. */
export function farShoreText(ctx: PanelContext, threats: ThreatsReader | null, far: FarShore): string {
  const labels = hallLabels(ctx);
  const there = new Set([ctx.readers.pathing.labelOf(far.shore, 'walker')]);
  const creatures = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const kinds = new Map<number, number>();
  for (const id of threats?.cavernMonsters(far.cavern) ?? []) {
    const species = ctx.readers.entities.get(id, C.Creature)?.species;
    // One on a shelf up the wall, or on a third shore, could not come over the way either.
    if (species !== undefined && !reachesFortress(ctx.readers, id, labels) && reachesFortress(ctx.readers, id, there)) kinds.set(species, (kinds.get(species) ?? 0) + 1);
  }
  const monsters = listText(ctx.strings, Array.from(kinds, ([species, n]) => {
    const row = creatures.byIndex(species);
    return n === 1 ? withArticle(ctx.strings, (row?.name ?? '').toLowerCase()) : `${n} ${row === undefined ? '' : speciesPlural(row)}`;
  }), 'and');
  const goes = ctx.strings.get('ui.threats.far_shore', { price: farShorePrice(ctx.strings, far.floors, far.rock), ...ctx.readers.map.unpack(far.at) });
  return monsters === '' ? goes : `${goes} ${ctx.strings.get(far.floors === 0 ? 'ui.threats.far_shore_lives_rock' : overMagma(ctx.readers, far.at, far.shore) ? 'ui.threats.far_shore_lives_magma' : 'ui.threats.far_shore_lives', { monsters })}`;
}

/** The hall as a walk (03): what a cavern's monsters must reach to reach the halls. A dwarf locked out below is not the hall. */
function hallLabels(ctx: PanelContext): ReadonlySet<number> | null {
  const hall = ctx.readers.has('03') ? ctx.readers.of<TerrainReader>('03').hallWalk() : 0;
  return hall === 0 ? fortressLabels(ctx.readers) : new Set([hall]);
}

/**
 * The first row of a breached cavern, as it is now (03 § Discovery): "1: open at (21,42,z17)"; "1: shut" once it was
 * open and no way leads to its ground any more; "1: seen at (22,45,z20), not open" while there never was one. A ledge up
 * its wall can be dug into too, and what lives there can come by it: "1: open on a ledge at (19,43,z21)" (T-1821). With no
 * way open a beast may be out all the same, and the row says so ({@link cavernStrayText}): there is no gap to look for.
 */
export function cavernStateText(ctx: PanelContext, threats: ThreatsReader | null, terrain: TerrainReader, cavern: number, seen: TileIndex | undefined): string {
  const way = terrain.cavernWay(cavern);
  if (way >= 0) return ctx.strings.get('ui.threats.cavern_breached_at', { n: cavern, ...ctx.readers.map.unpack(way) });
  if (terrain.cavernOpen(cavern)) return ctx.strings.get('ui.threats.cavern_breached', { n: cavern });
  const ledge = terrain.cavernLedge(cavern);
  if (ledge >= 0) return ctx.strings.get('ui.threats.cavern_open_ledge', { n: cavern, ...ctx.readers.map.unpack(ledge) });
  const stray = cavernStrayText(ctx, threats, cavern);
  if (stray !== null) return stray;
  if (terrain.cavernEntered(cavern) || seen === undefined) return ctx.strings.get('ui.threats.cavern_shut', { n: cavern });
  return ctx.strings.get('ui.threats.cavern_seen_at', { n: cavern, ...ctx.readers.map.unpack(seen) });
}

/** The first monster of a cavern that can walk to the halls, for the row that no opening explains: a click goes to it. */
function cavernStray(ctx: PanelContext, threats: ThreatsReader | null, cavern: number): EntityId | undefined {
  const labels = hallLabels(ctx);
  return (threats?.cavernMonsters(cavern) ?? []).find((id) => reachesFortress(ctx.readers, id, labels));
}

/**
 * The row of a cavern with no way open while some of its monsters can walk to the halls all the same: they came in before
 * it was shut. "1: shut, but one of its monsters is on our side, at (64,46,z20)". Null while none can.
 */
export function cavernStrayText(ctx: PanelContext, threats: ThreatsReader | null, cavern: number): string | null {
  const labels = hallLabels(ctx);
  const reach = (threats?.cavernMonsters(cavern) ?? []).filter((id) => reachesFortress(ctx.readers, id, labels));
  if (reach.length === 0) return null;
  const at = ctx.readers.entities.get(reach[0] as EntityId, C.Position);
  if (at === undefined) return null;
  return ctx.strings.get(reach.length === 1 ? 'ui.threats.cavern_stray' : 'ui.threats.cavern_strays', { n: cavern, count: reach.length, x: at.x, y: at.y, z: at.z });
}

/** How many kinds of hostile the Active line names before "and n more". */
const ACTIVE_KINDS_NAMED = 3;

/**
 * What the hostiles in view are, by species in the order first seen: "a cave crab", "3 cave
 * crabs", "2 goblin warriors and a blind stalker", "… and 2 more".
 */
export function hostilesText(ctx: PanelContext, ids: readonly EntityId[]): string {
  const creatures = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const groups = new Map<number, number>();
  for (const id of ids) {
    const species = ctx.readers.entities.get(id, C.Creature)?.species ?? -1;
    groups.set(species, (groups.get(species) ?? 0) + 1);
  }
  const parts = [...groups].map(([species, n]) => {
    const name = creatures.byIndex(species)?.name ?? ctx.strings.get('ui.creature.unknown');
    return n === 1 ? withArticle(ctx.strings, name) : `${n} ${speciesPlural(creatures.byIndex(species))}`;
  });
  const shown = parts.slice(0, ACTIVE_KINDS_NAMED);
  const rest = parts.length - shown.length;
  if (rest > 0) return ctx.strings.get('announce.list_and', { list: shown.join(', '), last: ctx.strings.get('announce.theft.more', { n: rest }) });
  if (shown.length <= 1) return shown[0] ?? '';
  return ctx.strings.get('announce.list_and', { list: shown.slice(0, -1).join(', '), last: shown[shown.length - 1] as string });
}

/**
 * The black mere's rows (18 § Mist nights): from the warning to the night's dusk the night's heading and what
 * comes under it, "Coming tomorrow night:" and "mist on the mere: 2 drowned, 1 bog body (2 of 5 buried)";
 * else "The mere: 2 of 5 buried."; none on a map without a mere.
 */
export function mistLines(ctx: Pick<PanelContext, 'strings' | 'readers'>, threats: ThreatsReader | null): { text: string; indent: number; alert: boolean }[] {
  const mist = threats?.mist() ?? null;
  if (mist === null) return [];
  const { count, buried, total } = mist;
  const bodies = mist.bodies.length;
  const params = { count, buried, total, bodies };
  if (mist.state === 'gathering') {
    const tonight = dayIndexOf(mist.night) <= dayIndexOf(ctx.readers.calendar.tick);
    return [
      { text: ctx.strings.get(tonight ? 'ui.threats.night_tonight' : 'ui.threats.night_tomorrow'), indent: 0, alert: true },
      { text: ctx.strings.get(bodies === 0 ? 'ui.threats.mist' : 'ui.threats.mist_bodies', params), indent: 2, alert: true },
    ];
  }
  const key = mist.state === 'quiet' ? 'ui.threats.mere_quiet' : bodies === 0 ? 'ui.threats.mere' : 'ui.threats.mere_bodies';
  return [{ text: ctx.strings.get(key, params), indent: 0, alert: false },
    ...(key === 'ui.threats.mere_bodies' && !freeForStranger(ctx.readers) ? [{ text: ctx.strings.get('ui.threats.mere_no_coffin'), indent: 2, alert: false }] : [])];
}

/** The tile of a creature, for a click that centres on it. */
function tileOf(ctx: PanelContext, id: EntityId): number | null {
  const p = ctx.readers.entities.get(id, C.Position);
  return p === undefined ? null : ctx.readers.map.index(p.x, p.y, p.z);
}

export class ThreatsPanel {
  /**
   * The panel scrolls as a whole when its lines do not fit (a short window, or cut above the corner
   * boxes: 24 § Fortress screen layout): `↑` `↓`, `PageUp` `PageDown` and the wheel.
   */
  readonly view: ScrollView = scrollView();

  key(ctx: PanelContext, press: KeyPress): boolean {
    // 18 § Party AI, Shut in: the answer to raiders who offer to pay their way out.
    const letter = accel(ctx, press);
    if (letter === 'y' || letter === 'x') {
      const asks = offersOf(ctx).find((o) => o.bay.answers.includes(letter === 'y' ? 'yes' : 'no'));
      if (asks !== undefined) {
        ctx.submit({ type: 'AnswerRaiders', partyId: asks.partyId, answer: letter === 'y' ? 'yes' : 'no' });
        return true;
      }
    }
    if (letter === 's' && sendOut(ctx)) return true;
    return scrollKey(this.view, press);
  }
}

/** The parties shut in whose offer the hall can answer now. */
export function offersOf(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>): { readonly partyId: EntityId; readonly bay: BayView }[] {
  const threats = ctx.readers.has('18') ? ctx.readers.of<ThreatsReader>('18') : null;
  return (threats === null ? [] : visibleThreatParties(threats)).flatMap((partyId) => {
    const party = threats?.party(partyId);
    const bay = party === undefined ? null : bayView(ctx.strings, ctx.registry, ctx.readers, party);
    return bay === null || bay.answers.length === 0 ? [] : [{ partyId, bay }];
  });
}

/** `[s]`: the dwarf a captain has called goes out to him alone, or is called back (16 § Squads, a duel); false with nobody called. */
function sendOut(ctx: PanelContext): boolean {
  const press = callToAnswer(ctx.strings, ctx.registry, ctx.readers);
  if (press === null) return false;
  ctx.submit({ type: 'SquadOrder', squadId: press.squadId, order: { kind: 'duel', dwarfId: press.dwarfId, targetId: press.targetId } });
  return true;
}

/** A party is known once at least one of its members can be seen. */
export function visibleThreatParties(reader: Pick<ThreatsReader, 'activeParties' | 'party' | 'isStealthed' | 'isSpotted'>): readonly number[] {
  return reader.activeParties().filter((id) => {
    const party = reader.party(id);
    return party !== undefined && party.purpose !== 'caravan' &&
      party.members.some((member) => !reader.isStealthed(member) || reader.isSpotted(member));
  });
}

export function drawThreatsPanel(
  s: Surface,
  rect: Rect,
  panel: ThreatsPanel,
  ctx: PanelContext,
  deepFound = false,
  /** The breach tile of each breached cavern, `[cavern, tile]`, as the UI saw it (`UiState.breaches`). */
  breaches: readonly (readonly [number, number])[] = [],
): void {
  // Every line is drawn; those that do not fit scroll, a scrollbar in the panel's last column.
  scrolledBody(s, rect, panel.view, (on, all) => drawThreatsLines(on, all, ctx, deepFound, breaches));
}

/** The panel's lines from the top of `rect`; returns the row after the last. */
function drawThreatsLines(s: Surface, rect: Rect, ctx: PanelContext, deepFound: boolean, breaches: readonly (readonly [number, number])[]): number {
  const t = s.theme;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  let row = rect.row;

  const threats = ctx.readers.has('18') ? ctx.readers.of<ThreatsReader>('18') : null;
  const terrain = ctx.readers.has('03') ? ctx.readers.of<TerrainReader>('03') : null;

  const peril = terrain?.spec()?.peril ?? 0;
  label(s, col, row, ctx.strings.get('ui.threats.peril', { peril }), { fg: t.value, width });
  row += 1;
  row += wrapLabel(s, col, row, renownText(ctx.strings, threats), { fg: t.value, width }) - 1;
  row += 1;
  row += markRenownBar(s, col, row, width, ctx, threats, peril);
  // What renown does to the schedule, dim; in a quiet region, that nothing of it comes, which is news and not a note.
  const quiet = peril === 0;
  // 18 § The answer: what the goblins owe for a camp of theirs, and the quiet that one taken has bought.
  const answer = threats?.answer?.();
  const owed = owedOf(ctx, threats);
  const quietBut = quiet ? owedText(ctx, threats) : '';
  row += wrapLabel(s, col, row, attentionText(ctx.strings, peril, threats, quietBut), { fg: quietBut !== '' ? t.alert : quiet ? t.text : t.dim, width });
  const outlook = outlookOf(ctx.readers);
  const tones = { alert: t.alert, bad: t.bad, text: t.text, good: t.good, dim: t.dim } as const;
  const beastLine = (line: BeastLine): void => {
    row += wrapLabel(s, col + line.indent, row, line.text, { fg: tones[line.tone], width: width - line.indent, indent: line.indent === 0 ? 2 : 0, keys: false });
  };

  // Active threats
  const active = threats ? visibleThreatParties(threats) : [];
  // 18 § Great beasts: one that hides was warned of, so it is told, and where it is, is not.
  const lurking = (threats?.activeParties() ?? []).flatMap((id) => {
    const p = active.includes(id) ? undefined : threats?.party(id);
    return p !== undefined && beastHidden(ctx.readers, p) ? [p] : [];
  });
  for (const p of lurking) {
    beastLine({ text: beastHiddenText(ctx.strings, ctx.registry, p), indent: 0, tone: 'bad' });
    for (const line of beastHereLines(ctx.strings, ctx.registry, ctx.readers, p, ctx.readers.calendar.tick)) beastLine(line);
  }
  // D-U8: the status bar's `!n` and this line agree: hostiles in view without a party (a cavern
  // monster come up, a wild predator) are counted here too, while they can walk to the fortress.
  const seen = hostilesSeen(ctx.readers);
  const seenIds = seen.threat;
  const wildlife = wildlifeRows(ctx);
  if (active.length === 0) {
    const none = wildlife.length > 0 ? ctx.strings.get('ui.threats.active_wildlife') : ctx.strings.get('ui.threats.active_none');
    if (seenIds.length === 0) {
      if (lurking.length === 0) label(s, col, row, none, { fg: wildlife.length > 0 ? t.bad : t.text, width });
      if (lurking.length === 0) row += 1;
    } else {
      // What the hostiles in view are; a click centres on the first.
      const first = tileOf(ctx, seenIds[0] as EntityId);
      for (const part of wrapHang(ctx.strings.get('ui.threats.active_named', { list: hostilesText(ctx, seenIds) }), width, 2)) {
        if (row >= rect.row + rect.rows) break;
        label(s, col, row, part, { fg: t.bad, width, keys: false });
        if (first !== null) s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(first));
        row += 1;
      }
    }
  } else {
    for (const pId of active) {
      if (row >= rect.row + rect.rows) break;
      const p = threats?.party(pId);
      if (p) {
        // A click centres on the party's leader, or on its first member still on the map: one the map shows.
        const lead = partyLeadTile(ctx.readers, p);
        for (const part of wrapHang(partyActiveText(ctx.strings, ctx.registry, ctx.readers, p), width, 2)) {
          if (row >= rect.row + rect.rows) break;
          label(s, col, row, part, { fg: t.bad, width, keys: false });
          if (lead !== undefined && lead !== null) s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(lead));
          row += 1;
        }
        // T-1794: who bandits are, and what a snatcher is after.
        if (p.purpose === 'thief' || p.purpose === 'bandits') beastLine({ text: ctx.strings.get(`ui.threats.who.${p.purpose}`), indent: 2, tone: 'dim' });
        // 18 § Great beasts: what it does, what answers it, and when it goes if nobody fights it.
        for (const line of beastHereLines(ctx.strings, ctx.registry, ctx.readers, p, ctx.readers.calendar.tick)) beastLine(line);
        // 18 § What an old hall is worth: what it is there for, and whom the hall can send out to it.
        const aimed = aimHere(ctx.strings, ctx.registry, ctx.readers, p);
        if (aimed !== null) {
          for (const part of wrapHang(aimed.text, width, 2)) {
            if (row >= rect.row + rect.rows) break;
            label(s, col, row, part, { fg: t.alert, width, keys: false });
            s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(aimed.tile));
            row += 1;
          }
          if (aimed.press !== undefined && row < rect.row + rect.rows) {
            button(s, col, row, 's', aimed.press.caption, () => sendOut(ctx));
            row += 1;
          }
        }
        // What the party is made of, by species, under its Active line (`panels.md` § Threats).
        const makeup = partyMakeupText(ctx.strings, ctx.registry, ctx.readers, p);
        if (makeup !== '') {
          for (const part of wrapHang(ctx.strings.get('ui.threats.makeup', { list: makeup }), width, 2)) {
            if (row >= rect.row + rect.rows) break;
            label(s, col, row, part, { fg: t.bad, width, keys: false });
            row += 1;
          }
        }
        row += markRaiderPortraits(s, ctx, col + 2, row, width - 2, p, rect.row + rect.rows);
        // 18 § Artifacts in captains' hands: what the captain carries and what it does.
        for (const a of captainArtifacts(ctx.strings, ctx.registry, ctx.readers, p)) {
          row = drawCaptainArtifact(s, { ...rect, row }, ctx.strings.get(standsInRooms(ctx.readers, a.itemId) === null ? 'ui.threats.captain_artifact' : 'ui.threats.captain_seat', { artifact: a.artifact }), a.lines);
        }
        // 18 § Siege breakers: what each breaker is working, under the makeup.
        for (const line of breakerLines(ctx.strings, ctx.registry, ctx.readers, p)) {
          for (const part of wrapHang(line, width, 2)) {
            if (row >= rect.row + rect.rows) break;
            label(s, col, row, part, { fg: t.bad, width, keys: false });
            row += 1;
          }
        }
        // 18 § Siege breakers, Wrecking: no way in, why, and what is lost; § Party AI, Freezing: the frost on them.
        // Where neither those nor a breaker at work says what they are about: that they wait, and go home by themselves (T-1849).
        const outside = [...wreckLines(ctx.strings, ctx.registry, ctx.readers, p), ...frostLines(ctx.strings, p)];
        const works = outside.length > 0 || breakersAtWork(ctx.strings, ctx.registry, ctx.readers, p) || bayView(ctx.strings, ctx.registry, ctx.readers, p) !== null;
        for (const line of works ? outside : waitLines(ctx.strings, p, ctx.readers.calendar.tick)) {
          for (const part of wrapHang(line, width, 2)) {
            if (row >= rect.row + rect.rows) break;
            label(s, col, row, part, { fg: t.bad, width, keys: false });
            row += 1;
          }
        }
        // 18 § Player-facing behavior, The hall can work.
        if (hallCanWork(ctx.readers) === p) beastLine({ text: ctx.strings.get('ui.threats.hall_can_work'), indent: 2, tone: 'alert' });
        // 18 § Party AI, Shut in: what they stand at, what they offer, and the hall's answer; a click goes there.
        const bay = bayView(ctx.strings, ctx.registry, ctx.readers, p);
        for (const line of bay?.lines ?? []) {
          for (const part of wrapHang(line, width, 2)) {
            if (row >= rect.row + rect.rows) break;
            label(s, col, row, part, { fg: t.alert, width, keys: false });
            s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn((bay as BayView).tile));
            row += 1;
          }
        }
        for (const answer of bay?.answers ?? []) {
          if (row >= rect.row + rect.rows) break;
          const back = answer === 'no' && p.shutIn?.truce !== undefined;
          button(s, col, row, answer === 'yes' ? 'y' : 'x', ctx.strings.get(`ui.shut_in.answer.${back ? 'back' : answer}`), () => ctx.submit({ type: 'AnswerRaiders', partyId: pId, answer }));
          row += 1;
        }
        // 25 § Hexers, The bone-caller: what it can still raise, and the bodies it could find.
        for (const line of bonecallerLines(ctx.strings, ctx.readers, p)) {
          for (const part of wrapHang(line, width, 2)) {
            if (row >= rect.row + rect.rows) break;
            label(s, col, row, part, { fg: t.bad, width, keys: false });
            row += 1;
          }
        }
        // 18 § Morale: the party's morale in words, on a line of its own, while it has not broken.
        const morale = p.state === 'retreat' ? '' : threats?.moraleWord(pId) ?? '';
        if (morale !== '' && row < rect.row + rect.rows) {
          const said = ctx.strings.get('ui.threats.morale', { word: morale });
          label(s, col, row, said, { fg: t.bad, width });
          markMoraleGauge(s, col, row, width, Array.from(said).length, ctx, p, morale);
          row += 1;
        }
      }
    }
  }
  // Hostiles in view with no way to the fortress, dim, under the Active line: "10 cave crawlers (no way in)".
  if (seen.noWayIn.length > 0) {
    const first = tileOf(ctx, seen.noWayIn[0] as EntityId);
    for (const part of wrapHang(capitalize(ctx.strings.get('ui.threats.no_way_in', { list: hostilesText(ctx, seen.noWayIn) })), width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: t.dim, width, keys: false });
      if (first !== null) s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(first));
      row += 1;
    }
  }

  // 18 § Player-facing behavior, The hall lies open: while a raid would find a way in past the Hearth alert's doors; a click goes there.
  const open = threats?.openHall?.() ?? null;
  if (open !== null) {
    for (const part of wrapHang(openHallSaid(ctx.strings, ctx.registry, ctx.readers, open).text, width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: t.alert, width, keys: false });
      s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(open.tile));
      row += 1;
    }
  }

  // The parties a warning announced, until they come.
  for (const coming of threats?.coming() ?? []) {
    const { aim } = coming;
    for (const part of wrapHang(aimComing(ctx.strings, ctx.registry, ctx.readers, aim, comingText(ctx.strings, ctx.registry, coming, ctx.readers.calendar.tick, coming.cause === undefined ? '' : placeWords(ctx, coming.cause))), width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: t.alert, width, keys: false });
      // A click shows the piece of road, or the ground before the gate.
      if (aim !== undefined) s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(aim.tile));
      row += 1;
    }
    const art = comingArtifact(ctx.strings, ctx.registry, coming);
    if (art !== null) row = drawCaptainArtifact(s, { ...rect, row }, art.text, art.lines);
  }

  // 08 § Habits, signal: the ravens know of one that nobody has told of yet; once something is known, they have nothing to add.
  if (omenOnly(ctx.readers, ctx.readers.calendar.tick)) row += wrapLabel(s, col, row, ctx.strings.get('ui.threats.omen'), { fg: t.alert, width, indent: 2, maxRows: rect.row + rect.rows - row, keys: false });

  // In a quiet region the line under the renown has said what is owed.
  // Of the quiet after a siege and the one a camp taken bought, the longer is told; neither while a raid is on its way or here
  // all the same, nor the first while a siege is.
  const about = new Set([...(threats?.coming() ?? []).map((c) => c.kind), ...(threats?.activeParties() ?? []).map((id) => ctx.readers.entities.get(id, C.Party)?.purpose)]);
  const resting = answer?.rest !== undefined && answer.rest > (answer.lull?.until ?? 0);
  const answered: [string, typeof t.alert][] = [
    ...(quiet ? [] : owed).map((o): [string, typeof t.alert] => [ctx.strings.get('ui.threats.owed', o), t.alert]),
    ...(answer?.lull === undefined || resting || about.has('raid') ? [] : [[ctx.strings.get('ui.threats.lull', { place: placeWords(ctx, answer.lull.place), date: dayWords(answer.lull.until) }), t.good] as [string, typeof t.alert]]),
    ...(!resting || about.has('raid') || about.has('siege') ? [] : [[ctx.strings.get('ui.threats.rest', { date: dayWords(answer?.rest ?? 0) }), t.good] as [string, typeof t.alert]]),
  ];
  for (const [text, fg] of answered) {
    for (const part of wrapHang(text, width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg, width, keys: false });
      row += 1;
    }
  }

  // 19 § Player-facing behavior: the traps that would catch nothing now; a click goes to one.
  for (const spent of spentTraps(ctx.strings, ctx.registry, ctx.readers)) {
    for (const part of wrapHang(spent.text, width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: spent.wanting ? t.alert : t.dim, width, keys: false });
      s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(spent.tile));
      row += 1;
    }
  }

  // 18 § Great beasts: the one warned of.
  for (const line of outlook === null ? [] : beastComingLines(ctx.strings, ctx.registry, outlook, ctx.readers.calendar.tick, ctx.readers)) beastLine(line);

  // 18 § The revenant: from the sunrise that warns of him until he rises.
  const revenant = threats?.revenant?.() ?? null;
  if (revenant !== null && revenant.due !== null) {
    for (const part of wrapHang(ctx.strings.get(`ui.threats.revenant.${revenant.due}`, { name: revenant.name }), width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: t.alert, width, keys: false });
      row += 1;
    }
  }
  // 18 § What a grave wants back: the one that walks, or the next to come.
  const graves = threats?.graves?.() ?? [];
  const wants = graves.find((g) => g.walks !== 0) ?? [...graves].sort((a, b) => a.due - b.due)[0];
  if (wants !== undefined) {
    const how = wants.walks !== 0 ? 'walks' : wants.rests !== undefined ? 'rests' : 'owed';
    for (const part of wrapHang(ctx.strings.get(`ui.threats.grave.${how}`, { place: placeWords(ctx, wants.place), date: dayWords(Math.max(wants.due, ctx.readers.calendar.tick)), ...ctx.readers.map.unpack(wants.rests ?? 0) }), width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: t.alert, width, keys: false });
      row += 1;
    }
  }
  // 18 § Mist nights: the mist night announced, and how far the mere's dead have come.
  for (const line of mistLines(ctx, threats)) {
    for (const part of wrapHang(line.text, width - line.indent, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col + line.indent, row, part, { fg: line.alert ? t.alert : t.text, width: width - line.indent, keys: false });
      row += 1;
    }
  }

  // Schedule preview: in a quiet region the thief's row and the great beasts' alone.
  const preview = threats && !quiet ? threats.schedulePreview() : {};
  if (preview['raid'] !== undefined && preview['raid'] !== null) {
    label(s, col, row, ctx.strings.get('ui.threats.raids', { when: shortSchedule(ctx.strings, preview['raid']) }), { width });
    row += 1;
  }
  if (preview['siege'] !== undefined && preview['siege'] !== null) {
    label(s, col, row, ctx.strings.get('ui.threats.sieges', { when: shortSchedule(ctx.strings, preview['siege']) }), { width });
    row += 1;
  }
  // 18 § Siege breakers: when each breaker can first come, wrapped under itself.
  const breakers = breakersPreviewText(ctx.strings, threats, ctx.readers.calendar.year);
  if (breakers !== null) {
    for (const part of wrapHang(breakers, width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { width, keys: false });
      row += 1;
    }
  }
  // 18 § Siege breakers, A hall in soil: the rooms a sapper can dig into from beside, while the row above names sappers.
  const sappers = sappersFrom(ctx.readers);
  const inSoil = sappers === null || sappers.year > ctx.readers.calendar.year + 1 ? [] : whileWorldStands(ctx, 'rooms-in-soil', () => roomsInSoil(ctx.readers, ctx.registry));
  if (inSoil.length > 0) {
    for (const part of wrapHang(ctx.strings.get('ui.threats.in_soil', { rooms: soilRoomsText({ readers: ctx.readers, strings: ctx.strings }, inSoil) }), width - 2, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col + 2, row, part, { width: width - 2, keys: false });
      row += 1;
    }
  }
  if (preview['ambush'] !== undefined && preview['ambush'] !== null) {
    label(s, col, row, ctx.strings.get('ui.threats.ambushes', { when: shortSchedule(ctx.strings, preview['ambush']) }), { width });
    row += 1;
  }
  // 18 § Arrival and warning: bandits come only while the Hillfolk think little of the fortress.
  const hillfolk = ctx.readers.has('20') ? ctx.readers.of<TradeReader>('20').reputation('hillfolk') : 0;
  if (preview['bandits'] !== undefined && preview['bandits'] !== null && hillfolk < BANDIT_REPUTATION_LIMIT) {
    label(s, col, row, ctx.strings.get('ui.threats.bandits', { when: shortSchedule(ctx.strings, preview['bandits']) }), { width });
    row += 1;
    if (!active.some((id) => threats?.party(id)?.purpose === 'bandits')) beastLine({ text: ctx.strings.get('ui.threats.who.bandits'), indent: 2, tone: 'dim' });
  }
  label(s, col, row, quiet ? ctx.strings.get('ui.threats.thieves_quiet') : ctx.strings.get('ui.threats.thieves', { when: shortSchedule(ctx.strings, preview['thief']) }), { width });
  row += 1;
  // 18 § Great beasts: from when, or how often, and which; or why none comes.
  if (outlook !== null) {
    beastLine({ text: beastOutlookText(ctx.strings, ctx.registry, outlook), indent: 0, tone: 'text' });
    const sends = beastSendsText(ctx.registry, outlook);
    if (sends !== '') beastLine({ text: sends, indent: 2, tone: 'dim' });
  }

  // Wildlife: the dangerous species on the map (08 § Registrations).
  if (wildlife.length > 0) {
    separator(s, col, row, width, ctx.strings.get('ui.threats.wildlife'));
    row += 1;
    for (const w of wildlife) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, ctx.strings.get(w.near ? 'ui.threats.wild_near' : 'ui.threats.wild_far', { species: w.name, count: w.count }), { fg: w.near ? t.bad : t.text, width, keys: false });
      row += 1;
    }
  }

  // Caverns
  separator(s, col, row, width, ctx.strings.get('ui.threats.caverns'));
  row += 1;
  for (let c = 1; c <= 3; c += 1) {
    if (row >= rect.row + rect.rows) break;
    const breached = terrain ? terrain.cavernBreached(c) : false;
    if (breached) {
      // Open and where, shut, or only seen, and its monsters on the row under it, with how many can walk to the halls:
      // "5 monsters, 1 can reach the halls".
      const way = terrain?.cavernWay(c) ?? -1;
      const ledge = way >= 0 ? -1 : terrain?.cavernLedge(c) ?? -1;
      const stray = way >= 0 || ledge >= 0 ? undefined : cavernStray(ctx, threats, c);
      const at = way >= 0 ? way : ledge >= 0 ? ledge : stray !== undefined ? tileOf(ctx, stray) ?? undefined : terrain?.cavernEntered(c) === true ? undefined : breaches.find(([cavern]) => cavern === c)?.[1];
      const lines = wrapLabel(s, col, row, terrain === null ? '' : cavernStateText(ctx, threats, terrain, c, at), { width, indent: 3, maxRows: rect.row + rect.rows - row });
      if (at !== undefined) s.hit({ col, row, cols: width, rows: lines }, () => ctx.focusOn(at));
      row += lines;
      // Shut with some of ours on the far side: whoever built the wall wants to know it at once.
      const out = terrain?.cavernStranded(c) ?? [];
      if (out.length > 0 && row < rect.row + rect.rows) {
        const first = tileOf(ctx, out[0] as EntityId);
        const lines = wrapLabel(s, col + 3, row, ctx.strings.get('ui.threats.cavern_stranded', { n: out.length }), { fg: t.alert, width: width - 3, maxRows: rect.row + rect.rows - row });
        if (first !== null) s.hit({ col, row, cols: width, rows: lines }, () => ctx.focusOn(first));
        row += lines;
      }
      if (row >= rect.row + rect.rows) break;
      // A fact: it wraps under itself rather than being cut (24 § Input model).
      row += wrapLabel(s, col + 3, row, cavernMonstersText(ctx, threats, c), { width: width - 3, maxRows: rect.row + rect.rows - row }) - 1;
      // Keep out (T-1810): how many of ours are down there, and the word that nobody goes there while a beast is about.
      row += 1;
      row += drawKeepOut(s, ctx, col, row, width, rect.row + rect.rows - row, c) - 1;
      // The far shore a dwarf named, what would reach it, and who lives there (03 § Discovery, T-1785).
      const far = terrain?.farShore(c) ?? null;
      if (far !== null && row + 1 < rect.row + rect.rows) {
        row += 1;
        const lines = wrapLabel(s, col + 3, row, farShoreText(ctx, threats, far), { width: width - 3, maxRows: rect.row + rect.rows - row });
        s.hit({ col, row, cols: width, rows: lines }, () => ctx.focusOn(far.at));
        row += lines - 1;
      }
    } else {
      // A miner knows by the sound: the next one down says how deep (T-1765), its ground under the ground of the one above.
      const [over, own] = [CAVERN_BANDS[c - 1], CAVERN_BANDS[c]];
      // T-1786: the first as deep as it lies under the grass by the hearth (or the middle of the map).
      const grass = c === 1 && own !== undefined ? surfaceAtHearth(ctx) - (own[0] - 1) : 0;
      const text = grass > 0 ? ctx.strings.get('ui.threats.cavern_sealed_first', { levels: grass }) : c > 1 && over !== undefined && own !== undefined && terrain?.cavernBreached(c - 1) === true
        ? ctx.strings.get('ui.threats.cavern_sealed_depth', { n: c, levels: over[0] - own[0] })
        : ctx.strings.get('ui.threats.cavern_sealed', { n: c });
      row += wrapLabel(s, col, row, text, { fg: t.dim, width, maxRows: rect.row + rect.rows - row }) - 1;
    }
    row += 1;
  }

  // 03 § Sealed vaults: the vaults found, where, and their kind once an engraver has read the carving.
  const vaults = terrain?.vaultsFound() ?? [];
  if (vaults.length > 0 && row < rect.row + rect.rows) {
    separator(s, col, row, width, ctx.strings.get('ui.threats.vaults'));
    row += 1;
    for (const v of vaults) {
      if (row >= rect.row + rect.rows) break;
      const used = wrapLabel(s, col, row, vaultText(ctx, v), { fg: v.kind === null ? t.dim : t.text, width, indent: 2, maxRows: rect.row + rect.rows - row });
      const tile = v.tile;
      s.hit({ col, row, cols: width, rows: used }, () => ctx.focusOn(tile));
      row += used;
      // What its carving names of the artifact shut in it, while it is shut.
      if (v.artClass === undefined || v.artCut === undefined || row >= rect.row + rect.rows) continue;
      const names = ctx.strings.get('ui.threats.vault_art', { class: ctx.strings.get(`ui.vault.art.${v.artClass}`), cut: ctx.strings.get(`ui.vault.cut.${v.artCut}`) });
      row += wrapLabel(s, col + 2, row, names, { fg: t.dim, width: width - 2, maxRows: rect.row + rect.rows - row, keys: false });
    }
    if (vaults.some((v) => v.kind === null) && row < rect.row + rect.rows) {
      for (const part of wrapHang(ctx.strings.get('ui.threats.vault_hint'), width, 0)) {
        if (row >= rect.row + rect.rows) break;
        label(s, col, row, part, { fg: t.dim, width, keys: false });
        row += 1;
      }
    }
  }

  // The Deep
  const deepsilverFound = deepFound || (threats !== null && (threats.deepPressure() > 0 || threats.deepLevel() > 0));

  // 03 § Discovery, the pale metal: the word a dwarf brought of it stands here until the vein is seen.
  const pale = terrain?.paleVein?.(hearthTile(ctx)) ?? -1;
  if (pale >= 0 && row < rect.row + rect.rows) {
    separator(s, col, row, width, ctx.strings.get('ui.threats.deep'));
    row += 1;
    row += wrapLabel(s, col, row, ctx.strings.get('ui.threats.pale', { way: paleFrom(ctx.readers, ctx.strings, pale) }), { width, maxRows: rect.row + rect.rows - row, keys: false });
  }
  if (deepsilverFound) {
    if (pale < 0) {
      separator(s, col, row, width, ctx.strings.get('ui.threats.deep'));
      row += 1;
    }
    const pressure = threats ? threats.deepPressure() : 0;
    const level = threats ? threats.deepLevel() : 0;
    const nextThresh = threats ? threats.deepNextThreshold() : 50;

    const filled = Math.min(10, Math.max(0, Math.floor((pressure / Math.max(1, nextThresh)) * 10)));
    const bar = '▓'.repeat(filled) + '░'.repeat(10 - filled);
    // The pressure line and the Deep's quote wrap rather than cut.
    for (const part of wrapHang(ctx.strings.get('ui.threats.pressure', { bar, pressure, next: nextThresh, level }), width, 2)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { width, keys: false });
      row += 1;
    }
    for (const part of wrapHang(`"${deepQuote(level, ctx.strings)}"`, width, 1)) {
      if (row >= rect.row + rect.rows) break;
      label(s, col, row, part, { fg: t.dim, width, keys: false });
      row += 1;
    }
    // The Hollow-born on the map, by species, at the vein or in the halls; a click centres on the first.
    const hollow = hollowText(ctx, threats);
    if (hollow !== null) {
      for (const part of wrapHang(hollow.text, width, 2)) {
        if (row >= rect.row + rect.rows) break;
        label(s, col, row, part, { fg: t.bad, width, keys: false });
        if (hollow.first !== null) {
          const first = hollow.first;
          s.hit({ col, row, cols: width, rows: 1 }, () => ctx.focusOn(first));
        }
        row += 1;
      }
      // Shut out: the door they stand at and how long it holds.
      for (const line of hollowDoorLines(ctx.strings, ctx.registry, ctx.readers, hollowSeen(threats))) {
        for (const part of wrapHang(line, width - 2, 2)) {
          if (row >= rect.row + rect.rows) break;
          label(s, col + 2, row, part, { fg: t.alert, width: width - 2, keys: false });
          row += 1;
        }
      }
    }
  }
  return row;
}

/** The Hollow-born the hall can know of: a stalker that hides and is not yet spotted is not told. */
function hollowSeen(threats: ThreatsReader | null): EntityId[] {
  return (threats?.hollowBorn() ?? []).filter((id) => threats === null || !threats.isStealthed(id) || threats.isSpotted(id));
}

/**
 * The rows of a captain's artifact from `rect.row` (18 § Artifacts in captains' hands): its name two cells
 * in, each of its sentences four in, all wrapped; returns the row after the last.
 */
function drawCaptainArtifact(s: Surface, rect: Rect, text: string, lines: readonly string[]): number {
  const bottom = rect.row + rect.rows;
  let row = rect.row;
  const put = (words: string, indent: number, fg: Rgb): void => {
    const width = rect.cols - 2 - indent;
    for (const part of wrapHang(words, width, 0)) {
      if (row >= bottom) return;
      label(s, rect.col + 1 + indent, row, part, { fg, width, keys: false });
      row += 1;
    }
  };
  put(text, 2, s.color('artifact_gold'));
  for (const line of lines) put(line, 4, s.theme.text);
  return row;
}

/** 18 § Morale: a party's morale runs from 0 to this. */
const MORALE_FULL = 100;

/**
 * Graphics mode (24 › Graphical layouts): renown as a bar on a row of its own under the renown line,
 * filled toward the renown that next raises the schedule's peril, its words (the renown line and the
 * line under it) in its tooltip. None where renown cannot raise the peril. Returns the rows it took.
 */
function markRenownBar(s: Surface, col: number, row: number, width: number, ctx: PanelContext, threats: ThreatsReader | null, peril: number): number {
  if (s.mode !== 'graphics' || threats === null) return 0;
  const at = threats.nextPerilRenown();
  if (at === null || at <= 0 || width < 4) return 0;
  bar(s, col, row, Math.min(threats.renown(), at), at, width, s.theme.alert);
  s.tooltip({ col, row, cols: width, rows: 1 }, `${renownText(ctx.strings, threats)} ${attentionText(ctx.strings, peril, threats, peril === 0 ? owedText(ctx, threats) : '')}`);
  return 1;
}

/**
 * Graphics mode: the portraits of a party's members the Active line counts (on the map and shown),
 * two cells square with a blank between, as many as the row holds, on two rows under its makeup;
 * each one's tooltip its name. Returns the rows it took (none in glyph mode or with no room).
 */
function markRaiderPortraits(s: Surface, ctx: PanelContext, col: number, row: number, width: number, party: Party, limit: number): number {
  if (s.mode !== 'graphics' || row + 2 > limit) return 0;
  const shown = party.members.filter((m) => ctx.readers.entities.alive(m) && memberShown(ctx.readers, m) && (ctx.readers.entities.get(m, C.Creature)?.cagedIn ?? 0) === 0);
  const fit = Math.min(shown.length, Math.floor((width + 1) / 3));
  if (fit === 0) return 0;
  const creatures = ctx.registry.table<{ id: string; glyph?: string; fg?: string }>('creatures');
  shown.slice(0, fit).forEach((id, k) => {
    const rect = { col: col + 3 * k, row, cols: 2, rows: 2 };
    // A species with no picture shows its glyph on the portrait's ground.
    const species = creatures.byIndex(ctx.readers.entities.get(id, C.Creature)?.species ?? -1);
    s.put(rect.col, rect.row, s.glyphs.index(species?.glyph ?? '?'), species?.fg === undefined ? s.theme.bad : s.color(species.fg), s.theme.black);
    markPortrait(s, ctx, rect, id);
    s.tooltip(rect, creatureNameOf(ctx.readers, ctx.registry, id));
  });
  return 2;
}

/**
 * Graphics mode: after the morale line's words, the rest of its row is a gauge of the party's morale
 * out of `MORALE_FULL`, its number and word in the tooltip.
 */
function markMoraleGauge(s: Surface, col: number, row: number, width: number, used: number, ctx: PanelContext, party: Party, word: string): void {
  const w = width - used - 1;
  if (s.mode !== 'graphics' || w < 4) return;
  const value = moraleOf(party);
  bar(s, col + used + 1, row, value, MORALE_FULL, w, s.theme.alert);
  s.tooltip({ col: col + used + 1, row, cols: w, rows: 1 }, ctx.strings.get('ui.threats.morale_tip', { n: Math.round(value), word }));
}

/** A found vault's row (03 § Sealed vaults): "(31,40,z12): a treasure vault, opened", "(31,40,z12): its carving unread". */
export function vaultText(ctx: PanelContext, v: VaultSeen): string {
  const at = ctx.readers.map.unpack(v.tile);
  const place = { x: at.x, y: at.y, z: at.z };
  if (v.kind === null) return ctx.strings.get('ui.threats.vault_unread', place);
  const kind = ctx.strings.get(`ui.threats.vault_kind.${v.kind}`);
  return ctx.strings.get(v.waits !== undefined ? 'ui.threats.vault_waits' : v.opened ? 'ui.threats.vault_opened' : 'ui.threats.vault_sealed', { ...place, kind });
}

/**
 * The Deep's Hollow-born on the map and in view (18 § Player-facing behavior): "3 hollow crawlers at the vein" while
 * every one stands within `HOLLOW_AT_VEIN_RADIUS` of the emergence base, on its level or two above or
 * below; else "… in the halls". Null with none.
 */
export function hollowText(ctx: PanelContext, threats: ThreatsReader | null): { text: string; first: number | null } | null {
  const ids = hollowSeen(threats);
  if (ids.length === 0) return null;
  const below = ids.every((id) => {
    const tile = tileOf(ctx, id);
    return tile !== null && atVein(ctx.readers, tile);
  });
  const list = hostilesText(ctx, ids);
  return { text: ctx.strings.get(below ? 'ui.threats.hollow_vein' : 'ui.threats.hollow_halls', { list }), first: tileOf(ctx, ids[0] as EntityId) };
}
