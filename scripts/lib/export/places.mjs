// docs/03-content/places.md -> placeKinds, placeGrounds, placeHolds, placeNames, grudgeKinds.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT_DIR, asObjects, bool, compact, findTable, fixed, glyph, id, idList, int, isBlank, plain, range, readTables, words } from '../md-tables.mjs';

const PATH = join(CONTENT_DIR, 'places.md');
const bad = (section, row, column) => new Error(`places.md § ${section}: ${plain(row.kind ?? row.id)}: cannot read ${column} "${row[column]}"`);

/** A cell that may be blank: absent then. */
const optional = (cell, read) => (isBlank(cell) ? undefined : read(cell));

/** "trait `sunken_halls`, ruins" -> { trait: 'sunken_halls', ruins: true }. */
function fixedCell(row) {
  const out = {};
  for (const part of words(row.fixed)) {
    const trait = /^trait ([a-z_]+)$/.exec(part);
    if (trait !== null) out.trait = trait[1];
    else if (part === 'ruins' || part === 'beasts') out[part] = true;
    else throw bad('Kinds of place', row, 'fixed');
  }
  return out;
}

/** "1 in 3", "each 8", "3 a point", "rest" or a plain number. */
function holderNumber(row) {
  const s = plain(row.number);
  const read = (pattern) => Number(pattern.exec(s)?.[1] ?? 0);
  if (s === 'rest') return { rest: true };
  if (/^\d+$/.test(s)) return { n: Number(s) };
  if (/^1 in \d+$/.test(s)) return { oneIn: read(/^1 in (\d+)$/) };
  if (/^each \d+$/.test(s)) return { each: read(/^each (\d+)$/) };
  if (/^\d+ a point$/.test(s)) return { perPoint: read(/^(\d+) a point$/) };
  throw bad('Who holds them', row, 'number');
}

export function exportPlaceKinds() {
  const doc = readTables(PATH);
  const lies = asObjects(findTable(doc, 'Where they lie', 'travel'));
  const strong = asObjects(findTable(doc, 'How strong', 'spread'));
  const held = asObjects(findTable(doc, 'Who holds them', 'number'));
  const rows = asObjects(findTable(doc, 'Kinds of place', 'rumoured'));
  const known = new Set(rows.map((row) => id(row.id)));
  for (const row of [...lies, ...strong, ...held]) if (!known.has(id(row.kind))) throw new Error(`places.md: unknown kind "${row.kind}"`);
  const of = (table, kind) => table.filter((row) => id(row.kind) === kind);
  return rows.map((row) => {
    const kind = id(row.id);
    const s = of(strong, kind);
    if (s.length !== 1) throw new Error(`places.md § How strong: ${kind} has ${s.length} rows`);
    return {
      id: kind,
      name: plain(row.name),
      rumoured: plain(row.rumoured),
      glyph: glyph(row.glyph),
      fg: id(row.fg),
      permille: int(row['‰']),
      fixed: fixedCell(row),
      ground: id(row.ground),
      offends: idList(row.offends),
      wave: int(row.wave),
      lies: of(lies, kind).map((l) => compact({
        volcano: optional(l.volcano, bool),
        river: optional(l.river, bool),
        deepness: optional(l.deepness, int),
        peril: optional(l.peril, int),
        biomes: optional(l.biomes, words),
        people: optional(l.people, id),
        travel: optional(l.travel, range),
      })),
      strength: compact({
        base: int(s[0].base),
        spread: int(s[0].spread),
        perYear: fixed(s[0]['a year']),
        max: int(s[0].max),
        near: optional(s[0].near, int),
        morale: optional(s[0].morale, int),
        emptyYears: optional(s[0].empty, int),
        backPercent: optional(s[0].back, int),
        backMax: optional(s[0]['back max'], int),
        wary: optional(s[0].wary, bool),
      }),
      holders: of(held, kind).map((h) => compact({
        species: id(h.species),
        number: holderNumber(h),
        onTop: optional(h['on top'], bool),
        strength: optional(h.strength, int),
        tier: optional(h.tier, int),
        grain: optional(h.grain, range),
        people: optional(h.people, id),
        role: optional(h.role, (cell) => plain(cell).split(' ')[0]),
        gear: optional(h.role, (cell) => int(plain(cell).split(' ')[1])),
        year: optional(h.year, int),
      })),
    };
  });
}

export function exportPlaceGrounds() {
  return asObjects(findTable(readTables(PATH), 'Grounds', 'spots')).map((row) => ({ id: id(row.id), spots: words(row.spots) }));
}

/** "volcano", "tier 2", "beast roc", "people hillfolk" or a biome. */
function whereCell(row) {
  if (isBlank(row.where)) return undefined;
  const s = plain(row.where);
  const tier = /^tier (\d)$/.exec(s);
  const beast = /^beast (\w+)$/.exec(s);
  if (beast !== null) return { beast: beast[1] };
  const people = /^people (\w+)$/.exec(s);
  if (people !== null) return { people: people[1] };
  return s === 'volcano' ? { volcano: true } : tier !== null ? { tier: Number(tier[1]) } : { biome: s };
}

export function exportPlaceHolds() {
  return asObjects(findTable(readTables(PATH), 'What they hold', '‰')).map((row) => {
    const count = range(row.count);
    const chance = /^(=)?\s*(\d+)?$/.exec(plain(row['‰']));
    if (count === null) throw bad('What they hold', row, 'count');
    if (chance === null || (chance[1] === undefined && chance[2] === undefined)) throw bad('What they hold', row, '‰');
    const rock = /^(gem|flux|ore) of the rock$/.exec(plain(row.material));
    const goods = idList(row.good);
    return compact({
      kind: id(row.kind),
      what: id(row.what),
      goods: goods.length === 0 ? undefined : goods,
      materials: rock !== null || isBlank(row.material) ? undefined : idList(row.material),
      ofTheRock: rock?.[1],
      count,
      permille: chance[2] === undefined ? 1000 : Number(chance[2]),
      withAbove: chance[1] === undefined ? undefined : true,
      on: id(row.on),
      where: whereCell(row),
    });
  });
}

export function exportPlaceNames() {
  const text = readFileSync(PATH, 'utf8');
  const first = /\*\*First words \((\d+)\):\*\* ([^\n]+)\./.exec(text);
  if (first === null) throw new Error('places.md § Names of places: no list of first words');
  const list = first[2].split(',').map((w) => w.trim());
  if (list.length !== Number(first[1])) throw new Error(`places.md § Names of places: ${list.length} first words, not ${first[1]}`);
  return {
    first: list,
    forms: asObjects(findTable(readTables(PATH), 'Names of places', 'form')).map((row) => compact({
      kinds: idList(row.kinds),
      people: optional(row.people, id),
      form: plain(row.form),
      first: optional(row['first words'], words),
      second: words(row['second words']),
    })),
  };
}

export function exportGrudgeKinds() {
  return asObjects(findTable(readTables(PATH), 'The grudge book', 'taker')).map((row) => compact({
    id: id(row.id),
    taker: optional(row.taker, id),
    places: idList(row.places),
    years: optional(row.years, int),
  }));
}
