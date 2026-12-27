/**
 * The mouse against the keys (review of the screens, 2026-12-26): two games on one save, paused, walk the same way through the
 * panels. At each step one presses a key the screen shows and the other clicks on its words; both must stand at the same
 * screen with the same commands given. A row clicked must take the cursor, open something or show its place on the map.
 */

import '@app/graphics-kit';
import { Game } from '@app/game';
import { LegendStore } from '@app/legend';
import { LoadoutStore } from '@app/loadout-store';
import { SaveManager } from '@app/save-manager';
import { nullCanvasFactory } from '@app/screenshot';
import { SettingsStore } from '@app/settings-store';
import type { Command } from '@core/commands';
import type { Registry } from '@core/registry';
import { MemoryStorage } from '@platform/storage';
import type { Surface } from '@ui/surface';
import { tokenSpec } from '@ui/keymap';
import { dice, press, tokensIn, type Token } from './screens-fuzz';

export interface MirrorOptions {
  readonly seed: string;
  readonly registry: Registry;
  readonly blob: Uint8Array;
  readonly steps: number;
  readonly display: 'glyphs' | 'graphics';
  readonly forMs?: number;
}

export interface MirrorRun {
  readonly steps: number;
  /** `panel | [k] caption` and how the click differs from the key: `n` of `tried`. */
  readonly differ: Record<string, { n: number; tried: number; how: string }>;
  /** Keys shown that no click region covers. */
  readonly unclicked: Record<string, number>;
  /** Rows whose click did nothing. */
  readonly deadRows: Record<string, string>;
}

interface Side { readonly game: Game; given: string[]; }

const plain = (text: string): string => text.replace(/\d+/g, 'N').replace(/\s+/g, ' ').trim();
const PANELS = 'dbzuljosmntcpeakfyr';

async function side(o: MirrorOptions): Promise<Side> {
  const storage = new MemoryStorage();
  const game = new Game({
    canvas: nullCanvasFactory(1, 1), seed: 'mirror', registry: o.registry, createCanvas: nullCanvasFactory, devicePixelRatio: 1, width: 1920, height: 1080,
    reducedMotion: true, systemReducedMotion: () => true, settingsStore: new SettingsStore(storage), saves: new SaveManager(storage), legends: new LegendStore(storage), loadouts: new LoadoutStore(storage),
    musicRandom: () => 0.5, randomSeed: () => 'mirror', offerTutorial: false, files: { download: () => {}, pick: async () => null },
  });
  if (o.display === 'graphics') game.startDisplay('graphics');
  const out: Side = { game, given: [] };
  const submit = game.host.submit.bind(game.host);
  game.host.submit = (command: Command): boolean => { out.given.push(JSON.stringify(command)); return submit(command); };
  await reload(out, o);
  return out;
}

async function reload(s: Side, o: MirrorOptions): Promise<void> {
  s.game.enterLoaded(await s.game.host.load(o.blob));
  s.game.host.setSpeed(0);
  s.game.render();
  s.game.render();
}

const surface = (s: Side): Surface => s.game.uiSurface as Surface;
const place = (s: Side): string => s.game.screen === 'fortress' ? (s.game.ui.panel === null ? 'map' : `${s.game.ui.sidebar ? '' : 'hidden '}${s.game.ui.panel}`) : s.game.screen;
/** What the player has before him: the place, the panel's words and its chosen rows, and where the map stands. */
function picture(s: Side): string {
  const at = s.game.screen === 'fortress' ? s.game.mapView.centre() : null;
  const rows = surface(s).marks.filter((m) => m.kind === 'row' && m.selected).map((m) => `${m.rect.col},${m.rect.row}`).join(' ');
  // In the hall: the panel and the status row. A hint that keys alone bring (24 § Hints) is no difference.
  const layout = s.game.compositor.layout;
  const bar = layout.sidebar;
  const lines = surface(s).lines();
  const read = s.game.screen !== 'fortress' ? lines : [lines[layout.status.row] ?? '', ...(bar === null ? [] : lines.slice(bar.row, bar.row + bar.rows).map((l) => Array.from(l).slice(bar.col, bar.col + bar.cols).join('')))];
  return [place(s), at === null ? '' : `${at.x},${at.y},${at.z}`, String(s.game.host.speed()), rows, ...read].join('\n');
}

export async function mirrorScreens(o: MirrorOptions): Promise<MirrorRun> {
  const real = Date.now;
  Date.now = () => 1_800_000_000_000;
  try {
    const roll = dice(`mirror/${o.seed}`);
    const a = await side(o);
    const b = await side(o);
    const both = [a, b];
    const differ: Record<string, { n: number; tried: number; how: string }> = {};
    const unclicked: Record<string, number> = {};
    const deadRows: Record<string, string> = {};
    const story: string[] = [];
    const settle = async (): Promise<void> => {
      for (const s of both) {
        await s.game.settled();
        await new Promise((done) => { setImmediate(done); });
        await s.game.settled();
        s.game.render();
        s.game.render();
      }
    };
    const hover = (col: number, row: number): void => {
      for (const s of both) { const at = s.game.cellCenter(col, row); s.game.pointerMove({ x: at.x, y: at.y, button: 0, shift: false, ctrl: false, alt: false, meta: false, clicks: 0 }); }
    };
    const click = (s: Side, col: number, row: number): void => {
      const at = s.game.cellCenter(col, row);
      const act = { x: at.x, y: at.y, button: 0, shift: false, ctrl: false, alt: false, meta: false, clicks: 1 };
      s.game.pointerDown(act);
      s.game.pointerUp(act);
    };
    const same = async (): Promise<void> => {
      story.push('anew');
      for (const s of both) await reload(s, o);
      for (const s of both) { s.game.fortress.openPanel(null); s.game.render(); }
    };
    const began = performance.now();
    let n = 0;
    for (; n < o.steps; n += 1) {
      if (o.forMs !== undefined && performance.now() - began > o.forMs) break;
      if (a.game.screen !== 'fortress' || n % 120 === 119) await same();
      const r = roll(10);
      const bar = a.game.compositor.layout.sidebar;
      const tokens = bar === null ? [] : tokensIn(surface(a).lines(), bar).filter((t) => tokenSpec(t.key) !== null && !/^(?:S-)?[↑↓←→+\-=/ ]{2,}$|▼|^(?:width|height)$/.test(t.key) && !/retire|abandon|main menu|load|save/i.test(t.caption));
      const rows = bar === null ? [] : surface(a).marks.filter((m) => m.kind === 'row' && !m.selected && m.rect.col >= bar.col);
      for (const s of both) s.given = [];
      if (r < 2 || tokens.length === 0) {
        const k = PANELS[roll(PANELS.length)]!;
        story.push(k);
        for (const s of both) s.game.handleKey(press(k));
        await settle();
      } else if (r < 4) {
        const k = ['↓', '↓', '↑', 'Enter', 'Tab'][roll(5)]!;
        story.push(k);
        for (const s of both) s.game.handleKey(press(k));
        await settle();
      } else if (r === 4 && rows.length > 0) {
        const m = rows[roll(rows.length)]!;
        const text = Array.from(surface(a).lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).join('').trim();
        hover(m.rect.col + 2, m.rect.row);
        await settle();
        story.push(`row "${text.slice(0, 24)}"`);
        const was = picture(a);
        const from = place(a);
        for (const s of both) click(s, m.rect.col + 2, m.rect.row);
        await settle();
        if (picture(a) === was && a.given.length === 0) deadRows[`${from} | ${plain(text)}`] ??= text;
      } else {
        const t = tokens[roll(tokens.length)] as Token;
        const id = `${place(a)} | [${t.key}] ${plain(t.caption)}`;
        const col = t.col + 1;
        if (!surface(a).hits.some((h) => h.rect.row <= t.row && t.row < h.rect.row + h.rect.rows && h.rect.col <= col && col < h.rect.col + h.rect.cols)) {
          unclicked[id] = (unclicked[id] ?? 0) + 1;
          continue;
        }
        const field = surface(a).marks.some((m) => m.kind === 'field' && m.focused);
        if (field) { for (const s of both) s.game.handleKey(press('Esc')); await settle(); continue; }
        story.push(`[${t.key}] ${t.caption.slice(0, 16)}`);
        hover(col, t.row);
        await settle();
        const spec = tokenSpec(t.key)!;
        a.game.handleKey({ ...press(spec.key), shift: spec.shift, ctrl: spec.ctrl });
        click(b, col, t.row);
        await settle();
        const seen = differ[id] ?? { n: 0, tried: 0, how: '' };
        seen.tried += 1;
        const x = picture(a);
        const y = picture(b);
        if (x !== y || a.given.join() !== b.given.join()) {
          seen.n += 1;
          const xs = x.split('\n');
          const ys = y.split('\n');
          const at = xs.findIndex((l, k) => l !== ys[k]);
          const cut = (l: string | undefined): string => (l ?? '').replace(/\s+/g, ' ').slice(-80);
          if (seen.how === '') seen.how = `${a.given.join() === b.given.join() ? '' : `gives ${a.given.join().slice(0, 160) || 'nothing'} / ${b.given.join().slice(0, 160) || 'nothing'}; `}"${cut(xs[at])}" / "${cut(ys[at])}" after ${story.slice(-7, -1).join(' ; ')}`;
          differ[id] = seen;
          await same();
        } else differ[id] = seen;
      }
      if (picture(a) !== picture(b)) await same();
    }
    for (const [id, d] of Object.entries(differ)) if (d.n === 0) delete differ[id];
    return { steps: n, differ, unclicked, deadRows };
  } finally {
    Date.now = real;
  }
}
