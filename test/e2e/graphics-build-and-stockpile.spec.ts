/**
 * T-967 `graphics-build-and-stockpile`: `build-and-stockpile` in graphics mode (23 § Graphical mode ›
 * Picking, › Keyboard and mouse, › Cursor and marks). On the `flat-test` fortress with the default
 * embark, everything through the keyboard and the mouse on the picture: a stockpile dragged over
 * 3×3 tiles and set to Wood through its preset's dropdown; the carpenter's workshop's ghost refused
 * over the wagon (the reason in the status bar) and placed on free ground by a click; a wall of pine
 * logs placed by a click; the clock stepped until the wall stands. The world is read through the
 * hook, the pixels of each tile from the graphics camera's `screenOf`, checked by `tileAt`.
 */

import { expect, test, type Page } from '@playwright/test';
import { call, openFortress, pagePxOf, shot, type Tile, watchErrors } from './graphics-helpers';

const TILE_WALL = 1;

const text = (page: Page): Promise<string> => call<string>(page, 'return h.text().join("\\n");');

/** Highlight the building by name in the open list: Enter picks the row, Backspace drops it again until the status row names it. */
async function pickRow(page: Page, name: string): Promise<void> {
  for (let k = 0; k < 30; k += 1) {
    await page.keyboard.press('Enter');
    if ((await text(page)).includes(`${name} · `)) return;
    await page.keyboard.press('Backspace');
    await page.keyboard.press('ArrowDown');
  }
  throw new Error(`${name} is not in the list`);
}

interface Sites { pile: Tile; site: Tile; wagon: Tile }

test('T-967 graphics-build-and-stockpile', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await openFortress(page, '/?start=flat-test&embark=default&display=graphics');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  const box = await page.locator('canvas#screen').boundingBox();
  if (box === null) throw new Error('no canvas box');
  await page.mouse.click(box.x + 4, box.y + 4);
  await page.keyboard.press('Escape');
  // The view on the wagon, zoomed out to 1 (`Ctrl+↓`), so the sites below fit in a corner of it.
  await page.keyboard.press('Home');
  for (let k = 0; k < 3; k += 1) await page.keyboard.press('Control+ArrowDown');
  await expect.poll(async () => (await call<{ zoom: number }>(page, 'return h.isoView();')).zoom).toBe(1);

  // Pick, round the view's centre, in the top left quarter of the picture (the sidebar takes the
  // right of the map, the minimap and the level gauge its bottom right): free floor for a 3×3 stockpile, a free
  // 8×5 patch of floor for the workshop and the wall side by side, and the wagon's tile.
  const sites = await call<Sites>(page, `
    const v = h.isoView(); const z = v.z; const map = h.readers.map; const b = h.readers.buildings;
    const shown = (x, y) => { const p = h.isoView().screenOf({ x, y, z }); return p !== null && p.x > 24 && p.x < innerWidth * 0.5 && p.y > 24 && p.y < innerHeight * 0.45; };
    const free = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h && b.ghost('lever', map.index(x, y, z), 0).reason === null && b.zoneAt(map.index(x, y, z)) === 0 && shown(x, y);
    const wagon = b.get(b.wagon()); const wi = wagon.origin;
    const wx = wi % map.w; const wy = Math.floor(wi / map.w) % map.h;
    const near = (x, y) => x >= wx - 2 && x <= wx + 4 && y >= wy - 2 && y <= wy + 4;
    const patch = (x, y, c0, c1, a0, a1) => {
      for (let a = a0; a <= a1; a += 1) for (let c = c0; c <= c1; c += 1) if (!free(x + c, y + a) || near(x + c, y + a)) return false;
      return true;
    };
    let pile = null; let site = null;
    for (let r = 0; r < 24 && (pile === null || site === null); r += 1) {
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = v.centre.x + dx; const y = v.centre.y + dy;
        if (pile === null) {
          if (patch(x, y, 0, 2, 0, 2)) pile = { x, y, z };
        } else if (site === null && (x + 3 < pile.x - 1 || x - 4 > pile.x + 3 || y + 2 < pile.y - 1 || y - 2 > pile.y + 3)) {
          if (patch(x, y, -4, 3, -2, 2)) site = { x, y, z };
        }
      }
    }
    return { pile, site, wagon: { x: wx, y: wy, z: Math.floor(wi / (map.w * map.h)) } };`);
  expect(sites.pile).not.toBeNull();
  expect(sites.site).not.toBeNull();
  expect(sites.wagon.z).toBe((await call<{ z: number }>(page, 'return h.isoView();')).z);
  const { pile, site, wagon } = sites;
  const tick0 = await call<number>(page, 'return h.readers.calendar.tick;');

  // 1. A stockpile dragged over 3×3 tiles of the picture, made while paused.
  await page.keyboard.press('z');
  await page.keyboard.press('Shift+S');
  const a = await pagePxOf(page, pile);
  const b = await pagePxOf(page, { x: pile.x + 2, y: pile.y + 2, z: pile.z });
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await expect.poll(() => text(page)).toContain('Stockpile 3x3 (9 tiles, 9 qualify)');
  await page.mouse.up();
  await expect.poll(() => text(page)).toContain('Stockpile #1 made: 9 tiles.');
  const zone = await call<{ tick: number; id: number }>(page, `const m = h.readers.map; return { tick: h.readers.calendar.tick, id: h.readers.buildings.zoneAt(m.index(${pile.x + 1}, ${pile.y + 1}, ${pile.z})) };`);
  expect(zone.tick).toBe(tick0);
  expect(zone.id).not.toBe(0);
  await shot(page, 'graphics-build-and-stockpile-zone');

  // Its preset set to Wood through the dropdown, by the mouse.
  await expect.poll(() => text(page)).toContain('Preset [');
  const preset = await call<{ x: number; y: number }>(page, `const rows = h.text(); const r = rows.findIndex((l) => l.includes('Preset [')); return h.cellCenter(rows[r].indexOf('Preset [') + 2, r);`);
  await page.mouse.click(box.x + preset.x, box.y + preset.y);
  await expect.poll(() => text(page)).toContain('Everything');
  // The dropdown's Wood, not the stock bar's (row 0, across the whole width over a panel laid over the map, T-1222).
  const wood = await call<{ x: number; y: number }>(page, `const rows = h.text(); const r = rows.findIndex((l, i) => i > 0 && l.includes('Wood') && !l.includes('Preset')); return h.cellCenter(rows[r].indexOf('Wood') + 1, r);`);
  await page.mouse.click(box.x + wood.x, box.y + wood.y);
  await call(page, 'h.step(1);');
  await expect.poll(() => text(page)).toContain('Preset [Wood');
  expect(await call<string[]>(page, `return h.readers.items.stockpile(${zone.id}).filter.categories;`)).toEqual(['wood']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // 2. The carpenter's workshop: its ghost over the wagon refused, the reason in the status bar;
  // over free ground placed by a click.
  await page.keyboard.press('b');
  await page.keyboard.press('w');
  await pickRow(page, "Carpenter's workshop");
  const w = await pagePxOf(page, wagon);
  await page.mouse.move(w.x, w.y);
  await expect.poll(() => text(page)).toContain("Carpenter's workshop · blocked");
  const shop = { x: site.x - 2, y: site.y, z: site.z };
  const s = await pagePxOf(page, shop);
  await page.mouse.move(s.x, s.y);
  await expect.poll(() => text(page)).toContain("Carpenter's workshop · click to place");
  await page.mouse.click(s.x, s.y);
  await expect.poll(() => call<number>(page, `
    const m = h.readers.map; const b = h.readers.buildings;
    return b.byType('carpenter').map((id) => b.get(id)).filter((c) => c && c.origin === m.index(${shop.x - 1}, ${shop.y - 1}, ${shop.z})).length;`)).toBe(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // 3. A wall of pine logs, placed by a click on the picture.
  await page.keyboard.press('b');
  await page.keyboard.press('Shift+C');
  await pickRow(page, 'Wall');
  const wallAt = { x: site.x + 2, y: site.y, z: site.z };
  const p = await pagePxOf(page, wallAt);
  await page.mouse.move(p.x, p.y);
  await expect.poll(() => text(page)).toContain('Wall · click to place');
  for (let k = 0; k < 8; k += 1) {
    if ((await text(page)).includes('Material: [x] pine')) break;
    await page.keyboard.press('x');
  }
  await expect.poll(() => text(page)).toContain('Material: [x] pine');
  const before = await call<number>(page, 'return h.readers.calendar.tick;');
  await page.mouse.click(p.x, p.y);
  const planned = await call<{ tick: number; state: string | undefined }>(page, `
    const m = h.readers.map; const b = h.readers.buildings; const origin = m.index(${wallAt.x}, ${wallAt.y}, ${wallAt.z});
    return { tick: h.readers.calendar.tick, state: b.byType('wall').map((id) => b.get(id)).find((x) => x && x.origin === origin)?.state };`);
  expect(planned).toEqual({ tick: before, state: 'planned' });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // The clock stepped until the wall stands.
  const built = (): Promise<boolean> => call<boolean>(page, `
    const m = h.readers.map; const b = h.readers.buildings; const i = m.index(${wallAt.x}, ${wallAt.y}, ${wallAt.z});
    return b.byType('wall').some((id) => b.get(id)?.state === 'built') && m.kindAt(i) === ${TILE_WALL};`);
  for (let k = 0; k < 60 && !(await built()); k += 1) await call(page, 'h.step(200);');
  expect(await built()).toBe(true);

  await shot(page, 'graphics-build-and-stockpile');
  expect(errors).toEqual([]);
});
