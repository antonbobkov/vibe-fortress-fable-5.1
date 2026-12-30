/**
 * T-958: the status bar, the log cards and the feed over the map in graphics mode (24 § Graphical
 * interface › The status bar, the log and notifications). Row 1's glyphs are icons with their fact
 * in a tooltip, the hostiles' count a red pill, the speed a button; the hover line starts with the
 * picture of what it describes; each log line is a card in its kind's tone; the newest alert and
 * danger lines show as cards over the map for `GUI_FEED_SECONDS`, and a click on one centres on its
 * focus. Glyph mode draws exactly what it drew.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { LogLine } from '@ui/announcements';
import { GUI_FEED_CARDS, GUI_FEED_SECONDS } from '@ui/constants';
import { RaidBanner } from '@ui/graphical/banner';
import { cardKind, NotificationFeed } from '@ui/graphical/feed';
import { drawLogStrip } from '@ui/panels/log';
import { statusRow1 } from '@ui/status';
import type { UiMark } from '@ui/ui-marks';
import { press, registry, strings, surface as glyphSurface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);

function line(severity: LogLine['severity'], text: string, extra: Partial<LogLine> = {}): LogLine {
  return { tick: 0, severity, text, count: 1, ...extra };
}

function graphicsSurface(cols: number, rows: number): ReturnType<typeof glyphSurface> {
  const s = glyphSurface(cols, rows);
  s.mode = 'graphics';
  return s;
}

async function graphicsGame(seed: string): Promise<Game> {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  game.host.step(20);
  game.render();
  return game;
}

function iconsOnRow(marks: readonly UiMark[], row: number): Extract<UiMark, { kind: 'icon' }>[] {
  return marks.filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon' && m.rect.row === row);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-958 the status bar in graphics mode', () => {
  it("each row 1 glyph is an icon over its cell, its fact in the tooltip's words; the speed is a button", async () => {
    const game = await graphicsGame('t958-status');
    const s = game.uiSurface;
    if (s === null) throw new Error('no frame');
    const row = game.compositor.layout.status.row;
    const icons = iconsOnRow(s.marks, row);
    const at = (sprite: string): { col: number; row: number } => {
      const icon = icons.find((m) => m.sprite === sprite);
      if (icon === undefined) throw new Error(`no ${sprite} on row 1: ${icons.map((m) => m.sprite).join(', ')}`);
      return { col: icon.rect.col, row: icon.rect.row };
    };
    const text = s.lines()[row] ?? '';
    const pop = game.host.readers.of<{ population(): number }>('10').population();
    // `☺`: the population, in words.
    const p = at('icon:status/population');
    expect(Array.from(text)[p.col]).toBe('☺');
    expect(s.tooltipAt(p.col, p.row)?.text).toBe(`${pop} dwarves`);
    // `♥`: the hall spirit, its tier and value.
    const h = at('icon:status/spirit');
    expect(Array.from(text)[h.col]).toBe('♥');
    expect(s.tooltipAt(h.col, h.row)?.text).toMatch(/^Hall spirit ♥ \w+ \(-?\d+\)$/);
    // The weather glyph: its state, the hours left, the temperature, day or night.
    const weather = icons.find((m) => m.sprite.startsWith('icon:status/weather/'));
    expect(weather).toBeDefined();
    expect(s.tooltipAt(weather?.rect.col ?? -1, row)?.text).toMatch(/^\w[\w ]*, \d+ h left · -?\d+°C · by (day|night)$/);
    // The speed: a button, hot while paused.
    const speed = s.marks.find((m) => m.kind === 'button' && m.rect.row === row);
    expect(speed?.kind === 'button' && speed.state).toBe(game.host.speed() === 0 ? 'hot' : 'normal');
    // The words of the row are the glyph row's.
    expect(text).toBe(statusRow1(game.host.readers, strings, game.ui.z, game.host.speed(), s.cols));
  });

  it("the hostiles' count is a red pill, bright while a hostile is in view, its count in the tooltip", async () => {
    const game = await graphicsGame('t958-pill');
    const map = game.host.readers.map;
    const view = game.compositor.layout.map;
    const hostile = (x: number, y: number, z: number): number => {
      const world = game.host.world;
      const id = world.services.spawn.creature(registry.table('creatures').index('gloam_warrior'), map.index(x, y, z), 'hostile:gloam');
      world.entities.add(id, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
      return id;
    };
    // A spotted hostile on another level, a stair down to it from the fortress's: counted, not in view.
    // (One walled in where nothing walks to the fortress would not count: T-1352.)
    const stair = (z: number, kind: TileKind): void => {
      const i = map.index(game.ui.camX + 3, game.ui.camY + 3, z);
      game.host.world.map.setKind(i, kind, map.materialAt(i));
    };
    stair(game.ui.z, TileKind.StairsDown);
    stair(game.ui.z - 1, TileKind.StairsUpDown);
    stair(game.ui.z - 2, TileKind.StairsUpDown);
    stair(game.ui.z - 3, TileKind.StairsUp);
    game.host.step(1);
    hostile(game.ui.camX + 3, game.ui.camY + 3, game.ui.z - 3);
    game.render();
    const pill = (): { bg: number; tip: string | null; sprite: boolean } => {
      const s = game.uiSurface;
      if (s === null) throw new Error('no frame');
      const row = game.compositor.layout.status.row;
      const col = Array.from(s.lines()[row] ?? '').indexOf('!');
      expect(col).toBeGreaterThan(0);
      return {
        bg: s.cells.bg[row * s.cols + col] as number,
        tip: s.tooltipAt(col, row)?.text ?? null,
        sprite: iconsOnRow(s.marks, row).some((m) => m.sprite === 'icon:status/hostiles' && m.rect.col === col),
      };
    };
    const dull = pill();
    expect(dull.tip).toBe('1 hostile creature on the map');
    expect(dull.sprite).toBe(true);
    expect(dull.bg).not.toBe(game.uiSurface?.theme.black);
    expect(dull.bg).not.toBe(game.uiSurface?.theme.danger);
    // One in the view's columns on its level: the pill glows.
    hostile(game.ui.camX + Math.floor(view.cols / 2), game.ui.camY + Math.floor(view.rows / 2), game.ui.z);
    game.render();
    const bright = pill();
    expect(bright.bg).toBe(game.uiSurface?.theme.danger);
    expect(bright.tip).toBe('2 hostile creatures on the map');
  });

  it('the hover line starts with the picture of what it describes', async () => {
    const game = await graphicsGame('t958-hover');
    const rect = game.compositor.layout.map;
    const cell = game.atlas.cellPx;
    game.pointerMove({ x: (rect.col + 20) * cell + 2, y: (rect.row + 12) * cell + 2, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    game.render();
    const s = game.uiSurface;
    if (s === null) throw new Error('no frame');
    const status = game.compositor.layout.status;
    const row = status.row + 2;
    const hover = game.fortress.hoverLine();
    expect(hover).not.toBe('');
    const icon = iconsOnRow(s.marks, row)[0];
    expect(icon?.rect.col).toBe(status.col);
    expect(icon?.sprite).toMatch(/^(tile:[a-z_]+\/(rough|smoothed|engraved)|creature:[a-z_]+)$/);
    // The words sit where they sit in glyph mode, after the picture's cell.
    expect((s.lines()[row] ?? '').slice(1).trimEnd()).toBe(hover);
    expect(s.cells.glyph[row * s.cols + status.col]).not.toBe(32);
  });

  it('glyph mode records none of it', async () => {
    const game = await graphicsGame('t958-glyphs');
    game.handleKey(press('F6'));
    game.render();
    const s = game.uiSurface;
    expect(s?.mode).toBe('glyphs');
    const status = game.compositor.layout.status;
    expect(s?.marks.some((m) => m.kind === 'icon' && m.rect.row >= status.row)).toBe(false);
    expect(s?.marks.some((m) => m.kind === 'card')).toBe(false);
  });
});

describe('T-958 the log strip as cards', () => {
  const kinds: [LogLine, string, string][] = [
    [line('danger', 'Urist has bled to death.'), 'danger', 'danger'],
    [line('alert', 'A wolf has come to the valley.'), 'alert', 'alert'],
    [line('alert', 'Asa Forgehall is miserable.', { key: 'announce.miserable' }), 'mood', 'mood'],
    [line('note', 'Asa Forgehall: "I admired a fine door."', { key: 'announce.thought' }), 'mood', 'mood'],
    [line('alert', 'A caravan has arrived from the Hillfolk.', { key: 'announce.caravan_arrived' }), 'trade', 'trade'],
    [line('note', 'The trade is done.', { key: 'announce.trade_completed' }), 'trade', 'trade'],
    [line('note', 'Dig with [d].', { category: 'hint' }), 'hint', 'note'],
    [line('note', 'Ketil has found hematite.'), 'note', 'note'],
  ];

  it('a card per log kind: its tone and its icon', () => {
    for (const [l, kind, tone] of kinds) {
      expect(cardKind(l).kind).toBe(kind);
      expect(cardKind(l).tone).toBe(tone);
      expect(cardKind(l).icon).toBe(`icon:log/${kind}`);
      const s = graphicsSurface(60, 1);
      drawLogStrip(s, { col: 0, row: 0, cols: 60, rows: 1 }, [l], null, false, strings);
      const card = s.marks.find((m) => m.kind === 'card');
      expect(card).toEqual({ kind: 'card', rect: { col: 0, row: 0, cols: 60, rows: 1 }, tone });
      expect(s.marks.find((m) => m.kind === 'icon')).toEqual({ kind: 'icon', rect: { col: 0, row: 0, cols: 1, rows: 1 }, sprite: `icon:log/${kind}` });
      // The words sit where the glyph strip writes them.
      const glyph = glyphSurface(60, 1);
      drawLogStrip(glyph, { col: 0, row: 0, cols: 60, rows: 1 }, [l], null, false, strings);
      expect((s.lines()[0] ?? '').slice(1)).toBe((glyph.lines()[0] ?? '').slice(1));
      expect(glyph.marks).toEqual([]);
    }
  });

  it("a hint wrapped over rows is one card; a click on a card goes to its line's focus", () => {
    const s = graphicsSurface(30, 3);
    const hint = line('note', 'A long hint that wraps over the rows of the strip that the newer lines leave it.', { category: 'hint' });
    const wolf = line('alert', 'A wolf has come.', { focus: 1234 });
    const gone: LogLine[] = [];
    drawLogStrip(s, { col: 0, row: 0, cols: 30, rows: 3 }, [hint, wolf], null, false, strings, (l) => gone.push(l));
    const cards = s.marks.filter((m) => m.kind === 'card');
    expect(cards.map((m) => m.rect)).toEqual([{ col: 0, row: 0, cols: 30, rows: 2 }, { col: 0, row: 2, cols: 30, rows: 1 }]);
    s.hitAt(5, 2)?.action();
    expect(gone).toEqual([wolf]);
    // The hint has no focus: its card takes no click.
    expect(s.hitAt(5, 0)).toBeNull();
  });
});

describe('T-958 the feed over the map', () => {
  it(`shows the newest alert and danger lines for ${GUI_FEED_SECONDS} s, newest first, at most ${GUI_FEED_CARDS}`, () => {
    const feed = new NotificationFeed();
    const lines: LogLine[] = [line('alert', 'Old news.')];
    feed.observe(lines, 0);
    // The log it first watches is taken as read.
    expect(feed.shown(0)).toEqual([]);
    const note = line('note', 'A note.');
    const a = line('alert', 'A.');
    lines.push(note, a);
    feed.observe(lines, 1000);
    expect(feed.shown(1000)).toEqual([a]);
    const more = [line('danger', 'B.'), line('alert', 'C.'), line('alert', 'D.'), line('alert', 'E.')];
    lines.push(...more);
    feed.observe(lines, 2000);
    expect(feed.shown(2000)).toEqual([...more].reverse().slice(0, GUI_FEED_CARDS));
    // A repeat merged into a line is news again; a standing alert folded into its line is not.
    const merged = more[0] as LogLine;
    merged.count = 2;
    (more[1] as LogLine).days = 2;
    feed.observe(lines, 3000);
    expect(feed.shown(3000)[0]).toBe(merged);
    // Gone after its seconds.
    feed.observe(lines, 3000 + GUI_FEED_SECONDS * 1000);
    expect(feed.shown(3000 + GUI_FEED_SECONDS * 1000)).toEqual([]);
    // A replaced log (a load) is taken as read.
    const loaded = [line('alert', 'From the save.')];
    feed.observe(loaded, 20000);
    expect(feed.shown(20000)).toEqual([]);
  });

  it('play-test 65: the line of a raid told by a banner is no news when the next raid\'s banner opens', () => {
    const feed = new NotificationFeed();
    const banner = new RaidBanner();
    const lines: LogLine[] = [line('note', 'A note.')];
    feed.observe(banner.feedLines(lines), 0);
    const raid = line('danger', 'A goblin raid has come from the south!');
    lines.push(raid);
    banner.open(1, raid);
    feed.observe(banner.feedLines(lines), 100);
    // Eleven days later an ambush has the banner: the raid is long over.
    const trap = line('alert', 'The cage trap has caught a goblin archer.');
    const ambush = line('danger', 'An ambush has been sprung!');
    lines.push(trap, ambush);
    banner.open(2, ambush);
    feed.observe(banner.feedLines(lines), 900_000);
    expect(feed.shown(900_000)).toEqual([trap]);
  });

  it('draws its cards at the top left of the map in graphics mode only', () => {
    const map = { col: 0, row: 0, cols: 60, rows: 20 };
    const lines: LogLine[] = [];
    const glyph = glyphSurface(60, 20);
    const glyphFeed = new NotificationFeed();
    glyphFeed.draw(glyph, map, lines, 0, strings);
    lines.push(line('alert', 'A wolf has come.'));
    glyphFeed.draw(glyph, map, lines, 10, strings);
    expect(glyph.marks).toEqual([]);
    expect(glyph.lines().join('').trim()).toBe('');

    const s = graphicsSurface(60, 20);
    const feed = new NotificationFeed();
    const shown: LogLine[] = [];
    feed.draw(s, map, shown, 0, strings);
    shown.push(line('danger', 'A raid.'), line('alert', 'A wolf has come.'));
    feed.draw(s, map, shown, 10, strings);
    const cards = s.marks.filter((m) => m.kind === 'card');
    expect(cards).toEqual([
      { kind: 'card', rect: { col: 1, row: 1, cols: 32, rows: 1 }, tone: 'alert' },
      { kind: 'card', rect: { col: 1, row: 3, cols: 32, rows: 1 }, tone: 'danger' },
    ]);
    expect(s.lines()[1]).toContain('! A wolf has come.');
  });

  it("a click on a card centres the view on its line's focus", async () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const game = await graphicsGame('t958-feed');
    const map = game.host.readers.map;
    const rect = game.compositor.layout.map;
    // A tile out of view, to the right of it or else to its left.
    const x = game.ui.camX + rect.cols + 5 < map.w ? game.ui.camX + rect.cols + 5 : Math.max(0, game.ui.camX - 5);
    const y = game.ui.camY + Math.floor(rect.rows / 2);
    const camX = game.ui.camX;
    const focus = map.index(x, y, game.ui.z);
    game.fortress.log.append('alert', 'A wolf has come to the valley.', game.host.readers.calendar.tick, focus);
    now += 100;
    game.render();
    const card = game.uiSurface?.marks.find((m) => m.kind === 'card' && m.rect.row < game.compositor.layout.map.rows);
    if (card === undefined) throw new Error('no card over the map');
    const cell = game.atlas.cellPx;
    game.pointerDown({ x: (card.rect.col + 5) * cell + 2, y: card.rect.row * cell + 2, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    expect(game.ui.mark).toEqual({ x, y, z: game.ui.z });
    expect(game.ui.camX).not.toBe(camX);
    expect(x >= game.ui.camX && x < game.ui.camX + rect.cols).toBe(true);
    // After its seconds the card is gone.
    now += GUI_FEED_SECONDS * 1000;
    game.render();
    expect(game.uiSurface?.marks.some((m) => m.kind === 'card' && m.rect.row < rect.rows)).toBe(false);
  });
});
