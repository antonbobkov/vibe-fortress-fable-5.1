/**
 * T-962: the alert moment in graphics mode (24 § Graphical interface › The alert moment). A raid's
 * arrival line shows as a banner across the map view's top with its party, its count and its three
 * buttons, which do what their keys do; `Esc` or a click closes it. The map view's edges are red
 * while a raid is on the map or the hearth alert stands; raiders on the view's level have a name tag
 * over them. The Threats panel adds the hostiles' portraits, the morale gauge and renown as a bar.
 * Glyph mode draws exactly what it drew and takes no key or click for any of it.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { RAIDER_PURPOSES as LAYER_PURPOSES } from '@render/iso/layers/creatures';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import type { CombatReader } from '@systems/combat';
import type { ThreatsReader } from '@systems/threats';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { RaidBanner } from '@ui/graphical/banner';
import { GUI_ALERT_EDGE_CELLS } from '@ui/graphical/theme';
import { RAIDER_PURPOSES, raidersShown } from '@ui/raid-lines';
import type { UiMark } from '@ui/ui-marks';
import { press, registry } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';
import { underStockBar } from '@ui/stock-bar';

const masks = fontMasks(registry);

async function gameIn(mode: 'glyphs' | 'graphics', seed: string): Promise<Game> {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  game.host.step(20);
  game.render();
  return game;
}

/** A goblin raid of four arrives from the east, its members on the map; the tick that tells it is played. */
function raid(game: Game, size = 4): EntityId {
  const world = game.host.world;
  const rng = world.rngFor('18');
  const { partyId, pendingSpawns } = arriveParty(world as never, registry, rng, 'raid', 'gloam', size, 'e', world.readers.calendar.tick, 0, 1, false);
  for (const p of pendingSpawns) spawnHostileMember(world as never, registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
  game.host.step(1);
  game.render();
  return partyId;
}

function marks(game: Game): readonly UiMark[] {
  return game.uiSurface?.marks ?? [];
}

/** The banner's card: a danger card across the map's top, inside its edge. */
function bannerCard(game: Game): Extract<UiMark, { kind: 'card' }> | undefined {
  const map = underStockBar(game.compositor.layout.map); // T-1193: the boxes over the map lie under the stock bar.
  return marks(game).find((m): m is Extract<UiMark, { kind: 'card' }> => m.kind === 'card' && m.tone === 'danger' && m.rect.row === map.row + 1 && m.rect.cols === map.cols - 2);
}

/** The cell of the first button whose row text holds `caption`. */
function buttonAt(game: Game, caption: string): { col: number; row: number } {
  const s = game.uiSurface;
  if (s === null) throw new Error('no frame');
  for (const m of s.marks) {
    if (m.kind !== 'button') continue;
    const text = Array.from(s.lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).join('');
    if (text.includes(caption)) return { col: m.rect.col + m.rect.cols - 1, row: m.rect.row };
  }
  throw new Error(`no button "${caption}"`);
}

function click(game: Game, at: { col: number; row: number }): void {
  const cell = game.atlas.cellPx;
  game.pointerDown({ x: at.col * cell + 2, y: at.row * cell + 2, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  game.pointerUp({ x: at.col * cell + 2, y: at.row * cell + 2, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  game.render();
}

function alert(game: Game): string {
  return game.host.readers.of<CombatReader>('16').alert();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-962 the raid banner', () => {
  it('appears on a raid\'s arrival with its line, party and count, and closes on Esc', async () => {
    const game = await gameIn('graphics', 't962-banner');
    expect(bannerCard(game)).toBeUndefined();
    const partyId = raid(game);
    expect(game.fortress.banner.partyId).toBe(partyId);
    const card = bannerCard(game);
    expect(card).toBeDefined();
    const lines = game.uiSurface?.lines() ?? [];
    const row = card?.rect.row ?? -1;
    expect(lines[row]).toContain('A goblin raid has come from the east!');
    expect(lines[row + 1]).toMatch(/Goblin raid: \d+, coming/);
    expect(lines[row + 2]).toContain('Sound the alarm');
    expect(lines.slice(row + 2, row + 4).join(' ')).toContain('Go there');
    // `Esc` closes it.
    game.handleKey(press('Esc'));
    game.render();
    expect(bannerCard(game)).toBeUndefined();
    expect(game.fortress.banner.partyId).toBeNull();
  });

  it('closes on a click on it, and the feed does not repeat its line', async () => {
    const game = await gameIn('graphics', 't962-click');
    raid(game);
    const card = bannerCard(game);
    if (card === undefined) throw new Error('no banner');
    // The feed's cards hold no line the banner tells.
    const map = underStockBar(game.compositor.layout.map); // T-1193: the boxes over the map lie under the stock bar.
    const feedCards = marks(game).filter((m) => m.kind === 'card' && m.rect.row > card.rect.row + card.rect.rows && m.rect.row < map.row + map.rows && m.rect.cols > 20);
    const lines = game.uiSurface?.lines() ?? [];
    for (const m of feedCards) expect(lines[m.rect.row]).not.toContain('A goblin raid has come');
    click(game, { col: card.rect.col + card.rect.cols - 2, row: card.rect.row });
    expect(bannerCard(game)).toBeUndefined();
  });

  it('its buttons do what their keys do: [m] [3] sounds the alarm, Space pauses, Go there goes to the raid', async () => {
    const byKeys = await gameIn('graphics', 't962-keys');
    raid(byKeys);
    byKeys.handleKey(press('m'));
    byKeys.handleKey(press('3'));
    byKeys.render();
    const byClick = await gameIn('graphics', 't962-keys');
    raid(byClick);
    click(byClick, buttonAt(byClick, 'Sound the alarm'));
    expect(alert(byClick)).toBe('hearth');
    expect(alert(byClick)).toBe(alert(byKeys));
    expect(byClick.ui.panel).toBe(byKeys.ui.panel);
    expect(byClick.ui.panel).toBe('military');

    // Pause: the fortress running, the button pauses it; paused, it is hot and does not resume.
    const game = await gameIn('graphics', 't962-pause');
    const partyId = raid(game);
    game.host.setSpeed(1);
    game.render();
    click(game, buttonAt(game, 'Pause'));
    expect(game.host.speed()).toBe(0);

    // Go there: the view goes to the party's leader (or first member shown), marked.
    const again = await gameIn('graphics', 't962-go');
    const id = raid(again);
    const party = again.host.readers.of<ThreatsReader>('18').party(id);
    if (party === undefined) throw new Error('no party');
    again.centerOn(1, 1, again.ui.z);
    again.render();
    click(again, buttonAt(again, 'Go there'));
    const lead = [party.leaderId, ...party.members].map((m) => again.host.readers.entities.get(m, C.Position)).find((p) => p !== undefined);
    expect(lead).toBeDefined();
    expect(again.ui.mark).toEqual({ x: lead?.x, y: lead?.y, z: lead?.z });
    expect(partyId).toBeGreaterThan(0);
  });

  it('dims Sound the alarm while the alert is Hearth', async () => {
    const game = await gameIn('graphics', 't962-hearth');
    raid(game);
    game.host.submit({ type: 'SetAlert', level: 'hearth' });
    game.host.step(1);
    game.render();
    const s = game.uiSurface;
    const alarm = s?.marks.find((m) => m.kind === 'button' && (s.lines()[m.rect.row] ?? '').slice(m.rect.col).includes('Sound the alarm'));
    expect(alarm?.kind === 'button' && alarm.state).toBe('disabled');
  });
});

describe('T-962 the red edges and the raiders\' tags', () => {
  it('tints the map view\'s edges while a raid is on the map, and tags each raider on the view\'s level', async () => {
    const game = await gameIn('graphics', 't962-edges');
    const map = underStockBar(game.compositor.layout.map); // T-1193: the boxes over the map lie under the stock bar.
    // T-1015: the edge is a see-through red wash over the map's picture (a vignette mark), not a ring of cells.
    const vignette = (): UiMark | undefined => marks(game).find((m) => m.kind === 'vignette');
    expect(vignette()).toBeUndefined();
    raid(game, 6);
    expect(vignette()).toEqual({ kind: 'vignette', rect: map, tone: 'danger', depth: GUI_ALERT_EDGE_CELLS });
    expect(game.uiSurface?.cells.glyph[map.row * (game.uiSurface?.cols ?? 0) + map.col + 5]).toBe(GLYPH_MAP_HOLE);
    // Centre on the raiders: their tags show their names.
    const raiders = raidersShown(game.host.readers);
    expect(raiders.length).toBeGreaterThan(0);
    const p = game.host.readers.entities.get(raiders[0] as EntityId, C.Position);
    if (p === undefined) throw new Error('no raider tile');
    game.centerOn(p.x, p.y, p.z);
    game.fortress.banner.close();
    game.render();
    const text = (game.uiSurface?.lines() ?? []).slice(map.row, map.row + map.rows).join('\n');
    expect(text).toMatch(/goblin (warrior|archer|captain)/i);
  });

  it('tints them while the hearth alert stands, with no raid', async () => {
    const game = await gameIn('graphics', 't962-hearth-edge');
    const map = underStockBar(game.compositor.layout.map); // T-1193: the boxes over the map lie under the stock bar.
    expect(marks(game).some((m) => m.kind === 'vignette')).toBe(false);
    game.host.submit({ type: 'SetAlert', level: 'hearth' });
    game.host.step(1);
    game.render();
    expect(marks(game).find((m) => m.kind === 'vignette')?.rect).toEqual(map);
  });

  it('keeps one list of the raiders\' purposes for the interface and the creatures layer', () => {
    expect([...LAYER_PURPOSES].sort()).toEqual([...RAIDER_PURPOSES].sort());
  });
});

describe('T-962 glyph mode is untouched', () => {
  it('draws no banner, edge or tag, and Esc is not taken by a banner', async () => {
    const glyphs = await gameIn('glyphs', 't962-glyphs');
    raid(glyphs);
    expect(marks(glyphs).some((m) => m.kind === 'card')).toBe(false);
    const map = glyphs.compositor.layout.map;
    const top = glyphs.uiSurface?.lines()[map.row] ?? '';
    expect(top).not.toContain('░░░░');
    expect(glyphs.fortress.banner.click(map.col + 2, map.row + 1)).toBe(false);
    expect(glyphs.fortress.banner.close()).toBe(false);
    // A banner draws nothing on a glyph surface and returns the map as it was.
    const s = glyphs.uiSurface;
    if (s === null) throw new Error('no frame');
    const before = s.lines();
    const banner = new RaidBanner();
    expect(banner.draw(s, map, { readers: glyphs.host.readers } as never)).toBe(map);
    expect(s.lines()).toEqual(before);
  });
});

describe('T-962 the Threats panel in graphics mode', () => {
  it("adds the hostiles' portraits, the morale gauge and renown as a bar; every line of the glyph layout stays", async () => {
    const glyph = await gameIn('glyphs', 't962-threats');
    const gfx = await gameIn('graphics', 't962-threats');
    for (const game of [glyph, gfx]) {
      raid(game);
      game.handleKey(press('Esc'));
      game.handleKey(press('t'));
      game.render();
    }
    const side = gfx.compositor.layout.sidebar;
    if (side === null) throw new Error('no sidebar');
    const inSide = (m: UiMark): boolean => m.rect.col >= side.col && m.rect.row >= side.row && m.rect.row < side.row + side.rows;
    expect(marks(glyph).filter((m) => m.kind === 'portrait' || m.kind === 'bar')).toEqual([]);
    const s = gfx.uiSurface;
    if (s === null) throw new Error('no frame');
    // A portrait for each raider shown, two cells square, a name in each one's tooltip.
    const portraits = s.marks.filter((m): m is Extract<UiMark, { kind: 'portrait' }> => m.kind === 'portrait' && inSide(m));
    expect(portraits.length).toBe(raidersShown(gfx.host.readers).length);
    for (const p of portraits) {
      expect(p.rect.cols).toBe(2);
      expect(p.rect.rows).toBe(2);
      expect(s.tooltipAt(p.rect.col, p.rect.row)?.text).toMatch(/goblin/i);
    }
    const bars = s.marks.filter((m): m is Extract<UiMark, { kind: 'bar' }> => m.kind === 'bar' && inSide(m));
    // The morale gauge on the morale row, out of 100, its number and word in the tooltip.
    const lines = s.lines();
    const moraleRow = lines.findIndex((l) => l.includes('Morale:'));
    const gauge = bars.find((b) => b.rect.row === moraleRow);
    expect(gauge?.max).toBe(100);
    expect(s.tooltipAt((gauge?.rect.col ?? 0) + 1, moraleRow)?.text).toMatch(/^Morale \d+ of 100: \w+$/);
    // Renown as a bar under the renown line, while renown can raise the peril.
    const next = gfx.host.readers.of<ThreatsReader>('18').nextPerilRenown();
    if (next !== null) expect(bars.some((b) => b.max === next && b.rect.row === lines.findIndex((l) => l.includes('Renown')) + 1)).toBe(true);
    // Every line of the glyph panel is in the graphics one, in order.
    const panel = (g: Game): string[] => (g.uiSurface?.lines() ?? []).slice(side.row, side.row + side.rows)
      .map((l) => Array.from(l).slice(side.col).join('').replace(/[▓░]{3,}.*$/, '').trim()).filter((l) => l !== '');
    const shown = panel(gfx);
    let k = 0;
    for (const l of panel(glyph)) {
      k = shown.indexOf(l, k);
      expect(k, l).toBeGreaterThanOrEqual(0);
    }
  });
});
