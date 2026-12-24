/**
 * What the embark screen shows about a party and its presets at a glance, and how its find fields
 * match: `04-implementation/ui-screens/embark.md` § Finding things. Pure functions of content
 * rows, so the screen and its tests read the same text.
 *
 * And the pictures its lists put before their rows in graphics mode (24 § Graphical interface ›
 * Screens outside the fortress): a line's item or creature, a dwarf's portrait.
 */

import type { EntityId } from '@core/types';
import type { Registry } from '@core/registry';
import { appearanceOf } from '@render/sprites/appearance';
import { PORTRAIT_DWARF_SPECIES } from '../graphical/portraits';
import type { Rgb } from '@render/palette';
import type { Surface } from '../surface';

/** A skill as the lists name it. */
export interface NamedSkill {
  readonly id: string;
  readonly name: string;
}

/**
 * A dwarf's skills, highest first (ties in the skill list's order), as `Mining 5, Building 3, Axe
 * 2`, fitted to `width`: skills that do not fit are counted at the end (`Masonry 5, Mechanics 3
 * +1`). Empty when the dwarf has none.
 */
export function skillSummary(levels: Readonly<Record<string, number>>, skills: readonly NamedSkill[], width: number): string {
  const order = new Map(skills.map((s, k) => [s.id, k]));
  const named = Object.entries(levels)
    .filter(([id, level]) => level > 0 && order.has(id))
    .sort((a, b) => b[1] - a[1] || (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0))
    .map(([id, level]) => `${skills[order.get(id) ?? 0]?.name ?? id} ${level}`);
  for (let shown = named.length; shown > 0; shown -= 1) {
    const rest = named.length - shown;
    const text = named.slice(0, shown).join(', ') + (rest > 0 ? ` +${rest}` : '');
    if (Array.from(text).length <= width) return text;
  }
  return named.length === 0 ? '' : (named[0] as string);
}

/**
 * A preset's one-line description: each dwarf's main skill (its highest, on a tie the one the
 * preset names first), the same skill counted once (`Mining x2·Woodcutting·Masonry`).
 */
export function presetSummary(skills: readonly { dwarf: number; skill: string; level: number }[], named: readonly NamedSkill[]): string {
  const order = new Map(named.map((s, k) => [s.id, k]));
  const best = new Map<number, { skill: string; level: number }>();
  for (const s of skills) {
    const was = best.get(s.dwarf);
    if (was === undefined || s.level > was.level) best.set(s.dwarf, { skill: s.skill, level: s.level });
  }
  const counts = new Map<string, number>();
  for (const dwarf of [...best.keys()].sort((a, b) => a - b)) {
    const skill = (best.get(dwarf) as { skill: string }).skill;
    counts.set(skill, (counts.get(skill) ?? 0) + 1);
  }
  return [...counts].map(([id, n]) => {
    const name = named[order.get(id) ?? -1]?.name ?? id;
    return n > 1 ? `${name} x${n}` : name;
  }).join('·');
}

/** Whether a find field's text matches a row: every word of it is in the row's name or its group's, in any order and case. */
export function findMatches(needle: string, ...haystack: readonly string[]): boolean {
  const text = haystack.join(' ').toLowerCase();
  return needle.trim().toLowerCase().split(/\s+/).every((w) => text.includes(w));
}

/**
 * The grey of a row that is not chosen (`ui-screens/embark.md` § Choosing): the theme's dim. On the
 * brass of a graphics row with the focus that grey could not be read, so there it is a lighter one,
 * still well under the white of a chosen row.
 */
export function offColour(s: Surface, focused: boolean): Rgb {
  const { dim, text } = s.theme;
  if (!focused || s.mode !== 'graphics') return dim;
  const part = (shift: number): number => {
    const from = (dim >> shift) & 255;
    return Math.round(from + (((text >> shift) & 255) - from) * OFF_ON_BRASS) << shift;
  };
  return part(16) | part(8) | part(0);
}

/** How far the grey of a focused row that is not chosen goes from dim to the text's white. */
const OFF_ON_BRASS = 0.6;

/**
 * A skill's levels as `boxes` boxes, those it has filled, each a press of its own (`choose` gets the
 * box, from 1): `▓` and `·` cells, in graphics mode a row of pips.
 */
export function levelBoxes(s: Surface, col: number, row: number, level: number, boxes: number, choose: (box: number) => void): void {
  if (boxes <= 0) return;
  s.mark({ kind: 'bar', rect: { col, row, cols: boxes, rows: 1 }, value: Math.min(level, boxes), max: boxes, tone: 'value', pips: boxes });
  for (let k = 0; k < boxes; k += 1) {
    const on = k < level;
    s.put(col + k, row, s.glyphs.index(on ? '▓' : '·'), on ? s.theme.value : s.theme.dim, s.theme.black);
    s.hit({ col: col + k, row, cols: 1, rows: 1 }, () => choose(k + 1));
  }
}

// ---------- graphics mode ----------

interface PictureRow {
  readonly id: string;
  readonly glyph?: string;
  readonly fg?: string;
  readonly color?: string;
}

/** What an embark line shows: an animal its species, anything else its item in its material's colour. */
export interface LinePicture {
  /** The atlas key: `creature:<species>` or `item:<item>`. */
  readonly sprite: string;
  /** The glyph under the picture: what shows when the key has no art. */
  readonly glyph: string;
  /** Its colour's palette row: the species' or the material's, which tints a picture drawn in greys. */
  readonly color: string;
}

/** The picture of a catalog line or an Items tab line, or null when its rows are unknown. */
export function linePicture(registry: Registry, line: { readonly species?: string; readonly item?: string; readonly material?: string }): LinePicture | null {
  if (line.species !== undefined) {
    const row = registry.table<PictureRow>('creatures').byId(line.species);
    return row === undefined ? null : { sprite: `creature:${row.id}`, glyph: row.glyph ?? '?', color: row.fg ?? 'text' };
  }
  if (line.item === undefined) return null;
  const item = registry.table<PictureRow>('items').byId(line.item);
  if (item === undefined) return null;
  const material = line.material === undefined ? undefined : registry.table<PictureRow>('materials').byId(line.material);
  return { sprite: `item:${item.id}`, glyph: item.glyph ?? '?', color: material?.color ?? 'text' };
}

/**
 * A line's picture after its `▶` (graphics mode only), `side` cells square (one, or two where the
 * line is two rows tall): the glyph in its colour in the first cell, which tints the picture and
 * stands in for one with no art, and the icon over the cells; `faded` when the line is not chosen.
 */
export function markLinePicture(s: Surface, col: number, row: number, picture: LinePicture | null, side = 1, faded = false): void {
  if (s.mode !== 'graphics' || picture === null || !s.inside(col, row)) return;
  s.put(col, row, s.glyphs.index(picture.glyph), s.color(picture.color), s.theme.black);
  s.mark({ kind: 'icon', rect: { col, row, cols: side, rows: side }, sprite: picture.sprite, ...(faded ? { faded } : {}) });
}

/** A party dwarf's portrait, one cell (graphics mode only): its looks hashed from its name, as the dwarf it becomes. */
export function markDwarfPortrait(s: Surface, col: number, row: number, name: string): void {
  if (s.mode !== 'graphics' || !s.inside(col, row)) return;
  const look = { kind: 'dwarf' as const, appearance: appearanceOf(name, PORTRAIT_DWARF_SPECIES), child: false, helm: null };
  s.mark({ kind: 'portrait', rect: { col, row, cols: 1, rows: 1 }, creature: 0 as EntityId, name, look });
}

/** A drawn row of a list (graphics mode only): brass when it is the list's selection with the focus, as glyph mode inverts it. */
export function markRow(s: Surface, rect: { col: number; row: number; cols: number; rows: number }, selected: boolean): void {
  if (s.mode !== 'graphics') return;
  s.mark({ kind: 'row', rect, selected, marked: false });
}
