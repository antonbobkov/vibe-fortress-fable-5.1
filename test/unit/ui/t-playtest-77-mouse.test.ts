/**
 * Play-test 77, a hall played with the mouse alone: a click on the strip's entry opens that panel whatever panel is
 * open, a key cap in a line of the log or a card is a button, as are the action words of a zone and of the Log's foot,
 * `[S-↑↓] move` moves an order both ways, a load asks before unsaved play is lost, the world map has a way back, and
 * the armed Clear tool is lit as the others are.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { SaveManager } from '@app/save-manager';
import type { PointerAction } from '@platform/input';
import { MemoryStorage } from '@platform/storage';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { BuildingsReader } from '@systems/buildings';
import { WorldMapCompositor } from '@render/world-map';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { generate } from '@systems/worldgen';
import { drawDesignatePanel } from '@ui/panels/designate';
import type { LoadScreen } from '@ui/screens/load';
import type { ConfirmScreen } from '@ui/screens/confirm';
import { WorldMapScreen } from '@ui/screens/world_map';
import type { Surface } from '@ui/surface';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, palette, press, registry, strings, surface } from './ui-fixture';

let g: Game;
let saves: SaveManager;

/** The surface the fortress screen drew last. */
const last = (): Surface => (g.fortress as unknown as { last: Surface }).last;

function clickCell(col: number, row: number): void {
  const cell = g.atlas.cellPx;
  const at: PointerAction = { x: (col + 0.5) * cell, y: (row + 0.5) * cell, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
  g.pointerMove(at);
  g.render();
  g.pointerDown(at);
  g.pointerUp(at);
  g.render();
}

/** Click the cell `off` into the last row that shows `text`, from column `from` on. */
function click(text: string, off = 1, from = 0): void {
  // A notice stands in the strip's place for a while.
  g.fortress.clearNotice();
  g.render();
  const rows = last().lines();
  for (let row = rows.length - 1; row >= 0; row -= 1) {
    const at = Array.from(rows[row] as string).join('').indexOf(text, from);
    if (at >= 0) { clickCell(at + off, row); return; }
  }
  throw new Error(`not on screen: ${text}`);
}

beforeEach(async () => {
  saves = new SaveManager(new MemoryStorage());
  g = new Game({ canvas: new MockCanvas(), seed: 'playtest-77', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, saves, settingsStore: new SettingsStore(new MemoryStorage()) });
  await g.start({ embark: 'default' });
  g.render();
  g.handleKey(press('F6'));
  g.render();
}, 60_000);

describe('play-test 77: the strip names panels', () => {
  it('its entry opens the panel it names over a panel that has the letter for itself', () => {
    const sent = vi.spyOn(g.host, 'submit');
    g.fortress.openPanel('zones');
    click('[o] orders');
    expect(g.ui.panel).toBe('orders');
    // `m` in Orders keeps an order in stock, `d` in Designate chooses Dig.
    click('[m] military');
    expect(g.ui.panel).toBe('military');
    click('[z] zones');
    expect(g.ui.panel).toBe('zones');
    click('[s] stocks');
    expect(g.ui.panel).toBe('stocks');
    expect(g.fortress.zones.active).toBe(false);
    expect(sent).not.toHaveBeenCalled();
  });

  it('a second click on the same entry closes the panel', () => {
    click('[o] orders');
    expect(g.ui.panel).toBe('orders');
    click('[o] orders');
    expect(g.ui.panel).toBeNull();
  });
});

describe('play-test 77: a key cap in words is a button', () => {
  it('a pair in a line of the log strip presses both keys, whatever panel is open', () => {
    const sent = vi.spyOn(g.host, 'submit');
    for (const open of [null, 'orders']) {
      g.fortress.openPanel(open);
      g.fortress.log.append('alert', 'The alert is Calm: [m] [3] sends the civilians to shelter.', g.host.readers.calendar.tick);
      sent.mockClear();
      click('[m] [3] sends', 5);
      expect(g.ui.panel, String(open)).toBe('military');
      expect(sent.mock.calls.map((c) => c[0].type), String(open)).toEqual(['SetAlert']);
      g.host.submit({ type: 'SetAlert', level: 'calm' } as never);
      g.host.step(1);
    }
  });

  it('the first cap of a pair opens its panel alone', () => {
    g.fortress.log.append('alert', 'No hospital: [z] [o] makes one.', g.host.readers.calendar.tick);
    click('[z] [o] makes', 1);
    expect(g.ui.panel).toBe('zones');
    expect(g.fortress.zones.active).toBe(false);
  });

  it('a key of the panel named before it opens that panel, and presses nothing there', () => {
    const sent = vi.spyOn(g.host, 'submit');
    const line = (text: string): void => { g.fortress.log.append('alert', text, g.host.readers.calendar.tick); };
    line('In Jobs [j], [p] makes a job sooner.');
    click('[p] makes', 1);
    expect(g.ui.panel).toBe('jobs');
    line('The alert is Calm: [m] [3] sends the civilians to shelter, Active [v] wakes the squads.');
    click('[v] wakes', 1);
    expect(g.ui.panel).toBe('military');
    expect(sent).not.toHaveBeenCalled();
    line('A beast is near. [m] then [3] raises the Hearth alert.');
    click('[3] raises', 1);
    expect(sent.mock.calls.map((c) => c[0].type)).toEqual(['SetAlert']);
  });

  it('a cap in the words of a panel presses its key there, and Help’s keys only name theirs', () => {
    const readers = g.host.readers;
    g.host.submit({ type: 'CreateSquad', name: 'The Hearthguard' });
    g.host.step(1);
    const squadId = readers.of<CombatReader>('16').squads()[0]?.id as number;
    const members: EntityId[] = readers.entities.with(C.Creature, C.Skills).filter((id) => readers.entities.get(id, C.Creature)?.faction === 'fortress').slice(0, 6);
    g.host.submit({ type: 'SetSquadMembers', squadId, members });
    g.host.submit({ type: 'SetSquadMode', squadId, mode: 'train' });
    g.host.step(1);
    g.fortress.openPanel('military');
    // "6 dwarves off work, and with no barracks they cannot drill: [z] Barracks, then [b], or [o] Off."
    click('[z] Barracks', 1);
    expect(g.ui.panel).toBe('zones');
    // `ui.military.no_weapon_stock_any` in place of that line, as it wraps in the panel: `o` alone would set the squad to Off.
    const strings = g.fortress.ctx.strings;
    const get = strings.get.bind(strings);
    vi.spyOn(strings, 'get').mockImplementation((key, params) => (key === 'ui.military.train_cost_no_barracks' ? get('ui.military.no_weapon_stock_any', { weapon: 'weapon' }) : get(key, params)));
    g.fortress.openPanel('military');
    g.render();
    expect(last().lines().find((l) => l.includes('then [o])'))).not.toContain('[Esc]');
    const sent = vi.spyOn(g.host, 'submit');
    click('then [o])', 6);
    expect(sent).not.toHaveBeenCalled();
    expect(g.ui.panel).toBe('orders');
    g.fortress.openPanel('help');
    g.fortress.help.setTab(0);
    g.render();
    const rows = last().lines();
    const caps = last().marks.filter((m) => m.kind === 'keycap' && m.rect.col > g.viewCols - 40 && m.rect.row > 3 && m.rect.row < rows.length - 8 && last().hitAt(m.rect.col, m.rect.row) === null);
    expect(caps.length).toBeGreaterThan(0);
    for (const cap of caps.slice(0, 5)) {
      clickCell(cap.rect.col, cap.rect.row);
      expect(g.ui.panel).toBe('help');
    }
  });
});

describe('play-test 77: action words', () => {
  it('a zone’s `remove zone`, `resize`, `all seasons` and `fertilize` answer on the word', () => {
    const map = g.host.readers.map;
    const tile = map.index(40, 30, g.ui.z);
    g.host.submit({ type: 'CreateZone', zoneType: 'farm_plot', tiles: [tile, map.index(41, 30, g.ui.z)] });
    g.host.step(1);
    g.fortress.openPanel('zones');
    g.fortress.zones.selected = g.host.readers.of<BuildingsReader>('14').zoneAt(tile);
    const seasons = vi.spyOn(g.fortress.zones, 'farmAllSeasons');
    const fertilize = vi.spyOn(g.fortress.zones, 'farmFertilize');
    click('[a] all seasons', 8);
    expect(seasons).toHaveBeenCalledTimes(1);
    click('[w] fertilize', 8);
    expect(fertilize).toHaveBeenCalledTimes(1);
    click('[e] resize', 6);
    expect(g.fortress.zones.resizing).toBe(true);
    g.fortress.zones.resizing = false;
    click('[x] remove zone', 8);
    expect(g.screen === 'confirm' || g.host.readers.of<BuildingsReader>('14').zoneAt(tile) === 0).toBe(true);
  });

  it('the Log’s foot goes to the chosen line by a click', () => {
    const map = g.host.readers.map;
    g.fortress.openPanel('log');
    g.fortress.log.append('alert', 'A wolf was seen at the edge.', g.host.readers.calendar.tick, map.index(12, 12, g.ui.z));
    const go = vi.spyOn(g.fortress, 'goToLine');
    click('[Enter] go', 9);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('the up arrow of an order’s `move` moves it up, the rest down', () => {
    for (const recipeId of ['brew_drink', 'make_door_wood']) {
      g.host.submit({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId, mode: 'maintain', threshold: 5, remaining: 1, priority: 5 } } as never);
    }
    g.host.step(1);
    g.fortress.openPanel('orders');
    const move = vi.spyOn(g.fortress.orders, 'reorder');
    g.render();
    g.handleKey(press('↓'));
    click('[S-↑↓] move', 3);
    expect(move.mock.lastCall?.[1]).toBe(-1);
    click('[S-↑↓] move', 4);
    expect(move.mock.lastCall?.[1]).toBe(1);
    click('[S-↑↓] move', 8);
    expect(move.mock.lastCall?.[1]).toBe(1);
  });

  it('the armed Clear tool is drawn inverted, as an armed Dig is', () => {
    const bg = (): unknown => {
      const s = surface(36, 32);
      drawDesignatePanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, g.fortress.tool, strings);
      const row = s.lines().findIndex((l) => l.includes('[Del] clear'));
      return s.cells.get((s.lines()[row] as string).indexOf('[Del] clear') + 7, row).bg;
    };
    g.fortress.openPanel('designate');
    const plain = bg();
    click('[Del] clear', 7);
    expect(g.fortress.tool.clearing).toBe(true);
    expect(bg()).not.toEqual(plain);
  });
});

describe('play-test 77: ways out', () => {
  it('a load asks before play since the last save is lost, and not without any', async () => {
    g.handleKey(press('F5'));
    await g.settled();
    const id = g.lastSaveId as string;
    g.host.step(10);
    await g.openLoad();
    const load = g.topScreen as LoadScreen;
    load.selected = id;
    load.activate();
    expect(g.screen).toBe('confirm');
    const ask = g.topScreen as ConfirmScreen;
    expect(ask.confirmId).toBe('c_load');
    // No is the default.
    g.handleKey(press('Enter'));
    expect(g.screen).toBe('load');
    load.activate();
    g.handleKey(press('y'));
    await g.settled();
    expect(g.screen).toBe('fortress');
    await g.openLoad();
    const again = g.topScreen as LoadScreen;
    again.selected = id;
    again.activate();
    expect(g.screen).not.toBe('confirm');
    await g.settled();
  }, 30_000);

  it('the world map has a button back', () => {
    const back = vi.fn();
    const screen = new WorldMapScreen(generate('playtest-77', WORLD_SIZE_SMALL, registry), { embark: vi.fn(), back }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    const s = surface(137, 77);
    screen.draw(s);
    const row = s.lines().findIndex((l) => l.includes('[Esc] Back'));
    s.hitAt((s.lines()[row] as string).indexOf('[Esc] Back') + 6, row)?.action();
    expect(back).toHaveBeenCalledTimes(1);
  });
});
