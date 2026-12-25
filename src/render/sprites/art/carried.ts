/**
 * T-1106: what a creature carries, drawn in its hands or on its shoulder (23 § Graphical mode ›
 * Creatures, The sprite atlas): a body across the arms, a sack, a barrel, a log or a long thing on
 * the shoulder, a crate, a block or a bundle in the hands.
 *
 * A thing on the floor is drawn at the size of a tile; in a dwarf's hands it is a third of that, so
 * a carried thing is drawn by its kind at hand size ({@link carryKeyOf}, by its items row's category),
 * in neutral greys its colour tints (the row's own, else its material's), not as its floor picture.
 * A body is drawn in three layers like a dwarf's (`carry:body/skin`, `/clothes`, `/hair`), each
 * tinted by the dead dwarf's looks drawn toward grey, its pallor; any other corpse is a limp carcass
 * in its species' colour drawn toward grey.
 *
 * Each picture is one drawing facing right, which the atlas mirrors for the facings to the left;
 * its anchor is the point it is held by: the middle of its underside, which the creatures layer
 * puts at the carrier's hands or on its shoulder ({@link CARRY_PLACE}). Classic style: whole
 * pixels, a lit left side, a one-pixel dark outline round the whole picture.
 */

import { grey, OUTLINE_COLOR, type Raster, type Rgb } from '../raster';
import { defineSprite } from '../registry';

/** Where a carried picture is held: before the body at the hands, or up on the shoulder; an animal's load is on its back. */
export type CarryPlace = 'hands' | 'shoulder' | 'back';

/** A dead dwarf carried across the arms, by layer, bottom first; each tinted by its looks' colour in its pallor. */
export const CARRY_BODY_KEYS = { skin: 'carry:body/skin', clothes: 'carry:body/clothes', hair: 'carry:body/hair' } as const;

/** Any other corpse carried: a limp carcass in its species' colour. */
export const CARRY_CARCASS_KEY = 'carry:carcass';

/** Everything else carried that no kind names. */
export const CARRY_BUNDLE_KEY = 'carry:bundle';

/** A pan of embers on its way to a new hearth (14 § Carry the hearth), in its own colours. */
export const CARRY_EMBERS_KEY = 'carry:embers';

/** The kinds of carried things by items category, the longest path that matches first. */
const BY_CATEGORY: Readonly<Record<string, string>> = Object.freeze({
  'container/bag': 'carry:sack',
  'container/barrel': 'carry:barrel',
  'container/pot': 'carry:barrel',
  'powder/keg': 'carry:barrel',
  'powder/oil': 'carry:barrel',
  drink: 'carry:barrel',
  container: 'carry:crate',
  furniture: 'carry:crate',
  'powder/blasting': 'carry:sack',
  'powder/wet': 'carry:sack',
  farm: 'carry:sack',
  seed: 'carry:sack',
  'food/plant/processed': 'carry:sack',
  'food/salt': 'carry:sack',
  'stone/soil': 'carry:sack',
  'wood/log': 'carry:log',
  wood: 'carry:block',
  stone: 'carry:block',
  ore: 'carry:block',
  bar: 'carry:block',
  weapon: 'carry:long',
  ammo: 'carry:long',
  'tool/axe': 'carry:long',
  'tool/pick': 'carry:long',
  'tool/crutch': 'carry:long',
  'tool/fishing_rod': 'carry:long',
});

/** The carried picture of an items row's category: its kind's, else the bundle. */
export function carryKeyOf(category: string): string {
  const parts = category.split('/');
  for (let n = parts.length; n > 0; n -= 1) {
    const key = BY_CATEGORY[parts.slice(0, n).join('/')];
    if (key !== undefined) return key;
  }
  return CARRY_BUNDLE_KEY;
}

/** Where each carried picture is held. */
export const CARRY_PLACE: Readonly<Record<string, CarryPlace>> = Object.freeze({
  [CARRY_BODY_KEYS.skin]: 'hands',
  [CARRY_BODY_KEYS.clothes]: 'hands',
  [CARRY_BODY_KEYS.hair]: 'hands',
  [CARRY_CARCASS_KEY]: 'hands',
  'carry:sack': 'shoulder',
  'carry:barrel': 'shoulder',
  'carry:log': 'shoulder',
  'carry:long': 'shoulder',
  'carry:crate': 'hands',
  'carry:block': 'hands',
  [CARRY_BUNDLE_KEY]: 'hands',
  [CARRY_EMBERS_KEY]: 'hands',
});

// ---------- the drawings ----------

/** The greys of a drawing's letters: `#` white (the tint exactly) down to `*`; `.` is empty. */
const GREYS: Readonly<Record<string, Rgb>> = { '#': grey(255), '+': grey(212), '-': grey(168), '=': grey(120), '*': grey(72) };

/**
 * A picture as rows of letters, facing right, and the point it is held by (the middle of its
 * underside), in the rows' coordinates. The frame adds a pixel round it for the outline.
 */
interface Drawing {
  readonly rows: readonly string[];
  readonly hold: readonly [number, number];
}

/** A body on its back across the arms: draped, the legs hanging over one arm, the head over the other, its face and beard showing, an arm hanging. Letters are roles. */
const BODY: Drawing = {
  rows: [
    '...CCCCCCCCC.......',
    '..CCCCCCCCCCCC.....',
    '.PPCCCCCCCCCCCC....',
    'PPPccccccccccccS...',
    'PP......cS...hhhh..',
    'BP......cS..hHHHHh.',
    'BB.......S..hSSSSs.',
    'BB..........hSSSSs.',
    '.............HHHH..',
    '..............hh...',
  ],
  hold: [8, 4],
};

/** The roles of {@link BODY} by layer, and each letter's grey (a dwarf layer's: the shirt white, the trousers darker, the boots darkest). */
const BODY_LAYERS: Readonly<Record<keyof typeof CARRY_BODY_KEYS, Readonly<Record<string, Rgb>>>> = {
  skin: { S: grey(255), s: grey(200) },
  clothes: { C: grey(255), c: grey(204), P: grey(140), B: grey(77) },
  hair: { H: grey(255), h: grey(196) },
};

const DRAWINGS: Readonly<Record<string, Drawing>> = {
  [CARRY_CARCASS_KEY]: {
    rows: [
      '...........#=.',
      '.++#####+#++#+',
      '+########+###.',
      '=+++++++++-=..',
      '.=.-...=.-....',
      '.=.-...=.-....',
    ],
    hold: [6, 4],
  },
  'carry:sack': {
    rows: ['..=+=..', '...+...', '.+###+.', '+#####-', '+####--', '+###---', '.=---=.'],
    hold: [3, 7],
  },
  'carry:barrel': {
    rows: ['.====.', '=#+#+-', '******', '=#+#+-', '=#+#+-', '******', '=#+#+-', '.====.'],
    hold: [3, 8],
  },
  'carry:log': {
    rows: ['.==========+.', '=##########+#', '=+++++++++++=', '.----------=.'],
    hold: [6, 4],
  },
  'carry:long': {
    rows: ['........###', '.......=#+.', '......=+...', '.....=+....', '....=+.....', '...=+......', '..=+.......', '.=+........', '=+.........'],
    hold: [4, 7],
  },
  'carry:crate': {
    rows: ['.######.', '########', '+------=', '+-=--=-=', '+------=', '.======.'],
    hold: [4, 6],
  },
  'carry:block': {
    rows: ['#####+', '#++++-', '#++++-', '+----='],
    hold: [3, 4],
  },
  [CARRY_BUNDLE_KEY]: {
    rows: ['.+##+..', '+###=#+', '#####+-', '+###+--', '.=--=..'],
    hold: [3, 5],
  },
};

/** The pan of embers: an iron pan with its handle, the coals heaped in it, a lick of flame over them that moves. */
const EMBERS: readonly Drawing[] = [
  { rows: ['....F......', '...FO.F....', '..FOOFO....', '.ROFOOROO..', '*RROORRRO*..', '*========****', '.*=-==-=*...', '..******....'], hold: [5, 7] },
  { rows: ['.....F.....', '..F.OF.....', '..OFOOF....', '.OROOFOR...', '*RORRORRO*..', '*========****', '.*=-==-=*...', '..******....'], hold: [5, 7] },
];
const EMBER_COLORS: Readonly<Record<string, Rgb>> = { ...GREYS, F: 0xffe278, O: 0xff9428, R: 0xd63e18 };

/** The frame of a drawing: a pixel round it for the outline; the anchor at its hold point. */
function frameOf(d: Drawing): { size: { w: number; h: number }; anchor: { x: number; y: number } } {
  const w = Math.max(...d.rows.map((r) => r.length));
  return { size: { w: w + 2, h: d.rows.length + 2 }, anchor: { x: d.hold[0] + 1, y: d.hold[1] + 1 } };
}

/** Whether a drawing has a pixel at (x, y) of its rows. */
function filled(d: Drawing, x: number, y: number): boolean {
  const ch = d.rows[y]?.[x];
  return ch !== undefined && ch !== '.';
}

/**
 * Paint a drawing's letters that `colorOf` gives a colour into the frame, and when `outlined` the
 * outline round the whole drawing (every empty pixel beside a filled one).
 */
function paint(r: Raster, d: Drawing, colorOf: (ch: string) => Rgb | undefined, outlined: boolean): void {
  const h = d.rows.length;
  const w = Math.max(...d.rows.map((row) => row.length));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const ch = d.rows[y]?.[x];
      if (ch === undefined || ch === '.') continue;
      const c = colorOf(ch);
      if (c !== undefined) r.set(x + 1, y + 1, c);
    }
  }
  if (!outlined) return;
  for (let y = -1; y <= h; y += 1) {
    for (let x = -1; x <= w; x += 1) {
      if (filled(d, x, y)) continue;
      if (filled(d, x - 1, y) || filled(d, x + 1, y) || filled(d, x, y - 1) || filled(d, x, y + 1)) r.set(x + 1, y + 1, OUTLINE_COLOR);
    }
  }
}

/** Every key this batch defines. */
export const CARRIED_KEYS: string[] = [];

for (const [layer, key] of Object.entries(CARRY_BODY_KEYS) as [keyof typeof CARRY_BODY_KEYS, string][]) {
  const colors = BODY_LAYERS[layer];
  defineSprite({
    key,
    ...frameOf(BODY),
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    // The outline is the clothes' layer's: it lies round the whole body, under none of the others.
    draw: (r) => paint(r, BODY, (ch) => colors[ch], layer === 'clothes'),
  });
  CARRIED_KEYS.push(key);
}

for (const [key, d] of Object.entries(DRAWINGS)) {
  defineSprite({ key, ...frameOf(d), facings: 1, frames: { idle: 1 }, tint: 'material', draw: (r) => paint(r, d, (ch) => GREYS[ch], true) });
  CARRIED_KEYS.push(key);
}

defineSprite({
  key: CARRY_EMBERS_KEY, ...frameOf(EMBERS[0] as Drawing), facings: 1, frames: { idle: EMBERS.length }, tint: 'none',
  draw: (r, c) => paint(r, EMBERS[c.frame] as Drawing, (ch) => EMBER_COLORS[ch], true),
});
