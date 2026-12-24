// docs/03-content/artifacts.md -> itemTraits, killerKinds, itemQuirks, artifactSources.
// The rows keep the order of the document: it is their numbering (row-order.md) and the generator's.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT_DIR, asObjects, bool, compact, findTable, id, int, isBlank, plain, readTables, ticked, words } from '../md-tables.mjs';

const DOC = 'artifacts.md';
const QUALITIES = ['poor', 'common', 'fine', 'superior', 'exceptional', 'masterwork'];
/** The named settings of an effect, and how each is read. */
const SETTINGS = {
  part: String, effect: String, radius: Number, need: String, cap: Number, item: String,
  classes: (s) => s.split('+'), thoughts: (s) => s.split('+'),
};

const tablesOf = () => readTables(join(CONTENT_DIR, DOC));
const number = (text) => Number(text.replace('−', '-'));
const text = (cell) => (isBlank(cell) ? undefined : plain(cell));

/** "`aura` 15 effect haste radius 4; `size_delta` −3" -> [{ kind, value, ...settings }]. */
function effects(cell) {
  return String(cell).split(';').map((part) => {
    const m = /^`([a-z_]+)`\s+([−-]?\d+)((?:\s+[a-z]+\s+\S+)*)$/.exec(part.trim());
    if (m === null) throw new Error(`${DOC}: unreadable effect "${part.trim()}"`);
    const out = { kind: m[1], value: number(m[2]) };
    const rest = m[3].trim().split(/\s+/).filter((w) => w !== '');
    for (let i = 0; i < rest.length; i += 2) {
      const read = SETTINGS[rest[i]];
      if (read === undefined) throw new Error(`${DOC}: unknown setting "${rest[i]}" of "${m[1]}"`);
      out[rest[i]] = read(rest[i + 1]);
    }
    return out;
  });
}

/** "2 `bar` lead" -> { item, count, material? }. */
function heart(cell) {
  if (isBlank(cell)) return undefined;
  const m = /^(\d+)\s+`([a-z_]+)`(?:\s+([a-z_]+))?$/.exec(cell.trim());
  if (m === null) throw new Error(`${DOC}: unreadable heart "${cell}"`);
  return compact({ item: m[2], material: m[3], count: Number(m[1]) });
}

/** "`copper` ×2, `silver`" -> ['copper', 'copper', 'silver']: a draw over the list is the weighted draw. */
function counted(cell) {
  if (isBlank(cell)) return [];
  return String(cell).split(',').flatMap((part) => {
    const m = /^`([a-z_]+)`(?:\s*×\s*(\d+))?$/.exec(part.trim());
    if (m === null) throw new Error(`${DOC}: unreadable list entry "${part.trim()}"`);
    return Array(Number(m[2] ?? 1)).fill(m[1]);
  });
}

export function exportItemTraits() {
  return asObjects(findTable(tablesOf(), 'Item traits', 'heart')).map((row) => compact({
    id: id(row.id),
    name: plain(row.name),
    points: int(row.points),
    on: words(row.on),
    effects: effects(row.effects),
    line: plain(row.line),
    group: text(row.group),
    price: bool(row.price) ? true : undefined,
    roads: words(row.roads),
    heart: heart(row.heart),
    apart: isBlank(row.apart) ? undefined : id(row.apart),
    wave: Number(plain(row.wave)),
  }));
}

export function exportKillerKinds() {
  return asObjects(findTable(tablesOf(), 'Killer kinds', 'stem')).map((row) => compact({
    id: id(row.id),
    stem: plain(row.stem),
    points: int(row.points),
    test: compact({
      species: isBlank(row.species) ? undefined : ticked(row.species),
      faction: text(row.faction),
      minSize: isBlank(row['min size']) ? undefined : int(row['min size']),
    }),
    phrase: plain(row.phrase),
    roads: words(row.roads),
    heart: heart(row.heart),
    wave: Number(plain(row.wave)),
  }));
}

export function exportItemQuirks() {
  return asObjects(findTable(tablesOf(), 'Item quirks', 'metal')).map((row) => compact({
    id: id(row.id),
    name: plain(row.name),
    points: number(plain(row.points)),
    on: words(row.on),
    metal: bool(row.metal) ? true : undefined,
    effects: effects(row.effects),
    line: plain(row.line),
    roads: words(row.roads),
    wave: Number(plain(row.wave)),
  }));
}

export function exportArtifactSources() {
  const doc = readFileSync(join(CONTENT_DIR, DOC), 'utf8');
  const tables = tablesOf();
  const lesser = ticked(/### Lesser metals\s+([^\n]+)/.exec(doc)?.[1]);
  return asObjects(findTable(tables, 'Sources', 'road')).map((row) => {
    const materials = counted(row.materials);
    return compact({
      id: id(row.id),
      road: plain(row.road),
      budget: int(row.budget),
      roll: isBlank(row.roll) ? undefined : int(row.roll),
      quirkPermille: isBlank(row['quirk permille']) ? undefined : int(row['quirk permille']),
      quality: words(row.quality).map((word) => {
        const tier = QUALITIES.indexOf(word);
        if (tier < 0) throw new Error(`${DOC}: unknown quality "${word}"`);
        return tier;
      }),
      types: counted(row.types),
      materials,
      lesser: materials.includes('lesser') ? lesser : undefined,
    });
  });
}
