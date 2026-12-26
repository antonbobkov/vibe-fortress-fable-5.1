/**
 * 13 § Items and hazards, powder: `02-systems/03-terrain-and-mining.md` § Blasting, the hazards,
 * applied to the powder and kegs that lie, are stored or are carried. Each items tick, while the
 * fortress has any item tagged `powder`: a stack that a fire or the heat reaches goes off (a keg as a
 * cube of its kegs, a bag of powder as a misfire's face blast on its tile), through 03's one
 * `terrain.blast`, whose chain takes the kegs around it; one that water reaches spoils to wet powder
 * (`PowderSpoiled`). Blasting oil (tagged `oil`) goes off in fire and heat as a keg of `OIL_KEGS`
 * kegs a cask, water does not spoil it, and it goes off when its carrier is jolted: hit, fallen or
 * knocked down ({@link PowderHazards.jolt}). A merchant's cask, not yet bought, is sealed in its
 * wagon: neither fire nor a jolt sets it off (20 § Party, blasting oil; the caravan's own mishap is
 * the wagon-short roll). A fortress with no powder or oil looks at nothing here and draws nothing.
 */

import { C, ItemFlag } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { fireTiles, powderIgnitesAt, powderWetAt } from '@systems/terrain/powder';
import { KEG_WET_POWDER, OIL_KEGS } from '@systems/terrain/constants';
import type { ItemCore } from './api';

/** The item tags of powder (`items.md` § Powder): `powder` spoils and goes off, `keg` blasts as a keg, `wet_powder` is what it spoils to. */
const POWDER_TAG = 'powder';
const KEG_TAG = 'keg';
const WET_TAG = 'wet_powder';
/** `items.md` § Powder: blasting oil, a keg of `OIL_KEGS` that water does not spoil and a jolt sets off. */
const OIL_TAG = 'oil';

export class PowderHazards {
  private readonly powderTypes: number[] = [];
  private readonly oilTypes: number[] = [];
  private readonly wetType: number;

  constructor(private readonly core: ItemCore) {
    const facts = core.host.facts;
    let wet = 0;
    for (let t = 1; t <= facts.typeCount; t += 1) {
      if (facts.hasTag(t, POWDER_TAG) || facts.hasTag(t, OIL_TAG)) this.powderTypes.push(t);
      if (facts.hasTag(t, OIL_TAG)) this.oilTypes.push(t);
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
    const ignite: { id: EntityId; tile: TileIndex; keg: boolean; count: number; type: number; carrier: EntityId }[] = [];
    const wet: { id: EntityId; tile: TileIndex; keg: boolean }[] = [];
    for (const id of core.idsOfTypes(this.powderTypes).sort((a, b) => a - b)) {
      const item = core.get(id);
      if (item === undefined) continue;
      const tile = core.tileOf(id);
      if (tile < 0) continue;
      const keg = facts.hasTag(item.type, KEG_TAG);
      const oil = facts.hasTag(item.type, OIL_TAG);
      if (oil && (item.flags & ItemFlag.Merchant) !== 0) continue;
      if (powderIgnitesAt(ctx.readers, map, tile, fires)) ignite.push({ id, tile, keg, count: item.count * (oil ? OIL_KEGS : 1), type: item.type, carrier: this.carrierOf(ctx, id) });
      else if (!oil && powderWetAt(ctx.readers, map, tile, keg, item.carriedBy !== 0)) wet.push({ id, tile, keg });
    }
    const items = ctx.world.services.items;
    const terrain = ctx.world.services.terrain;
    for (const g of ignite) {
      // An earlier blast of this pass may have taken it with its chain.
      if (core.get(g.id) === undefined) continue;
      if (items !== null) items.destroy(g.id, 'ignited');
      else ctx.world.entities.destroy(g.id);
      const carried = g.carrier === 0 ? {} : { carried: { id: g.carrier, type: g.type } };
      terrain.blast?.(g.keg
        ? { centre: g.tile, shape: { kind: 'cube' }, strength: Math.max(1, g.count), cause: 'fire', byId: 0, ...carried }
        : { centre: g.tile, shape: { kind: 'face', face: g.tile }, strength: 0, cause: 'fire', byId: 0, ...carried }, ctx);
    }
    for (const w of wet) this.spoil(ctx, w.id, w.tile, w.keg);
  }

  /** The creature that carries this powder, in its hands, as its load or in a container of either; 0 for none. */
  private carrierOf(ctx: TickContext, id: EntityId): EntityId {
    const entities = ctx.world.entities;
    for (let at = id, k = 0; k < 4; k += 1) {
      const item = this.core.get(at);
      if (item === undefined) return entities.has(at, C.Creature) ? at : 0;
      const holder = item.carriedBy !== 0 ? item.carriedBy : item.containerId;
      if (holder === 0) return 0;
      at = holder;
    }
    return 0;
  }

  /**
   * § Blasting, blasting oil: a creature carrying it (in its hands, or a pack animal's load) was hit,
   * fell or was knocked down, so each cask it carries goes off where it stands: a cube of `OIL_KEGS`
   * kegs a cask, `cause` `jolt`, through 03's one blast. A fortress with no oil looks at nothing.
   */
  jolt(ctx: TickContext, carrier: EntityId): void {
    const core = this.core;
    if (this.oilTypes.length === 0 || !core.hasTypes(this.oilTypes)) return;
    const casks = core.idsOfTypes(this.oilTypes).filter((id) => {
      const item = core.get(id);
      if (item === undefined || (item.flags & ItemFlag.Merchant) !== 0) return false;
      if (item.carriedBy === carrier || item.containerId === carrier) return true;
      // In a container its carrier holds (a bag on a pack animal).
      const holder = item.containerId === 0 ? undefined : core.get(item.containerId);
      return holder !== undefined && (holder.carriedBy === carrier || holder.containerId === carrier);
    }).sort((a, b) => a - b);
    if (casks.length === 0) return;
    const tile = ctx.world.services.movement?.tileOf(carrier) ?? -1;
    const at = tile >= 0 ? tile : core.tileOf(casks[0] as EntityId);
    if (at < 0) return;
    let kegs = 0;
    const type = core.get(casks[0] as EntityId)?.type ?? 0;
    const items = ctx.world.services.items;
    for (const id of casks) {
      kegs += Math.max(1, core.get(id)?.count ?? 1) * OIL_KEGS;
      if (items !== null) items.destroy(id, 'jolted');
      else ctx.world.entities.destroy(id);
    }
    ctx.world.services.terrain.blast?.({ centre: at, shape: { kind: 'cube' }, strength: kegs, cause: 'jolt', byId: carrier, carried: { id: carrier, type } }, ctx);
  }

  /**
   * § Blasting, the hazards: a fire hit (`ignite`, a `fire_tipped` bolt or a `blaze` blow) on a
   * creature sets off the powder it carries, in its hands or a load it carries (or a bag of either),
   * whether or not its tile can burn: its kegs and casks as one cube of their kegs on its tile, a
   * bag of powder (with no keg) as a misfire's face blast there; `cause` `fire`, through 03's one
   * blast. A fortress with no powder looks at nothing.
   */
  fireHit(ctx: TickContext, carrier: EntityId): void {
    const core = this.core;
    if (this.powderTypes.length === 0 || !core.hasTypes(this.powderTypes)) return;
    const facts = core.host.facts;
    const carried = core.idsOfTypes(this.powderTypes).filter((id) => {
      const item = core.get(id);
      if (item === undefined || (item.flags & ItemFlag.Merchant) !== 0) return false;
      if (item.carriedBy === carrier || item.containerId === carrier) return true;
      const holder = item.containerId === 0 ? undefined : core.get(item.containerId);
      return holder !== undefined && (holder.carriedBy === carrier || holder.containerId === carrier);
    }).sort((a, b) => a - b);
    if (carried.length === 0) return;
    const tile = ctx.world.services.movement?.tileOf(carrier) ?? -1;
    const at = tile >= 0 ? tile : core.tileOf(carried[0] as EntityId);
    if (at < 0) return;
    let kegs = 0;
    const by = { carried: { id: carrier, type: core.get(carried[0] as EntityId)?.type ?? 0 } };
    const items = ctx.world.services.items;
    for (const id of carried) {
      const item = core.get(id);
      if (item === undefined) continue;
      if (facts.hasTag(item.type, KEG_TAG)) kegs += Math.max(1, item.count) * (facts.hasTag(item.type, OIL_TAG) ? OIL_KEGS : 1);
      else if (facts.hasTag(item.type, OIL_TAG)) kegs += Math.max(1, item.count) * OIL_KEGS;
      if (items !== null) items.destroy(id, 'ignited');
      else ctx.world.entities.destroy(id);
    }
    ctx.world.services.terrain.blast?.(kegs > 0
      ? { centre: at, shape: { kind: 'cube' }, strength: kegs, cause: 'fire', byId: 0, ...by }
      : { centre: at, shape: { kind: 'face', face: at }, strength: 0, cause: 'fire', byId: 0, ...by }, ctx);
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
