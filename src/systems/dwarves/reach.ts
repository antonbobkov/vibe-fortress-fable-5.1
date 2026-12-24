/**
 * `02-systems/10-dwarves.md` § Inspiration, *What can come*: whether a line of an idea can ever be met
 * in this fortress. It leaves out only what is sure to come from nowhere, and tells nobody why.
 */

import { TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { ReaderSetLike } from '@core/system';
import { siteWoods } from '@systems/embark/site';
import type { TerrainReader } from '@systems/terrain/reader';
import { REPUTATION_MAX } from '@systems/trade/constants';
import { everBrings } from '@systems/trade/goods';
import { TRADE_CIVS } from '@systems/trade/schedule';
import type { RecipeRow } from '@systems/workshops/operate';

/** A line, or a recipe's input: only one that names a material can be out of reach. */
interface Asked { readonly match: string; readonly material?: string; readonly count: number }

/** What the rock holds, by tile. */
const MINED: ReadonlySet<string> = new Set(['ore', 'raw_stone', 'rough_gem']);
/** What a recipe alone gives. */
const MADE: ReadonlySet<string> = new Set(['bar', 'cut_gem']);

/** One draw's answers: the map is read at most once, and only when neither the hall nor a caravan answers. */
export class Reach {
  private readonly known = new Map<string, boolean>();
  private rock: ReadonlySet<number> | undefined;

  constructor(private readonly registry: Registry, private readonly readers: ReaderSetLike, private readonly lying: (need: Asked) => number) {}

  comes(need: Asked): boolean {
    const { match, material, count } = need;
    if (material === undefined || !this.registry.table('materials').has(material)) return true;
    const key = `${match} ${material} ${count}`;
    const known = this.known.get(key);
    if (known !== undefined) return known;
    // A recipe that leads back to its own product is no way to it.
    this.known.set(key, false);
    const comes = this.lying({ match, material, count }) >= count || match.split('|').some((item) => this.source(item, material));
    this.known.set(key, comes);
    return comes;
  }

  private source(item: string, material: string): boolean {
    if (TRADE_CIVS.some((civ) => everBrings(this.registry, civ, REPUTATION_MAX, item, material))) return true;
    if (item === 'log') return this.grows(material);
    if (MINED.has(item)) return this.inRock(material);
    // Beasts, plots and herds: every map has some, with its three caverns.
    return !MADE.has(item) || this.made(item, material);
  }

  private grows(wood: string): boolean {
    const spec = this.readers.has('03') ? this.readers.of<TerrainReader>('03').spec() : null;
    if (spec === null) return true;
    const { surface, caverns } = siteWoods(spec, this.registry);
    return surface.has(wood) || caverns.has(wood);
  }

  /** A natural wall of it stands somewhere, seen or not. Obsidian never counts: it lies by the Sea of Fire or is cast there, which no hall can count on within a hold (T-1529). */
  private inRock(material: string): boolean {
    const materials = this.registry.table<{ id: string; class: string }>('materials');
    if (materials.byId(material)?.class === 'obsidian') return false;
    if (this.rock === undefined) {
      const { map } = this.readers;
      const rock = new Set<number>();
      for (let i = 0, n = map.w * map.h * map.d; i < n; i += 1) {
        if (map.kindAt(i) === TileKind.Wall && (map.flagsAt(i) & TileFlag.Constructed) === 0) rock.add(map.materialAt(i));
      }
      this.rock = rock;
    }
    return this.rock.has(materials.index(material));
  }

  /** Some recipe makes it of what can come; melting down is no way to come by a metal. */
  private made(item: string, material: string): boolean {
    return this.registry.table<RecipeRow>('recipes').where(`makes:${item}`, (r) => r.outputs.some((o) => o.item === item)).some((r) =>
      r.inputs.every((input) => input.flagged === undefined) && r.outputs.some((o) => {
        if (o.item !== item) return false;
        const rule = o.material;
        const fixed = 'fixed' in rule ? rule.fixed : 'alloy' in rule ? rule.alloy : undefined;
        const from = 'from' in rule ? rule.index : -1;
        if (from < 0 && fixed !== material) return false;
        return r.inputs.every((input, k) => this.comes(k === from ? { match: input.match, material, count: input.count } : input));
      }));
  }
}
