/**
 * What counts as a stranger's remains (`14-buildings-zones-and-rooms.md` § Burial, Remains): 14 buries
 * them, and the map and Look show them before the other things on their tile (23 step 5, 24 § Inspection).
 */

/** The tag of an item type that is remains whoever they were. */
const REMAINS_TAG = 'remains';
/** The tag of a type that is remains only under a name: a skull, once somebody has given it its name. */
const NAMED_REMAINS_TAG = 'named_remains';

export function remainsBy(tags: readonly string[] | undefined, item: { readonly name?: string }): boolean {
  return tags !== undefined && (tags.includes(REMAINS_TAG) || (item.name !== undefined && tags.includes(NAMED_REMAINS_TAG)));
}
