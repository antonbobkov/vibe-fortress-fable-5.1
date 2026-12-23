/**
 * Engraving quality: `03` § Tile transitions, `engrave`: "quality from the engraver's skill is
 * stored in a side table". The roll is 12's quality roll (`algorithms/economy.md` `rollQuality`),
 * the one rule the specification has for quality from skill (D-058): this is 12's function, so an
 * engraving, a plant's and a workshop's item roll by one formula.
 */

export { rollQuality } from '@systems/workshops/quality';
