/**
 * A tantrum's mark on the graphical map (15 § Sulks; 23 § Graphical mode › Projectiles and effects),
 * drawn by the effects layer in its two places: the furniture a sulk smashes bursts into splinters
 * when it goes, and leaves a heap of broken pieces on its floor.
 *
 * - **Heard, then seen.** 15's `SulkHappened` of kind `break` names the furniture (`buildingId`) and
 *   14 removes it at its own next tick. The rule reads the building while it stands (its tile and
 *   material); the burst plays, and the heap is left, on the first frame that finds it gone, so the
 *   splinters fly as the chair vanishes. One still standing a day later (taken down otherwise) is
 *   forgotten.
 * - **Presentation memory** (23 § State), per renderer and not saved: the pieces waiting to go, the
 *   bursts playing and the heaps by tile. A heap goes when its tile changes (its kind, its material,
 *   a fluid over it), a building stands there again, or after `ISO_WRECK_DAYS`.
 * - **Clocks** as the effects layer's: the presentation clock, or with Reduced motion the
 *   simulation's, the burst's first frame shown for as long as it would play.
 */

import { SIM_TICKS_PER_SECOND, TICKS_PER_DAY } from '@core/constants';
import type { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { ISO_FRAME_MS, ISO_WRECK_DAYS } from '../../constants';
import type { SceneLayers } from '../../scene/scene';
import { SPLINTER_FRAMES, wreckKey } from '../../sprites/art/sulks';
import type { SpriteKey } from '../../sprites/keys';
import { registerEventRule } from '../layer-events';
import type { LayerContext, LayerTile } from '../renderer';

/** A simulation tick at normal speed, ms. */
const TICK_MS = 1000 / SIM_TICKS_PER_SECOND;

/** A piece of furniture a sulk smashes, while it still stands. */
interface Doomed {
  readonly tile: TileIndex;
  readonly material: number;
  readonly heard: number;
}

/** A burst playing. */
interface Burst {
  readonly tile: TileIndex;
  readonly material: number;
  readonly start: number;
}

/** A heap left on a floor, and what its tile was when it was left. */
interface Heap {
  readonly key: SpriteKey;
  readonly material: number;
  readonly kind: TileKind;
  readonly floor: number;
  readonly until: number;
}

interface State {
  map: unknown;
  readonly doomed: Map<EntityId, Doomed>;
  bursts: Burst[];
  readonly heaps: Map<TileIndex, Heap>;
  now: number;
}

const states = new WeakMap<SceneLayers, State>();

function stateOf(scene: SceneLayers): State {
  let st = states.get(scene);
  if (st === undefined) {
    st = { map: null, doomed: new Map(), bursts: [], heaps: new Map(), now: 0 };
    states.set(scene, st);
  }
  return st;
}

registerEventRule((scene, events) => {
  for (const e of events) {
    if (e.type !== 'SulkHappened' || e['kind'] !== 'break' || typeof e['buildingId'] !== 'number') continue;
    const readers = scene.readers;
    if (readers === null || !readers.has('14')) continue;
    const b = readers.of<BuildingsReader>('14').get(e['buildingId']);
    const tile = b?.footprint[0];
    if (b === undefined || b.state !== 'built' || tile === undefined) continue;
    stateOf(scene).doomed.set(e['buildingId'], { tile, material: b.material, heard: readers.calendar.tick });
  }
});

/**
 * Bring the memory up to this frame (once a frame, from the effects layer's `effectTiles`): a piece
 * found gone bursts and leaves its heap, the bursts done end, the heaps expired or disturbed go.
 * Returns the tiles this part draws on.
 */
export function wreckTiles(ctx: LayerContext): readonly TileIndex[] {
  const st = stateOf(ctx.scene);
  const readers = ctx.readers;
  const map = readers.map;
  if (st.map !== map) {
    st.map = map;
    st.doomed.clear();
    st.bursts = [];
    st.heaps.clear();
  }
  const tick = readers.calendar.tick;
  st.now = ctx.reducedMotion ? tick * TICK_MS : ctx.animMs;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  for (const [id, d] of st.doomed) {
    if (buildings?.get(id)?.state === 'built') {
      if (tick - d.heard > TICKS_PER_DAY) st.doomed.delete(id);
      continue;
    }
    st.doomed.delete(id);
    st.bursts.push({ tile: d.tile, material: d.material, start: st.now });
    st.heaps.set(d.tile, { key: wreckKey(Math.imul(d.tile, 0x9e3779b1) >>> 16), material: d.material, kind: map.kindAt(d.tile), floor: map.materialAt(d.tile), until: tick + ISO_WRECK_DAYS * TICKS_PER_DAY });
  }
  st.bursts = st.bursts.filter((b) => st.now - b.start < SPLINTER_FRAMES * ISO_FRAME_MS);
  for (const [i, h] of st.heaps) {
    if (tick >= h.until || map.kindAt(i) !== h.kind || map.materialAt(i) !== h.floor || map.fluidLevelAt(i) > 0 || readers.map.buildingAt(i) !== 0) st.heaps.delete(i);
  }
  return [...st.heaps.keys(), ...st.bursts.map((b) => b.tile)];
}

/** A tile's heap, on its floor (the effects layer's stains' place): under what stands or lies there. */
export function drawWreck(ctx: LayerContext, tile: LayerTile): void {
  const h = stateOf(ctx.scene).heaps.get(tile.i);
  if (h === undefined) return;
  ctx.sprite(tile, h.key, tile.sx, tile.sy, { anim: 'stain', tint: ctx.materialColor(h.material) });
}

/** The bursts on a tile, over its things (the effects layer's place after the creatures). */
export function drawSplinters(ctx: LayerContext, tile: LayerTile): void {
  const st = stateOf(ctx.scene);
  for (const b of st.bursts) {
    if (b.tile !== tile.i) continue;
    const tMs = ctx.reducedMotion ? 0 : st.now - b.start;
    ctx.sprite(tile, 'fx:splinters', tile.sx, tile.sy, { anim: 'burst', tMs, tint: ctx.materialColor(b.material) });
  }
}

/** The heaps the renderer of `scene` keeps, by tile, and the pieces it waits to see go (for the tests). */
export function wrecksOf(scene: SceneLayers): { readonly heaps: ReadonlyMap<TileIndex, { readonly key: SpriteKey }>; readonly doomed: ReadonlyMap<EntityId, { readonly tile: TileIndex }> } {
  const st = states.get(scene);
  return { heaps: st?.heaps ?? new Map(), doomed: st?.doomed ?? new Map() };
}
