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
import type { ItemsReader } from '@systems/items';
import type { TestWorld } from '../scenarios/test-world';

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

  constructor(private readonly w: TestWorld) {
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
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item);
      const d = it === undefined ? undefined : this.types.get(it.type);
      if (d === undefined || it!.carriedBy || (it!.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const tile = items.tileOf(id);
      if (tile >= 0 && w.map.hasFlag(tile, TileFlag.Outdoor)) figures.outdoorDays[d] += Math.max(1, it!.count);
    }
  }

  stop(): void { this.unsub(); }
}
