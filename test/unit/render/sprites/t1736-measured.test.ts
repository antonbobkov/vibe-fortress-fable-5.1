/**
 * The table of measured frame sizes (`01-architecture/graphical-mode.md` § The sprite atlas) is what the figures
 * measure: each is measured again here. A new or changed figure: `DEEPHOLM_GOLDEN_UPDATE=measured npx vitest run
 * test/unit/render/sprites/t1736-measured.test.ts` writes the table.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import '@app/graphics-kit';
import { MEASURES } from '@render/sprites/measured';
import table from '@render/sprites/measured.json';

it('the sizes the art is read in with are those its figures measure', () => {
  const found = new Map<string, readonly number[]>();
  for (const { key, measure } of MEASURES) {
    const { size, anchor } = measure();
    const row = [size.w, size.h, anchor.x, anchor.y];
    // One figure may be drawn under several names, but one name is one figure.
    expect(found.get(key) ?? row, key).toEqual(row);
    found.set(key, row);
  }
  const now = Object.fromEntries([...found].sort(([a], [b]) => (a < b ? -1 : 1)));
  if (process.env['DEEPHOLM_GOLDEN_UPDATE'] === 'measured') {
    const file = 'src/render/sprites/measured.json';
    writeFileSync(file, `{\n${Object.entries(now).map(([key, row]) => `  ${JSON.stringify(key)}: ${JSON.stringify(row).replaceAll(',', ', ')}`).join(',\n')}\n}\n`);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(now);
    return;
  }
  expect(table).toEqual(now);
});
