/**
 * The squads that cannot get to their posts since the alert locked the doors (24 § Announcements and the log, Cut off from the post): one
 * line for each alarm, from the watchful or the hearth alert to the calm one. Asked as something locks and each game hour while an
 * alert stands; under the calm one nothing is read. Presentation state, not saved: a fortress loaded under an alert whose log
 * holds the line is not told again.
 */
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { doorBetween } from './held-back';
import { stationWay } from './panels/military';

export interface PostCutOff {
  /** The squads behind the doors, by their ids, ascending. */
  readonly squads: readonly EntityId[];
  /** The doors and hatches that locked on the alert, the first on each squad's way, ascending. */
  readonly doors: readonly EntityId[];
}

export class PostWatch {
  /** The squads this alarm has told of; null for none yet. */
  private told: readonly EntityId[] | null = null;
  /** The alarm may be one that stood as the fortress was loaded: its line is in the log then. */
  private loaded = true;

  /** Another fortress: nothing is told yet. */
  reset(): void {
    this.told = null;
    this.loaded = true;
  }

  /**
   * The squads cut off, when some are whom the alarm's line has not named yet; `first` when it has no line yet. One named before that
   * has got to its post by now is left out. `had`: the log of a loaded fortress holds this alarm's line.
   */
  check(events: readonly GameEvent[], readers: ReaderSet, had: () => boolean): (PostCutOff & { readonly first: boolean }) | null {
    const asked = events.some((event) => event.type === 'HourPassed' || (event.type === 'BuildingStateChanged' && event['state'] === 'locked'));
    const raised = events.some((event) => event.type === 'AlertChanged' && event['from'] === 'calm');
    if ((!asked && !raised) || !readers.has('16') || !readers.has('14') || !readers.has('pathing')) return null;
    const combat = readers.of<CombatReader>('16');
    if (raised || combat.alert() === 'calm') { this.told = null; this.loaded = false; }
    if (combat.alert() === 'calm') return null;
    if (!asked) return null;
    const squads: EntityId[] = [];
    const doors = new Set<EntityId>();
    const buildings = readers.of<BuildingsReader>('14');
    for (const squad of combat.squads()) {
      const way = stationWay({ readers }, squad);
      if (way.reach !== 'locked') continue;
      squads.push(squad.id);
      const door = doorBetween(readers, way.from, way.to, false);
      if (door > 0 && buildings.get(door)?.mode === 'lock_on_alert') doors.add(door);
    }
    const before = this.told;
    if (squads.every((id) => before?.includes(id) === true)) return null;
    this.told = [...new Set([...(before ?? []), ...squads])];
    return before === null && this.loaded && had() ? null : { squads: squads.sort((a, b) => a - b), doors: [...doors].sort((a, b) => a - b), first: before === null };
  }
}
