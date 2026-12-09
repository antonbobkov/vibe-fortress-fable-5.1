/**
 * T-992: the dwarf look colours live beside `appearanceOf` (`render/sprites/appearance.ts`), so the
 * portraits' colours need no art module; the humanoid art's layers wear the same colours.
 */
import { describe, expect, it } from 'vitest';
import * as appearance from '@render/sprites/appearance';
import { APPEARANCE_CHOICES, appearanceOf, dwarfColors } from '@render/sprites/appearance';
import * as humanoid from '@render/sprites/art/creatures-humanoid';

describe('T-992 the dwarf look colours beside appearanceOf', () => {
  it('defines the colours and styles in appearance.ts, which the art re-exports', () => {
    for (const name of ['DWARF_SKINS', 'DWARF_CLOTHES', 'DWARF_HAIR', 'DWARF_HAIR_STYLES', 'DWARF_BEARD_STYLES', 'dwarfHairColor'] as const) {
      expect(appearance[name]).toBeDefined();
      expect(humanoid[name]).toBe(appearance[name]);
    }
    expect(appearance.DWARF_SKINS.length).toBe(APPEARANCE_CHOICES.skin);
    expect(appearance.DWARF_CLOTHES.length).toBe(APPEARANCE_CHOICES.clothing);
    expect(appearance.DWARF_HAIR_STYLES.length).toBe(APPEARANCE_CHOICES.hair);
    expect(appearance.DWARF_BEARD_STYLES.length).toBe(APPEARANCE_CHOICES.beard);
  });

  it("gives every look the colours of the dwarf's layers, adult and child", () => {
    for (let i = 0; i < 200; i += 1) {
      const a = appearanceOf(`Urist ${i}`, 'dwarf');
      const c = dwarfColors(a);
      for (const child of [false, true]) {
        const layers = humanoid.dwarfLayers(a, child);
        expect(layers[0]?.color).toBe(c.skin);
        expect(layers[1]?.color).toBe(c.clothes);
        expect(layers[layers.length - 1]?.color).toBe(c.hair);
      }
    }
  });
});
