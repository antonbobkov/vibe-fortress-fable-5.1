/**
 * What the build tool's placements will be made of (`fortress-screen.md` § Build tool, *What it will be made of*): the words
 * after "Door placed", worked out as the builds will take it (14 § Placement 2, *Any material*).
 */

import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingRow, BuildingsReader } from '@systems/buildings';
import { anySearches, asksForPiece, takesAnyMaterial } from '@systems/buildings/any-material';
import { type ItemFilter, type ItemsReader, leaveByName } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { estDistance } from '@systems/jobs/assign';
import type { PanelContext } from './panels/context';
import { listText } from './messages';

/** More builds than this, waiting and placed together, are not worked out: nothing is named. */
const WORKED_OUT = 40;
/** More kinds than this are not listed. */
const KINDS_NAMED = 3;

/** A build that takes one unit: its site, and the piece or the material it names. */
interface Wants { readonly at: TileIndex; readonly pieceId?: EntityId; readonly material?: number }

/** The match of a type built of one unit of one thing, a piece of furniture or a wall; '' for any other, and for a cage. */
function ofOne(row: BuildingRow): string {
  const input = row.inputs[0];
  return row.inputs.length === 1 && input?.count === 1 && !row.tags.includes('cage') ? input.match : '';
}

/** The builds of the same goods that wait and have none yet; of finished pieces, those that name theirs first, since they are left to them. */
function waiting(ctx: PanelContext, buildings: BuildingsReader, types: readonly number[]): Wants[] {
  const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
  const rows = new Map(buildings.types().map((row) => [row.id, row]));
  const table = ctx.registry.table<{ id: string }>('buildings');
  const supplied = new Set((jobs?.list() ?? []).filter((j) => j.inputs.some((i) => i.reserved.length > 0 || i.delivered.length > 0)).map((j) => j.data['building']));
  const out: Wants[] = [];
  for (const id of ctx.readers.entities.with(C.Building)) {
    const b = ctx.readers.entities.get(id, C.Building);
    if (b === undefined || b.state !== 'planned' || supplied.has(id)) continue;
    const row = rows.get(table.byIndex(b.type)?.id ?? '');
    const match = row === undefined ? '' : ofOne(row);
    if (match === '' || !buildings.inputTypes(match).some((t) => types.includes(t))) continue;
    const pieceId = b.settings['pieceId'];
    const material = b.settings['materialChoice'];
    out.push({ at: b.origin, ...(typeof pieceId === 'number' ? { pieceId } : typeof material === 'number' && material !== 0 ? { material } : {}) });
  }
  const pieces = asksForPiece(ctx.registry, { types: [...types] });
  const names = (w: Wants): number => (!pieces || w.pieceId !== undefined || w.material !== undefined ? 0 : 1);
  return out.sort((a, b) => names(a) - names(b));
}

/**
 * The materials that placements of one unit each will be made of, in words ("pine", "pine and granite"); '' when the stock
 * does not have them all, and for a type built of more than one unit. Asked before the commands are given.
 */
export function willUse(ctx: PanelContext, row: BuildingRow | undefined, commands: readonly Readonly<Record<string, unknown>>[]): string {
  const match = row === undefined ? '' : ofOne(row);
  if (match === '' || ctx.playground !== undefined || !ctx.readers.has('13') || !ctx.readers.has('14')) return '';
  const items = ctx.readers.of<ItemsReader>('13');
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const types = buildings.inputTypes(match);
  const ahead = waiting(ctx, buildings, types);
  if (types.length === 0 || commands.length === 0 || ahead.length + commands.length > WORKED_OUT) return '';
  const mine = commands.map((c): Wants => ({
    at: c['origin'] as TileIndex,
    ...(typeof c['pieceId'] === 'number' ? { pieceId: c['pieceId'] as EntityId } : typeof c['materialChoice'] === 'number' && c['materialChoice'] !== 0 ? { material: c['materialChoice'] } : {}),
  }));
  // Of a stack each build takes a unit.
  const used = new Map<EntityId, number>();
  for (const w of [...ahead, ...mine]) if (w.pieceId !== undefined) used.set(w.pieceId, 1);
  const spent = (): EntityId[] => Array.from(used).filter(([id, n]) => n >= (items.get(id)?.count ?? 1)).map(([id]) => id);
  const { map } = ctx.readers;
  const found: number[] = [];
  for (const [k, w] of [...ahead, ...mine].entries()) {
    let material = w.pieceId === undefined ? undefined : items.get(w.pieceId)?.material;
    if (w.pieceId === undefined) {
      const filter: ItemFilter = { types, unoccupied: true, excludeIds: spent(), ...(match === 'barrel' ? { emptyContainer: 'barrel' } : {}), ...(w.material === undefined ? {} : { materialId: w.material }) };
      const asked = leaveByName(ctx.registry, items, filter);
      const site = map.unpack(w.at);
      for (const { filter: search, within } of takesAnyMaterial(ctx.registry, asked) ? anySearches(ctx.registry, items, asked) : [{ filter: asked, within: undefined }]) {
        const id = items.findItems(search, 1, w.at, undefined, within === undefined ? undefined : { allowedTile: (t) => estDistance(site, map.unpack(t)) <= within })[0];
        if (id === undefined) continue;
        used.set(id, (used.get(id) ?? 0) + 1);
        material = items.get(id)?.material;
        break;
      }
    }
    if (k < ahead.length) continue;
    if (material === undefined) return '';
    if (!found.includes(material)) found.push(material);
  }
  if (found.length > KINDS_NAMED) return '';
  const table = ctx.registry.table<{ id: string; name: string }>('materials');
  return listText(ctx.strings, found.map((m) => table.byIndex(m)?.name ?? ''), 'and');
}
