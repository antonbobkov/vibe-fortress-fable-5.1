/**
 * The record of a fight as a save keeps it, for as long as the fight can be watched (`02-systems/27-sorties.md` § The
 * tale). Of a record's 25 to 50 KB most is said over and over: every thing a dwarf wears has the same ten fields, nearly
 * all with the same value. {@link packed} writes for each component the value its fields have most often, once, and for
 * each row what differs. {@link unpacked} gives the same record back.
 */

import type { EntityKind } from '@core/entities';
import type { CrossingRow, PocketInput, PocketResult } from '@core/pocket';
import { canonicalJson } from '@core/registry';
import type { EntityId } from '@core/types';
import type { FilmedEnd } from './order';

type Fields = Readonly<Record<string, unknown>>;

/** A component: its fields in order, the usual value of each, and which fields are not in every row (those are always written). */
type Usual = readonly (readonly [field: string, usual: unknown] | readonly [field: string])[];
/** A row's component: the fields of it that differ, by their number in {@link Usual}. */
type Differs = readonly (readonly [field: number, value: unknown])[];

export interface PackedInput {
  readonly rest: Omit<PocketInput, 'party'> & { readonly party: Omit<PocketInput['party'], 'rows'> };
  readonly names: readonly string[];
  readonly usual: readonly Usual[];
  /** Id, kind, and by component its number in `names` and what differs. */
  readonly rows: readonly (readonly [EntityId, EntityKind, readonly (readonly [number, Differs])[]])[];
}

const said = canonicalJson;

function usualOf(all: readonly Fields[]): Usual {
  const fields = [...new Set(all.flatMap((c) => Object.keys(c)))].sort();
  return fields.map((field) => {
    if (!all.every((c) => field in c)) return [field] as const;
    const tally = new Map<string, { n: number; value: unknown }>();
    for (const c of all) {
      const key = said(c[field]);
      const row = tally.get(key) ?? { n: 0, value: c[field] };
      row.n += 1;
      tally.set(key, row);
    }
    return [field, [...tally.values()].reduce((a, b) => (b.n > a.n ? b : a)).value] as const;
  });
}

export function packed(input: PocketInput): PackedInput {
  const { party: { rows, ...party }, ...rest } = input;
  // By name: after a load the components of a party stand in another order, and the record must be the same.
  const names = [...new Set(rows.flatMap((r) => Object.keys(r.components)))].sort();
  const usual = names.map((name) => usualOf(rows.flatMap((r) => (name in r.components ? [r.components[name] as Fields] : []))));
  return structuredClone({
    rest: { ...rest, party }, names, usual,
    rows: rows.map(({ id, kind, components }) => [id, kind, names.flatMap((name, k) => {
      const component = components[name];
      if (component === undefined) return [];
      const differs = (usual[k] as Usual).flatMap(([field, ...common], n) => {
        const value = (component as Fields)[field];
        return field in (component as Fields) && (common.length === 0 || said(value) !== said(common[0])) ? [[n, value] as const] : [];
      });
      return [[k, differs] as const];
    })] as const),
  });
}

export function unpacked(pack: PackedInput): PocketInput {
  const rows = pack.rows.map(([id, kind, components]): CrossingRow => ({
    id, kind,
    components: Object.fromEntries(components.map(([k, differs]) => {
      const own = new Map(differs);
      return [pack.names[k] as string, Object.fromEntries((pack.usual[k] as Usual).flatMap(([field, ...common], n) => (own.has(n) ? [[field, own.get(n)]] : common.length > 0 ? [[field, common[0]]] : [])))];
    })),
  }));
  const { party, ...rest } = pack.rest;
  return structuredClone({ ...rest, party: { ...party, rows } });
}

/** What is kept of a fight's end beside its film: the marks on the screen's bar and the words under it. */
export function endOfFilm(result: PocketResult): FilmedEnd {
  const { outcome, ticks, going, moments, takings, dead, digest, taken } = result;
  return structuredClone({ outcome, ticks, ...(going === undefined ? {} : { going }), moments, takings, dead, digest, ...(taken.length === 0 ? {} : { caged: taken.map((t) => t.id) }) });
}
