/**
 * The events the graphical map's layers hear (`01-architecture/graphical-mode.md` § Map layers):
 * a layer whose pictures follow a simulation event that leaves nothing in the readers to find (a
 * blast, a spell's true target, a lightning strike, a tree felled) registers an {@link EventRule}
 * from its file, as a layer whose static pictures change on an event registers a `DirtyRule`.
 *
 * `IsoRenderer.onEvents` hands every batch to {@link layerEvents} with its scene, so a layer keeps
 * what it heard in its own memory per renderer (keyed by the scene, as its other memory is) and
 * draws it at the next frames. Presentation only: a rule reads the events and writes nothing else.
 */

import type { GameEvent } from '@core/events';
import type { SceneLayers } from '../scene/scene';

/** What a layer does with a batch of events: remember what it needs, for the renderer of `scene`. */
export type EventRule = (scene: SceneLayers, events: readonly GameEvent[]) => void;

const rules: EventRule[] = [];

/** A map layer's own events; a layer file calls this at import. */
export function registerEventRule(rule: EventRule): void {
  rules.push(rule);
}

/** Hand a batch of the renderer's events to every layer that listens. */
export function layerEvents(scene: SceneLayers, events: readonly GameEvent[]): void {
  if (events.length === 0) return;
  for (const rule of rules) rule(scene, events);
}
