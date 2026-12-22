/**
 * T-959: portraits and the Units, squads and population lists in graphics mode (24 § Graphical
 * interface › Portraits, › Graphical layouts). A dwarf's portrait is drawn from the looks its map
 * sprite wears; the Units rows keep the glyph rows' words, with a portrait, an activity icon and the
 * mood coloured; glyph mode records no portrait and lays out as it did.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { GlyphAtlas } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette, type Rgb } from '@render/palette';
import { appearanceOf } from '@render/sprites/appearance';
import { dwarfLayers } from '@render/sprites/art/creatures-humanoid';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { dwarfBust, dwarfColors, markPortrait, portraitDrawsPicture, portraitLook, portraitRaster, PORTRAIT_GRID, type PortraitLook } from '@ui/graphical/portraits';
import { guiThemeOf } from '@ui/graphical/theme';
import { drawMilitaryPanel } from '@ui/panels/military';
import { drawPopulationPanel } from '@ui/panels/population';
import { ACTIVITY_ICON_GLYPH, drawUnitsPanel, nameOf } from '@ui/panels/units';
import { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { glyphs, press, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const palette = new Palette(registry);
const gui = guiThemeOf(palette);

async function fortress(seed: string): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed, registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  return g;
}

function surfaceOf(cols: number, rows: number, mode: 'glyphs' | 'graphics'): Surface {
  const cells = new CellBuffer(cols, rows);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = mode;
  return s;
}

/** The colours a raster's opaque pixels take. */
function colours(r: { width: number; height: number; get(x: number, y: number): { c: Rgb; a: number } }): Set<Rgb> {
  const out = new Set<Rgb>();
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.get(x, y).a > 0) out.add(r.get(x, y).c);
  return out;
}

function dwarfLook(name: string, child = false, helm: Rgb | null = null): PortraitLook {
  return { kind: 'dwarf', appearance: appearanceOf(name, 'dwarf'), child, helm };
}

const NAMES = ['Vera Deepmark', 'Halvar Ironfell', 'Rannveig Ambersong', 'Dis Coldeye', 'Modi Steeldelve', 'Ketil Shaleward', 'Snorri Pinesong', 'Ulf Emberaxe', 'Jofrid Amberhelm', 'Orm Ironmantle', 'Sigrid Shalehand', 'Roald Deephelm'];

describe('T-959 the portrait', () => {
  it('is the same for the same name, and differs between names', () => {
    for (const name of NAMES) {
      expect(Array.from(dwarfBust(dwarfLook(name) as Extract<PortraitLook, { kind: 'dwarf' }>, PORTRAIT_GRID).data))
        .toEqual(Array.from(dwarfBust(dwarfLook(name) as Extract<PortraitLook, { kind: 'dwarf' }>, PORTRAIT_GRID).data));
    }
    const distinct = new Set(NAMES.map((n) => Array.from(portraitRaster(dwarfLook(n), 32, 32, gui).data).join(',')));
    expect(distinct.size).toBe(NAMES.length);
  });

  it("wears the map sprite's looks: the skin, clothes and hair of the dwarf's layers", () => {
    for (const name of NAMES) {
      for (const child of [false, true]) {
        const a = appearanceOf(name, 'dwarf');
        const layers = dwarfLayers(a, child);
        const c = dwarfColors(a, child);
        expect(c.skin).toBe(layers[0]?.color);
        expect(c.clothes).toBe(layers[1]?.color);
        expect(c.hair).toBe(layers[layers.length - 1]?.color);
        // The bust is drawn in those colours, at 32 px and at a list row's 16.
        for (const size of [32, 16]) {
          const drawn = colours(dwarfBust(dwarfLook(name, child) as Extract<PortraitLook, { kind: 'dwarf' }>, size));
          expect(drawn.has(c.skin)).toBe(true);
          expect(drawn.has(c.clothes)).toBe(true);
          expect(drawn.has(c.hair)).toBe(true);
        }
      }
    }
  });

  it("reads a dwarf's looks from its name, as its map sprite does, and a helm on its head", async () => {
    const g = await fortress('t959-looks');
    const { readers } = g.host;
    const ids = readers.of<{ list(): EntityId[] }>('10').list();
    for (const id of ids) {
      const look = portraitLook(readers, registry, (row) => palette.color(row), id);
      expect(look?.kind).toBe('dwarf');
      if (look?.kind !== 'dwarf') continue;
      expect(look.appearance).toEqual(appearanceOf(nameOf(g.fortress.ctx, id), 'dwarf'));
      expect(look.helm).toBeNull();
    }
    const helmed = colours(dwarfBust(dwarfLook(NAMES[0] as string, false, 0x123456) as Extract<PortraitLook, { kind: 'dwarf' }>, 32));
    expect(helmed.has(0x123456)).toBe(true);
    expect(colours(dwarfBust(dwarfLook(NAMES[0] as string) as Extract<PortraitLook, { kind: 'dwarf' }>, 32)).has(0x123456)).toBe(false);
  });

  it("is a species' picture for another creature, or its glyph where the species has none", () => {
    expect(portraitDrawsPicture({ kind: 'species', species: 'cow', color: 0x8a5a3a, hostile: false })).toBe(true);
    expect(portraitDrawsPicture({ kind: 'species', species: 'no_such_species', color: 0x8a5a3a, hostile: false })).toBe(false);
    const cow = portraitRaster({ kind: 'species', species: 'cow', color: 0x8a5a3a, hostile: false }, 32, 32, gui);
    const ground = portraitRaster({ kind: 'species', species: 'no_such_species', color: 0x8a5a3a, hostile: false }, 32, 32, gui);
    expect(Array.from(cow.data)).not.toEqual(Array.from(ground.data));
  });

  it('is drawn by the painter over its cells, and a pictureless species keeps its glyph', () => {
    const masks = fontMasks(registry);
    const factory = rasterCanvasFactory(masks);
    const atlas = new GlyphAtlas({ cellPx: 16, chars: glyphs.chars, createCanvas: factory });
    const s = surfaceOf(4, 1, 'graphics');
    s.put(0, 0, glyphs.index('☺'), theme.text, theme.black);
    s.put(2, 0, glyphs.index('h'), theme.text, theme.black);
    const marks: UiMark[] = [
      { kind: 'portrait', rect: { col: 0, row: 0, cols: 1, rows: 1 }, creature: 1, name: 'Vera Deepmark', look: dwarfLook('Vera Deepmark') },
      { kind: 'portrait', rect: { col: 2, row: 0, cols: 1, rows: 1 }, creature: 2, name: '', look: { kind: 'species', species: 'no_such_species', color: theme.text, hostile: false } },
    ];
    const canvas = new RasterCanvas(64, 16, masks);
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, marks, atlas);
    const expected = portraitRaster(dwarfLook('Vera Deepmark'), 16, 16, gui);
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const at = (y * 64 + x) * 4;
        const want = expected.get(x, y).c;
        expect([canvas.data[at], canvas.data[at + 1], canvas.data[at + 2]]).toEqual([(want >> 16) & 255, (want >> 8) & 255, want & 255]);
      }
    }
    // The species with no picture: its glyph in the text colour on the portrait's ground.
    let lit = 0;
    for (let y = 0; y < 16; y += 1) for (let x = 32; x < 48; x += 1) if (canvas.data[(y * 64 + x) * 4] === ((theme.text >> 16) & 255)) lit += 1;
    expect(lit).toBeGreaterThan(5);
  });

  it('records nothing in glyph mode', async () => {
    const g = await fortress('t959-glyph-mark');
    const id = g.host.readers.of<{ list(): EntityId[] }>('10').list()[0] as EntityId;
    const s = surfaceOf(4, 1, 'glyphs');
    markPortrait(s, g.fortress.ctx, { col: 0, row: 0, cols: 1, rows: 1 }, id);
    expect(s.marks).toEqual([]);
  });
});

describe('T-959 the Units list in graphics mode', () => {
  /** The words of a row: its cells' text without the portrait's and the icon's glyphs, single-spaced. */
  const words = (line: string): string => line.replace(/[☺∙►•]/g, ' ').replace(/\s+/g, ' ').trim();

  it("holds the glyph rows' words, with a portrait, an activity icon and the mood coloured", async () => {
    const g = await fortress('t959-units');
    g.handleKey(press('u'));
    const ctx = g.fortress.ctx;
    const rect = { col: 0, row: 0, cols: 33, rows: 40 };
    const glyph = surfaceOf(33, 40, 'glyphs');
    drawUnitsPanel(glyph, rect, g.fortress.units, ctx);
    const gfx = surfaceOf(33, 40, 'graphics');
    drawUnitsPanel(gfx, rect, g.fortress.units, ctx);
    const ids = g.fortress.units.rows(ctx);
    expect(ids.length).toBeGreaterThan(3);
    const portraits = gfx.marks.filter((m) => m.kind === 'portrait');
    const icons = gfx.marks.filter((m) => m.kind === 'icon');
    expect(portraits.map((m) => (m.kind === 'portrait' ? m.creature : 0))).toEqual(ids);
    expect(icons.length).toBe(ids.length);
    expect(glyph.marks.some((m) => m.kind === 'portrait' || m.kind === 'icon')).toBe(false);
    const gl = glyph.lines();
    const gr = gfx.lines();
    for (const m of portraits) {
      const row = m.rect.row;
      // The row's whole name, profession and titles: the same tooltip in both modes.
      expect(gfx.tooltipAt(m.rect.col + 3, row)?.text).toBe(glyph.tooltipAt(1, row)?.text);
      expect(gr[row]?.charAt(m.rect.col)).toBe('☺');
      // Every word of the glyph row is in the graphics row; the name may be shortened in the narrower
      // column ("N. Bronzeaxe"), its whole in the tooltip above.
      const name = nameOf(ctx, (m as Extract<UiMark, { kind: 'portrait' }>).creature);
      const shown = words(gr[row] ?? '').split(' ');
      for (const w of words(gl[row] ?? '').split(' ')) if (!name.split(' ').includes(w) && !w.includes('»') && !w.endsWith('.')) expect(shown).toContain(w);
      expect(shown.join(' ')).toMatch(new RegExp(`^(${name}|${name.charAt(0)}\\. ${name.split(' ').slice(1).join(' ')}|${name.charAt(0)}\\. \\S*»|\\S*»)`));
      // The icon's cell before the activity.
      const icon = icons.find((i) => i.rect.row === row);
      expect(icon !== undefined && icon.kind === 'icon' && icon.sprite.startsWith('icon:')).toBe(true);
      expect(gr[row]?.charAt(icon?.rect.col ?? 0)).toBe(ACTIVITY_ICON_GLYPH);
    }
    // The mood glyph: in the text colour in glyph mode from Fine up, in the good colour in graphics mode.
    const row = (portraits[1] as UiMark).rect.row;
    const icon = icons.find((i) => i.rect.row === row) as UiMark;
    const moodCol = (gr[row] ?? '').lastIndexOf('☺', icon.rect.col);
    const glyphMoodCol = (gl[row] ?? '').lastIndexOf('☺');
    expect(moodCol).toBeGreaterThan(2);
    const at = (sf: Surface, col: number): number => sf.cells.fg[row * 33 + col] as number;
    expect(at(glyph, glyphMoodCol)).toBe(theme.text);
    expect(at(gfx, moodCol)).toBe(theme.good);
  });

  it("puts a portrait on the All tab's glyph cell, and changes nothing else there", async () => {
    const g = await fortress('t959-all');
    g.handleKey(press('u'));
    g.handleKey(press('2'));
    const ctx = g.fortress.ctx;
    const rect = { col: 0, row: 0, cols: 33, rows: 40 };
    const glyph = surfaceOf(33, 40, 'glyphs');
    drawUnitsPanel(glyph, rect, g.fortress.units, ctx);
    const gfx = surfaceOf(33, 40, 'graphics');
    drawUnitsPanel(gfx, rect, g.fortress.units, ctx);
    // The tab row is the tabs' own: in graphics mode each tab has its icon (T-1024).
    expect(gfx.lines().slice(1)).toEqual(glyph.lines().slice(1));
    const portraits = gfx.marks.filter((m) => m.kind === 'portrait');
    expect(portraits.length).toBe(g.fortress.units.creatureRows(ctx).length);
    for (const m of portraits) expect(m.rect.col).toBe(2);
  });

  it("gives a squad's members, its leader and the population their portraits", async () => {
    const g = await fortress('t959-squads');
    const ctx = g.fortress.ctx;
    const ids = g.host.readers.of<{ list(): EntityId[] }>('10').list();
    g.host.submit({ type: 'CreateSquad', name: 'The Hearthguard' });
    g.host.step(1);
    const squad = g.host.readers.of<{ squads(): { id: EntityId }[] }>('16').squads()[0];
    expect(squad).toBeDefined();
    g.host.submit({ type: 'SetSquadMembers', squadId: squad?.id as EntityId, members: ids.slice(0, 3) });
    g.host.submit({ type: 'SetSquadLeader', squadId: squad?.id as EntityId, leaderId: ids[0] as EntityId });
    g.host.step(1);
    g.handleKey(press('m'));
    const rect = { col: 0, row: 0, cols: 33, rows: 48 };
    const gfx = surfaceOf(33, 48, 'graphics');
    drawMilitaryPanel(gfx, rect, g.fortress.military, ctx);
    const glyph = surfaceOf(33, 48, 'glyphs');
    drawMilitaryPanel(glyph, rect, g.fortress.military, ctx);
    const marked = gfx.marks.filter((m) => m.kind === 'portrait').map((m) => (m.kind === 'portrait' ? m.creature : 0));
    // The leader, then the three members in order.
    expect(marked).toEqual([ids[0], ...ids.slice(0, 3)]);
    expect(glyph.marks.some((m) => m.kind === 'portrait')).toBe(false);
    for (const id of ids.slice(0, 3)) expect(gfx.lines().join('\n')).toContain((g.host.readers.entities.get(id, C.Creature)?.name ?? '').split(' ')[0]);

    const pop = surfaceOf(33, 30, 'graphics');
    drawPopulationPanel(pop, { col: 0, row: 0, cols: 33, rows: 30 }, ctx);
    const faces = pop.marks.filter((m) => m.kind === 'portrait');
    expect(faces.map((m) => (m.kind === 'portrait' ? m.creature : 0))).toEqual(ids);
    expect(pop.tooltipAt(faces[0]?.rect.col ?? 0, faces[0]?.rect.row ?? 0)?.text).toBe(nameOf(ctx, ids[0] as EntityId));
    // Every line of the glyph panel is in the graphics panel, below the portraits.
    const popGlyph = surfaceOf(33, 30, 'glyphs');
    drawPopulationPanel(popGlyph, { col: 0, row: 0, cols: 33, rows: 30 }, ctx);
    const lines = pop.lines().map((l) => l.trimEnd());
    for (const line of popGlyph.lines().map((l) => l.trimEnd()).filter((l) => l !== '')) expect(lines).toContain(line);
  });
});
