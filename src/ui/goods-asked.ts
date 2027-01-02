/**
 * What the hall waits for among the goods it could sell (`panels.md` § Depot): its work orders, planned buildings and held
 * ideas, the Thane's wish, and the price asked for one of the hall whom a people holds.
 */
import type { Registry } from '@core/registry';
import type { WhimRow } from '@systems/dwarves/whims';
import type { InspireKept } from '@systems/dwarves/inspiration';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs/reader';
import type { SortiesReader } from '@systems/sorties';
import type { WorkshopsReader } from '@systems/workshops';
import { DEPOT_OFFER_CATEGORIES } from './constants';
import type { PanelContext } from './panels/context';

/** Units of a type, of a material or of a quality when these are named, that something in the hall waits for. */
export interface GoodsAsked {
  /** Absent: of any type. */
  readonly type?: number;
  readonly material?: number;
  readonly minQuality?: number;
  readonly count: number;
}

/** The part of an item filter that names what is asked for. */
interface Wanted { readonly type?: number; readonly types?: readonly number[]; readonly category?: string; readonly materialId?: number }

/**
 * One entry for each type of the goods the depot panel offers that is asked for, with all that is asked of it; one more for
 * each material of it that is asked for by name; and one for a wish that names no type. `types`: of these types instead.
 */
export function goodsAsked(ctx: Pick<PanelContext, 'readers' | 'registry'>, types?: readonly number[]): readonly GoodsAsked[] {
  const { readers } = ctx;
  const registry: Registry = ctx.registry;
  const table = registry.table<{ id: string; category?: string }>('items');
  const categoryOf = (type: number): string => table.byIndex(type)?.category ?? '';
  const within = (type: number, node: string): boolean => categoryOf(type) === node || categoryOf(type).startsWith(`${node}/`);
  const sold = types ?? table.ids().map((id) => table.index(id)).filter((type) => DEPOT_OFFER_CATEGORIES.some((node) => within(type, node)));
  const ofType = new Map<number, number>();
  const ofMaterial = new Map<string, { type: number; material: number; count: number }>();
  const free: GoodsAsked[] = [];
  const ask = (type: number, count: number, material?: number): void => {
    if (count <= 0) return;
    ofType.set(type, (ofType.get(type) ?? 0) + count);
    if (material === undefined) return;
    const key = `${type}:${material}`;
    ofMaterial.set(key, { type, material, count: (ofMaterial.get(key)?.count ?? 0) + count });
  };
  const askBy = (filter: Wanted, count: number): void => {
    for (const type of sold) {
      if (filter.type !== undefined ? filter.type === type : filter.types !== undefined ? filter.types.includes(type) : filter.category !== undefined && within(type, filter.category)) ask(type, count, filter.materialId);
    }
  };
  if (readers.has('12')) {
    const workshops = readers.of<WorkshopsReader>('12');
    for (const type of sold) ask(type, workshops.ordersNeed([type]));
  }
  if (readers.has('11')) {
    const jobs = readers.of<JobsReader>('11');
    const items = readers.has('13') ? readers.of<ItemsReader>('13') : null;
    for (const job of jobs.list()) {
      if (jobs.typeOf(job.id) !== 'build') continue;
      for (const input of job.inputs) {
        const has = [...new Set([...input.reserved, ...input.delivered])].reduce((n, id) => n + (items?.get(id)?.count ?? 0), 0);
        askBy(input.filter, input.count - has);
      }
    }
  }
  if (readers.has('10')) {
    const dwarves = readers.of<DwarvesReader>('10') as Partial<Pick<DwarvesReader, 'whim'>> & { keptByInspirations?(): readonly InspireKept[] };
    for (const line of dwarves.keptByInspirations?.() ?? []) askBy(line.filter, line.count);
    const whim = dwarves.whim?.() ?? null;
    const row = whim === null || whim.kind !== 'stock' || whim.done === true ? undefined : registry.table<WhimRow>('whims').byId(whim.id);
    if (row?.item !== undefined) {
      const material = row.material !== undefined && registry.table('materials').has(row.material) ? registry.table('materials').index(row.material) : undefined;
      if (row.quality !== undefined || row.item === 'any') {
        free.push({ ...(row.item === 'any' ? {} : { type: table.index(row.item) }), ...(material === undefined ? {} : { material }), ...(row.quality === undefined ? {} : { minQuality: row.quality }), count: row.count });
      } else if (sold.includes(table.index(row.item))) ask(table.index(row.item), row.count, material);
    }
  }
  if (readers.has('27')) {
    for (const held of readers.of<SortiesReader>('27').held()) {
      if (held.ransom === undefined || held.due !== undefined) continue;
      const type = table.index(held.ransom.good);
      if (sold.includes(type)) ask(type, held.ransom.count, registry.table('materials').index(held.ransom.material));
    }
  }
  return [...[...ofType].map(([type, count]) => ({ type, count })), ...ofMaterial.values(), ...free];
}
