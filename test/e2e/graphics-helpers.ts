/**
 * Shared steps of the graphics-mode e2e specs (`testing-strategy.md` § E2E harness; 23 § Graphical
 * mode): the page opened with `?display=graphics`, the graphics camera and its picking read through
 * the hook's `isoView()`, and the canvas's own pixels read back.
 */

import { expect, type Page } from '@playwright/test';

export interface Tile { x: number; y: number; z: number }
export interface IsoState { centre: Tile; z: number; turn: number; zoom: number }

/** The map rect's cells in graphics mode: the compositor leaves them as this glyph (23 › The mode). */
export const GLYPH_MAP_HOLE = 0xffff;

/** Run `body` against `window.__deepholm` (bound as `h`) in the page. */
export async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

/** Collect the page's errors and console errors. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** Open `path` (with its query) and wait for the fortress screen. */
export async function openFortress(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => call<string>(page, 'return h.screen();'), { timeout: 60_000 }).toBe('fortress');
}

export async function isoState(page: Page): Promise<IsoState> {
  return call<IsoState>(page, 'const v = h.isoView(); return { centre: v.centre, z: v.z, turn: v.turn, zoom: v.zoom };');
}

/** A tile's top centre in canvas-local CSS px; throws when it is not in view. */
export async function screenOfTile(page: Page, t: Tile): Promise<{ x: number; y: number }> {
  const at = await call<{ x: number; y: number } | null>(page, `return h.isoView().screenOf(${JSON.stringify(t)});`);
  if (at === null) throw new Error(`tile ${JSON.stringify(t)} is not in view`);
  return at;
}

/** The tile of the view's level under a canvas-local CSS px. */
export async function tileAtPx(page: Page, x: number, y: number): Promise<Tile | null> {
  return call<Tile | null>(page, `return h.isoView().tileAt(${x}, ${y});`);
}

/**
 * A tile's top centre in page px, checked to pick that tile back and to lie on a cell of the map's
 * hole (not under a box drawn over the map: the minimap, the level gauge, a card).
 */
export async function pagePxOf(page: Page, t: Tile): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas#screen').boundingBox();
  if (box === null) throw new Error('no canvas box');
  const at = await screenOfTile(page, t);
  expect(await tileAtPx(page, at.x, at.y)).toEqual(t);
  const onHole = await call<boolean>(page, `
    const a = h.cellCenter(0, 0); const b = h.cellCenter(1, 1); const c = h.cells();
    const col = Math.floor((${at.x} - (a.x - (b.x - a.x) / 2)) / (b.x - a.x));
    const row = Math.floor((${at.y} - (a.y - (b.y - a.y) / 2)) / (b.y - a.y));
    return c.glyph[row * c.cols + col] === ${GLYPH_MAP_HOLE};`);
  expect(onHole, `tile ${JSON.stringify(t)} lies under a box over the map`).toBe(true);
  return { x: box.x + at.x, y: box.y + at.y };
}

/**
 * The map rect's size in cells, read from the holes in graphics mode: it starts at the top left and
 * ends at the furthest hole (boxes drawn over the map, the minimap or a card, are not holes).
 */
export async function mapCells(page: Page): Promise<{ cols: number; rows: number }> {
  return call<{ cols: number; rows: number }>(page, `
    const c = h.cells(); let cols = 0; let rows = 0;
    for (let r = 0; r < c.rows; r += 1) for (let k = 0; k < c.cols; k += 1) {
      if (c.glyph[r * c.cols + k] !== ${GLYPH_MAP_HOLE}) continue;
      cols = Math.max(cols, k + 1);
      rows = Math.max(rows, r + 1);
    }
    return { cols, rows };`);
}

/** The number of distinct colours among a grid of the canvas's pixels inside a CSS px rectangle. */
export async function colourCount(page: Page, rect: { x: number; y: number; w: number; h: number }): Promise<number> {
  return page.evaluate((r) => {
    const canvas = document.querySelector('canvas#screen') as HTMLCanvasElement;
    const k = canvas.width / canvas.getBoundingClientRect().width;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const seen = new Set<number>();
    for (let gy = 0; gy < 24; gy += 1) {
      for (let gx = 0; gx < 24; gx += 1) {
        const d = ctx.getImageData(Math.floor((r.x + (gx + 0.5) * r.w / 24) * k), Math.floor((r.y + (gy + 0.5) * r.h / 24) * k), 1, 1).data;
        seen.add(((d[0] ?? 0) << 16) | ((d[1] ?? 0) << 8) | (d[2] ?? 0));
      }
    }
    return seen.size;
  }, rect);
}

/** Save a screenshot under the hook's name for it. */
export async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: await call<string>(page, `return h.screenshotName(${JSON.stringify(name)});`) });
}
