/**
 * T-984: an items row's pile key has a chain and a colour (23 § Graphical mode › The sprite atlas,
 * Fallback): `pile:<id>` → `pile:generic` → the row's own picture and its chain, with the row's glyph
 * and colour as its `item:` key has them.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { ART_MODULES } from '@render/iso/painter';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { GENERIC_PILE_KEY, SpriteKeyTable } from '@render/sprites/keys';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));

describe('T-984 a pile\'s key chain and colour', () => {
  const atlas = SpriteAtlas.build(registry, palette, null, { masks });
  const items = registry.table<{ id: string; stack: number; glyph: string; fg?: string }>('items');

  it('pile:<id> falls back to the generic pile, then to the row\'s own picture and its chain', () => {
    const keys = new SpriteKeyTable(registry);
    expect(keys.chain('pile:cheese')).toEqual(['pile:cheese', GENERIC_PILE_KEY, 'item:cheese', 'item-cat:food/cheese', 'item-cat:food', 'item:generic']);
    expect(keys.row('pile:cheese')).toEqual({ ...keys.row('item:cheese'), shared: keys.chain('pile:cheese').slice(1) });
    // A pile is no content namespace: the coverage counts are the four tables' rows.
    expect(keys.all().some((k) => k.startsWith('pile:'))).toBe(false);
  });

  it('pile:cheese resolves to its own art in cheese_yellow', () => {
    const cheese = atlas.resolve('pile:cheese');
    expect(cheese.coverage).toBe('own');
    expect(cheese.via).toBe('pile:cheese');
    expect(cheese.fg).toBe(palette.color('cheese_yellow'));
    expect(atlas.resolve('pile:cheese').glyph).toBe(atlas.resolve('item:cheese').glyph);
  });

  it('a stackable row with no pile of its own resolves to pile:generic, in its row\'s colour where it names one', () => {
    const bare = items.ids().filter((id) => (items.byId(id)?.stack ?? 1) > 1 && !SPRITES.has(`pile:${id}`));
    expect(bare.length).toBeGreaterThan(0);
    for (const id of bare) {
      const pile = atlas.resolve(`pile:${id}`);
      expect(pile.via, id).toBe(GENERIC_PILE_KEY);
      expect(pile.fg, id).toBe(atlas.resolve(`item:${id}`).fg);
    }
    const coloured = items.ids().find((id) => SPRITES.has(`pile:${id}`) && items.byId(id)?.fg !== undefined && items.byId(id)?.fg !== 'material');
    expect(coloured).toBeDefined();
  });
});
