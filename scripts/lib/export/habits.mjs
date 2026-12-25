// docs/03-content/habits.md -> creatureHabits: what an animal does that no other does (08 § Habits).

import { join } from 'node:path';
import { CONTENT_DIR, asObjects, byId, compact, findTable, id, plain, readTables } from '../md-tables.mjs';

/** '"text"' -> text. */
function unquote(cell) {
  return plain(cell).replace(/^"|"$/g, '');
}

/** "target meat, body; act eat; rest 1200" -> { target: ['meat', 'body'], act: 'eat', rest: 1200 }: the words of `LISTS` are lists. */
const LISTS = new Set(['target', 'metals', 'tells', 'startles', 'order', 'seasons']);

function parseParameters(cell) {
  const out = {};
  for (const part of plain(cell).split(';')) {
    const m = /^\s*([a-zA-Z]+)\s+(.+?)\s*$/.exec(part);
    if (m === null) throw new Error(`habits.md: a parameter reads "name value", not "${part}"`);
    const words = m[2].split(',').map((w) => w.trim());
    out[m[1]] = LISTS.has(m[1]) ? words : /^\d+$/.test(m[2]) ? Number(m[2]) : m[2] === 'yes' ? true : m[2] === 'no' ? false : m[2];
  }
  return out;
}

export function exportCreatureHabits() {
  const tables = readTables(join(CONTENT_DIR, 'habits.md'));
  const own = new Map();
  for (const row of asObjects(findTable(tables, 'Of its own', 'species'))) {
    const list = own.get(id(row.habit)) ?? [];
    list.push({ species: id(row.species), params: parseParameters(row.parameters), line: unquote(row.line) });
    own.set(id(row.habit), list);
  }
  return byId(
    asObjects(findTable(tables, 'Creature habits', 'hook')).map((row) =>
      compact({
        id: id(row.id),
        hooks: plain(row.hook).split(',').map((h) => h.trim()),
        params: parseParameters(row.parameters),
        line: unquote(row.line),
        own: own.get(id(row.id)),
      }),
    ),
  );
}
