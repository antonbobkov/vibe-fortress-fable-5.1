/**
 * T-1170: the key captions under the panels and on the status row take a click (`panels.md`: every
 * action row is clickable; 24 § Keyboard parity). Each `[k] words` piece does what its key does; a
 * piece whose key does nothing now (no job, animal or request selected) is text with no click. The
 * UI sweep (reports/audits/2026-12-13-ui-sweep.md § 3) found about forty key caps with no click
 * region under them.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { renderSettled, screenOfSave } from '@app/screenshot';
import { loadContent } from '@content/loader';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import { computeLayout } from '@render/cellbuffer';
import type { Game } from '@app/game';
import { FORTRESS_PANEL_KEYS } from '@ui/keymap';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { Surface } from '@ui/surface';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../../scenarios/test-world';
import { keymap, strings, surface } from '../ui-fixture';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));
const DISPLAYS = ['graphics', 'glyphs'] as const;

async function open(display: (typeof DISPLAYS)[number]): Promise<Game> {
  const options = display === 'graphics' ? { registry, font, display } : { registry };
  const { game } = await screenOfSave(blob, options);
  renderSettled(game);
  return game;
}

const press = (game: Game, key: string, shift = false): void => {
  game.handleKey({ key, repeat: false, shift, ctrl: false, alt: false, meta: false });
  renderSettled(game);
};

/** Click a cell of the screen: the middle of `part` (its `at`-th cell, the middle by default) in the first row that shows `text`. */
function click(game: Game, text: string, part = text, at?: number): void {
  const lines = (game.uiSurface as Surface).lines();
  const row = lines.findIndex((l) => l.includes(text));
  expect(row, text).toBeGreaterThanOrEqual(0);
  const line = lines[row] as string;
  const from = line.indexOf(text) + text.indexOf(part);
  const col = Array.from(line.slice(0, from)).length + (at ?? Math.floor(Array.from(part).length / 2));
  const c = game.cellCenter(col, row);
  const a = { x: c.x, y: c.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
  game.pointerMove(a);
  game.pointerDown(a);
  game.pointerUp(a);
  renderSettled(game);
}

/**
 * Every key cap drawn in the key colour with no click region under its middle: `row:col [k] | line`.
 * Help's pages and the hints drawn in their own colours name keys as documentation and are left out.
 */
function deadCaps(s: Surface): string[] {
  const lines = s.lines();
  return s.marks.filter((m) => m.kind === 'keycap')
    .filter((m) => s.cells.fg[m.rect.row * s.cols + m.rect.col] === s.theme.key)
    .filter((m) => s.hitAt(m.rect.col + Math.floor(m.rect.cols / 2), m.rect.row) === null)
    .map((m) => `${m.rect.row}:${m.rect.col} ${Array.from(lines[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).join('')} | ${(lines[m.rect.row] ?? '').trim()}`);
}

/**
 * The pieces the played fortress shows with nothing to act on: it keeps no animals and asks no
 * caravan for anything, so these keys do nothing now and their captions take no click.
 */
const IDLE = /\[p\] pasture|\[c\] cap \[a\] assign|\[h\] hunt toggle|\[←→\] pick \[p\] prio/u;

describe('T-1170 every key cap of a panel, and of the status row, lies over a click region', () => {
  for (const display of DISPLAYS) {
    it(`${display}: every panel, the open lists and an armed tool`, async () => {
      const game = await open(display);
      const found: string[] = [];
      const look = (name: string): void => {
        renderSettled(game);
        const s = game.uiSurface as Surface;
        // Help's pages are documentation (24 § Keyboard parity: its panel key rows alone are buttons).
        if (game.ui.panel === 'help') return;
        found.push(...deadCaps(s).filter((line) => !IDLE.test(line)).map((line) => `${name} ${line}`));
      };
      for (const id of [...FORTRESS_PANEL_KEYS.map((p) => p.id), 'panels']) {
        game.fortress.openPanel(id);
        look(id);
      }
      game.fortress.openPanel('animals'); press(game, '2'); look('animals wild');
      game.fortress.openPanel('orders'); press(game, 'f'); look('orders material list');
      press(game, 'Esc');
      game.fortress.openPanel('mood'); game.fortress.mood.list.selected = 0; press(game, 'Enter'); look('mood holders');
      expect(game.fortress.mood.held).not.toBeNull();
      game.fortress.openPanel('civilizations'); press(game, 'a'); look('civilizations add');
      press(game, 'Esc');
      game.fortress.openPanel('designate'); press(game, 'd'); look('designate armed');
      expect(game.fortress.statusRow2()).toContain('[Esc] cancel');
      expect(found).toEqual([]);
    }, 180_000);
  }
});

describe('T-1170 the Jobs panel\'s key rows', () => {
  for (const display of DISPLAYS) {
    it(`${display}: [p] and [S-p] step the priority, [x] cancels, [Enter] centres, [o] opens Orders, [l] the labor manager`, async () => {
      const game = await open(display);
      game.fortress.openPanel('jobs');
      renderSettled(game);
      expect(game.fortress.jobs.selected(game.fortress.ctx)).toBeDefined();
      const sent: Command[] = [];
      const spy = vi.spyOn(game.host, 'submit').mockImplementation((c: Command) => { sent.push(c); return true; });
      click(game, '[S-p] later');
      const said = (): string => game.fortress.statusRow2();
      expect(sent.some((c) => c.type === 'SetJobPriority') || said().includes('Already priority 9')).toBe(true);
      sent.length = 0;
      click(game, '[p] sooner');
      expect(sent.some((c) => c.type === 'SetJobPriority') || said().includes('Already priority 1')).toBe(true);
      sent.length = 0;
      click(game, '[x] cancel');
      expect(sent.map((c) => c.type)).toContain('CancelJob');
      spy.mockRestore();

      // A job with a place: `[Enter]` centres on it.
      const f = game.fortress;
      for (let n = 0; n < 40 && f.jobs.tileOf(f.ctx, f.jobs.selected(f.ctx) as never) === null; n += 1) press(game, '↓');
      expect(f.jobs.tileOf(f.ctx, f.jobs.selected(f.ctx) as never)).not.toBeNull();
      game.mapView.centreOn({ x: 5, y: 5, z: game.ui.z }, true);
      renderSettled(game);
      const before = game.mapView.centre();
      click(game, '[Enter] center');
      expect(game.mapView.centre()).not.toEqual(before);

      game.fortress.openPanel('jobs');
      renderSettled(game);
      click(game, '[o] standing orders');
      expect(game.ui.panel).toBe('orders');

      game.fortress.openPanel('jobs');
      renderSettled(game);
      click(game, '([Esc] [l]', '[l]');
      expect(game.screen).toBe('labor_manager');
    }, 180_000);
  }
});

describe('T-1170 the Log, Mood, Military, Labors and Designate captions', () => {
  for (const display of DISPLAYS) {
    it(`${display}: each piece does what its key does`, async () => {
      const game = await open(display);
      const f = game.fortress;
      // Log: the tabs.
      f.openPanel('log');
      renderSettled(game);
      click(game, '[2] Alerts');
      expect(f.logFilter).toBe(1);
      click(game, '[3] Combat');
      expect(f.logFilter).toBe(2);
      click(game, '[1] All');
      expect(f.logFilter).toBe(0);

      // Mood: sort, then the holders of a thought, and back to every dwarf.
      f.openPanel('mood');
      renderSettled(game);
      expect(f.mood.sorted).toBe(false);
      click(game, '[s] sort tier');
      expect(f.mood.sorted).toBe(true);
      click(game, '[s] sort tier');
      expect(f.mood.sorted).toBe(false);
      // The summary's first thought.
      f.mood.list.selected = 0;
      renderSettled(game);
      click(game, '[Enter] holders');
      expect(f.mood.held).not.toBeNull();
      click(game, '[Esc] all');
      expect(f.mood.held).toBeNull();

      // Military: the stock line's `[o]` (after `[Esc]`, T-1177) opens Orders.
      f.openPanel('military');
      renderSettled(game);
      click(game, '[Esc] [o])', '[o]');
      expect(game.ui.panel).toBe('orders');

      // Labors: `[a]` the cursor's whole row.
      f.openPanel('labors');
      renderSettled(game);
      const sent: Command[] = [];
      const spy = vi.spyOn(game.host, 'submit').mockImplementation((c: Command) => { sent.push(c); return true; });
      click(game, '[a] all on/off');
      expect(sent.length).toBeGreaterThan(0);
      expect(sent.every((c) => c.type === 'SetLabor')).toBe(true);
      spy.mockRestore();

      // Designate: a level down and up.
      f.openPanel('designate');
      renderSettled(game);
      const z = game.ui.z;
      click(game, '[<]');
      expect(game.ui.z).toBe(z - 1);
      click(game, '[>] levels');
      expect(game.ui.z).toBe(z);
    }, 180_000);
  }
});

describe('T-1170 the Orders panel\'s count keys and the material list\'s footer', () => {
  for (const display of DISPLAYS) {
    it(`${display}: [+/-] adds on its + and takes on its -, ten with Shift; [Esc] back and [Enter] choose close the list`, async () => {
      const game = await open(display);
      const f = game.fortress;
      f.openPanel('orders');
      renderSettled(game);
      const row = f.orders.selectedRow(f.ctx);
      expect(row?.kind).toBe('live');
      if (row?.kind !== 'live') return;
      const order = row.entry.order;
      const now = order.mode === 'maintain' ? order.threshold : order.remaining;
      const sent: Command[] = [];
      const spy = vi.spyOn(game.host, 'submit').mockImplementation((c: Command) => { sent.push(c); return true; });
      const counts = (): number[] => sent.flatMap((c) => (c.type === 'EditWorkOrder' ? [(c.patch as { threshold?: number; remaining?: number }).threshold ?? (c.patch as { remaining?: number }).remaining ?? -1] : []));
      click(game, '[+/-]', '[+/-]', 1);
      expect(counts()).toEqual([now + 1]);
      sent.length = 0;
      click(game, '[+/-]', '[+/-]', 3);
      expect(counts()).toEqual([now - 1]);
      spy.mockRestore();

      press(game, 'f');
      expect(f.orders.materialOpen).toBe(true);
      click(game, '[Esc] back');
      expect(f.orders.materialOpen).toBe(false);
      press(game, 'f');
      expect(f.orders.materialOpen).toBe(true);
      click(game, '[Enter] choose');
      expect(f.orders.materialOpen).toBe(false);
    }, 180_000);
  }
});

describe('T-1170 the Civilizations panel\'s request keys', () => {
  for (const display of DISPLAYS) {
    it(`${display}: the add list's keys, then [←→] pick, [p] prio and [x] remove`, async () => {
      const game = await open(display);
      const f = game.fortress;
      const civ = f.civilizations;
      f.openPanel('civilizations');
      press(game, 'a');
      expect(civ.choosingRequest).toBe(true);
      click(game, '[↑↓] item', '[↑↓]', 2);
      expect(civ.candidate).toBe(1);
      click(game, '[↑↓] item', '[↑↓]', 1);
      expect(civ.candidate).toBe(0);
      click(game, '[Esc] cancel');
      expect(civ.choosingRequest).toBe(false);
      // Two requests, each added by a click.
      press(game, 'a');
      click(game, '[Enter] add');
      press(game, 'a');
      press(game, '↓');
      click(game, '[Enter] add');
      game.host.step(1);
      renderSettled(game);
      click(game, '[←→] pick', '[←→]', 2);
      expect(civ.requestSelected).toBe(1);
      click(game, '[←→] pick', '[←→]', 1);
      expect(civ.requestSelected).toBe(0);
      const sent: Command[] = [];
      const spy = vi.spyOn(game.host, 'submit').mockImplementation((c: Command) => { sent.push(c); return true; });
      click(game, '[p] prio');
      const prio = sent.find((c) => c.type === 'SetRequests');
      expect(prio?.type === 'SetRequests' ? (prio.entries as readonly { priority: number }[]).map((e) => e.priority) : []).toEqual([2, 1]);
      sent.length = 0;
      click(game, '[x] remove');
      const removed = sent.find((c) => c.type === 'SetRequests');
      expect(removed?.type === 'SetRequests' ? (removed.entries as readonly unknown[]).length : -1).toBe(1);
      spy.mockRestore();
    }, 180_000);
  }
});

describe('T-1170 Look\'s tile list: [1] opens the first row, as its digit', () => {
  for (const display of DISPLAYS) {
    it(`${display}: a click on [1] opens the first numbered row`, async () => {
      const game = await open(display);
      const f = game.fortress;
      const dwarves = game.host.readers.of<{ list(): number[] }>('10').list();
      const { C } = await import('@core/components');
      const p = game.host.readers.entities.get(dwarves[0] as number, C.Position);
      expect(p).toBeDefined();
      if (p === undefined) return;
      f.ctx.look(game.host.readers.map.index(p.x, p.y, p.z));
      renderSettled(game);
      expect(f.lookAt.kind).toBe('tile');
      click(game, '[1]-[9] open', '[1]');
      expect(f.lookAt.kind).not.toBe('tile');
    }, 180_000);
  }
});

describe('T-1170 the status row\'s keys', () => {
  for (const display of DISPLAYS) {
    it(`${display}: [Esc] cancel disarms a designation tool; [r] rotate, [x] material and [Esc] cancel while a floor is placed`, async () => {
      const game = await open(display);
      const f = game.fortress;
      f.openPanel('designate');
      press(game, 'd');
      expect(f.tool.active).toBe(true);
      click(game, '[Esc] cancel');
      expect(f.tool.active).toBe(false);

      // A floor beside a dwarf at the view's middle, where the ghost stands while the pointer is off the
      // map: `[r] rotate  [x] material  [Esc] cancel`.
      const { C } = await import('@core/components');
      const dwarf = game.host.readers.of<{ list(): number[] }>('10').list()[0] as number;
      const p = game.host.readers.entities.get(dwarf, C.Position);
      if (p === undefined) throw new Error('no dwarf');
      game.centerOn(p.x + 1, p.y, p.z);
      f.openPanel('build');
      press(game, 'c');
      press(game, 'Enter');
      game.ui.cursor = { x: p.x + 1, y: p.y };
      renderSettled(game);
      expect(f.build.active).toBe(true);
      expect(f.statusRow2()).toContain('[r] rotate  [x] material  [Esc] cancel');
      const rotate = vi.spyOn(f.build, 'rotate');
      // The sidebar's `[r] rotate` is the build panel's, dim for a floor: the status row's is the one after `place`.
      click(game, 'place many · [r] rotate', '[r] rotate');
      expect(rotate).toHaveBeenCalledTimes(1);
      const material = f.build.materialIndex;
      click(game, '[x] material  [Esc]', '[x] material');
      expect(f.build.materialIndex).toBe((material + 1) % f.build.materials(f.ctx).length);
      click(game, '[x] material  [Esc]', '[Esc]');
      expect(f.build.active).toBe(false);
    }, 180_000);
  }
});

const z = FLAT_TEST_SURFACE_Z;

/** A fortress screen over a small world with three tame animals and a wild deer, its Animals panel drawn on a surface. */
function animals(display: (typeof DISPLAYS)[number]) {
  const w = new TestWorld({ seed: 't1170-animals', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  w.zone('pasture', Array.from({ length: 9 }, (_, n) => w.index(30 + (n % 3), 30 + Math.floor(n / 3), z)));
  for (const [k, species] of ['cow', 'goat', 'sheep'].entries()) w.spawnTame(species, w.index(20 + k, 20, z));
  w.spawnCreature('deer', w.index(40, 40, z), 'wild');
  f.openPanel('animals');
  const draw = (): Surface => {
    const s = surface(36, 32);
    s.mode = display;
    drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, f.animals, f.ctx);
    return s;
  };
  /** Click the middle of `part` in the first row of a fresh drawing that shows it. */
  const clickPart = (part: string): void => {
    const s = draw();
    const lines = s.lines();
    const row = lines.findIndex((l) => l.includes(part));
    expect(row, part).toBeGreaterThanOrEqual(0);
    const line = lines[row] as string;
    const col = Array.from(line.slice(0, line.indexOf(part))).length + Math.floor(Array.from(part).length / 2);
    const hit = s.hitAt(col, row);
    expect(hit, part).not.toBeNull();
    hit?.action();
  };
  return { f, sent, clickPart, draw };
}

describe('T-1170 the Animals panel\'s tabs and key rows', () => {
  for (const display of DISPLAYS) {
    it(`${display}: the tabs switch, [p] [S-s] [a] [n] act on the selected animal, and Wild's [h] marks it for the hunt`, () => {
      const { f, sent, clickPart } = animals(display);
      expect(f.animals.tab).toBe(0);
      clickPart('[p] pasture');
      // T-1345: the click opens the list of pastures; a click on Pasture #1 chooses it.
      expect(sent).toEqual([]);
      clickPart('Pasture #1');
      expect(sent.map((c) => c.type)).toContain('AssignPasture');
      sent.length = 0;
      clickPart('[S-s] slaughter');
      expect(sent.map((c) => c.type)).toContain('MarkSlaughter');
      sent.length = 0;
      clickPart('[a] assign');
      // The click opens the list of the hall's dwarves; a click on "Nobody" chooses it.
      expect(sent).toEqual([]);
      clickPart('Nobody');
      expect(sent.map((c) => c.type)).toContain('AssignAnimal');
      clickPart('[n] name');
      expect(f.animals.name.focused).toBe(true);
      f.animals.name.focused = false;
      clickPart('[2] Wild');
      expect(f.animals.tab).toBe(1);
      sent.length = 0;
      clickPart('[h] hunt toggle');
      expect(sent.map((c) => c.type)).toContain('SetHuntable');
      clickPart('[1] Tame');
      expect(f.animals.tab).toBe(0);
    });
  }
});
