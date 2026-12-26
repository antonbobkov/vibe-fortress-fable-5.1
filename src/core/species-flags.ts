import { C, type ComponentType, type Creature } from './components';
import type { Registry } from './registry';
import type { EntityId } from './types';

/** The flag words of a `creatures` row that a rule of more than one system reads (`creatures.md` § Column key). */
export type SpeciesFlag = 'construct' | 'dawnbound' | 'mindless' | 'bloodless' | 'bodiless' | 'noCorpse' | 'summoned' | 'ownColor' | 'fauna' | 'vermin' | 'ratter' | 'only';

interface FlagRow {
  readonly id: string;
  readonly flags?: Readonly<Partial<Record<SpeciesFlag, boolean>>>;
  readonly glyph?: string;
  readonly namedGlyph?: string;
}

/** Whether a species' row has the word; false for a species the table does not have. */
export function speciesHas(registry: Registry, species: number | undefined, flag: SpeciesFlag): boolean {
  if (species === undefined) return false;
  return registry.table<FlagRow>('creatures').byIndex(species)?.flags?.[flag] === true;
}

/** It neither bleeds, nor feels pain, nor faints of wounds: the word `bloodless`, or a machine (`construct`). */
export function isBloodless(registry: Registry, species: number | undefined): boolean {
  return speciesHas(registry, species, 'bloodless') || speciesHas(registry, species, 'construct');
}

/**
 * A creature of a `bodiless` species: it has no `Body`. Nothing targets, wounds, cages, wards or mends
 * it, it holds no tile and springs no trap, and it carries nothing. The spawn copies the row's word onto
 * the creature, so that any system can ask with no registry.
 */
export function isBodiless(entities: { get<T>(id: EntityId, type: ComponentType<T>): T | undefined }, id: EntityId): boolean {
  return entities.get(id, C.Creature)?.bodiless === true;
}

/** The glyph a creature is drawn with (23): its species', or for one that carries a name its row's `namedGlyph`. */
export function glyphOfCreature(registry: Registry, creature: Pick<Creature, 'species' | 'name'> | undefined): string {
  const row = registry.table<FlagRow>('creatures').byIndex(creature?.species ?? -1);
  const named = row?.namedGlyph !== undefined && creature !== undefined && carriesName(creature.name, row.id);
  return Array.from((named ? row.namedGlyph : row?.glyph) ?? '?')[0] ?? '?';
}

/** A spawned creature that was given no name is called by its species' id. */
export function carriesName(name: string, speciesId: string): boolean {
  return name !== '' && name !== speciesId;
}
