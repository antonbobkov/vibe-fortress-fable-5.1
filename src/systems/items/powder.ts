/**
 * 13 § Items and hazards, powder: `02-systems/03-terrain-and-mining.md` § Blasting, the hazards,
 * applied to the powder and kegs that lie, are stored or are carried. Each items tick, while the
 * fortress has any item tagged `powder`: a stack that a fire or the heat reaches goes off (a keg as a
 * cube of its kegs, a bag of powder as a misfire's face blast on its tile), through 03's one
 * `terrain.blast`, whose chain takes the kegs around it; one that water reaches spoils to wet powder
 * (`PowderSpoiled`). A fortress with no powder looks at nothing here and draws nothing.
 */

import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { fireTiles, powderIgnitesAt, powderWetAt } from '@systems/terrain/powder';
import { KEG_WET_POWDER } from '@systems/terrain/constants';
import type { ItemCore } from './api';

/** The item tags of powder (`items.md` § Powder): `powder` spoils and goes off, `keg` blasts as a keg, `wet_powder` is what it spoils to. */
const POWDER_TAG = 'powder';
const KEG_TAG = 'keg';
const WET_TAG = 'wet_powder';

export class PowderHazards {
  private readonly powderTypes: number[] = [];
  private readonly wetType: number;

  constructor(private readonly core: ItemCore) {
    const facts = core.host.facts;
    let wet = 0;
    for (let t = 1; t <= facts.typeCount; t += 1) {
      if (facts.hasTag(t, POWDER_TAG)) this.powderTypes.push(t);
      if (wet === 0 && facts.hasTag(t, WET_TAG)) wet = t;
    }
    this.wetType = wet;
  }

  /** One pass over the powder, in id order: the fire first (water puts a tile's fire out), then the wet. */
  tick(ctx: TickContext): void {
    const core = this.core;
    if (this.powderTypes.length === 0 || !core.hasTypes(this.powderTypes)) return;
    const map = core.host.map;
    const facts = core.host.facts;
    const fires = fireTiles(ctx.readers);
    const ignite: { id: EntityId; tile: TileIndex; keg: boolean; count: number }[] = [];
    const wet: { id: EntityId; tile: TileIndex; keg: boolean }[] = [];
    for (const id of core.idsOfTypes(this.powderTypes).sort((a, b) => a - b)) {
      const item = core.get(id);
      if (item === undefined) continue;
      const tile = core.tileOf(id);
      if (tile < 0) continue;
      const keg = facts.hasTag(item.type, KEG_TAG);
      if (powderIgnitesAt(ctx.readers, map, tile, fires)) ignite.push({ id, tile, keg, count: item.count });
      else if (powderWetAt(ctx.readers, map, tile, keg, item.carriedBy !== 0)) wet.push({ id, tile, keg });
    }
    const items = ctx.world.services.items;
    const terrain = ctx.world.services.terrain;
    for (const g of ignite) {
      // An earlier blast of this pass may have taken it with its chain.
      if (core.get(g.id) === undefined) continue;
      if (items !== null) items.destroy(g.id, 'ignited');
      else ctx.world.entities.destroy(g.id);
      terrain.blast?.(g.keg
        ? { centre: g.tile, shape: { kind: 'cube' }, strength: Math.max(1, g.count), cause: 'fire', byId: 0 }
        : { centre: g.tile, shape: { kind: 'face', face: g.tile }, strength: 0, cause: 'fire', byId: 0 }, ctx);
    }
    for (const w of wet) this.spoil(ctx, w.id, w.tile, w.keg);
  }

  /** Wet powder in place of the powder: as many units (a keg, `KEG_WET_POWDER`), in its container or on its tile. */
  private spoil(ctx: TickContext, id: EntityId, tile: TileIndex, keg: boolean): void {
    const core = this.core;
    const item = core.get(id);
    if (item === undefined) return;
    const count = keg ? Math.max(1, item.count) * KEG_WET_POWDER : item.count;
    const container = item.containerId;
    const type = item.type;
    const material = item.material;
    const items = ctx.world.services.items;
    if (items !== null) items.destroy(id, 'wet');
    else ctx.world.entities.destroy(id);
    if (this.wetType !== 0 && count > 0) {
      const into = container !== 0 && core.get(container) !== undefined && ctx.world.entities.has(container, C.Container);
      ctx.spawn.item(this.wetType, material, into ? { containerId: container } : tile, count);
    }
    ctx.emit({ type: 'PowderSpoiled', tile, itemType: core.host.facts.row(type).id, count });
  }
}
