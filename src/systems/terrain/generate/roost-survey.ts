/**
 * The bat roosts of a site before anyone embarks on it (`02-systems/02-embark-and-loadout.md` § Site
 * summary, the Bats row): the site's own local map, generated as an embark would and thrown away, so
 * the number is the map's and no estimate. It comes a piece at a time, for a screen that has frames to
 * draw between them.
 */

import { Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { LocalMapSpec } from '@systems/embark';
import type { RuinRecord } from '@systems/worldgen';
import { roostCeilingOver } from '../rules/transitions';
import { cavernTierAt } from './caverns';
import { layRuins, localStages, newLocalGen } from './index';

/** How many bat roosts a site has in its first and its second cavern. */
export interface RoostCount {
  readonly first: number;
  readonly second: number;
}

/**
 * Generate the site and count the roosts that bring a colony (08 § Fliers): a drop tile that every later
 * stage and the ruins left under its ceiling, its hang tile in a cavern's band. The light, which moves no tile, is left out.
 */
export function* surveyRoosts(spec: LocalMapSpec, registry: Registry, ruins: readonly RuinRecord[]): Generator<void, RoostCount> {
  const g = newLocalGen(spec, new Map3D(), registry);
  const left = { standing: [], wrecks: [] };
  for (const stage of localStages(g, {}, left)) {
    if (stage === 'traits') break;
    yield;
  }
  layRuins(g, ruins, left);
  const found = [0, 0, 0, 0];
  for (const drop of g.roosts) {
    if (!roostCeilingOver(g.map, drop)) continue;
    const tier = cavernTierAt(g.map.zOf(drop) + 1);
    found[tier] = (found[tier] ?? 0) + 1;
  }
  return { first: found[1] ?? 0, second: found[2] ?? 0 };
}
