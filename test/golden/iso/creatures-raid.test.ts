/**
 * T-942 picture golden `iso/creatures-raid` (23 § Graphical mode › Creatures): the played fixture's
 * raid, a Hillfolk bandit by the wagon among the dwarves (three to a tile at two places, two on their way to bed),
 * with tame and wild animals set down beside them, a calf among them, drawn by the iso renderer
 * through the raster backend at two turns. `npm run golden:update -- iso/creatures-raid` rewrites
 * the hashes and writes the PNGs to `out/golden-iso/creatures-raid-<n>.png`; a view that fails
 * writes its PNG there too.
 *
 * Its own file, not an `iso-*.json` of T-935's golden loop: that loop knows only its own setups.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { C, type Tame } from '@core/components';
import { drawView, hashOf, type IsoView, isoFixture, writePng } from './iso-harness';

interface Animal {
  readonly species: string;
  readonly at: readonly [number, number, number];
  readonly faction: string;
  /** A juvenile of a tame species (08 § Breeding). */
  readonly juvenile?: boolean;
}

interface RaidGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly ticks: number;
  /** Creatures set down by direct setup after the load. */
  readonly animals: readonly Animal[];
  readonly views: readonly IsoView[];
}

const NAME = 'creatures-raid';
const file = fileURLToPath(new URL(`${NAME}.json`, import.meta.url));

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === `iso/${NAME}` || v === NAME || v === 'all';
}

describe('T-942 golden: creatures on the graphical map', () => {
  it(`${NAME} matches test/golden/iso/${NAME}.json`, async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as RaidGolden;
    const game = await isoFixture(golden);
    const world = game.world;
    const species = game.registry.table<{ id: string }>('creatures');
    for (const a of golden.animals) {
      const id = world.services.spawn.creature(species.index(a.species), game.map.index(a.at[0], a.at[1], a.at[2]), a.faction);
      if (a.juvenile === true) world.entities.add(id, C.Tame, { juvenileUntil: world.readers.calendar.tick + 1_000_000 } as unknown as Tame);
    }
    const views = golden.views.map((view, n) => {
      const r = drawView(world.readers, view);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/${NAME}-${n}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 60_000);
});
