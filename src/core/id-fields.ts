/**
 * The component fields that hold content indices, and their conversion to and from string ids.
 *
 * `save-format.md` § Serialization helpers: "Content references are written as string ids: every
 * component field typed `Idx<…>` is converted through `registry.idOf` on save and
 * `registry.indexOf` on load (a table of which fields are indices is generated from the component
 * schemas)". The table below is what `scripts/parse-id-fields.mjs` generates from
 * `schemas/components.md`; `test/unit/save-game.test.ts` fails when the two differ. The string ids
 * the save references feed the content soft match of `content-pipeline.md` (docs/04-implementation/save-format.md § Serialization helpers,
 * D-080).
 */

import type { Registry } from './registry';

export interface IdField {
  /** The component name. */
  readonly component: string;
  /** Field path: `.` a nested record, `[]` every element of an array. */
  readonly path: string;
  /** The content table the index points into. */
  readonly table: string;
  /** The field may also hold a plain string that is not an id (`WorkOrder.materialFilter`). */
  readonly orString: boolean;
}

/** Generated from `schemas/components.md` by `scripts/parse-id-fields.mjs`. */
export const ID_FIELDS: readonly IdField[] = Object.freeze([
  { component: 'Creature', path: 'species', table: 'creatures', orString: false },
  { component: 'Creature', path: 'bodyPlan', table: 'bodyPlans', orString: false },
  { component: 'Skills', path: 'lastRaised', table: 'skills', orString: false },
  { component: 'Personality', path: 'traits[]', table: 'personality', orString: false },
  { component: 'Personality', path: 'likes[]', table: 'likes', orString: false },
  { component: 'Mood', path: 'thoughts[].thought', table: 'thoughts', orString: false },
  { component: 'Item', path: 'type', table: 'items', orString: false },
  { component: 'Item', path: 'material', table: 'materials', orString: false },
  { component: 'Item', path: 'stone', table: 'materials', orString: false },
  { component: 'Item', path: 'enchant.id', table: 'enchants', orString: false },
  { component: 'Item', path: 'dish', table: 'items', orString: false },
  { component: 'Item', path: 'seasoned[]', table: 'materials', orString: false },
  { component: 'Item', path: 'stuffing', table: 'materials', orString: false },
  { component: 'Item', path: 'art.traits[]', table: 'itemTraits', orString: false },
  { component: 'Item', path: 'art.kind', table: 'killerKinds', orString: false },
  { component: 'Item', path: 'art.quirk', table: 'itemQuirks', orString: false },
  { component: 'Corpse', path: 'species', table: 'creatures', orString: false },
  { component: 'Building', path: 'type', table: 'buildings', orString: false },
  { component: 'Building', path: 'material', table: 'materials', orString: false },
  { component: 'Workshop', path: 'orders[].recipe', table: 'recipes', orString: false },
  { component: 'Workshop', path: 'orders[].materialFilter', table: 'materials', orString: true },
  { component: 'Workshop', path: 'orders[].targetType', table: 'items', orString: false },
  { component: 'Workshop', path: 'outOfReach[].material', table: 'materials', orString: true },
  { component: 'Workshop', path: 'outOfReach[].target', table: 'items', orString: false },
  { component: 'Zone', path: 'type', table: 'zoneTypes', orString: false },
  { component: 'Projectile', path: 'spell', table: 'spells', orString: false },
  { component: 'Crop', path: 'plant', table: 'plants', orString: false },
  { component: 'Risen', path: 'fromSpecies', table: 'creatures', orString: false },
  { component: 'Lingering', path: 'traits[]', table: 'personality', orString: false },
  { component: 'Lingering', path: 'killerSpecies', table: 'creatures', orString: false },
  { component: 'Lingering', path: 'wishSkill', table: 'skills', orString: false },
]);

/**
 * Id fields whose negative numbers name a row of another table. Not generated: `schemas/components.md`
 * says it in a comment, "a study order: minus its Idx<StudyDef>" (12 § Studies). A negative number
 * is saved as `prefix` and that row's id (a study order as its trial recipe's id, `study:ws_kiln`,
 * the prefix `TRIAL_PREFIX` of `systems/workshops/studies.ts`), and read back to the negative number
 * (`save-format.md` § Versions, T-1234).
 */
export const NEGATED_ID_FIELDS: readonly { readonly component: string; readonly path: string; readonly table: string; readonly prefix: string }[] = Object.freeze([
  { component: 'Workshop', path: 'orders[].recipe', table: 'studies', prefix: 'study:' },
]);

/** One step of a path: a key, and whether every element of the list there is meant. */
interface Step { readonly key: string; readonly each: boolean }
/** An id field made ready for the conversions, which go through every thing of a hall: its path split, and what a negative number in it names. */
interface ReadyField extends IdField {
  readonly steps: readonly Step[];
  readonly negated: { readonly table: string; readonly prefix: string } | undefined;
}
const READY: ReadonlyMap<string, readonly ReadyField[]> = (() => {
  const out = new Map<string, ReadyField[]>();
  for (const f of ID_FIELDS) {
    const steps = f.path.split('.').map((step) => (step.endsWith('[]') ? { key: step.slice(0, -2), each: true } : { key: step, each: false }));
    const negated = NEGATED_ID_FIELDS.find((n) => n.component === f.component && n.path === f.path);
    out.set(f.component, [...(out.get(f.component) ?? []), { ...f, steps, negated }]);
  }
  return out;
})();
const NO_FIELDS: readonly ReadyField[] = [];

/** The id fields of one component. */
function idFieldsOf(component: string): readonly ReadyField[] {
  return READY.get(component) ?? NO_FIELDS;
}

/**
 * Apply `fn` to every leaf a path names, in place on a (fresh, plain) value. `traits[]` maps the
 * elements of `traits`; `thoughts[].thought` the `thought` of every element.
 */
function mapPath(value: unknown, steps: readonly Step[], fn: (leaf: unknown) => unknown, at = 0): void {
  if (value === null || typeof value !== 'object') return;
  const { key, each } = steps[at] as Step;
  const record = value as Record<string, unknown>;
  const field = record[key];
  if (field === undefined) return;
  const last = at === steps.length - 1;
  if (each) {
    if (!Array.isArray(field)) return;
    if (last) record[key] = field.map((leaf) => fn(leaf));
    else for (let k = 0; k < field.length; k += 1) mapPath(field[k], steps, fn, at + 1);
  } else if (last) record[key] = fn(field);
  else mapPath(field, steps, fn, at + 1);
}

/** The leaves {@link mapPath} would change, only looked at: no copy is made for it. */
function readPath(value: unknown, steps: readonly Step[], look: (leaf: unknown) => void, at = 0): void {
  if (value === null || typeof value !== 'object') return;
  const { key, each } = steps[at] as Step;
  const field = (value as Record<string, unknown>)[key];
  if (field === undefined || (each && !Array.isArray(field))) return;
  const last = at === steps.length - 1;
  const found = each ? field as readonly unknown[] : [field];
  for (let k = 0; k < found.length; k += 1) {
    if (last) look(found[k]);
    else readPath(found[k], steps, look, at + 1);
  }
}

/** A deep copy of plain data (typed arrays copied too), so conversion never touches live state. */
export function clonePlain<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (ArrayBuffer.isView(value)) return (value as unknown as { slice(): unknown }).slice() as T;
  if (Array.isArray(value)) return value.map(clonePlain) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>)) {
    out[key] = clonePlain((value as Record<string, unknown>)[key]);
  }
  return out as T;
}

/**
 * The save form of a component value: every id field as its string id (`null` for index 0,
 * "none"). Returns a copy; the live value is not changed.
 */
export function idsToStrings(component: string, value: unknown, registry: Registry): unknown {
  const fields = idFieldsOf(component);
  const copy = clonePlain(value);
  for (let k = 0; k < fields.length; k += 1) {
    const f = fields[k] as ReadyField;
    const table = registry.table(f.table);
    const { negated } = f;
    mapPath(copy, f.steps, (leaf) => {
      if (typeof leaf !== 'number') return leaf;
      if (leaf < 0 && negated !== undefined) return `${negated.prefix}${registry.table(negated.table).idOf(-leaf)}`;
      return leaf === 0 ? null : table.idOf(leaf);
    });
  }
  return copy;
}

/**
 * The inverse of {@link idsToStrings}, in place on a freshly parsed value. A string that is not
 * an id of the table stays a string when the field allows one, and throws otherwise (the soft
 * match of the load procedure refuses such saves before this runs).
 */
export function stringsToIds(component: string, value: unknown, registry: Registry): unknown {
  const fields = idFieldsOf(component);
  for (let k = 0; k < fields.length; k += 1) {
    const f = fields[k] as ReadyField;
    const table = registry.table(f.table);
    const { negated } = f;
    mapPath(value, f.steps, (leaf) => {
      if (leaf === null) return f.orString ? null : 0;
      if (typeof leaf !== 'string') return leaf;
      if (negated !== undefined && leaf.startsWith(negated.prefix) && !table.has(leaf)) {
        return -registry.table(negated.table).index(leaf.slice(negated.prefix.length));
      }
      if (f.orString && !table.has(leaf)) return leaf;
      return table.index(leaf);
    });
  }
  return value;
}

/**
 * Every string id the saved component values reference, for the content soft match
 * (`save-format.md` § Load procedure step 2). Strings of an `orString` field that are not ids of
 * its table are not references.
 */
export function referencedIds(
  components: Readonly<Record<string, readonly (readonly [number, unknown])[]>>,
  isId?: (table: string, id: string) => boolean,
): string[] {
  const out = new Set<string>();
  for (const name of Object.keys(components)) {
    const rows = components[name] ?? [];
    for (const f of idFieldsOf(name)) {
      const { negated } = f;
      const look = (leaf: unknown): void => {
        if (typeof leaf !== 'string') return;
        // A negated id names a row of its own table; one that table lacks is referenced whole
        // (`study:ws_gone`), which no table has, so the soft match refuses it.
        if (negated !== undefined && leaf.startsWith(negated.prefix)) {
          const id = leaf.slice(negated.prefix.length);
          out.add(isId === undefined || isId(negated.table, id) ? id : leaf);
        } else if (!f.orString || isId === undefined || isId(f.table, leaf)) out.add(leaf);
      };
      for (let r = 0; r < rows.length; r += 1) readPath((rows[r] as readonly [number, unknown])[1], f.steps, look);
    }
  }
  return Array.from(out).sort();
}
