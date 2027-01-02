/**
 * Military panel: squads, alert selector, duty and orders (`ui-screens/panels.md` § Military).
 * Spec: 16 § Squads, § Alerts, § Kills and loot; 24 § alert selector.
 *
 * U-06 (UI audit M11, § 3 "Add 6 dwarves to a squad"): the member list is a multi-select (`Space`
 * marks, `*` all, `Enter` commits every marked dwarf in one `SetSquadMembers`; with none marked
 * `Enter` takes the cursor's row). `[S-l]` picks the leader among the members (`SetSquadLeader`),
 * `[S-b]` assigns a barracks zone (`SetZoneSetting { key: 'squad' }`), `[S-n]` renames the squad
 * through the `text_input` dialog (`RenameSquad`). The new keys avoid the panel hotkeys (D-U2).
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId, TileIndex, Alert } from '@core/types';
import type { EntityStore } from '@core/entities';
import { liesAsleep } from '@core/movement';
import type { ReaderSet } from '@core/readers';
import { SQUAD_MAX_COUNT, SQUAD_MAX_SIZE, TICKS_PER_YEAR } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { Rect } from '@render/cellbuffer';
import { CARELESS_SAFE_SKILL } from '@systems/combat/constants';
import { ownWeaponClass } from '@systems/combat/equipment';
import { gatheredAt } from '@systems/combat/gather';
import { gathersFirst, gathersFor, nearPrey } from '@systems/combat/muster';
import { keepsPost, orderNow } from '@systems/combat/squads';
import { carriesHome, standsBy } from '@systems/combat/stand-by';
import { waitsAtStair } from '@systems/combat/stair-end';
import { asOrdered, drillsOnly } from '@systems/combat/ward-call';
import { type CombatReader, type KitKept, kitKept, type SquadWithId } from '@systems/combat';
import { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, captionButtons, clampList, CursorHold, HOLD, keyCells, label, Marks, scrolledBody, scrollKey, scrolls, scrollView, separator, table, type ListState, type ScrollView } from '../widgets';
import { accel, confirmThen, type PanelContext } from './context';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { visibleThreatParties } from './threats';
import { comingText, partyActiveText } from '../raid-lines';
import type { KeyPress } from '@platform/input';
import type { FortressHost } from '../screens/fortress';
import { creaturesAt } from './look';
import { creatureWords } from '../announcements';
import { archersAlone, clubs, clubWords } from '../archers';
import { gaveGroundText, heldBack, killHeldText } from '../held-back';
import { squadToolsText } from '../job-wait';
import { listText, militaryNoSquad, wrapHang, wrapText, zoneName, zonesByNumber } from '../messages';
import { chiefMedicJoins } from '../wounded-wait';
import { ONE_BY_ONE_STEPS, SQUAD_NAME_MAX_CHARS } from '../constants';
import { shelterCloth } from '../shelter-cloth';
import { cutOff, SHUT_NEEDS, type ShutNeed } from '../shut-in';
import type { BuildingsReader } from '@systems/buildings';
import { hatchEnds } from '@systems/buildings/gate-sides';
import type { JobsReader } from '@systems/jobs';
import { dwarvesOf, fitName, isDown, professionOf } from './units';
import { creatureGlyph } from './units-all';
import { markPortrait } from '../graphical/portraits';
import { itemIcon } from './building';
import { cellIcon, listIcons, rowMark } from './gfx';
import type { MagicReader } from '@systems/magic';
import { soldierTrigger } from '@systems/magic/draughts';
import { ammoWord, armorStock, gearName, heldWeapon, isChannel, lacksAmmo, realWeaponFree, weaponRowOf, weaponStock, whereAmmoMade, whereWeaponMade } from './gear';

interface WeaponClassRow {
  readonly id: string;
  readonly weaponClass?: string;
  readonly launcher?: { readonly ammo?: string };
}

/**
 * The glyph of the channel a member holds, when the member can cast with it (a runecaster: 25
 * § Channels); '' otherwise. A channel is a launcher with no ammunition.
 */
export function channelMark(ctx: PanelContext, memberId: EntityId): string {
  if (!ctx.readers.has('25')) return '';
  const weapon = ctx.readers.entities.get(memberId, C.Equipment)?.weapon ?? 0;
  const runecraft = ctx.registry.table('skills').index('runecraft');
  const level = runecraft < 0 ? 0 : ctx.readers.entities.get(memberId, C.Skills)?.level[runecraft] ?? 0;
  if (weapon === 0 || level < 1) return '';
  if (ctx.readers.of<MagicReader>('25').spellOf(weapon) === undefined) return '';
  const item = ctx.readers.entities.get(weapon, C.Item);
  return item === undefined ? '' : ctx.registry.table<{ id: string; glyph?: string }>('items').byIndex(item.type)?.glyph ?? '';
}

/** How many names a new squad picks from, `ui.military.squad_name.<n>`, before it is numbered. */
const SQUAD_PRESET_COUNT = 8;

/** The names a new squad takes, the first not in use ("The Hearthguard"). */
export function squadPresetNames(strings: Strings): string[] {
  return Array.from({ length: SQUAD_PRESET_COUNT }, (_, n) => strings.get(`ui.military.squad_name.${n}`));
}

/**
 * The squad's arms under its members (`ui-screens/panels.md` § Military): "Armed 1 of 3 · unarmed:
 * Liv H., Hrolf S.", with the training weapons counted apart ("Armed 6 of 6 (6 wooden)"), in the
 * alert colour while a member holds no weapon or one that is not of the squad's choice, or fights
 * with a training weapon ("wooden weapon, no harm done: …", 16 § Training), or holds one with no
 * real weapon free to take up in a fight; and, while the line is in the alert colour, "No free
 * spear: …" when none of the chosen class is free in stock but training weapons, or "5 axes lie in
 * store, kept for 3 woodcutters …" when all that lie there are kept for the workers. A member
 * whose launcher has nothing to shoot is not armed (T-1597): "Armed 1 of 4 · no arrows: Vigga, Gloin",
 * and with none free in stock a line says where they are made. Only
 * the members who are not down are counted; null when there are none.
 */
export function armedLines(ctx: PanelContext, squad: SquadWithId): { readonly text: string; readonly alert: boolean; readonly stock: string | null; readonly ammo: readonly string[] } | null {
  // A member who is down is counted in the status line ({@link squadStatus}), not here.
  // One who is out with a raid of the hall's has his kit with him.
  const members = squad.members.filter((id) => !isDown(ctx, id) && !ctx.readers.entities.has(id, C.Away));
  if (members.length === 0) return null;
  const { readers, registry, strings } = ctx;
  const pref = squad.equipment.weaponClass;
  const ranged = squad.equipment.ranged;
  const launcherClass = (cls: string): boolean => registry.table<{ id: string; weaponClass?: string; launcher?: unknown }>('weapons').rows.some((row) => row?.weaponClass === cls && row.launcher !== undefined);
  // A ranged squad takes a launcher whatever its class says when that class has none (16 § Equipment).
  const wanted = pref !== 'any' && ranged && !launcherClass(pref) ? 'any' : pref;
  const name = (id: EntityId): string => shortDwarfName(readers.entities.get(id, C.Creature)?.name ?? '');
  const unarmed: EntityId[] = [];
  const without: EntityId[] = [];
  const harmless: EntityId[] = [];
  let wooden = 0;
  for (const id of members) {
    const weapon = heldWeapon(readers, registry, id);
    const row = weapon === 0 ? undefined : weaponRowOf(readers, registry, weapon);
    if (row === undefined) unarmed.push(id);
    else if (!isChannel(row) && ((wanted !== 'any' && row.weaponClass !== wanted && row.weaponClass !== ownWeaponClass(readers.entities, registry, squad, id)) || (ranged && row.launcher === undefined))) without.push(id);
    if (row?.training === true) wooden += 1;
    // 16 § Training: a member fighting with a training weapon found no real one to take up.
    if (row?.training === true && (readers.entities.get(id, C.Soldier)?.targetId ?? 0) !== 0) harmless.push(id);
  }
  const noun = wanted === 'any' ? strings.get(ranged ? 'ui.military.ranged_weapon_word' : 'ui.military.weapon_word') : wanted;
  const dry = outOfAmmo(ctx, members);
  const counts = { n: members.length - unarmed.length - dry.reduce((n, d) => n + d.ids.length, 0), m: members.length, k: wooden };
  const parts = [strings.get(wooden > 0 ? 'ui.military.armed_wooden' : 'ui.military.armed', counts)];
  if (unarmed.length > 0) parts.push(strings.get('ui.military.unarmed', { names: unarmed.map(name).join(', ') }));
  for (const d of dry) parts.push(strings.get('ui.military.no_ammo', { ammo: ammoWord(registry, d.ammo), names: d.ids.map(name).join(', ') }));
  if (without.length > 0) parts.push(strings.get('ui.military.without', { weapon: noun, names: without.map(name).join(', ') }));
  if (harmless.length > 0) parts.push(strings.get('ui.military.harmless', { names: harmless.map(name).join(', ') }));
  // A member with wood takes up a real weapon in a fight while one is free (16 § Training); with none, the squad has nothing to fight with.
  const woodOnly = wooden > 0 && !realWeaponFree(readers, registry, ranged);
  const lacking = unarmed.length + without.length + harmless.length > 0 || woodOnly;
  const stock = weaponStock(readers, registry, wanted, wanted === 'any' ? ranged : undefined);
  let stockText: string | null = null;
  if (lacking && stock.kept > 0 && stock.free - stock.kept - stock.training <= 0) {
    const tool = stock.tools[0];
    stockText = wanted === 'any' || tool === undefined ? strings.get('ui.military.no_weapon_but_kept', { weapon: noun, n: stock.kept })
      : strings.get(tool.category === 'tool/axe' ? 'ui.military.kept_axes' : 'ui.military.kept_picks', { n: tool.free, k: tool.lacking });
  } else if (lacking && stock.free - stock.kept - stock.training <= 0 && wanted === 'any' && !ranged && realWeaponFree(readers, registry, true)) {
    // Bows and crossbows are a ranged squad's (16 § Equipment): this one leaves them in store, and is told how it would take them.
    stockText = strings.get('ui.military.only_ranged_stock', { n: weaponStock(readers, registry, 'any', true).free });
  } else if (lacking && stock.free - stock.kept - stock.training <= 0) {
    // Any class is made in too many places to name them: the line then names none.
    const where = wanted === 'any' ? '' : whereWeaponMade(strings, registry, wanted, readers);
    stockText = where === '' ? strings.get('ui.military.no_weapon_stock_any', { weapon: noun }) : strings.get('ui.military.no_weapon_stock', { weapon: noun, where });
  }
  const ammo = dry.filter((d) => !readers.has('13') || readers.of<ItemsReader>('13').available(d.ammo) <= 0).map((d) => {
    const where = whereAmmoMade(strings, registry, d.ammo, readers);
    return strings.get(where === '' ? 'ui.military.no_ammo_stock_any' : 'ui.military.no_ammo_stock', { ammo: ammoWord(registry, d.ammo), where });
  });
  return { text: parts.join(' · '), alert: lacking || dry.length > 0, stock: stockText, ammo };
}

/** 16 § Equipment, his own weapon: who of the squad keeps to another kind than the squad's, and whether it is in the hand: "Katla B. keeps to the axe". */
export function ownKindLines(ctx: PanelContext, squad: SquadWithId): string[] {
  const { readers, registry, strings } = ctx;
  if (squad.equipment.weaponClass === 'any') return [];
  return squad.members.flatMap((id) => {
    const own = ownWeaponClass(readers.entities, registry, squad, id);
    if (own === '') return [];
    const held = heldWeapon(readers, registry, id);
    const has = held !== 0 && weaponRowOf(readers, registry, held)?.weaponClass === own;
    return [strings.get(has ? 'ui.military.own_kind' : 'ui.military.own_kind_lacks', { name: shortDwarfName(readers.entities.get(id, C.Creature)?.name ?? ''), weapon: own })];
  });
}

/**
 * The warning under the arms of a squad with green archers (16 § Ranged resolution, Held shot): the members with a
 * launcher that shoots ammunition who are careless at times (`CARELESS_SAFE_SKILL`); '' with none.
 */
export function greenArchersText(ctx: PanelContext, squad: Pick<SquadWithId, 'members'>): string {
  const { readers, registry, strings } = ctx;
  const green = squad.members.filter((id) => {
    const weapon = heldWeapon(readers, registry, id);
    const row = weapon === 0 ? undefined : weaponRowOf(readers, registry, weapon);
    if (row?.launcher?.ammo === undefined || row.skill === undefined) return false;
    return (readers.entities.get(id, C.Skills)?.level[registry.table('skills').index(row.skill)] ?? 0) < CARELESS_SAFE_SKILL;
  });
  if (green.length === 0) return '';
  return strings.get('ui.military.green_archers', { names: green.map((id) => shortDwarfName(readers.entities.get(id, C.Creature)?.name ?? '')).join(', '), skill: CARELESS_SAFE_SKILL });
}

/** Those of some dwarves whose launcher has nothing to shoot, by the ammunition they lack. */
function outOfAmmo(ctx: PanelContext, ids: readonly EntityId[]): { readonly ammo: string; readonly ids: EntityId[] }[] {
  const by = new Map<string, EntityId[]>();
  for (const id of ids) {
    const ammo = lacksAmmo(ctx.readers, ctx.registry, id);
    if (ammo !== '') by.set(ammo, [...(by.get(ammo) ?? []), id]);
  }
  return [...by].map(([ammo, of]) => ({ ammo, ids: of }));
}

/** Whether a dwarf goes when a kill order calls its squad from work: it has a weapon, and for a launcher something to shoot (16 § Squads). */
function readyToKill(ctx: PanelContext, id: EntityId): boolean {
  return heldWeapon(ctx.readers, ctx.registry, id) !== 0 && lacksAmmo(ctx.readers, ctx.registry, id) === '';
}

/** What a member of a squad on duty is doing, in the order the status line counts them. */
const SQUAD_STATES = ['on_raid', 'duel', 'at_post', 'standing', 'in_cover', 'fighting', 'clubbing', 'at_foot', 'at_head', 'shut_in', 'holding', 'waiting', 'gathering', 'gathered', 'to_gather', 'standing_by', 'carrying', 'with_wounded', 'to_comrade', 'too_few', 'on_the_way', 'no_way', 'at_work', 'eating', 'drinking', 'to_bed', 'asleep', 'on_break', 'hurt_out', 'in_hospital', 'in_shelter', 'down', 'fled'] as const;
type SquadState = typeof SQUAD_STATES[number];

/** What a member that its kill order cannot send is doing, by what holds it back ({@link heldBack}). */
const HELD_STATES = { door: 'shut_in', no_way: 'no_way', hold: 'holding', away: 'waiting' } as const;

/** The need errands a member on duty may leave its post for, by the activity 10 gives them. */
const NEED_STATES: Readonly<Record<string, SquadState>> = { hunger: 'eating', thirst: 'drinking', sleep: 'asleep' };

/**
 * One member's part of the status line (`ui-screens/panels.md` § Military): down (17), in hospital,
 * fled, serving a need (its brain behavior, 16 § Squads), kept from the kill it is ordered to (shut in
 * by a locked door, on hold, waiting for one that is away), fighting (a target), else by its post
 * (`combat.postOf`): at it or within one tile of it, on the way to it, or standing with no post
 * (on the way, under a patrol, a follow or a kill order).
 */
function memberState(ctx: PanelContext, squad: SquadWithId, id: EntityId): SquadState {
  const { readers } = ctx;
  if (readers.entities.has(id, C.Away)) return 'on_raid';
  if (isDown(ctx, id)) return 'down';
  const brain = readers.entities.get(id, C.Brain);
  const at = readers.entities.get(id, C.Position);
  if (brain?.behavior === 'patient') {
    const tile = at === undefined ? -1 : readers.map.index(at.x, at.y, at.z);
    const bed = readers.entities.get(id, C.Patient)?.bedId ?? 0;
    return tile >= 0 && readers.map.isOutdoor(tile) && (bed === 0 || readers.of<BuildingsReader>('14').get(bed)?.origin !== tile) ? 'hurt_out' : 'in_hospital';
  }
  if (brain?.behavior === 'flee') return 'fled';
  // 16 § Squads, a duel.
  if (readers.entities.get(id, C.Soldier)?.duel !== undefined) return 'duel';
  // One gone to the shelter under the Hearth alert has not fled. When the alert is over it is on its way to its post (T-1665).
  if (brain?.behavior === 'retreat' && readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth') return 'in_shelter';
  // 16 § Squads, standing by the wounded: the one who carries him, and below the rest.
  if (carriesHome(readers, squad, id)) return 'carrying';
  // 16 § Squads: an unarmed member of a squad called from work for a kill stays at its work.
  if (calledForKill(ctx, squad) && readers.has('16') && !readers.of<CombatReader>('16').onDuty(id)) return 'at_work';
  // 10 § Sleeping: on the sleep errand, asleep only lying where it sleeps; on its way there, going to bed.
  if (brain?.behavior === 'need' && brain.activity === 'sleep' && !liesAsleep(readers.entities, readers.map, id)) return 'to_bed';
  if (brain?.behavior === 'need') return NEED_STATES[brain.activity] ?? 'on_break';
  const combat = readers.of<CombatReader>('16');
  // 16 § Squads: a medic who left the drill, or his post, for the wounded.
  if (!combat.onDuty(id) && (drillsOnly(asOrdered(squad), id, combat.alert(), readers.calendar.tick) || (readers.has('11') && readers.of<JobsReader>('11').bandages(id)))) return 'with_wounded';
  if (combat.targetOf(id) === 0 && standsBy(readers, squad, id)) return 'standing_by';
  // 16 § Squads, the end of a stair: he waits there, whatever he was on his way to.
  if (combat.targetOf(id) === 0 && waitsAtStair(readers, squad, id, readers.calendar.tick)) return squad.stairEnd?.up === true ? 'at_foot' : 'at_head';
  // 16 § Squads, a beast at one of ours: who is not armed and armored for it keeps the post, and no order is his to carry out.
  const first = keeps(ctx, squad, id) ? undefined : squad.orders[0];
  const held = first?.kind === 'kill' ? heldBack(readers, ctx.registry, id, first.targetId) : null;
  // One it fights at hand on the way is a fight, whatever the order waits for.
  if (held !== null && first?.kind === 'kill' && (combat.targetOf(id) === 0 || combat.targetOf(id) === first.targetId)) return HELD_STATES[held.by];
  // 16 § Squads, giving ground: one whose post is under a fire the squad cannot answer.
  if (squad.cover?.tiles.some(([m, at, tile]) => m === id && at !== tile) === true) return 'in_cover';
  if (combat.targetOf(id) !== 0) return clubs(readers, ctx.registry, id, combat.targetOf(id)) ? 'clubbing' : 'fighting';
  // 16 § Squads, to a comrade: on the way to one of the hall who is fought, or too few to go.
  const aid = combat.aidOf(id);
  if (aid !== null) return aid.few ? 'too_few' : 'to_comrade';
  // 16 § Squads, gathering first: at the place where they meet, or on the way there.
  if (gathering(squad)) return gatheredAt(readers.entities, readers.map, id, squad.gather?.tile ?? -1) ? 'gathered' : 'to_gather';
  // 16 § Squads, going together: there, and waiting for the others.
  if (first?.kind === 'kill' && squad.muster?.targetId === first.targetId && squad.muster.closed !== true && nearPrey(readers.entities, id, first.targetId)) return 'gathering';
  const post = combat.postOf(id);
  if (post === null) return squad.orders.length > 0 || (squad.patrol?.length ?? 0) > 0 ? 'on_the_way' : 'standing';
  const pos = readers.entities.get(id, C.Position);
  const map = readers.map;
  const near = pos !== undefined && pos.z === Math.floor(post / (map.w * map.h)) &&
    Math.max(Math.abs(pos.x - post % map.w), Math.abs(pos.y - Math.floor(post / map.w) % map.h)) <= 1;
  if (near) return 'at_post';
  // T-1807: no walk leads from where it stands to its post (water, a shut door, rock).
  return pos !== undefined && readers.has('pathing') && !readers.pathing.reachable(map.index(pos.x, pos.y, pos.z), post, 'walker') ? 'no_way' : 'on_the_way';
}

/** Whom a member carries home, or is about to. */
function carriedHome(ctx: PanelContext, squad: SquadWithId, id: EntityId): EntityId {
  if (squad.standBy?.bearerId === id) return squad.standBy.memberId;
  return ctx.readers.of<JobsReader>('11').get(ctx.readers.entities.get(id, C.Worker)?.jobId ?? 0)?.target.ref ?? 0;
}

/**
 * The squad's status line under its members' keys (`ui-screens/panels.md` § Military): how many
 * stand at their post and what the others do, "Now: 2 at post · 1 on the way · 1 eating · 1 down
 * (Fundin F.)", in the alert colour while a member is down or fled; "Off duty: at work." for a squad
 * that is off under a calm alert with no kill order (one puts it on duty, 16 § Squads). Null for a squad with no members.
 */
export function squadStatus(ctx: PanelContext, squad: SquadWithId): { readonly text: string; readonly alert: boolean } | null {
  if (squad.members.length === 0 || !ctx.readers.has('16')) return null;
  const strings = ctx.strings;
  if (squad.mode === 'off' && squad.modeBefore === undefined && ctx.readers.of<CombatReader>('16').alert() === 'calm' && !squad.orders.some((o) => o.kind === 'kill') &&
    squad.standBy === undefined && !squad.members.some((id) => ctx.readers.entities.get(id, C.Soldier)?.duel !== undefined || carriesHome(ctx.readers, squad, id) || ctx.readers.entities.has(id, C.Away))) return { text: strings.get('ui.military.off_duty'), alert: false };
  const counts = new Map<SquadState, EntityId[]>();
  for (const id of squad.members) {
    const state = memberState(ctx, squad, id);
    counts.set(state, [...(counts.get(state) ?? []), id]);
  }
  const name = (id: EntityId): string => shortDwarfName(ctx.readers.entities.get(id, C.Creature)?.name ?? '');
  const parts = SQUAD_STATES.filter((state) => counts.has(state)).map((state) => {
    const ids = counts.get(state) ?? [];
    return strings.get(`ui.military.now.${state}${state === 'clubbing' && ids.length === 1 ? '_one' : ''}`, { n: ids.length, names: ids.map(name).join(', '), ...(state === 'clubbing' ? { weapons: clubWords(ctx.readers, ctx.registry, strings, ids) } : {}), who: state === 'carrying' ? name(carriedHome(ctx, squad, ids[0] as EntityId))
      : state === 'to_comrade' || state === 'too_few' ? name(ctx.readers.of<CombatReader>('16').aidOf(ids[0] as EntityId)?.who ?? 0) : name(squad.standBy?.memberId ?? 0) });
  });
  const list = parts.join(' · ');
  const text = strings.get(counts.has('standing') ? 'ui.military.now_no_post' : 'ui.military.now', { list });
  return { text, alert: counts.has('down') || counts.has('fled') };
}

/** A gear list's row: "spear (0)", "axe (5, 2 for work)", "sword (3, one wooden)", "any (4, 3 for work, one wooden)", "any (4, current)" (`ui-screens/panels.md` § Military). */
export function gearRow(ctx: PanelContext, squad: SquadWithId, kind: 'weapon' | 'armor', value: string): string {
  const strings = ctx.strings;
  const details: string[] = [];
  if (kind === 'weapon') {
    const stock = weaponStock(ctx.readers, ctx.registry, value, value === 'any' ? squad.equipment.ranged : undefined);
    details.push(String(stock.free));
    // Which of them are kept for the workers (16 § Equipment, Tools and soldiers) and which wooden (training weapons, 16 § Training).
    const note = (n: number, keys: readonly [string, string, string, string]): void => {
      if (n > 0) details.push(n === stock.free ? strings.get(n === 1 ? keys[0] : keys[1]) : n === 1 ? strings.get(keys[2]) : strings.get(keys[3], { n }));
    };
    note(stock.kept, ['ui.military.gear_kept', 'ui.military.gear_kept_all', 'ui.military.gear_kept_one', 'ui.military.gear_kept_some']);
    note(stock.training, ['ui.military.gear_wooden', 'ui.military.gear_wooden_all', 'ui.military.gear_wooden_one', 'ui.military.gear_wooden_some']);
  } else details.push(String(armorStock(ctx.readers, ctx.registry, value)));
  if (value === (kind === 'weapon' ? squad.equipment.weaponClass : squad.equipment.armor)) details.push(strings.get('ui.military.gear_current'));
  return strings.get('ui.military.gear_row', { value, details: details.join(', ') });
}

/** A dwarf's best combat skill for the add list: "Crossbow 3"; '' with none (ties by the skill table's order). */
export function bestCombatSkill(ctx: PanelContext, id: EntityId): string {
  const skills = ctx.registry.table<{ id: string; name: string; military?: string | null }>('skills');
  const levels = ctx.readers.entities.get(id, C.Skills)?.level;
  let best = '';
  let level = 0;
  skills.rows.forEach((row, index) => {
    const l = levels?.[index] ?? 0;
    if (row !== undefined && typeof row.military === 'string' && l > level) {
      level = l;
      best = row.name;
    }
  });
  return level === 0 ? '' : `${best} ${level}`;
}

/** "Str 61", as Look gives it. */
function strengthText(ctx: PanelContext, id: EntityId): string {
  return ctx.strings.get('ui.look.dwarf.attribute', { name: ctx.strings.get('ui.look.dwarf.attr.str'), value: Math.round(ctx.readers.of<DwarvesReader>('10').attribute(id, 'str')) });
}

/**
 * A squad's kill and follow orders in words, the kill first: "kill: a goblin captain", "kill: a
 * goblin captain and 2 more; follow: Liv H."; '' with neither. A target gone from the map is not
 * named (16 drops its order).
 */
export function squadOrdersText(ctx: PanelContext, squad: Pick<SquadWithId, 'orders' | 'stance' | 'beastAid'> & Partial<Pick<SquadWithId, 'members' | 'mode' | 'modeBefore'>>): string {
  const alive = (id: EntityId): boolean => ctx.readers.entities.alive(id) && ctx.readers.entities.get(id, C.Creature) !== undefined;
  const kills = squad.orders.flatMap((o) => (o.kind === 'kill' && alive(o.targetId) ? [o.targetId] : []));
  const follow = squad.orders.flatMap((o) => (o.kind === 'follow' && alive(o.dwarfId) ? [o.dwarfId] : []));
  const parts: string[] = [];
  const first = kills[0];
  if (first !== undefined) {
    const c = ctx.readers.entities.get(first, C.Creature);
    const target = creatureWords(ctx.strings, ctx.registry, c?.name, c?.species);
    const kill = kills.length === 1 ? ctx.strings.get('ui.military.orders_kill', { target }) : ctx.strings.get('ui.military.orders_kill_more', { target, n: kills.length - 1 });
    // § Squads, a beast at one of ours: who is not armed and armored for it keeps the post, and on `pursue` goes for it too when he sees it from there.
    const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
    const keepers = (squad.members ?? []).filter((id) => !isDown(ctx, id) && keeps(ctx, squad, id));
    const run = keepers.filter((id) => kills.includes(combat?.targetOf(id) ?? 0));
    const bare = run.filter((id) => heldWeapon(ctx.readers, ctx.registry, id) !== 0).length;
    const said = ([['post', keepers.length - run.length], ['too', run.length - bare], ['bare', bare]] as const).filter(([, n]) => n > 0);
    parts.push(said.length > 0 ? ctx.strings.get('ui.military.kill_with', { orders: kill, list: said.map(([what, n]) => ctx.strings.get(`ui.military.kill_part_${what}`, { n })).join('; ') })
      : killGoers(ctx, squad.members ?? [], kill, squad.mode === undefined || calledForKill(ctx, { ...squad, mode: squad.mode })));
  }
  const whom = follow[follow.length - 1];
  if (whom !== undefined) parts.push(ctx.strings.get('ui.military.orders_follow', { dwarf: shortDwarfName(ctx.readers.entities.get(whom, C.Creature)?.name ?? '') }));
  return parts.join('; ');
}

/**
 * 16 § Squads: whether a squad's kill orders call it from work (mode Off under the Calm alert), so
 * that only its armed members go; a squad already on duty takes them whole.
 */
function calledForKill(ctx: PanelContext, squad: Pick<SquadWithId, 'mode' | 'modeBefore'>): boolean {
  return squad.mode === 'off' && squad.modeBefore === undefined && (!ctx.readers.has('16') || ctx.readers.of<CombatReader>('16').alert() === 'calm');
}

/**
 * 16 § Squads, kill orders: who goes, when some members are unarmed. A squad called from work: "kill:
 * a boar (Orm goes; 2 unarmed stay)", "kill: a boar (all unarmed: no one goes)"; a squad on duty, whose
 * unarmed go too: "kill: a boar (2 unarmed go too)". Whose launcher has nothing to shoot is named: "kill: a
 * wolf (no arrows: Vigga, Gloin)". The order's words alone while every member who is not down is armed.
 */
function killGoers(ctx: PanelContext, members: readonly EntityId[], kill: string, called: boolean): string {
  const up = members.filter((id) => !isDown(ctx, id));
  const short = (ids: readonly EntityId[]): string => ids.map((id) => shortDwarfName(ctx.readers.entities.get(id, C.Creature)?.name ?? '')).join(', ');
  const armed = up.filter((id) => readyToKill(ctx, id));
  const unarmed = up.filter((id) => heldWeapon(ctx.readers, ctx.registry, id) === 0).length;
  if (armed.length === up.length) return kill;
  if (called && unarmed === up.length) return ctx.strings.get('ui.military.kill_none_go', { orders: kill });
  const parts: string[] = [];
  if (called) parts.push(armed.length === 0 ? ctx.strings.get('ui.military.kill_goes_none') : ctx.strings.get(armed.length === 1 ? 'ui.military.kill_goes_one' : 'ui.military.kill_goes_many', { names: short(armed) }));
  if (unarmed > 0) parts.push(ctx.strings.get(called ? 'ui.military.kill_part_stay' : 'ui.military.kill_part_too', { n: unarmed }));
  for (const d of outOfAmmo(ctx, up)) parts.push(ctx.strings.get('ui.military.no_ammo', { ammo: ammoWord(ctx.registry, d.ammo), names: short(d.ids) }));
  return ctx.strings.get('ui.military.kill_with', { orders: kill, list: parts.join('; ') });
}

/** 16 § Squads, a beast at one of ours: whether a member keeps the post while the rest of his squad is out for it. */
function keeps(ctx: PanelContext, squad: Pick<SquadWithId, 'orders' | 'stance' | 'beastAid'>, id: EntityId): boolean {
  return keepsPost(ctx.readers.entities as unknown as EntityStore, ctx.registry, ctx.readers, squad, id);
}

/** Those a squad's kill order sends: whoever is up, and of a squad called from work the armed alone (16 § Squads). */
function killers(ctx: PanelContext, squad: Pick<SquadWithId, 'members' | 'mode'>): EntityId[] {
  return squad.members.filter((id) => !isDown(ctx, id) && (!calledForKill(ctx, squad) || readyToKill(ctx, id)));
}

/** 16 § Squads, gathering first: whether the squad gathers now for its first kill order. */
function gathering(squad: SquadWithId): boolean {
  const first = squad.orders[0];
  return first?.kind === 'kill' && squad.stance !== 'hold' && squad.gather !== undefined && squad.gather.targetId === first.targetId && squad.gather.closed !== true;
}

/** 16 § Squads, gathering first: whether those who gathered are on their way in, as one; whoever came late follows. */
function walksAsOne(squad: SquadWithId): boolean {
  return squad.gather?.party !== undefined && squad.gather.in !== true;
}

/** Why nobody goes for the squad's first kill order; '' while somebody does, or with none. */
function killHeld(ctx: PanelContext, squad: SquadWithId): string {
  const first = squad.orders[0];
  return first?.kind === 'kill' ? killHeldText(ctx, squad, killers(ctx, squad), first.targetId) ?? '' : '';
}

/**
 * 16 § Squads, one by one: that those a kill order sends will come to its creature one at a time, by the steps between the first and the
 * last of them, and how to gather them first. '' for a squad that gathers by itself there (`gathersFor`; before a monster of the caverns, until it has come there), on hold, or near enough together. Other squads
 * sent at the same creature, or at another of its party, count with it: "The 4 squads sent there come one by one: …".
 */
function oneByOne(ctx: PanelContext, squad: SquadWithId): string {
  const { readers, strings } = ctx;
  const { entities, map } = readers;
  const preyOf = (s: SquadWithId): EntityId => (s.orders[0]?.kind === 'kill' ? s.orders[0].targetId : 0);
  const prey = preyOf(squad);
  const party = entities.get(prey, C.Hostile)?.partyId ?? 0;
  if (prey === 0 || squad.stance === 'hold' || !readers.has('pathing') ||
    (gathersFirst(entities, prey) ? squad.gather?.closed !== true || walksAsOne(squad) : gathersFor(entities, prey))) return '';
  const same = (id: EntityId): boolean => id === prey || (id !== 0 && party !== 0 && entities.get(id, C.Hostile)?.partyId === party);
  const sent = readers.of<CombatReader>('16').squads().filter((s) => s.stance !== 'hold' && same(preyOf(s)));
  const steps: number[] = [];
  const squads = new Set<EntityId>();
  for (const s of sent) for (const id of killers(ctx, s)) {
    // One in his sickbed, or in flight, is not on the way.
    if (['patient', 'flee', 'retreat'].includes(entities.get(id, C.Brain)?.behavior ?? '')) continue;
    const [a, b] = [entities.get(id, C.Position), entities.get(preyOf(s), C.Position)];
    const way = a === undefined || b === undefined ? -1 : readers.pathing.wayLength(map.index(a.x, a.y, a.z), map.index(b.x, b.y, b.z), 'walker');
    if (way < 0) continue;
    steps.push(way);
    squads.add(s.id);
  }
  const behind = Math.max(...steps) - Math.min(...steps);
  if (steps.length < 2 || !squads.has(squad.id) || behind < ONE_BY_ONE_STEPS) return '';
  // They have gathered already: how to gather them is no news.
  const gathered = gathersFirst(entities, prey) ? '.gathered' : '';
  return strings.get(`ui.military.one_by_one${gathered}${squads.size === 1 ? '' : '.squads'}`, { n: squads.size, steps: Math.round(behind / 10) * 10 });
}

const ALERT_RANK: Readonly<Record<Alert, number>> = { calm: 0, watchful: 1, hearth: 2 };

/**
 * The question lowering the alert from `from` to `to` asks first, or null when it asks none
 * (`ui-screens/panels.md` § Military): lowering it while a hostile party is on the map (one the
 * Threats panel's Active line shows), or from Hearth while a warning has announced one coming.
 * The question names the party as the Threats panel does. Raising the alert never asks.
 */
export function lowerAlertQuestion(ctx: PanelContext, from: Alert, to: Alert): { readonly id: string; readonly params: Readonly<Record<string, string>> } | null {
  if (ALERT_RANK[to] >= ALERT_RANK[from] || !ctx.readers.has('18')) return null;
  const threats = ctx.readers.of<ThreatsReader>('18');
  // What becomes of the locks is what the player fears for: Watch keeps them, Calm opens them (14 § Doors and hatches).
  const held = to !== 'hearth' && alertDoors(ctx.readers) === 'held' ? '_held' : '';
  const level = ctx.strings.get(`ui.military.alert_level.${to}${held}`);
  const party = visibleThreatParties(threats).map((id) => threats.party(id)).find((p) => p !== undefined);
  if (party !== undefined) return { id: 'c_lower_alert', params: { level, threat: partyActiveText(ctx.strings, ctx.registry, ctx.readers, party) } };
  const coming = from === 'hearth' ? threats.coming()[0] : undefined;
  if (coming !== undefined) return { id: 'c_lower_alert_coming', params: { level, threat: comingText(ctx.strings, ctx.registry, coming, ctx.readers.calendar.tick) } };
  return null;
}

/**
 * The fortress's Lock on alert doors as the alert line tells them: `none` without a built one, `held` while one
 * is locked (a Hearth alert's lock lasts until Calm, 14 § Doors and hatches), else `open`.
 */
export type AlertDoors = 'none' | 'open' | 'held';

export function alertDoors(readers: ReaderSet): AlertDoors {
  if (!readers.has('14')) return 'none';
  const buildings = readers.of<BuildingsReader>('14');
  let out: AlertDoors = 'none';
  for (const id of [...buildings.byTag('door'), ...buildings.byTag('hatch')]) {
    const b = buildings.get(id);
    if (b === undefined || b.state !== 'built' || b.mode !== 'lock_on_alert') continue;
    if (buildings.mechanismState(id) === 'locked') return 'held';
    out = 'open';
  }
  return out;
}

/**
 * What the current alert does, in words. Under a calm alert the members of a squad on Train or
 * Active are on duty and work no job (16 § Squads), so the line names each such squad with its
 * members and its mode: "Calm: everyone works but 3 in The Hearthguard (Train)."; with none it is
 * "Calm: everyone works.". While the fortress has a built Lock on alert door, the Calm and Watch
 * lines also say what those doors do: a Hearth alert's lock holds under Watch and opens at Calm.
 */
export function alertLine(strings: Strings, alert: Alert, squads: readonly Pick<SquadWithId, 'name' | 'members' | 'mode' | 'modeBefore'>[], doors: AlertDoors = 'none'): string {
  if (alert === 'hearth') return strings.get('ui.military.alert_hearth');
  if (alert === 'watchful') {
    return strings.get(doors === 'held' ? 'ui.military.alert_watchful_held' : doors === 'open' ? 'ui.military.alert_watchful_open' : 'ui.military.alert_watchful');
  }
  const parts = squads.flatMap((sq) => ((sq.mode === 'off' && sq.modeBefore === undefined) || sq.members.length === 0 ? [] : [
    strings.get(sq.modeBefore !== undefined ? 'ui.military.alert_calm_part_kept' : sq.mode === 'train' ? 'ui.military.alert_calm_part_train' : 'ui.military.alert_calm_part_active', { n: sq.members.length, squad: sq.name }),
  ]));
  if (parts.length === 0) return strings.get(doors === 'none' ? 'ui.military.alert_calm' : 'ui.military.alert_calm_doors');
  return strings.get(doors === 'none' ? 'ui.military.alert_calm_but' : 'ui.military.alert_calm_but_doors', { list: listText(strings, parts, 'and') });
}

/**
 * The Thirsty or Hungry line while the locked doors keep dwarves from the fortress's drink or food
 * (`shut-in.ts`), and, when soldiers on duty are among them, a second line naming their squads in
 * the squads' order: "Thirsty: 5 cannot reach drink behind the locked doors.", "3 of them are
 * soldiers of Gate Guard."; empty when nobody is cut off.
 */
export function cutOffLines(ctx: PanelContext, need: ShutNeed): string[] {
  const ids = cutOff(ctx.readers, need);
  if (ids.length === 0) return [];
  const lines = [ctx.strings.get(`ui.military.cut_off.${need}`, { n: ids.length })];
  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
  const soldiers = combat === null ? [] : ids.filter((id) => combat.onDuty(id));
  if (combat !== null && soldiers.length > 0) {
    const squads = combat.squads().filter((sq) => soldiers.some((id) => sq.members.includes(id))).map((sq) => sq.name);
    lines.push(ctx.strings.get('ui.military.cut_off_soldiers', { n: soldiers.length, squads: listText(ctx.strings, squads, 'and') }));
  }
  return lines;
}

/**
 * The squad's mode as the alert makes it (16 § Squads: under a `watchful` or `hearth` alert every
 * squad is treated as `active`): the set mode alone ("off") under Calm or for an active squad, else
 * the set mode and what the alert makes it, "off→act" (or "trn→act") in the squads table's eight
 * cells and "Mode: off · active while the alert is Hearth" on the Mode line.
 */
export function modeText(strings: Strings, alert: Alert, mode: SquadWithId['mode'], where: 'cell' | 'line'): string {
  const raised = alert !== 'calm' && mode !== 'active';
  if (where === 'cell') return raised ? strings.get(`ui.military.mode_cell_alert.${mode}`) : mode;
  return raised
    ? strings.get('ui.military.mode_alert', { mode, level: strings.get(`ui.military.alert_level.${alert}`) })
    : strings.get('ui.military.mode', { mode });
}

/**
 * The point a squad on duty stands at by its station: a `station` order's point, else the squad's
 * station while it carries out no other order (16 § Squads, `fixedPost`: a kill order waits on hold); null with neither, and for a squad
 * that is not on duty (off, or training, under a calm alert).
 */
function stationPoint(squad: SquadWithId, alert: Alert): TileIndex | null {
  if (alert === 'calm' && squad.mode !== 'active') return null;
  const order = orderNow(squad);
  if (order !== undefined) return order.kind === 'station' ? order.tile : null;
  return squad.station;
}

/** Whether the squad's members can walk to its station ({@link stationWay}). */
export function stationReach(ctx: Pick<PanelContext, 'readers'>, squad: SquadWithId): 'reach' | 'locked' | 'none' {
  return stationWay(ctx, squad).reach;
}

/**
 * Whether the squad's members can walk to its station (`ui-screens/panels.md` § Military): `reach`
 * when they can, or there is no station or nobody standing; `locked` when the alert's locked Lock on
 * alert doors stand between (the station would be reachable with those locks ignored); `none`
 * otherwise; with a tile most of them stand by, and the station. Read from the walker connectivity labels where most members stand, not by a search:
 * the regions the locked doors border are joined across them.
 */
export function stationWay(ctx: Pick<PanelContext, 'readers'>, squad: SquadWithId): { readonly reach: 'reach' | 'locked' | 'none'; readonly from: TileIndex; readonly to: TileIndex } {
  const { readers } = ctx;
  const point = readers.has('16') ? stationPoint(squad, readers.of<CombatReader>('16').alert()) : null;
  if (point === null) return { reach: 'reach', from: -1, to: -1 };
  const map = readers.map;
  const counts = new Map<number, { n: number; readonly tile: TileIndex }>();
  for (const id of squad.members) {
    if (isDown(ctx, id)) continue;
    const p = readers.entities.get(id, C.Position);
    const tile = p === undefined ? -1 : map.index(p.x, p.y, p.z);
    const label = p === undefined ? 0 : readers.pathing.labelOf(tile, 'walker');
    if (label === 0) continue;
    const count = counts.get(label) ?? { n: 0, tile };
    count.n += 1;
    counts.set(label, count);
  }
  let from = 0;
  let most = 0;
  const to = readers.pathing.labelOf(point, 'walker');
  // As many there as not: it is not kept from it.
  for (const [label, { n }] of counts) if (n > most || (n === most && label === to)) { from = label; most = n; }
  const way = { from: counts.get(from)?.tile ?? -1, to: point };
  if (from === 0 || to === from) return { reach: 'reach', ...way };
  if (to === 0 || !readers.has('14')) return { reach: 'none', ...way };
  // Join the regions on either side of each alert-locked door (and doors that touch one another).
  const parent = new Map<number, number>();
  const find = (k: number): number => {
    let r = k;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r) as number;
    return r;
  };
  const join = (a: number, b: number): void => { const ra = find(a); const rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const buildings = readers.of<BuildingsReader>('14');
  const doorTiles = new Set<TileIndex>();
  for (const door of buildings.byTag('door')) {
    const b = buildings.get(door);
    if (b === undefined || b.mode !== 'lock_on_alert' || buildings.mechanismState(door) !== 'locked') continue;
    for (const t of b.footprint) doorTiles.add(t);
  }
  // A door tile is keyed below zero, a region by its label.
  for (const t of doorTiles) {
    const x = t % map.w;
    const y = Math.floor(t / map.w) % map.h;
    const z = Math.floor(t / (map.w * map.h));
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx === 0 && dy === 0) || x + dx < 0 || y + dy < 0 || x + dx >= map.w || y + dy >= map.h) continue;
      const n = map.index(x + dx, y + dy, z);
      if (doorTiles.has(n)) join(-1 - t, -1 - n);
      else {
        const label = readers.pathing.labelOf(n, 'walker');
        if (label !== 0) join(-1 - t, label);
      }
    }
  }
  for (const t of buildings.alertHatches()) {
    if (!buildings.lockedHatchAt(t)) continue;
    const [first = 0, ...others] = hatchEnds(map, t, (i) => readers.pathing.labelOf(i, 'walker') !== 0).map((i) => readers.pathing.labelOf(i, 'walker'));
    for (const label of others) join(first, label);
  }
  return { reach: find(from) === find(to) ? 'locked' : 'none', ...way };
}

/**
 * Graphics mode (24 § Graphical interface › Graphical layouts): the portraits of a line that names
 * dwarves. Each name was written after its creature's glyph and a no-break space; each such glyph's
 * cell, in the order the names were written, gets the creature's portrait.
 */
function markLinePortraits(s: Surface, ctx: PanelContext, col: number, row: number, text: string, width: number, ids: readonly EntityId[], next: { at: number }): void {
  const cells = Array.from(text);
  for (let k = 0; k < cells.length && k < width && next.at < ids.length; k += 1) {
    const id = ids[next.at] as EntityId;
    if (cells[k] !== creatureGlyph(ctx.readers, ctx.registry, id) || cells[k + 1] !== ' ') continue;
    markPortrait(s, ctx, { col: col + k, row, cols: 1, rows: 1 }, id);
    next.at += 1;
  }
}

/** A dwarf's name after its glyph and a no-break space, in graphics mode: the place of its portrait. */
function withPortrait(s: Surface, ctx: PanelContext, id: EntityId, name: string): string {
  return s.mode === 'graphics' ? `${creatureGlyph(ctx.readers, ctx.registry, id)} ${name}` : name;
}

export function shortDwarfName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1 || !parts[1]) return fullName;
  return `${parts[0]} ${parts[1].charAt(0)}.`;
}

type ChoiceKind = 'add' | 'remove' | 'leader' | 'barracks' | 'weapon' | 'armor' | 'draughts';

export class MilitaryPanel {
  readonly list: ListState = { selected: 0, scroll: 0 };
  settingStation = false;
  settingPatrol = false;
  settingKill = false;
  settingFollow = false;
  /**
   * The open list under the squad: dwarves to add or members to remove (both multi-select), the
   * leader among the members, or the barracks zone. A barracks row's id is a zone, 0 for "none".
   */
  memberChoice: { kind: ChoiceKind; selected: number; scroll: number; marks: Marks; readonly hold: CursorHold<number> } | null = null;
  /**
   * The selected squad's lines under the squad list, which scroll as a whole when they do not fit
   * (a panel laid over the map ends above the corner boxes: 24 § Fortress screen layout), back at
   * their top when another squad is chosen. `PageUp` `PageDown` and the wheel over them scroll them.
   */
  readonly detail: ScrollView = scrollView();
  /** The squad whose lines {@link detail} scrolls, and where they were last drawn (for the wheel). */
  private detailSquad = 0;
  detailRect: Rect | null = null;
  /** The name of the squad [+] asked for: it is selected as soon as the list holds it (`panels.md` § Military). */
  private selectName: string | null = null;

  cancel(): void {
    this.settingStation = false;
    this.settingPatrol = false;
    this.settingKill = false;
    this.settingFollow = false;
    this.memberChoice = null;
  }

  /** Arm a pick (a station, a patrol point, a kill or follow order); with no squad it says so instead. */
  arm(ctx: PanelContext, kind: 'station' | 'patrol' | 'kill' | 'follow'): void {
    if (this.selectedSquad(ctx) === undefined) { ctx.notice?.(militaryNoSquad(ctx)); return; }
    this.cancel();
    if (kind === 'station') this.settingStation = true;
    else if (kind === 'patrol') this.settingPatrol = true;
    else if (kind === 'kill') this.settingKill = true;
    else this.settingFollow = true;
    ctx.clearNotice?.();
  }

  /** The key or click that sets the squad's mode; a mode of work with nobody in the squad says so. */
  changeMode(ctx: PanelContext, mode: 'off' | 'train' | 'active' | 'next', host?: FortressHost): boolean {
    const squad = this.selectedSquad(ctx);
    if (squad === undefined) { ctx.notice?.(militaryNoSquad(ctx)); return true; }
    const cmd = mode === 'next' ? this.cycleMode(ctx) : this.setMode(ctx, mode);
    if (cmd === null) return true;
    if (host !== undefined) host.submit(cmd);
    else ctx.submit(cmd);
    if (cmd.type === 'SetSquadMode' && cmd['mode'] !== 'off' && squad.members.length === 0) ctx.notice?.(ctx.strings.get('ui.military.mode_no_members', { squad: squad.name }));
    else if (cmd.type === 'SetSquadMode' && cmd['mode'] === 'train') {
      // 16 § Training: a squad trains only at a barracks, and an unarmed member drills its dodging alone.
      if (this.barracksZones(ctx).length === 0) ctx.notice?.(ctx.strings.get('ui.military.train_no_barracks'));
      else if (squad.members.some((id) => heldWeapon(ctx.readers, ctx.registry, id) === 0)) ctx.notice?.(ctx.strings.get('ui.military.train_unarmed'));
    }
    return true;
  }

  squads(ctx: PanelContext): readonly SquadWithId[] {
    if (!ctx.readers.has('16')) return [];
    const list = ctx.readers.of<CombatReader>('16').squads();
    if (this.selectName !== null) {
      const made = list.findIndex((squad) => squad.name === this.selectName);
      if (made >= 0) {
        this.list.selected = made;
        this.selectName = null;
        this.memberChoice = null;
      }
    }
    return list;
  }

  selectedSquad(ctx: PanelContext): SquadWithId | undefined {
    const list = this.squads(ctx);
    return list[this.list.selected] ?? list[0];
  }

  /** Put the cursor on a squad. */
  selectSquad(ctx: PanelContext, id: EntityId): void {
    const at = this.squads(ctx).findIndex((squad) => squad.id === id);
    if (at >= 0) this.list.selected = at;
  }

  move(delta: number, ctx: PanelContext): void {
    const total = this.squads(ctx).length;
    if (total === 0) {
      this.list.selected = 0;
      return;
    }
    this.list.selected = Math.max(0, Math.min(total - 1, this.list.selected + delta));
  }

  /**
   * The wheel at a cell: over the squad's lines while some are out of view it scrolls them by
   * `lines` and is taken; elsewhere it is not (the wheel moves the squad list as the arrows do).
   */
  wheelDetail(col: number, row: number, lines: number): boolean {
    const r = this.detailRect;
    if (r === null || this.memberChoice !== null || !scrolls(this.detail)) return false;
    if (col < r.col || col >= r.col + r.cols || row < r.row || row >= r.row + r.rows) return false;
    this.detail.scroll = Math.max(0, Math.min(this.detail.lines - this.detail.visible, this.detail.scroll + lines));
    return true;
  }

  /** The squad's lines are drawn for `squad`: back at their top when it is another than last time. */
  detailOf(squad: EntityId, rect: Rect | null): void {
    if (squad !== this.detailSquad) this.detail.scroll = 0;
    this.detailSquad = squad;
    this.detailRect = rect;
  }

  newSquad(ctx: PanelContext): Command | null {
    const squads = this.squads(ctx);
    if (squads.length >= SQUAD_MAX_COUNT) return null;
    const usedNames = new Set(squads.map((s) => s.name));
    const name = squadPresetNames(ctx.strings).find((n) => !usedNames.has(n)) ?? ctx.strings.get('ui.military.squad_numbered', { n: squads.length + 1 });
    this.selectName = name;
    return { type: 'CreateSquad', name };
  }

  disbandSquad(ctx: PanelContext, host?: FortressHost): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    if (host?.confirm !== undefined) {
      host.confirm('c_disband_squad', { squad: squad.name }, (yes) => {
        if (yes) host.submit({ type: 'DisbandSquad', squadId: squad.id });
      });
      return null;
    }
    // Without a dialog to ask through (a bare test host) the command goes as asked (§4.1).
    return { type: 'DisbandSquad', squadId: squad.id };
  }

  addMember(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad || squad.members.length >= SQUAD_MAX_SIZE) return null;
    const allSquads = this.squads(ctx);
    const assigned = new Set(allSquads.flatMap((s) => s.members));
    for (const id of dwarvesOf(ctx)) {
      if (assigned.has(id)) continue;
      const c = ctx.readers.entities.get(id, C.Creature);
      if (c && c.faction === 'fortress' && ctx.readers.entities.alive(id) && c.ageTicks >= ADULT_AGE_YEARS * TICKS_PER_YEAR) {
        return { type: 'SetSquadMembers', squadId: squad.id, members: [...squad.members, id] };
      }
    }
    return null;
  }

  removeMember(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad || squad.members.length === 0) return null;
    return { type: 'SetSquadMembers', squadId: squad.id, members: squad.members.slice(0, -1) };
  }

  cycleMode(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    const modes: ('off' | 'train' | 'active')[] = ['off', 'train', 'active'];
    const next = modes[(modes.indexOf(squad.mode) + 1) % modes.length] as 'off' | 'train' | 'active';
    return { type: 'SetSquadMode', squadId: squad.id, mode: next };
  }

  setMode(ctx: PanelContext, mode: 'off' | 'train' | 'active'): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    return { type: 'SetSquadMode', squadId: squad.id, mode };
  }

  /** The exact choices accepted by SetSquadEquipment; weapon classes come from content. */
  gearOptions(ctx: PanelContext, kind: 'weapon' | 'armor'): string[] {
    // A channel's class is not offered: a runecaster takes a channel whatever the squad prefers (25 § Channels).
    return kind === 'armor' ? ['any', 'metal', 'leather'] : ['any', ...new Set(ctx.registry.table<WeaponClassRow>('weapons').rows.flatMap((weapon) =>
      typeof weapon.weaponClass === 'string' && !(weapon.launcher !== undefined && weapon.launcher.ammo === undefined) ? [weapon.weaponClass] : []))];
  }

  /** 25 § Draughts: every draught a soldier drinks, in table order, for the squad's checklist. */
  draughtOptions(ctx: PanelContext): string[] {
    return ctx.registry.table<{ id: string; trigger: string }>('draughts').rows
      .filter((row) => row !== undefined && soldierTrigger(row.trigger)).map((row) => row.id);
  }

  /** The squad's list with one draught added at its end, or taken out. */
  toggleDraught(ctx: PanelContext, draughtId: string): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    const list = squad.equipment.draughts ?? [];
    const next = list.includes(draughtId) ? list.filter((d) => d !== draughtId) : [...list, draughtId];
    return { type: 'SetSquadEquipment', squadId: squad.id, equipment: { ...squad.equipment, draughts: next } };
  }

  toggleRanged(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    return { type: 'SetSquadEquipment', squadId: squad.id, equipment: { ...squad.equipment, ranged: !squad.equipment.ranged } };
  }

  /** `[u]`: every member takes the squad's kind of weapon, a master of another too, or each master keeps to his own (16 § Equipment). */
  toggleOneKind(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    // With any weapon there is no one kind to keep to.
    if (!squad || squad.equipment.weaponClass === 'any') return null;
    return { type: 'SetSquadEquipment', squadId: squad.id, equipment: { ...squad.equipment, oneKind: squad.equipment.oneKind !== true } as SquadWithId['equipment'] };
  }

  /** `[i]`: the squad's stance, `pursue` to `hold` and back (16 § Squads). */
  toggleStance(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    return { type: 'SetSquadStance', squadId: squad.id, stance: squad.stance === 'hold' ? 'pursue' : 'hold' };
  }

  clearStation(ctx: PanelContext): Command | null {
    const squad = this.selectedSquad(ctx);
    if (!squad) return null;
    return { type: 'SetSquadStation', squadId: squad.id, tile: null };
  }

  /** Whether the squad can stand on a tile: the check the station and patrol commands make. */
  canStand(ctx: PanelContext, tile: TileIndex): boolean {
    return ctx.readers.pathing.passable(tile, 'walker');
  }

  /** Set the station; false when the tile cannot be stood on (nothing is sent, the pick stays armed). */
  setStation(ctx: PanelContext, tile: TileIndex, host?: FortressHost): boolean {
    const squad = this.selectedSquad(ctx);
    if (!squad) return true;
    if (!this.canStand(ctx, tile)) return false;
    if (host !== undefined) host.submit({ type: 'SetSquadStation', squadId: squad.id, tile });
    else ctx.submit({ type: 'SetSquadStation', squadId: squad.id, tile });
    return true;
  }

  /** Open one of the lists, or say why it would be empty (D-U4). */
  openChoice(ctx: PanelContext, kind: ChoiceKind): void {
    const squad = this.selectedSquad(ctx);
    const strings = ctx.strings;
    if (!squad) {
      ctx.notice?.(militaryNoSquad(ctx));
      return;
    }
    this.memberChoice = { kind, selected: kind === 'weapon' || kind === 'armor' ? Math.max(0, this.gearOptions(ctx, kind).indexOf(kind === 'weapon' ? squad.equipment.weaponClass : squad.equipment.armor)) : 0, scroll: 0, marks: new Marks(), hold: new CursorHold() };
    let why: string | null = null;
    if (kind === 'add' && squad.members.length >= SQUAD_MAX_SIZE) why = strings.get('ui.military.squad_full', { squad: squad.name, max: SQUAD_MAX_SIZE });
    else if (kind === 'barracks' && this.barracksZones(ctx).length === 0) why = strings.get('ui.military.no_barracks');
    else if (kind === 'draughts' && this.draughtOptions(ctx).length === 0) why = strings.get('ui.military.no_draughts');
    else if (this.memberCandidates(ctx).length === 0) why = strings.get(kind === 'add' ? 'ui.military.no_candidates' : 'ui.military.no_members', { squad: squad.name });
    if (why !== null) {
      this.memberChoice = null;
      ctx.notice?.(why);
    }
  }

  /** Every barracks zone, in zone order. */
  barracksZones(ctx: PanelContext): EntityId[] {
    return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').zonesOfType('barracks') : [];
  }

  /**
   * The barracks the squad trains at when none is assigned (16 § Training): the one it last trained
   * at while that zone stands, else the first barracks; 0 with none. Read from the zones, so a zone
   * made while paused shows at once.
   */
  defaultBarracks(ctx: PanelContext, squad: SquadWithId): EntityId {
    const zones = this.barracksZones(ctx);
    return zones.includes(squad.barracksZoneId) ? squad.barracksZoneId : zones[0] ?? 0;
  }

  /** The barracks zone whose `squad` setting names this squad, or 0. */
  assignedBarracks(ctx: PanelContext, squadId: EntityId): EntityId {
    if (!ctx.readers.has('14')) return 0;
    const b = ctx.readers.of<BuildingsReader>('14');
    return this.barracksZones(ctx).find((z) => b.zone(z)?.settings['squad'] === squadId) ?? 0;
  }

  /** How many more dwarves the squad takes. */
  freeSlots(ctx: PanelContext): number {
    const squad = this.selectedSquad(ctx);
    return squad ? Math.max(0, SQUAD_MAX_SIZE - squad.members.length) : 0;
  }

  /** `Space` in an add or remove list: mark the row; an add list takes no more marks than free places. */
  toggleMark(ctx: PanelContext, index?: number): boolean {
    const choice = this.memberChoice;
    if (!choice || (choice.kind !== 'add' && choice.kind !== 'remove')) return false;
    const id = this.memberCandidates(ctx)[index ?? choice.selected];
    if (id === undefined) return true;
    if (choice.kind === 'add' && !choice.marks.has(id) && choice.marks.size >= this.freeSlots(ctx)) {
      ctx.notice?.(ctx.strings.get('ui.military.no_room', { free: this.freeSlots(ctx) }));
      return true;
    }
    choice.marks.toggle(id);
    return true;
  }

  /** `*`: mark every row (as many as the squad has room for), or none when that many are marked. */
  markAll(ctx: PanelContext): void {
    const choice = this.memberChoice;
    if (!choice || (choice.kind !== 'add' && choice.kind !== 'remove')) return;
    const rows = this.memberCandidates(ctx);
    const reach = choice.kind === 'add' ? rows.slice(0, this.freeSlots(ctx)) : rows;
    if (choice.marks.size >= reach.length) choice.marks.clear();
    else {
      choice.marks.clear();
      choice.marks.all(reach);
      if (reach.length < rows.length) ctx.notice?.(ctx.strings.get('ui.military.no_room', { free: reach.length }));
    }
  }

  /**
   * `Enter`: every marked row, or the cursor's with none marked. One `SetSquadMembers` for an add
   * or a remove; `SetSquadLeader`; or the `SetZoneSetting`s that move the squad's barracks.
   */
  commitChoice(ctx: PanelContext, index?: number): Command[] {
    const squad = this.selectedSquad(ctx);
    const choice = this.memberChoice;
    if (!squad || !choice) return [];
    const rows = this.memberCandidates(ctx);
    const at = rows[index ?? choice.selected];
    this.memberChoice = null;
    if (choice.kind === 'weapon' || choice.kind === 'armor') {
      const value = at === undefined ? undefined : this.gearOptions(ctx, choice.kind)[at];
      if (value === undefined) return [];
      return [{ type: 'SetSquadEquipment', squadId: squad.id, equipment: { ...squad.equipment, ...(choice.kind === 'weapon' ? { weaponClass: value } : { armor: value as 'any' | 'metal' | 'leather' }) } }];
    }
    if (choice.kind === 'draughts') {
      const draught = at === undefined ? undefined : this.draughtOptions(ctx)[at];
      const cmd = draught === undefined ? null : this.toggleDraught(ctx, draught);
      return cmd === null ? [] : [cmd];
    }
    if (choice.kind === 'leader') return at === undefined ? [] : [{ type: 'SetSquadLeader', squadId: squad.id, leaderId: at }];
    if (choice.kind === 'barracks') {
      if (at === undefined) return [];
      // One barracks per squad: the zone it had lets go, the chosen one (0: none) takes it.
      const out: Command[] = [];
      for (const zone of this.barracksZones(ctx)) {
        const b = ctx.readers.of<BuildingsReader>('14');
        if (zone !== at && b.zone(zone)?.settings['squad'] === squad.id) out.push({ type: 'SetZoneSetting', zoneId: zone, key: 'squad', value: 0 });
      }
      if (at !== 0) out.push({ type: 'SetZoneSetting', zoneId: at, key: 'squad', value: squad.id });
      return out;
    }
    const picked = choice.marks.size > 0 ? choice.marks.list(rows) : at === undefined ? [] : [at];
    if (picked.length === 0) return [];
    const members = choice.kind === 'add' ? [...squad.members, ...picked].slice(0, SQUAD_MAX_SIZE) : squad.members.filter((m) => !picked.includes(m));
    if (choice.kind === 'remove') this.sayKit(ctx, squad.name, picked);
    // 17 § Player-facing behavior: the Chief medic in a squad has a price.
    const cost = choice.kind === 'add' ? chiefMedicJoins(ctx, picked.filter((id) => members.includes(id)), squad.name) : null;
    if (cost !== null) ctx.notice?.(cost);
    return [{ type: 'SetSquadMembers', squadId: squad.id, members }];
  }

  /** What becomes of the squad's kit when these members leave it (16 § Equipment): who keeps it for now, else that it is put down. */
  private sayKit(ctx: PanelContext, squad: string, ids: readonly EntityId[]): void {
    if (!ctx.readers.has('16')) return;
    const combat = ctx.readers.of<CombatReader>('16');
    const kept = (what: KitKept): EntityId[] => ids.filter((id) => kitKept(ctx.readers, combat.alert(), id, combat.targetOf(id)) === what);
    const all = kept('all');
    const worn = all.length > 0 ? [] : kept('worn');
    const who = all.length > 0 ? all : worn.length > 0 ? worn : ids;
    const names = who.map((id) => shortDwarfName(ctx.readers.entities.get(id, C.Creature)?.name ?? '')).join(', ');
    // What a leaver bears by order is no kit of the squad's and stays with it (16 § Bearing an artifact).
    const bears = ids.some((id) => combat.borneBy(id).length > 0) ? ` ${ctx.strings.get('ui.military.kit_borne')}` : '';
    ctx.notice?.(`${ctx.strings.get(all.length > 0 ? 'ui.military.kit_kept' : worn.length > 0 ? 'ui.military.kit_worn' : 'ui.military.kit_down', { names, squad })}${bears}`);
  }

  /** `[S-n]`: the `text_input` dialog, then `RenameSquad`. */
  rename(ctx: PanelContext): void {
    const squad = this.selectedSquad(ctx);
    if (!squad) {
      ctx.notice?.(ctx.strings.get('ui.military.no_squad'));
      return;
    }
    ctx.prompt?.({ title: ctx.strings.get('ui.military.rename_title', { squad: squad.name }), value: squad.name, maxLength: SQUAD_NAME_MAX_CHARS }, (text) => {
      if (text !== null && text !== squad.name) ctx.submit({ type: 'RenameSquad', squadId: squad.id, name: text });
    });
  }

  /** The open list's rows, its cursor on the one it stood on: a dwarf who dies or comes moves the others. */
  memberCandidates(ctx: PanelContext): number[] {
    const rows = this.candidates(ctx);
    if (this.memberChoice !== null) this.memberChoice.hold.follow(this.memberChoice, rows);
    return rows;
  }

  private candidates(ctx: PanelContext): number[] {
    const squad = this.selectedSquad(ctx);
    if (!squad || !this.memberChoice) return [];
    if (this.memberChoice.kind === 'remove' || this.memberChoice.kind === 'leader') return [...squad.members];
    if (this.memberChoice.kind === 'weapon' || this.memberChoice.kind === 'armor') return this.gearOptions(ctx, this.memberChoice.kind).map((_value, index) => index);
    if (this.memberChoice.kind === 'draughts') return this.draughtOptions(ctx).map((_value, index) => index);
    // The picker lists the barracks by their number, as the zone menu does (14 § Names and numbers).
    if (this.memberChoice.kind === 'barracks') {
      const zones = this.barracksZones(ctx);
      return [0, ...(zones.length === 0 ? zones : zonesByNumber(ctx.readers.of<BuildingsReader>('14'), zones))];
    }
    const assigned = new Set(this.squads(ctx).flatMap((s) => s.members));
    return dwarvesOf(ctx).filter((id) => {
      const c = ctx.readers.entities.get(id, C.Creature);
      return c?.faction === 'fortress' && c.ageTicks >= ADULT_AGE_YEARS * TICKS_PER_YEAR && ctx.readers.entities.alive(id) && !assigned.has(id);
    });
  }

  /** Add a patrol point; false when the tile cannot be stood on (nothing is sent, the pick stays armed). */
  setPatrol(ctx: PanelContext, tile: TileIndex, host?: FortressHost): boolean {
    const squad = this.selectedSquad(ctx);
    if (!squad) return true;
    if (!this.canStand(ctx, tile)) return false;
    const cmd: Command = { type: 'SetSquadPatrol', squadId: squad.id, tiles: [...(squad.patrol ?? []), tile] };
    if (host) host.submit(cmd);
    else ctx.submit(cmd);
    return true;
  }

  setOrderTarget(ctx: PanelContext, tile: TileIndex, host?: FortressHost): boolean {
    const squad = this.selectedSquad(ctx);
    if (!squad) return false;
    const dwarves = new Set(dwarvesOf(ctx));
    // A kill order takes the most hostile creature on the tile: a raider before a wild animal, and
    // a fortress creature (a dog fighting the raider it stands on) only when it is alone there.
    const rank = (id: EntityId): number => {
      const faction = ctx.readers.entities.get(id, C.Creature)?.faction ?? '';
      return faction.startsWith('hostile') ? 0 : faction === 'wild' ? 1 : faction === 'fortress' ? 3 : 2;
    };
    const here = creaturesAt(ctx.readers, tile);
    const target = this.settingKill
      ? here.reduce<EntityId | undefined>((best, id) => (best === undefined || rank(id) < rank(best) ? id : best), undefined)
      : here.find((id) => dwarves.has(id));
    if (target === undefined) return false;
    const order = this.settingKill ? { kind: 'kill', targetId: target } : { kind: 'follow', dwarfId: target };
    const cmd: Command = { type: 'SquadOrder', squadId: squad.id, order };
    if (host) host.submit(cmd);
    else ctx.submit(cmd);
    // 16 § Squads: a kill order puts a squad that is off duty on duty until its kills are done; its
    // unarmed members stay back, and the status line names them when the order is given. A squad on
    // duty takes the order whole, and the line warns of its unarmed members.
    const up = squad.members.filter((id) => !isDown(ctx, id));
    const unarmed = up.filter((id) => heldWeapon(ctx.readers, ctx.registry, id) === 0);
    const names = unarmed.map((id) => shortDwarfName(ctx.readers.entities.get(id, C.Creature)?.name ?? '')).join(', ');
    // An order that cannot start says why, before anything else.
    const held = this.settingKill ? killHeldText(ctx, squad, killers(ctx, squad), target) : null;
    // Who has a launcher and nothing to shoot (T-1597): it stays as the unarmed do, or goes to club with it.
    const dry = this.settingKill ? outOfAmmo(ctx, up) : [];
    const called = calledForKill(ctx, squad);
    if (held !== null) ctx.notice?.(held);
    else if (dry.length > 0 && called && !up.some((id) => readyToKill(ctx, id))) {
      ctx.notice?.(ctx.strings.get('ui.military.kill_dry_all', { squad: squad.name, ammo: dry.map((d) => ammoWord(ctx.registry, d.ammo)).join(', ') }));
    } else if (dry.length > 0 && unarmed.length === 0) {
      ctx.notice?.(ctx.strings.get(called ? 'ui.military.kill_dry' : 'ui.military.kill_dry_go', {
        ammo: dry.map((d) => ammoWord(ctx.registry, d.ammo)).join(', '),
        names: dry.flatMap((d) => d.ids).map((id) => shortDwarfName(ctx.readers.entities.get(id, C.Creature)?.name ?? '')).join(', '),
      }));
    }
    else if (this.settingKill && unarmed.length > 0 && !calledForKill(ctx, squad)) {
      ctx.notice?.(ctx.strings.get('ui.military.kill_unarmed_go', { squad: squad.name, n: unarmed.length, names }));
    } else if (this.settingKill && unarmed.length > 0) {
      ctx.notice?.(unarmed.length === up.length ? ctx.strings.get('ui.military.kill_unarmed_all', { squad: squad.name })
        : ctx.strings.get('ui.military.kill_unarmed', { n: unarmed.length, names }));
    } else if (this.settingKill && squad.mode === 'off' && ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').alert() === 'calm') {
      ctx.notice?.(ctx.strings.get('ui.military.kill_on_duty', { squad: squad.name }));
    }
    return true;
  }

  /** Set the alert, asking first when {@link lowerAlertQuestion} has a question. */
  setAlert(ctx: PanelContext, level: Alert, submit: (cmd: Command) => void): void {
    const from: Alert = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16').alert() : 'calm';
    const cmd: Command = { type: 'SetAlert', level };
    const ask = lowerAlertQuestion(ctx, from, level);
    if (ask === null) submit(cmd);
    else confirmThen(ctx, ask.id, ask.params, () => submit(cmd));
  }

  key(ctx: PanelContext, press: KeyPress, host?: FortressHost): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const k = press.key;
    const up = k === 'ArrowUp' || k === '↑';
    const down = k === 'ArrowDown' || k === '↓';
    // While the panel waits for a tile or a creature, the arrows move the map cursor.
    if ((up || down) && (this.settingStation || this.settingPatrol || this.settingKill || this.settingFollow)) return false;
    // The panel's letters come before the panel letters; kill stays on `Shift` (`[S-k]`, D-253).
    const letter = accel(ctx, press);
    const submit = (cmd: Command | null): boolean => {
      if (cmd !== null) {
        if (host !== undefined) host.submit(cmd);
        else ctx.submit(cmd);
        return true;
      }
      return false;
    };

    if (this.memberChoice) {
      const candidates = this.memberCandidates(ctx);
      if (up || down) {
        this.memberChoice.selected = Math.max(0, Math.min(candidates.length - 1, this.memberChoice.selected + (up ? -1 : 1)));
        return true;
      }
      if (k === ' ' || k === 'Space') return this.toggleMark(ctx);
      if (k === '*') { this.markAll(ctx); return true; }
      if (k === 'Enter') {
        for (const cmd of this.commitChoice(ctx)) submit(cmd);
        return true;
      }
      // The list is modal within the panel: the squad's keys, whose rows it covers, wait. What still stands over it works: the alert,
      // a new squad, disband.
      if (!['1', '2', '3', '+'].includes(k) && letter !== 'x') return k.length === 1;
    }

    if (up || down) {
      this.move(up ? -1 : 1, ctx);
      return true;
    }
    // The squad's lines scroll a page while some are out of view; the arrows stay the squad list's.
    if ((k === 'PageUp' || k === 'PageDown') && scrollKey(this.detail, press)) return true;

    // Every key of the squad below needs one: with none, the key says so and does nothing else.
    if (letter !== '' && 'scblnypkfqmotvarwgjuxdi'.includes(letter) && this.selectedSquad(ctx) === undefined) {
      ctx.notice?.(militaryNoSquad(ctx));
      return true;
    }

    // Alert setting keys: 1 (calm), 2 (watchful), 3 or h (hearth); lowering it under a threat asks first.
    const level: Alert | null = k === '1' ? 'calm' : k === '2' ? 'watchful' : k === '3' || letter === 'h' ? 'hearth' : null;
    if (level !== null) {
      this.setAlert(ctx, level, (cmd) => { submit(cmd); });
      return true;
    }

    // New squad / disband
    if (k === '+') {
      // §4.1: the squad limit says so instead of doing nothing.
      if (submit(this.newSquad(ctx))) return true;
      ctx.notice?.(ctx.strings.get('ui.status.squad_limit', { max: SQUAD_MAX_COUNT }));
      return true;
    }
    if (letter === 'x') {
      const cmd = this.disbandSquad(ctx, host);
      if (cmd) submit(cmd);
      return true;
    }

    // Squad details actions
    if (letter === 's') {
      this.arm(ctx, 'station');
      return true;
    }
    if (letter === 'c') return submit(this.clearStation(ctx));
    // U-06: the leader, the barracks and the squad's name (D-253: before the panel letters).
    if (letter === 'l') { this.openChoice(ctx, 'leader'); return true; }
    if (letter === 'b') { this.openChoice(ctx, 'barracks'); return true; }
    if (letter === 'n') { this.rename(ctx); return true; }
    // U-03: `[S-p]` is "add" now, so clearing the patrol moved to `[y]`.
    if (letter === 'y') {
      const squad = this.selectedSquad(ctx);
      return submit(squad ? { type: 'SetSquadPatrol', squadId: squad.id, tiles: [] } : null);
    }
    if (letter === 'p') { this.arm(ctx, 'patrol'); return true; }
    if (letter === 'k') { this.arm(ctx, 'kill'); return true; }
    if (letter === 'f') { this.arm(ctx, 'follow'); return true; }
    if (letter === 'q') {
      const squad = this.selectedSquad(ctx);
      return submit(squad ? { type: 'SquadOrder', squadId: squad.id, order: { kind: 'cancel' } } : null);
    }
    if (letter === 'm') return this.changeMode(ctx, 'next', host);
    if (letter === 'o') return this.changeMode(ctx, 'off', host);
    if (letter === 't') return this.changeMode(ctx, 'train', host);
    if (letter === 'v') return this.changeMode(ctx, 'active', host);
    if (letter === 'a') { this.openChoice(ctx, 'add'); return true; }
    if (letter === 'r') { this.openChoice(ctx, 'remove'); return true; }
    if (letter === 'w') { this.openChoice(ctx, 'weapon'); return true; }
    if (letter === 'g') { this.openChoice(ctx, 'armor'); return true; }
    if (letter === 'j') return submit(this.toggleRanged(ctx));
    if (letter === 'u') return submit(this.toggleOneKind(ctx));
    if (letter === 'i') return submit(this.toggleStance(ctx));
    if (letter === 'd' && press.shift) { this.openChoice(ctx, 'draughts'); return true; }

    return false;
  }
}

export function drawMilitaryPanel(
  s: Surface,
  rect: Rect,
  panel: MilitaryPanel,
  ctx: PanelContext,
  host?: FortressHost,
): void {
  const t = s.theme;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  let row = rect.row;

  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
  const currentAlert: Alert = combat ? combat.alert() : 'calm';

  const alertStr = ctx.strings.get('ui.military.alert', { level: ctx.strings.get(`ui.military.alert_level.${currentAlert}`) });
  label(s, col, row, alertStr, { fg: currentAlert === 'hearth' ? t.danger : currentAlert === 'watchful' ? t.alert : t.good, width });
  // Graphics mode: the alert's picture before its line (danger, alert, or the military's own when calm).
  cellIcon(s, rect.col, row, currentAlert === 'hearth' ? 'icon:log/danger' : currentAlert === 'watchful' ? 'icon:log/alert' : 'icon:panel/military');
  row += 1;
  captionButtons(s, col, row, ctx.strings.get('ui.military.alert_keys'), [
    () => panel.setAlert(ctx, 'calm', (cmd) => ctx.submit(cmd)),
    () => panel.setAlert(ctx, 'watchful', (cmd) => ctx.submit(cmd)),
    () => panel.setAlert(ctx, 'hearth', (cmd) => ctx.submit(cmd)),
  ], { width });
  row += 1;
  // One line says what the current alert does, and under Calm who does not work; it wraps whole.
  // Those who are out with a raid of the hall's are not here to leave their work.
  const here = panel.squads(ctx).map((sq) => ({ ...sq, members: sq.members.filter((id) => !ctx.readers.entities.has(id, C.Away)) }));
  for (const line of wrapText(alertLine(ctx.strings, currentAlert, here, alertDoors(ctx.readers)), width, Infinity)) {
    label(s, col, row, line, { fg: t.dim, width, keys: false });
    row += 1;
  }
  // 16 § Squads (T-1534): a squad on `pursue` leaves the shut doors for a foe it sees.
  const chasing = currentAlert === 'hearth' ? panel.squads(ctx).filter((sq) => sq.members.length > 0 && sq.stance !== 'hold') : [];
  if (chasing.length > 0) {
    const squads = listText(ctx.strings, chasing.map((sq) => sq.name), 'and');
    for (const line of wrapHang(ctx.strings.get(chasing.length === 1 ? 'ui.military.hearth_chases' : 'ui.military.hearth_chases.many', { squads }), width, 2)) {
      label(s, col, row, line, { fg: t.alert, width });
      row += 1;
    }
  }
  // 19 § Hearth alert retreat: the civilians the alert finds no shelter for keep working, as under a watchful alert.
  const unsheltered = currentAlert === 'hearth' && ctx.readers.has('10') ? ctx.readers.of<{ unsheltered(): EntityId[] }>('10').unsheltered().length : 0;
  if (unsheltered > 0) {
    const hall = ctx.readers.has('14') && ctx.readers.of<BuildingsReader>('14').hearthHallTiles().length > 0;
    for (const line of wrapHang(ctx.strings.get(hall ? 'ui.military.no_shelter_reach' : 'ui.military.no_shelter_wagon', { n: unsheltered }), width, 2)) {
      label(s, col, row, line, { fg: t.alert, width });
      row += 1;
    }
  }
  // 19 § Hearth alert retreat: the sheltered civilians and the soldiers on duty the locked doors keep from their drink or food.
  for (const need of SHUT_NEEDS) {
    for (const line of cutOffLines(ctx, need).flatMap((text) => wrapHang(text, width, 2))) {
      label(s, col, row, line, { fg: t.alert, width });
      row += 1;
    }
  }

  // T-1819: whether whoever bleeds in the shelter can be bandaged there, before the doors are locked and after.
  const cloth = shelterCloth(ctx.readers);
  if (cloth !== 'inside') {
    const doors = alertDoors(ctx.readers);
    const key = `ui.military.cloth.${cloth === 'none' ? 'none' : doors === 'none' ? 'away' : doors === 'held' && currentAlert !== 'calm' ? 'shut_out' : 'outside'}`;
    for (const line of wrapHang(ctx.strings.get(key), width, 2)) {
      label(s, col, row, line, { fg: currentAlert === 'calm' ? t.dim : t.alert, width });
      row += 1;
    }
  }

  // Squads header
  label(s, col, row, ctx.strings.get('ui.military.squads'), { fg: t.key, width });
  row += 1;

  const squads = panel.squads(ctx);
  // Q13: the table's header takes a row, so the list is one row taller than its squads.
  const listHeight = Math.min(SQUAD_MAX_COUNT, squads.length) + 1;
  if (squads.length === 0) {
    label(s, col, row, ctx.strings.get('ui.military.no_squads'), { fg: t.dim, width });
    // What a first squad needs (the measured rule: iron spears and a kill order hold off boars; clubs do not).
    label(s, col, row + 1, ctx.strings.get('ui.military.no_squads_tip1'), { fg: t.dim, width, keys: false });
    label(s, col, row + 2, ctx.strings.get('ui.military.no_squads_tip2'), { fg: t.dim, width, keys: false });
  } else table(
    s,
    { col, row, cols: width, rows: listHeight },
    [
      { title: ctx.strings.get('ui.military.col.squad'), width: 18 },
      { title: ctx.strings.get('ui.military.col.size'), width: 6 },
      { title: ctx.strings.get('ui.military.col.mode'), width: 8 },
    ],
    squads.map((sq) => [
      sq.name,
      `${sq.members.length}/${SQUAD_MAX_SIZE}`,
      modeText(ctx.strings, currentAlert, sq.mode, 'cell'),
    ]),
    panel.list,
    (idx) => { panel.list.selected = idx; }
  );
  // Graphics mode: each squad's weapon as a picture in the blank cell before its row.
  if (squads.length > 0) listIcons(s, rect.col, row + 1, listHeight - 1, panel.list.scroll, squads.length, (index) => weaponIcon(squads[index]?.equipment.weaponClass ?? 'any'));
  row += listHeight + (squads.length === 0 ? 2 : 0);

  // [+] new squad  [x] disband
  captionButtons(s, col, row, ctx.strings.get('ui.military.squad_keys'), [
    () => {
      const cmd = panel.newSquad(ctx);
      if (cmd) ctx.submit(cmd);
      else ctx.notice?.(ctx.strings.get('ui.status.squad_limit', { max: SQUAD_MAX_COUNT }));
    },
    () => { panel.disbandSquad(ctx, host); },
  ], { width });
  row += 1;

  const squad = panel.selectedSquad(ctx);
  if (!squad) { panel.detailOf(0, null); return; }

  if (panel.memberChoice) {
    panel.detailOf(squad.id, null);
    drawChoice(s, rect, row, panel, ctx);
    return;
  }

  // The squad's lines take the rows left and scroll as a whole when they do not fit, so the panel
  // lays itself out in the rows it is given (24 § Fortress screen layout: it never stands beside
  // the map because a squad's lines grew).
  const detail = { col: rect.col, row, cols: rect.cols, rows: rect.row + rect.rows - row };
  panel.detailOf(squad.id, detail.rows > 0 ? detail : null);
  scrolledBody(s, detail, panel.detail, (on, all) => drawSquadLines(on, all, squad, panel, ctx, currentAlert, host));
}

/** A click on `[j] ranged`, or on the `[j]` of a line that names it: as the key. */
function toggleRanged(ctx: PanelContext, panel: MilitaryPanel): void {
  const cmd = panel.toggleRanged(ctx);
  if (cmd) ctx.submit(cmd);
}

/**
 * The selected squad's lines, from its name's rule down to its stance, drawn from `rect`'s top (its
 * first column the blank cell for pictures); returns the row after the last.
 */
function drawSquadLines(s: Surface, rect: Rect, squad: SquadWithId, panel: MilitaryPanel, ctx: PanelContext, currentAlert: Alert, host?: FortressHost): number {
  const t = s.theme;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  let row = rect.row;

  // Selected squad header: ── Name ─────────────
  separator(s, col, row, width, squad.name);
  row += 1;

  // Leader line: Leader Halvar Grimshield (Warden)
  let leaderText = ctx.strings.get('ui.military.none');
  if (squad.leaderId !== 0) {
    const leaderCreature = ctx.readers.entities.get(squad.leaderId, C.Creature);
    const leaderTitle = ctx.readers.entities.get(squad.leaderId, C.Title)?.title;
    const name = leaderCreature?.name ?? ctx.strings.get('ui.military.a_leader');
    leaderText = withPortrait(s, ctx, squad.leaderId, leaderTitle ? `${name} (${leaderTitle.charAt(0).toUpperCase() + leaderTitle.slice(1)})` : name);
  }
  const leaderLine = ctx.strings.get('ui.military.leader', { leader: leaderText });
  label(s, col, row, leaderLine, { width });
  if (squad.leaderId !== 0) markLinePortraits(s, ctx, col, row, leaderLine, width, [squad.leaderId], { at: 0 });
  row += 1;
  captionButtons(s, col, row, ctx.strings.get('ui.military.leader_keys'), [() => panel.openChoice(ctx, 'leader'), () => panel.rename(ctx)], { width });
  row += 1;

  // Under Watch or Hearth every squad is treated as active (16 § Squads): the line says so.
  for (const part of wrapHang(modeText(ctx.strings, currentAlert, squad.mode, 'line'), width, 2)) {
    label(s, col, row, part, { width });
    row += 1;
  }
  // 16 § Squads, Standing down: the alert is calm again and a foe is still about.
  const kept = currentAlert === 'calm' && squad.modeBefore !== undefined && squad.members.length > 0 ? ctx.strings.get('ui.military.mode_kept') : '';
  for (const part of kept === '' ? [] : wrapHang(kept, width, 2)) {
    label(s, col, row, part, { fg: t.alert, width });
    row += 1;
  }
  captionButtons(s, col, row, ctx.strings.get('ui.military.mode_keys'), [
    () => panel.changeMode(ctx, 'off', host),
    () => panel.changeMode(ctx, 'train', host),
    () => panel.changeMode(ctx, 'active', host),
  ], { width });
  row += 1;
  // 16 § Squads: a member of a squad on Train works no job, with or without a barracks to drill at; the line under the mode's keys says so.
  const atHome = squad.members.filter((id) => !ctx.readers.entities.has(id, C.Away)).length;
  if (squad.mode === 'train' && atHome > 0) {
    const noBarracks = panel.assignedBarracks(ctx, squad.id) === 0 && panel.defaultBarracks(ctx, squad) === 0;
    const cost = ctx.strings.get(noBarracks ? 'ui.military.train_cost_no_barracks' : 'ui.military.train_cost', { n: atHome });
    for (const line of wrapHang(cost, width, 2)) {
      label(s, col, row, line, { fg: noBarracks ? t.alert : t.dim, width });
      row += 1;
    }
  }

  // Members line: Members Halvar G., Einar R.
  const memberNames = squad.members.map((mid) => {
    const c = ctx.readers.entities.get(mid, C.Creature);
    const mark = channelMark(ctx, mid);
    return c ? `${withPortrait(s, ctx, mid, shortDwarfName(c.name))}${mark === '' ? '' : ` ${mark}`}`.replaceAll(' ', HOLD) : '?';
  });
  const membersStr = memberNames.length > 0 ? memberNames.join(', ') : ctx.strings.get('ui.military.none');
  // The members wrap under the caption, so every name is read.
  const portraitAt = { at: 0 };
  const shown = squad.members.filter((mid) => ctx.readers.entities.has(mid, C.Creature));
  for (const part of wrapHang(ctx.strings.get('ui.military.members', { list: membersStr }), width, 2)) {
    label(s, col, row, part, { width });
    if (s.mode === 'graphics') markLinePortraits(s, ctx, col, row, part, width, shown, portraitAt);
    row += 1;
  }
  captionButtons(s, col, row, ctx.strings.get('ui.military.members_keys'), [() => panel.openChoice(ctx, 'add'), () => panel.openChoice(ctx, 'remove')], { width });
  row += 1;
  // What the members are doing now: at their post, on the way, eating, down (16 § Squads).
  const status = squadStatus(ctx, squad);
  if (status !== null) {
    for (const part of wrapHang(status.text, width, 2)) {
      label(s, col, row, part, { fg: status.alert ? t.alert : t.text, width, keys: false });
      row += 1;
    }
  }
  const ground = gaveGroundText(ctx, squad);
  for (const part of ground === '' ? [] : wrapHang(ground, width, 2)) {
    label(s, col, row, part, { fg: t.alert, width, keys: false });
    row += 1;
  }
  // What the members hold, and what to do when the stock has no weapon for them.
  const armed = armedLines(ctx, squad);
  if (armed !== null) {
    for (const part of wrapHang(armed.text, width, 2)) {
      label(s, col, row, part, { fg: armed.alert ? t.alert : t.text, width, keys: false });
      row += 1;
    }
    for (const stock of [...(armed.stock === null ? [] : [armed.stock]), ...armed.ammo]) {
      // `[Esc] [o]` is the way to Orders from here (Military binds `o` itself): a click on the line opens Orders; `[j]` is the squad's own.
      for (const part of wrapHang(stock, width, 2)) {
        s.hit({ col, row, cols: Math.min(width, Array.from(part).length), rows: 1 }, () => ctx.openPanel('orders'));
        captionButtons(s, col, row, part, keyCells(s, part, { width }).map((cell) => () => (cell.key === 'j' ? toggleRanged(ctx, panel) : ctx.openPanel('orders'))), { fg: t.alert, width });
        row += 1;
      }
    }
  }
  const green = greenArchersText(ctx, squad);
  for (const part of green === '' ? [] : wrapHang(green, width, 2)) {
    label(s, col, row, part, { fg: t.alert, width, keys: false });
    row += 1;
  }
  const keeps = squadToolsText(ctx, squad.members);
  for (const part of keeps === '' ? [] : wrapHang(keeps, width, 3)) {
    label(s, col, row, part, { fg: t.alert, width, keys: false });
    row += 1;
  }

  // Separate rows keep the dropdown marks and ranged control visible in a narrow sidebar.
  const rangedGlyph = squad.equipment.ranged ? '■' : '□';
  label(s, col, row, ctx.strings.get('ui.military.weapon', { value: squad.equipment.weaponClass }), { width });
  s.hit({ col: col + 5, row, cols: width - 5, rows: 1 }, () => panel.openChoice(ctx, 'weapon'));
  // Graphics mode: the gear lines' pictures, the weapon's before "Gear", the others in their indent.
  cellIcon(s, rect.col, row, weaponIcon(squad.equipment.weaponClass));
  row += 1;
  label(s, col, row, ctx.strings.get('ui.military.armor', { value: squad.equipment.armor }), { width });
  s.hit({ col: col + 2, row, cols: width - 2, rows: 1 }, () => panel.openChoice(ctx, 'armor'));
  cellIcon(s, col, row, 'icon:skill/armor_use');
  row += 1;
  label(s, col, row, ctx.strings.get('ui.military.ranged', { mark: rangedGlyph }), { width });
  cellIcon(s, col, row, 'icon:skill/bow');
  s.hit({ col: col + 2, row, cols: width - 2, rows: 1 }, () => toggleRanged(ctx, panel));
  row += 1;
  // 16 § Equipment, his own weapon: the choice, and under it who keeps to another kind.
  if (squad.equipment.weaponClass !== 'any') {
    label(s, col, row, ctx.strings.get('ui.military.one_kind', { mark: squad.equipment.oneKind === true ? '■' : '□' }), { width });
    s.hit({ col: col + 2, row, cols: width - 2, rows: 1 }, () => {
      const cmd = panel.toggleOneKind(ctx);
      if (cmd) ctx.submit(cmd);
    });
    row += 1;
  }
  for (const part of ownKindLines(ctx, squad).flatMap((line) => wrapHang(line, width, 4))) {
    label(s, col, row, part, { fg: t.dim, width, keys: false });
    row += 1;
  }
  // 25 § Draughts: the squad's ordered list; each member carries one of each.
  const listed = (squad.equipment.draughts ?? []).map((d) => ctx.registry.table<{ id: string; name: string }>('items').byId(d)?.name ?? d);
  // The list wraps under its caption, so every draught on it is read.
  const draughtsText = ctx.strings.get('ui.military.draughts', { list: listed.length === 0 ? ctx.strings.get('ui.military.draughts_none') : listed.join(', ') });
  const firstDraught = squad.equipment.draughts?.[0];
  if (firstDraught !== undefined) cellIcon(s, col, row, itemIcon(ctx.registry, firstDraught));
  for (const part of wrapHang(draughtsText, width, 4)) {
    label(s, col, row, part, { width });
    s.hit({ col: col + 2, row, cols: width - 2, rows: 1 }, () => panel.openChoice(ctx, 'draughts'));
    row += 1;
  }

  // Station line: Station (60,28,z31) [s] set [c]lear
  const map = ctx.readers.map;
  let stationStr = ctx.strings.get('ui.military.none');
  if (squad.station !== null) {
    const sx = squad.station % map.w;
    const sy = Math.floor(squad.station / map.w) % map.h;
    const sz = Math.floor(squad.station / (map.w * map.h));
    stationStr = `(${sx},${sy},z${sz})`;
  }
  const stText = panel.settingStation ? ctx.strings.get('ui.military.click_tile') : stationStr;
  label(s, col, row, ctx.strings.get('ui.military.station', { station: stText }), { fg: panel.settingStation ? t.value : t.text, width });
  cellIcon(s, rect.col, row, 'icon:overlay/squad_stations');
  row += 1;
  captionButtons(s, col, row, ctx.strings.get('ui.military.station_keys'), [
    () => panel.arm(ctx, 'station'),
    squad.station === null ? null : () => {
      const cmd = panel.clearStation(ctx);
      if (cmd) ctx.submit(cmd);
    },
  ], { width });
  row += 1;
  // A station the members cannot walk to: the alert's locked doors, or no path at all.
  const reach = panel.settingStation ? 'reach' : stationReach(ctx, squad);
  if (reach !== 'reach') {
    for (const part of wrapHang(ctx.strings.get(reach === 'locked' ? 'ui.military.station_locked_out' : 'ui.military.station_no_path'), width, 2)) {
      label(s, col, row, part, { fg: t.alert, width });
      row += 1;
    }
  }
  // 16 § Squads: archers with nobody before them strike with their bows once a foe is at hand.
  if (!panel.settingStation && archersAlone(ctx.readers, ctx.registry, squad, ctx.readers.of<CombatReader>('16').squads())) for (const part of wrapHang(ctx.strings.get('ui.military.archers_alone'), width, 2)) {
    label(s, col, row, part, { fg: t.dim, width });
    row += 1;
  }

  // Patrol line
  const patrolStr = squad.patrol && squad.patrol.length > 0 ? ctx.strings.get('ui.military.patrol_points', { n: squad.patrol.length }) : ctx.strings.get('ui.military.none');
  const patrolText = panel.settingPatrol ? ctx.strings.get('ui.military.click_tile') : ctx.strings.get('ui.military.patrol_keys', { patrol: patrolStr });
  cellIcon(s, rect.col, row, 'icon:tool/traffic');
  captionButtons(s, col, row, ctx.strings.get('ui.military.patrol', { patrol: patrolText }), [
    () => panel.arm(ctx, 'patrol'),
    () => ctx.submit({ type: 'SetSquadPatrol', squadId: squad.id, tiles: [] }),
  ], { width });
  row += 1;

  // The squad's current kill and follow orders, named, over the keys that give them.
  const ordersNow = panel.settingKill || panel.settingFollow ? '' : squadOrdersText(ctx, squad);
  if (ordersNow !== '') {
    for (const part of wrapHang(ctx.strings.get('ui.military.orders_now', { list: ordersNow }), width, 7)) {
      label(s, col, row, part, { fg: t.value, width, keys: false });
      row += 1;
    }
    // Why nobody goes for the kill: a locked door, the stance.
    const held = killHeld(ctx, squad);
    // Or that they go, but far apart from each other.
    const said = held === '' ? oneByOne(ctx, squad) : held;
    for (const part of said === '' ? [] : wrapHang(said, width, 2)) {
      label(s, col, row, part, { fg: t.alert, width });
      row += 1;
    }
    if (said === '' && gathering(squad)) for (const part of wrapHang(ctx.strings.get('ui.military.gathers_first'), width, 2)) {
      label(s, col, row, part, { fg: t.value, width });
      row += 1;
    }
  }
  const ordersKey = panel.settingKill ? 'ui.military.orders_kill_pick' : panel.settingFollow ? 'ui.military.orders_follow_pick' : ordersNow !== '' ? 'ui.military.orders_keys_under' : 'ui.military.orders_keys';
  captionButtons(s, col, row, ctx.strings.get(ordersKey), [
    () => panel.arm(ctx, 'kill'),
    () => panel.arm(ctx, 'follow'),
  ], { width });
  row += 1;
  captionButtons(s, col, row, ctx.strings.get('ui.military.orders_cancel'), [() => {
    const cmd = panel.selectedSquad(ctx);
    if (cmd) ctx.submit({ type: 'SquadOrder', squadId: cmd.id, order: { kind: 'cancel' } });
  }], { width });
  row += 1;

  // Barracks: the zone assigned to the squad (`SetZoneSetting`), and the one it trains at when
  // that differs (16 keeps the first barracks a squad trained in).
  // With no barracks at all, a squad on Train trains nothing: the row is in the alert colour, and
  // the warning is the mode line's alone.
  const strings = ctx.strings;
  const assigned = panel.assignedBarracks(ctx, squad.id);
  const used = assigned !== 0 ? 0 : panel.defaultBarracks(ctx, squad);
  const barracks = assigned !== 0
    ? strings.get('ui.military.barracks_assigned', { zone: zoneName(ctx, assigned) })
    : used !== 0 ? strings.get('ui.military.barracks_used', { zone: zoneName(ctx, used) }) : strings.get('ui.military.barracks_none');
  const fg = assigned !== 0 ? t.text : used === 0 && squad.mode === 'train' ? t.alert : t.dim;
  label(s, col, row, barracks, { fg, width });
  s.hit({ col, row, cols: width, rows: 1 }, () => panel.openChoice(ctx, 'barracks'));
  cellIcon(s, rect.col, row, 'icon:zone/barracks');
  row += 1;
  // 16 § Squads: on pursue the members chase what they see; on hold they keep their posts.
  captionButtons(s, col, row, ctx.strings.get(squad.stance === 'hold' ? 'ui.military.stance_hold' : 'ui.military.stance_pursue'), [() => {
    const cmd = panel.toggleStance(ctx);
    if (cmd) ctx.submit(cmd);
  }], { width });
  row += 1;
  // What the stance is good for.
  for (const line of wrapHang(`  ${ctx.strings.get(squad.stance === 'hold' ? 'ui.military.stance_hold_for' : 'ui.military.stance_pursue_for')}`, width, 2)) {
    label(s, col, row, line, { fg: t.dim, width, keys: false });
    row += 1;
  }
  return row;
}

/** The fewest cells a name keeps in the add list. */
const ADD_NAME_MIN = 12;

/** The open list: dwarves to add, members to remove, the leader, or the barracks. */
function drawChoice(s: Surface, rect: Rect, top: number, panel: MilitaryPanel, ctx: PanelContext): void {
  const choice = panel.memberChoice;
  const squad = panel.selectedSquad(ctx);
  if (!choice || !squad) return;
  const strings = ctx.strings;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const multi = choice.kind === 'add' || choice.kind === 'remove';
  const ids = panel.memberCandidates(ctx);
  choice.marks.prune(ids);
  separator(s, col, top, width, strings.get(`ui.military.choice.${choice.kind}`, { n: choice.marks.size, free: panel.freeSlots(ctx) }));
  const first = top + 1;
  const foot = rect.row + rect.rows - 1;
  // The draughts list keeps two rows under it for the selected draught's trigger, which is too long for a row.
  const draughts = choice.kind === 'draughts';
  const height = Math.max(1, foot - first - (multi ? 1 : 0) - (draughts ? 2 : 0));
  const state = { selected: choice.selected, scroll: choice.scroll };
  clampList(state, ids.length, height);
  choice.selected = state.selected;
  choice.scroll = state.scroll;
  const b = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const addNames = choice.kind === 'add' ? ids.map((id) => ctx.readers.entities.get(id, C.Creature)?.name ?? '') : [];
  for (let r = 0; r < height && state.scroll + r < ids.length; r += 1) {
    const k = state.scroll + r;
    const id = ids[k] as number;
    let text: string;
    if (choice.kind === 'draughts') {
      const draught = panel.draughtOptions(ctx)[id] ?? '';
      const list = squad.equipment.draughts ?? [];
      const at = list.indexOf(draught);
      text = strings.get('ui.military.draught_row', {
        mark: at < 0 ? '□' : '■',
        name: ctx.registry.table<{ id: string; name: string }>('items').byId(draught)?.name ?? draught,
        order: at < 0 ? '' : ` (${at + 1})`,
      });
    } else if (choice.kind === 'weapon' || choice.kind === 'armor') {
      text = gearRow(ctx, squad, choice.kind, panel.gearOptions(ctx, choice.kind)[id] ?? '');
    } else if (choice.kind === 'barracks') {
      const holder = id === 0 ? 0 : Number(b?.zone(id)?.settings['squad'] ?? 0);
      const other = holder === 0 || holder === squad.id ? undefined : panel.squads(ctx).find((sq) => sq.id === holder)?.name;
      text = id === 0 ? strings.get('ui.military.barracks_row_none') : other === undefined ? zoneName(ctx, id) : strings.get('ui.military.barracks_row_taken', { zone: zoneName(ctx, id), squad: other });
      if (id !== 0 && id === panel.assignedBarracks(ctx, squad.id)) text = strings.get('ui.military.barracks_row_current', { zone: zoneName(ctx, id) });
    } else {
      const name = ctx.readers.entities.get(id, C.Creature)?.name ?? strings.get('ui.military.a_dwarf');
      if (choice.kind === 'leader' && id === squad.leaderId) text = strings.get('ui.military.leader_row_current', { dwarf: name });
      else if (choice.kind === 'add') {
        // Who is good at fighting: the best combat skill after the name; for one with none, the trade and the strength.
        const skill = bestCombatSkill(ctx, id);
        const row = (dwarf: string): string => skill !== '' ? strings.get('ui.military.add_row', { dwarf, skill })
          : strings.get('ui.military.add_row_untrained', { dwarf, profession: professionOf(ctx, id), strength: strengthText(ctx, id) });
        // The name gives way first ("H. Stonehold"), down to a dozen cells, then the end of the trade: never the strength.
        text = row(fitName(name, Math.max(ADD_NAME_MIN, width - 3 - Array.from(row('')).length), addNames));
      } else if (choice.kind === 'remove') {
        const weapon = heldWeapon(ctx.readers, ctx.registry, id);
        text = strings.get('ui.military.remove_row', { dwarf: name, weapon: weapon === 0 ? strings.get('ui.military.unarmed_word') : gearName(ctx.readers, ctx.registry, strings, weapon) });
      } else text = name;
    }
    const mark = choice.marks.has(id) ? '•' : ' ';
    const cells = { col, row: first + r, cols: width, rows: 1 };
    // Graphics mode: a dwarf's row has its portrait after the mark, and a blank before the name.
    const dwarfRow = choice.kind === 'add' || choice.kind === 'remove' || choice.kind === 'leader';
    const portrait = dwarfRow && s.mode === 'graphics';
    label(s, col, cells.row, portrait ? `${mark}${creatureGlyph(ctx.readers, ctx.registry, id)} ${text}` : `${mark} ${text}`, { fg: choice.marks.has(id) ? s.theme.value : s.theme.text, width, keys: false });
    if (k === choice.selected) s.invert(cells);
    rowMark(s, cells, k === choice.selected, multi && choice.marks.has(id));
    if (portrait) markPortrait(s, ctx, { col: col + 1, row: cells.row, cols: 1, rows: 1 }, id);
    // A click marks a row of a multi-select list (as `Space`), and chooses one of the others.
    s.hit(cells, () => {
      choice.selected = k;
      if (multi) panel.toggleMark(ctx, k);
      else for (const cmd of panel.commitChoice(ctx, k)) ctx.submit(cmd);
    });
  }
  if (draughts) {
    const draught = panel.draughtOptions(ctx)[ids[choice.selected] ?? -1] ?? '';
    const trigger = ctx.registry.table<{ id: string; trigger: string }>('draughts').byId(draught)?.trigger ?? '';
    if (trigger !== '') {
      const when = strings.get('ui.military.draught_drunk_when', { when: strings.get(`ui.military.draught_when.${trigger}`) });
      wrapText(when, width, 2).forEach((text, k) => label(s, col, first + height + k, text, { fg: s.theme.dim, width }));
    }
  }
  const commit = (): void => { for (const cmd of panel.commitChoice(ctx)) ctx.submit(cmd); };
  if (multi) {
    captionButtons(s, col, foot - 1, strings.get('ui.military.choice_keys_mark'), [() => { panel.toggleMark(ctx); }, () => panel.markAll(ctx)], { width });
  }
  const back = (): void => { panel.memberChoice = null; };
  if (multi) {
    // Adding and removing are dim with nobody marked: a click would take the lit row, which nobody chose.
    const n = button(s, col, foot, 'Enter', strings.get(choice.kind === 'add' ? 'ui.military.choice_add' : 'ui.military.choice_remove'), commit, { enabled: choice.marks.size > 0 });
    button(s, col + n + 2, foot, 'Esc', strings.get('ui.military.choice_cancel'), back);
  } else captionButtons(s, col, foot, strings.get('ui.military.choice_keys'), [commit, back], { width });
}

/** The weapon classes the interface's skill icons picture (`icon:skill/<class>`). */
const WEAPON_SKILL_ICONS: ReadonlySet<string> = new Set(['axe', 'bow', 'crossbow', 'dagger', 'hammer', 'mace', 'pick', 'sling', 'spear', 'sword', 'unarmed']);

/** A squad's weapon as a picture in graphics mode: its class's skill icon, or the military's for any weapon. */
export function weaponIcon(weaponClass: string): string {
  return WEAPON_SKILL_ICONS.has(weaponClass) ? `icon:skill/${weaponClass}` : 'icon:panel/military';
}
