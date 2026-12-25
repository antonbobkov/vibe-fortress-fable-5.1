/**
 * Who sits in the hall's cages (14 § Cages, 19 § Caged creatures): the Build menu offers a built cage by its
 * creature, and the trade screen, the depot's goods and the log name what a caught captain still wears.
 */
import { C, ItemFlag } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { creatureName, hasOwnName } from './creature-name';
import { carriedArtifacts } from './raid-lines';
import type { Strings } from './strings';

/** What keeps a full cage from being placed as a building; one that is being hauled may still be chosen. */
const NOT_PLACED = ItemFlag.Forbidden | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed | ItemFlag.Foreign;

/** The cages of one kind of creature, or the cage of one with a name or an artifact of its own. */
export interface FullCage {
  readonly cage: EntityId;
  readonly creature: EntityId;
  readonly count: number;
  /** "goblin captain", or the creature's own name. */
  readonly name: string;
  /** "Gnashpick, a steel breastplate" for each artifact it still has on it. */
  readonly artifacts: readonly string[];
}

/** The creature in a cage item, or 0. */
export function creatureInCage(readers: ReaderSet, cage: EntityId): EntityId {
  const id = readers.entities.get(cage, C.Item)?.occupantId ?? 0;
  return id !== 0 && readers.entities.has(id, C.Creature) ? id : 0;
}

/** What the creature in a cage item still has of the fortress's artifacts, as their words. */
export function cageArtifacts(strings: Strings, registry: Registry, readers: ReaderSet, cage: EntityId): string[] {
  const creature = creatureInCage(readers, cage);
  return creature === 0 ? [] : carriedArtifacts(strings, registry, readers, creature).map((a) => a.artifact);
}

/** The full cages a Cage may be built of, by who sits in them: who has an artifact first, then in the order of the catch. */
export function fullCages(strings: Strings, registry: Registry, readers: ReaderSet): FullCage[] {
  if (!readers.has('13')) return [];
  const it = readers.of<ItemsReader>('13');
  const jobs = readers.has('11') ? readers.of<JobsReader>('11') : null;
  const pledged = readers.has('14') ? readers.of<BuildingsReader>('14').pledgedCages() : [];
  const out = new Map<string, FullCage>();
  for (const cage of it.occupiedCages()) {
    const rec = readers.entities.get(cage, C.Item);
    const creature = creatureInCage(readers, cage);
    if (rec === undefined || creature === 0 || (rec.flags & NOT_PLACED) !== 0 || pledged.includes(cage)) continue;
    if (rec.reservedBy !== 0 && jobs?.typeOf(rec.reservedBy) === 'build') continue;
    const who = readers.entities.get(creature, C.Creature);
    const artifacts = carriedArtifacts(strings, registry, readers, creature).map((a) => a.artifact);
    const key = artifacts.length > 0 || hasOwnName(registry, who) ? `cage:${cage}` : `species:${who?.species}`;
    const alike = out.get(key);
    out.set(key, alike === undefined ? { cage, creature, count: 1, name: creatureName(registry, who), artifacts } : { ...alike, count: alike.count + 1 });
  }
  const all = [...out.values()];
  return [...all.filter((c) => c.artifacts.length > 0), ...all.filter((c) => c.artifacts.length === 0)];
}
