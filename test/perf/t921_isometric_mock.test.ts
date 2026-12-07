/**
 * T-921: the isometric mock (docs/mockups/isometric/README.md). Plays the three-year fortress to a
 * calm day and to a raid (cached under out/iso/), raises a watchtower beside the gate by direct
 * setup, and draws the fortress in code-drawn 2:1 isometric pixel art: the surface from two camera
 * turns, a cutaway into the halls with the levels above ghosted, a section through the gate's
 * stair, an exploded view of the levels, and the raid at the gate. Writes the PNGs to
 * docs/mockups/isometric/ (and to `ISO_COPY`, a directory, when set). Diagnosis only: set
 * `ISO_MOCK=1`; not part of `npm test`. It reads the game and changes nothing in it but the
 * loaded copies it draws.
 */

import { it } from 'vitest';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { encodePng } from '@app/screenshot';
import { makeMock } from '../mockups/isometric/mock';

const OUT = 'docs/mockups/isometric';

it.runIf(process.env['ISO_MOCK'] === '1')('T-921 isometric mock', async () => {
  const pictures = await makeMock((s) => console.log(`[t921] ${s}`));
  mkdirSync(OUT, { recursive: true });
  const copy = process.env['ISO_COPY'];
  if (copy !== undefined) mkdirSync(copy, { recursive: true });
  for (const { name, raster } of pictures) {
    const file = join(OUT, `${name}.png`);
    writeFileSync(file, encodePng(raster.toPicture(0x0e1118, 0x1c2230), (d) => deflateSync(d, { level: 9 })));
    if (copy !== undefined) copyFileSync(file, join(copy, `${name}.png`));
    console.log(`[t921] ${file} ${raster.width}x${raster.height}`);
  }
}, 1_200_000);
