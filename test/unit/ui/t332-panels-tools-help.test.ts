/**
 * T-332: what the Designate tool, the Overlays menu, the Help panel's two tabs, the Debug panel,
 * the Calendar panel and the fortress screen's bottom rows say. They were stored cell buffers
 * (T-M8-04); each assertion now names what a row means. The fortress: seed `m8-panels` with the
 * default embark, as it opens.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { drawCalendarPanel } from '@ui/panels/calendar';
import { type DebugHost, drawDebugPanel } from '@ui/panels/debug';
import { drawDesignatePanel } from '@ui/panels/designate';
import { drawHelpPanel, helpLines, helpMouseRows } from '@ui/panels/help';
import { drawOverlaysPanel } from '@ui/panels/overlays';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { strings, surface } from './ui-fixture';

let game: Game;

/** Rows of a surface with the one-column margin and trailing blanks taken off. */
function rowsOf(lines: string[]): string[] {
  return lines.map((line) => line.trimEnd().replace(/^ /, ''));
}

describe('T-332 panels: designate, overlays, help, debug, calendar and the bottom rows', () => {
  beforeAll(async () => {
    game = new Game({
      canvas: new MockCanvas(),
      seed: 'm8-panels',
      registry: loadContent(),
      createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1,
      width: 1280,
      height: 800,
    });
    await game.start({ embark: 'default' });
  });

  it('Designate offers the thirteen designations with whole captions, a priority control, undo, and tells how to mark an area', () => {
    const s = surface(36, 32);
    game.fortress.tool.choose('d');
    drawDesignatePanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, game.fortress.tool, strings);
    const rows = rowsOf(s.lines());
    // T-280: no caption is cut at 36 columns. T-589: one Stairs tool in place of the four stair tools.
    expect(rows.slice(0, 7)).toEqual([
      '[d] Dig          [c] Channel',
      '[w] Stairs       [r] Ramp',
      '[s] Smooth       [e] Engrave',
      '[x] Remove       [t] Chop trees',
      '[g] Gather       [h] Harvest',
      // T-559: cutting ice and setting a fire.
      '[f] Traffic      [q] Cut ice',
      '[S-b] Set a fire [S-k] Blast',
    ]);
    for (const row of rows) expect(row).not.toContain('»');
    expect(rows[7]).toBe('Priority [-] 5 [+]   (1 first)');
    expect(rows[8]).toBe('[Ctrl+Z] undo  [Del] clear');
    expect(rows[9]).toBe('[p] last box to priority 5');
    expect(rows[10]).toBe('Click 2 corners; [<] [>] levels.');
  });

  it('Overlays lists the map layers with a tick for the two that are on, and the debug layers apart', () => {
    const s = surface(36, 32);
    drawOverlaysPanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, game.fortress.overlayMenu, game.ui.overlays, strings);
    const rows = rowsOf(s.lines());
    expect(rows.slice(0, 9)).toEqual([
      '[■] designations', '[ ] priority digits', '[■] zones', '[ ] fluid levels',
      '[ ] temperature', '[ ] jobs', '[ ] squad stations', '[ ] stockpile usage', '[ ] light',
    ]);
    expect(rows[9]).toBe('Debug:');
    expect(rows.slice(10, 13)).toEqual(['[ ] connectivity', '[ ] paths', '[ ] chunks']);
  });

  it('Help starts on the key list: it says what S- means, names each fortress panel with its key, then the global keys, wrapping what does not fit', () => {
    const s = surface(40, 31);
    game.fortress.help.tab = 0;
    // The mouse's rows stand first.
    game.fortress.help.scroll = helpLines(helpMouseRows(strings, false), 38, strings).length;
    drawHelpPanel(s, { col: 0, row: 0, cols: 40, rows: 31 }, game.fortress.help);
    const rows = rowsOf(s.lines());
    expect(rows[0]).toBe('[1] Keys   [2] Legend');
    expect(rows[1]).toBe('[3] Start   [4] Later');
    expect(rows[2]).toBe('S- is Shift');
    expect(rows[3]).toBe('Fortress panels');
    const panels: Record<string, string> = {
      d: 'Designate', b: 'Build', z: 'Zones', u: 'Units', l: 'Labors', j: 'Jobs', o: 'Orders', s: 'Stocks', m: 'Military',
      n: 'Animals', t: 'Threats', r: 'Our raids', c: 'Civilizations', p: 'Population', e: 'Mood', a: 'Log', k: 'Look', f: 'Overlays', y: 'Calendar',
    };
    for (const [key, name] of Object.entries(panels)) expect(rows, `${key} ${name}`).toContain(`${key}  ${name} panel`);
    expect(rows[23]).toBe('Global');
    // A row that does not fit wraps with a hanging indent under its description.
    expect(rows[24]).toBe('Esc  cancel tool → close panel → game');
    expect(rows[25]).toBe('     menu');
    expect(rows[26]).toBe('Space  pause / resume');
    expect(rows[27]).toBe('+ =  speed up (1x → 2x → 4x)');
    expect(rows[28]).toBe('-  speed down');
    expect(rows[29]).toBe('F5  quick save');
    // The page mark has the last row to itself; `F9` is the second page's first line.
    expect(rows[30]).toMatch(/^ *◄ page \d+\/\d+ ►$/);
  });

  it('PageDown moves a page less one line and the page mark follows', () => {
    const s = surface(40, 31);
    const help = game.fortress.help;
    help.tab = 0;
    help.scroll = 0;
    drawHelpPanel(s, { col: 0, row: 0, cols: 40, rows: 31 }, help);
    expect(rowsOf(s.lines())[2]).toBe('Mouse');
    help.page(1);
    expect(help.scroll).toBe(27);
    drawHelpPanel(s, { col: 0, row: 0, cols: 40, rows: 31 }, help);
    expect(rowsOf(s.lines())[30]).toMatch(/page 2\/\d+ ►$/);
    // The mouse's rows done, the keys follow on the second page.
    expect(rowsOf(s.lines())).toContain('S- is Shift');
    help.page(-1);
    expect(help.scroll).toBe(0);
  });

  it('Help on the Legend tab explains the terrain, fluid and creature glyphs, each as the glyph and what it stands for', () => {
    const s = surface(40, 31);
    game.fortress.help.tab = 1;
    game.fortress.help.scroll = 0;
    // T-1729: "Colours and marks" stands on top; the terrain comes after it.
    const all = surface(40, 400);
    drawHelpPanel(all, { col: 0, row: 0, cols: 40, rows: 400 }, game.fortress.help);
    expect(rowsOf(all.lines())[2]).toBe('Colors and marks');
    const terrain = rowsOf(all.lines()).indexOf('Terrain') - 2;
    game.fortress.help.scroll = terrain;
    drawHelpPanel(s, { col: 0, row: 0, cols: 40, rows: 31 }, game.fortress.help);
    const rows = rowsOf(s.lines());
    expect(rows[0]).toBe('[1] Keys   [2] Legend');
    expect(rows[1]).toBe('[3] Start   [4] Later');
    expect(rows[2]).toBe('Terrain');
    expect(rows).toContain('▒  rough wall');
    expect(rows).toContain('█  smoothed or block wall');
    expect(rows).toContain('▲  ramp');
    expect(rows).toContain('∩  barrow stone, on a Hillfolk grave');
    expect(rows).toContain('<  stairs up');
    expect(rows).toContain('>  stairs down');
    expect(rows).toContain('♣  tree: maple, oak, willow, ironwood');
    // T-1666: the lanternwood wraps the row of the pointed trees to a second line.
    expect(rows[25]).toBe('Fluids');
    expect(rows).toContain('~  water, levels 1-2');
    expect(rows).toContain('≈  water, levels 3-7');
    expect(rows[30]).toMatch(/^ *◄ page \d+\/\d+ ►$/);
    game.fortress.help.scroll = terrain + 28;
    drawHelpPanel(s, { col: 0, row: 0, cols: 40, rows: 31 }, game.fortress.help);
    const next = rowsOf(s.lines());
    // The last two rows of the fluids run over onto the second page.
    expect(next[2]).toBe('▒  ice');
    expect(next[3]).toBe('^  fire');
    expect(next).toContain('Creatures');
    expect(next).toContain('b  badger');
    expect(next).toContain('B  bear');
  });

  it('Help on the Start tab gives the nine steps of a first season, wrapped whole', () => {
    const s = surface(40, 40);
    game.fortress.help.tab = 2;
    game.fortress.help.scroll = 0;
    drawHelpPanel(s, { col: 0, row: 0, cols: 40, rows: 40 }, game.fortress.help);
    const rows = rowsOf(s.lines());
    expect(rows[2]).toBe('1. Dig in: [d], drag over a rock face.');
    expect(rows[3]).toBe('   Dwarves dig from the side.');
    const text = rows.join(' ').replace(/\s+/g, ' ');
    expect(text).toContain("4. Workshops: [b] Workshops, then orders with [o]. A carpenter's and a mason's workshop first. A still brews plants you could eat: farm first.");
    expect(text).toContain('7. Safety: a door on your hall set to Lock on alert, and a squad [m] with iron spears.');
    expect(text).toContain('8. Ore: a stair four levels down in rock, and a narrow tunnel from it to each side. A miner notices iron and copper some ten tiles off, says which way, and marks the spot.');
    expect(text).toContain('9. Space pauses. [?] opens this help.');
    for (const row of rows) expect(row).not.toContain('»');
  });

  it('Debug gives the seed and tick, a timing row for each system, the entity counts, and the debug keys', () => {
    const s = surface(40, 31);
    const debugHost: DebugHost = {
      stats: () => game.host.world.stats(),
      seed: () => game.host.world.seed,
      dumpSave: () => {},
      replaySeasonLog: () => {},
      hashWorld: () => {},
    };
    drawDebugPanel(s, { col: 0, row: 0, cols: 40, rows: 31 }, game.fortress.debugPanel, game.fortress.ctx, debugHost);
    const rows = rowsOf(s.lines());
    expect(rows[0]).toBe(`seed m8-panels  tick ${game.host.readers.calendar.tick}`);
    expect(rows[1]).toMatch(/^last tick \d+\.\d{3} ms$/);
    expect(rows[2]).toMatch(/^─+ Timings ─+$/);
    expect(rows[3]).toMatch(/^System +avg ms +worst ms$/);
    const timings = rows.slice(4, 26);
    expect(timings.length).toBeGreaterThan(15);
    for (const row of timings) expect(row).toMatch(/^\d\d +\d+\.\d{3} +\d+\.\d{3}$/);
    expect(rows[26]).toMatch(/^─+ Counts ─+$/);
    expect(rows[27]).toMatch(/^creature \d+$/);
    // With 25's and 27's rows the timings take two rows more, so the item count scrolls below the buttons.
    expect(rows.slice(28)).toEqual(['[d] dump save', '[r] replay season log', '[h] hash world']);
  });

  it('Calendar gives the season and year, the day and hour, the hours of daylight, and the weather with the temperature', () => {
    const s = surface(36, 24);
    drawCalendarPanel(s, { col: 0, row: 0, cols: 36, rows: 24 }, game.fortress.ctx);
    const rows = rowsOf(s.lines());
    expect(rows[0]).toBe('Spring, Year 1');
    expect(rows[1]).toBe('Day 1, hour 8');
    expect(rows[2]).toBe('Daylight 6-19');
    expect(rows[3]).toMatch(/^clear, 0 h left · -?\d+°C$/);
  });

  it('the rows under the map hold the hint, the status with date, weather, population, mood and depth, and the tool in use', () => {
    game.fortress.tool.choose('d');
    game.ui.panel = null;
    game.ui.sidebar = false;
    game.render();
    const s = game.uiSurface;
    if (!s) throw new Error('game surface missing after render');
    const rows = s.lines();
    const dwarves = game.host.readers.of<{ list(): number[] }>('10').list().length;
    expect(rows).toHaveLength(50);
    // The map fills the screen above the log, and no panel is open beside it; its top row is the
    // stock bar (T-1193), the Stocks key at its right end.
    // T-436: its bare outdoor floor draws `.`, pebbles `·` and stones `∙`.
    expect(rows[0]).toMatch(/^ Food \d+ {2}Drink \d+ .*\[s\] $/);
    expect(rows[1]).toMatch(/^[.·∙]{80}$/);
    // The hint does not fit one line, so it takes two of the strip's lines and none of it is cut.
    expect(rows[45]).toMatch(/^ ☼ Designate a place to dig with \[d\]\. Dwarves dig into rock faces from the {2}/);
    expect(rows[46]?.trim()).toBe('side.');
    expect(rows[47]).toMatch(new RegExp(`^ Day 1 of Spring, Year 1 ☼ clear -?\\d+°C ☺ ${dwarves} ♥ Fine z 32 ║ paused +\\[Esc\\] {2}\\[\\?\\] help *$`));
    expect(rows[48]?.trim()).toBe('Dig · priority 5 (normal) · [Esc] cancel');
    // The hover line under it names the tile at the dig tool's cursor.
    expect(rows[49]?.trim()).toBe(game.fortress.hoverLine());
    expect(rows[49]?.trim()).not.toBe('');
  });
});
