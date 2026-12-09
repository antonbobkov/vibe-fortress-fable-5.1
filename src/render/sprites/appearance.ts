/**
 * A creature's looks (23 § Graphical mode › The sprite atlas): its hair, beard, skin and clothing,
 * each an index into the art's choices, hashed from its name and species. The map sprite and the
 * portrait read the same looks, so a dwarf is recognisable in both.
 *
 * A pure hash of the text: no random stream, nothing saved, the same looks on every load. The
 * dwarf's colours and styles live here beside the looks, so the portraits need no art module for
 * them; the humanoid art (`art/creatures-humanoid.ts`) draws its layers in the same colours.
 */

import type { Rgb } from '../palette';

/**
 * How many drawings of each part the art has to choose from: the dwarf body's hair and beard
 * styles, its skins and its clothes. The art that draws them owns these counts.
 */
export const APPEARANCE_CHOICES: Readonly<{ hair: number; beard: number; skin: number; clothing: number }> = Object.freeze({ hair: 6, beard: 6, skin: 4, clothing: 6 });

export interface Appearance {
  readonly hair: number;
  readonly beard: number;
  readonly skin: number;
  readonly clothing: number;
}

/** FNV-1a over the UTF-16 code units of a string, then a final avalanche. */
function hashText(text: string, salt: number): number {
  let h = (0x811c9dc5 ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The looks of a creature named `name` of `species`. */
export function appearanceOf(name: string, species: string): Appearance {
  const text = `${species}\u0000${name}`;
  const pick = (salt: number, of: number): number => hashText(text, salt) % of;
  return {
    hair: pick(1, APPEARANCE_CHOICES.hair),
    beard: pick(2, APPEARANCE_CHOICES.beard),
    skin: pick(3, APPEARANCE_CHOICES.skin),
    clothing: pick(4, APPEARANCE_CHOICES.clothing),
  };
}

/** The skin tones of `appearanceOf`'s `skin` choice. */
export const DWARF_SKINS: readonly Rgb[] = [0xf4d0aa, 0xe0ac80, 0xb47c50, 0x7c5438];
/** The clothing colours of `appearanceOf`'s `clothing` choice. */
export const DWARF_CLOTHES: readonly Rgb[] = [0x6a7a3a, 0x8a4a2a, 0x3e5a8a, 0x7a4a7a, 0x9a8a5a, 0x6a6a6a];
/** The hair colours, chosen from the looks by {@link dwarfHairColor}. */
export const DWARF_HAIR: readonly Rgb[] = [0x2a201a, 0x4e2e18, 0xc8641e, 0xe8c870, 0xd8d4cc, 0x8a2a18];
/** The hair and beard styles: one sprite each. */
export const DWARF_HAIR_STYLES = ['bald', 'crop', 'long', 'bun', 'braids', 'flattop'] as const;
export const DWARF_BEARD_STYLES = ['short', 'full', 'long', 'forked', 'braided', 'chops'] as const;

/** A dwarf's hair colour: from its looks, so the map sprite and the portrait agree. */
export function dwarfHairColor(a: Appearance): Rgb {
  return DWARF_HAIR[(a.hair * 5 + a.beard * 3 + a.skin) % DWARF_HAIR.length] as Rgb;
}

/** A dwarf's skin, clothes and hair (and beard) colours: those its map sprite's layers wear. */
export interface DwarfColors {
  readonly skin: Rgb;
  readonly clothes: Rgb;
  readonly hair: Rgb;
}

/** A dwarf's colours from its looks: a child's are an adult's of the same looks. */
export function dwarfColors(a: Appearance): DwarfColors {
  return {
    skin: DWARF_SKINS[a.skin % DWARF_SKINS.length] as Rgb,
    clothes: DWARF_CLOTHES[a.clothing % DWARF_CLOTHES.length] as Rgb,
    hair: dwarfHairColor(a),
  };
}
