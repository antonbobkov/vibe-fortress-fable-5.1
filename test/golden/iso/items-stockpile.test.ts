/**
 * T-940 picture golden `iso/items-stockpile` (23 § Graphical mode › Items): the reference fortress's
 * stockpile as it lies, at two turns, and loose goods set down on the played fixture's surface by
 * direct setup, a row of each kind: a sword alone and under a wolf's corpse, a wolf's bones, a dead
 * dwarf in a helm, a rotten heap; piles of blocks (the row's own), arrows (the gear's state), soap
 * and cut gems (the generic pile, in soap's white and the gem's colour) beside one soap; barrels
 * empty and full, a full bag and bin, a tile of several things with the heap behind, and spent arrows
 * and bolts lying alone, each one of its four ways; and dwarves hauling, each with a thing of a kind
 * in its hands or on its shoulder, a dead dwarf across one's arms. Drawn by
 * the iso renderer through the raster backend. `npm run golden:update -- iso/items-stockpile`
 * rewrites the hashes and writes the PNGs to `out/golden-iso/items-stockpile-<n>.png`; a view that
 * fails writes its PNG there too.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { HeadlessGame } from '@app/headless';
import { C, type Corpse, type Item } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { drawView, hashOf, type IsoView, isoFixture, writePng } from './iso-harness';

/** One thing set down: its row, material and units at an offset from the showcase's corner. */
interface Thing {
  readonly item: string;
  readonly material: string;
  readonly at: readonly [number, number];
  readonly count?: number;
  /** Put in the thing set down before it (a container's contents). */
  readonly inPrevious?: boolean;
  /** A corpse's species (a skeleton when `bones`), with a dwarf's name. */
  readonly species?: string;
  readonly bones?: boolean;
  readonly dwarf?: string;
  /** The things set down before it that it wears (by their index in the list). */
  readonly wears?: readonly number[];
  /** Held by a dwarf of this name stood on its tile instead of lying there (it faces a way chosen by its id). */
  readonly carrier?: string;
}

interface Part {
  readonly fixture: string;
  readonly ticks: number;
  /** The showcase's corner tile and level, and what is set down there. */
  readonly corner?: readonly [number, number, number];
  readonly things?: readonly Thing[];
  readonly views: readonly IsoView[];
}

interface ItemsGolden {
  readonly $note: string;
  readonly parts: readonly Part[];
}

const NAME = 'items-stockpile';
const file = fileURLToPath(new URL(`${NAME}.json`, import.meta.url));

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === `iso/${NAME}` || v === NAME || v === 'all';
}

/** The showcase set down on the fixture. */
function setDown(game: HeadlessGame, corner: readonly [number, number, number], things: readonly Thing[]): void {
  const world = game.world;
  const items = game.registry.table('items');
  const materials = game.registry.table('materials');
  const species = game.registry.table('creatures');
  const ids: EntityId[] = [];
  for (const t of things) {
    const tile = game.map.index(corner[0] + t.at[0], corner[1] + t.at[1], corner[2]);
    expect(game.map.kindAt(tile)).toBe(TileKind.Floor);
    const at = t.inPrevious === true ? { containerId: ids[ids.length - 1] as EntityId } : tile;
    const id = world.services.spawn.item(items.index(t.item), materials.index(t.material), at, t.count ?? 1, 1);
    ids.push(id);
    if (t.species !== undefined) {
      const corpse: Corpse = { species: species.index(t.species), diedTick: 0, wornItems: (t.wears ?? []).map((n) => ids[n] as EntityId), dwarfName: t.dwarf ?? null };
      world.entities.add(id, C.Corpse, corpse);
      if (t.bones === true) world.entities.add(id, C.Item, { ...(world.entities.get(id, C.Item) as Item), type: items.index('skeleton') });
    }
    if (t.carrier !== undefined) {
      const carrier = world.services.spawn.creature(species.index('dwarf'), tile, 'fortress', { name: t.carrier });
      world.entities.add(carrier, C.Worker, { jobId: 0, phase: 0, carrying: id, toolId: 0 });
      world.services.items?.attachToCarrier(id, carrier);
    }
  }
}

describe('T-940 golden: items on the graphical map', () => {
  it(`${NAME} matches test/golden/iso/${NAME}.json`, async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as ItemsGolden;
    let n = 0;
    const parts: Part[] = [];
    for (const part of golden.parts) {
      const game = await isoFixture(part);
      if (part.corner !== undefined && part.things !== undefined) setDown(game, part.corner, part.things);
      const views = part.views.map((view) => {
        const r = drawView(game.world.readers, view);
        const hash = hashOf(r);
        if (updating() || hash !== view.hash) writePng(`out/golden-iso/${NAME}-${n}${updating() ? '' : '.actual'}.png`, r);
        n += 1;
        return { ...view, hash };
      });
      parts.push({ ...part, views });
    }
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, parts }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(parts.flatMap((p) => p.views.map((v) => v.hash))).toEqual(golden.parts.flatMap((p) => p.views.map((v) => v.hash)));
  }, 120_000);
});
