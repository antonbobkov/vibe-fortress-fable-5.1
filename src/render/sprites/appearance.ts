/**
 * A creature's looks (23 § Graphical mode › The sprite atlas): its hair, beard, skin and clothing,
 * each an index into the art's choices, hashed from its name and species. The map sprite and the
 * portrait read the same looks, so a dwarf is recognisable in both.
 *
 * A pure hash of the text: no random stream, nothing saved, the same looks on every load.
 */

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
