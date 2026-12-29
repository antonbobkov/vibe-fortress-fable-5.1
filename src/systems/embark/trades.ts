/**
 * `02` § Arrival step 5, *Their tools*: who of the party keeps the pick and the axe. With every labor on for everybody the
 * first who came for a dig or a tree took the tool for good: the carpenter dug and the miner stood about (T-1848).
 */
import { C } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { World } from '@core/world';
import type { DwarfRecord } from '@systems/dwarves/rules/make-dwarf';
import type { ItemsReader } from '@systems/items';
import { SKILLED_LEVEL } from '@systems/jobs/constants';
import { withoutTrades } from '@systems/jobs/trades';

/** The trades worked with a tool that a dwarf keeps, and the tool's item category. */
const TOOL_TRADES = [['mining', 'tool/pick'], ['woodcutting', 'tool/axe']] as const;

/**
 * For each dwarf of the party, the tool trades it leaves to better hands: one that somebody of the party is skilled at
 * (`SKILLED_LEVEL`) and it is not, when it is skilled at the other, or when the skilled hands are enough for the tools
 * the party brings. A trade nobody is skilled at is everybody's.
 */
export function foundingTrades(registry: Registry, party: readonly Pick<DwarfRecord, 'skills'>[], tools: (category: string) => number): string[][] {
  const skills = registry.table<{ id: string; labor: string | null }>('skills');
  const skilled = (d: Pick<DwarfRecord, 'skills'>, labor: string): boolean =>
    Object.entries(d.skills).some(([id, level]) => level >= SKILLED_LEVEL && skills.byId(id)?.labor === labor);
  return party.map((d) => TOOL_TRADES.filter(([labor, category]) => {
    const hands = party.filter((o) => skilled(o, labor)).length;
    if (hands === 0 || skilled(d, labor)) return false;
    return hands >= tools(category) || TOOL_TRADES.some(([other]) => other !== labor && skilled(d, other));
  }).map(([labor]) => labor));
}

/** Sets the party's tool trades, once its supplies are in the wagon. */
export function giveFoundingTrades(world: World, party: readonly DwarfRecord[], dwarves: readonly EntityId[]): void {
  if (!world.readers.has('13')) return;
  const items = world.readers.of<ItemsReader>('13');
  const labors = world.registry.table('labors');
  foundingTrades(world.registry, party, (category) => items.countAvailable({ category })).forEach((left, k) => {
    const had = world.entities.get(dwarves[k] as EntityId, C.Labors);
    if (had !== undefined && left.length > 0) world.entities.add(dwarves[k] as EntityId, C.Labors, withoutTrades(had, left.map((labor) => labors.index(labor))));
  });
}
