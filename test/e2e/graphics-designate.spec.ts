/**
 * T-936 `graphics-designate`: the graphical map in play (23 § Graphical mode › Camera, Picking,
 * Keyboard and mouse). With `?display=graphics` the arrows pan, `Ctrl` + wheel zooms at the pointer,
 * the wheel and `<` `>` step the level, `Ctrl+→` turns, a left drag with no tool pans with the ground
 * under the pointer, and a dig box dragged by the mouse on the turned view designates the tiles under
 * the box. The world hash does not move until the designation, and no page error is raised.
 */
import { expect, test, type Page } from '@playwright/test';

interface Tile { x: number; y: number; z: number }
interface IsoState { centre: Tile; z: number; turn: number; zoom: number }

async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

async function state(page: Page): Promise<IsoState> {
  return call<IsoState>(page, 'const v = h.isoView(); return { centre: v.centre, z: v.z, turn: v.turn, zoom: v.zoom };');
}

async function screenOf(page: Page, t: Tile): Promise<{ x: number; y: number }> {
  const at = await call<{ x: number; y: number } | null>(page, `return h.isoView().screenOf(${JSON.stringify(t)});`);
  if (at === null) throw new Error(`tile ${JSON.stringify(t)} is not in view`);
  return at;
}

async function tileAt(page: Page, x: number, y: number): Promise<Tile | null> {
  return call<Tile | null>(page, `return h.isoView().tileAt(${x}, ${y});`);
}

test('T-936 graphics-designate', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/?start=flat-test&display=graphics');
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => call<string>(page, 'return h.screen();')).toBe('fortress');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  const canvas = page.locator('canvas#screen');
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('no canvas box');
  const hash = await call<string>(page, 'return h.hash();');
  const start = await state(page);
  expect(start.turn).toBe(0);

  // Pan: the arrows move the centre one tile along the screen arrow.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const panned = await state(page);
  expect(panned.centre).not.toEqual(start.centre);

  // Zoom at the pointer: Ctrl + wheel, the ground under the pointer stays.
  const px = box.width * 0.4;
  const py = box.height * 0.4;
  const before = await tileAt(page, px, py);
  await page.mouse.move(box.x + px, box.y + py);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, start.zoom >= 4 ? 120 : -120);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await state(page)).zoom).toBe(start.zoom >= 4 ? start.zoom - 1 : start.zoom + 1);
  expect(await tileAt(page, px, py)).toEqual(before);

  // Levels: the wheel down goes up a level, the wheel up down a level, and `<` goes down.
  await page.mouse.wheel(0, 120);
  await expect.poll(async () => (await state(page)).z).toBe(start.z + 1);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await state(page)).z).toBe(start.z);
  await page.keyboard.press('<');
  await expect.poll(async () => (await state(page)).z).toBe(start.z - 1);

  // Turn: `Ctrl+→` a quarter, keeping the centre.
  const centre = (await state(page)).centre;
  await page.keyboard.press('Control+ArrowRight');
  await expect.poll(async () => (await state(page)).turn).toBe(1);
  expect((await state(page)).centre).toEqual(centre);

  // A left drag with no tool pans: the ground under the pointer follows it.
  const from = { x: box.width * 0.35, y: box.height * 0.5 };
  const grabbed = await tileAt(page, from.x, from.y);
  const fromTile = grabbed as Tile;
  const grabbedAt = await screenOf(page, fromTile);
  await page.mouse.move(box.x + grabbedAt.x, box.y + grabbedAt.y);
  await page.mouse.down();
  await page.mouse.move(box.x + grabbedAt.x + 90, box.y + grabbedAt.y + 40, { steps: 6 });
  await page.mouse.up();
  expect(await call<string | null>(page, 'return h.readers.ui.panel;')).toBeNull();
  expect(await tileAt(page, grabbedAt.x + 90, grabbedAt.y + 40)).toEqual(fromTile);
  expect(await call<string>(page, 'return h.hash();')).toBe(hash);

  // Dig: a box dragged by the mouse on the turned view designates the tiles under it. The pointer
  // goes back over open map first: the drag left it where the minimap stands once the sidebar opens,
  // and the minimap's words would take the tool's line.
  await page.mouse.move(box.x + px, box.y + py);
  await page.keyboard.press('d');
  await expect.poll(() => call<string>(page, 'return h.text().join("\\n");')).toContain('Dig · priority 5');
  const view = await state(page);
  const a = { x: view.centre.x - 2, y: view.centre.y - 1, z: view.z };
  const b = { x: view.centre.x + 1, y: view.centre.y + 2, z: view.z };
  const sa = await screenOf(page, a);
  const sb = await screenOf(page, b);
  expect(await tileAt(page, sa.x, sa.y)).toEqual(a);
  expect(await tileAt(page, sb.x, sb.y)).toEqual(b);
  await page.mouse.move(box.x + sa.x, box.y + sa.y);
  await page.mouse.down();
  await page.mouse.move(box.x + sb.x, box.y + sb.y, { steps: 6 });
  await page.mouse.up();
  const marked = await call<string[]>(page, `
    const map = h.readers.map; const out = [];
    for (let y = ${a.y - 2}; y <= ${b.y + 2}; y += 1) for (let x = ${a.x - 2}; x <= ${b.x + 2}; x += 1)
      if (map.designationAt(map.index(x, y, ${a.z})) !== 0) out.push(x + ',' + y);
    return out;`);
  const want: string[] = [];
  for (let y = a.y; y <= b.y; y += 1) for (let x = a.x; x <= b.x; x += 1) want.push(`${x},${y}`);
  expect(marked).toEqual(want);

  // T-1037: a dig box drawn with the arrows toward the bottom right corner stays clear of the
  // minimap and the level gauge: the view moves before the cursor goes under them.
  const designated = async (): Promise<Set<string>> => new Set(await call<string[]>(page, `
    const map = h.readers.map; const out = []; const z = h.isoView().z;
    for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1)
      if (map.designationAt(map.index(x, y, z)) !== 0) out.push(x + ',' + y);
    return out;`));
  const earlier = await designated();
  for (let k = 0; k < 16; k += 1) await page.keyboard.press('ArrowRight');
  for (let k = 0; k < 6; k += 1) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+ArrowRight');
  for (let k = 0; k < 3; k += 1) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const added = [...(await designated())].filter((t) => !earlier.has(t)).map((t) => t.split(',').map(Number) as [number, number]);
  expect(added.length).toBeGreaterThan(0);
  const boxes = await call<{ x: number; y: number; w: number; h: number } | null>(page, 'return h.isoView().boxes;');
  if (boxes === null) throw new Error('no minimap drawn');
  const xs = added.map(([x]) => x);
  const ys = added.map(([, y]) => y);
  const z = (await state(page)).z;
  // Each corner in view lies outside the boxes (one the view has moved past its top or left edge is out of view, not under them).
  let shown = 0;
  for (const x of [Math.min(...xs), Math.max(...xs)]) {
    for (const y of [Math.min(...ys), Math.max(...ys)]) {
      const at = await call<{ x: number; y: number } | null>(page, `return h.isoView().screenOf(${JSON.stringify({ x, y, z })});`);
      if (at === null) continue;
      shown += 1;
      const under = at.x >= boxes.x && at.x < boxes.x + boxes.w && at.y >= boxes.y && at.y < boxes.y + boxes.h;
      expect(under, `corner ${x},${y} at ${Math.round(at.x)},${Math.round(at.y)}`).toBe(false);
    }
  }
  expect(shown).toBeGreaterThan(0);

  await page.screenshot({ path: await call<string>(page, "return h.screenshotName('graphics-designate');") });
  expect(errors).toEqual([]);
});
