/**
 * T-1017: in graphics mode a click on a creature's picture is a click on its tile (23 § Graphical
 * mode › Picking): the painter hands the iso `MapView` the creatures layer's boxes of the last
 * frame in canvas px, so the click ladder's "creature before the tile" finds the dwarf whose head
 * stands over the tile behind it.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import { IsoMapView } from '@render/iso/map-view-iso';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

function at(x: number, y: number): PointerAction {
  return { x, y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-1017 a click on a creature picture in graphics mode', () => {
  it("opens the dwarf whose head is clicked, above its tile, over the tile behind it", async () => {
    const g = new Game({ canvas: new MockCanvas(), seed: 't1017-pick', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()) });
    await g.start({ embark: 'default' });
    g.render();
    g.handleKey(press('F6'));
    g.render();
    const view = g.mapView;
    if (!(view instanceof IsoMapView)) throw new Error('not in graphics mode');
    const entities = g.host.readers.entities;
    const dwarfSpecies = registry.table('creatures').index('dwarf');
    const dwarves = entities.with(C.Creature, C.Position).filter((id) => entities.get(id, C.Creature)?.species === dwarfSpecies);
    expect(dwarves.length).toBeGreaterThan(0);
    view.centreOn(entities.get(dwarves[0] as EntityId, C.Position) as { x: number; y: number; z: number });
    g.render();
    // A pixel of a dwarf's head: the topmost row of its picture that it alone answers, above its tile's top centre.
    let found: { id: EntityId; x: number; y: number } | null = null;
    for (const id of dwarves) {
      const pos = entities.get(id, C.Position);
      if (pos === undefined) continue;
      const top = view.screenOf(pos);
      if (top === null) continue;
      for (let y = top.y - 60; y < top.y - 4 && found === null; y += 1) {
        for (let x = top.x - 12; x <= top.x + 12; x += 1) {
          if (view.creatureAt(x, y) !== id) continue;
          const under = view.tileAt(x, y);
          if (under !== null && (under.x !== pos.x || under.y !== pos.y)) found = { id, x, y };
          break;
        }
      }
      if (found !== null) break;
    }
    expect(found, 'a dwarf head over another tile').not.toBeNull();
    const { id, x, y } = found as { id: EntityId; x: number; y: number };
    const pos = entities.get(id, C.Position) as { x: number; y: number; z: number };
    g.pointerDown(at(x, y));
    g.pointerUp(at(x, y));
    const look = g.fortress.lookAt as { kind: string; id?: EntityId };
    expect(look.kind).toBe('creature');
    const opened = entities.get(look.id ?? 0, C.Position);
    expect(opened).toMatchObject({ x: pos.x, y: pos.y, z: pos.z });
  });
});
