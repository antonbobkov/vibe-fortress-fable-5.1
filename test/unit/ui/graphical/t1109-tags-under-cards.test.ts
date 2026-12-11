/**
 * T-1109: a raider's name tag is not cut by the feed's cards (24 § Graphical interface › The alert
 * moment). The fortress hands the banner where the feed's cards go this frame; a tag that would lie
 * under one (or under the banner) is moved down to the row under it, toward its raider, while it
 * stays above the raider's feet, and is left out when it cannot; with no card it is drawn as before.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { clearOf, RaidBanner, type BannerScene } from '@ui/graphical/banner';
import { raidersShown } from '@ui/raid-lines';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { registry } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);

function overlaps(a: Rect, b: Rect): boolean {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

describe('T-1109 a tag clear of the cards', () => {
  it('clearOf: a tag under a card moves to the row under it, and under the next it meets; none past the feet', () => {
    const tag = { col: 10, row: 3, cols: 12, rows: 1 };
    expect(clearOf(tag, [], 20)).toEqual(tag);
    const card = { col: 1, row: 2, cols: 30, rows: 2 };
    expect(clearOf(tag, [card], 20)).toEqual({ ...tag, row: 4 });
    // Cards a row apart: the tag lands in the row between them only if it is free; here the second card starts there.
    const next = { col: 1, row: 4, cols: 30, rows: 3 };
    expect(clearOf(tag, [card, next], 20)).toEqual({ ...tag, row: 7 });
    // The raider's feet are at row 4: no free row above them.
    expect(clearOf(tag, [card], 4)).toBeNull();
    // A card beside the tag, not over it, leaves it.
    expect(clearOf(tag, [{ col: 30, row: 3, cols: 5, rows: 1 }], 20)).toEqual(tag);
  });

  it('the banner draws a tag that would lie under a card below the card, and where it was with no card', async () => {
    const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1109-tags', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
    game.changeSettings({ hints: false });
    game.startDisplay('graphics');
    await game.start({ embark: 'default' });
    game.host.step(20);
    const world = game.host.world;
    const rng = world.rngFor('18');
    const { pendingSpawns } = arriveParty(world as never, registry, rng, 'raid', 'gloam', 1, 'e', world.readers.calendar.tick, 0, 1, false);
    for (const p of pendingSpawns) spawnHostileMember(world as never, registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
    game.host.step(1);
    game.render();
    const scene = (game.fortress as unknown as { bannerScene(): BannerScene }).bannerScene();
    // The fortress hands the banner the feed's cards.
    expect(scene.cards).toBeDefined();
    const raider = raidersShown(game.host.readers)[0] as EntityId;
    const p = game.host.readers.entities.get(raider, C.Position);
    if (p === undefined) throw new Error('no raider');
    const map = game.compositor.layout.map;
    // The raider's feet a third of the way down the map, at its middle: its tag a few rows above them.
    const feet = { x: (map.col + Math.floor(map.cols / 2)) * CELL, y: (map.row + 14) * CELL };
    const view = { screenOf: (t: { z: number }) => (t.z === p.z ? feet : { x: feet.x, y: feet.y - 2 * CELL }) } as unknown as BannerScene['view'];
    const tags = (cards: readonly Rect[]): UiMark[] => {
      const s = game.uiSurface as Surface;
      const from = s.marks.length;
      new RaidBanner().draw(s, map, { ...scene, view, cellPx: CELL, z: p.z, avoid: [], cards: () => cards });
      return s.marks.slice(from).filter((m) => m.kind === 'card' && m.tone === 'danger' && m.rect.rows === 1);
    };
    // Every raider's feet are put at the same place, so their tags lie alike.
    const free = tags([]);
    expect(free.length).toBeGreaterThan(0);
    const at = free[0]?.rect as Rect;
    // A card over the tags' place: each tag is drawn under the card, clear of it, and above the feet;
    // the first on the row under the card, the others of a crowd stacked below it (T-1112).
    const card = { col: map.col + 1, row: at.row - 1, cols: map.cols - 2, rows: 3 };
    const moved = tags([card]);
    expect(moved).toHaveLength(free.length);
    expect(moved.some((m) => m.rect.row === card.row + card.rows)).toBe(true);
    for (const m of moved) {
      expect(overlaps(m.rect, card)).toBe(false);
      expect(m.rect.row).toBeGreaterThanOrEqual(card.row + card.rows);
      expect(m.rect.row * CELL).toBeLessThan(feet.y);
    }
    // A card that reaches the feet: no room above them, so no tag.
    expect(tags([{ ...card, rows: Math.ceil(feet.y / CELL) - card.row }])).toEqual([]);
  }, 60000);
});
