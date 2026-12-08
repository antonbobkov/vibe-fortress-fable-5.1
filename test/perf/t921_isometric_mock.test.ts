/**
 * T-921: the isometric mock (docs/mockups/isometric/README.md). Plays the three-year fortress to a
 * calm day and to a raid (cached under out/iso/), raises a watchtower beside the gate by direct
 * setup, and draws the fortress in code-drawn 2:1 isometric graphics: the surface, the gate and the
 * tower close, a cutaway into the halls with the levels above ghosted, a section through the gate's
 * stair, an exploded view of the levels, and the raid at the gate. Each view is drawn in the classic
 * pixel art (docs/mockups/isometric/) and in five more art styles with the same camera and framing
 * (docs/mockups/isometric/styles/, with comparison sheets); `ISO_LOOKS=classic,lantern,...` limits
 * the styles. Writes to `ISO_COPY` (a directory) as well when set. Diagnosis only: set `ISO_MOCK=1`;
 * not part of `npm test`. It reads the game and changes nothing in it but the loaded copies it draws.
 */

import { it } from 'vitest';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { encodePng } from '@app/screenshot';
import { comparisonSheet, makeMock } from '../mockups/isometric/mock';
import type { Raster } from '../mockups/isometric/raster';
import { CLASSIC, type Look, LOOKS, quantize } from '../mockups/isometric/styles';

const OUT = 'docs/mockups/isometric';

it.runIf(process.env['ISO_MOCK'] === '1')('T-921 isometric mock', async () => {
  const only = process.env['ISO_LOOKS']?.split(',');
  const looks = only === undefined ? LOOKS : LOOKS.filter((l) => only.includes(l.id));
  const pictures = await makeMock((s) => console.log(`[t921] ${s}`), looks);
  const copy = process.env['ISO_COPY'];
  const write = (dir: string, name: string, raster: Raster, look: Look): void => {
    mkdirSync(join(OUT, dir), { recursive: true });
    let picture = raster.toPicture(look.bg[0], look.bg[1]);
    if (look.quantize) picture = quantize(picture);
    const file = join(OUT, dir, `${name}.png`);
    const png = encodePng(picture, (d) => deflateSync(d, { level: 9 }));
    writeFileSync(file, png);
    if (copy !== undefined) {
      mkdirSync(join(copy, dir), { recursive: true });
      copyFileSync(file, join(copy, dir, `${name}.png`));
    }
    console.log(`[t921] ${file} ${raster.width}x${raster.height} ${Math.round(png.length / 1024)} KB`);
  };
  for (const p of pictures) {
    if (p.look === CLASSIC) write('', p.name, p.raster, CLASSIC);
    else write('styles', `${p.look.id}-${p.name}`, p.raster, p.look);
  }
  if (looks.length > 1) {
    const sheetLook: Look = { ...CLASSIC, bg: [0x161b26, 0x161b26], quantize: true };
    write('styles', '00-compare-gate-and-tower', comparisonSheet(pictures, '01c-gate-and-tower', 'The gate and the watchtower in six styles'), sheetLook);
    write('styles', '00-compare-cutaway-halls', comparisonSheet(pictures, '02-cutaway-halls', 'The halls cutaway in six styles'), sheetLook);
  }
}, 1_800_000);
