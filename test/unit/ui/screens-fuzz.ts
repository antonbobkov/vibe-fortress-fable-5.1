/**
 * The screens of a whole game under keys and clicks by chance (review of the screens, 2026-12-26).
 *
 * A player drawn from a seed opens panels, presses the keys they show and some they do not, types into fields, clicks rows,
 * buttons and the map, drags, turns the wheel, lets time run, saves, loads and goes out to the menus. Beside the game runs a
 * second one without a screen that is given the same commands. After each step:
 *
 * - nothing throws, and drawing again without any change draws the same;
 * - no text holds `undefined`, a raw string key, an unfilled `{name}` or a character the font has not;
 * - nothing is written past the window's edge, the panel's sides or, in glyph mode, its last row;
 * - a key shown does something somewhere (`keys` says how often it did), and one that works is shown;
 * - what is typed into a field goes into the field and nowhere else;
 * - a list keeps the row it stood on when time goes by;
 * - `Esc` a few times leads back to the map;
 * - the two games stay the same world: looking changes nothing.
 */

import '@app/graphics-kit';
import { roundTrip } from '@app/game-save';
import { Game } from '@app/game';
import type { HeadlessGame } from '@app/headless';
import { LegendStore } from '@app/legend';
import { LoadoutStore } from '@app/loadout-store';
import { SaveManager } from '@app/save-manager';
import { nullCanvasFactory } from '@app/screenshot';
import { SettingsStore } from '@app/settings-store';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import { MemoryStorage } from '@platform/storage';
import type { KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import { tokenSpec } from '@ui/keymap';
import { keySpans } from '@ui/widgets/label';
import { Surface } from '@ui/surface';


export interface ScreensOptions {
  readonly seed: string;
  readonly registry: Registry;
  /** The save the game opens on; none: it opens on the main menu. */
  readonly blob?: Uint8Array;
  readonly steps: number;
  readonly display: 'glyphs' | 'graphics';
  readonly width?: number;
  readonly height?: number;
  /** The menus, the world and the embark: more of the doors that lead out of the hall. */
  readonly outside?: boolean;
  /** Only look: panels, their tabs, rows and arrows, clicks on the map, and a few ticks after each, so that a reader with a memory shows. */
  readonly looks?: boolean;
  /** Stop after so many milliseconds of real time. */
  readonly forMs?: number;
}

export interface KeyUse { seen: number; pressed: number; acted: number; }

export interface ScreensRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
  /** Each key shown, by `panel | [k] caption`. */
  readonly keys: Record<string, KeyUse>;
  /** Keys that did something and were not on the screen: `panel | k` and what they did. */
  readonly unshown: Record<string, { n: number; did: string }>;
  /** Commands refused, by `panel | how | reason`. */
  readonly refused: Record<string, number>;
  /** Lines that end or hold a cut (`»`), one of each shape. */
  readonly cuts: Record<string, string>;
  /** Texts a width cut with no `»`, by place: what was drawn, `|`, what was not. */
  readonly clipped: Record<string, string>;
  /** Keys that a place shows with two captions at once. */
  readonly twice: Record<string, number>;
  /** Graphics mode: keys written in brackets where the others are drawn as caps. */
  readonly uncapped: Record<string, string>;
  /** The slowest drawing of each place, ms. */
  readonly slow: Record<string, number>;
}

/** Numbers drawn from a text, the same on every machine. */
export function dice(seed: string): (n: number) => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (n) => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object|\bInfinity\b|\bnull\b|\b(?:ui|announce|legend|hint|reason|thought|event)\.[a-z_]+\.?[a-z_]*|\{\w+(?:\|[^}]*)?\}|\b[a-z]{2,}_[a-z]{2,}/;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const NAMED = ['Enter', 'Enter', 'Enter', '↑', '↓', '↓', '↓', '←', '→', 'PageUp', 'PageDown', 'Tab', 'Backspace', 'Delete', 'Home', 'End', 'Space', '+', '-', '=', '*', '/', '[', ']', '<', '>', ',', '.', '?', 'F1', 'F6', '1', '2', '3', '4', '5', '9', '0'];
const PANELS = 'dbzuljosmntcpeakfyr';

export const press = (key: string, mods: { shift?: boolean; ctrl?: boolean } = {}): KeyPress => ({ key, repeat: false, shift: mods.shift === true, ctrl: mods.ctrl === true, alt: false, meta: false });

const plain = (text: string): string => text.replace(/\d+/g, 'N').replace(/\s+/g, ' ').trim();

export interface Token { readonly key: string; readonly caption: string; readonly col: number; readonly row: number; }

/** The `[k] words` of the screen's lines within a rect. */
export function tokensIn(lines: readonly string[], rect: Rect): Token[] {
  const out: Token[] = [];
  for (let row = rect.row; row < rect.row + rect.rows; row += 1) {
    const chars = Array.from(lines[row] ?? '').slice(rect.col, rect.col + rect.cols);
    const spans = keySpans(chars);
    spans.forEach((span, k) => {
      const key = chars.slice(span.from + 1, span.close).join('');
      // A check box, a value, a number stepper's arrows and an artifact's name in brackets are no keys.
      if (/^\s*$|[■∙xX ]$/.test(key) && key !== 'x') return;
      const end = spans[k + 1]?.from ?? chars.length;
      // The panel's own `[x]` at the end of its title row is a button for the mouse, no key.
      if (row === rect.row && key === 'x' && end === chars.length) return;
      const caption = chars.slice(span.close + 1, end).join('').split(/\s{2,}|[│»]/)[0]?.trim() ?? '';
      out.push({ key, caption, col: rect.col + span.from, row });
    });
  }
  return out;
}

/** What throws a wrench into a whole-screen comparison: the game reads the clock for its blinking. */
let clock = 1_800_000_000_000;
const realNow = Date.now;

/** Run `work` with `Date.now` under the script's hand. */
async function withClock<T>(work: () => Promise<T>): Promise<T> {
  Date.now = () => clock;
  try {
    return await work();
  } finally {
    Date.now = realNow;
  }
}

/** Where drawing went out of bounds since the last look. */
interface Strays { edge: Map<string, string>; panel: Map<string, string>; glyphs: Map<string, string>; }

export async function playScreens(options: ScreensOptions): Promise<ScreensRun> {
  return withClock(() => play(options));
}

async function play(options: ScreensOptions): Promise<ScreensRun> {
  const { registry } = options;
  const roll = dice(`screens/${options.seed}`);
  const pick = <T>(from: readonly T[]): T => from[roll(from.length)] as T;
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const keys: Record<string, KeyUse> = {};
  const unshown: Record<string, { n: number; did: string }> = {};
  const refused: Record<string, number> = {};
  const cuts: Record<string, string> = {};
  const slow: Record<string, number> = {};
  const clipped: Record<string, string> = {};
  const twice: Record<string, number> = {};
  const uncapped: Record<string, string> = {};
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  const story: string[] = [];
  const told = new Set<string>();
  const fault = (kind: string, text: string): void => {
    count(`fault.${kind}`);
    const shape = `${kind}: ${plain(text)}`;
    if (told.has(shape) || faults.length >= 200) return;
    told.add(shape);
    faults.push(`${kind}: ${text} || ${story.slice(-7).join(' ; ')}`);
  };

  // ---------- the game and its shadow ----------
  const storage = new MemoryStorage();
  const saves = new SaveManager(storage);
  const game = new Game({
    canvas: nullCanvasFactory(1, 1), seed: 'screens', registry, createCanvas: nullCanvasFactory, devicePixelRatio: 1, width: options.width ?? 1920, height: options.height ?? 1080,
    reducedMotion: true, systemReducedMotion: () => true, settingsStore: new SettingsStore(storage), saves, legends: new LegendStore(storage), loadouts: new LoadoutStore(storage), musicRandom: () => 0.5,
    randomSeed: () => `world-${roll(6)}`, offerTutorial: options.outside === true,
    files: { download: () => count('download'), pick: async () => (options.blob === undefined ? null : options.blob) },
  });
  let shadow: HeadlessGame | null = null;
  let shadowOf: HeadlessGame | null = null as HeadlessGame | null;
  let hashedAt = 0;
  const reshadow = (): void => {
    if (!game.host.started || game.host.playground !== null) { shadow = null; shadowOf = null; return; }
    shadowOf = game.host.headless;
    shadow = roundTrip(shadowOf, game.host.worldMap === null ? {} : { worldMap: game.host.worldMap }).game;
    hashedAt = shadowOf.tick;
    if (shadow.hash() !== shadowOf.hash()) { fault('save', 'the game saved and loaded is another world'); shadow = null; }
  };
  let named = 0;
  let submitted: Command[] = [];
  const submit = game.host.submit.bind(game.host);
  game.host.submit = (command: Command): boolean => {
    submitted.push(command);
    if (/^(?:CreateSquad|Rename|NameAnimal)/.test(command.type)) named = 3;
    count(`command.${command.type}`);
    const live = game.host.headless === shadowOf && !game.host.viewOnly && game.host.playground === null;
    const sealed = game.host.world.events.isSealed;
    const done = submit(command);
    if (shadow !== null && live) {
      shadow.world.submit(structuredClone(command));
      if (game.host.speed() === 0 && !sealed) shadow.world.commandPhase(true);
    }
    return done;
  };
  const step = game.host.step.bind(game.host);
  game.host.step = (n: number): void => {
    for (let k = 0; k < n; k += 1) {
      // The tick a hall falls on turns its game view only: the twin plays that tick too, and none after.
      const live = shadow !== null && game.host.headless === shadowOf && !game.host.viewOnly;
      const before = game.host.headless.tick;
      step(1);
      if (live && shadow !== null && shadowOf !== null && shadowOf.tick > before) shadow.step(1);
    }
  };
  const compare = (): void => {
    if (shadow === null || shadowOf === null || game.host.headless !== shadowOf) return;
    count('compared');
    if (shadow.hash() !== shadowOf.hash()) {
      fault('hash', `the game with a screen and the one without part between tick ${hashedAt} and ${shadowOf.tick} (${differing(shadowOf, shadow)})`);
      reshadow();
    }
    hashedAt = shadowOf.tick;
  };

  // ---------- what is drawn ----------
  const strays: Strays = { edge: new Map(), panel: new Map(), glyphs: new Map() };
  let bounds: { rect: Rect; over: boolean; surface: Surface } | null = null;
  const protoPut = Surface.prototype.put;
  const protoText = Surface.prototype.text;
  const fort = game.fortress as unknown as { drawSidebar(surface: Surface, shown: Rect): void; onEvents(events: readonly GameEvent[]): void };
  const drawSidebar = fort.drawSidebar.bind(game.fortress);
  fort.drawSidebar = (surface, shown) => {
    const layout = game.compositor.layout;
    bounds = { rect: shown, over: layout.over === true, surface };
    try { drawSidebar(surface, shown); } finally { bounds = null; }
  };
  let how = 'start';
  const heard = fort.onEvents.bind(game.fortress);
  fort.onEvents = (events) => {
    for (const e of events) {
      if (e.type !== 'CommandRejected') continue;
      const command = (e as unknown as { command?: Command }).command;
      const at = `${where()} | ${how} | ${command?.type ?? ''}: ${String(e['reason'])}`;
      refused[at] = (refused[at] ?? 0) + 1;
    }
    heard(events);
  };
  Surface.prototype.put = function put(this: Surface, col: number, row: number, glyph: number, fg: number, bg: number): void {
    if (glyph !== 32 && glyph !== 0) {
      if (!this.inside(col, row)) {
        const at = `${where()}${bounds !== null && bounds.surface !== this ? ' (scrolled)' : ''} at ${col < 0 ? 'left' : col >= this.cols ? 'right' : 'foot'}`;
        const was = strays.edge.get(at) ?? '';
        if (was.length < 90) strays.edge.set(at, `${was}${this.glyphs.char(glyph)}`);
      } else if (bounds !== null && bounds.surface === this && !bounds.over && (col < bounds.rect.col || row >= bounds.rect.row + bounds.rect.rows)) {
        const at = `${where()} ${col < bounds.rect.col ? 'left of the panel' : 'past its last row'}`;
        const was = strays.panel.get(at) ?? '';
        if (was.length < 90) strays.panel.set(at, `${was}${this.glyphs.char(glyph)}`);
      }
    }
    protoPut.call(this, col, row, glyph, fg, bg);
  };
  Surface.prototype.text = function text(this: Surface, col: number, row: number, words: string, fg: number, bg?: number, width = Infinity): number {
    const chars = Array.from(words);
    for (const ch of chars) if (ch !== '?' && this.glyphs.index(ch) === this.glyphs.unknown) strays.glyphs.set(`${where()} "${ch}" U+${(ch.codePointAt(0) ?? 0).toString(16)} in "${words}"`, ch);
    if (chars.length > width && chars.slice(Math.max(0, width)).join('').trim() !== '') {
      const shape = `${where()} | ${plain(words)}`;
      if (clipped[shape] === undefined && Object.keys(clipped).length < 500) clipped[shape] = `"${chars.slice(0, width).join('')}|${chars.slice(width).join('')}"`;
    }
    return protoText.call(this, col, row, words, fg as never, bg as never, width);
  };
  /** The place of the player: the screen, and in the hall the open panel and what is open in it. */
  function where(): string {
    if (game.screen !== 'fortress') {
      const top = game.topScreen as unknown as { tab?: unknown; id: string };
      return `${game.screen}${typeof top?.tab === 'number' ? `/${top.tab}` : ''}`;
    }
    const ui = game.ui;
    if (ui.panel === null) return 'map';
    const f = game.fortress as unknown as Record<string, Record<string, unknown>>;
    let sub = '';
    if (ui.panel === 'units' || ui.panel === 'animals') sub = `/${String(f[ui.panel]!['tab'])}`;
    else if (ui.panel === 'log') sub = `/${String(game.fortress.logFilter)}`;
    else if (ui.panel === 'help') sub = `/${String(f['help']!['tab'])}`;
    else if (ui.panel === 'look') sub = `/${game.fortress.lookAt.kind}`;
    else if (ui.panel === 'building') sub = '';
    return `${ui.sidebar ? '' : 'hidden '}${ui.panel}${sub}`;
  }
  const surface = (): Surface => game.uiSurface as Surface;
  /** The grid at the usual interface scale: a larger scale leaves less than the game is laid out for. */
  const usual = game.viewCols;
  /** The cells the player reads as text: the panel, or the whole of a screen that is not the hall. */
  const area = (): Rect => {
    if (game.screen !== 'fortress') return { col: 0, row: 0, cols: game.viewCols, rows: game.viewRows };
    return game.compositor.layout.sidebar ?? { col: 0, row: game.compositor.layout.status.row, cols: game.viewCols, rows: 0 };
  };
  const status = (): Rect => game.compositor.layout.status;
  const fingerprint = (): string => {
    const s = surface();
    let h = 2166136261;
    const add = (n: number): void => { h = Math.imul(h ^ n, 16777619) >>> 0; };
    const c = s.cells;
    for (let i = 0; i < c.glyph.length; i += 1) { add(c.glyph[i] as number); add(c.fg[i] as number); add(c.bg[i] as number); }
    const at = game.host.started && game.screen === 'fortress' ? game.mapView.centre() : null;
    return `${where()}|${h}|${at === null ? '' : `${at.x},${at.y},${at.z}`}|${game.host.speed()}|${s.marks.length}`;
  };
  const selectedRow = (): string | null => {
    const a = area();
    const s = surface();
    const rows = s.marks.filter((m) => m.kind === 'row' && m.selected && m.rect.row >= a.row && m.rect.row < a.row + a.rows && m.rect.col >= a.col);
    if (rows.length !== 1) return null;
    const m = rows[0]!;
    return Array.from(s.lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).join('');
  };

  /** Look at the screen as it is drawn now. */
  const look = (): void => {
    const place = where();
    const lines = surface().lines();
    const a = area();
    const b = status();
    const read = (rect: Rect, name: string): void => {
      for (let row = rect.row; row < rect.row + rect.rows; row += 1) {
        const text = Array.from(lines[row] ?? '').slice(rect.col, rect.col + rect.cols).join('');
        // The seed of a world and a save's name are the player's own words.
        if (BAD_TEXT.test(text) && !(game.screen !== 'fortress' && /seed|deep-|manual-|auto-|snapshot|final-/i.test(text)) && !/^debug/.test(place)) fault('text', `${name}: "${text.trim()}"`);
        if (/\[[^\s[\]]{1,6} >(?![^\]]*[\]»])/.test(text)) fault('text', `${name}: a path broken in two: "${text.trim()}"`);
        if (text.includes('»') && game.viewCols >= usual) {
          const shape = `${name} | ${plain(text.replace(/[A-Z][a-z]+/g, 'A'))}`;
          if (cuts[shape] === undefined && Object.keys(cuts).length < 3000) cuts[shape] = text.trim();
        }
      }
    };
    read(a, place);
    if (game.screen === 'fortress') { read(b, 'status'); read(game.compositor.layout.log, 'strip'); }
    // At a larger scale the grid is under what the game is laid out for (1920 x 1080 only).
    for (const [at, text] of strays.edge) if (game.viewCols >= usual) fault('edge', `${at}: "${text}"`);
    for (const [at, text] of strays.panel) if (game.viewCols >= usual) fault('panel', `${at}: "${text}"`);
    for (const [at] of strays.glyphs) fault('glyph', at);
    strays.edge.clear(); strays.panel.clear(); strays.glyphs.clear();
    const seen = new Map<string, string>();
    const drawn = game.display === 'graphics' ? surface().marks.filter((m) => m.kind !== 'panel' && m.kind !== 'row' && m.kind !== 'frame' && m.rect.rows === 1) : null;
    const held = (t: Token): boolean => drawn === null || drawn.some((m) => m.rect.row === t.row && m.rect.col <= t.col && m.rect.col + m.rect.cols > t.col + 1);
    for (const t of tokensIn(lines, a)) {
      const id = `${place} | [${t.key}] ${plain(t.caption)}`;
      if (!held(t)) uncapped[id] = Array.from(lines[t.row] ?? '').slice(a.col).join('').trim();
      (keys[id] ??= { seen: 0, pressed: 0, acted: 0 }).seen += 1;
      const other = seen.get(t.key);
      if (other !== undefined && other !== '' && t.caption !== '' && other !== plain(t.caption) && game.screen === 'fortress' && !place.startsWith('help') && !place.startsWith('log')) { const at = `${place}: [${t.key}] is "${other}" and "${plain(t.caption)}"`; twice[at] = (twice[at] ?? 0) + 1; }
      seen.set(t.key, plain(t.caption));
    }
  };

  // ---------- what the player does ----------
  const safely = async (what: string, act: () => void | Promise<void>): Promise<boolean> => {
    story.push(`${where()}: ${what}`);
    if (story.length > 60) story.shift();
    how = what.replace(/ .*/, '');
    try {
      await act();
      await game.settled();
      await new Promise((done) => { setImmediate(done); });
      await game.settled();
      return true;
    } catch (error) {
      const e = error as Error;
      fault('threw', `${what} in ${where()}: ${e.message} ${(e.stack ?? '').split('\n').slice(1, 5).map((l) => l.trim().replace(/^at /, '').replace(/file:\/\/\S*\/src\//, 'src/').replace(/\(\S*\/src\//, '(src/')).join(' < ')}`);
      return false;
    }
  };
  const key = async (p: KeyPress, shown: Token | null = null): Promise<void> => {
    const name = `${p.ctrl ? 'C-' : ''}${p.shift ? 'S-' : ''}${p.key}`;
    const place = where();
    const lines = surface().lines();
    const all = [...tokensIn(lines, area()), ...(game.screen === 'fortress' ? tokensIn(lines, status()) : [])].map((t) => t.key.toLowerCase());
    const before = fingerprint();
    const field = surface().marks.some((m) => m.kind === 'field' && m.focused);
    const hidden = game.screen === 'fortress' && game.ui.panel !== null && !game.ui.sidebar;
    const idle = hidden && !game.fortress.toolActive && game.fortress.selection === null;
    submitted = [];
    if (!(await safely(`key ${name}`, () => { game.handleKey(p); }))) return;
    const acted = fingerprint() !== before || submitted.length > 0;
    if (shown !== null) {
      const id = `${place} | [${shown.key}] ${plain(shown.caption)}`;
      const use = keys[id] ??= { seen: 0, pressed: 0, acted: 0 };
      use.pressed += 1;
      if (acted) use.acted += 1;
    } else if (acted && !field && /^[a-zA-Z0-9*/[\]+-]$/.test(p.key) && !p.ctrl) {
      const isShown = all.includes(name.toLowerCase()) || all.includes(p.key.toLowerCase());
      const panelLetter = PANELS.includes(p.key) && !p.shift && where() !== place;
      if (!isShown && !panelLetter) {
        const did = submitted[0]?.type ?? (where() !== place ? `-> ${where()}` : 'the picture changed');
        const at = unshown[`${place} | ${name}`] ??= { n: 0, did };
        at.n += 1;
      }
    }
    if (idle && submitted.length > 0) fault('hidden', `with its panel hidden, ${name} in ${place} gives ${submitted[0]!.type}`);
    if (field && /^[a-zA-Z0-9]$/.test(p.key) && !p.ctrl) {
      if (submitted.length > 0) fault('typed', `${name} typed in ${place} gives ${submitted[0]!.type}`);
      if (where() !== place) fault('typed', `${name} typed in ${place} leads to ${where()}`);
    }
  };
  const action = (col: number, row: number, more: { button?: number; shift?: boolean; clicks?: number } = {}): Parameters<Game['pointerDown']>[0] => {
    const at = game.cellCenter(col, row);
    return { x: at.x, y: at.y, button: more.button ?? 0, shift: more.shift === true, ctrl: false, alt: false, meta: false, clicks: more.clicks ?? 1 };
  };
  const click = async (col: number, row: number, more: { button?: number; shift?: boolean; clicks?: number } = {}): Promise<void> => {
    const line = Array.from(surface().lines()[row] ?? '').slice(Math.max(area().col, col - 6), col + 14).join('');
    await safely(`click ${col},${row}${more.button === 2 ? ' right' : ''} "${line.trim()}"`, () => {
      const a = action(col, row, more);
      game.pointerMove(a);
      game.pointerDown(a);
      game.pointerUp(a);
    });
  };
  const mapCell = (): { col: number; row: number } => {
    const m = game.compositor.layout.map;
    return { col: m.col + roll(Math.max(1, m.cols)), row: m.row + 1 + roll(Math.max(1, m.rows - 1)) };
  };
  const wait = async (ticks: number): Promise<void> => {
    if (!game.host.started || game.host.viewOnly || game.screen !== 'fortress') return;
    const row = selectedRow();
    const place = where();
    const wasThere = surface().lines();
    await safely(`time ${ticks}`, () => {
      const speed = game.host.speed();
      if (speed === 0) game.host.setSpeed(1);
      for (let k = 0; k < ticks && game.host.speed() !== 0; k += 1) game.host.step(1);
      clock += ticks * 50;
      if (speed === 0) game.host.setSpeed(0);
      game.render();
    });
    if (row === null || where() !== place || /^(?:log|look|mood)/.test(place)) return;
    const now = selectedRow();
    const name = (text: string): string => /[A-Z][a-z]+(?: [A-Z][a-z]+)+/.exec(text)?.[0] ?? '';
    const was = name(row);
    if (now === null || was === '' || name(now) === was) return;
    // A squad made or a name given just before is the player's own act.
    if (named > 0) { named -= 1; return; }
    // A row that is new (the squad just made) takes the cursor by the player's own act.
    if (!wasThere.some((l) => l.includes(name(now)))) return;
    const a = area();
    if (surface().lines().some((l) => Array.from(l).slice(a.col, a.col + a.cols).join('').includes(was))) fault('slid', `${place}: the cursor went from "${row.trim()}" to "${now.trim()}" by itself`);
  };
  const back = async (): Promise<void> => {
    if (!game.host.started || game.screen !== 'fortress') return;
    const from = where();
    const trail: string[] = [];
    for (let k = 0; k < 9; k += 1) {
      if ((game.screen as string) === 'game_menu') { await safely('key Esc', () => { game.handleKey(press('Esc')); }); if (game.screen === 'fortress') return; }
      if (game.screen === 'fortress' && game.ui.panel === null && !game.fortress.toolActive && game.fortress.selection === null) return;
      trail.push(where());
      const before = fingerprint();
      const f = game.fortress;
      // What Esc may have had to undo, for the one who reads the fault.
      const held = JSON.stringify({ grid: [game.viewCols, game.viewRows, usual], z: game.ui.z, selection: f.selection, cursor: game.ui.cursor, tool: [f.tool.active, f.tool.anchor], build: [f.build.listing, f.build.active, f.build.anchor], zones: [f.zones.chosen, f.zones.resizing, f.zones.anchor], notice: f.currentNotice, pinned: f.pinned?.text, animals: [f.animals.capEditor, f.animals.name.focused, f.animals.trainChoice, f.animals.pastureChoice.animalId], orders: [f.orders.materialOpen, f.orders.picker.open, f.orders.workerPick.open] });
      await safely('key Esc', () => { game.handleKey(press('Esc')); });
      if (fingerprint() === before) fault('still', `Esc in ${where()} changes nothing, with ${held}`);
    }
    fault('esc', `nine Esc from ${from} do not lead to the map: ${trail.join(' > ')}`);
    game.fortress.openPanel(null);
    game.render();
  };

  // ---------- the play ----------
  const began = performance.now();
  try {
    if (options.display === 'graphics') game.startDisplay('graphics');
    if (options.blob === undefined) await game.showMainMenu();
    else {
      game.enterLoaded(await game.host.load(options.blob));
      reshadow();
    }
    game.render();
    let lastText = 0;
    for (let n = 0; n < options.steps; n += 1) {
      if (options.forMs !== undefined && performance.now() - began > options.forMs) break;
      count('steps');
      count(`at.${where()}`);
      clock += 40 + roll(400);
      if (game.host.started && game.host.headless !== shadowOf && game.host.playground === null) reshadow();
      const inHall = game.screen === 'fortress' && game.host.started;
      const lines = surface().lines();
      const field = surface().marks.some((m) => m.kind === 'field' && m.focused);
      const tokens = tokensIn(lines, area());
      if (options.looks === true && inHall) {
        const q = roll(10);
        if (q < 4) await key(press(PANELS[roll(PANELS.length)]!));
        else if (q < 6) await key(press(pick(['↑', '↓', '↓', '↓', 'PageDown', 'Tab', 'Esc', ...(game.ui.panel === 'units' || game.ui.panel === 'animals' || game.ui.panel === 'log' ? ['1', '2', '3', 'Enter'] : [])])));
        else {
          const c = mapCell();
          const rows = surface().marks.filter((m) => m.kind === 'row' && m.rect.col >= area().col);
          if (q === 9 && rows.length > 0) { const m = pick(rows).rect; await click(m.col + 3, m.row); } else if (!game.fortress.toolActive) await click(c.col, c.row);
          else await key(press('Esc'));
        }
        if (game.screen !== 'fortress') { await key(press('Esc')); continue; }
        await wait(1 + roll(6));
        look();
        if (game.host.headless === shadowOf && game.host.headless.tick - hashedAt >= 100) compare();
        continue;
      }
      const outward = /^(?:retire|abandon|main menu|yes)/i;
      const r = roll(100);
      if (field && r < 60) {
        lastText += 1;
        if (lastText % 9 === 8) await key(press(pick(['Enter', 'Esc', 'Backspace'])));
        else await key(press(roll(12) === 0 ? ' ' : roll(5) === 0 ? String(roll(10)) : LETTERS[roll(26)]!));
      } else if (r < 14 && inHall) await key(press(PANELS[roll(PANELS.length)]!));
      else if (r < 44 && tokens.length > 0) {
        const t = pick(tokens);
        const spec = tokenSpec(t.key);
        if (spec === null || (outward.test(t.caption) && roll(options.outside === true ? 3 : 30) !== 0)) continue;
        if (/^[↑↓←→+\-=/ ]{2,}$/.test(t.key)) {
          const each = Array.from(t.key).filter((ch) => !/[/ ]/.test(ch));
          if (each.length > 0) await key(press(pick(each)), t);
        } else await key({ ...press(spec.key), shift: spec.shift, ctrl: spec.ctrl }, t);
      } else if (r < 58) await key({ ...press(pick(NAMED)), shift: roll(8) === 0 });
      else if (r < 64) await key({ ...press(LETTERS[roll(26)]!), shift: roll(3) === 0 });
      else if (r < 78) {
        const hits = surface().hits.filter((h) => h.rect.cols > 0 && h.rect.rows > 0);
        if (hits.length === 0) continue;
        const h = pick(hits).rect;
        const col = h.col + roll(h.cols);
        const text = Array.from(lines[h.row] ?? '').slice(h.col, h.col + h.cols).join('');
        if (/retire|abandon|main menu|\byes\b/i.test(text) && roll(options.outside === true ? 3 : 30) !== 0) continue;
        submitted = [];
        const before = fingerprint();
        await click(col, h.row + roll(h.rows), { shift: roll(12) === 0, clicks: roll(15) === 0 ? 2 : 1 });
        if (fingerprint() !== before || submitted.length > 0) count('click.acted'); else count('click.nothing');
      } else if (r < 86 && inHall) {
        const c = mapCell();
        const kind = roll(6);
        if (kind === 0) await click(c.col, c.row, { button: 2 });
        else if (kind < 4) await click(c.col, c.row);
        else {
          const d = { col: Math.max(0, c.col + roll(12) - 6), row: Math.max(1, c.row + roll(10) - 5) };
          const more = { button: kind === 4 ? 0 : 1, shift: roll(3) === 0 };
          await safely(`drag ${c.col},${c.row} to ${d.col},${d.row}`, () => { game.pointerMove(action(c.col, c.row, more)); game.pointerDown(action(c.col, c.row, more)); game.pointerMove(action(d.col, d.row, more)); game.pointerUp(action(d.col, d.row, more)); });
        }
      } else if (r < 89) {
        const a = area();
        const at = roll(3) === 0 || a.rows === 0 ? mapCell() : { col: a.col + roll(a.cols), row: a.row + roll(a.rows) };
        const p = game.cellCenter(at.col, at.row);
        const dy = roll(2) === 0 ? 100 : -100;
        await safely(`wheel ${dy} at ${at.col},${at.row}`, () => { game.wheel({ x: p.x, y: p.y, dx: 0, dy, shift: roll(9) === 0, ctrl: roll(9) === 0, alt: false, meta: false }); });
      } else if (r < 97) await wait(1 + roll(60));
      else if (r < 99) await back();
      else if (roll(4) === 0) await key(press(pick(['F5', 'F9', 'F12', 'F6'])));
      const t0 = performance.now();
      // A layout measured by one drawing is used by the next: the picture may take a frame to settle, and no more.
      await safely('settled', () => { game.render(); });
      story.pop();
      const was = fingerprint();
      const wasLines = surface().lines();
      if (!(await safely('drawn', () => { game.render(); }))) { game.fortress.openPanel(null); game.render(); }
      story.pop();
      const ms = performance.now() - t0;
      if (ms > (slow[where()] ?? 0)) slow[where()] = Math.round(ms);
      if (fingerprint() !== was) {
        const at = surface().lines().findIndex((l, i) => l !== wasLines[i]);
        const cut = (l: string | undefined): string => (l ?? '').replace(/\s+/g, ' ').slice(-90);
        fault('again', `${where()} drawn a second time is another picture${at < 0 ? ' (colours, marks or view)' : ` (row ${at}: "${cut(wasLines[at])}" then "${cut(surface().lines()[at])}")`}`);
      }
      look();
      if (game.host.started && game.host.headless === shadowOf && game.host.headless.tick - hashedAt >= 150) compare();
    }
    compare();
  } finally {
    Surface.prototype.put = protoPut;
    Surface.prototype.text = protoText;
  }
  return { faults, counts, keys, unshown, refused, cuts, clipped, twice, uncapped, slow };
}

/** Which parts of two worlds differ, for a fault's words. */
function differing(a: HeadlessGame, b: HeadlessGame): string {
  const out: string[] = [];
  const text = (v: unknown): string => JSON.stringify(v) ?? '';
  for (const system of (a.world.scheduler as unknown as { systems: readonly { id: string }[] }).systems) {
    const other = b.world.scheduler.byId(system.id as never);
    const s = (x: unknown): string => { const fn = (x as { serialize?: () => unknown }).serialize; return fn === undefined ? '' : text(fn.call(x)); };
    if (s(system) !== s(other)) out.push(`system ${system.id}`);
  }
  for (const type of a.world.entities.componentTypes()) {
    for (const id of a.world.entities.allIds()) {
      const x = a.world.entities.get(id, type);
      const y = b.world.entities.get(id, type);
      if (text(x) !== text(y)) { out.push(`${type.name} of ${id}: ${text(x).slice(0, 160)} / ${text(y).slice(0, 160)}`); break; }
    }
    if (out.length > 6) break;
  }
  return out.join(', ');
}
