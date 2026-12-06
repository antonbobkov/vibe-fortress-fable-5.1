/**
 * T-906: the haulers' backlog and the goods left lying at the trade depot, read in a sweep's seed (read
 * only: it changes nothing in the timeline). Once a day, the size of 13's "wants hauling" set and the
 * open `haul_to_stockpile` jobs by priority and by the top category of what they carry; at each look
 * (every 300 ticks), the fortress goods lying loose on a depot's tiles (a caravan's goods, and goods
 * kept at the depot for one, are not counted), how long each lay there before it left and how (hauled,
 * gone, taken by a party), and the goods the parties carried off the map (`ThiefEscaped`), those taken
 * from the depot apart. A good is `bought` when the script's ledger holds it as a purchase
 * (`threeYearsMeasurements(w).purchases`); the rest are the fortress's own (exports a caravan did not
 * take, returned when it left).
 */
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsReader } from '@systems/threats';
import type { TestWorld } from '../scenarios/test-world';
import { threeYearsMeasurements } from '../scenarios/three_years_measurements';
import { fortressDwarves } from '../scenarios/player-path';

/**
 * `T906_TRACE=1`: once a day, a `[t906]` line of the backlog and of each good lying at the depot with its
 * haul job; each claim of a haul raised to 4 or more urgent; and at each watch (`traceLook`), the first
 * time a member of a hostile party stands indoors, with the alert, the dwarves outdoors and the dwarves
 * holding a raised haul, and while a hostile party is on the map, every dwarf holding a raised haul.
 */
const TRACE = process.env['T906_TRACE'] === '1';

export interface DepotGoods {
  /** Units that came to lie at the depot, and the units × days they lay there. */
  units: number;
  unitDays: number;
  /** Each stack's days at the depot when it left (to 0.1 day), by how it left. */
  hauled: number[];
  /** Units that left otherwise: used or merged where they lay (`gone`), taken by a party member (`taken`), still there at the end (`left`). */
  gone: number;
  taken: number;
  left: number;
  /** Units of these the parties carried off the map. */
  looted: number;
}

export interface DepotFigures {
  /** The wants set's size every seventh day from day 1. */
  wants: number[];
  /** By year: the wants set's mean and largest size over the days sampled, and the open hauls' mean. */
  wantsMean: number[];
  wantsMax: number[];
  openHaulsMean: number[];
  days: number[];
  /** Open hauls summed over the days sampled, by priority and by the top category of the good. */
  openByPriority: Record<string, number>;
  openByCategory: Record<string, number>;
  /** Of them, those whose good lies outdoors. */
  openOutdoor: number;
  /** Fortress dwarves idle at the looks, and the dwarves looked at, by year. */
  idle: number[];
  looked: number[];
  /** The goods at the depot, by `bought:` or `own:` and their top category. */
  depot: Record<string, DepotGoods>;
  /** Units the parties carried off the map, by top category, and of them those taken from the depot. */
  looted: Record<string, number>;
  lootedFromDepot: Record<string, number>;
}

interface Lying { since: number; key: string; units: number }

export class DepotWatch {
  readonly figures: DepotFigures;
  private lastDay = 0;
  private readonly unsub: () => void;
  /** Goods lying at the depot at the last look, and those that left it, by id. */
  private readonly lying = new Map<number, Lying>();
  private readonly left = new Map<number, string>();
  /** Trace only: the parties seen with a member indoors, and the tick of the last raised haul's claim. */
  private readonly inside = new Set<number>();
  private lastRaisedClaim = -1;

  constructor(private readonly w: TestWorld) {
    this.figures = {
      wants: [], wantsMean: [0, 0, 0], wantsMax: [0, 0, 0], openHaulsMean: [0, 0, 0], days: [0, 0, 0],
      openByPriority: {}, openByCategory: {}, openOutdoor: 0, idle: [0, 0, 0], looked: [0, 0, 0],
      depot: {}, looted: {}, lootedFromDepot: {},
    };
    this.unsub = w.game.world.onEvents((events) => {
      for (const e of events) {
        if (TRACE && e.type === 'JobClaimed') {
          const jobs = w.readers.of<JobsReader>('11');
          const job = jobs.get(Number(e['jobId']));
          if (job !== undefined && jobs.typeOf(job.id) === 'haul_to_stockpile' && job.priority <= 4) {
            this.lastRaisedClaim = w.tick;
            console.log(`[t906] raised-claim tick ${w.tick} day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} worker ${String(e['workerId'])} alert ${w.game.world.fortress.alert} hostiles ${this.hostiles().length}`);
          }
        }
        if (e.type !== 'ThiefEscaped' || e['itemId'] === undefined) continue;
        const id = Number(e['itemId']);
        const count = Math.max(1, Number(e['count'] ?? 1));
        const types = w.game.registry.table<{ id: string; category: string }>('items');
        const cat = (types.byIndex(types.index(String(e['itemType'] ?? '')))?.category ?? '?').split('/')[0]!;
        this.figures.looted[cat] = (this.figures.looted[cat] ?? 0) + count;
        const key = this.lying.get(id)?.key ?? this.left.get(id);
        if (key === undefined) continue;
        this.figures.lootedFromDepot[cat] = (this.figures.lootedFromDepot[cat] ?? 0) + count;
        this.goods(key).looted += count;
        if (TRACE) console.log(`[t906] loot day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} ${key} ${String(e['itemType'])} x${count}`);
      }
    });
  }

  /** Trace only: the hostile parties on the map (not a caravan). */
  private hostiles(): { id: number; purpose: string; members: number[] }[] {
    const threats = this.w.readers.of<ThreatsReader>('18');
    return threats.activeParties().map((id) => ({ id, p: threats.party(id) }))
      .filter((x) => x.p !== undefined && x.p.purpose !== 'caravan')
      .map((x) => ({ id: x.id, purpose: x.p!.purpose, members: x.p!.members.filter((m) => this.w.game.world.entities.alive(m)) }));
  }

  private outdoors(id: number): boolean {
    const pos = this.w.game.world.entities.get(id, C.Position);
    return pos !== undefined && this.w.map.hasFlag(this.w.index(pos.x, pos.y, pos.z), TileFlag.Outdoor);
  }

  /** Trace only (`T906_TRACE=1`), at each watch: the hostile parties and the dwarves out on raised hauls. */
  traceLook(): void {
    if (!TRACE) return;
    const { w } = this;
    const parties = this.hostiles();
    const jobs = w.readers.of<JobsReader>('11');
    const dwarves = fortressDwarves(w);
    const raised = dwarves.filter((d) => {
      const job = jobs.forWorker(d);
      return job !== undefined && jobs.typeOf(job.id) === 'haul_to_stockpile' && job.priority <= 4;
    });
    const head = (): string => `tick ${w.tick} day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} alert ${w.game.world.fortress.alert}` +
      ` out ${dwarves.filter((d) => this.outdoors(d)).length} raised ${raised.length} (out ${raised.filter((d) => this.outdoors(d)).length}) lastRaisedClaim ${this.lastRaisedClaim}`;
    for (const p of parties) {
      if (this.inside.has(p.id)) continue;
      const indoors = p.members.filter((m) => !this.outdoors(m));
      if (indoors.length === 0) continue;
      this.inside.add(p.id);
      console.log(`[t906] party-inside ${p.purpose} ${p.id} members ${p.members.length} indoors ${indoors.length} ${head()}`);
    }
    if (parties.length > 0 && raised.length > 0 && w.tick % 100 === 0) {
      console.log(`[t906] raised-under-threat ${parties.map((p) => `${p.purpose}:${p.id}`).join(',')} ${head()}`);
    }
  }

  private goods(key: string): DepotGoods {
    return (this.figures.depot[key] ??= { units: 0, unitDays: 0, hauled: [], gone: 0, taken: 0, left: 0, looted: 0 });
  }

  /** At each look: the goods at the depot and the dwarves idle; once a day, the backlog. */
  sample(): void {
    const { w, figures } = this;
    const year = Math.min(2, Math.floor(w.tick / (DAYS_PER_YEAR * TICKS_PER_DAY)));
    const ent = w.game.world.entities;
    const items = w.readers.of<ItemsReader>('13');
    const buildings = w.readers.of<BuildingsReader>('14');
    const purchases = threeYearsMeasurements(w).purchases;
    const dwarves = fortressDwarves(w);
    figures.looked[year]! += dwarves.length;
    figures.idle[year]! += dwarves.filter((id) => ent.get(id, C.Brain)?.behavior === 'idle').length;

    // The goods lying loose on a depot's tiles now.
    const now = new Map<number, number>();
    for (const depot of buildings.depots()) {
      for (const t of buildings.get(depot)?.footprint ?? []) {
        for (const id of items.at(t)) {
          const it = ent.get(id, C.Item);
          if (it === undefined || it.carriedBy || (it.flags & (ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Foreign)) !== 0) continue;
          now.set(id, Math.max(1, it.count));
        }
      }
    }
    for (const [id, units] of now) {
      if (this.lying.has(id)) continue;
      const key = `${purchases.has(id) ? 'bought' : 'own'}:${(items.itemCategory(id) ?? '?').split('/')[0]!}`;
      this.lying.set(id, { since: w.tick, key, units });
      this.left.delete(id);
      this.goods(key).units += units;
    }
    for (const [id, rec] of [...this.lying]) {
      if (now.has(id)) continue;
      this.lying.delete(id);
      this.left.set(id, rec.key);
      const g = this.goods(rec.key);
      const days = (w.tick - rec.since) / TICKS_PER_DAY;
      g.unitDays += rec.units * days;
      const it = ent.get(id, C.Item);
      const carrier = it?.carriedBy ?? 0;
      if (it === undefined || !ent.alive(id)) g.gone += rec.units;
      else if (carrier !== 0 && ent.get(carrier, C.Creature)?.faction !== 'fortress') g.taken += rec.units;
      else g.hauled.push(Math.round(days * 10) / 10);
    }

    const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    if (day === this.lastDay) return;
    this.lastDay = day;
    const jobs = w.readers.of<JobsReader>('11');
    const wants = items.wantsHaulingCount();
    if ((day - 1) % 7 === 0) figures.wants.push(wants);
    figures.days[year]! += 1;
    figures.wantsMean[year]! += wants;
    figures.wantsMax[year] = Math.max(figures.wantsMax[year]!, wants);
    let open = 0;
    for (const job of jobs.list('open')) {
      if (jobs.typeOf(job.id) !== 'haul_to_stockpile') continue;
      open += 1;
      figures.openByPriority[String(job.priority)] = (figures.openByPriority[String(job.priority)] ?? 0) + 1;
      const cat = (items.itemCategory(job.target.ref) ?? '?').split('/')[0]!;
      figures.openByCategory[cat] = (figures.openByCategory[cat] ?? 0) + 1;
      const tile = items.tileOf(job.target.ref);
      if (tile >= 0 && w.map.hasFlag(tile, TileFlag.Outdoor)) figures.openOutdoor += 1;
    }
    figures.openHaulsMean[year]! += open;
    if (TRACE) {
      const out = [...this.lying].map(([id, rec]) => {
        const job = jobs.byKey(`haul:${id}`);
        return `${rec.key}x${rec.units}/${Math.floor((w.tick - rec.since) / TICKS_PER_DAY)}d${job === undefined ? '/nojob' : `/${job.state}/p${job.priority}`}:${items.haulState(id)}`;
      });
      console.log(`[t906] day ${day} wants ${wants} open ${open} depot ${out.join(' ')}`);
    }
  }

  /** The goods still lying at the depot are counted, and the means taken. */
  stop(): void {
    this.unsub();
    for (const rec of this.lying.values()) {
      const g = this.goods(rec.key);
      g.left += rec.units;
      g.unitDays += rec.units * (this.w.tick - rec.since) / TICKS_PER_DAY;
    }
    this.lying.clear();
    const f = this.figures;
    for (let y = 0; y < 3; y += 1) {
      const d = Math.max(1, f.days[y]!);
      f.wantsMean[y] = Math.round(f.wantsMean[y]! / d * 10) / 10;
      f.openHaulsMean[y] = Math.round(f.openHaulsMean[y]! / d * 10) / 10;
    }
    for (const g of Object.values(f.depot)) g.unitDays = Math.round(g.unitDays * 10) / 10;
  }
}
