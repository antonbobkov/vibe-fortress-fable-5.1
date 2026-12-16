/**
 * Graphics play-test 5: a box designated while time is paused shows on the graphical map at once
 * (23 § Graphical mode › Performance). A paused command applies at once but its events wait for
 * the next tick, so the map painter marks the tiles it names and the events it queued; before, the
 * cached layers kept the tiles as they were until time ran, and a new player's first dig box (the
 * game starts paused) drew nothing.
 *
 * T-1207: a chop box over the trees south of the view's centre drew no marks either. Its layers
 * were built again, but the frame composer draws a frame again only in the cells that changed,
 * under one clip of several rectangles, and the raster canvas the game is drawn on in Node clipped
 * to the last of them alone; it clips to all of them, as a canvas does.
 *
 * T-1232: a box undone (`Ctrl+Z`) or cleared (`Del`) while paused is gone in the next frame too.
 * (Play-test 13's chop boxes that "were not drawn" were drawn: a queued designation's blink hid
 * them in its odd phase; `t944-overlays.test.ts` pins its outline kept in that phase.)
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave, screenshotKey, type Picture } from '@app/screenshot';
import { RasterCanvas } from '@app/raster-canvas';
import { loadContent } from '@content/loader';
import type { TerrainReader } from '@systems/terrain/reader';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

function region(p: Picture, cellPx: number, map: { col: number; row: number; cols: number; rows: number }): Uint8Array {
  const out: number[] = [];
  for (let y = map.row * cellPx; y < (map.row + map.rows) * cellPx; y += 1) {
    const at = (y * p.width + map.col * cellPx) * 3;
    for (const v of p.rgb.subarray(at, at + map.cols * cellPx * 3)) out.push(v);
  }
  return Uint8Array.from(out);
}

/** How many bytes of two pictures' regions differ (a count, so a failure prints a number, not two arrays of millions). */
function differing(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return Math.max(a.length, b.length);
  let n = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) n += 1;
  return n;
}

/**
 * The map rect drawn before and after a box made with the keys while paused (Enter, a step of 10
 * east and south, Enter) on the Designate panel's Chop trees, and as a fresh map painter draws it.
 * `at` sets the view's centre and the cursor there first; without it they stand where they start.
 * `then` are keys pressed, still paused, once the box is drawn (T-1232: an undo, a clearing box).
 */
async function boxWhilePaused(at?: { x: number; y: number; z: number }, then: readonly string[] = []): Promise<{ before: Uint8Array; shown: Uint8Array; fresh: Uint8Array; added: number }> {
  const { game, cellPx } = await screenOfSave(blob, { registry, font, display: 'graphics' });
  const canvas = game.surface.canvas as RasterCanvas;
  const press = (spec: string): void => {
    const k = screenshotKey(spec);
    game.handleKey({ key: k.key, repeat: false, shift: k.shift, ctrl: k.ctrl, alt: false, meta: false });
  };
  const map = (): Uint8Array => region(canvas.picture(), cellPx, game.compositor.layout.map);
  const count = (): number => game.host.readers.of<TerrainReader>('03').designations().length;
  press('d');
  press('t');
  if (at !== undefined) {
    game.centerOn(at.x, at.y, at.z, true);
    game.ui.cursor = { x: at.x, y: at.y };
  }
  const c = game.mapView.centre();
  renderSettled(game);
  const before = map();
  const designated = count();
  for (const k of ['Enter', 'S-→', 'S-↓', 'Enter']) press(k);
  if (then.length > 0) {
    game.centerOn(c.x, c.y, c.z, true);
    renderSettled(game);
    for (const k of then) press(k);
  }
  expect(game.host.speed()).toBe(0);
  const added = count() - designated;
  game.centerOn(c.x, c.y, c.z, true);
  renderSettled(game);
  const shown = map();
  // A new map painter builds every layer from the readers as they are now.
  game.startDisplay('glyphs');
  game.startDisplay('graphics');
  game.centerOn(c.x, c.y, c.z, true);
  renderSettled(game);
  return { before, shown, fresh: map(), added };
}

describe('graphics play-test 5: designating while paused', () => {
  it('a dig box made with the keys while paused is drawn in the next frame, as a fresh map painter draws it', async () => {
    const { before, shown, fresh, added } = await boxWhilePaused();
    expect(added).toBeGreaterThan(0);
    expect(differing(fresh, before)).toBeGreaterThan(0);
    expect(differing(shown, fresh)).toBe(0);
  }, 120_000);

  it('T-1207: a chop box over trees whose layers are drawn already shows its marks in the next frame', async () => {
    // The box from (40, 25) to (50, 35): 19 trees, in chunks whose layers the composer has drawn and
    // draws again in the many cells their marks reach.
    const { before, shown, fresh, added } = await boxWhilePaused({ x: 40, y: 25, z: 32 });
    expect(added).toBe(19);
    expect(differing(fresh, before)).toBeGreaterThan(0);
    expect(differing(shown, fresh)).toBe(0);
  }, 120_000);

  it('T-1232: the box undone with Ctrl+Z while paused, and one cleared with Del, are gone in the next frame', async () => {
    const undone = await boxWhilePaused({ x: 40, y: 25, z: 32 }, ['C-z']);
    expect(undone.added).toBe(0);
    expect(differing(undone.shown, undone.fresh)).toBe(0);
    // A clearing box (`Del`) over the same tiles, from the corner the chop box ended on.
    const cleared = await boxWhilePaused({ x: 40, y: 25, z: 32 }, ['Delete', 'Enter', 'S-←', 'S-↑', 'Enter']);
    expect(cleared.added).toBe(0);
    expect(differing(cleared.shown, cleared.fresh)).toBe(0);
  }, 240_000);
});

describe('T-1207: the raster canvas clips to every rectangle of its path', () => {
  it('a clip of two rectangles lets a fill and a copy through in both, and nowhere else', () => {
    const src = new RasterCanvas(8, 4);
    const s = src.getContext('2d') as NonNullable<ReturnType<RasterCanvas['getContext']>>;
    s.fillStyle = '#ff0000';
    s.fillRect(0, 0, 8, 4);
    for (const draw of ['fill', 'copy'] as const) {
      const c = new RasterCanvas(8, 4);
      const ctx = c.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 2, 4);
      ctx.rect(6, 0, 2, 4);
      ctx.clip();
      if (draw === 'fill') {
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(0, 0, 8, 4);
      } else ctx.drawImage(src, 0, 0, 8, 4, 0, 0, 8, 4);
      ctx.restore();
      const row = Array.from({ length: 8 }, (_, x) => c.pixel(x, 1) === 0xff0000);
      expect(row, draw).toEqual([true, true, false, false, false, false, true, true]);
      // A clip narrows the one it is set within: only the part of each rectangle inside it.
      ctx.save();
      ctx.beginPath();
      ctx.rect(1, 0, 6, 4);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(0, 0, 2, 4);
      ctx.rect(6, 0, 2, 4);
      ctx.clip();
      ctx.clearRect(0, 0, 8, 4);
      ctx.restore();
      expect(Array.from({ length: 8 }, (_, x) => c.pixel(x, 1) === 0xff0000), draw).toEqual([true, false, false, false, false, false, false, true]);
    }
  });
});
