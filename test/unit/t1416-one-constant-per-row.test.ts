/**
 * T-1416: a tuning row of the spec has one constant the game reads. No row's name is given a value
 * by more than one `constants.ts` (a re-export, `export { X } from …` or `export const X = Y`, is not a
 * value), so a tuner who changes the row and its constant changes the game.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tuningConstants } from './system-constants';

const root = fileURLToPath(new URL('../../', import.meta.url));

function constantsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) constantsFiles(path, out);
    else if (/constants\.ts$/.test(name)) out.push(path);
  }
  return out;
}

describe('T-1416 one constant per tuning row', () => {
  it('no tuning row is given a value by two constants files', () => {
    const valued = new Map<string, string[]>();
    for (const file of constantsFiles(join(root, 'src'))) {
      // A value: a literal (number, string, array, object, expression), not a bare identifier.
      for (const m of readFileSync(file, 'utf8').matchAll(/^export const ([A-Z][A-Z0-9_]*)(?::[^=]+)? = (?![A-Z_][A-Za-z0-9_]*;)/gm)) {
        const name = m[1] as string;
        valued.set(name, [...(valued.get(name) ?? []), file.slice(root.length)]);
      }
    }
    const docs = readdirSync(join(root, 'docs/02-systems')).filter((f) => /^\d\d-.*\.md$/.test(f));
    const twice: string[] = [];
    for (const doc of docs) {
      let rows: { name: string }[] = [];
      try { rows = tuningConstants(`02-systems/${doc}`); } catch { continue; }
      for (const row of rows) {
        const files = valued.get(row.name) ?? [];
        if (files.length > 1) twice.push(`${doc} ${row.name}: ${files.join(', ')}`);
      }
    }
    expect([...new Set(twice)]).toEqual([]);
  });
});
