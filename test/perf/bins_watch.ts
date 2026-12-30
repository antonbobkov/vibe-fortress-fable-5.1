/** What bins do in a hall (T-1864 way 2; branch t-bins-measure-arm only): read once a day, and what is stolen as it goes. */
import type { HeadlessGame } from '@app/headless';
import { C, ItemFlag } from '@core/components';

type Store = { all(): number[]; stockpile(id: number): { containersWanted: Record<string, number> } | undefined; tilesOf(id: number): readonly number[]; stockpileAt(t: number): number;
  accepts(sp: number, id: number): boolean; emptiesIn(sp: number, cls: string): number[]; host: { itemsOn(t: number): number[] }; isHospital(id: number): boolean; isCompost(id: number): boolean };
export interface BinsDay {
  /** Bins in all, empty ones, the most empty ones on one stockpile, stacks in bins, those among them on a stockpile. */
  bins: number; empty: number; emptyOnOne: number; stacks: number; stacksKept: number;
  /** Tiles of stockpiles that take small goods: all, with something on them, with a bin on them; and those tiles whose stack would go into a bin. */
  tiles: number; used: number; binTiles: number; smallTiles: number;
  /** Things some stockpile takes that lie on none: all, those that go into bins, into bags, and containers. */
  wait: number; waitBin: number; waitBag: number; waitHolders: number;
  /** Bins with goods in them that somebody carries, and the stacks in them. */
  carried: number; carriedStacks: number; logs: number;
}

export function binsNow(game: HeadlessGame): BinsDay {
  const { entities } = game.world;
  const { core, stockpiles } = game.world.scheduler.byId('13') as unknown as { core: { counted(it: unknown): boolean; tileOf(id: number): number }; stockpiles: Store };
  const rows = game.registry.table<{ id: string; container?: string }>('items');
  const d: BinsDay = { bins: 0, empty: 0, emptyOnOne: 0, stacks: 0, stacksKept: 0, tiles: 0, used: 0, binTiles: 0, smallTiles: 0, wait: 0, waitBin: 0, waitBag: 0, waitHolders: 0, carried: 0, carriedStacks: 0, logs: 0 };
  const isBin = (id: number): boolean => entities.get(id as never, C.Container)?.classId === 'bin';
  const taken = new Map<string, boolean>();
  for (const id of entities.with(C.Item)) {
    const it = entities.get(id, C.Item);
    if (it === undefined || !core.counted(it)) continue;
    const row = rows.byIndex(it.type);
    if (row?.id === 'log') d.logs += it.count;
    const box = entities.get(id, C.Container);
    if (box?.classId === 'bin') {
      d.bins += 1;
      if (box.contents.length === 0) d.empty += 1;
      d.stacks += box.contents.length;
      const t = core.tileOf(id);
      if (t >= 0 && it.carriedBy === 0 && stockpiles.stockpileAt(t) !== 0) d.stacksKept += box.contents.length;
      if (it.carriedBy !== 0 && box.contents.length > 0) { d.carried += 1; d.carriedStacks += box.contents.length; }
    }
    if (it.containerId !== 0 || it.carriedBy !== 0 || (it.flags & (ItemFlag.Installed | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Forbidden | ItemFlag.Owned)) !== 0) continue;
    const tile = core.tileOf(id);
    if (tile < 0 || stockpiles.stockpileAt(tile) !== 0) continue;
    const key = `${it.type}:${it.material}:${it.quality}:${it.rotStage >= 2}`;
    let ok = box !== undefined && box.contents.length > 0 ? undefined : taken.get(key);
    if (ok === undefined) { ok = stockpiles.all().some((sp) => stockpiles.accepts(sp, id)); if (box === undefined) taken.set(key, ok); }
    if (!ok) continue;
    d.wait += 1;
    if (box !== undefined) d.waitHolders += 1;
    else if (row?.container === 'bin') d.waitBin += 1;
    else if (row?.container === 'bag') d.waitBag += 1;
  }
  for (const sp of stockpiles.all()) {
    if (stockpiles.isHospital(sp) || stockpiles.isCompost(sp)) continue;
    d.emptyOnOne = Math.max(d.emptyOnOne, stockpiles.emptiesIn(sp, 'bin').length);
    for (const t of stockpiles.tilesOf(sp)) {
      const on = stockpiles.host.itemsOn(t);
      d.tiles += 1;
      if (on.length > 0) d.used += 1;
      if (on.some(isBin)) d.binTiles += 1;
      else if (on.some((id) => rows.byIndex(entities.get(id as never, C.Item)?.type ?? -1)?.container === 'bin')) d.smallTiles += 1;
    }
  }
  return d;
}

/** By reason, the things destroyed or carried off: stacks and their count, and how many bins. */
export function watchLosses(game: HeadlessGame, period: () => number): Record<string, { things: number; units: number; bins: number }>[] {
  const out: Record<string, { things: number; units: number; bins: number }>[] = [];
  game.world.onEvents((batch) => {
    for (const e of batch as unknown as (Record<string, unknown> & { type: string })[]) {
      if (e.type !== 'ItemDestroyed') continue;
      const reason = String(e['reason']);
      if (!/stolen|left_map|burn|looted/.test(reason)) continue;
      const row = ((out[period()] ??= {})[reason] ??= { things: 0, units: 0, bins: 0 });
      row.things += 1;
      row.units += Number(e['count'] ?? 1);
      if (e['itemType'] === 'bin') row.bins += 1;
    }
  });
  return out;
}

export function meanOf(days: readonly BinsDay[]): BinsDay {
  const sum = { ...(days[0] as BinsDay) } as unknown as Record<string, number>;
  for (const k of Object.keys(sum)) sum[k] = Math.round(days.reduce((s, d) => s + (d as unknown as Record<string, number>)[k]!, 0) / days.length * 100) / 100;
  sum['emptyOnOne'] = Math.max(...days.map((d) => d.emptyOnOne));
  return sum as unknown as BinsDay;
}
