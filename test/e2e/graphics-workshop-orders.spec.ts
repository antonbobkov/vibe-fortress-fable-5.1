/**
 * T-1169 `graphics-workshop-orders` (`panels.md` §§ Add order, Workshop, Orders): in graphics mode a
 * click on a carpenter's workshop with three orders opens its panel; `n`, `↓`, `Enter` adds an order
 * and the sidebar stays on the Workshop panel, its Orders rows reading "+2 more" and then the newest
 * orders; `o` there opens its orders, each a card one row tall (T-1255). Keyboard and mouse only; the
 * workshop and its first orders are set up through the hook.
 */

import { expect, test, type Page } from '@playwright/test';
import { call, openFortress, pagePxOf, shot, type Tile, watchErrors } from './graphics-helpers';

const text = (page: Page): Promise<string> => call<string>(page, 'return h.text().join("\\n");');
const panel = (page: Page): Promise<string | null> => call<string | null>(page, 'return h.readers.ui.panel;');

test('T-1169 graphics-workshop-orders', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await openFortress(page, '/?start=flat-test&embark=default&display=graphics');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  const box = await page.locator('canvas#screen').boundingBox();
  if (box === null) throw new Error('no canvas box');
  await page.mouse.click(box.x + 4, box.y + 4);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Home');

  // A finished carpenter's workshop on free floor in the top left quarter of the picture, with three orders.
  const shop = await call<{ id: number; at: Tile }>(page, `
    const v = h.isoView(); const z = v.z; const map = h.readers.map; const b = h.readers.buildings; const world = h.host.world;
    const shown = (x, y) => { const p = h.isoView().screenOf({ x, y, z }); return p !== null && p.x > 24 && p.x < innerWidth * 0.5 && p.y > 24 && p.y < innerHeight * 0.45; };
    const free = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h && b.ghost('lever', map.index(x, y, z), 0).reason === null && b.zoneAt(map.index(x, y, z)) === 0 && shown(x, y);
    const wagon = b.get(b.wagon()).origin; const wx = wagon % map.w; const wy = Math.floor(wagon / map.w) % map.h;
    const patch = (x, y) => {
      for (let a = -2; a <= 2; a += 1) for (let c = -2; c <= 2; c += 1) if (!free(x + c, y + a) || (Math.abs(x + c - wx) < 5 && Math.abs(y + a - wy) < 5)) return false;
      return true;
    };
    for (let r = 0; r < 24; r += 1) for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = v.centre.x + dx; const y = v.centre.y + dy;
      if (!patch(x, y)) continue;
      const placed = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'carpenter', origin: map.index(x, y, z), orientation: 0, materialChoice: 0 });
      if (!placed.ok) continue;
      const system = world.scheduler.byId('14');
      const id = system.lastPlacedBuilding;
      system.completeNow(id, 1, 0);
      h.step(1);
      for (const recipeId of ['make_chair_wood', 'make_table_wood', 'make_bucket']) {
        const r = world.applyCommand({ type: 'AddWorkOrder', workshopId: id, order: { recipeId, mode: 'once', remaining: 1, threshold: 0, priority: 5, materialFilter: null } });
        if (!r.ok) throw new Error(recipeId + ': ' + r.reason);
      }
      h.step(1);
      const o = b.get(id).origin;
      return { id, at: { x: o % map.w, y: Math.floor(o / map.w) % map.h, z: Math.floor(o / (map.w * map.h)) } };
    }
    throw new Error('no free floor for the workshop');`);

  // A click on it opens its panel.
  const at = await pagePxOf(page, shop.at);
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => panel(page)).toBe('workshop');
  await expect.poll(() => text(page)).toContain('Orders (3)');

  // Add order on the second recipe, and Enter: back to the Workshop panel, the newest orders shown.
  await page.keyboard.press('n');
  await expect.poll(() => text(page)).toContain('Add order');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => text(page)).toContain('Orders (4)');
  expect(await panel(page)).toBe('workshop');
  const added = await call<string>(page, `
    const r = h.readers.of('12'); const orders = r.ordersOf(${shop.id});
    return r.recipe(orders[orders.length - 1].recipe).name;`);
  const rows = (await text(page)).split('\n');
  const head = rows.findIndex((line) => line.includes('Orders (4)'));
  expect(rows[head + 1]).toContain('+2 more');
  expect(rows[head + 2]).toContain('Bucket');
  expect(rows[head + 3]).toContain(added);
  await shot(page, 'graphics-workshop-orders-enter');

  // `o`: its orders, each a card one row tall (T-1255; each row's words short enough to show whole).
  await page.keyboard.press('o');
  await expect.poll(() => panel(page)).toBe('orders');
  const lines = (await text(page)).split('\n');
  const at3 = ['Chair', 'Table', 'Bucket'].map((name) => lines.findIndex((line) => line.includes(`${name} · `)));
  expect(at3.every((r) => r > 0)).toBe(true);
  expect(at3[1]! - at3[0]!).toBe(1);
  expect(at3[2]! - at3[1]!).toBe(1);
  await shot(page, 'graphics-workshop-orders-cards');

  // Esc goes back to the workshop.
  await page.keyboard.press('Escape');
  await expect.poll(() => panel(page)).toBe('workshop');
  expect(errors).toEqual([]);
});
