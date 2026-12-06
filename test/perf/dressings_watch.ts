/**
 * T-901: where the three-year script's dressings lie and what the parties carry off of them, read in a
 * sweep's seed (read only: it changes nothing in the timeline). The bandages and the cloth (17 § Patients
 * and hospitals, *Bandages first*) carried off the map by raiders and thieves (`ThiefEscaped`), in units by
 * year, and once a day the units of each in the fortress and those of them lying outdoors (on the surface,
 * where the parties loot and where a locked gate keeps the medics from them; a caravan's goods and a
 * party's are not the fortress's).
 */
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TestWorld } from '../scenarios/test-world';
import type { FortressState } from '../scenarios/three_years_fortress';

/** `T901_TRACE=1`: once a day, a `[t901]` line of each fortress dressing lying outdoors (where, on what zone or building) and the dressings store's state. */
const TRACE = process.env['T901_TRACE'] === '1';

const DRESSINGS = ['bandage', 'cloth'] as const;
type Dressing = (typeof DRESSINGS)[number];

export interface DressingsFigures {
  /** Units carried off by the parties, by year. */
  looted: Record<Dressing, number[]>;
  /** Days sampled (from day 1), and over them the units in the fortress and the units lying outdoors, summed. */
  days: number;
  stockDays: Record<Dressing, number>;
  outdoorDays: Record<Dressing, number>;
}

export class DressingsWatch {
  readonly figures: DressingsFigures;
  private lastDay = 0;
  private readonly unsub: () => void;
  private readonly types: Map<number, Dressing>;

  constructor(private readonly w: TestWorld, private readonly state?: FortressState) {
    const table = w.game.registry.table<{ id: string }>('items');
    this.types = new Map(DRESSINGS.map((d) => [table.index(d), d] as const));
    this.figures = {
      looted: { bandage: [0, 0, 0], cloth: [0, 0, 0] },
      days: 0,
      stockDays: { bandage: 0, cloth: 0 },
      outdoorDays: { bandage: 0, cloth: 0 },
    };
    this.unsub = w.game.world.onEvents((events) => {
      const year = Math.min(2, Math.floor(w.tick / (DAYS_PER_YEAR * TICKS_PER_DAY)));
      for (const e of events) {
        if (e.type !== 'ThiefEscaped') continue;
        const type = String(e['itemType'] ?? '');
        if (TRACE) console.log(`[t901] loot day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} party ${String(e['partyId'])} ${type}:${String(e['material'] ?? '')} x${String(e['count'] ?? 1)}`);
        if (type === 'bandage' || type === 'cloth') this.figures.looted[type][year]! += Math.max(1, Number(e['count'] ?? 1));
      }
    });
  }

  /** Once a day: the dressings in the fortress, and those lying outdoors. */
  sample(): void {
    const { w, figures } = this;
    const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    if (day === this.lastDay) return;
    this.lastDay = day;
    figures.days += 1;
    const items = w.readers.of<ItemsReader>('13');
    for (const d of DRESSINGS) figures.stockDays[d] += items.count(d);
    const ent = w.game.world.entities;
    const out: string[] = [];
    const buildings = w.readers.of<BuildingsReader>('14');
    const storeZone = this.state?.economy.dressingsStore?.zoneId ?? 0;
    const jobsByItem = new Map<number, string>();
    if (TRACE) {
      const jobs = w.readers.of<JobsReader>('11');
      const table = w.game.registry.table<{ id: string }>('jobTypes');
      for (const j of jobs.list()) {
        const ids = [j.target.ref, ...j.inputs.flatMap((i) => [Number((i.filter as { itemId?: number } | undefined)?.itemId ?? 0), ...i.reserved])];
        for (const x of ids) if (x !== 0 && this.types.has(ent.get(x, C.Item)?.type ?? -1)) jobsByItem.set(x, `${table.byIndex(j.type)?.id ?? '?'}/${j.state}${j.blockedReason !== null ? `/${j.blockedReason}` : ''}`);
      }
    }
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item);
      const d = it === undefined ? undefined : this.types.get(it.type);
      if (d === undefined || it!.carriedBy || (it!.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const tile = items.tileOf(id);
      if (tile >= 0 && w.map.hasFlag(tile, TileFlag.Outdoor)) {
        figures.outdoorDays[d] += Math.max(1, it!.count);
        if (TRACE && this.state !== undefined) {
          const zone = buildings.zoneAt(tile);
          const b = buildings.at(tile);
          out.push(`${d}x${it!.count}@${w.map.xOf(tile) - this.state.cx - 6},${w.map.yOf(tile) - this.state.cy - 6}` +
            `${zone !== 0 ? `:${buildings.zone(zone)?.type ?? '?'}${zone}` : ''}${b !== 0 ? `:${buildings.get(b)?.typeId ?? '?'}` : ''}` +
            `${items.containerOf(id) !== 0 ? ':in' : ''}:f${it!.flags}${storeZone !== 0 && items.stockpileAccepts(storeZone, id) ? ':ok' : ''}${jobsByItem.has(id) ? `:${jobsByItem.get(id)!}` : ''}`);
        }
      }
    }
    if (TRACE && this.state !== undefined) {
      const store = this.state.economy.dressingsStore;
      const held = store === undefined ? 0 : store.tiles.filter((t) => items.at(t).length > 0).length;
      console.log(`[t901] day ${day} fed ${this.state.economy.phases.has('fed below') ? 1 : 0} store ${store === undefined ? '-' : `${store.zoneId}:${held}/${store.tiles.length}/${buildings.zone(store.zoneId)?.tiles.length ?? 0}`} wants ${items.wantsHaulingCount()}` +
        ` stock b${items.count('bandage')} c${items.count('cloth')} out ${out.join(' ')}`);
    }
  }

  stop(): void { this.unsub(); }
}
