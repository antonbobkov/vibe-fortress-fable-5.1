// docs/03-content/{embark-catalog,threat-schedules,caravan-goods}.md ->
// embarkCatalog, embarkPresets, threatSchedules, partyCompositions, gearTiers, cavernSpawns,
// deepThresholds, caravanGoods, preferences, reputationEvents, siegeBreakers, risings.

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
  range,
  readTables,
  SEASONS,
  ticked,
  weighted,
} from '../md-tables.mjs';

// ---------- embark ----------

const EMBARK_SECTIONS = [
  'Tools and weapons', 'Food', 'Drink (each entry is a barrel with 20 units)',
  'Seeds (bags of 10)', 'Materials', 'Furniture', 'Animals',
];

/** The category each section's rows carry: the embark screen's groups (docs/03-content/embark-catalog.md). */
const EMBARK_CATEGORIES = ['tools', 'food', 'drink', 'seeds', 'materials', 'furniture', 'animals'];

export function exportEmbarkCatalog() {
  const tables = readTables(join(CONTENT_DIR, 'embark-catalog.md'));
  const out = [];
  for (const [sectionIndex, section] of EMBARK_SECTIONS.entries()) {
    const table = findTable(tables, section, 'price');
    const category = EMBARK_CATEGORIES[sectionIndex];
    const isSeeds = section.startsWith('Seeds');
    for (const row of asObjects(table)) {
      const itemCell = plain(row.item ?? '');
      const marks = ticked(row.item ?? '');
      const countMatch = /×\s*(\d+)/.exec(itemCell);
      const inContainer = /in `([a-z_]+)`/.exec(itemCell);
      const plusContainer = marks.length > 1 && inContainer === null ? marks[1] : undefined;
      const speciesCell = plain(row.species ?? '');
      const speciesCount = /×\s*(\d+)/.exec(speciesCell);
      const notes = plain(row.notes ?? '');
      out.push(
        compact({
          id: plain(row.id),
          entry: plain(row.entry),
          item: isSeeds ? 'seed' : marks[0],
          material: isSeeds ? plain(row.material) : (plain(row.material).split(',')[0]?.trim() || undefined),
          count: isSeeds ? 10 : countMatch === null ? (speciesCount === null ? undefined : Number(speciesCount[1])) : Number(countMatch[1]),
          container: isSeeds ? 'bag' : (inContainer?.[1] ?? plusContainer),
          species: speciesCell === '' ? undefined : (ticked(row.species)[0] ?? undefined),
          trained: /trained war/.test(speciesCell) ? 'war' : undefined,
          sex: /\(male\)/.test(speciesCell) ? 0 : undefined,
          price: int(row.price),
          max: int(row.max, 1),
          condition: /only when/.test(notes) ? notes : undefined,
          note: notes !== '' && !/only when/.test(notes) ? notes : undefined,
          category,
        }),
      );
    }
  }
  return byId(out);
}

const COUNT_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };

const STOP_WORDS = new Set(['of', 'and', 'a', 'an', 'the', 'in', 'with']);

/** Lowercase words of a label, singular (a trailing "s" dropped), numbers and stop words removed. */
function labelWords(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/** The number a label or entry starts with ("10 easy meals" -> 10), or null. */
function leadingNumber(text) {
  const m = /^\s*(\d+)\s/.exec(text);
  return m === null ? null : Number(m[1]);
}

/**
 * Match one preset supply phrase ("2 iron picks (216)", "dimcap seeds ×2 (30)") to a catalog entry
 * and a count. A candidate must price out exactly: `entry.price × count = stated price`, where the
 * count follows from the phrase's own number over the entry's unit ("50 iron bolts" over "25 iron
 * bolts" is 2); among those, the entry sharing the most words with the phrase wins, then the one
 * with the fewest words the phrase lacks. No match or a tie throws. docs/03-content/names.md.
 */
function matchSupply(phrase, price, catalog) {
  const times = /×\s*(\d+)/.exec(phrase);
  const n = leadingNumber(phrase);
  const words = labelWords(phrase);
  let best = null;
  let bestScore = -Infinity;
  let tie = false;
  for (const entry of catalog) {
    const unit = leadingNumber(entry.entry) ?? 1;
    const count = times !== null ? Number(times[1]) : n === null ? 1 : n / unit;
    if (!Number.isInteger(count) || count < 1 || entry.price * count !== price) continue;
    const entryWords = labelWords(entry.entry);
    const shared = words.filter((w) => entryWords.includes(w)).length;
    if (shared === 0) continue;
    const extra = entryWords.filter((w) => !words.includes(w)).length;
    const score = shared * 10 - extra;
    if (score > bestScore) {
      best = { entry: entry.id, count };
      bestScore = score;
      tie = false;
    } else if (score === bestScore) {
      tie = true;
    }
  }
  if (best === null || tie) {
    const what = best === null ? 'no' : 'more than one';
    throw new Error(`embark-catalog.md: preset supply "${phrase} (${price})" matches ${what} catalog entry`);
  }
  return best;
}

/**
 * A preset's "Supplies:" line into `{ entry, count }` rows, checked against the stated total.
 * "seeds: dimcap (15), cavewheat (15)" carries the word "seeds" to every phrase after it.
 */
function parseSupplies(line, catalog, presetName) {
  const totalMatch = /\*\*total\s+([\d,]+)\*\*/.exec(line);
  const body = line.replace(/;\s*\*\*total[\s\S]*$/, '');
  const out = [];
  let context = '';
  let sum = 0;
  for (const m of body.matchAll(/\s*([^,(]+?)\s*\((\d+)\)/g)) {
    let phrase = m[1].trim();
    const ctx = /^([a-z]+):\s*(.*)$/.exec(phrase);
    if (ctx !== null) {
      context = ctx[1];
      phrase = ctx[2];
    }
    if (context !== '' && !phrase.includes(context)) phrase = `${phrase} ${context}`;
    const price = Number(m[2]);
    const hit = matchSupply(phrase, price, catalog);
    const row = out.find((r) => r.entry === hit.entry);
    if (row === undefined) out.push(hit);
    else row.count += hit.count;
    sum += price;
  }
  const total = totalMatch === null ? null : Number(totalMatch[1].replace(/,/g, ''));
  if (total !== sum) {
    throw new Error(`embark-catalog.md: preset ${presetName} supplies sum to ${sum}, the document says ${total}`);
  }
  return out;
}

/**
 * The preset skill lines ("two dwarves mining 5 + building 3 + axe 2") and supply lines ("2 iron
 * picks (216), …; **total 1,480**"). Supply phrases name catalog entries in display prose; each is
 * matched to exactly one entry by price and wording (D-014, D-043).
 */
export function exportEmbarkPresets() {
  const text = readFileSync(join(CONTENT_DIR, 'embark-catalog.md'), 'utf8');
  const out = [];
  const catalog = exportEmbarkCatalog();
  for (const m of text.matchAll(/### ([^(\n]+)\(([\d,]+)\)\s*\n\s*Skills:\s*([^\n]*)\s*\n\s*Supplies:\s*([^\n]*)/g)) {
    const name = m[1].trim();
    const pid = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const skills = [];
    let dwarf = 0;
    for (const group of m[3].replace(/\.$/, '').split(';')) {
      const lead = /^\s*([a-z]+)\s+(?:dwarves|dwarf)?\s*/.exec(group);
      const repeat = lead === null ? 1 : (COUNT_WORDS[lead[1]] ?? 1);
      const body = lead === null ? group : group.slice(lead[0].length);
      const entries = Array.from(body.matchAll(/([a-z_]+)\s+(\d+)/g)).map((e) => ({
        skill: e[1],
        level: Number(e[2]),
      }));
      for (let r = 0; r < repeat; r += 1) {
        for (const e of entries) skills.push({ dwarf, skill: e.skill, level: e.level });
        dwarf += 1;
      }
    }
    out.push({ id: pid, name, skills, supplies: parseSupplies(m[4], catalog, name) });
  }
  return byId(out);
}

// ---------- threats ----------

/** Each section's kind and whether it is warned (1) or not (0); the lead is 18's `WARNING_DAYS` (T-1416). */
const SCHEDULE_SECTIONS = [
  ['Thieves', 'thief', 0],
  ['Bandits', 'bandits', 0],
  ['Ambushes', 'ambush', 0],
  ['Raids', 'raid', 1],
  ['Sieges', 'siege', 1],
  // A chance and no size, and the warning is the beast's own (18 § Great beasts).
  ['Great beasts', 'beast', 1],
];

/** "year 2 spring" / "year 1 spring day 14" / "—". */
function parseEarliest(cell) {
  if (isBlank(cell)) return null;
  const s = plain(cell);
  const year = /year\s+(\d+)/.exec(s);
  const season = SEASONS.findIndex((x) => s.includes(x));
  if (year === null || season < 0) return null;
  const day = /day\s+(\d+)/.exec(s);
  return compact({
    year: Number(year[1]),
    season,
    day: day === null ? undefined : Number(day[1]),
  });
}

function perilRange(cell) {
  const s = plain(cell);
  const r = range(s);
  if (r === null) return [];
  const out = [];
  for (let p = r[0]; p <= r[1]; p += 1) out.push(p);
  return out;
}

export function exportThreatSchedules() {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  const out = [];
  for (const [heading, kind, warningDays] of SCHEDULE_SECTIONS) {
    const table = tables.find(
      (t) =>
        (t.headings[t.headings.length - 1] ?? '').startsWith(heading) &&
        plain(t.header[0]) === 'Peril',
    );
    if (table === undefined) throw new Error(`threat-schedules.md: no schedule table for ${heading}`);
    for (const row of asObjects(table)) {
      const earliest = parseEarliest(row.earliest);
      const interval = range(row.interval) ?? [0, 0];
      const sizeRange = range(row.size);
      const extra = !isBlank(row.rest) ? { restDays: int(row.rest) } : isBlank(row.trollkin) ? undefined : { trollkin: plain(row.trollkin) };
      for (const peril of perilRange(row.Peril)) {
        out.push(
          compact({
            kind,
            peril,
            earliest,
            intervalDays: interval,
            base: isBlank(row.base) ? (sizeRange === null ? 0 : sizeRange[0]) : int(row.base),
            perRenown: isBlank(row.perRenown) ? 0 : Math.round(Number(plain(row.perRenown)) * 1000),
            max: isBlank(row.max) ? (sizeRange === null ? 0 : sizeRange[1]) : int(row.max),
            warningDays,
            extra,
          }),
        );
      }
    }
  }
  return out;
}

const COMPOSITION_SPECIES = {
  Warriors: 'gloam_warrior',
  Archers: 'gloam_archer',
  Trollkin: 'trollkin',
};

export function exportPartyCompositions() {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  const table = findTable(tables, 'Party composition', 'Warriors');
  return asObjects(table).map((row) => {
    const kind = plain(row.Kind);
    const roles = [];
    for (const [column, species] of Object.entries(COMPOSITION_SPECIES)) {
      const cell = plain(row[column] ?? '');
      const pct = /(\d+)\s*%/.exec(cell);
      if (pct === null) continue;
      const override = ticked(row[column] ?? '')[0];
      roles.push({
        role: column.toLowerCase(),
        species: override ?? species,
        fraction: Number(pct[1]) * 10,
      });
    }
    return { kind, roles, captain: /^[1-9]/.test(plain(row.Captain)) };
  });
}

/**
 * `threat-schedules.md` § Siege breakers: one row per role, its first season by peril (null for
 * never) and its renown floor.
 */
export function exportSiegeBreakers() {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  const table = findTable(tables, 'Siege breakers', 'Role');
  return asObjects(table).map((row) => ({
    role: id(row.Role),
    species: id(row.Species),
    members: int(row.Members),
    // "late raid": with a raid only while the schedule brings no sieges (`late_raid`).
    kinds: plain(row['Comes with']).split(',').map((s) => s.trim().replace(/\s+/g, '_')).filter((s) => s !== ''),
    from: [0, 1, 2, 3, 4].map((peril) => parseEarliest(row[`Peril ${peril}`])),
    renown: int(row.Renown),
  }));
}

/** `threat-schedules.md` § The dead who rise: one row per kind of dead, in the order they rise. */
export function exportRisings() {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  return asObjects(findTable(tables, 'The dead who rise', 'trait')).map((row) => {
    const rid = id(row.id);
    const bad = (column) => new Error(`threat-schedules.md § The dead who rise: ${rid}: cannot read ${column} "${row[column]}"`);
    const when = /^(season|schedule): ([a-z_]+)$/.exec(plain(row.when));
    const season = when === null || when[1] !== 'season' ? -1 : ['spring', 'summer', 'autumn', 'winter'].indexOf(when[2]);
    if (when === null || (when[1] === 'season' && season < 0)) throw bad('when');
    const count = /^clamp\((\d+), (\d+), (\d+) \+ renown \/ (\d+)\)$/.exec(plain(row.count));
    if (count === null) throw bad('count');
    return {
      id: rid,
      trait: id(row.trait),
      species: id(row.species),
      when: when[1] === 'season' ? { season } : { schedule: when[2] },
      where: id(row.where),
      count: { min: Number(count[1]), max: Number(count[2]), base: Number(count[3]), divisor: Number(count[4]) },
      warningDays: isBlank(row.warned) ? 0 : int(row.warned),
      party: plain(row.party) === 'yes',
      line: id(row.line),
    };
  });
}

/** Build a display-name -> item id map so the gear kits can name items in prose. */
export function itemNameMap(items) {
  const map = new Map();
  for (const item of items) {
    map.set(item.name.toLowerCase(), item.id);
    map.set(item.id.replace(/_/g, ' '), item.id);
  }
  return map;
}

/** Kit words that name an item by a shorter word than its name. */
const KIT_ALIASES = new Map([['jerkin', 'leather_jerkin']]);
/** Kit adjectives that name the material a row is made of (threat-schedules.md § Hostile gear by tier). */
const KIT_MATERIALS = new Map([['wooden', 'oak'], ['bone', 'bone'], ['copper', 'copper'], ['bronze', 'bronze'], ['iron', 'iron'], ['steel', 'steel']]);

function kitItem(phrase, names, cell) {
  const words = phrase.toLowerCase().replace(/\brusted\b/g, ' ').trim();
  const alias = KIT_ALIASES.get(words);
  const item = alias ?? matchItem(words, names);
  if (item === undefined) throw new Error(`threat-schedules.md § Hostile gear by tier: no item for "${phrase}" in "${cell}"`);
  return item;
}

/**
 * One kit cell -> kit rows (T-1399). Rows are comma separated. "A, B or C" (and "A or B (50/50)") is
 * one row that draws one of them uniformly (`oneOf`); the bare rows before an "or" row that name no
 * armour join its choice. "X 50% else Y" takes Y when the X roll fails (`fallback`). "30 bone arrows"
 * gives the count and the material. Every word must name an item: an unknown one fails the export.
 */
export function parseKit(cell, names, items) {
  if (isBlank(cell)) return [];
  const text = plain(cell);
  const category = new Map(items.map((it) => [it.id, String(it.category ?? '')]));
  const out = [];
  for (const chunk of text.split(',')) {
    const part = chunk.trim();
    if (part.length === 0) continue;
    const pct = /(\d+)\s*%/.exec(part);
    const count = /^(\d+)\s+/.exec(part);
    const stone = /\(stone ([a-z_]+)\)/.exec(part);
    const bare = part.replace(/\([^)]*\)/g, ' ').replace(/\d+\s*%/g, ' ').replace(/^\d+\s+/, '').trim();
    const [main, fallback] = bare.split(/\s+else\s+/);
    let phrase = main.trim();
    let material;
    const adjective = /^([a-z]+)\s+(.+)$/.exec(phrase);
    if (adjective !== null && count !== null && KIT_MATERIALS.has(adjective[1])) {
      material = KIT_MATERIALS.get(adjective[1]);
      phrase = adjective[2];
    }
    const alternatives = phrase.split(/\s+or\s+/).map((w) => kitItem(w.trim(), names, text));
    const row = compact({
      item: alternatives[0],
      chance: pct !== null ? Number(pct[1]) * 10 : 1000,
      count: count === null ? undefined : Number(count[1]),
      stone: stone === null ? undefined : stone[1],
      material,
      fallback: fallback === undefined ? undefined : kitItem(fallback.trim(), names, text),
    });
    if (alternatives.length > 1) {
      // "A, B or C": the plain rows just before, that are no armour, are the first choices.
      const before = [];
      while (out.length > 0) {
        const prev = out[out.length - 1];
        const keys = Object.keys(prev).sort().join(',');
        if (keys !== 'chance,item' || prev.chance !== 1000 || category.get(prev.item).startsWith('armor')) break;
        before.unshift(out.pop().item);
      }
      row.oneOf = [...before, ...alternatives];
      row.item = row.oneOf[0];
    }
    out.push(row);
  }
  return out;
}

function matchItem(phrase, names) {
  const cleaned = phrase.toLowerCase().trim();
  if (cleaned.length === 0) return undefined;
  if (names.has(cleaned)) return names.get(cleaned);
  const singular = cleaned.replace(/s$/, '');
  if (names.has(singular)) return names.get(singular);
  return undefined;
}

export function exportGearTiers(items) {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  const table = findTable(tables, 'Hostile gear by tier', 'Warrior kit');
  const names = itemNameMap(items);
  const METALS = ['copper', 'bronze', 'iron', 'steel'];
  return asObjects(table).map((row) => ({
    tier: int(row.Tier),
    // Tier 0 is "wood/rusted iron (poor)": no metal tier of its own.
    metal: METALS.includes(id(row.Metal) ?? '') ? id(row.Metal) : null,
    kits: {
      warrior: parseKit(row['Warrior kit'], names, items),
      archer: parseKit(row['Archer kit'], names, items),
      captain: parseKit(row['Captain extra'], names, items),
      hexer: parseKit(row['Hexer kit'], names, items),
      hexerDread: parseKit(row['Dread hexer kit'], names, items),
      picklock: parseKit(row['Picklock kit'], names, items),
      bonecaller: parseKit(row['Bone-caller kit'], names, items),
    },
  }));
}

export function exportCavernSpawns() {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  const table = findTable(tables, 'Cavern monsters', 'Daily respawn ‰');
  return asObjects(table).map((row) => ({
    tier: int(row.Cavern),
    species: id(row.Species),
    initial: plain(row.Initial),
    cap: int(row.Cap),
    respawnPermille: int(row['Daily respawn ‰']),
  }));
}

export function exportDeepThresholds() {
  const tables = readTables(join(CONTENT_DIR, 'threat-schedules.md'));
  const table = findTable(tables, 'The Deep', 'Emergence');
  const out = [];
  for (const row of asObjects(table)) {
    if (!/^\s*\d+\s*$/.test(String(row.Level ?? ''))) continue;
    const level = int(row.Level);
    const pressure = int(row.Pressure);
    const emergence = [];
    const rawEmergence = String(row.Emergence ?? '');
    for (const part of rawEmergence.split('+')) {
      const species = ticked(part)[0];
      const count = /(\d+)/.exec(part.replace(/`[^`]*`/g, ' '));
      if (species !== undefined) {
        emergence.push({ species, count: count === null ? 1 : Number(count[1]) });
      }
    }
    out.push({
      level,
      pressure,
      emergence,
      text: plain(row.Announcement).replace(/^"|"$/g, ''),
    });
  }
  return out;
}

// ---------- caravans ----------

const CARAVAN_CIVS = ['mountainhome', 'hillfolk', 'wildwood'];

/** An entry named "Camels (in `desert`, `badlands`, `savanna`)" is offered only in those biomes (20 § Sundries). */
function entryBiomes(cell) {
  const m = /\(in ([^)]*)\)/.exec(String(cell ?? ''));
  if (m === null) return undefined;
  const biomes = ticked(m[1]);
  return biomes.length > 0 ? biomes : undefined;
}

export function exportCaravanGoods() {
  const tables = readTables(join(CONTENT_DIR, 'caravan-goods.md'));
  return CARAVAN_CIVS.map((civ) => {
    const heading = civ.charAt(0).toUpperCase() + civ.slice(1);
    const table = tables.find(
      (t) => (t.headings[t.headings.length - 1] ?? '').toLowerCase().startsWith(civ) &&
        plain(t.header[0]) === 'Entry',
    );
    if (table === undefined) throw new Error(`caravan-goods.md: no goods table for ${heading}`);
    const entries = asObjects(table).map((row) => {
      const itemCell = plain(row.Item);
      // Parenthesised asides may quote ids that are not part of the entry.
      const marks = ticked(String(row.Item ?? '').replace(/\([^)]*\)/g, ' '));
      const count = /×\s*(\d+)/.exec(itemCell);
      const inContainer = /in `([a-z_]+)`/.exec(itemCell);
      const pool = weighted(row['Material pool']).map((w) => ({
        material: w.key,
        weight: w.weight,
      }));
      const rareCell = plain(row['Rare (reputation ≥ 50)']);
      const rareAdds = ticked(row['Rare (reputation ≥ 50)']);
      const items = inContainer === null ? marks : marks.slice(0, -1);
      return compact({
        item: items.length === 1 ? items[0] : items,
        materials: pool,
        count: range(row.Count) ?? [1, 1],
        weight: int(row.Weight),
        container: inContainer?.[1],
        rare: rareCell.length > 0 ? true : undefined,
        rareAdds: rareAdds.length > 0 ? rareAdds : undefined,
        biomes: entryBiomes(row.Entry),
      });
    });
    // The Sundries table (20 § Sundries): a lot names its own units ("`salt` ×10 in `bag`").
    const sundries = tables.find(
      (t) => (t.headings[t.headings.length - 1] ?? '').toLowerCase().startsWith(civ) &&
        plain(t.header[0]) === 'Sundries',
    );
    for (const row of sundries === undefined ? [] : asObjects(sundries)) {
      const raw = String(row.Item ?? '');
      const inContainer = /in `([a-z_]+)`/.exec(raw);
      const marks = ticked(raw.replace(/in `[a-z_]+`/, ' '));
      const units = /×\s*(\d+)/.exec(plain(raw));
      entries.push(compact({
        item: marks.length === 1 ? marks[0] : marks,
        materials: weighted(row['Material pool']).map((w) => ({ material: w.key, weight: w.weight })),
        count: range(row.Count) ?? [1, 1],
        weight: int(row.Weight),
        container: inContainer?.[1],
        sundries: true,
        units: units === null ? 1 : Number(units[1]),
        biomes: entryBiomes(row.Sundries),
      }));
    }
    const extraTable = tables.find(
      (t) => (t.headings[t.headings.length - 1] ?? '').toLowerCase().startsWith(civ) &&
        t.header.map(plain).includes('Permille'),
    );
    for (const row of extraTable === undefined ? [] : asObjects(extraTable)) {
      const marks = ticked(String(row.Item ?? ''));
      const inContainer = /in `([a-z_]+)`/.exec(plain(row.Item));
      const items = inContainer === null ? marks : marks.slice(0, -1);
      entries.push(compact({
        item: items.length === 1 ? items[0] : items,
        materials: weighted(row['Material pool']).map((w) => ({ material: w.key, weight: w.weight })),
        count: range(row.Count) ?? [1, 1],
        weight: 0,
        container: inContainer?.[1],
        extra: compact({ permille: int(row.Permille), minReputation: isBlank(row.Reputation) ? undefined : int(plain(row.Reputation).replace(/\D/g, '')) }),
      }));
    }
    return { civ, entries };
  });
}

export function exportPreferences() {
  const tables = readTables(join(CONTENT_DIR, 'caravan-goods.md'));
  const table = findTable(tables, 'Preferences', 'Mountainhome');
  const out = [];
  for (const row of asObjects(table)) {
    const key = plain(row['Category or material class']);
    for (const civ of CARAVAN_CIVS) {
      const cell = plain(row[civ.charAt(0).toUpperCase() + civ.slice(1)]);
      // "a civilization with an empty cell has no such row".
      if (isBlank(cell)) continue;
      out.push(
        compact({
          civ,
          key,
          percent: int(cell),
          reputationPenalty: /−2 reputation|-2 reputation/.test(cell) ? 2 : undefined,
        }),
      );
    }
  }
  return out;
}

export function exportReputationEvents() {
  const tables = readTables(join(CONTENT_DIR, 'caravan-goods.md'));
  const table = findTable(tables, 'Reputation events', 'Delta');
  return asObjects(table).map((row) => ({
    event: plain(row.Event),
    delta: plain(row.Delta),
    civ: plain(row.Civ),
  }));
}
