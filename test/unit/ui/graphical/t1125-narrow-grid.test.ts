/**
 * T-1125: graphics layouts over the large-text grid (52 to 60 columns). Interface size 1.5 on a
 * laptop window draws 52 to 60 columns of 24 px cells; the layouts drawn for 80 columns give way so
 * nothing is lost: status row 1 shortens its words before it cuts the speed (fortress-screen.md §
 * Status row 1), an open panel hides the minimap, the gauge and the camera bar (24 § The minimap and
 * the level gauge), and the Settings hint, the keybinding editor, Load's buttons, New world's seed
 * keys and the labor manager's keys wrap rather than run off the grid. 80 columns are untouched.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { LoadScreen, type SaveListing } from '@ui/screens/load';
import { statusFields, statusRow1, statusShort } from '@ui/status';
import { press, registry, strings } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';
import { tradeSession } from '../../../golden/iso/t966-site';
import { generate } from '@systems/worldgen';
import type { EmbarkScreen } from '@ui/screens/embark';
import type { WorldMapScreen } from '@ui/screens/world_map';

const masks = fontMasks(registry);

/** A fortress in graphics mode at `width` × `height` CSS px, Interface size 1.5. */
async function fortress(width: number, height: number): Promise<Game> {
  const g = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1125', registry, createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.startDisplay('graphics');
  g.changeSettings({ zoom: 1.5 });
  await g.start({ embark: 'default' });
  g.host.step(20);
  g.render();
  return g;
}

/** A game on its main menu in graphics mode at 1.5. */
async function menus(width: number, height: number): Promise<Game> {
  const g = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1125', registry, createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.startDisplay('graphics');
  g.changeSettings({ zoom: 1.5 });
  await g.showMainMenu();
  g.render();
  return g;
}

function statusRow(g: Game): string {
  return g.textRows()[g.compositor.layout.status.row] ?? '';
}

describe('T-1125 status row 1 keeps the speed on a narrow grid', () => {
  it('at 53 × 26 cells (1280 × 640 at 1.5) the row shows the short date, the weather glyph and the speed', async () => {
    const g = await fortress(1280, 640);
    expect([g.viewCols, g.viewRows]).toEqual([53, 26]);
    const row = statusRow(g);
    expect(row).toContain('1 Spr Y1');
    expect(row).not.toContain('Day 1 of Spring');
    expect(row).not.toContain('»');
    // Paused at the start: the speed field's `║` stands before `[Esc]`.
    expect(row).toMatch(/z \d+ +║.*\[Esc\]/);
    g.handleKey(press(' '));
    g.render();
    expect(statusRow(g)).toMatch(/z \d+ +► 1[x×].*\[Esc\]/);
  });

  it('at 52, 56 and 60 columns the speed shows; at 80 the row is as written', async () => {
    for (const width of [1248, 1344, 1440]) {
      const g = await fortress(width, 800);
      const row = statusRow(g);
      expect(row, `${g.viewCols} columns`).toMatch(/║.*\[Esc\]/);
      expect(row).not.toContain('»');
    }
    const wide = await fortress(1920, 1080);
    expect(wide.viewCols).toBe(80);
    expect(statusRow(wide)).toContain('Day 1 of Spring, Year 1');
  });

  it('the words give way in order: the weather, then the date, then the hall spirit', async () => {
    const g = await fortress(1920, 1080);
    const readers = g.host.readers;
    expect(statusShort(readers, strings, 32, 1, false, false, 80)).toBe(0);
    expect(statusShort(readers, strings, 32, 1, false, false, 52)).toBe(2);
    const short = statusFields(readers, strings, 32, 1, false, false, 52);
    expect(short[0]).toBe('1 Spr Y1');
    expect(Array.from(short[1] ?? '')).toHaveLength(1);
    expect(short).toContain('♥ Fine');
    // Narrower still, the spirit's tier word goes too, and the speed still fits.
    const tight = statusFields(readers, strings, 32, 4, false, false, 36);
    expect(tight).toContain('♥');
    expect(tight[tight.length - 1]).toBe('►►► 4×');
    expect(statusRow1(readers, strings, 32, 4, 36, false, false)).not.toContain('»');
  });

  it('the short date says the whole date in its tooltip', async () => {
    const g = await fortress(1280, 640);
    const s = g.uiSurface;
    if (s === null) throw new Error('no frame');
    const row = g.compositor.layout.status.row;
    expect(s.tooltipAt(2, row)?.text).toBe('Day 1 of Spring, Year 1');
  });
});

describe('T-1125 the minimap and the gauge with a panel open on a narrow grid', () => {
  it('with Units open at 53 columns the boxes are not drawn and the map view is all map', async () => {
    const g = await fortress(1280, 640);
    g.handleKey(press('Tab'));
    g.render();
    expect(g.fortress.minimap.layout()).not.toBeNull();
    g.handleKey(press('u'));
    g.render();
    const map = g.compositor.layout.map;
    expect(map.cols).toBeLessThan(20);
    expect(g.fortress.minimap.layout()).toBeNull();
    // Every cell of the map view is a hole the map is painted in: no box stands over it.
    const s = g.uiSurface;
    if (s === null) throw new Error('no frame');
    const boxes = s.marks.filter((m) => m.kind === 'panel' && m.rect.col + m.rect.cols <= map.col + map.cols && m.rect.row < map.row + map.rows);
    expect(boxes).toEqual([]);
  });

  it('at 80 columns a panel keeps the boxes', async () => {
    const g = await fortress(1920, 1080);
    g.handleKey(press('u'));
    g.render();
    expect(g.fortress.minimap.layout()).not.toBeNull();
  });
});

describe('T-1125 screens over the large-text grid', () => {
  it('the Settings hint wraps whole inside its panel at 53 columns', async () => {
    const g = await menus(1280, 640);
    g.openSettings();
    g.render();
    const text = g.textRows();
    // The rows draw `×` as `x`; the size is 1.5 here, so the hint is the fixed size's.
    const hint = strings.get('ui.settings.interface_size_hint_fixed', { zoom: '1.5×' }).replace(/×/g, 'x');
    const words = text.map((r) => r.trim()).join(' ');
    expect(words).toContain(hint);
    for (const row of text) expect(row.length).toBeLessThanOrEqual(53);
    expect(words).toContain('[d] Reset to defaults');
  });

  it('the keybinding editor keeps its keys whole and wraps its footer at 53 columns', async () => {
    const g = await menus(1280, 640);
    g.openSettings();
    g.render();
    for (let k = 0; k < 10; k += 1) g.handleKey(press('ArrowDown'));
    g.handleKey(press('Enter'));
    g.render();
    const text = g.textRows().join('\n');
    expect(text).toMatch(/pause \/ resume +Space/);
    expect(text).toContain('[Esc] Back');
  });

  it("Load's buttons all show, over two rows", async () => {
    const g = await menus(1280, 640);
    const saves: SaveListing[] = [{ id: 'manual-1', kind: 'manual', fortress: 'Emberhall', tick: 40000, population: 12, wealth: 6200 }];
    const none = (): void => undefined;
    g.pushScreen(new LoadScreen({ saves: () => saves, load: none, remove: none, exportSave: none, importSave: none, back: none }, g.keymap, g.strings));
    g.render();
    const text = g.textRows().join('\n');
    for (const caption of ['[Enter] Load', '[x] Delete', '[e] Export', '[i] Import', '[Esc] Back']) expect(text).toContain(caption);
  });

  it("New world's seed keys show whole beside Generate", async () => {
    const g = await menus(1248, 800);
    g.handleKey(press('n'));
    g.render();
    const text = g.textRows().join('\n');
    expect(text).toContain(strings.get('ui.worldgen.seed_hint'));
    expect(text).not.toContain('»');
  });

  it("the labor manager's keys all show at 53 columns", async () => {
    const g = await fortress(1280, 800);
    g.handleKey(press('l'));
    g.handleKey(press('Enter'));
    g.render();
    expect(g.screen).toBe('labor_manager');
    const text = g.textRows().join('\n');
    for (const caption of ['[a] whole row', '[c] whole column', '[t] templates']) expect(text).toContain(caption);
  });

  it("the trade session's keys wrap onto the row under them at 52 columns", async () => {
    const g = await fortress(1248, 800);
    g.pushScreen(tradeSession(g));
    g.render();
    const text = g.textRows().join('\n');
    for (const caption of ['[Tab] side', '[g] Gift', '[x] Done', '[Esc] Hide']) expect(text).toContain(caption);
  });

  it('the embark screen keeps its tabs, its numbers and its keys at 52 columns', async () => {
    const g = await menus(1248, 800);
    const world = generate('t965-world', 64, g.registry);
    g.openWorldMap(world);
    g.openEmbark(world, (g.topScreen as WorldMapScreen).regionId);
    const screen = g.topScreen as EmbarkScreen;
    g.render();
    let text = g.textRows().join('\n');
    for (const caption of ['[1] Dwarves', '[2] Supplies', '[3] Animals', '[p] Presets', '[n] rename', '[/] find skill', 'Spent', 'Left']) expect(text).toContain(caption);
    // Every attribute keeps its number: two to a row.
    expect(text).toMatch(/Str .*\d+ +Agi .*\d+/);
    screen.setTab(1);
    g.render();
    text = g.textRows().join('\n');
    for (const caption of ['Chosen', '[l] loadouts', '[/] find']) expect(text).toContain(caption);
  });
});
