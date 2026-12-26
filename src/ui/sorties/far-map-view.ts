/**
 * What the far map shows, from the readers: the places the hall has heard of as marks with their
 * words, the land in reach and the road to the chosen place (`ui-screens/menus-and-world.md` § Far
 * places). The drawing is `render/far-map.ts`.
 */

import type { Registry } from '@core/registry';
import type { FarMapFrame } from '@render/far-map';
import { SORTIE_REACH, type PlaceView } from '@systems/sorties';
import { roadTo, travelCosts, type WorldMap } from '@systems/worldgen';
import { capitalize } from '../messages';
import { placeCalled, placeGlyph, placeSprite, placeTooFar } from '../place-lines';
import type { Strings } from '../strings';

/** The land about a hall: what of it is in reach, and the roads there. The world does not change while a hall stands. */
export class FarLand {
  readonly reach: ReadonlySet<number>;
  private readonly costs: ReadonlyMap<number, number>;
  private far: ReadonlyMap<number, number> | null = null;

  constructor(readonly world: WorldMap, readonly hall: number) {
    this.costs = travelCosts(world, hall, SORTIE_REACH);
    this.reach = new Set(this.costs.keys());
  }

  /** The road from the hall to a region, both ends in it; empty where none leads. */
  road(region: number): readonly number[] {
    if (this.reach.has(region)) return roadTo(this.world, this.costs, region);
    this.far ??= travelCosts(this.world, this.hall, Infinity);
    return roadTo(this.world, this.far, region);
  }
}

export function farMapFrame(land: FarLand, strings: Strings, registry: Registry, places: readonly PlaceView[], chosen: PlaceView | undefined, party?: number): FarMapFrame {
  return {
    world: land.world,
    hall: land.hall,
    hallName: strings.get('ui.far_map.our_hall'),
    reach: land.reach,
    places: places.map((p) => {
      const far = placeTooFar(p);
      return {
        key: p.key,
        region: p.region,
        sprite: placeSprite(p),
        ...placeGlyph(p),
        name: capitalize(placeCalled(strings, registry, p)),
        nameFg: p.key === chosen?.key ? 'text_key' : far ? 'text_dim' : 'text',
        days: far ? strings.get('ui.sorties.too_far') : strings.get('ui.sorties.days', { days: p.days }),
        daysFg: far ? 'alert' : 'text_value',
      };
    }),
    chosen: chosen?.key ?? '',
    road: chosen === undefined ? [] : land.road(chosen.region),
    ...(party === undefined ? {} : { party }),
  };
}
