/**
 * The screens review of 2026-12-26 (`reports/audits/2026-12-26-the-screens-review.md`): each fault the script or the reading found,
 * as a player met it.
 */
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { nullCanvasFactory } from '@app/screenshot';
import { SettingsStore } from '@app/settings-store';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobsSystem } from '@systems/jobs';
import type { TerrainReader, VaultSeen } from '@systems/terrain';
import { drawnMarks } from '@ui/graphical/widgets';
import type { UiMark } from '@ui/ui-marks';
import { inputLack, inputNamed, lackItemName, wrapText } from '@ui/messages';
import { drawBuildingLines } from '@ui/panels/building';
import { drawLookFoot } from '@ui/panels/look-gone';
import { activityLabel } from '@ui/panels/units';
import { hospitalPatientLines } from '@ui/panels/zones';
import { LoadScreen } from '@ui/screens/load';
import { elsewhere, wrapHang } from '@ui/widgets/label';
import { CursorHold } from '@ui/widgets/list';
import { buildTree } from '@ui/widgets/tree';
import { MemoryStorage } from '@platform/storage';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings, surface } from './ui-fixture';

/** A fixture's hall at 1920 x 1080, with every command it is given. */
async function hall(fixture: string, display: 'glyphs' | 'graphics' = 'glyphs'): Promise<{ game: Game; given: Command[] }> {
  const blob = new Uint8Array(readFileSync(resolve(`test/fixtures/${fixture}.deepholm`)));
  const game = new Game({ canvas: nullCanvasFactory(1, 1), seed: 'review', registry, createCanvas: nullCanvasFactory, devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  if (display === 'graphics') game.startDisplay('graphics');
  game.enterLoaded(await game.host.load(blob));
  const given: Command[] = [];
  const submit = game.host.submit.bind(game.host);
  game.host.submit = (command) => { given.push(command); return submit(command); };
  game.render();
  return { game, given };
}

const keys = (game: Game, ...names: string[]): void => {
  for (const name of names) game.handleKey(press(name));
  game.render();
};

describe('a panel hidden with Tab is asleep', () => {
  it('+ is the game\'s speed, not a new squad or the most dwarves wanted', async () => {
    const { game, given } = await hall('played-halls');
    for (const panel of ['m', 'p', 'c']) {
      keys(game, panel, 'Tab');
      expect(game.ui.sidebar, panel).toBe(false);
      keys(game, '+');
      expect(given.map((c) => c.type), panel).toEqual([]);
      expect(game.textRows().join('\n'), panel).toContain('speed on resume');
      keys(game, 'Tab', 'Esc');
      expect(game.ui.panel, panel).toBe(null);
    }
  });

  it('Esc with nothing of it on the map opens the game menu, not a panel nobody sees', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'o', 'Tab', 'Esc');
    expect(game.screen).toBe('game_menu');
    keys(game, 'Esc');
    expect(game.screen).toBe('fortress');
    expect(game.ui.panel).toBe(null);
  });
});

describe('Esc does something the player sees', () => {
  it('a selection left on another level is no step of its own', async () => {
    const { game } = await hall('played-halls');
    const at = { x: 20, y: 20, z: game.ui.z };
    game.fortress.selection = { a: at, b: { x: 22, y: 22, z: at.z } };
    keys(game, 'z');
    game.ui.z = at.z - 2;
    game.render();
    keys(game, 'Esc');
    expect(game.fortress.selection).toBe(null);
    expect(game.ui.panel).toBe(null);
    // One in view is a step.
    keys(game, 'z');
    const mid = game.mapView.centre();
    const by = { x: Math.round(mid.x), y: Math.round(mid.y), z: game.ui.z };
    game.fortress.selection = { a: by, b: { ...by, x: by.x + 2 } };
    keys(game, 'Esc');
    expect(game.fortress.selection).toBe(null);
    expect(game.ui.panel).toBe('zones');
    // One the view was moved away from is none.
    game.fortress.selection = { a: { ...by, x: by.x - 300 }, b: { ...by, x: by.x - 290 } };
    keys(game, 'Esc');
    expect(game.ui.panel).toBe(null);
  });
});

/** The open panel's lines, its edge and blanks left out. */
function side(game: Game): string[] {
  const bar = game.compositor.layout.sidebar;
  return (game.uiSurface?.lines() ?? []).map((l) => Array.from(l).slice((bar?.col ?? 0) + 1).join('').trim());
}

describe('what a panel says is whole, and in words', () => {
  it('a menu path is wrapped as one word, so its key is a key', () => {
    const helps = 'Helps: a coffin [b > Furniture] in a tomb zone [z] for each body';
    expect(wrapHang(helps, 21, 2)).toEqual(['Helps: a coffin', '  [b > Furniture] in', '  a tomb zone [z] for', '  each body']);
    expect(wrapText('Dwarves need drink. Build a still [b > Workshops] and brew.', 40, 3)).toEqual(['Dwarves need drink. Build a still', '[b > Workshops] and brew.']);
    // Nor is one key left alone on a line whose first key was on the line before.
    expect(wrapHang('The beast is gone: [m] [1] lowers the alert.', 23, 0)).toEqual(['The beast is gone:', '[m] [1] lowers the', 'alert.']);
  });

  it('a letter that means another panel says Esc first where the open panel binds it itself', () => {
    expect(elsewhere('Turn it on in Labors [l].', 'los')).toBe('Turn it on in Labors [Esc] [l].');
    expect(elsewhere('order one ([Esc] then [o]) or build [b]', 'o')).toBe('order one ([Esc] then [o]) or build [b]');
    expect(elsewhere('No hospital: [z] [o] makes one.', 'o')).toBe('No hospital: [z] [o] makes one.');
  });

  it('the caps of the keys in a chosen row are drawn over its brass, not under it', () => {
    const cap: UiMark = { kind: 'keycap', rect: { col: 5, row: 3, cols: 3, rows: 1 } };
    const other: UiMark = { kind: 'keycap', rect: { col: 5, row: 9, cols: 3, rows: 1 } };
    const row: UiMark = { kind: 'row', rect: { col: 1, row: 2, cols: 30, rows: 4 }, selected: true, marked: false };
    expect(drawnMarks([other, cap, row])).toEqual([other, row, cap]);
    const before = [row, cap];
    expect(drawnMarks(before)).toBe(before);
  });

  it('a category of goods is named in words', () => {
    expect(buildTree(['stone', 'stone/gem_cut', 'stone/gem_rough', 'furniture/nest_box']).flatMap((n) => [n.name, ...n.children.map((c) => c.name)])).toEqual(['stone', 'cut gem', 'rough gem', 'nest box']);
  });

  it('the hospital says what a patient needs in words', () => {
    const w = new TestWorld({ seed: 'review-patient', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const zone = w.zone('hospital', [w.index(30, 30, 32)]);
    const dwarf = w.spawnDwarf({ at: w.index(30, 30, 32), name: 'Kettil Shalehand' } as never);
    w.game.world.entities.add(dwarf, C.Patient, { hospitalZoneId: zone, bedId: 0, needs: ['set_bone', 'clean_wound'] } as never);
    const ctx = { readers: w.readers, registry: w.game.registry, strings } as never;
    expect(hospitalPatientLines(ctx, { id: zone } as never)).toEqual(['Kettil Shalehand: bone setting, wound cleaning']);
  });

  it('bronze waits for its tin, not for "bar (165)"', () => {
    const w = new TestWorld({ seed: 'review-bronze', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnItem('bar', 'copper', w.index(20, 20, 32), 9);
    w.step(1);
    const recipe = w.game.registry.table<{ id: string; name: string }>('recipes').byId('alloy_bronze') as never;
    const env = { readers: w.readers, registry: w.game.registry, strings };
    const lack = inputLack(env as never, recipe, 'waiting for bar');
    expect(lack === null ? null : lackItemName(env as never, lack)).toBe('tin bar');
    // The log and the workshop's status line name it by the item alone.
    expect(inputNamed(env as never, 'bar', [recipe])).toBe('tin bar');
  });

  it('an opened vault, a caravan that is here and what it brought are read to the end', async () => {
    const { game } = await hall('played-halls');
    const vault: VaultSeen = { tile: 5, kind: 'treasure', opened: true } as VaultSeen;
    const terrain = game.host.readers.of<TerrainReader>('03');
    (terrain as { vaultsFound: () => readonly VaultSeen[] }).vaultsFound = () => [vault];
    keys(game, 't');
    expect(side(game).join(' ')).toMatch(/a treasure vault,\s+opened/);
    const trade = game.host.readers.of<{ activeCaravan(): unknown; lastBrought(civ: string): unknown }>('20');
    const was = trade.activeCaravan();
    trade.activeCaravan = () => ({ ...(was as object ?? {}), civ: 'mountainhome' });
    keys(game, 'Esc', 'c');
    expect(side(game).find((l) => l.includes('Mountainhome rep'))).toMatch(/Mountainhome rep [+-]?\d+ here!$/);
  });

  it('a dwarf that lies unconscious is said to, whole', async () => {
    const { game } = await hall('played-halls');
    const readers = game.host.readers;
    const id = readers.entities.with(C.Creature).find((e) => readers.entities.get(e, C.Creature)?.faction === 'fortress' && readers.entities.has(e, C.Skills)) as EntityId;
    const health = readers.of<{ isConscious(e: EntityId): boolean }>('17');
    health.isConscious = (e) => e !== id;
    keys(game, 'u');
    const label = activityLabel({ readers, registry, strings } as never, id);
    expect(label).toMatch(/^Unconscious/);
    expect(side(game).some((l) => l.includes('Unconscious'))).toBe(true);
  });

  it('a job open for a year or more is told in years: 226 days do not fit beside a scrollbar', async () => {
    const { game } = await hall('played-halls');
    const jobs = [...(game.host.world.scheduler.byId('11') as unknown as JobsSystem).board.jobs.values()].filter((job) => job.state === 'open');
    expect(jobs.length).toBeGreaterThan(0);
    for (const job of jobs) (job as { createdTick: number }).createdTick = game.host.readers.calendar.tick - 226 * TICKS_PER_DAY;
    keys(game, 'j');
    expect(side(game).join('\n')).toContain('open 2 years');
    expect(side(game).join('\n')).not.toMatch(/open 226/);
  });
});

describe('the cursor stays on its row when the list changes under it', () => {
  it('a hold follows a key, lets a moved cursor go, and stays in place when the row is gone', () => {
    const hold = new CursorHold<string>();
    const list = { selected: 1, scroll: 1 };
    hold.follow(list, ['a', 'b', 'c']);
    hold.follow(list, ['x', 'y', 'a', 'b', 'c']);
    expect(list).toEqual({ selected: 3, scroll: 3 });
    list.selected = 4;
    hold.follow(list, ['x', 'y', 'a', 'b', 'c']);
    hold.follow(list, ['c', 'x', 'y', 'a', 'b']);
    expect(list.selected).toBe(0);
    hold.follow(list, ['x', 'y']);
    expect(list.selected).toBe(0);
  });

  it('Units: one shut in comes first in the list, and the cursor stays with whom it was on', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'u', '↓', '↓', '↓');
    const row = (): string => /[A-Z][a-z]+ [A-Z][a-z]+/.exec(side(game).find((l) => l.startsWith('►') && !l.includes('filter')) ?? '')?.[0] ?? '';
    const was = row();
    expect(was).not.toBe('');
    const units = (game.fortress as unknown as { units: { rows(ctx: unknown): EntityId[]; list: { selected: number } } }).units;
    const readers = game.host.readers;
    const at = units.list.selected;
    const last = units.rows({ readers, registry, strings }).at(-1) as EntityId;
    // The last of the list dies: nobody moves. The first: everyone does, and the cursor with them.
    const entities = game.host.world.entities;
    entities.destroy(last);
    game.render();
    expect(row()).toBe(was);
    entities.destroy(units.rows({ readers, registry, strings })[0] as EntityId);
    game.render();
    expect(row()).toBe(was);
    expect(units.list.selected).toBe(at - 1);
  });

  it('Stocks: a kind that is new above the cursor does not put it on another', async () => {
    const { game } = await hall('played-halls');
    keys(game, 's', '↓', '↓', '↓', '↓');
    const stocks = (game.fortress as unknown as { stocks: { selectedNode(ctx: unknown): string | null; tree: { selected: number; expanded: Set<string> }; visibleRows(ctx: unknown): string[] } }).stocks;
    const ctx = { readers: game.host.readers, registry, strings };
    const was = stocks.selectedNode(ctx);
    const first = stocks.visibleRows(ctx)[0] as string;
    if (stocks.tree.expanded.has(first)) stocks.tree.expanded.delete(first);
    else stocks.tree.expanded.add(first);
    game.render();
    expect(stocks.visibleRows(ctx).indexOf(was as string)).not.toBe(4);
    expect(stocks.selectedNode(ctx)).toBe(was);
  });
});

describe('nothing is written past the foot of its place', () => {
  it('Build in graphics: its last line stands over the frame\'s lower edge, not on it', async () => {
    const { game } = await hall('played-halls', 'graphics');
    keys(game, 'b', 'w');
    game.render();
    const bar = game.compositor.layout.sidebar!;
    const lines = side(game);
    expect(lines.slice(bar.row, bar.row + bar.rows).some((l) => l.includes('building to place'))).toBe(true);
    expect(lines[bar.row + bar.rows - 1]).toBe('');
  });

  it('Build keeps the rows for what it says of a magma workshop\'s material', async () => {
    const { game } = await hall('played-halls', 'graphics');
    keys(game, 'b', 'w');
    const tool = (game.fortress as unknown as { build: { rows(ctx: unknown): { id: string }[]; list: { selected: number }; magmaNote(ctx: unknown): { text: string; safe: boolean } | null } }).build;
    tool.magmaNote = () => ({ text: 'not magma-safe: [x] for slate, limestone, granite, basalt, gabbro, obsidian or fire brick', safe: false });
    game.render();
    const bar = game.compositor.layout.sidebar!;
    const lines = side(game);
    expect(lines.join(' ')).toContain('not magma-safe');
    // Its last line stands over the row of the frame's lower edge, and under the panel stands what stood there before.
    expect(lines[bar.row + bar.rows - 2]).not.toBe('');
    expect(lines[bar.row + bar.rows - 1]).toBe('');
    expect(lines.slice(bar.row + bar.rows).join(' ')).not.toMatch(/Enter|choose|place/);
    expect(lines.slice(0, bar.row + bar.rows).join(' ')).toMatch(/Enter/);
  });

  it('Load shows the chosen save however many there are', () => {
    const saves = Array.from({ length: 90 }, (_, k) => ({ id: `m${k}`, kind: 'manual', fortress: `Hall ${k}`, tick: 1200 + k, population: 7, wealth: 100 })) as never[];
    const screen = new LoadScreen({ saves: () => saves, load: () => {}, remove: () => {}, exportSave: () => {}, importSave: () => {}, back: () => {} } as never, keymap, strings);
    const shown = (): string => { const s = surface(160, 60); screen.draw(s); return s.lines().join('\n'); };
    shown();
    for (let k = 0; k < 75; k += 1) screen.move(1);
    expect(shown()).toMatch(/► Hall \d+/);
    const at = /► (Hall \d+)/.exec(shown())?.[1];
    for (let k = 0; k < 75; k += 1) screen.move(-1);
    expect(shown()).toMatch(/► Hall \d+/);
    expect(shown()).not.toContain(`► ${at}`);
  });
});

/** A click on a text in the open panel. */
function click(game: Game, text: string): void {
  const bar = game.compositor.layout.sidebar;
  const lines = game.uiSurface?.lines() ?? game.textRows();
  const row = lines.findIndex((l) => l.includes(text, bar?.col ?? 0));
  if (row < 0) throw new Error(`no "${text}"`);
  const at = game.cellCenter(lines[row]!.indexOf(text, bar?.col ?? 0) + 1, row);
  const act = { x: at.x, y: at.y, button: 0, shift: false, ctrl: false, alt: false, meta: false, clicks: 1 };
  game.pointerDown(act);
  game.pointerUp(act);
  game.render();
}

it('Load keeps a very long name on the screen', () => {
  const saves = [{ id: 'm1', kind: 'manual', fortress: 'Hall '.repeat(60), tick: 1200, population: 7, wealth: 100 }] as never[];
  const screen = new LoadScreen({ saves: () => saves, load: () => {}, remove: () => {}, exportSave: () => {}, importSave: () => {}, back: () => {} } as never, keymap, strings);
  const s = surface(160, 60);
  screen.draw(s);
  expect(s.lines().find((l) => l.includes('Hall Hall'))?.trimEnd().endsWith('»')).toBe(true);
});

it('Animals: with no animal there is nothing to name, and no letter goes into a field nobody sees', async () => {
  const { game } = await hall('played-fortress');
  keys(game, 'n');
  expect(side(game).join(' ')).toContain('No tame animals');
  keys(game, 'n');
  expect(game.fortress.animals.name.focused).toBe(false);
  keys(game, 's');
  expect(game.ui.panel).toBe('stocks');
});

it('the choice of a worker goes with its workshop\'s panel', async () => {
  const { game } = await hall('played-halls');
  game.fortress.orders.workerPick.open = true;
  game.fortress.openPanel('orders');
  expect(game.fortress.orders.workerPick.open).toBe(false);
});

describe('what a panel tells the player to do is said to its end', () => {
  /** The rows of the open panel that end cut. */
  const cut = (game: Game): string[] => side(game).filter((l) => l.trimEnd().endsWith('»'));

  it('Orders: what each order waits for, on a hall that lacks much', async () => {
    const { game } = await hall('siege-late-p4');
    keys(game, 'o');
    const bad = new Set<string>();
    for (let k = 0; k < 60; k += 1) {
      keys(game, '↓');
      for (const line of cut(game)) bad.add(line);
    }
    expect([...bad]).toEqual([]);
  });

  it('Build: what is not in stock and what to do about it', async () => {
    const { game } = await hall('played-fortress');
    const bad = new Set<string>();
    keys(game, 'b');
    for (const kind of ['c', 'f', 'w', 'm', 't', 's']) {
      keys(game, kind);
      for (let k = 0; k < 24; k += 1) {
        keys(game, '↓');
        for (const line of cut(game)) bad.add(line);
      }
    }
    expect([...bad]).toEqual([]);
  });

  it('a drying rack: what it dries, from what and for how long', () => {
    const s = surface(36, 40);
    const lines = [{ id: 'a', text: '[x] salted hide from raw hide and salt (5 days)', toggle: true, run: () => {} }] as never[];
    drawBuildingLines(s, { col: 0, row: 0, cols: 36, rows: 40 }, lines, { selected: 0, scroll: 0 } as never);
    expect(s.lines().join(' ').replace(/\s+/g, ' ')).toContain('salted hide from raw hide and salt (5 days)');
  });
});

describe('a key shown does what it says, and a click on it does the same', () => {
  it('picking goods for the depot: a click on Space marks, one on Esc goes back, and neither sends what is marked', async () => {
    const { game, given } = await hall('played-halls');
    keys(game, 's', '↓', 't');
    click(game, '[Space] pick');
    expect(game.ui.panel).toBe('stocks');
    expect(side(game).join(' ')).toMatch(/\[t\] move [1-9]/);
    expect(side(game).join(' ')).toContain('[Esc] back');
    click(game, '[Esc] back');
    expect(game.ui.panel).toBe('depot');
    expect(given.map((c) => c.type)).toEqual([]);
  });

  it('the alert can be changed by its key while the list of who joins a squad is open', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'm', 'a', '1');
    expect(game.screen).toBe('confirm');
  });

  it('Build: x and r turn the lines of a row that is not picked yet, and a click on them does so too', async () => {
    const { game } = await hall('played-halls');
    const line = (): string => side(game).find((l) => l.includes('[r] turn')) ?? '';
    keys(game, 'b', 'm');
    const west = line();
    expect(west).not.toBe('');
    keys(game, 'r');
    expect(game.ui.panel).toBe('build');
    const north = line();
    expect(north).not.toBe(west);
    click(game, '[r] turn');
    expect(line()).not.toBe(north);
    const material = (): string => side(game).find((l) => l.includes('Material:')) ?? '';
    const any = material();
    keys(game, 'x');
    expect(material()).not.toBe(any);
  });

  it('Build: no key to turn what cannot be turned', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'b', 'f');
    expect(side(game).join(' ')).toContain('The same whichever way it faces');
    expect(side(game).join(' ')).not.toContain('[r]');
  });

  it('Blast: the charge and its kegs are stepped by a click and wear no key, for < is the level and + the priority', async () => {
    const { game } = await hall('played-halls');
    game.handleKey(press('d'));
    game.handleKey(press('k', { shift: true }));
    game.render();
    expect(side(game).join(' ')).not.toMatch(/(?:Charge|Kegs) \[/);
    const row = (game.uiSurface?.lines() ?? game.textRows()).findIndex((l) => l.includes('Kegs ◄'));
    const at = game.cellCenter((game.uiSurface?.lines() ?? game.textRows())[row]!.indexOf('►', game.compositor.layout.sidebar!.col), row);
    const act = { x: at.x, y: at.y, button: 0, shift: false, ctrl: false, alt: false, meta: false, clicks: 1 };
    game.pointerDown(act);
    game.pointerUp(act);
    expect(game.fortress.tool.kegs).toBe(2);
  });

  it('a zone being resized still answers the keys of its settings', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'z');
    click(game, 'Farm plot #6');
    keys(game, 'e');
    expect(game.fortress.zones.resizing).toBe(true);
    keys(game, 'y');
    expect(game.fortress.zones.resizing).toBe(false);
    expect(side(game).join(' ')).toContain('[f] Farm plot');
  });

  it('Civilizations: one meaning for the arrows while a good is chosen', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'c', '+');
    expect(side(game).join(' ').match(/\[←→\]/g)).toHaveLength(1);
  });

  it('Look: no key for links where nothing in view is one', async () => {
    const { game } = await hall('played-halls');
    keys(game, 'u', 'Enter');
    expect(side(game).join(' ')).toContain('[Tab] link');
    const before = game.fortress.lookView.links.length;
    expect(before).toBeGreaterThan(0);
    const none = surface(36, 20);
    drawLookFoot(none, { col: 0, row: 0, cols: 36, rows: 20 }, strings, undefined, false, 0);
    expect(none.lines().join(' ')).toContain('[Bksp] back');
    expect(none.lines().join(' ')).not.toContain('[Tab]');
  });
});

it('a new hall opens on its map, not on the panel left open in the last', async () => {
  const { game } = await hall('played-halls');
  keys(game, 'y');
  expect(game.ui.panel).toBe('calendar');
  game.enterFortress();
  expect(game.ui.panel).toBe(null);
});
