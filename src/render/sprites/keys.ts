/**
 * Sprite keys and their fallback chains (`01-architecture/graphical-mode.md` § The sprite atlas;
 * 23 § Graphical mode › The sprite atlas, Fallback).
 *
 * A key names what a sprite shows by content id: `<namespace>:<id>`. The chain of a key lists the
 * keys tried for it, most specific first; the atlas draws the first that has art, and the content
 * row's glyph when none has:
 *
 *     creature:<id>  -> body:<body plan>                                   -> the glyph
 *     item:<id>      -> item-cat:<category path, longest first> -> item:generic -> the glyph
 *     building:<id>  -> building-tag:<function tag, in the row's order>     -> the glyph
 *     plant:<id>     -> plant-kind:<kind>                                   -> the glyph
 *     pile:<item id> -> pile:generic -> item:<id> and its chain                -> the glyph
 *
 * A `pile:` key is an items row's pile (a stack of more than one unit): it has the row's glyph and
 * colour, as the row's `item:` key has them, but no namespace of its own among the content
 * namespaces (it adds no row to the coverage counts).
 *
 * `tile:<kind>/<finish>`, `fx:`, `icon:`, `portrait:`, the shared keys themselves (`body:`,
 * `item-cat:`, `building-tag:`, `plant-kind:`) and the art's own part keys (`dwarf:<part>/<style>`,
 * `gear:<item id>`, `skeleton:<plan>`) have no chain: the key alone. A namespace is any lower-case
 * word; only the four content namespaces have chains. The body plan, the
 * category, the tags, the kind, the glyph and the colour are read from the content tables; no table
 * gains a column.
 */

import type { Registry } from '@core/registry';

/** A sprite's name: `'tile:wall/rough'`, `'building:forge'`, `'item:short_sword'`, `'creature:wolf'`, … */
export type SpriteKey = string;

/** A key's namespace: a lower-case word, hyphens allowed (`tile`, `item-cat`, `building-tag`, `gear`, …). */
const NAMESPACE = /^[a-z][a-z-]*$/;

/** The four content tables whose rows have keys and chains, by namespace. */
export const CONTENT_NAMESPACES = ['creature', 'item', 'building', 'plant'] as const;
export type ContentNamespace = (typeof CONTENT_NAMESPACES)[number];

/** The shared sprite every item without art of its own or of its category falls back to. */
export const GENERIC_ITEM_KEY: SpriteKey = 'item:generic';

/** The shared pile every items row's `pile:<id>` without art of its own falls back to. */
export const GENERIC_PILE_KEY: SpriteKey = 'pile:generic';

/** The namespace of an items row's pile. */
export const PILE_NAMESPACE = 'pile';

/** A key split at its first colon. */
export interface ParsedKey {
  readonly ns: string;
  readonly id: string;
}

export function parseKey(key: SpriteKey): ParsedKey {
  const at = key.indexOf(':');
  const ns = at < 0 ? '' : key.slice(0, at);
  const id = at < 0 ? '' : key.slice(at + 1);
  if (!NAMESPACE.test(ns) || id === '' || /\s/.test(id)) throw new RangeError(`sprite: bad key "${key}"`);
  return { ns, id };
}

export function isSpriteKey(key: string): boolean {
  try {
    parseKey(key);
    return true;
  } catch {
    return false;
  }
}

/** What the chains need of a content row: what it falls back through, and its glyph and colour. */
export interface KeyRow {
  /** The keys after the row's own, most specific first (the generic item last). */
  readonly shared: readonly SpriteKey[];
  /** The glyph drawn when nothing has art: a single character. */
  readonly glyph: string;
  /** The palette id of the glyph's colour, or null when it takes the material's (or the caller's) colour. */
  readonly fg: string | null;
}

interface CreatureRowLike { readonly id: string; readonly plan: string; readonly glyph: string; readonly fg: string }
interface ItemRowLike { readonly id: string; readonly category: string; readonly glyph: string; readonly fg?: string }
interface BuildingRowLike { readonly id: string; readonly tags: readonly string[]; readonly glyph?: string; readonly pattern?: string }
interface PlantRowLike { readonly id: string; readonly kind: string; readonly glyph: string; readonly fg: string }
interface PatternRowLike { readonly id: string; readonly rows: readonly string[] }

/** The first character of a glyph field (a field may hold more than one code unit). */
function firstChar(text: string | undefined): string {
  return Array.from(text ?? '')[0] ?? '?';
}

/** `'food/meat/raw'` -> `['food/meat/raw', 'food/meat', 'food']`. */
export function categoryPaths(category: string): string[] {
  const parts = category.split('/').filter((p) => p !== '');
  const out: string[] = [];
  for (let n = parts.length; n > 0; n -= 1) out.push(parts.slice(0, n).join('/'));
  return out;
}

/**
 * A building's fallback glyph: its row's glyph, else the middle cell of its workshop pattern (the
 * pattern as drawn north at top), else `?`.
 */
function buildingGlyph(row: BuildingRowLike, patterns: ReadonlyMap<string, readonly string[]>): string {
  if (row.glyph !== undefined && row.glyph !== '') return firstChar(row.glyph);
  const rows = row.pattern === undefined ? undefined : patterns.get(row.pattern);
  if (rows !== undefined && rows.length > 0) {
    const mid = Array.from(rows[Math.floor(rows.length / 2)] ?? '');
    return mid[Math.floor(mid.length / 2)] ?? '?';
  }
  return '?';
}

/** The content rows of the four tables, keyed by their own sprite keys, with what their chains need. */
export class SpriteKeyTable {
  private readonly rows = new Map<SpriteKey, KeyRow>();
  private readonly byNs = new Map<ContentNamespace, SpriteKey[]>();

  constructor(registry: Registry) {
    const add = (ns: ContentNamespace, id: string, row: KeyRow): void => {
      const key = `${ns}:${id}`;
      this.rows.set(key, row);
      const list = this.byNs.get(ns) ?? [];
      list.push(key);
      this.byNs.set(ns, list);
    };
    const creatures = registry.table<CreatureRowLike>('creatures');
    for (const id of creatures.ids()) {
      const row = creatures.byId(id) as CreatureRowLike;
      add('creature', id, { shared: [`body:${row.plan}`], glyph: firstChar(row.glyph), fg: row.fg });
    }
    const items = registry.table<ItemRowLike>('items');
    for (const id of items.ids()) {
      const row = items.byId(id) as ItemRowLike;
      const fg = row.fg === undefined || row.fg === 'material' ? null : row.fg;
      const shared = [...categoryPaths(row.category).map((p) => `item-cat:${p}`), GENERIC_ITEM_KEY];
      add('item', id, { shared, glyph: firstChar(row.glyph), fg });
      // Its pile: the generic pile, then the row's own picture and its chain; not a content namespace.
      this.rows.set(`${PILE_NAMESPACE}:${id}`, { shared: [GENERIC_PILE_KEY, `item:${id}`, ...shared], glyph: firstChar(row.glyph), fg });
    }
    const patterns = new Map<string, readonly string[]>();
    const patternTable = registry.table<PatternRowLike>('patterns');
    for (const id of patternTable.ids()) patterns.set(id, (patternTable.byId(id) as PatternRowLike).rows);
    const buildings = registry.table<BuildingRowLike>('buildings');
    for (const id of buildings.ids()) {
      const row = buildings.byId(id) as BuildingRowLike;
      add('building', id, { shared: row.tags.map((t) => `building-tag:${t}`), glyph: buildingGlyph(row, patterns), fg: null });
    }
    const plants = registry.table<PlantRowLike>('plants');
    for (const id of plants.ids()) {
      const row = plants.byId(id) as PlantRowLike;
      add('plant', id, { shared: [`plant-kind:${row.kind}`], glyph: firstChar(row.glyph), fg: row.fg });
    }
  }

  /** The row of a content key (`creature:wolf`, or an items row's pile, `pile:cheese`), or undefined for another key or an unknown id. */
  row(key: SpriteKey): KeyRow | undefined {
    return this.rows.get(key);
  }

  /** Every content key of a namespace, in the table's row order. */
  keys(ns: ContentNamespace): readonly SpriteKey[] {
    return this.byNs.get(ns) ?? [];
  }

  /** Every content key of the four tables. */
  all(): readonly SpriteKey[] {
    return CONTENT_NAMESPACES.flatMap((ns) => this.keys(ns));
  }

  /**
   * The keys tried for `key`, most specific first: the key itself, then its shared keys. The glyph,
   * which ends every content chain, is not a key: {@link row} gives it.
   */
  chain(key: SpriteKey): SpriteKey[] {
    parseKey(key);
    const row = this.rows.get(key);
    return row === undefined ? [key] : [key, ...row.shared];
  }
}
