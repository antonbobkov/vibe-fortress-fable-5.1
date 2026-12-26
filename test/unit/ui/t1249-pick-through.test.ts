/**
 * T-1249: in graphics mode a kill order picks a creature drawn on the level below, seen through an
 * open tile of the view's level (23 § Graphical mode › Picking). Play-test 15's kill click on two
 * goblin warriors a level down read "Open space" and gave no order until `<`. The click takes the
 * creature whose picture is under the pointer, as the click ladder does; the hover line there
 * describes the creature's tile and says it is a level below. A tile pick (a station) on the same
 * pixel keeps the view's level. Glyph mode's look-down draws the creature below an open cell dimmed,
 * and a click or the hover there takes it the same way.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import type { CombatReader } from '@systems/combat';
import { IsoMapView } from '@render/iso/map-view-iso';
import { GlyphMapView } from '@render/map-view-glyph';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { spawnGloam } from './graphical/t960-creature-setup';
import { press } from './ui-fixture';

const registry = loadContent();

function at(x: number, y: number): PointerAction {
  return { x, y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

/**
 * A graphics game at 1920 × 1080 with a squad and a goblin warrior, the view one level above the
 * warrior's floor, and Military open. Reduced motion holds the warrior's picture still: its frame
 * otherwise follows the wall clock, and a pixel at its edge can fall outside the next frame's.
 */
async function setup(): Promise<{ g: Game; view: IsoMapView; gloam: EntityId; px: { x: number; y: number } }> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1249-pick', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  await g.start({ embark: 'default' });
  g.render();
  g.handleKey(press('F6'));
  g.render();
  const view = g.mapView;
  if (!(view instanceof IsoMapView)) throw new Error('not in graphics mode');
  g.host.submit({ type: 'CreateSquad', name: 'The Hearthguard' });
  g.host.step(1);
  const gloam = spawnGloam(g);
  const pos = g.host.readers.entities.get(gloam, C.Position) as { x: number; y: number; z: number };
  // The view a level above the warrior's floor: it is drawn below the open air of the view's level.
  view.centreOn({ x: pos.x, y: pos.y, z: pos.z + 1 }, true);
  g.handleKey(press('m'));
  for (let k = 0; k < 4; k += 1) g.render();
  expect(g.fortress.ui.z).toBe(pos.z + 1);
  // A pixel well inside the warrior's picture (all its neighbours within 2 px are the warrior too)
  // whose view-level tile is open air, found on the frame the hover and the click use.
  const map = g.host.readers.map;
  const top = view.screenOf(pos);
  if (top === null) throw new Error('the warrior is not in view');
  const over = (x: number, y: number): boolean => {
    if (view.creatureAt(x, y) !== gloam) return false;
    const under = view.tileAt(x, y);
    return under !== null && under.z === pos.z + 1 && map.kindAt(map.index(under.x, under.y, under.z)) === TileKind.Open;
  };
  const inside = (x: number, y: number): boolean => {
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (!over(x + dx, y + dy)) return false;
    return true;
  };
  let px: { x: number; y: number } | null = null;
  for (let y = top.y - 40; y < top.y + 8 && px === null; y += 1) {
    for (let x = top.x - 12; x <= top.x + 12; x += 1) {
      if (!inside(x, y)) continue;
      px = { x, y };
      break;
    }
  }
  if (px === null) throw new Error('no pixel of the warrior over open air');
  return { g, view, gloam, px };
}

/** The same in glyph mode: the pixel at the centre of the cell of the warrior's column on the view's level. */
async function setupGlyphs(): Promise<{ g: Game; gloam: EntityId; px: { x: number; y: number } }> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1249-pick', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080, settingsStore: new SettingsStore(new MemoryStorage()) });
  await g.start({ embark: 'default' });
  g.render();
  if (!(g.mapView instanceof GlyphMapView)) throw new Error('not in glyph mode');
  g.host.submit({ type: 'CreateSquad', name: 'The Hearthguard' });
  g.host.step(1);
  const gloam = spawnGloam(g);
  const pos = g.host.readers.entities.get(gloam, C.Position) as { x: number; y: number; z: number };
  g.mapView.centreOn({ x: pos.x, y: pos.y, z: pos.z + 1 });
  g.render();
  expect(g.fortress.ui.z).toBe(pos.z + 1);
  const px = g.mapView.screenOf({ x: pos.x, y: pos.y, z: pos.z + 1 });
  if (px === null) throw new Error('the warrior is not in view');
  return { g, gloam, px };
}

describe('T-1249 a kill order picks a creature drawn on the level below', () => {
  it('the hover line names the warrior a level below, and the click gives the kill order', async () => {
    const { g, gloam, px } = await setup();
    g.fortress.military.settingKill = true;
    g.pointerMove(at(px.x, px.y));
    g.render();
    expect(g.fortress.hoverLine()).toMatch(/^Wagon #1 · goblin warrior.* · 1 level below$/);
    g.pointerDown(at(px.x, px.y));
    g.pointerUp(at(px.x, px.y));
    expect(g.fortress.military.settingKill, 'the pick is done').toBe(false);
    g.host.step(1);
    const squad = g.host.readers.of<CombatReader>('16').squads()[0];
    expect(squad?.orders).toContainEqual(expect.objectContaining({ kind: 'kill', targetId: gloam }));
  });

  it('a station on the same pixel is a tile of the view’s level: open air, where the squad cannot stand', async () => {
    const { g, px } = await setup();
    g.fortress.military.settingStation = true;
    g.pointerMove(at(px.x, px.y));
    g.pointerDown(at(px.x, px.y));
    g.pointerUp(at(px.x, px.y));
    expect(g.fortress.statusRow2()).toContain('The squad cannot stand there');
    expect(g.fortress.military.settingStation).toBe(true);
  });

  it('glyph mode: the look-down of an open cell draws the warrior; the hover and the kill click take it', async () => {
    const { g, gloam, px } = await setupGlyphs();
    g.handleKey(press('m'));
    g.fortress.military.settingKill = true;
    g.pointerMove(at(px.x, px.y));
    g.render();
    expect(g.fortress.hoverLine()).toMatch(/^Wagon #1 · goblin warrior.* · 1 level below$/);
    g.pointerDown(at(px.x, px.y));
    g.pointerUp(at(px.x, px.y));
    expect(g.fortress.military.settingKill, 'the pick is done').toBe(false);
    g.host.step(1);
    const squad = g.host.readers.of<CombatReader>('16').squads()[0];
    expect(squad?.orders).toContainEqual(expect.objectContaining({ kind: 'kill', targetId: gloam }));
  });
});
