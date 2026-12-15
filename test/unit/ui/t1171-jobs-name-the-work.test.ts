/**
 * T-1171: on the played fixture four Jobs rows read just "Craft": a craft job was named by its
 * workshop ("Craft carpenter's workshop"), too long for the 16-cell Job column, so the cell fell back
 * to the bare kind. A job made by a recipe is now named by the recipe as Orders names it ("Bed",
 * "Brew drink"), the workshop in the cell's tooltip ("Bed at carpenter's workshop"). And Add order's
 * twin recipe with no workshop said the workshop twice ("Buckler · forge · no forge"): its note names
 * it once (`panels.md` § Jobs, § Add order).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave } from '@app/screenshot';
import { loadContent } from '@content/loader';
import type { Surface } from '@ui/surface';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

async function screen(display: 'graphics' | 'glyphs', keys: string[], size: { width?: number; height?: number } = {}): Promise<Surface> {
  const options = display === 'graphics' ? { registry, font, display, keys, ...size } : { registry, keys };
  const { game } = await screenOfSave(blob, options);
  renderSettled(game);
  return game.uiSurface as Surface;
}

describe('T-1171 Jobs names a recipe\'s job by what it makes', () => {
  for (const display of ['glyphs', 'graphics'] as const) {
    it(`${display}: no row reads a bare "Craft"; the recipe rows name the recipe, the workshop in the tooltip`, async () => {
      // Graphics at 1920 × 1080: at 1280 × 800 the list is cut to end above the corner boxes and scrolls (T-1233).
      const s = await screen(display, ['j'], display === 'graphics' ? { width: 1920, height: 1080 } : {});
      const lines = s.lines();
      const rows = lines.flatMap((line, row) => /│\s+\d\s{2}\S/u.test(line) ? [{ row, job: (line.split('│')[1] ?? '').slice(5, 20).trim() }] : []);
      expect(rows.length).toBeGreaterThan(4);
      expect(rows.filter((r) => r.job === 'Craft')).toEqual([]);
      const recipes = registry.table<{ id: string; name: string }>('recipes');
      const names = new Set(recipes.ids().map((id) => recipes.byId(id)?.name));
      const made = rows.filter((r) => names.has(r.job));
      expect(made.map((r) => r.job)).toEqual(expect.arrayContaining(['Brew drink', 'Bed', 'Stone crafts']));
      const bed = made.find((r) => r.job === 'Bed');
      expect(s.tooltips.some((t) => t.rect.row === bed?.row && t.text === "Bed at carpenter's workshop")).toBe(true);
    }, 180_000);
  }
});

describe('T-1171 Add order names a twin recipe\'s missing workshop once', () => {
  for (const display of ['glyphs', 'graphics'] as const) {
    it(`${display}: "Buckler · no forge", and the built twin still says its workshop`, async () => {
      const s = await screen(display, ['o', 'n', 'b', 'u', 'c']);
      const text = s.lines().join('\n');
      expect(text).toContain('Buckler · no forge');
      expect(text).not.toContain('Buckler · forge · no forge');
      // A graphics card wraps the built twin's name over two lines.
      expect(text).toContain("Buckler · carpenter's");
    }, 180_000);
  }
});
