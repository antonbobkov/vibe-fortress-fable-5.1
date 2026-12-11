/**
 * T-1038: Help's Legend shows the map's pictures in graphics mode (`ui-screens/panels.md` § Help; 24
 * § Graphical interface › Graphical layouts). Each Terrain and Fluids row shows the terrain or fluids
 * layer's own picture in its glyph's cell; a Cut section after Terrain shows the cut of stone, of each
 * material class the cut hatches and the undiscovered block; the Overlays rows show the overlay's
 * icon, and the designation, zone, ghost and hostile-ring pictures follow them. The words are glyph
 * mode's, plus the Cut section's and those picture rows'. Glyph mode's Legend is unchanged.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { CUT_COLOR, CUT_TINT, mix } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';
import { TILE_REFINEMENTS } from '@render/sprites/art/tiles';
import { CUT_LEGEND, helpGlyphRows, helpPictureRows, type HelpRow } from '@ui/panels/help';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { glyphs, palette, registry, strings } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const charOf = (glyph: number): string => glyphs.char(glyph);
const masks = fontMasks(registry);

async function legend(mode: 'glyphs' | 'graphics'): Promise<{ game: Game; s: Surface; box: Rect }> {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1038-legend', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  await game.start({ embark: 'none' });
  game.fortress.openPanel('help');
  game.fortress.help.setTab(1);
  game.render();
  const s = game.uiSurface;
  if (s === null) throw new Error('no frame');
  return { game, s, box: game.compositor.layout.sidebar as Rect };
}

const icons = (s: Surface, box: Rect): Extract<UiMark, { kind: 'icon' }>[] =>
  s.marks.filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon' && m.rect.col >= box.col && m.rect.row > box.row && m.rect.col < box.col + box.cols);

describe('T-1038 Help\'s Legend shows the map\'s pictures', () => {
  const glyph = helpGlyphRows(registry, charOf, strings);
  const pictures = helpPictureRows(registry, charOf, strings);
  const title = (id: string): string => strings.get(`ui.help.legend.heading.${id}`);
  const section = (rows: readonly HelpRow[], id: string): HelpRow[] => rows.filter((r) => r.category === title(id) && r.heading !== true);

  it('every Terrain and Fluids row has a picture per glyph, each a sprite of its own', () => {
    // T-1050: graphics mode's Terrain ends with the open-air row, which is not glyph mode's.
    const openAir = `∙  ${strings.get('ui.help.legend.open_air')}`;
    for (const id of ['terrain', 'fluids']) {
      const rows = section(pictures, id).filter((r) => r.text !== openAir);
      expect(rows.length).toBe(section(glyph, id).length);
      for (const row of rows) {
        expect(row.pictures?.length, row.text).toBeGreaterThan(0);
        for (const p of row.pictures ?? []) {
          expect(SPRITES.has(p.sprite), p.sprite).toBe(true);
          // The picture stands where a glyph of the row stands, before its words.
          expect(p.at).toBeLessThan(row.text.indexOf('  '));
          expect(Array.from(row.text)[p.at]).not.toBe(' ');
        }
      }
    }
  });

  it('a Cut section after Terrain: stone, one row per class the cut hatches, and the undiscovered block', () => {
    expect([...CUT_LEGEND].sort()).toEqual([...(TILE_REFINEMENTS.get('tile:cut/section') ?? [])].sort());
    const headings = pictures.filter((r) => r.heading === true).map((r) => r.text);
    expect(headings.slice(0, 3)).toEqual([title('terrain'), title('cut'), title('fluids')]);
    const cut = section(pictures, 'cut');
    expect(cut.map((r) => r.pictures?.[0]?.sprite)).toEqual(['tile:cut/section', ...CUT_LEGEND.map((by) => `tile:cut/section/${by}`), 'tile:undiscovered/rough']);
    for (const row of cut) expect(SPRITES.has(row.pictures?.[0]?.sprite as string)).toBe(true);
    expect(section(glyph, 'cut')).toEqual([]);
  });

  it('its words are glyph mode\'s, plus the Cut section\'s and the overlay pictures\' rows', () => {
    const glyphTexts = glyph.map((r) => r.text);
    const added = pictures.filter((r) => !glyphTexts.includes(r.text));
    expect(pictures.filter((r) => glyphTexts.includes(r.text)).map((r) => r.text)).toEqual(glyphTexts);
    expect(added.every((r) => r.category === title('cut') || r.category === title('overlays') || r.text === `∙  ${strings.get('ui.help.legend.open_air')}`)).toBe(true);
    const overlays = added.filter((r) => r.category === title('overlays')).map((r) => r.pictures?.[0]?.tint);
    expect(overlays).toEqual(expect.arrayContaining(['des_dig', 'des_channel', 'des_stairs', 'des_chop', 'zone_stockpile', 'ghost_ok', 'ghost_bad', 'hostile']));
    expect(added.find((r) => r.pictures?.[0]?.tint === 'des_dig')?.text).toBe(`∙  ${strings.get('ui.help.legend.designated', { tools: `${strings.get('ui.tool.designate.dig')}, ${strings.get('ui.tool.designate.harvest_ice')}` })}`);
  });

  it('graphics: the panel records the pictures in the glyphs\' cells, tinted as the map tints them; glyph mode records none', async () => {
    const gfx = await legend('graphics');
    // T-1010: the map's pictures take two lines a row, so the Cut section is on a later page.
    const marks = icons(gfx.s, gfx.box);
    gfx.game.fortress.help.page(1);
    gfx.game.render();
    const s = gfx.game.uiSurface as Surface;
    marks.push(...icons(s, gfx.box));
    const sprites = marks.map((m) => m.sprite);
    expect(sprites).toEqual(expect.arrayContaining(['tile:wall/rough', 'tile:floor/rough', 'tile:stair/up', 'tile:cut/section']));
    const wall = marks.find((m) => m.sprite === 'tile:wall/rough') as Extract<UiMark, { kind: 'icon' }>;
    expect(wall.anim).toBe('top');
    // The cut of stone takes the cut's colour leaned toward the first stone's.
    const stone = registry.table<{ id: string; class?: string; color: string }>('materials');
    const first = [...stone.ids()].map((id) => stone.byId(id)).find((r) => r?.class === 'stone');
    const cut = marks.find((m) => m.sprite === 'tile:cut/section') as Extract<UiMark, { kind: 'icon' }>;
    expect(s.cells.fg[cut.rect.row * s.cols + cut.rect.col]).toBe(mix(CUT_COLOR, palette.color(first?.color as string), CUT_TINT));
    const plain = await legend('glyphs');
    const mapPictures = (m: Extract<UiMark, { kind: 'icon' }>): boolean => /^(tile|fluid|fx|plant|icon:legend|icon:overlay)[:/]/.test(m.sprite);
    expect(marks.filter(mapPictures).length).toBeGreaterThan(20);
    expect(icons(plain.s, plain.box).filter(mapPictures)).toEqual([]);
  }, 60000);
});
