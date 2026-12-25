/**
 * The hall's traps that would catch nothing now (19 § Player-facing behavior): how many of each kind are spent, on which
 * side of the Hearth, and what they wait for. The Threats panel lists them, and a raid's warning ends with them: an open
 * gateway of spent traps looks like an armed one. Presentation only: every function reads, none writes.
 */
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DefenseReader } from '@systems/defense';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { sideWords } from './raid-lines';
import type { Strings } from './strings';

/** The traps that a catch or a blast spends, by their tags (14). */
const TRAP_TAGS = ['trap:cage', 'trap:blast', 'trap:stone_fall', 'trap:spike', 'trap:weapon'] as const;

export interface SpentTraps {
  readonly text: string;
  /** One of them, for a click. */
  readonly tile: TileIndex;
  /** Whether the part they are set with is not to be had; else a mechanic has them to do. */
  readonly wanting: boolean;
}

/** One line for each kind of trap and what it waits for, those that want a part first. */
export function spentTraps(strings: Strings, registry: Registry, readers: ReaderSet): SpentTraps[] {
  if (!readers.has('19') || !readers.has('14') || !readers.has('11')) return [];
  const defense = readers.of<DefenseReader>('19');
  const buildings = readers.of<BuildingsReader>('14');
  const jobs = readers.of<JobsReader>('11');
  const groups = new Map<string, { kind: string; wanting: boolean; tiles: TileIndex[] }>();
  for (const id of TRAP_TAGS.flatMap((tag) => buildings.byTag(tag))) {
    const b = buildings.get(id as EntityId);
    // An old trap that nobody owns is not the hall's to set (03 § Old halls).
    if (b === undefined || b.state !== 'built' || defense.trapState(id) !== 'spent' || defense.trapMode(id) === 'anyone') continue;
    const kind = registry.table<{ id: string }>('buildings').byIndex(b.type)?.id ?? '';
    const wanting = jobs.byKey(`rearm_trap:${id}`)?.blockedReason === 'missing_input';
    const key = `${wanting}:${kind}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { kind, wanting, tiles: [b.origin] });
    else group.tiles.push(b.origin);
  }
  const all = [...groups.values()];
  return [...all.filter((g) => g.wanting), ...all.filter((g) => !g.wanting)].map(({ kind, wanting, tiles }) => {
    const sides = new Set(tiles.map((t) => sideWords(strings, readers, t)));
    const name = registry.table<{ id: string; name: string }>('buildings').byId(kind)?.name.toLowerCase() ?? kind;
    const where = sides.size === 1 ? strings.get('ui.traps.spent.side', { side: [...sides][0] ?? '' }) : '';
    const own = `ui.traps.spent.wanting.${kind}`;
    const why = !wanting ? strings.get(tiles.length === 1 ? 'ui.traps.spent.waiting.one' : 'ui.traps.spent.waiting') : strings.has(own) ? strings.get(own) : strings.get('ui.traps.spent.wanting');
    const what = strings.get(tiles.length === 1 ? 'ui.traps.spent.one' : 'ui.traps.spent.many', { n: tiles.length, trap: name, where });
    return { text: strings.get('ui.traps.spent', { what, why }), tile: tiles[0] as TileIndex, wanting };
  });
}

/** Whether a trap is a cage trap with no empty cage left to set it again. */
export function noCageFor(registry: Registry, readers: ReaderSet, trap: EntityId): boolean {
  if (!readers.has('14') || !readers.has('13')) return false;
  const buildings = readers.of<BuildingsReader>('14');
  const b = buildings.get(trap);
  if (b === undefined || registry.table<{ id: string }>('buildings').byIndex(b.type)?.id !== 'cage_trap') return false;
  return readers.of<ItemsReader>('13').countAvailable({ types: buildings.inputTypes('cage'), unoccupied: true }) === 0;
}
