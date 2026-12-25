// docs/03-content/personality-and-thoughts.md and names.md -> personality, thoughts, names.

import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import {
  CONTENT_DIR,
  asObjects,
  byId,
  compact,
  findTable,
  id,
  int,
  isBlank,
  plain,
  readTables,
} from '../md-tables.mjs';

/** "negatives ×0.5", "social ×2, `lonely` ×2", "room thoughts ×0.5 both ways". */
function parseScales(cell) {
  const out = [];
  for (const part of plain(cell).split(',')) {
    const m = /([a-z_ ]+?)\s*[×x]\s*([\d.]+)/.exec(part.trim());
    if (m === null) continue;
    out.push({
      group: m[1].trim().replace(/\s+thoughts$/, '').replace(/\s+/g, '_'),
      mult: Math.round(Number(m[2]) * 1000),
    });
  }
  return out;
}

export function exportPersonality() {
  const tables = readTables(join(CONTENT_DIR, 'personality-and-thoughts.md'));
  const table = findTable(tables, 'Personality traits', 'pair');
  return byId(
    asObjects(table).map((row) => ({
      id: plain(row.id),
      name: plain(row.name),
      pair: plain(row.pair),
      freq: int(row.freq),
      base: int(row.base),
      scales: parseScales(row['groups scaled']),
      description: unquote(row['description shown']),
    })),
  );
}

function unquote(cell) {
  const s = String(cell ?? '').trim();
  const m = /^"([\s\S]*)"$/.exec(s);
  return m === null ? plain(s) : m[1];
}

const THOUGHT_SECTIONS = [
  ['Standing needs (group `need`)', 'need'],
  ['Standing conditions', null],
  ['Food and drink', null],
  ['Sleep', null],
  ['Social and comfort', null],
  ['Work and skill', null],
  ['Weather', null],
  ['Loss and fear', null],
  ['Pride and relief', null],
];

/** personality-and-thoughts.md § Announcement flags. */
const ANNOUNCED = new Set(['made_masterwork', 'legendary', 'hearth_lit', 'raid_repelled', 'argued', 'glad_of_relic']);

/**
 * A trigger cell is either an event name with a qualifier ("`MealEaten` easy") or a condition in
 * words ("hunger >= 50"). Both shapes of `ThoughtDef.trigger` in content-rows.md are produced.
 */
function parseTrigger(cell) {
  const raw = plain(cell);
  const event = /\b([A-Z][A-Za-z]+)\b/.exec(raw);
  if (event === null) return { condition: raw };
  const rest = raw.slice((event.index ?? 0) + event[1].length).trim();
  return compact({ event: event[1], target: rest.length > 0 ? rest : 'self' });
}

export function exportThoughts() {
  const tables = readTables(join(CONTENT_DIR, 'personality-and-thoughts.md'));
  const out = [];
  for (const [heading, defaultGroup] of THOUGHT_SECTIONS) {
    const table = findTable(tables, heading, 'trigger');
    for (const row of asObjects(table)) {
      const tid = plain(row.id);
      if (!/^[a-z][a-z0-9_]*$/.test(tid)) continue;
      const valueCell = plain(row.value);
      const numeric = /^[+-]?\d+$/.test(valueCell.replace(/\s/g, ''));
      const hoursCell = plain(row.hours ?? '');
      out.push(
        compact({
          id: tid,
          name: tid.replace(/_/g, ' ').replace(/\bgloam\b/, 'goblin'),
          text: unquote(row.text),
          value: numeric ? int(valueCell) : { formula: valueCell },
          hours: hoursCell === '' || hoursCell === '—' || hoursCell === 'standing' ? null : int(hoursCell),
          decay: isBlank(row.decay) ? 'standing' : plain(row.decay),
          cap: isBlank(row.cap) ? 1 : int(row.cap, 1),
          group: isBlank(row.group) ? (defaultGroup ?? 'none') : plain(row.group),
          trigger: parseTrigger(row.trigger),
          announce: ANNOUNCED.has(tid),
        }),
      );
    }
  }
  return byId(out);
}

/**
 * personality-and-thoughts.md § Whims: what the Thane may wish for in a season (10 § The Thane's
 * whim). The `what` cell names the item or building type first ("any item" for any), then "and
 * `type`" for a second building type, "of `material`", "of <quality> quality", "made up with
 * feathers" and "in a `zone`" or "in the Thane's `zone`". A `tier`, `engraved` or `smoothed` row names its
 * zone first and no item. `winter` is `first`, `only` or a dash.
 */
const WHIM_QUALITY = { fine: 2, superior: 3, exceptional: 4, masterwork: 5 };
export function exportWhims() {
  const tables = readTables(join(CONTENT_DIR, 'personality-and-thoughts.md'));
  return byId(
    asObjects(findTable(tables, 'Whims', 'kind')).map((row) => {
      const what = String(row.what ?? '');
      const kind = plain(row.kind);
      const zoneFirst = kind === 'tier' || kind === 'engraved' || kind === 'smoothed';
      const type = zoneFirst ? undefined : /^\s*any item/.test(plain(what)) ? 'any' : /^\s*`([a-z_]+)`/.exec(what)?.[1];
      if (type === undefined && !zoneFirst) throw new Error('personality-and-thoughts.md § Whims: no type in ' + what);
      const quality = /of ([a-z]+) quality/.exec(what)?.[1];
      return compact({
        id: id(row.id),
        kind,
        item: type,
        also: /^\s*`[a-z_]+` and `([a-z_]+)`/.exec(what)?.[1],
        material: /of `([a-z_]+)`/.exec(what)?.[1],
        quality: quality === undefined ? undefined : WHIM_QUALITY[quality],
        bedding: /made up with feathers/.test(what) ? 'feather' : undefined,
        zone: zoneFirst ? /`([a-z_]+)`/.exec(what)?.[1] : /in (?:a|the Thane's) `([a-z_]+)`/.exec(what)?.[1],
        thane: /the Thane's/.test(what) ? true : undefined,
        count: int(row.count),
        winter: isBlank(row.winter) ? undefined : plain(row.winter),
        text: unquote(row.text),
      });
    }),
  );
}

/** personality-and-thoughts.md § Habits: what a lingerer does each night, by its first trait (10 § The lingering). */
export function exportHabits() {
  const tables = readTables(join(CONTENT_DIR, 'personality-and-thoughts.md'));
  return byId(asObjects(findTable(tables, 'Habits', 'trait')).map((row) => ({ id: id(row.id), trait: id(row.trait), text: unquote(row.text) })));
}

/** personality-and-thoughts.md § Wishes: what lets a lingerer go besides a grave (10 § The lingering). */
export function exportWishes() {
  const tables = readTables(join(CONTENT_DIR, 'personality-and-thoughts.md'));
  return byId(asObjects(findTable(tables, 'Wishes', 'text')).map((row) => ({ id: id(row.id), text: unquote(row.text) })));
}

/**
 * personality-and-thoughts.md § Likes: what a dwarf may like (15 § Likes). A `material` row names a
 * material, an `item` row an item type; the row's id is that material's or type's id.
 */
export function exportLikes() {
  const tables = readTables(join(CONTENT_DIR, 'personality-and-thoughts.md'));
  return byId(
    asObjects(findTable(tables, 'Likes', 'kind')).map((row) => {
      const kind = plain(row.kind);
      if (kind !== 'material' && kind !== 'item') throw new Error('personality-and-thoughts.md § Likes: unknown kind ' + kind);
      const target = id(row.id);
      return compact({
        id: target,
        material: kind === 'material' ? target : undefined,
        item: kind === 'item' ? target : undefined,
        freq: int(row.freq),
      });
    }),
  );
}

// ---------- names ----------

function listAfter(text, label) {
  const re = new RegExp(`\\*\\*${label}[^*]*\\*\\*\\s*([^\\n]*)`);
  const m = re.exec(text);
  if (m === null) throw new Error(`names.md: no list for "${label}"`);
  return m[1]
    .replace(/\.$/, '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function exportNames() {
  const text = readFileSync(join(CONTENT_DIR, 'names.md'), 'utf8');
  const tables = readTables(join(CONTENT_DIR, 'names.md'));

  const regionFlavor = {};
  for (const row of asObjects(findTable(tables, 'Region names', 'Flavor words'))) {
    regionFlavor[plain(row['Biome group']).replace(/,\s*/g, '|')] = plain(row['Flavor words'])
      .split(',')
      .map((s) => s.trim());
  }
  const landform = {};
  for (const row of asObjects(findTable(tables, 'Region names', 'Landform'))) {
    landform[plain(row.Landform)] = plain(row.Words)
      .split(',')
      .map((s) => s.trim());
  }

  const animals = /## Animal names\s*\n\s*[^:]*:\s*([^\n]*)/.exec(text);
  const squads = /## Squad names \(defaults\)\s*\n\s*([^\n]*)/.exec(text);
  const gloam = /goblin prefix \(([^)]*)\)/.exec(text);
  const needsSpace = /"needs space":\s*([^)]*)\)/.exec(text);

  return {
    givenA: listAfter(text, 'List A'),
    givenB: listAfter(text, 'List B'),
    shared: listAfter(text, 'Shared'),
    hallFirst: listAfter(text, 'First'),
    hallSecond: listAfter(text, 'Second'),
    fortressPrefix: listAfter(text, 'Prefix'),
    fortressSuffix: listAfter(text, 'Suffix'),
    needsSpace:
      needsSpace === null
        ? []
        : needsSpace[1].split(',').map((s) => s.trim().replace(/\s*→.*$/, '')).filter(Boolean),
    regionFlavor,
    landform,
    animals: animals === null ? [] : animals[1].replace(/\.$/, '').split(',').map((s) => s.trim()),
    dishes: {
      easy: ['stew', 'mash', 'broth', 'fry'],
      fine: ['roast', 'pie', 'pottage', 'hash'],
      lavish: ['feast', 'banquet', 'glory', 'delight'],
    },
    squads:
      squads === null
        ? []
        : squads[1]
            .replace(/\.\s*The player renames freely\.?/, '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    travellers: { hillfolk: listAfter(text, 'Hillfolk'), wildwood: listAfter(text, 'Wildwood') },
    gloamPrefix: gloam === null ? [] : gloam[1].split(',').map((s) => s.trim()),
  };
}

export { id, isBlank };
