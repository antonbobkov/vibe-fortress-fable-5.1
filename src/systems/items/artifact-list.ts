/**
 * 13's list of artifacts (`02-systems/13-items-and-storage.md` § Artifacts, The list): one record for
 * each the fortress has seen, whose it is, and how one that is gone went.
 */

import type { ArtifactGain, ArtifactLoss, KeptArtifact } from '@core/artifacts';
import type { Item, ItemArt } from '@core/components';
import type { EntityId, Tick } from '@core/types';

/** One artifact of the list. */
export interface ArtifactRecord {
  name: string;
  /** 0 while it is not on the map. */
  itemId: EntityId;
  /** It is the hall's now. */
  held?: true;
  /** It is or was the hall's: the next time it is `regained`, and its loss is told. */
  had?: true;
  away?: { how: ArtifactLoss; tick: Tick; civ?: string; item: KeptArtifact };
}

export interface ArtifactListHost {
  readonly tick: () => Tick;
  readonly emit: (event: { type: 'ArtifactGained' | 'ArtifactLost'; [field: string]: unknown }) => void;
  readonly keep: (it: Item, art: ItemArt) => KeptArtifact;
}

export class ArtifactList {
  /** In the order seen. */
  readonly records: ArtifactRecord[] = [];
  private readonly host: ArtifactListHost;

  constructor(host: ArtifactListHost) {
    this.host = host;
  }

  hasName(name: string): boolean {
    return this.records.some((r) => r.name === name);
  }

  /** The items of those on the map. */
  onMap(): EntityId[] {
    const out: EntityId[] = [];
    for (const r of this.records) if (r.itemId !== 0) out.push(r.itemId);
    return out;
  }

  of(itemId: EntityId): ArtifactRecord | undefined {
    return itemId === 0 ? undefined : this.records.find((r) => r.itemId === itemId);
  }

  /** An artifact lies on the map: a new record, or one that was away and is back. Another of the same name, of another type or stuff, is another. */
  laid(itemId: EntityId, name: string, type: string, material: string): ArtifactRecord {
    let record = this.of(itemId) ?? this.records.find((r) => r.name === name && r.away?.item.design.type === type && r.away.item.design.material === material);
    if (record === undefined) this.records.push(record = { name, itemId });
    record.itemId = itemId;
    delete record.away;
    return record;
  }

  /** It is the hall's from now on: `ArtifactGained`, once. */
  gain(itemId: EntityId, name: string, type: string, material: string, how: ArtifactGain, byId: EntityId = 0): void {
    const record = this.of(itemId) ?? this.laid(itemId, name, type, material);
    if (record.held === true) return;
    const again = record.had === true;
    record.held = true;
    record.had = true;
    this.host.emit({ type: 'ArtifactGained', itemId, name, how: again ? 'regained' : how, ...(byId === 0 ? {} : { byId }) });
  }

  /** It leaves the hall or the map: recorded away with its fields, and `ArtifactLost` for one that was the hall's. */
  lose(itemId: EntityId, it: Item, how: ArtifactLoss, civ?: string): void {
    const record = this.of(itemId);
    if (record === undefined || it.art === undefined) return;
    const kept = this.host.keep(it, it.art);
    const held = record.held === true;
    record.itemId = 0;
    delete record.held;
    record.away = { how, tick: this.host.tick(), ...(civ === undefined ? {} : { civ }), item: kept };
    if (held) {
      const bearer = it.art.bearerId ?? it.art.lastBearerId ?? 0;
      this.host.emit({
        type: 'ArtifactLost', name: record.name, how, itemType: kept.design.type, material: kept.design.material, ...(civ === undefined ? {} : { civ }),
        ...(it.crafterId === 0 ? {} : { makerId: it.crafterId }), ...(bearer === 0 ? {} : { bearerId: bearer }),
      });
    }
  }

  /** Never the hall's and gone for good (a caravan's, unsold): the list forgets it. */
  forget(itemId: EntityId): void {
    const at = this.records.findIndex((r) => r.itemId === itemId);
    if (at >= 0) this.records.splice(at, 1);
  }

  serialize(): ArtifactRecord[] {
    return this.records.map((r) => structuredClone(r));
  }

  restore(records: readonly ArtifactRecord[]): void {
    this.records.length = 0;
    for (const r of records) this.records.push(structuredClone(r));
  }
}
