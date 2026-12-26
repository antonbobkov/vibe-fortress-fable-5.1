/**
 * What the player is told of a barrow and its keeper (`03-terrain-and-mining.md` § Barrows,
 * `18-threats-monsters-and-raids.md` § Cavern monsters, the keeper of a barrow; 24 § Confirmations,
 * § Inspection): the dialog's figures, the log lines' endings and the Look panel's lines.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { barrowsOpenedBy } from '@systems/terrain/barrow-cuts';
import type { TerrainReader } from '@systems/terrain/reader';
import { BANDIT_REPUTATION_LIMIT, RESTLESS_LEASH, WIGHT_REACH_DAY, WIGHT_REACH_NIGHT } from '@systems/threats/constants';
import type { ThreatsReader } from '@systems/threats/reader';
import type { ItemsReader } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { BARROW_AMENDS, BARROW_REP, CARAVAN_BAN_REP, REPUTATION_MIN } from '@systems/trade/constants';
import { capitalize, itemPlace, materialItemName, withArticle, type MessageEnv } from './messages';
import type { Strings } from './strings';

type Params = Record<string, string | number>;

function terrainOf(readers: ReaderSet): TerrainReader | null {
  return readers.has('03') ? readers.of<TerrainReader>('03') : null;
}

export function standingOf(readers: ReaderSet): number {
  return readers.has('20') ? readers.of<TradeReader>('20').reputation('hillfolk') : 0;
}

/** Whether a barrow's keeper stands (or lies) free: alive, and in no cage. */
export function barrowKept(readers: ReaderSet, barrow: number): boolean {
  const id = terrainOf(readers)?.barrows()[barrow]?.keeperId ?? 0;
  return id !== 0 && readers.entities.alive(id) && (readers.entities.get(id, C.Creature)?.cagedIn ?? 0) === 0;
}

/** Where a barrow is, as every line names it: its chamber's middle. */
function placeOf(readers: ReaderSet, barrow: number): Params | null {
  const centre = terrainOf(readers)?.barrows()[barrow]?.centre;
  if (centre === undefined) return null;
  const { x, y, z } = readers.map.unpack(centre);
  return { x, y, z };
}

/** The barrows that a batch of designation commands would open, by the commands' tiles. */
export function barrowOrders(readers: ReaderSet, commands: readonly Command[]): { readonly opens: ReadonlySet<number>; readonly tiles: ReadonlySet<TileIndex> } {
  const opens = new Set<number>();
  const tiles = new Set<TileIndex>();
  const barrows = terrainOf(readers)?.barrows?.() ?? [];
  if (barrows.length > 0) {
    for (const cmd of commands) {
      for (const [tile, which] of barrowsOpenedBy(readers.map, barrows, cmd)) {
        tiles.add(tile);
        for (const k of which) opens.add(k);
      }
    }
  }
  return { opens, tiles };
}

/** The commands less the tiles that would open a barrow; a stairwell that would is left out whole. */
export function sparingBarrows(readers: ReaderSet, commands: readonly Command[]): Command[] {
  const barrows = terrainOf(readers)?.barrows?.() ?? [];
  return commands.flatMap((cmd) => {
    const cut = barrowsOpenedBy(readers.map, barrows, cmd);
    if (cut.size === 0) return [cmd];
    if (cmd.type !== 'Designate') return [];
    const tiles = (cmd['tiles'] as readonly TileIndex[]).filter((t) => !cut.has(t));
    return tiles.length === 0 ? [] : [{ ...cmd, tiles }];
  });
}

/**
 * `c_barrow`'s figures: what opening `n` graves costs, and each mark of the Hillfolk's standing that
 * this takes it below (20 § Reputation effects; 18 § Schedule).
 */
export function barrowDialog(readers: ReaderSet, strings: Strings, n: number): Params {
  const now = standingOf(readers);
  const then = Math.max(REPUTATION_MIN, now + BARROW_REP * n);
  // No bandits come to a region of peril 0 (18 § Schedule peril).
  const bandits = !readers.has('18') || (readers.of<ThreatsReader>('18').schedulePreview()['bandits'] ?? null) !== null;
  const limits = [
    bandits && now >= BANDIT_REPUTATION_LIMIT && then < BANDIT_REPUTATION_LIMIT ? strings.get('ui.barrow.bandits', { limit: BANDIT_REPUTATION_LIMIT }) : '',
    now >= 0 && then < 0 ? strings.get('ui.barrow.trade') : '',
    now > CARAVAN_BAN_REP && then <= CARAVAN_BAN_REP ? strings.get('ui.barrow.caravans', { limit: CARAVAN_BAN_REP }) : '',
  ].filter((text) => text !== '');
  return {
    graves: strings.get(n === 1 ? 'ui.barrow.grave' : 'ui.barrow.graves', { n }),
    cost: -BARROW_REP * n, now, then, night: WIGHT_REACH_NIGHT, day: WIGHT_REACH_DAY, amends: BARROW_AMENDS,
    limits: limits.map((text) => ` ${text}`).join(''),
  };
}

/**
 * `c_grave_good`'s figures (T-1618): what letting a good out of its open barrow brings: the amends taken back
 * when they were given (20 § Reputation effects), and its keeper up again.
 */
export function graveGoodDialog(readers: ReaderSet, strings: Strings, registry: Registry, id: EntityId): Params {
  const barrow = readers.entities.get(id, C.Item)?.graveOf ?? -1;
  const seen = terrainOf(readers)?.barrows()[barrow];
  const now = standingOf(readers);
  const then = seen?.quiet === true && seen.amends === 'given' ? Math.max(REPUTATION_MIN, now - BARROW_AMENDS) : now;
  return {
    ...(placeOf(readers, barrow) ?? { x: 0, y: 0, z: 0 }), good: goodName({ readers, registry, strings }, id),
    cost: then === now ? '' : ` ${strings.get('ui.barrow.good_costs', { cost: now - then, now, then })}`,
    keeper: barrowKept(readers, barrow) ? ` ${strings.get('ui.barrow.good_keeper')}` : '',
  };
}

/** A grave good as a sentence names it: "gold ring". */
function goodName(env: MessageEnv, id: EntityId): string {
  const items = env.readers.has('13') ? env.readers.of<ItemsReader>('13') : null;
  const it = items?.get(id);
  if (items === null || it === undefined) return '';
  return materialItemName(env.registry.table<{ id: string; name: string }>('materials').byIndex(it.material)?.name ?? '', items.def(it.type) ?? { name: '' }).toLowerCase();
}

/**
 * What a barrow robbed again lacks (T-1618): the first of its goods that is not in it, named with where it lies
 * now, and whether the others are more; '' when there is nothing left of them to name.
 */
function missingGood(env: MessageEnv, barrow: number): string {
  const { readers, strings } = env;
  if (!readers.has('13')) return '';
  const items = readers.of<ItemsReader>('13');
  const away = (terrainOf(readers)?.barrows()[barrow]?.laid ?? []).filter((id) => !items.inGrave(id));
  const first = away.find((id) => items.returnable(id)) ?? away.find((id) => readers.entities.alive(id));
  if (first === undefined) return away.length === 0 ? '' : ` ${strings.get('announce.barrow.good_gone')}`;
  const good = withArticle(strings, goodName(env, first));
  const more = away.length > 1 ? ` ${strings.get('announce.barrow.good_more', { n: away.length - 1 })}` : '';
  const said = items.returnable(first)
    ? strings.get('announce.barrow.good_lies', { good: capitalize(good), place: itemPlace(env, items.tileOf(first)) })
    : strings.get('announce.barrow.good_taken', { good: capitalize(good) });
  return ` ${said}${more}`;
}

/** The designation's status line for a grave the player has been warned of before. */
export function barrowNotice(strings: Strings): string {
  return strings.get('ui.designate.barrow', { cost: -BARROW_REP });
}

/** The reason 20 logs for each of a barrow's events, and what the line says of a keeper that stands. */
const LINES: Readonly<Record<string, { readonly reason: string; readonly keeper: string }>> = {
  BarrowOpened: { reason: 'barrow_opened', keeper: 'announce.barrow.wakes' },
  BarrowQuieted: { reason: 'barrow_amends', keeper: 'announce.barrow.lies_down' },
  BarrowDisturbed: { reason: 'barrow_disturbed', keeper: 'announce.barrow.up' },
};

/** Whether a fall of the Hillfolk's standing is told by its barrow's own line. */
export function toldByBarrow(reason: unknown): boolean {
  return Object.values(LINES).some((line) => line.reason === reason);
}

/**
 * A barrow's line in the log: where it is, what its keeper does if one stands, and the Hillfolk's
 * standing before and after when this changed it. A line is made once its tick's systems are done, so
 * the standing is read from 20's log.
 */
export function barrowLineParams(readers: ReaderSet, strings: Strings, registry: Registry, type: string, barrow: number, tick: number): Params | null {
  const at = placeOf(readers, barrow);
  if (at === null) return null;
  const line = LINES[type];
  if (line === undefined) return at;
  const entries = readers.has('20') ? readers.of<TradeReader>('20').reputationLog('hillfolk') : [];
  // Several barrows may be robbed in one hour: this one's own entry, and the standing as it stood after it (T-1621).
  const own = entries.map((e) => e.reason === line.reason && e.barrow === barrow && tick - e.tick <= 1).lastIndexOf(true);
  const now = entries.slice(own + 1).reduce((standing, e) => standing - e.delta, standingOf(readers));
  return {
    ...at,
    ...(type === 'BarrowDisturbed' ? { good: missingGood({ readers, strings, registry }, barrow) } : {}),
    keeper: barrowKept(readers, barrow) ? ` ${strings.get(line.keeper)}` : '',
    standing: own < 0 ? '' : ` ${strings.get('announce.barrow.standing', { was: now - (entries[own]?.delta ?? 0), now })}`,
  };
}

/** Look's line on a keeper: what it keeps and how far it goes; null for any other creature. */
export function keeperLine(readers: ReaderSet, strings: Strings, id: EntityId): string | null {
  const keeper = readers.entities.get(id, C.Hostile)?.keeper;
  const at = keeper === undefined ? null : placeOf(readers, keeper.barrow);
  return at === null ? null : strings.get('ui.look.wight', { ...at, night: WIGHT_REACH_NIGHT, day: WIGHT_REACH_DAY });
}

/** Look's line on a restless dead: where it rose, how far from there it goes, and its end; null for any other creature. */
export function restlessLine(readers: ReaderSet, strings: Strings, id: EntityId): string | null {
  const rose = readers.entities.get(id, C.Hostile)?.rose;
  return rose === undefined ? null : strings.get('ui.look.restless', { ...readers.map.unpack(rose), reach: RESTLESS_LEASH });
}

/** Look's line on a grave good: its barrow, and whether something wants it back; null for any other item. */
export function graveGoodLine(readers: ReaderSet, strings: Strings, id: EntityId): string | null {
  const barrow = readers.entities.get(id, C.Item)?.graveOf;
  const at = barrow === undefined ? null : placeOf(readers, barrow);
  if (barrow === undefined || at === null) return null;
  return strings.get(barrowKept(readers, barrow) ? 'ui.look.grave_good' : 'ui.look.grave_good_unkept', at);
}
