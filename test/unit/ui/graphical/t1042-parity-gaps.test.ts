/**
 * T-1042: six small gaps from the graphics parity audit (24 § Graphical interface). The creature
 * view's pinned lines beside the portrait wrap rather than cut; the raid banner's party line wraps
 * onto a second row, the banner growing by it; the Animals panel's Fed meters are bars; a `Number`'s
 * `[-]` or `[+]` at its bound is a disabled button with a key cap; the world map's Legend names each
 * civilization's home, its glyph in glyph mode and its picture in graphics mode.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import type { ThreatsReader } from '@systems/threats';
import { generate } from '@systems/worldgen';
import { drawCreatureView, LookScroll } from '@ui/panels/look';
import { identityLine, PORTRAIT_COLS } from '@ui/panels/look-dwarf';
import type { WorldMapScreen } from '@ui/screens/world_map';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { numberField } from '@ui/widgets';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { computeLayout } from '@render/cellbuffer';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../../scenarios/test-world';
import { keymap, registry, strings, surface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';
import { underStockBar } from '@ui/stock-bar';

const masks = fontMasks(registry);
type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const marksOf = <K extends UiMark['kind']>(s: Surface, kind: K): Of<K>[] => s.marks.filter((m): m is Of<K> => m.kind === kind);

function newGame(mode: 'glyphs' | 'graphics', seed: string): Game {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

function frame(game: Game): Surface {
  game.render();
  const s = game.uiSurface;
  if (s === null) throw new Error('no frame');
  return s;
}

describe('T-1042 six small gaps from the parity audit', () => {
  it('(1) a pinned line too long beside the portrait wraps under itself in graphics mode, whole; glyph mode is unchanged', async () => {
    const game = newGame('glyphs', 't1042-pinned');
    await game.start({ embark: 'default' });
    game.host.step(2);
    const ctx = game.fortress.ctx;
    const dwarf = ctx.readers.of<{ list(): EntityId[] }>('10').list()[0] as EntityId;
    const line = identityLine(ctx.readers, ctx.registry, ctx.strings, dwarf);
    // Wide enough for the line in glyph mode, too narrow beside the portrait (a view of 16 columns or more has one).
    const cols = Math.max(16, Array.from(line).length + 2);
    expect(Array.from(line).length).toBeGreaterThan(cols - 2 - PORTRAIT_COLS - 1);
    const draw = (mode: 'glyphs' | 'graphics'): Surface => {
      const s = surface(cols, 40);
      s.mode = mode;
      drawCreatureView(s, { col: 0, row: 0, cols, rows: 40 }, ctx.readers, ctx.registry, ctx.strings, dwarf, ctx.readers.entities.get(dwarf, C.Position)?.z ?? 0, new LookScroll());
      return s;
    };
    const glyph = draw('glyphs');
    expect(glyph.lines()[0]?.trim()).toBe(line);
    const gfx = draw('graphics');
    const top = gfx.lines().slice(0, 3).map((l) => Array.from(l).slice(1 + PORTRAIT_COLS).join('').trim());
    expect(top.join(' ')).toContain(line.split(' ').slice(-2).join(' '));
    expect(top.some((l) => l.includes('»'))).toBe(false);
    // The separator stands under the wrapped lines, as in a view whose lines fit.
    expect(gfx.lines().findIndex((l) => l.includes('─'))).toBeGreaterThan(glyph.lines().findIndex((l) => l.includes('─')));
  }, 60000);

  it('(2) the raid banner\'s party line wraps onto a second row with the sidebar open, and holds the morale', async () => {
    const game = newGame('graphics', 't1042-banner');
    await game.start({ embark: 'default' });
    game.host.step(20);
    game.fortress.openPanel('units');
    const world = game.host.world;
    const rng = world.rngFor('18');
    const { partyId, pendingSpawns } = arriveParty(world as never, registry, rng, 'raid', 'gloam', 7, 'e', world.readers.calendar.tick, 0, 1, false);
    for (const p of pendingSpawns) spawnHostileMember(world as never, registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
    game.host.step(1);
    const s = frame(game);
    // T-1193: the banner lies under the stock bar; T-1222: left of a panel laid over the map.
    const layout = game.compositor.layout;
    const under = underStockBar(layout.map);
    const map = layout.over === true && layout.sidebar !== null ? { ...under, cols: layout.sidebar.col - under.col } : under;
    const card = marksOf(s, 'card').find((m) => m.tone === 'danger' && m.rect.row === map.row + 1 && m.rect.cols === map.cols - 2);
    expect(card).toBeDefined();
    const rows = s.lines().slice((card as Of<'card'>).rect.row + 1, (card as Of<'card'>).rect.row + 3).map((l) => Array.from(l).slice(map.col + 3, map.col + map.cols - 2).join('').trim());
    const morale = game.host.readers.of<ThreatsReader>('18').moraleWord(partyId);
    expect(rows.join(' ')).toContain(morale);
    expect(rows[0]?.endsWith('»')).toBe(false);
    // The buttons stand under the party's two rows.
    const buttons = marksOf(s, 'button').filter((m) => m.rect.row > (card as Of<'card'>).rect.row && m.rect.row < (card as Of<'card'>).rect.row + (card as Of<'card'>).rect.rows);
    expect(Math.min(...buttons.map((m) => m.rect.row))).toBe((card as Of<'card'>).rect.row + 3);
  }, 60000);

  it('(3) the Animals panel records a bar over each Fed meter in graphics mode, none in glyph mode', () => {
    const z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't1042-animals', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: () => {},
      speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels,
      announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    const f = new FortressScreen(host, keymap, strings);
    const cow = w.spawnTame('cow', w.index(20, 20, z));
    w.spawnTame('goat', w.index(21, 20, z));
    w.spawnTame('dog', w.index(22, 20, z));
    w.game.world.entities.add(cow, C.Tame, { ...w.game.world.entities.get(cow, C.Tame)!, condition: 100 });
    f.openPanel('animals');
    const draw = (mode: 'glyphs' | 'graphics'): Surface => {
      const s = surface(36, 30);
      s.mode = mode;
      drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 30 }, f.animals, f.ctx);
      return s;
    };
    const glyph = draw('glyphs');
    const meters = glyph.lines().filter((l) => /[▓░]{3}/u.test(l)).length;
    expect(meters).toBe(2);
    const gfx = draw('graphics');
    const bars = marksOf(gfx, 'bar');
    expect(bars).toHaveLength(meters);
    for (const bar of bars) {
      expect([bar.max, bar.tone, bar.rect.cols]).toEqual([3, 'need', 3]);
      const cells = Array.from(gfx.lines()[bar.rect.row] ?? '').slice(bar.rect.col, bar.rect.col + 3).join('');
      expect(cells).toBe(`${'▓'.repeat(bar.value)}${'░'.repeat(3 - bar.value)}`);
    }
    expect(bars.map((b) => b.value).sort()).toEqual([0, 3]);
    expect(marksOf(glyph, 'bar')).toEqual([]);
  });

  it('(4) a Number at its bound records its [-] or [+] as a disabled button with a key cap', () => {
    const s = surface(20, 1);
    numberField(s, 0, 0, 0, () => undefined, { min: 0, max: 0 });
    expect(s.lines()[0]?.startsWith('[-] 0 [+]')).toBe(true);
    expect(marksOf(s, 'button').map((m) => [m.rect.col, m.rect.cols, m.state, m.key])).toEqual([[0, 3, 'disabled', '-'], [6, 3, 'disabled', '+']]);
    expect(marksOf(s, 'keycap').map((m) => [m.rect.col, m.rect.cols])).toEqual([[0, 3], [6, 3]]);
    expect(s.hits).toEqual([]);
    const open = surface(20, 1);
    numberField(open, 0, 0, 1, () => undefined, { min: 0, max: 2 });
    expect(marksOf(open, 'button')).toEqual([]);
    expect(open.hits).toHaveLength(2);
  });

  it('(5) the world map\'s Legend has a row per civilization with a home, in both modes', async () => {
    const civs = registry.table<{ id: string; name: string }>('civilizations');
    for (const mode of ['glyphs', 'graphics'] as const) {
      const spy = vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
      const game = newGame(mode, 't1042-world');
      await game.showMainMenu();
      const world = generate('t965-world', 64, game.registry);
      game.openWorldMap(world);
      (game.topScreen as WorldMapScreen).toggle('legend');
      const s = frame(game);
      spy.mockRestore();
      const lines = s.lines();
      for (const civ of civs.ids()) {
        const words = strings.get('ui.worldmap.legend_home', { civ: civs.byId(civ)?.name ?? civ });
        const row = lines.findIndex((l) => l.includes(words));
        expect(row, `${mode} ${civ}`).toBeGreaterThan(0);
        const icon = s.marks.find((m) => m.kind === 'icon' && m.rect.row === row && m.sprite === `world:home/${civ}`);
        expect(icon !== undefined, `${mode} ${civ}`).toBe(mode === 'graphics');
      }
    }
  }, 60000);
});
