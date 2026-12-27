/**
 * Content validators.
 *
 * Implements `01-architecture/content-pipeline.md` § Loading steps 2 and 3 for every row type of
 * `04-implementation/schemas/content-rows.md`: a failure names the table, the row id, the field
 * and what was expected, and every `Id<Table>` is checked against that table.
 */

import { ARTIFACT_EFFECT_KINDS, ARTIFACT_ROADS, ITEM_CLASSES, artifactIssues } from './artifacts.ts';

export interface ValidationIssue {
  table: string;
  row: string;
  field: string;
  message: string;
}

export class ContentError extends Error {
  readonly issues: readonly ValidationIssue[];
  constructor(issues: readonly ValidationIssue[]) {
    const head = issues
      .slice(0, 12)
      .map((i) => `  ${i.table}[${i.row}].${i.field}: ${i.message}`)
      .join('\n');
    super(
      `content validation failed with ${issues.length} issue(s):\n${head}` +
        (issues.length > 12 ? `\n  ... and ${issues.length - 12} more` : ''),
    );
    this.name = 'ContentError';
    this.issues = issues;
  }
}

/** A use of `Id<Table>` collected during validation and checked once every table is loaded. */
export interface RefUse {
  table: string;
  row: string;
  field: string;
  /** The row may live in any one of these tables. */
  targets: readonly string[];
  id: string;
  /** Also satisfied by a tag on a row of the target table. */
  allowTag?: boolean;
  /** Also satisfied by one of these literal words. */
  allowWords?: readonly string[];
  /** The value may be a "a|b|c" alternation; each alternative is checked. */
  alternation?: boolean;
}

export interface Ctx {
  table: string;
  row: string;
  field: string;
  issues: ValidationIssue[];
  refs: RefUse[];
}

export type V = (value: unknown, ctx: Ctx) => void;

function fail(ctx: Ctx, message: string): void {
  ctx.issues.push({ table: ctx.table, row: ctx.row, field: ctx.field, message });
}

function at(ctx: Ctx, field: string): Ctx {
  return { ...ctx, field };
}

// ---------- primitives ----------

export const str: V = (v, c) => {
  if (typeof v !== 'string') fail(c, `expected a string, got ${describe(v)}`);
};

export const nonEmptyStr: V = (v, c) => {
  if (typeof v !== 'string' || v.length === 0) fail(c, `expected a non-empty string, got ${describe(v)}`);
};

export const int: V = (v, c) => {
  if (typeof v !== 'number' || !Number.isInteger(v)) fail(c, `expected an integer, got ${describe(v)}`);
};

/** A `Fixed` is an integer scaled by 1000. */
export const fixed: V = int;

export const bool: V = (v, c) => {
  if (typeof v !== 'boolean') fail(c, `expected a boolean, got ${describe(v)}`);
};

export const anyValue: V = () => {};

export function enumOf(values: readonly string[]): V {
  return (v, c) => {
    if (typeof v !== 'string' || !values.includes(v)) {
      fail(c, `expected one of ${values.join(', ')}, got ${describe(v)}`);
    }
  };
}

export function opt(inner: V): V {
  return (v, c) => {
    if (v === undefined) return;
    inner(v, c);
  };
}

export function nullable(inner: V): V {
  return (v, c) => {
    if (v === null) return;
    inner(v, c);
  };
}

export function arr(inner: V, minLength = 0): V {
  return (v, c) => {
    if (!Array.isArray(v)) {
      fail(c, `expected an array, got ${describe(v)}`);
      return;
    }
    if (v.length < minLength) fail(c, `expected at least ${minLength} entries, got ${v.length}`);
    v.forEach((item, i) => inner(item, at(c, `${c.field}[${i}]`)));
  };
}

export function tupleOf(length: number, inner: V): V {
  return (v, c) => {
    if (!Array.isArray(v) || v.length !== length) {
      fail(c, `expected a ${length}-tuple, got ${describe(v)}`);
      return;
    }
    v.forEach((item, i) => inner(item, at(c, `${c.field}[${i}]`)));
  };
}

export function obj(fields: Record<string, V>): V {
  return (v, c) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) {
      fail(c, `expected an object, got ${describe(v)}`);
      return;
    }
    const value = v as Record<string, unknown>;
    for (const key of Object.keys(fields)) {
      (fields[key] as V)(value[key], at(c, c.field === '' ? key : `${c.field}.${key}`));
    }
  };
}

export function record(inner: V): V {
  return (v, c) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) {
      fail(c, `expected an object, got ${describe(v)}`);
      return;
    }
    for (const [key, item] of Object.entries(v as Record<string, unknown>)) {
      inner(item, at(c, `${c.field}.${key}`));
    }
  };
}

export function oneOf(...options: V[]): V {
  return (v, c) => {
    for (const option of options) {
      const probe: Ctx = { ...c, issues: [], refs: [] };
      option(v, probe);
      if (probe.issues.length === 0) {
        c.refs.push(...probe.refs);
        return;
      }
    }
    fail(c, `no alternative matched for ${describe(v)}`);
  };
}

/** `Id<Table>`: a string checked against the target table(s) once everything is loaded. */
export function ref(
  target: string | readonly string[],
  options: Omit<RefUse, 'table' | 'row' | 'field' | 'targets' | 'id'> = {},
): V {
  const targets = typeof target === 'string' ? [target] : target;
  return (v, c) => {
    if (typeof v !== 'string' || v.length === 0) {
      fail(c, `expected an id of ${targets.join(' or ')}, got ${describe(v)}`);
      return;
    }
    c.refs.push({ table: c.table, row: c.row, field: c.field, targets, id: v, ...options });
  };
}

function describe(v: unknown): string {
  if (v === undefined) return 'nothing';
  if (v === null) return 'null';
  if (Array.isArray(v)) return `an array of ${v.length}`;
  if (typeof v === 'object') return 'an object';
  return JSON.stringify(v) ?? String(v);
}

// ---------- shared shapes ----------

export const MATERIAL_CLASSES = [
  'stone', 'soil', 'ore', 'gem', 'metal', 'wood', 'plant', 'leather', 'cloth', 'bone', 'shell',
  'glass', 'ice', 'meat', 'liquid', 'obsidian', 'ward',
] as const;

/** `02-systems/02-embark-and-loadout.md` § What a site has and lacks: the goods that are words, not materials. */
export const SIGNATURE_WORDS: readonly string[] = ['honey', 'flux', 'fossils', 'giant_bones', 'horses', 'camels', 'reindeer', 'ice'];
const DAMAGE_TYPES = ['edge', 'blunt', 'pierce', 'ember', 'frost'] as const;
const BODY_SLOTS = ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'] as const;
const WEIGHT_CLASSES = ['light', 'medium', 'heavy', 'density'] as const;
const CONTAINER_CLASSES = ['barrel', 'bag', 'bin', 'chest', 'none'] as const;

const colorRef = ref('palette');
const materialRef = ref('materials');
const itemRef = ref('items');
const skillRef = ref('skills');
const speciesRef = ref('creatures');
const biomeRef = ref('biomes');
const plantRef = ref('plants');

const rowBase = {
  id: nonEmptyStr,
  name: str,
  plural: opt(str),
  glyph: opt(str),
  fg: opt(colorRef),
  bg: opt(colorRef),
  tags: opt(arr(str)),
};

const materialClass = enumOf(MATERIAL_CLASSES);
const materialsAllowed = oneOf(enumOf(['any']), arr(materialClass));

/** An input `match`: an item id, an item tag, or an "a|b" alternation of either. */
const itemMatch = ref('items', { allowTag: true, alternation: true, allowWords: ['any'] });

/** An output item: an item id or a tag shared by several item types (D-011). */
const itemOrTag = ref('items', { allowTag: true });

// content-rows.md: alloy inputs "reference existing bar materials or `flux`/`fuel`
// pseudo-materials", and a recipe may constrain an input by material class instead of id.
const materialConstraint = oneOf(
  enumOf(['any', ...MATERIAL_CLASSES]),
  ref('materials', { allowWords: ['flux', 'fuel'] }),
);

/** A recipe input, and a study's trial (workshops-and-recipes.md § Recipe columns). */
const recipeInput = obj({
  match: itemMatch,
  count: int,
  material: opt(materialConstraint),
  materials: opt(arr(materialRef)),
  materialProperty: opt(enumOf(['magma_safe', 'brewable', 'ale_or_wine'])),
  sameMaterial: opt(bool),
  // workshops-and-recipes.md § Recipe columns: "(empty)" takes a container that holds nothing.
  empty: opt(bool),
  flagged: opt(enumOf(['melt'])),
  distinct: opt(bool),
});

// ---------- music scores (03-content/music.md § Scores) ----------

/** One note of a score: when it starts and how long it lasts, in steps, and its pitches as MIDI numbers (A4 = 69). */
export interface ScoreNote {
  readonly start: number;
  readonly steps: number;
  readonly pitches: readonly number[];
}

export interface Score {
  readonly notes: readonly ScoreNote[];
  /** The length of the score in steps, rests included. */
  readonly steps: number;
}

/** A row of `instruments` (music.md § Instruments). */
export interface InstrumentDef {
  readonly id: string;
  readonly name: string;
  readonly wave: 'sine' | 'triangle' | 'sawtooth';
  readonly attackMs: number;
  readonly decayMs: number;
  readonly sustainPercent: number;
  readonly releaseMs: number;
  readonly levelPercent: number;
  readonly filterHz: number;
  readonly detuneCents: number;
  readonly reverbPercent: number;
}

/** A row of `tunes` (music.md § Tunes) with its score, one entry per voice. */
export interface TuneDef {
  readonly id: string;
  readonly name: string;
  readonly role: 'intro' | 'deep_intro' | 'menu' | 'fortress' | 'tense' | 'victory' | 'lament' | 'festival' | 'deep' | 'winter';
  /** Steps per minute. */
  readonly tempo: number;
  readonly mode: string;
  readonly source: string;
  readonly voices: readonly { readonly instrument: string; readonly notes: string }[];
}

/** A row of `sounds` (sounds.md § Recipes): a sound effect's recipe and what plays it. */
export interface SoundDef {
  readonly id: string;
  readonly name: string;
  /**
   * `work:<job type>` (`work:craft@<building type>` for a workshop's own), `done:<job type>`,
   * `event:<type>`, with any number of `.<field>=<value>` and `.<field>!=<value>`, and `@<field>` for
   * the tile it is heard at, `moment:` the same without the `@`, `ui:<click|toggle|quill>`,
   * `ambient:<layer>`, `door`, `water`, `magma` (sounds.md § Recipes, 26-audio.md).
   */
  readonly plays: readonly string[];
  readonly cadenceMs: number;
  readonly gapMs: number;
  readonly levelPercent: number;
  readonly toneHz: number;
  readonly partials: readonly number[];
  readonly tonePercent: number;
  readonly toneDecayMs: number;
  readonly glidePercent: number;
  readonly thudHz: number;
  readonly thudPercent: number;
  readonly thudDecayMs: number;
  readonly noiseHz: number;
  readonly noiseQ: number;
  readonly noisePercent: number;
  readonly noiseDecayMs: number;
  readonly hits: number;
  readonly hitGapMs: number;
  readonly varyPercent: number;
  /** The rise of each strike, ms; absent, the 2 ms of a blow. */
  readonly attackMs?: number;
  /** The pitch of each strike, times the row's; absent, all alike. */
  readonly steps?: readonly number[];
}

/**
 * The forms of a sound's `plays` entry (sounds.md § Recipes). Groups: 1 `work` or `done`, 2 the job
 * type, 3 a workshop's building type; 4 `event` or `moment`, 5 the event type, 6 the field it must have
 * first, 7 its value (all its conditions: {@link soundConditions}),
 * 8 the field whose tile it is heard at; 9 `ui` or `ambient`, 10 its name.
 */
export const SOUND_TRIGGER = /^(?:(work|done):([a-z_]+)(?:@([a-z_]+))?|(event|moment):([A-Za-z]+)(?:\.([A-Za-z]+)=([A-Za-z0-9_]+))?(?:\.[A-Za-z]+!?=[A-Za-z0-9_]+)*(?:@([A-Za-z]+))?|(ui|ambient):([a-z_]+)|door|water|magma)$/;

/** What an event must be for a trigger: `field` with the value, or without it (`not`). */
export interface SoundCondition {
  readonly field: string;
  readonly not: boolean;
  readonly value: string;
}

/** The conditions of an `event:` or `moment:` entry, in its order. */
export function soundConditions(entry: string): SoundCondition[] {
  return [...entry.matchAll(/\.([A-Za-z]+)(!?)=([A-Za-z0-9_]+)/g)].map((m) => ({ field: m[1] as string, not: m[2] === '!', value: m[3] as string }));
}

/** The interface's sounds (26-audio.md § Interface sounds). */
export const SOUND_UI_NAMES: readonly string[] = ['click', 'toggle', 'quill'];
/** The ambience layers that have cues (26-audio.md § Ambience). */
export const SOUND_AMBIENT_LAYERS: readonly string[] = ['birds', 'night', 'cave', 'magma', 'roost', 'feast', 'ghost'];

const SEMITONES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const PITCH = /^([A-G])(#|b)?([0-8])$/;
const SCORE_STEPS_MAX = 64;

/**
 * Parse a score: tokens separated by spaces, each a pitch (`D4`, `F#3`, `Bb2`), pitches joined by
 * `+`, or the rest `.`, with an optional `*n` of 1 to 64 steps. Returns the notes, or what is wrong.
 */
export function parseScore(text: string): Score | string {
  const notes: ScoreNote[] = [];
  let step = 0;
  const tokens = text.trim().split(/\s+/).filter((token) => token.length > 0);
  if (tokens.length === 0) return 'an empty score';
  for (const token of tokens) {
    const [body, count, extra] = token.split('*');
    if (extra !== undefined || body === undefined || body.length === 0) return `"${token}" is not a note`;
    const steps = count === undefined ? 1 : /^\d+$/.test(count) ? Number(count) : NaN;
    if (!(steps >= 1 && steps <= SCORE_STEPS_MAX)) return `"${token}" lasts 1 to ${SCORE_STEPS_MAX} steps`;
    if (body !== '.') {
      const pitches: number[] = [];
      for (const part of body.split('+')) {
        const m = PITCH.exec(part);
        if (m === null) return `"${part}" is not a pitch`;
        const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
        pitches.push(12 * (Number(m[3]) + 1) + (SEMITONES[m[1] as string] as number) + accidental);
      }
      notes.push({ start: step, steps, pitches });
    }
    step += steps;
  }
  return { notes, steps: step };
}

const score: V = (v, c) => {
  if (typeof v !== 'string') {
    fail(c, `expected a score, got ${describe(v)}`);
    return;
  }
  const parsed = parseScore(v);
  if (typeof parsed === 'string') fail(c, parsed);
};

/** The intro of `intro.md`: scenes, the cues drawn on them, captions, glyph colours and art. */
export interface IntroDef {
  readonly scenes: readonly { readonly id: string; readonly ms: number; readonly backdrop: string }[];
  readonly cues: readonly IntroCueDef[];
  readonly captions: readonly { readonly id: string; readonly scene: string; readonly from: number; readonly until: number }[];
  readonly colors: readonly { readonly glyph: string; readonly color: string }[];
  readonly art: readonly { readonly id: string; readonly rows: readonly string[] }[];
}

/**
 * What every intro's animated rows share: frames, a place and a way to go, and a time span. Times
 * in ms from the scene's start.
 */
export interface IntroMotion {
  readonly scene: string;
  /** Its frames: an art id, or (in the hall intro) the glyphs as written. */
  readonly sprite: readonly string[];
  readonly at: readonly [number, number];
  readonly to?: readonly [number, number];
  readonly from: number;
  readonly arrive?: number;
  readonly until?: number;
  readonly step?: number;
  readonly effect?: string;
}

/** One row of `intro.md` § Cues; times in ms from the scene's start, cells on the stage. */
export interface IntroCueDef extends IntroMotion {
  readonly color?: string;
  readonly effect?: 'rise';
}

/** The deep intro of `deep-intro.md`: block art drawn as pixels, with its palette, inks and effects. */
export interface DeepIntroDef {
  readonly colors: readonly { readonly id: string; readonly hex: string }[];
  readonly cycles: readonly DeepIntroCycleDef[];
  readonly inks: readonly DeepIntroInkDef[];
  readonly parts: readonly { readonly part: 'side' | 'edge' | 'bar' | 'static' | 'flash' | 'fade'; readonly inks: readonly string[] }[];
  readonly scenes: readonly { readonly id: string; readonly ms: number; readonly fill: string }[];
  readonly layers: readonly DeepIntroLayerDef[];
  readonly camera: readonly DeepIntroCameraDef[];
  readonly effects: readonly DeepIntroEffectDef[];
  /** Each drawn on the row under the strip. */
  readonly captions: readonly { readonly id: string; readonly scene: string; readonly from: number; readonly until: number }[];
  readonly art: readonly { readonly id: string; readonly rows: readonly string[] }[];
}

/** `deep-intro.md` § Cycles: colours that take turns, moving across the strip by `drift`. */
export interface DeepIntroCycleDef {
  readonly id: string;
  readonly colors: readonly string[];
  readonly step: number;
  readonly drift: readonly [number, number];
}

/** `deep-intro.md` § Inks: what one letter of the art draws. `fg` and `bg` name a colour or a cycle. */
export interface DeepIntroInkDef {
  readonly ink: string;
  readonly glyph: string;
  readonly fg: string;
  readonly bg: string;
  /** Percent of its cells drawn at a time (speckle); all of them when absent. */
  readonly density?: number;
}

/** `deep-intro.md` § Layers: a piece of art placed, moved and animated like a hall cue. */
export interface DeepIntroLayerDef extends IntroMotion {
  /** How the layer follows the camera: 0 is fixed to the strip, 1 moves with the scene. */
  readonly depth: number;
  readonly tile?: 'x' | 'y' | 'xy';
}

/** `deep-intro.md` § Camera: the art point at the strip's centre at a time. The art is never scaled. */
export interface DeepIntroCameraDef {
  readonly scene: string;
  readonly at: number;
  readonly x: number;
  readonly y: number;
  readonly move: 'cut' | 'linear' | 'ease';
}

/** `deep-intro.md` § Effects. */
export interface DeepIntroEffectDef {
  readonly scene: string;
  readonly effect: 'shake' | 'flash' | 'fade_in' | 'fade_out' | 'static';
  readonly from: number;
  readonly until: number;
  readonly value?: number;
}

export const DEEP_INTRO_PARTS = ['side', 'edge', 'bar', 'static', 'flash', 'fade'] as const;

/** The deep intro's own references: inks, colours, cycles, art and scenes all name something that exists. */
const deepIntroRefs: V = (v, c) => {
  const deep = v as DeepIntroDef;
  const colors = new Set(deep.colors.map((row) => row.id));
  const cycles = new Set(deep.cycles.map((row) => row.id));
  const inks = new Set(deep.inks.map((row) => row.ink));
  const scenes = new Set(deep.scenes.map((row) => row.id));
  const art = new Map(deep.art.map((piece) => [piece.id, piece.rows]));
  for (const row of deep.colors) if (!/^#[0-9a-f]{6}$/i.test(row.hex)) fail(at(c, `colors.${row.id}.hex`), `"${row.hex}" is not a colour`);
  for (const row of deep.cycles) {
    for (const color of row.colors) if (!colors.has(color)) fail(at(c, `cycles.${row.id}.colors`), `no colour "${color}"`);
  }
  for (const row of deep.inks) {
    if (Array.from(row.ink).length !== 1 || row.ink === ' ') fail(at(c, `inks.${row.ink}`), 'an ink is one letter, not a space');
    if (Array.from(row.glyph).length !== 1) fail(at(c, `inks.${row.ink}.glyph`), 'a glyph is one character');
    for (const side of ['fg', 'bg'] as const) {
      if (!colors.has(row[side]) && !cycles.has(row[side])) fail(at(c, `inks.${row.ink}.${side}`), `no colour or cycle "${row[side]}"`);
    }
  }
  for (const part of DEEP_INTRO_PARTS) {
    const row = deep.parts.find((p) => p.part === part);
    if (row === undefined) fail(at(c, 'parts'), `no ${part} part`);
    else for (const ink of row.inks) if (!inks.has(ink)) fail(at(c, `parts.${part}`), `no ink "${ink}"`);
  }
  for (const scene of deep.scenes) if (!inks.has(scene.fill)) fail(at(c, `scenes.${scene.id}.fill`), `no ink "${scene.fill}"`);
  for (const piece of deep.art) {
    piece.rows.forEach((row, y) => {
      for (const ch of Array.from(row)) if (ch !== ' ' && !inks.has(ch)) fail(at(c, `art.${piece.id}[${y}]`), `no ink "${ch}"`);
    });
  }
  deep.layers.forEach((layer, n) => {
    const field = `layers[${n}]`;
    if (!scenes.has(layer.scene)) fail(at(c, `${field}.scene`), `no scene "${layer.scene}"`);
    for (const frame of layer.sprite) if (!art.has(frame)) fail(at(c, `${field}.sprite`), `no art "${frame}"`);
    if (layer.until !== undefined && layer.until <= layer.from) fail(at(c, `${field}.until`), 'ends before it starts');
    if (layer.arrive !== undefined && (layer.arrive <= layer.from || layer.to === undefined)) fail(at(c, `${field}.arrive`), 'an arrival needs a later time and a place to go');
  });
  deep.camera.forEach((key, n) => {
    if (!scenes.has(key.scene)) fail(at(c, `camera[${n}].scene`), `no scene "${key.scene}"`);
    const before = deep.camera[n - 1];
    if (before !== undefined && before.scene === key.scene && before.at > key.at) fail(at(c, `camera[${n}].at`), 'keys of a scene go in time order');
  });
  deep.effects.forEach((effect, n) => {
    if (!scenes.has(effect.scene)) fail(at(c, `effects[${n}].scene`), `no scene "${effect.scene}"`);
    if (effect.until <= effect.from) fail(at(c, `effects[${n}].until`), 'ends before it starts');
    if (effect.effect === 'shake' && effect.value === undefined) fail(at(c, `effects[${n}].value`), 'a shake needs its size');
  });
  for (const caption of deep.captions) {
    if (!scenes.has(caption.scene)) fail(at(c, `captions.${caption.id}.scene`), `no scene "${caption.scene}"`);
    if (caption.until <= caption.from) fail(at(c, `captions.${caption.id}.until`), 'ends before it starts');
  }
};

/** A number, whole or not, from `min` to `max`. */
function numIn(min: number, max: number): V {
  return (v, c) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(c, `expected a number from ${min} to ${max}, got ${describe(v)}`);
  };
}

/** The intro's own references: every scene, backdrop and `rise` sprite names something that exists. */
const introRefs: V = (v, c) => {
  const intro = v as IntroDef;
  const scenes = new Set(intro.scenes.map((scene) => scene.id));
  const art = new Set(intro.art.map((piece) => piece.id));
  for (const scene of intro.scenes) if (!art.has(scene.backdrop)) fail(at(c, `scenes.${scene.id}.backdrop`), `no art "${scene.backdrop}"`);
  intro.cues.forEach((cue, n) => {
    const field = `cues[${n}]`;
    if (!scenes.has(cue.scene)) fail(at(c, `${field}.scene`), `no scene "${cue.scene}"`);
    if (cue.effect === 'rise' && !cue.sprite.every((frame) => art.has(frame))) fail(at(c, `${field}.sprite`), 'a rise draws art');
    if (cue.effect === 'rise' && cue.until === undefined) fail(at(c, `${field}.until`), 'a rise needs an end');
    if (cue.until !== undefined && cue.until <= cue.from) fail(at(c, `${field}.until`), 'ends before it starts');
    if (cue.arrive !== undefined && (cue.arrive <= cue.from || cue.to === undefined)) fail(at(c, `${field}.arrive`), 'an arrival needs a later time and a place to go');
  });
  for (const caption of intro.captions) {
    if (!scenes.has(caption.scene)) fail(at(c, `captions.${caption.id}.scene`), `no scene "${caption.scene}"`);
    if (caption.until <= caption.from) fail(at(c, `captions.${caption.id}.until`), 'ends before it starts');
  }
};

/** A whole number from `min` to `max`. */
function intIn(min: number, max: number): V {
  return (v, c) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) fail(c, `expected an integer from ${min} to ${max}, got ${describe(v)}`);
  };
}

// ---------- table schemas ----------

export interface TableSchema {
  /** 'rows' is an array of rows with ids; 'list' is an array without ids; 'map' is an object. */
  readonly shape: 'rows' | 'list' | 'map';
  readonly row: V;
}

function rows(fields: Record<string, V>): TableSchema {
  return { shape: 'rows', row: obj(fields) };
}

function list(fields: Record<string, V>): TableSchema {
  return { shape: 'list', row: obj(fields) };
}

/** `artifacts.md`: the effects of a trait or a quirk. */
const artifactEffects = arr(obj({
  kind: enumOf(ARTIFACT_EFFECT_KINDS),
  value: int,
  part: opt(nonEmptyStr),
  effect: opt(enumOf(['haste', 'flee_immune'])),
  radius: opt(int),
  need: opt(nonEmptyStr),
  cap: opt(int),
  classes: opt(arr(enumOf(['ore', 'gem']), 1)),
  item: opt(itemRef),
  thoughts: opt(arr(ref('thoughts'), 1)),
}), 1);
const artifactHeart = opt(obj({ item: itemRef, material: opt(materialRef), count: int }));
const itemClasses = arr(enumOf(ITEM_CLASSES), 1);
const artifactRoads = arr(enumOf(ARTIFACT_ROADS));

/** habits.md § Creature habits: the parameters a hook may read (08 § Habits). */
const habitParams = obj({
  target: opt(arr(enumOf(['loose_food', 'shiny', 'meat', 'body', 'refuse', 'metal_bar', 'metal_door', 'fish', 'smell', 'food', 'goods']), 1)),
  act: opt(enumOf(['eat', 'nest', 'carry_off', 'strip', 'pilfer'])),
  work: opt(int),
  rest: opt(int),
  shy: opt(int),
  worth: opt(int),
  trinket: opt(int),
  metals: opt(arr(materialRef, 1)),
  keeps: opt(int),
  fill: opt(int),
  drawnBy: opt(int),
  drawnTimes: opt(int),
  stock: opt(enumOf(['loose_food'])),
  perHead: opt(int),
  max: opt(int),
  trigger: opt(enumOf(['hidden', 'war_party'])),
  radius: opt(int),
  days: opt(int),
  tells: opt(arr(enumOf(['wild', 'tame', 'caged']), 1)),
  strangers: opt(bool),
  ground: opt(int),
  reach: opt(int),
  water: opt(enumOf(['brook', 'any'])),
  peril: opt(int),
  brings: opt(bool),
  scatters: opt(int),
  startles: opt(arr(enumOf(['struck', 'blast', 'foe']), 1)),
  response: opt(enumOf(['run', 'ring'])),
  run: opt(int),
  trample: opt(int),
  holds: opt(int),
  order: opt(arr(enumOf(['dwarves', 'tame', 'game']), 1)),
  every: opt(int),
  fells: opt(int),
  most: opt(int),
  seasons: opt(arr(enumOf(['spring', 'summer', 'autumn', 'winter']), 1)),
  crossing: opt(int),
  follower: opt(ref('creatures')),
});

export const SCHEMAS: Record<string, TableSchema> = {
  rowOrder: list({ table: nonEmptyStr, id: nonEmptyStr }),

  palette: rows({ id: nonEmptyStr, hex: nonEmptyStr, alt: opt(str) }),

  glyphs: { shape: 'list', row: obj({ index: int, char: nonEmptyStr, codePoint: int }) },

  patterns: rows({ id: nonEmptyStr, rows: tupleOf(3, nonEmptyStr) }),

  materials: rows({
    ...rowBase,
    class: materialClass,
    value: int,
    density: int,
    hardness: int,
    color: colorRef,
    meltsAtC: int,
    burnable: bool,
    burnTicks: int,
    sharpness: opt(int),
    /** The share of a fire hit that armour of it lets through to the part it covers (16 § Fire and armour). */
    firePercent: opt(int),
    /** Points of armour more for a piece of it (16 § Melee resolution). */
    armorBonus: opt(int),
    nextStage: opt(materialRef),
  }),

  minerals: rows({
    ...rowBase,
    class: enumOf(['ore', 'bone']),
    density: opt(int),
    hardness: opt(int),
    meltsAtC: opt(int),
    hosts: arr(materialRef),
    shape: enumOf(['vein', 'cluster']),
    count: int,
    length: opt(int),
    radius: opt(int),
    yields: arr(obj({ metal: materialRef, count: int, permille: opt(int) })),
    value: int,
    color: colorRef,
    deepsilver: opt(bool),
    // minerals-and-metals.md § Ores: placed in any rock within this many tiles of magma (brimstone).
    nearMagma: opt(int),
  }),

  gems: rows({
    ...rowBase,
    class: enumOf(['gem']),
    hosts: arr(materialRef),
    count: int,
    cavernOnly: opt(bool),
    // A host depth limit ("diamond: `gabbro`, `diorite` (z ≤ 10)"); docs/04-implementation/algorithms/local-map-generation.md.
    zMax: opt(int),
    value: int,
    color: colorRef,
  }),

  metals: rows({
    ...rowBase,
    class: enumOf(['metal']),
    tier: int,
    value: int,
    density: int,
    weaponMult: fixed,
    armorMult: fixed,
    toolMult: fixed,
    bluntBonus: int,
    runeMult: fixed,
    runePressure: opt(int),
    summon: opt(ref('creatures')),
    meltsAtC: int,
    color: colorRef,
    alloy: opt(
      obj({
        inputs: arr(
          obj({
            material: ref('materials', { allowWords: ['flux', 'fuel'] }),
            count: int,
            kind: enumOf(['bar', 'stone', 'fuel']),
          }),
          1,
        ),
        output: int,
      }),
    ),
    armorWeightMult: opt(fixed),
  }),

  geologyTemplates: rows({
    id: enumOf(['sedimentary', 'igneous', 'metamorphic', 'mixed']),
    layers: arr(obj({ material: materialRef, min: int, max: int }), 1),
  }),

  wealthMultipliers: list({ wealth: int, ore: fixed, gem: fixed, deepsilverVeins: int, sealedVaults: int }),

  fluxStones: { shape: 'list', row: materialRef },

  items: rows({
    ...rowBase,
    category: nonEmptyStr,
    mult: fixed,
    stack: int,
    container: enumOf(CONTAINER_CLASSES),
    rotDays: int,
    weight: enumOf(WEIGHT_CLASSES),
    materials: materialsAllowed,
    edible: opt(bool),
    drinkable: opt(bool),
    quality: bool,
    slot: opt(str),
    capacity: opt(int),
    containerClass: opt(str),
    // items.md § Names without a material.
    bare: opt(str),
    barePlural: opt(str),
  }),

  weapons: rows({
    id: nonEmptyStr,
    name: str,
    weaponClass: nonEmptyStr,
    skill: skillRef,
    damageType: nullable(enumOf(DAMAGE_TYPES)),
    damage: int,
    size: int,
    hands: int,
    bars: int,
    logs: opt(int),
    mult: fixed,
    materials: materialsAllowed,
    training: opt(bool),
    tags: opt(arr(str)),
    launcher: opt(
      obj({
        range: int,
        power: fixed,
        ammo: opt(itemRef),
        metalPower: opt(fixed),
        yewPower: opt(fixed),
      }),
    ),
  }),

  ammo: rows({
    id: nonEmptyStr,
    name: str,
    damageType: enumOf(DAMAGE_TYPES),
    damage: int,
    stack: int,
    perBar: int,
    perLog: int,
    perBone: int,
    mult: fixed,
    materials: materialsAllowed,
  }),

  armor: rows({
    id: nonEmptyStr,
    name: str,
    armorSlot: enumOf(['head', 'body', 'arms', 'legs', 'feet', 'shield']),
    covers: arr(obj({ part: enumOf(BODY_SLOTS), coverage: int })),
    layer: enumOf(['padding', 'leather', 'scale', 'mail', 'plate', 'none']),
    armor: int,
    weight: int,
    bars: opt(int),
    leather: opt(int),
    cloth: opt(int),
    mult: fixed,
    materials: materialsAllowed,
    rune: opt(obj({ regenPercent: opt(int), maxBonus: opt(int) })),
  }),

  damageVsLayer: list({
    type: enumOf(DAMAGE_TYPES),
    padding: fixed,
    leather: fixed,
    scale: fixed,
    mail: fixed,
    plate: fixed,
    ward: fixed,
  }),

  spells: rows({
    id: nonEmptyStr,
    name: str,
    stone: materialRef,
    kind: enumOf(['bolt', 'burst', 'single', 'ward', 'mend', 'dread', 'call', 'raise']),
    cost: int,
    range: opt(int),
    base: opt(int),
    type: opt(enumOf(DAMAGE_TYPES)),
    ticks: opt(int),
    suffix: str,
    summon: opt(ref('creatures')),
    wielder: opt(enumOf(['hostile'])),
  }),

  enchants: rows({
    id: nonEmptyStr,
    slot: enumOf(['weapon', 'armor', 'ammo']),
    stone: ref(['materials', 'items']),
    vials: int,
    suffix: str,
    effects: arr(
      obj({
        kind: nonEmptyStr,
        value: int,
        type: opt(enumOf(DAMAGE_TYPES)),
        chance: opt(int),
        ticks: opt(int),
        scales: enumOf(['value', 'ticks', 'none']),
      }),
      1,
    ),
    only: opt(enumOf(['head', 'body', 'arms', 'legs', 'feet'])),
    /** The workshop its setting is made at; absent: the runeforge (`25` § Setting stones). */
    workshop: opt(ref('buildings')),
  }),

  itemTraits: rows({
    id: nonEmptyStr, name: nonEmptyStr, points: int, on: itemClasses, effects: artifactEffects, line: nonEmptyStr,
    group: opt(nonEmptyStr), price: opt(bool), roads: artifactRoads, heart: artifactHeart, apart: opt(ref('itemQuirks')), wave: int,
  }),

  killerKinds: rows({
    id: nonEmptyStr, stem: nonEmptyStr, points: int,
    test: obj({ species: opt(arr(speciesRef, 1)), faction: opt(nonEmptyStr), minSize: opt(int) }),
    phrase: nonEmptyStr, roads: artifactRoads, heart: artifactHeart, wave: int,
  }),

  itemQuirks: rows({
    id: nonEmptyStr, name: nonEmptyStr, points: int, on: itemClasses, metal: opt(bool), effects: artifactEffects, line: nonEmptyStr,
    roads: artifactRoads, wave: int,
  }),

  artifactSources: list({
    id: nonEmptyStr, road: enumOf(ARTIFACT_ROADS), budget: int, roll: opt(int), quirkPermille: opt(int), quality: arr(int),
    types: arr(nonEmptyStr), materials: arr(nonEmptyStr), lesser: opt(arr(nonEmptyStr, 1)),
  }),

  bodyPlans: rows({
    id: nonEmptyStr,
    name: str,
    parts: obj(
      Object.fromEntries(
        BODY_SLOTS.map((slot) => [
          slot,
          obj({ name: str, hit: int, hpFactor: fixed, functions: arr(enumOf(['see', 'wield', 'walk'])) }),
        ]),
      ),
    ),
  }),

  creatures: rows({
    ...rowBase,
    plan: ref('bodyPlans'),
    size: int,
    speed: fixed,
    diet: enumOf(['grazer', 'carnivore', 'omnivore', 'none']),
    temper: enumOf(['timid', 'neutral', 'territorial', 'aggressive']),
    movementClass: enumOf(['walker', 'small', 'large', 'aquatic', 'amphibious', 'flier']),
    nocturnal: bool,
    products: opt(arr(obj({ kind: enumOf(['milk', 'wool', 'eggs']), intervalDays: int, material: opt(materialRef) }))),
    meatValue: int,
    hideValue: int,
    shell: opt(bool),
    value: int,
    attacks: arr(
      obj({
        name: str,
        type: enumOf([...DAMAGE_TYPES, 'burn']),
        damage: int,
        size: int,
        range: opt(int),
        onHit: opt(obj({ kind: enumOf(['pain']), value: int, ticks: int })),
        /** Of a ranged one: the ground where it ends is set alight (05 § Fire, A set fire). */
        ignites: opt(bool),
        /** "(charge: N tiles, ×M, knocks down)": 16 § Melee resolution, The charge. */
        charge: opt(obj({ tiles: int, times: int, knocks: opt(bool) })),
      }),
    ),
    naturalArmor: int,
    fleeBloodPercent: nullable(int),
    group: tupleOf(2, int),
    biomes: opt(arr(obj({ biome: biomeRef, weight: int }))),
    cavern: opt(obj({ tier: int, weight: int, cap: int, initial: int, respawnPermille: int, also: opt(arr(obj({ tier: int, weight: int }), 1)) })),
    season: opt(arr(int)),
    flags: obj({
      stealth: opt(bool),
      breaksDoors: opt(bool),
      opensDoors: opt(bool),
      magmaSafe: opt(bool),
      butcherable: opt(bool),
      tameable: opt(bool),
      trainable: enumOf(['none', 'war', 'hunting', 'both']),
      summoned: opt(bool),
      turns: opt(bool),
      glows: opt(bool),
      construct: opt(bool),
      dawnbound: opt(bool),
      mindless: opt(bool),
      bloodless: opt(bool),
      bodiless: opt(bool),
      noCorpse: opt(bool),
      ownColor: opt(bool),
      fauna: opt(bool),
      vermin: opt(bool),
      ratter: opt(bool),
      only: opt(bool),
    }),
    breeding: opt(
      obj({ gestationDays: int, litter: tupleOf(2, int), growDays: int, hatch: opt(bool) }),
    ),
    factionDefault: nonEmptyStr,
    perception: int,
    gear: opt(str),
    /** What a `noCorpse` or `dawnbound` death leaves on its tile (17 § Death and corpses). */
    bones: opt(obj({ item: itemRef, count: int })),
    /** The glyph of one that carries a name, in place of the row's `glyph` (23). */
    namedGlyph: opt(nonEmptyStr),
    /** Its colour, where that is not the row's `fg`. */
    namedFg: opt(colorRef),
    /** The ground it stands on, on the glyph map (23 § Compositor, step 6). */
    ground: opt(colorRef),
    remains: opt(arr(obj({ item: itemRef, count: int }), 1)),
    butcherParts: opt(arr(obj({ item: itemRef, material: materialRef, count: int }), 1)),
    herd: opt(obj({ biomes: arr(obj({ biome: biomeRef, weight: int }), 1), group: tupleOf(2, int), season: opt(arr(int)) })),
    /** `creatures.md` § Roost colonies: the bat roosts' colonies this species is of (08 § Bat roosts). */
    roost: opt(arr(obj({ cavern: int, count: tupleOf(2, int), perPeril: opt(int) }), 1)),
    coldC: opt(int),
    /** `creatures.md` § Damage taken: percent of a blow or a burn by its type; absent: whole. */
    takes: opt(record(int)),
    /** The row of `habits.md` it lives by (08 § Habits). */
    habit: opt(ref('creatureHabits')),
  }),

  // habits.md: what an animal does that no other does (08 § Habits). A species of `own` differs in its parameters and its line.
  creatureHabits: rows({
    id: nonEmptyStr,
    hooks: arr(enumOf(['forage', 'signal', 'infest', 'attack_trait', 'herd_response', 'quarry_order', 'works_terrain', 'passage']), 1),
    params: habitParams,
    line: nonEmptyStr,
    own: opt(arr(obj({ species: ref('creatures'), params: habitParams, line: nonEmptyStr }), 1)),
  }),

  plants: rows({
    ...rowBase,
    kind: enumOf(['tree', 'fungus_tree', 'shrub', 'crop', 'cave_crop']),
    stageDays: opt(int),
    seasons: opt(arr(int)),
    light: enumOf(['sun', 'dark', 'any', 'glow']),
    minC: int,
    maxC: int,
    yield: opt(tupleOf(2, int)),
    yieldItem: opt(itemRef),
    yieldMaterial: opt(str),
    value: int,
    edible: bool,
    cookable: bool,
    brew: opt(materialRef),
    secondary: opt(obj({ item: itemRef, material: opt(materialRef), count: int })),
    regrowDays: opt(int),
    wildSeedPermille: opt(int),
    seedOf: opt(plantRef),
    logs: opt(tupleOf(2, int)),
    saplingYears: opt(int),
    biomes: opt(arr(obj({ biome: ref('biomes', { allowWords: ['riverbank'] }), weight: int }))),
    caverns: opt(arr(obj({ tier: int, weight: int }))),
    rarePermille: opt(tupleOf(3, int)),
    straw: opt(int),
    materialTags: opt(arr(enumOf(['seasoning', 'drinkable']))),
    graze: opt(bool),
    convert: opt(obj({
      tiles: arr(obj({
        tile: enumOf(['shrub', 'tree', 'grass', 'sand', 'dry_soil', 'rock', 'near_water', 'shallow', 'ash_soil']),
        permille: int,
      }), 1),
      any: opt(bool),
      biomes: opt(arr(obj({ biome: ref('biomes'), times: opt(int), permille: opt(int) }))),
    })),
  }),

  skills: rows({
    id: nonEmptyStr,
    name: str,
    labor: nullable(ref('labors')),
    profession: nullable(str),
    military: nullable(str),
    attributes: arr(enumOf(['str', 'agi', 'tou', 'end', 'wil', 'wit', 'cha'])),
    embark: opt(bool),
  }),

  labors: rows({ id: nonEmptyStr, name: str, defaultOn: bool, children: bool }),

  jobTypes: rows({
    id: nonEmptyStr,
    name: str,
    labor: ref('labors', { allowWords: ['recipe', 'category', 'none'] }),
    skill: nullable(skillRef),
    target: nonEmptyStr,
    workTile: nonEmptyStr,
    workshop: opt(nonEmptyStr),
    baseTicks: oneOf(int, str),
    tool: nullable(enumOf(['pick', 'axe', 'ranged', 'bucket'])),
    xp: int,
    producer: nonEmptyStr,
    interruptible: bool,
  }),

  buildings: rows({
    id: nonEmptyStr,
    name: str,
    category: enumOf(['construction', 'furniture', 'workshop', 'mechanism', 'trap', 'special']),
    footprint: obj({ w: int, h: int, rotatable: bool, variable: opt(obj({ max: int })) }),
    on: str,
    inputs: arr(
      obj({ match: itemMatch, count: oneOf(int, enumOf(['tiles'])), material: opt(materialConstraint) }),
    ),
    labor: ref('labors', { allowWords: ['by_material', 'none'] }),
    buildTicks: opt(int),
    tags: arr(str),
    roomValue: oneOf(enumOf(['item', 'item_x2']), int),
    passable: oneOf(bool, enumOf(['rules'])),
    blocksFluid: oneOf(bool, enumOf(['rules'])),
    value: int,
    pattern: opt(ref('patterns')),
    impassableTiles: opt(arr(int)),
    workTile: opt(int),
    outputTile: opt(int),
    magmaVariantOf: opt(ref('buildings')),
    rest: opt(int),
    // 14 § The drying rack: `drying` is the rack's setting's rows (`items.md` § Drying).
    // 14 § Mugs at the table: `per: 'chair'` wants `count` for each chair beside the building, up to `max` chairs.
    wants: opt(arr(obj({ match: ref('items', { allowTag: true, alternation: true, allowWords: ['any', 'drying'] }), count: int, per: opt(enumOf(['chair'])), max: opt(int) }))),
    glyph: opt(str),
  }),

  zoneTypes: rows({
    id: nonEmptyStr,
    name: str,
    room: bool,
    requirements: arr(str),
    settings: arr(str),
    consumers: arr(str),
  }),

  roomTiers: rows({ tier: int, id: nonEmptyStr, score: int }),

  recipes: rows({
    id: nonEmptyStr,
    name: str,
    workshop: ref('buildings'),
    skill: skillRef,
    inputs: arr(recipeInput),
    outputs: arr(
      obj({
        item: itemOrTag,
        count: int,
        permille: opt(int),
        material: oneOf(
          obj({ from: enumOf(['input']), index: int, stage: opt(enumOf(['next'])) }),
          obj({ fixed: materialRef }),
          obj({ alloy: ref('metals') }),
          obj({ plantDrink: bool }),
        ),
        stone: opt(obj({ from: enumOf(['input']), index: int })),
      }),
    ),
    baseTicks: int,
    fuel: bool,
    quality: bool,
    container: opt(str),
    xp: int,
    generated: opt(bool),
    transform: opt(bool),
    enchant: opt(ref('enchants')),
    spoilable: opt(bool),
    // workshops-and-recipes.md § Runeforge `spoils`: under this skill the stone spoils (25 § The burst rune).
    spoilsUnder: opt(int),
  }),

  // workshops-and-recipes.md § Studies (12 § Studies): a workshop study names the workshop it
  // opens and the crafts that bring it; a recipe study names its recipes and may wait on another.
  studies: rows({
    id: nonEmptyStr,
    name: str,
    at: ref('buildings'),
    skill: arr(skillRef),
    size: int,
    trial: arr(recipeInput),
    after: opt(ref('studies')),
    workshop: opt(ref('buildings')),
    broughtBy: opt(arr(skillRef)),
    recipes: opt(arr(ref('recipes'))),
  }),

  // items.md § Drying: what a drying rack turns its items into (14 § The drying rack).
  drying: rows({
    id: nonEmptyStr,
    input: itemRef,
    alsoInput: opt(arr(itemRef)),
    material: opt(materialRef),
    count: int,
    with: opt(obj({ item: itemRef, count: int })),
    output: obj({ item: itemRef, count: int, material: opt(materialRef) }),
    days: int,
    holder: opt(nonEmptyStr),
    roof: opt(bool),
  }),

  draughts: rows({
    id: itemRef,
    effects: arr(obj({ kind: enumOf(['mend', 'ease', 'heal_rate', 'pain_half', 'haste', 'fire_immune', 'spot_radius']), value: int })),
    trigger: enumOf(['wounded', 'raid', 'deep', 'fire', 'miserable', 'never']),
  }),

  biomes: rows({
    ...rowBase,
    referenceTempC: int,
    seasonTemp: tupleOf(4, int),
    soilDepth: int,
    soil: arr(obj({ material: materialRef, weight: int })),
    treeDensity: fixed,
    shrubDensity: fixed,
    wildlifeDensity: fixed,
    embarkable: bool,
    color: colorRef,
    surface: obj({
      boulders: fixed,
      outcrops: int,
      crags: int,
      snow: fixed,
      grassTints: arr(colorRef),
      flowers: fixed,
      flowerColors: arr(colorRef),
      rockTints: arr(colorRef),
    }),
  }),

  biomeLookup: list({ temp: nonEmptyStr, rain: nonEmptyStr, biome: biomeRef }),

  ratingThresholds: list({ rating: nonEmptyStr, bands: arr(tupleOf(2, int)) }),

  regionTraits: rows({
    id: nonEmptyStr,
    name: str,
    // Table order, which the traits stage rolls in (01 § Traits); docs/03-content/regions-biomes-and-traits.md.
    order: int,
    requirements: obj({
      biomes: opt(arr(biomeRef)),
      notBiomes: opt(arr(biomeRef)),
      tempBands: opt(arr(enumOf(['frozen', 'cold', 'temperate', 'warm', 'hot']))),
      peril: opt(tupleOf(2, int)),
      wealth: opt(tupleOf(2, int)),
      temper: opt(tupleOf(2, int)),
      deepness: opt(tupleOf(2, int)),
      river: opt(bool),
      volcano: opt(bool),
      geology: opt(arr(str)),
    }),
    freq: int,
    companion: bool,
    hooks: record(anyValue),
    /** What the trait does to the later fauna (08 § Fauna). */
    fauna: opt(arr(obj({ species: ref('creatures'), cap: opt(int), times: opt(int), comes: opt(int), anyPeril: opt(bool) }), 1)),
  }),

  // What a biome (`<biome>`), a geology class (`geology:<id>`) or a trait (`trait:<id>`) has and lacks:
  // material ids, material classes or the words of 02 § What a site has and lacks.
  signatures: rows({ id: nonEmptyStr, has: arr(nonEmptyStr), lacks: arr(nonEmptyStr) }),

  civilizations: rows({
    id: nonEmptyStr,
    name: str,
    species: speciesRef,
    homePreference: str,
    caravanSeason: nullable(int),
    caravanFromYear: int,
    raids: bool,
    bandits: bool,
    color: colorRef,
    glyph: opt(str),
    guardGear: str,
    merchantSpecies: speciesRef,
    packAnimal: speciesRef,
  }),

  weatherStates: rows({ id: nonEmptyStr, minHours: int, maxHours: int, tempDelta: int }),

  weatherTables: list({ season: int, from: nonEmptyStr, to: record(int) }),

  personality: rows({
    id: nonEmptyStr,
    name: str,
    pair: nonEmptyStr,
    freq: int,
    base: int,
    scales: arr(obj({ group: nonEmptyStr, mult: fixed })),
    description: str,
  }),

  thoughts: rows({
    id: nonEmptyStr,
    name: str,
    text: str,
    value: oneOf(int, obj({ formula: str })),
    hours: nullable(int),
    decay: enumOf(['linear', 'halflife', 'standing']),
    cap: int,
    group: nonEmptyStr,
    trigger: oneOf(obj({ event: nonEmptyStr, target: str }), obj({ condition: str })),
    announce: bool,
  }),

  // personality-and-thoughts.md § Whims: what the Thane may wish for in a season (10 § The Thane's whim).
  whims: rows({
    id: nonEmptyStr,
    kind: enumOf(['stock', 'room', 'tier', 'engraved', 'smoothed']),
    item: opt(ref('items', { allowWords: ['any'] })),
    also: opt(ref('items')),
    material: opt(materialRef),
    quality: opt(int),
    bedding: opt(enumOf(['feather'])),
    zone: opt(ref('zoneTypes')),
    thane: opt(bool),
    count: int,
    winter: opt(enumOf(['first', 'only', 'last'])),
    text: nonEmptyStr,
  }),

  // personality-and-thoughts.md § Habits and § Wishes: a lingerer's (10 § The lingering).
  habits: rows({ id: nonEmptyStr, trait: ref('personality'), text: nonEmptyStr }),
  wishes: rows({ id: nonEmptyStr, text: nonEmptyStr }),

  // personality-and-thoughts.md § Likes: what a dwarf may like, a material or an item type (15 § Likes).
  likes: rows({
    id: nonEmptyStr,
    material: opt(materialRef),
    item: opt(ref('items')),
    freq: int,
  }),

  names: {
    shape: 'map',
    row: obj({
      givenA: arr(nonEmptyStr, 1),
      givenB: arr(nonEmptyStr, 1),
      shared: arr(nonEmptyStr, 1),
      hallFirst: arr(nonEmptyStr, 1),
      hallSecond: arr(nonEmptyStr, 1),
      fortressPrefix: arr(nonEmptyStr, 1),
      fortressSuffix: arr(nonEmptyStr, 1),
      needsSpace: arr(str),
      regionFlavor: record(arr(nonEmptyStr)),
      landform: record(arr(nonEmptyStr)),
      animals: arr(nonEmptyStr, 1),
      dishes: obj({ easy: arr(str, 1), fine: arr(str, 1), lavish: arr(str, 1) }),
      squads: arr(nonEmptyStr, 1),
      travellers: obj({ hillfolk: arr(nonEmptyStr, 1), wildwood: arr(nonEmptyStr, 1) }),
      gloamPrefix: arr(str),
    }),
  },

  embarkCatalog: rows({
    id: nonEmptyStr,
    entry: nonEmptyStr,
    item: opt(itemRef),
    material: opt(materialRef),
    count: opt(int),
    container: opt(itemRef),
    species: opt(speciesRef),
    trained: opt(enumOf(['war'])),
    sex: opt(int),
    price: int,
    max: int,
    condition: opt(str),
    note: opt(str),
    category: opt(enumOf(['tools', 'food', 'drink', 'seeds', 'materials', 'furniture', 'animals'])),
  }),

  embarkPresets: rows({
    id: nonEmptyStr,
    name: str,
    skills: arr(obj({ dwarf: int, skill: skillRef, level: int })),
    supplies: arr(obj({ entry: str, count: int })),
  }),

  threatSchedules: list({
    kind: nonEmptyStr,
    peril: int,
    earliest: nullable(obj({ year: int, season: int, day: opt(int) })),
    intervalDays: tupleOf(2, int),
    base: int,
    perRenown: fixed,
    max: int,
    warningDays: int,
    extra: opt(record(anyValue)),
  }),

  partyCompositions: list({
    kind: nonEmptyStr,
    roles: arr(obj({ role: str, species: speciesRef, fraction: fixed })),
    captain: bool,
  }),

  siegeBreakers: list({
    role: nonEmptyStr,
    species: speciesRef,
    members: int,
    kinds: arr(enumOf(['siege', 'raid', 'late_raid']), 1),
    from: arr(nullable(obj({ year: int, season: int, day: opt(int) })), 5),
    renown: int,
  }),

  risings: list({
    id: nonEmptyStr,
    trait: ref('regionTraits'),
    species: speciesRef,
    /** Every night of a season (0 spring to 3 winter), or the nights a schedule of 18's names. */
    when: obj({ season: opt(int), schedule: opt(nonEmptyStr) }),
    /** The grounds 18 knows (`RISING_PLACES`). */
    where: enumOf(['band', 'shore']),
    count: obj({ min: int, max: int, base: int, divisor: int }),
    warningDays: int,
    party: bool,
    line: nonEmptyStr,
  }),

  /** `creatures.md` § Great beasts, Visits (18 § Great beasts); the draw's weights run in this order. */
  greatBeasts: list({
    id: nonEmptyStr,
    species: speciesRef,
    biomes: arr(ref('biomes'), 1),
    peril: int,
    weight: int,
    seasons: arr(int, 1),
    warningDays: int,
    stayDays: int,
    /** The aims 18 knows (`BEAST_AIMS`). */
    aim: enumOf(['larder', 'hoard', 'crops', 'herd', 'wood', 'water', 'works', 'marked']),
    perDay: int,
    /** What it takes, by the kinds its aim knows, and how much of each makes it go; none: its days alone do. */
    sated: arr(obj({ what: enumOf(['food', 'drink', 'hoard', 'crops', 'animal', 'wood']), count: int })),
    /** `wild`: a wild grazer on a day no pastured animal is there to take. */
    livestock: opt(obj({ perDay: int, maxSize: int, fromDay: int, wild: opt(bool) })),
    /** The things of the hall under the open sky it sets alight a day. */
    burnsPerDay: opt(int),
    /** The buildings under the open sky it knocks down a day; `wooden`, those of wood alone. */
    breaks: opt(obj({ perDay: int, wooden: opt(bool) })),
    /** The rules of its own (18 § Great beasts). */
    manner: opt(arr(enumOf(['dives', 'sows', 'catches', 'chills', 'nights', 'stone']), 1)),
    asleep: opt(enumOf(['night'])),
    sack: opt(obj({ count: int, min: int, max: int })),
  }),

  /** `places.md` (27): the kinds of far place, with where they lie, how strong they are and who holds them. */
  placeKinds: list({
    id: nonEmptyStr,
    name: nonEmptyStr,
    /** All a rumour calls it. */
    rumoured: nonEmptyStr,
    glyph: nonEmptyStr,
    fg: colorRef,
    /** A region it may lie in holds it this often, of a thousand. */
    permille: int,
    fixed: obj({ trait: opt(ref('regionTraits')), ruins: opt(bool), beasts: opt(bool) }),
    ground: nonEmptyStr,
    offends: arr(ref('civilizations')),
    wave: int,
    /** Any one of these allows it; a drawn kind has one or more. */
    lies: arr(obj({ volcano: opt(bool), river: opt(bool), deepness: opt(int), peril: opt(int), biomes: opt(arr(ref('biomes'), 1)), people: opt(ref('civilizations')), travel: opt(tupleOf(2, int)) })),
    strength: obj({ base: int, spread: int, perYear: fixed, max: int, near: opt(int), morale: opt(int), emptyYears: opt(int), backPercent: opt(int), backMax: opt(int), wary: opt(bool) }),
    holders: arr(obj({
      species: speciesRef,
      number: obj({ n: opt(int), oneIn: opt(int), each: opt(int), perPoint: opt(int), rest: opt(bool) }),
      onTop: opt(bool), strength: opt(int), tier: opt(int), grain: opt(tupleOf(2, int)), people: opt(ref('civilizations')),
      /** 18's role, and the gear tier it is armed by. */
      role: opt(nonEmptyStr), gear: opt(int), year: opt(int),
    })),
  }),

  placeGrounds: list({ id: nonEmptyStr, spots: arr(nonEmptyStr, 1) }),

  placeHolds: list({
    kind: nonEmptyStr,
    /** The kinds of good 27 knows (`HOLD_WHATS`). */
    what: enumOf(['item', 'animal', 'products', 'arms', 'captive', 'stolen', 'wand', 'artifact', 'grave', 'trophy', 'took', 'caravan']),
    goods: opt(arr(ref(['items', 'creatures']), 1)),
    materials: opt(arr(materialRef, 1)),
    ofTheRock: opt(enumOf(['gem', 'flux', 'ore'])),
    count: tupleOf(2, int),
    permille: int,
    withAbove: opt(bool),
    on: nonEmptyStr,
    where: opt(obj({ volcano: opt(bool), tier: opt(int), biome: opt(ref('biomes')), beast: opt(ref('creatures')) })),
  }),

  placeNames: {
    shape: 'map',
    row: obj({
      first: arr(nonEmptyStr, 1),
      forms: arr(obj({ kinds: arr(nonEmptyStr, 1), people: opt(ref('civilizations')), form: nonEmptyStr, first: opt(arr(nonEmptyStr, 1)), second: arr(nonEmptyStr, 1) }), 1),
    }),
  },

  grudgeKinds: list({
    id: nonEmptyStr,
    /** Who did it; absent: any of them, or a raid of the hall's own. */
    taker: opt(enumOf(['thief', 'goblins', 'bandits', 'beast'])),
    places: arr(nonEmptyStr),
    /** How long they keep the things; absent: until the hall comes for them. */
    years: opt(int),
  }),

  gearTiers: list({
    tier: int,
    metal: nullable(ref('metals')),
    kits: record(arr(obj({ item: itemRef, chance: int, count: opt(int), stone: opt(materialRef), oneOf: opt(arr(itemRef)), fallback: opt(itemRef), material: opt(materialRef) }))),
  }),

  cavernSpawns: list({
    tier: int,
    species: speciesRef,
    initial: str,
    cap: int,
    respawnPermille: int,
  }),

  deepThresholds: list({
    level: int,
    pressure: int,
    emergence: arr(obj({ species: speciesRef, count: int }), 1),
    text: str,
  }),

  caravanGoods: list({
    civ: ref('civilizations'),
    entries: arr(
      obj({
        item: oneOf(
          ref(['items', 'creatures'], { allowTag: true }),
          arr(ref(['items', 'creatures'], { allowTag: true })),
        ),
        materials: arr(obj({ material: str, weight: int })),
        count: tupleOf(2, int),
        weight: int,
        container: opt(itemRef),
        rare: opt(bool),
        rareAdds: opt(arr(str)),
        extra: opt(obj({ permille: int, minReputation: opt(int) })),
        sundries: opt(bool),
        units: opt(int),
        biomes: opt(arr(biomeRef, 1)),
      }),
    ),
  }),

  preferences: list({
    civ: ref('civilizations'),
    key: nonEmptyStr,
    percent: int,
    reputationPenalty: opt(int),
  }),

  reputationEvents: list({ event: nonEmptyStr, delta: str, civ: str }),

  hints: rows({ id: nonEmptyStr, trigger: str, text: nonEmptyStr }),

  // In table order: the tutorial's steps run in the order the table lists them.
  tutorial: list({ id: nonEmptyStr, check: nonEmptyStr, highlight: nonEmptyStr, text: nonEmptyStr }),

  milestones: rows({ id: nonEmptyStr, trigger: str, text: nonEmptyStr }),

  confirmations: rows({ id: nonEmptyStr, text: nonEmptyStr, default: enumOf(['yes', 'no']) }),

  keymap: list({ context: nonEmptyStr, key: nonEmptyStr, action: nonEmptyStr }),

  instruments: rows({
    id: nonEmptyStr,
    name: nonEmptyStr,
    wave: enumOf(['sine', 'triangle', 'sawtooth']),
    attackMs: intIn(0, 10000),
    decayMs: intIn(0, 10000),
    sustainPercent: intIn(0, 100),
    releaseMs: intIn(0, 10000),
    levelPercent: intIn(1, 100),
    filterHz: intIn(100, 20000),
    detuneCents: intIn(0, 100),
    reverbPercent: intIn(0, 100),
  }),

  tunes: rows({
    id: nonEmptyStr,
    name: nonEmptyStr,
    role: enumOf(['intro', 'deep_intro', 'menu', 'fortress', 'tense', 'victory', 'lament', 'festival', 'deep', 'winter']),
    tempo: intIn(20, 400),
    mode: str,
    source: nonEmptyStr,
    voices: arr(obj({ instrument: ref('instruments'), notes: score }), 1),
  }),

  sounds: rows({
    id: nonEmptyStr,
    name: nonEmptyStr,
    plays: arr(nonEmptyStr, 1),
    cadenceMs: intIn(0, 60000),
    gapMs: intIn(0, 600000),
    levelPercent: intIn(1, 100),
    toneHz: intIn(0, 12000),
    partials: arr(numIn(0.25, 16)),
    tonePercent: intIn(0, 100),
    toneDecayMs: intIn(0, 2000),
    glidePercent: intIn(-100, 90),
    thudHz: intIn(0, 2000),
    thudPercent: intIn(0, 100),
    thudDecayMs: intIn(0, 2000),
    noiseHz: intIn(0, 16000),
    noiseQ: numIn(0.1, 30),
    noisePercent: intIn(0, 100),
    noiseDecayMs: intIn(0, 2000),
    hits: intIn(1, 8),
    hitGapMs: intIn(0, 1000),
    varyPercent: intIn(0, 50),
    attackMs: opt(intIn(3, 1000)),
    steps: opt(arr(numIn(0.25, 4), 1)),
  }),

  intro: {
    shape: 'map',
    row: (v, c) => {
      const before = c.issues.length;
      obj({
        scenes: arr(obj({ id: nonEmptyStr, ms: intIn(1, 120000), backdrop: nonEmptyStr }), 1),
        cues: arr(obj({
          scene: nonEmptyStr,
          sprite: arr(nonEmptyStr, 1),
          color: opt(colorRef),
          at: tupleOf(2, int),
          to: opt(tupleOf(2, int)),
          from: intIn(0, 120000),
          arrive: opt(intIn(0, 120000)),
          until: opt(intIn(0, 120000)),
          step: opt(intIn(1, 10000)),
          effect: opt(enumOf(['rise'])),
        })),
        captions: arr(obj({ id: nonEmptyStr, scene: nonEmptyStr, from: intIn(0, 120000), until: intIn(0, 120000) })),
        colors: arr(obj({ glyph: nonEmptyStr, color: colorRef })),
        art: arr(obj({ id: nonEmptyStr, rows: arr(str, 1) }), 1),
      })(v, c);
      if (c.issues.length === before) introRefs(v, c);
    },
  },

  deepIntro: {
    shape: 'map',
    row: (v, c) => {
      const before = c.issues.length;
      const time = intIn(0, 120000);
      obj({
        colors: arr(obj({ id: nonEmptyStr, hex: nonEmptyStr }), 1),
        cycles: arr(obj({ id: nonEmptyStr, colors: arr(nonEmptyStr, 2), step: intIn(1, 10000), drift: tupleOf(2, int) })),
        inks: arr(obj({ ink: nonEmptyStr, glyph: nonEmptyStr, fg: nonEmptyStr, bg: nonEmptyStr, density: opt(intIn(1, 100)) }), 1),
        parts: arr(obj({ part: enumOf(DEEP_INTRO_PARTS), inks: arr(nonEmptyStr, 1) })),
        scenes: arr(obj({ id: nonEmptyStr, ms: intIn(1, 120000), fill: nonEmptyStr }), 1),
        layers: arr(obj({
          scene: nonEmptyStr,
          sprite: arr(nonEmptyStr, 1),
          at: tupleOf(2, int),
          to: opt(tupleOf(2, int)),
          from: time,
          arrive: opt(time),
          until: opt(time),
          step: opt(intIn(1, 10000)),
          depth: numIn(-4, 4),
          tile: opt(enumOf(['x', 'y', 'xy'])),
        })),
        camera: arr(obj({ scene: nonEmptyStr, at: time, x: numIn(-1000, 1000), y: numIn(-1000, 1000), move: enumOf(['cut', 'linear', 'ease']) })),
        effects: arr(obj({ scene: nonEmptyStr, effect: enumOf(['shake', 'flash', 'fade_in', 'fade_out', 'static']), from: time, until: time, value: opt(intIn(0, 100)) })),
        captions: arr(obj({ id: nonEmptyStr, scene: nonEmptyStr, from: time, until: time })),
        art: arr(obj({ id: nonEmptyStr, rows: arr(str, 1) }), 1),
      })(v, c);
      if (c.issues.length === before) deepIntroRefs(v, c);
    },
  },

  strings: { shape: 'map', row: record(str) },
};

/** Validate one table's parsed JSON. Returns the issues and the references it used. */
export function validateTable(
  name: string,
  data: unknown,
): { issues: ValidationIssue[]; refs: RefUse[] } {
  const schema = SCHEMAS[name];
  const issues: ValidationIssue[] = [];
  const refs: RefUse[] = [];
  if (schema === undefined) {
    issues.push({ table: name, row: '-', field: '-', message: 'no schema for this table' });
    return { issues, refs };
  }
  if (schema.shape === 'map') {
    schema.row(data, { table: name, row: '-', field: '', issues, refs });
    return { issues, refs };
  }
  if (!Array.isArray(data)) {
    issues.push({ table: name, row: '-', field: '-', message: `expected an array, got ${describe(data)}` });
    return { issues, refs };
  }
  data.forEach((row, i) => {
    const rowId =
      row !== null && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string'
        ? (row as { id: string }).id
        : `#${i}`;
    schema.row(row, { table: name, row: rowId, field: '', issues, refs });
  });
  return { issues, refs };
}

export const TABLE_NAMES: readonly string[] = Object.freeze(Object.keys(SCHEMAS).sort());

/** `places.md`: every kind lies on a ground that exists, and every good on a spot of its kind's ground. */
function placeIssues(data: Readonly<Record<string, unknown>>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const rows = data['placeKinds'] as { id: string; ground: string; permille: number; lies: unknown[] }[];
  const kinds = new Map(rows.map((k) => [k.id, k]));
  const spots = new Map((data['placeGrounds'] as { id: string; spots: string[] }[]).map((g) => [g.id, g.spots]));
  for (const k of rows) {
    if (!spots.has(k.ground)) issues.push({ table: 'placeKinds', row: k.id, field: 'ground', message: `"${k.ground}" is not a ground` });
    if ((k.permille > 0) !== (k.lies.length > 0)) issues.push({ table: 'placeKinds', row: k.id, field: 'lies', message: 'a kind that is drawn says where it lies, and only such a kind does' });
  }
  (data['placeHolds'] as { kind: string; what: string; on: string; goods?: string[]; materials?: string[]; ofTheRock?: string }[]).forEach((h, i) => {
    const kind = kinds.get(h.kind);
    if (kind === undefined) issues.push({ table: 'placeHolds', row: `#${i}`, field: 'kind', message: `"${h.kind}" is not a kind of place` });
    else if (spots.get(kind.ground)?.includes(h.on) !== true) issues.push({ table: 'placeHolds', row: `#${i}`, field: 'on', message: `"${h.on}" is not a spot of the ${kind.ground}` });
    if ((h.what === 'item' || h.what === 'animal') !== (h.goods !== undefined)) issues.push({ table: 'placeHolds', row: `#${i}`, field: 'goods', message: 'an item or an animal is named, and nothing else is' });
    if (h.what === 'item' && h.materials === undefined && h.ofTheRock === undefined) issues.push({ table: 'placeHolds', row: `#${i}`, field: 'materials', message: 'an item has a material' });
  });
  for (const g of data['grudgeKinds'] as { id: string; taker?: string; places: string[] }[]) {
    for (const kind of g.places) if (!kinds.has(kind)) issues.push({ table: 'grudgeKinds', row: g.id, field: 'places', message: `"${kind}" is not a kind of place` });
    if ((g.taker === undefined) !== (g.places.length === 0)) issues.push({ table: 'grudgeKinds', row: g.id, field: 'places', message: 'a taker has a place to go home to, and only a taker does' });
  }
  for (const form of (data['placeNames'] as { forms: { kinds: string[] }[] }).forms) {
    for (const kind of form.kinds) if (!kinds.has(kind)) issues.push({ table: 'placeNames', row: kind, field: 'kinds', message: `"${kind}" is not a kind of place` });
  }
  return issues;
}

/**
 * Validate every table and resolve every `Id<Table>`, returning the issues.
 * `content-pipeline.md` § Loading steps 2 and 3. The caller must already have added the generated
 * rows (`generate.ts` § applyGenerated), because authored rows reference them.
 */
export function validateAll(data: Readonly<Record<string, unknown>>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const refs: RefUse[] = [];

  for (const name of Object.keys(SCHEMAS)) {
    if (!(name in data)) {
      issues.push({ table: name, row: '-', field: '-', message: 'table missing' });
      continue;
    }
    const result = validateTable(name, data[name]);
    issues.push(...result.issues);
    refs.push(...result.refs);
  }
  for (const name of Object.keys(data)) {
    if (!(name in SCHEMAS)) {
      issues.push({ table: name, row: '-', field: '-', message: 'unknown table' });
    }
  }
  if (issues.length > 0) return issues;

  // Ids and tags per table, for reference resolution.
  const ids = new Map<string, Set<string>>();
  const tags = new Map<string, Set<string>>();
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    if (schema.shape !== 'rows') continue;
    const idSet = new Set<string>();
    const tagSet = new Set<string>();
    for (const row of (data[name] ?? []) as { id?: unknown; tags?: unknown }[]) {
      if (typeof row.id === 'string') {
        if (idSet.has(row.id)) {
          issues.push({ table: name, row: row.id, field: 'id', message: 'duplicate id' });
        }
        idSet.add(row.id);
      }
      if (Array.isArray(row.tags)) for (const t of row.tags) tagSet.add(String(t));
    }
    ids.set(name, idSet);
    tags.set(name, tagSet);
  }

  for (const use of refs) {
    const candidates = use.alternation === true ? use.id.split('|') : [use.id];
    for (const candidate of candidates) {
      if (use.allowWords?.includes(candidate) === true) continue;
      const found = use.targets.some(
        (target) =>
          ids.get(target)?.has(candidate) === true ||
          (use.allowTag === true && tags.get(target)?.has(candidate) === true),
      );
      if (!found) {
        issues.push({
          table: use.table,
          row: use.row,
          field: use.field,
          message: `"${candidate}" is not an id in ${use.targets.join(' or ')}`,
        });
      }
    }
  }

  // `content-pipeline.md` § Loading step 4: every listed row exists, once.
  const listed = new Set<string>();
  for (const { table, id } of (data['rowOrder'] ?? []) as { table: string; id: string }[]) {
    const known = ids.get(table);
    if (known === undefined) {
      issues.push({ table: 'rowOrder', row: id, field: 'table', message: `"${table}" is not a table of rows` });
    } else if (!known.has(id)) {
      issues.push({ table: 'rowOrder', row: id, field: 'id', message: `"${id}" is not an id in ${table}` });
    }
    const key = `${table}/${id}`;
    if (listed.has(key)) issues.push({ table: 'rowOrder', row: id, field: 'id', message: `listed twice for ${table}` });
    listed.add(key);
  }

  issues.push(...artifactIssues(data));
  issues.push(...placeIssues(data));

  // 12 § Work orders: a transform recipe has no outputs; every other recipe has at least one.
  for (const r of (data['recipes'] ?? []) as { id: string; outputs?: unknown[]; transform?: boolean; enchant?: string }[]) {
    const outputs = r.outputs?.length ?? 0;
    if ((r.transform === true) !== (r.enchant !== undefined)) issues.push({ table: 'recipes', row: r.id, field: 'enchant', message: 'a transform recipe names its enchantment, and only a transform recipe does' });
    if (r.transform === true && outputs > 0) issues.push({ table: 'recipes', row: r.id, field: 'outputs', message: 'a transform recipe has no outputs' });
    if (r.transform !== true && outputs === 0) issues.push({ table: 'recipes', row: r.id, field: 'outputs', message: 'expected at least 1 entries, got 0' });
  }

  // 12 § Studies: a study opens one workshop or some recipes of its own workshop; the workshop
  // studies are done at a workshop no study opens (the tree is flat); `after` names a study at the
  // same workshop; a study's skills share one labor; only a workshop study names bringing crafts.
  const buildingRows = new Map(((data['buildings'] ?? []) as { id: string; category?: string; magmaVariantOf?: string }[]).map((b) => [b.id, b]));
  const recipeAt = new Map(((data['recipes'] ?? []) as { id: string; workshop: string }[]).map((r) => [r.id, r.workshop]));
  const laborOf = new Map(((data['skills'] ?? []) as { id: string; labor?: string | null }[]).map((k) => [k.id, k.labor ?? null]));
  const studyRows = (data['studies'] ?? []) as { id: string; at: string; skill: string[]; size: number; after?: string; workshop?: string; recipes?: string[]; broughtBy?: string[] }[];
  const studyById = new Map(studyRows.map((st) => [st.id, st]));
  const opened = new Set(studyRows.flatMap((st) => st.workshop === undefined ? [] : [st.workshop]));
  const studied = new Map<string, string>();
  for (const st of studyRows) {
    const issue = (field: string, message: string): void => { issues.push({ table: 'studies', row: st.id, field, message }); };
    if ((st.workshop === undefined) === (st.recipes === undefined || st.recipes.length === 0)) issue('workshop', 'a study opens one workshop or at least one recipe, never both');
    if (st.size <= 0) issue('size', 'a study has a positive size');
    if (buildingRows.get(st.at)?.category !== 'workshop' || buildingRows.get(st.at)?.magmaVariantOf !== undefined) issue('at', `"${st.at}" is not a workshop type of its own`);
    if (new Set(st.skill.map((k) => laborOf.get(k) ?? null)).size !== 1 || laborOf.get(st.skill[0] ?? '') === null) issue('skill', 'a study names one or more skills of one labor');
    if (st.workshop !== undefined) {
      const row = buildingRows.get(st.workshop);
      if (row?.category !== 'workshop' || row.magmaVariantOf !== undefined) issue('workshop', `"${st.workshop}" is not a workshop type of its own`);
      if (opened.has(st.at)) issue('at', 'a workshop study is done at a workshop no study opens');
      if (studyRows.filter((other) => other.workshop === st.workshop).length > 1) issue('workshop', `"${st.workshop}" is opened by more than one study`);
      if (st.after !== undefined) issue('after', 'a workshop study waits on no other study');
    } else if (st.broughtBy !== undefined) issue('broughtBy', 'only a workshop study names bringing crafts');
    for (const recipe of st.recipes ?? []) {
      if (recipeAt.get(recipe) !== st.at) issue('recipes', `"${recipe}" is not made at ${st.at}`);
      const twice = studied.get(recipe);
      if (twice !== undefined) issue('recipes', `"${recipe}" is opened by ${twice} too`);
      studied.set(recipe, st.id);
    }
    if (st.after !== undefined) {
      const first = studyById.get(st.after);
      if (first === undefined || first.at !== st.at || first.recipes === undefined) issue('after', 'after names a recipe study at the same workshop');
      const seen = new Set([st.id]);
      for (let next = first; next?.after !== undefined; next = studyById.get(next.after)) {
        if (seen.has(next.id)) { issue('after', 'the studies wait on each other in a circle'); break; }
        seen.add(next.id);
      }
    }
  }

  // habits.md: each hook of a habit has what it reads, and a creature's own way of one is of a creature that has it (08 § Habits).
  const habitOf = new Map(((data['creatures'] ?? []) as { id: string; habit?: string }[]).map((c) => [c.id, c.habit]));
  for (const h of (data['creatureHabits'] ?? []) as { id: string; hooks: string[]; params: Record<string, unknown>; own?: { species: string }[] }[]) {
    const needs: Record<string, readonly string[]> = { forage: ['target', 'act', 'rest'], signal: ['trigger', 'tells'], infest: ['stock', 'perHead', 'max'], attack_trait: ['ground'],
      herd_response: ['startles', 'response'], quarry_order: ['order'], works_terrain: ['every', 'fells', 'most', 'work'], passage: ['seasons', 'crossing'] };
    for (const hook of h.hooks) for (const name of needs[hook] ?? []) {
      if (h.params[name] === undefined) issues.push({ table: 'creatureHabits', row: h.id, field: `params.${name}`, message: `the ${hook} hook reads "${name}"` });
    }
    for (const o of h.own ?? []) if (habitOf.get(o.species) !== h.id) issues.push({ table: 'creatureHabits', row: h.id, field: 'own', message: `"${o.species}" does not have this habit` });
  }

  // 13 § Corpses: a species' remains are made of the material that shares the item's id.
  const materialIds = ids.get('materials');
  for (const c of (data['creatures'] ?? []) as { id: string; remains?: { item: string }[] }[]) {
    for (const r of c.remains ?? []) {
      if (materialIds?.has(r.item) !== true) issues.push({ table: 'creatures', row: c.id, field: 'remains', message: `"${r.item}" has no material of the same id` });
    }
  }

  // `regions-biomes-and-traits.md` § Signatures: a row is a biome, `geology:<template>` or
  // `trait:<trait>`; a good is a material id, a material class or one of the words.
  const materialClasses = new Set(((data['materials'] ?? []) as { class?: string }[]).map((m) => String(m.class)));
  const soilDropIds = new Set(((data['materials'] ?? []) as { id: string; class?: string; tags?: string[] }[]).filter((m) => m.class === 'soil' && m.tags?.includes('soil_drop') === true).map((m) => m.id));
  const biomeSoil = new Map(((data['biomes'] ?? []) as { id: string; soilDepth?: number; soil?: { material: string }[] }[]).map((b) => [b.id, (b.soilDepth ?? 0) > 0 ? (b.soil ?? []).map((s) => s.material) : []]));
  for (const sig of (data['signatures'] ?? []) as { id: string; has: string[]; lacks: string[] }[]) {
    const [kind, rest] = sig.id.includes(':') ? sig.id.split(':', 2) as [string, string] : ['biome', sig.id];
    const table = kind === 'geology' ? 'geologyTemplates' : kind === 'trait' ? 'regionTraits' : kind === 'biome' ? 'biomes' : '';
    if (ids.get(table)?.has(rest) !== true) issues.push({ table: 'signatures', row: sig.id, field: 'id', message: `"${sig.id}" is not a biome, geology:<template> or trait:<trait>` });
    for (const good of [...sig.has, ...sig.lacks]) {
      if (SIGNATURE_WORDS.includes(good) || materialIds?.has(good) === true || materialClasses.has(good)) continue;
      issues.push({ table: 'signatures', row: sig.id, field: 'has', message: `"${good}" is not a material, a material class or a signature word` });
    }
    // A site's soil goods come from its soil: no row names a `soil_drop` soil as had, and a
    // biome's row names none of its own soil materials as lacking.
    for (const good of sig.has) {
      if (soilDropIds.has(good)) issues.push({ table: 'signatures', row: sig.id, field: 'has', message: `"${good}" is a soil_drop soil: a site has it when its soil does` });
    }
    const soil = kind === 'biome' ? biomeSoil.get(rest) : undefined;
    for (const good of sig.lacks) {
      if (soil?.includes(good) === true) issues.push({ table: 'signatures', row: sig.id, field: 'lacks', message: `"${good}" is in the biome's soil` });
    }
  }

  // F-07: at least one item type carries the tag fuel.
  if (!tags.get('items')?.has('fuel')) {
    issues.push({ table: 'items', row: '-', field: 'tags', message: 'at least one item type must carry tag fuel' });
  }

  // F-07: stage: 'next' only on outputs whose input has materials with nextStage.
  const materialsWithNext = new Set<string>();
  for (const m of (data['materials'] ?? []) as { id?: string; nextStage?: string }[]) {
    if (typeof m.id === 'string' && typeof m.nextStage === 'string') {
      materialsWithNext.add(m.id);
    }
  }

  for (const r of (data['recipes'] ?? []) as {
    id: string;
    inputs?: { match?: string; material?: string; materials?: string[] }[];
    outputs?: { material?: { from?: string; index?: number; stage?: string } }[];
  }[]) {
    for (const out of r.outputs ?? []) {
      if (out.material?.stage === 'next') {
        const inputIdx = out.material.index ?? 0;
        const input = r.inputs?.[inputIdx];
        let hasNext = false;
        if (input?.materials && input.materials.length > 0) {
          hasNext = input.materials.some((m) => materialsWithNext.has(m));
        } else if (input?.material && input.material !== 'any') {
          hasNext = materialsWithNext.has(input.material);
        } else if (input?.match) {
          const itemRows = (data['items'] ?? []) as { id: string; materials?: string[] | 'any' }[];
          const item = itemRows.find((it) => it.id === input.match);
          if (item?.materials === 'any') {
            hasNext = materialsWithNext.size > 0;
          } else if (Array.isArray(item?.materials)) {
            const matClasses = new Set(item.materials);
            const mats = (data['materials'] ?? []) as { id: string; class: string; nextStage?: string }[];
            hasNext = mats.some((m) => matClasses.has(m.class) && m.nextStage !== undefined);
          }
        }
        if (!hasNext) {
          issues.push({
            table: 'recipes',
            row: r.id,
            field: 'outputs',
            message: "stage: 'next' only on outputs whose input has materials with nextStage",
          });
        }
      }
    }
  }

  // music.md: no instrument sounds harsh, every voice of a tune has the same length, and every
  // role has a tune.
  for (const row of (data['instruments'] ?? []) as { id: string; wave: string; filterHz: number }[]) {
    if (row.wave === 'sawtooth' && row.filterHz > 2000) {
      issues.push({ table: 'instruments', row: row.id, field: 'filterHz', message: 'a sawtooth instrument is filtered at 2000 Hz or below' });
    }
  }
  const roles = new Set<string>();
  for (const row of (data['tunes'] ?? []) as { id: string; role: string; voices: { notes: string }[] }[]) {
    roles.add(row.role);
    const lengths = new Set(row.voices.map((voice) => {
      const parsed = parseScore(voice.notes);
      return typeof parsed === 'string' ? -1 : parsed.steps;
    }));
    if (lengths.size > 1) {
      issues.push({ table: 'tunes', row: row.id, field: 'voices', message: `the voices differ in length (${Array.from(lengths).join(', ')} steps)` });
    }
  }
  for (const role of ['intro', 'deep_intro', 'menu', 'fortress', 'tense', 'victory', 'lament', 'festival', 'deep', 'winter']) {
    if (!roles.has(role)) issues.push({ table: 'tunes', row: '-', field: 'role', message: `no ${role} tune` });
  }

  // sounds.md: every `plays` entry has one of the forms and names a job type that exists; a work
  // sound has a cadence; a sound has a layer that sounds.
  const jobTypes = new Set(((data['jobTypes'] ?? []) as { id: string }[]).map((row) => row.id));
  const buildingTypes = new Set(((data['buildings'] ?? []) as { id: string }[]).map((row) => row.id));
  for (const row of (data['sounds'] ?? []) as SoundDef[]) {
    for (const entry of row.plays) {
      const m = SOUND_TRIGGER.exec(entry);
      if (m === null) issues.push({ table: 'sounds', row: row.id, field: 'plays', message: `"${entry}" is not a trigger` });
      else if (m[2] !== undefined && !jobTypes.has(m[2])) issues.push({ table: 'sounds', row: row.id, field: 'plays', message: `no job type ${m[2]}` });
      else if (m[3] !== undefined && (m[1] !== 'work' || m[2] !== 'craft' || !buildingTypes.has(m[3]))) issues.push({ table: 'sounds', row: row.id, field: 'plays', message: `"${entry}" is not a workshop's craft` });
      else if (m[4] === 'moment' && m[8] !== undefined) issues.push({ table: 'sounds', row: row.id, field: 'plays', message: `"${entry}": a moment is heard in the middle, at no tile` });
      else if (m[9] === 'ui' && !SOUND_UI_NAMES.includes(m[10] ?? '')) issues.push({ table: 'sounds', row: row.id, field: 'plays', message: `no interface sound ${m[10]}` });
      else if (m[9] === 'ambient' && !SOUND_AMBIENT_LAYERS.includes(m[10] ?? '')) issues.push({ table: 'sounds', row: row.id, field: 'plays', message: `no ambience layer ${m[10]}` });
      else if ((m[1] === 'work' || m[9] === 'ambient') && row.cadenceMs <= 0) issues.push({ table: 'sounds', row: row.id, field: 'cadenceMs', message: 'a work or ambient sound has a cadence' });
    }
    const tone = row.toneHz > 0 && row.tonePercent > 0 && row.partials.length > 0;
    const thud = row.thudHz > 0 && row.thudPercent > 0;
    const noise = row.noiseHz > 0 && row.noisePercent > 0;
    if (!tone && !thud && !noise) issues.push({ table: 'sounds', row: row.id, field: 'levelPercent', message: 'the sound has no layer' });
  }

  return issues;
}
