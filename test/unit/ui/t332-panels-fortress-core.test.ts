/**
 * T-332: what the Build, Zones, Stocks, Units, Jobs and Labors panels say for a fixed state.
 *
 * These panels were once compared with a stored cell buffer (T-M2-09). Each assertion below names
 * what a row means instead. The state: the `flat-test` fortress of seed `m2-panels` with the
 * Balanced embark, one stockpile with the Food preset and a dig designation, after two ticks.
 * Each panel draws into its own 36×40 surface through the fortress screen's panel context.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { loadContent } from '@content/loader';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { Game } from '@app/game';
import { drawBuildPanel } from '@ui/panels/build';
import { drawJobsPanel } from '@ui/panels/jobs';
import { drawLaborsPanel } from '@ui/panels/labors';
import { drawStocksPanel } from '@ui/panels/stocks';
import { drawUnitsPanel } from '@ui/panels/units';
import { drawZonesPanel } from '@ui/panels/zones';
import type { Surface } from '@ui/surface';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { surface } from './ui-fixture';

type PanelName = 'build' | 'zones' | 'stocks' | 'units' | 'jobs' | 'labors';

let game: Game;

async function fixedGame(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 'm2-panels', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  const map = g.host.readers.map;
  const z = g.ui.z;
  const tiles: number[] = [];
  for (let y = 30; y < 34; y += 1) for (let x = 40; x < 45; x += 1) tiles.push(map.index(x, y, z));
  g.host.submit({ type: 'CreateZone', zoneType: 'stockpile', tiles });
  const wall = map.index(60, 30, z);
  g.host.headless.world.services.terrain.setKind(wall, TileKind.Wall, 1);
  g.host.submit({ type: 'Designate', tiles: [wall], kind: 'dig', priority: 3 });
  g.host.step(1);
  const zoneId = g.host.readers.of<BuildingsReader>('14').zoneAt(tiles[0] as number);
  g.host.submit({ type: 'SetStockpileFilter', zoneId, filter: 'food' });
  g.host.step(1);
  g.fortress.zones.selected = zoneId;
  g.fortress.build.choose('w');
  return g;
}

function render(name: PanelName, height = 40): string[] {
  const s: Surface = surface(36, height);
  const rect = { col: 0, row: 0, cols: 36, rows: height };
  const f = game.fortress;
  const ctx = f.ctx;
  if (name === 'build') drawBuildPanel(s, rect, f.build, ctx);
  else if (name === 'zones') drawZonesPanel(s, rect, f.zones, ctx);
  else if (name === 'stocks') drawStocksPanel(s, rect, f.stocks, ctx);
  else if (name === 'units') drawUnitsPanel(s, rect, f.units, ctx);
  else if (name === 'jobs') drawJobsPanel(s, rect, f.jobs, ctx);
  else drawLaborsPanel(s, rect, f.labors, ctx);
  return s.lines().map((line) => line.trimEnd().replace(/^ /, ''));
}

describe('T-332 panels: Build, Zones, Stocks, Units, Jobs and Labors', () => {
  beforeAll(async () => {
    game = await fixedGame();
  });

  it('Build offers the category keys, lists the chosen category with its cost and stock, and names the keys that place', () => {
    // Tall enough for every workshop row: a building with an input not in stock wraps "(no stone)" under it.
    const rows = render('build', 50);
    // Each caption is whole: the first column is as wide as its longest caption (T-703).
    expect(rows[0]).toMatch(/^\[c\] Constructions +\[f\] Furniture$/);
    expect(rows[1]).toMatch(/^\[w\] Workshops +\[m\] Mechanisms/);
    expect(rows[2]).toMatch(/^\[t\] Traps +\[s\] Special/);
    expect(rows[3]).toMatch(/^─+ Workshops ─+$/);
    // The workshops A to Z by name, the later ones among the others (T-1429).
    // A row whose inputs do not fit beside its name wraps them under it, indented (T-703): an entry is its rows joined.
    const listed: string[] = [];
    for (const row of rows.slice(4, 46)) {
      if (row.startsWith('  ')) listed[listed.length - 1] += ` ${row.trim()}`;
      else if (row !== '') listed.push(row);
    }
    expect(listed.length).toBeGreaterThanOrEqual(21);
    for (const row of listed) expect(row).toMatch(/\((\d+|no [a-z ]+)\)$/);
    const names = listed.map((row) => row.replace(/ {2,}.*$/, '').replace(/ 1 .*$/, ''));
    expect(names[0]).toMatch(/^Bowyer's workshop/);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    expect(names.findIndex((n) => n.startsWith('Kiln'))).toBe(names.findIndex((n) => n.startsWith('Jeweler')) + 2);
    // The figure in brackets is how many of the building the stock allows, every input and every alternative
    // counted (T-717): five logs make two carpenter's workshops; an input with none in stock is named.
    expect(listed.find((row) => row.startsWith('Carpenter'))).toBe("Carpenter's workshop   2 logs (2)");
    expect(listed.find((row) => row.startsWith('Smelter'))).toMatch(/^Smelter +3 stone or block \((\d+|no stone or block)\)$/);
    expect(rows[46]).toMatch(/^Material: \[x\] any \(\d+\)$/);
    // The bowyer may be built of blocks (T-549): the line says how it is built, where `[r] rotate` was.
    expect(rows[47]).toBe('Of logs: 2 logs, 200 ticks');
    expect(rows.slice(48).join(' ')).toMatch(/Click the building to place,\s+or ↑↓ and Enter\./);
  });

  it('Zones names the selected stockpile, its preset, one ticked category and the keys that change it', () => {
    const rows = render('zones');
    expect(rows[0]).toBe('[y] zones menu');
    expect(rows[1]).toMatch(/^─+ Stockpile #\d+ · 20 tiles ─+$/);
    expect(rows[2]).toBe('[p] Preset [Food ▼]');
    expect(rows[3]).toBe('[g] tree [q] settings');
    expect(rows[4]).toBe('[v] materials');
    expect(rows[5]).toMatch(/^► Food +\[■\]$/);
    const ticked = rows.slice(5, 22).filter((row) => row.includes('[■]'));
    expect(ticked).toHaveLength(1);
    expect(rows[6]).toMatch(/^► Drink +\[ \]$/);
    expect(rows[7]).toMatch(/^ {2}Seed +\[ \]$/);
    // The tree gives a row to the cellar line (13 § Aging in a cellar), and one to the artifacts line.
    // A Food stockpile may have a barrel a tile by default (13 § Stockpiles, Barrels by default), and the lines under
    // the counts say what they are (T-1830).
    expect(rows[23]).toMatch(/^Most barrels {3}\[-\] +20 \[\+\]$/);
    expect(rows[24]).toMatch(/^Most bags {6}\[-\] +0 \[\+\]$/);
    expect(rows[25]).toMatch(/^Most bins {6}\[-\] +0 \[\+\]$/);
    expect(rows.slice(26, 28).join(' ')).toBe('Keeps one empty, fetches more as goods fill them, up to this.');
    expect(rows[28]).toMatch(/^Priority +\[-\] +5 \[\+\]$/);
    expect(rows[29]).toMatch(/^Min quality +\[-\] +0 \[\+\]$/);
    expect(rows[30]).toMatch(/^Max quality +\[-\] +5 \[\+\]$/);
    expect(rows[31]).toBe('Materials [any]  Quality 0-5');
    expect(rows[32]).toBe('Priority 5');
    expect(rows[33]).toBe('Links: none');
    expect(rows[34]).toBe('[i] link [x] unlink');
    expect(rows[35]).toBe('[c] Cellar: off');
    expect(rows[36]).toBe('[t] Artifacts: any');
    // The embark's empty barrel is on its way first, and the wagon's food waits for it: one slot reserved.
    expect(rows[37]).toBe('Usage 1/20 tiles');
    expect(rows[38]).toBe('↑↓ select  ←→ open  Space toggle');
    expect(rows[39]).toBe('[Del] remove zone  [e] resize');
  });

  it('Stocks lists the categories with held and wanted counts, and shows the wealth and the item keys', () => {
    const rows = render('stocks');
    expect(rows[0]).toMatch(/^\/filter: \[ _+ \]$/);
    for (const category of ['food', 'drink', 'seed', 'wood', 'bar', 'furniture', 'container', 'weapon', 'ammo', 'clothing', 'tool', 'textile', 'medical']) {
      expect(rows.some((row) => new RegExp(`^[► ] ${category} +\\d+ +\\d+ ☼$`).test(row)), category).toBe(true);
    }
    // The figures take the cells the longest of them needs (T-703, play-test 76).
    expect(rows.find((row) => row.includes(' food '))).toBe('► food                    90 180 ☼');
    // Every category with stock inside can be opened: ammunition files under `ammo` itself (T-774).
    expect(rows.find((row) => row.includes(' ammo '))).toMatch(/^► ammo/);
    expect(rows.find((row) => row.includes(' food '))).toMatch(/^► food/);
    expect(rows[37]).toBe('Wealth 1,716 ☼   (buildings 2 ☼)');
    expect(rows[38]).toBe('[f] forbid  [S-d] dump');
    expect(rows[39]).toBe('[S-m] melt  [t] to depot');
  });

  it('Units lists every dwarf with what each does, marks the cursor, and names the roster keys', () => {
    const rows = render('units');
    const dwarves = game.host.readers.of<{ list(): number[] }>('10').list();
    // T-678: the tab row first.
    expect(rows[0]).toMatch(/^\[1\] Dwarves \(\d+\) {2}\[2\] All \(\d+\)$/);
    expect(rows[1]).toBe('/filter:');
    expect(rows[2]).toMatch(/^Name +Act\.$/);
    const listed = rows.slice(3, 33).filter((row) => row !== '');
    expect(listed).toHaveLength(dwarves.length);
    // The name column is as wide as the longest name needs: whole names, the Thane's with `♦`, the glyphs in one column.
    expect(listed[0]).toMatch(/^► ?\S+ \S+(?: ♦)? +☺ Dig$/);
    for (const row of listed.slice(1)) expect(row).toMatch(/^ \S+ \S+(?: ♦)? +☺ Idle$/);
    expect(listed.filter((row) => row.includes('♦'))).toHaveLength(1);
    expect(new Set(listed.map((row) => row.indexOf('☺'))).size).toBe(1);
    expect(rows[33]).toMatch(/^─+$/);
    expect(rows[34]).toBe('[Enter] inspect  [l] labors');
    // T-424: `c` is the Civilizations letter; the centre accelerator takes Shift.
    expect(rows[35]).toBe('[c] center  [i] idle');
    expect(rows[36]).toMatch(/^\[Space\] mark {2}\[\*\] all {2}0 marked$/);
    expect(rows[37]).toBe('[t] title  [n] rename');
    expect(rows[38]).toBe('[m] squad  [w] hurt');
    expect(rows[39]).toMatch(/^sleep \d+h {2}\[\[\] earlier {2}\[\]\] later$/);
  });

  it('Jobs counts open, claimed and blocked jobs, and lists the dig order with its priority and who has it', () => {
    const rows = render('jobs');
    // The haul of the embark's empty barrel to the Food stockpile, which wants a barrel a tile, and the dig order;
    // the wagon's food waits for the barrel.
    expect(rows[0]).toBe('1 open · 1 claimed · 0 blocked');
    // What the hall is doing, after the counts.
    expect(rows[1]).toBe('Dwarves: 1 at work, 6 idle');
    expect(rows[2]).toMatch(/^\/filter: \[ _+ \]$/);
    expect(rows[3]).toBe('[l] labor: all');
    expect(rows[4]).toBe('[s] state: all');
    expect(rows[5]).toMatch(/^Pri Job +Who \/ reason$/);
    expect(rows[6]).toMatch(/^ 3 {2}Dig \(60,30,z32\) \S+ \S+$/);
    expect(rows[7]).toMatch(/^ 5 {2}Haul barrel +-$/);
    expect(rows[33]).toBe('[Enter] center  [x] cancel');
    expect(rows[34]).toBe('[p] sooner  [S-p] later (1 first)');
    expect(rows[35]).toBe('[o] standing orders');
    expect(rows.slice(36).join(' ')).toMatch(/Labor priorities \(1-9\).*All labors at priority 5: change\s+them in the labor manager \(\[Esc\]\s+\[l\],\s+Enter\)\./);
  });

  it('Labors shows a column of labors and a row of marks for every dwarf, with the toggle keys', () => {
    const rows = render('labors');
    const dwarves = game.host.readers.of<{ list(): number[] }>('10').list();
    expect(rows[0]).toMatch(/^ +AnC AnT Bre But Car/);
    const listed = rows.slice(1, 36).filter((row) => row !== '');
    expect(listed).toHaveLength(dwarves.length);
    for (const row of listed) expect(row).toMatch(/^\S+ \S\. +■ +■ +■ +■ +■/);
    expect(rows[37]).toMatch(/click to toggle · shift-click:/);
    expect(rows[38]).toMatch(/whole column · \[a\] all on\/off/);
    expect(rows[39]).toBe('[Enter] labor manager: all labors');
  });

  it('shows the documented rows', () => {
    expect(render('build').join('\n')).toContain("[w] Workshops");
    expect(render('zones').join('\n')).toContain('Preset [Food');
    expect(render('units')[2]).toMatch(/Name +Act./);
    expect(render('jobs')[0]).toMatch(/open · \d+ claimed/);
  });
});
