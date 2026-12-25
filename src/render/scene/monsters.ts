/**
 * What the map shows of the great beasts (18 § Great beasts) and of the animals' habits (08 §
 * Habits) beyond a creature on its tile (23 § Compositor step 6, After step 9; § Graphical mode ›
 * Creatures): the mark under a great beast that is on a level above, the two eyes of one that hides,
 * a magpie's nest in its tree, the beavers' dam. The frame's scene (`SceneLayers`) holds one {@link MonsterMarks} for
 * both renderers; the hover line and Look ask {@link monsterMarks} for a tile's words.
 *
 * The nests and the dams are 08's to give (`AnimalsReader.nests`, `dams`), and which hidden beasts show their eyes is 18's
 * (`ThreatsReader.hiddenEyes`).
 */

import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { AnimalsReader } from '@systems/animals/reader';
import type { ThreatsReader } from '@systems/threats';
import { greatSpecies } from '@systems/threats/hidden-eyes';
import { GREAT_BEAST_ABOVE_LEVELS } from '../constants';

/** A great beast over a tile: which, and how many levels up. */
export interface BeastAbove {
  readonly entity: EntityId;
  readonly levels: number;
}

export class MonsterMarks {
  /** The great beasts the map shows, by map column (`y × w + x`), each with its level. */
  private readonly beasts = new Map<number, { readonly entity: EntityId; readonly z: number }[]>();
  private readonly eyeTiles = new Set<TileIndex>();
  private nests: ReadonlyMap<TileIndex, number> | null = null;
  private dams: ReadonlyMap<TileIndex, boolean> | null = null;

  constructor(private readonly readers: ReaderSet, registry: Registry) {
    const { entities, map } = readers;
    const great = greatSpecies(registry);
    if (great.size > 0) {
      for (const id of entities.with(C.Hostile)) {
        if (!great.has(entities.get(id, C.Creature)?.species ?? -1)) continue;
        const h = entities.get(id, C.Hostile);
        const p = entities.get(id, C.Position);
        if (p === undefined || (h?.stealthed === true && h.spotted !== true) || !map.inBounds(p.x, p.y, p.z)) continue;
        const col = p.y * map.w + p.x;
        this.beasts.set(col, [...(this.beasts.get(col) ?? []), { entity: id, z: p.z }]);
      }
    }
    if (readers.has('18')) {
      for (const id of readers.of<Partial<ThreatsReader>>('18').hiddenEyes?.() ?? []) {
        const p = entities.get(id, C.Position);
        if (p !== undefined) this.eyeTiles.add(map.index(p.x, p.y, p.z));
      }
    }
    if (readers.has('08')) {
      const animals = readers.of<Partial<AnimalsReader>>('08');
      this.nests = animals.nests?.() ?? null;
      this.dams = animals.dams?.() ?? null;
    }
  }

  /** The lowest great beast in the air over an outdoor tile, at most `GREAT_BEAST_ABOVE_LEVELS` up, or null. */
  above(i: TileIndex): BeastAbove | null {
    if (this.beasts.size === 0) return null;
    const { map } = this.readers;
    const plane = map.w * map.h;
    const here = this.beasts.get(i % plane);
    if (here === undefined || !map.isOutdoor(i)) return null;
    const z = Math.floor(i / plane);
    let best: BeastAbove | null = null;
    for (const b of here) {
      const levels = b.z - z;
      if (levels >= 1 && levels <= GREAT_BEAST_ABOVE_LEVELS && (best === null || levels < best.levels)) best = { entity: b.entity, levels };
    }
    return best;
  }

  /** Two eyes in the dark on the tile. */
  eyes(i: TileIndex): boolean {
    return this.eyeTiles.has(i);
  }

  /** The things in the nest the tile's tree holds (0 for an empty one), or null for no nest. */
  nest(i: TileIndex): number | null {
    return this.nests?.get(i) ?? null;
  }

  /** The tiles of level `z` with a mark of a beast on them, for the moving pass. */
  tiles(z: number): TileIndex[] {
    const plane = this.readers.map.w * this.readers.map.h;
    const out = [...this.eyeTiles];
    for (const col of this.beasts.keys()) if (this.above(z * plane + col) !== null) out.push(z * plane + col);
    return out;
  }

  /** The nest trees. */
  nestTiles(): Iterable<TileIndex> {
    return this.nests?.keys() ?? [];
  }

  /** A tile of the beavers' dam: whether its row is shut from bank to bank, or null for no dam. */
  dam(i: TileIndex): boolean | null {
    return this.dams?.get(i) ?? null;
  }

  /** The tiles whose floor is the top of a dam: the logs are drawn there. */
  damTops(): TileIndex[] {
    const { map } = this.readers;
    return Array.from(this.dams?.keys() ?? []).filter((i) => map.kindAt(i) === TileKind.Floor);
  }
}

/** The marks of the readers' moment, for a caller outside a frame (the hover line, Look). */
export function monsterMarks(readers: ReaderSet, registry: Registry): MonsterMarks {
  return new MonsterMarks(readers, registry);
}
