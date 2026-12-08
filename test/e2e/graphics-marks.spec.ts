/**
 * T-937 `graphics-marks`: the tools' marks on the graphical map (23 § Graphical mode › Cursor and
 * marks). With `?display=graphics`, a level under the surface and the dig tool, a box dragged by the mouse is drawn while the
 * button is held: the pixels of the tiles inside it brighten under the box's `text` fill, and the
 * release designates them. No page error is raised.
 */
import { expect, test, type Page } from '@playwright/test';

interface Tile { x: number; y: number; z: number }

async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

async function screenOf(page: Page, t: Tile): Promise<{ x: number; y: number }> {
  const at = await call<{ x: number; y: number } | null>(page, `return h.isoView().screenOf(${JSON.stringify(t)});`);
  if (at === null) throw new Error(`tile ${JSON.stringify(t)} is not in view`);
  return at;
}

/** The canvas's colour at canvas-local CSS px, as the sum of its channels. */
async function brightness(page: Page, at: { x: number; y: number }): Promise<number> {
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('canvas#screen') as HTMLCanvasElement;
    const r = canvas.width / canvas.getBoundingClientRect().width;
    const d = (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(Math.floor(x * r), Math.floor(y * r), 1, 1).data;
    return (d[0] ?? 0) + (d[1] ?? 0) + (d[2] ?? 0);
  }, at);
}

test('T-937 graphics-marks', async ({ page }) => {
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

  // A level down, into the rock under the surface, as a dig box is made.
  const z0 = await call<number>(page, 'return h.isoView().z;');
  await page.keyboard.press('<');
  await expect.poll(() => call<number>(page, 'return h.isoView().z;')).toBe(z0 - 1);
  await page.keyboard.press('d');
  await expect.poll(() => call<string>(page, 'return h.text().join("\\n");')).toContain('Dig · priority 5');
  const centre = await call<Tile>(page, 'return h.isoView().centre;');
  const a = { x: centre.x - 2, y: centre.y - 2, z: centre.z };
  const b = { x: centre.x + 2, y: centre.y + 2, z: centre.z };
  // The tiles inside the box, away from its corners (the cursor sits on one of them).
  const inside = [
    { x: centre.x, y: centre.y, z: centre.z },
    { x: centre.x - 1, y: centre.y + 1, z: centre.z },
    { x: centre.x + 1, y: centre.y - 1, z: centre.z },
  ];
  const sa = await screenOf(page, a);
  const sb = await screenOf(page, b);
  await page.mouse.move(box.x + sa.x, box.y + sa.y);
  const before: number[] = [];
  for (const t of inside) before.push(await brightness(page, await screenOf(page, t)));

  // The button held: the box is drawn over its tiles.
  await page.mouse.down();
  await page.mouse.move(box.x + sb.x, box.y + sb.y, { steps: 6 });
  const during: number[] = [];
  for (const t of inside) during.push(await brightness(page, await screenOf(page, t)));
  for (let k = 0; k < inside.length; k += 1) expect(during[k] as number).toBeGreaterThan((before[k] as number) + 30);
  await page.screenshot({ path: await call<string>(page, "return h.screenshotName('graphics-marks-dragging');") });

  // Released: the tiles under the box are designated.
  await page.mouse.up();
  const marked = await call<number>(page, `
    const map = h.readers.map; let n = 0;
    for (let y = ${a.y}; y <= ${b.y}; y += 1) for (let x = ${a.x}; x <= ${b.x}; x += 1)
      if (map.designationAt(map.index(x, y, ${a.z})) !== 0) n += 1;
    return n;`);
  expect(marked).toBe(25);
  expect(errors).toEqual([]);
});
