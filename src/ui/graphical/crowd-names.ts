/**
 * THROWAWAY (T-1884): four ways to name a crowd of raiders, drawn for pictures only.
 * `globalThis.__NAMES` picks one: `today`, `card`, `hover`, `signs`, `small`.
 */
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat';
import { creatureNameOf } from '../creature-name';
import type { Surface } from '../surface';
import { label } from '../widgets';
import type { BannerScene } from './banner';

export type Way = 'today' | 'card' | 'hover' | 'signs' | 'small';
export const wayOf = (): Way => (globalThis as unknown as { __NAMES?: Way }).__NAMES ?? 'today';

/** Foes this many tiles or fewer apart stand in one crowd; this many together are one. */
const REACH = 4;
const CROWD_MIN = 4;

/** The dangerous kinds, the worst first; every other kind is counted after them. */
const RANK = ['captain', 'trollkin', 'bonecaller', 'hexer', 'blaster', 'sapper', 'picklock', 'catapult', 'driver', 'archer'];
/** The strip's sign for a kind, and its colour. (The goblins' own pictures were tried: at this size they are dark specks.) */
const SIGN: Record<string, readonly [string, number]> = {
  captain: ['item:crown', 0xffd24a], hexer: ['item:staff', 0xc08cff], bonecaller: ['item:skull', 0xe8e0d0], blaster: ['item:powder_keg', 0xff8a3c],
  sapper: ['item:pick', 0xffc080], trollkin: ['item:club', 0xb0a090], picklock: ['item:mechanism', 0xc8ccd4], archer: ['item:bow', 0x9ad86a],
};
const signOf = (word: string): readonly [string, number] => SIGN[word] ?? ['item:axe', 0xc8ccd4];

export interface Foe { readonly id: EntityId; readonly name: string; readonly x: number; readonly y: number; readonly tx: number; readonly ty: number; readonly level: number }

export function foesOf(scene: BannerScene, ids: readonly EntityId[]): Foe[] {
  const out: Foe[] = [];
  for (const id of ids) {
    const p = scene.readers.entities.get(id, C.Position);
    if (p === undefined || p.z !== scene.z) continue;
    const feet = scene.view.screenOf(p);
    const up = scene.view.screenOf({ x: p.x, y: p.y, z: p.z + 1 });
    if (feet === null) continue;
    out.push({ id, name: creatureNameOf(scene.readers, scene.registry, id), x: feet.x, y: feet.y, tx: p.x, ty: p.y, level: up === null ? 0 : feet.y - up.y });
  }
  return out;
}

/** The crowds: the foe with the most others within reach takes them all, and so on. */
export function crowdsOf(foes: readonly Foe[]): Foe[][] {
  let left = [...foes];
  const out: Foe[][] = [];
  for (;;) {
    let best: Foe[] = [];
    for (const f of left) {
      const near = left.filter((o) => Math.max(Math.abs(o.tx - f.tx), Math.abs(o.ty - f.ty)) <= REACH);
      if (near.length > best.length) best = near;
    }
    if (best.length < CROWD_MIN) return out;
    out.push(best);
    left = left.filter((f) => !best.includes(f));
  }
}

/** The kinds of a crowd with their counts, the dangerous first; `goblin` is said once. */
function kindsOf(crowd: readonly Foe[]): { word: string; full: string; n: number; rank: number }[] {
  const by = new Map<string, number>();
  for (const f of crowd) by.set(f.name, (by.get(f.name) ?? 0) + 1);
  return [...by].map(([full, n]) => {
    const word = full.replace(/^goblin /, '');
    const rank = RANK.indexOf(word);
    return { word, full, n, rank: rank < 0 ? 99 : rank };
  }).sort((a, b) => a.rank - b.rank);
}

/** What stands on the level: the px box of each creature (its picture), so nothing is written over it. */
function bodiesOf(scene: BannerScene): { x0: number; y0: number; x1: number; y1: number }[] {
  const out = [];
  for (const id of scene.readers.entities.with(C.Creature, C.Position)) {
    const p = scene.readers.entities.get(id, C.Position);
    if (p === undefined || p.z !== scene.z) continue;
    const at = scene.view.screenOf(p);
    const up = scene.view.screenOf({ x: p.x, y: p.y, z: p.z + 1 });
    if (at === null || up === null) continue;
    const l = at.y - up.y;
    out.push({ x0: at.x - l * 1.1, y0: at.y - l * 2.6, x1: at.x + l * 1.1, y1: at.y + l * 0.7 });
  }
  return out;
}

const overlap = (a: Rect, b: Rect): boolean => a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;

/** The cells nearest the crowd where a box of this size lies over no creature and no other box. */
function placeBox(scene: BannerScene, inner: Rect, crowd: readonly Foe[], cols: number, rows: number, taken: readonly Rect[], bodies: ReturnType<typeof bodiesOf>, above: boolean): Rect | null {
  const cell = scene.cellPx;
  const x0 = Math.min(...crowd.map((f) => f.x - f.level));
  const x1 = Math.max(...crowd.map((f) => f.x + f.level));
  const y0 = Math.min(...crowd.map((f) => f.y - f.level * 2.6));
  const y1 = Math.max(...crowd.map((f) => f.y + f.level * 0.5));
  // The middle of the crowd is where most of it stands, not the middle of its box.
  const mid = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1] as number;
  const mx = mid(crowd.map((f) => f.x));
  const my = mid(crowd.map((f) => f.y - f.level));
  let best: Rect | null = null;
  let cost = Infinity;
  for (let row = Math.floor(y0 / cell) - rows - 8; row <= Math.ceil(y1 / cell) + 8; row += 1) {
    for (let col = Math.floor(x0 / cell) - cols - 8; col <= Math.ceil(x1 / cell) + 8; col += 1) {
      const r = { col, row, cols, rows };
      if (col < inner.col || row < inner.row || col + cols > inner.col + inner.cols || row + rows > inner.row + inner.rows) continue;
      if (taken.some((t) => overlap(r, t))) continue;
      const l = col * cell, t = row * cell, rr = l + cols * cell, b = t + rows * cell;
      let c = 0;
      for (const o of bodies) if (l < o.x1 && o.x0 < rr && t < o.y1 && o.y0 < b) c += 400;
      // Near the crowd, and level with its middle (or over it).
      const dx = Math.max(0, x0 - rr, l - x1);
      const dy = Math.max(0, y0 - b, t - y1);
      const offX = Math.max(0, mx - rr, l - mx);
      const offY = Math.max(0, my - b, t - my);
      const skew = Math.abs((l + rr) / 2 - mx);
      c += above ? offX + offY * 0.5 + skew * 0.6 + (b > my ? 200 : 0) : (dx + dy) * 0.2 + offX + offY * 1.2 + skew * 0.2;
      if (c < cost) { cost = c; best = r; }
    }
  }
  return best;
}

function cardBox(s: Surface, rect: Rect): void {
  s.fill(rect, s.theme.black);
  s.mark({ kind: 'card', rect, tone: 'danger' });
}

/** Draw the crowds the way chosen; the foes that stand in none are returned, to be tagged as today. */
export function drawCrowds(s: Surface, inner: Rect, scene: BannerScene, raiders: readonly EntityId[], covers: readonly Rect[]): readonly EntityId[] {
  const way = wayOf();
  if (way === 'today') return raiders;
  const foes = foesOf(scene, raiders);
  const crowds = crowdsOf(foes);
  const crowded = new Set(crowds.flat().map((f) => f.id));
  const alone = raiders.filter((id) => !crowded.has(id));
  const bodies = bodiesOf(scene);
  const taken: Rect[] = [...covers, ...(scene.avoid ?? [])];
  // The foes on the tile under the pointer, and nobody else of a crowd.
  const map = scene.readers.map;
  const h = scene.hover ?? null;
  const pointed = h === null ? [] : crowds.flat().filter((f) => map.index(f.tx, f.ty, scene.z) === h).map((f) => f.id);
  if (way === 'hover') return [...alone, ...pointed];
  const small: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const crowd of crowds) {
    const kinds = kindsOf(crowd);
    if (way === 'card') {
      const goblins = crowd.every((f) => f.name.startsWith('goblin'));
      const lines: string[] = [];
      if (kinds.length === 1) lines.push(`${crowd.length} ${(kinds[0] as { full: string }).full}s`);
      else {
        lines.push(`${crowd.length} ${goblins ? 'goblins' : 'foes'}`);
        let line = '';
        for (const k of kinds) {
          if (k.rank === 99 && kinds.some((o) => o.rank < 99) && k === kinds[kinds.length - 1]) continue;
          const w = k.n === 1 ? k.word : `${k.n} ${k.word}${k.word.endsWith('kin') ? '' : 's'}`;
          if (line !== '' && line.length + 2 + w.length > 18) { lines.push(`${line},`); line = w; } else line = line === '' ? w : `${line}, ${w}`;
        }
        if (line !== '') lines.push(line);
      }
      const rect = placeBox(scene, inner, crowd, Math.max(...lines.map((l) => l.length)) + 2, lines.length, taken, bodies, false);
      if (rect === null) continue;
      taken.push(rect);
      s.mark({ kind: 'leader', rect, to: nearestFoe(scene, crowd, rect) });
      cardBox(s, rect);
      s.put(rect.col, rect.row, s.glyphs.index('!'), s.theme.danger, s.theme.black);
      s.mark({ kind: 'icon', rect: { col: rect.col, row: rect.row, cols: 1, rows: 1 }, sprite: 'icon:status/hostiles' });
      lines.forEach((l, k) => label(s, rect.col + 1, rect.row + k, l, { fg: k === 0 && lines.length > 1 ? s.theme.danger : s.theme.text, width: rect.cols - 1, keys: false }));
    } else if (way === 'signs') {
      const cells = kinds.map((k) => ({ sign: signOf(k.word), text: k.n === 1 ? '' : String(k.n) }));
      const cols = cells.reduce((n, c) => n + 2 + c.text.length * 1 + (c.text === '' ? 0 : 1), 0) + 1;
      const rect = placeBox(scene, inner, crowd, cols, 2, taken, bodies, true);
      if (rect === null) continue;
      taken.push(rect);
      cardBox(s, rect);
      let col = rect.col + 1;
      for (const c of cells) {
        s.put(col, rect.row, s.glyphs.index(' '), c.sign[1], s.theme.black);
        s.mark({ kind: 'icon', rect: { col, row: rect.row, cols: 2, rows: 2 }, sprite: c.sign[0] });
        col += 2;
        if (c.text !== '') { label(s, col, rect.row + 1, c.text, { fg: s.theme.text, width: c.text.length, keys: false }); col += c.text.length + 1; }
      }
    } else {
      // Small see-through words, one row a kind over the crowd's own tiles; fainter while blows fall there.
      const combat = scene.readers.has('16') ? scene.readers.of<CombatReader>('16') : null;
      const now = scene.readers.calendar.tick;
      let rest = [...crowd].sort((a, b) => a.y - b.y);
      while (rest.length > 0) {
        const seed = rest[0] as Foe;
        const group = rest.filter((f) => Math.max(Math.abs(f.tx - seed.tx), Math.abs(f.ty - seed.ty)) <= 1);
        rest = rest.filter((f) => !group.includes(f));
        const hot = group.some((f) => { const t = combat?.lastEngagementTick(f.id); return t !== undefined && now - t < 20; });
        const x = Math.round(group.reduce((n, f) => n + f.x, 0) / group.length);
        const words = kindsOf(group).map((k) => (k.n === 1 ? k.word : `${k.word} x${k.n}`));
        const w = Math.max(...words.map((l) => l.length)) * 8 + 4;
        let y = Math.round(Math.min(...group.map((f) => f.y - f.level * 2.7)));
        // Up past any words already laid there.
        for (let again = true; again;) {
          again = false;
          for (const t of small) if (x - w / 2 < t.x1 && t.x0 < x + w / 2 && y - words.length * 10 < t.y1 && t.y0 < y) { y = t.y0 - 2; again = true; }
        }
        small.push({ x0: x - w / 2, x1: x + w / 2, y0: y - words.length * 10, y1: y });
        s.mark({ kind: 'smalltext', rect: { col: 0, row: 0, cols: 0, rows: 0 }, x, y, lines: words, alpha: hot ? 0.4 : 0.9 });
      }
    }
  }
  return alone;
}

/** The px at the feet-and-chest of the foe nearest a box: where its line ends. */
function nearestFoe(scene: BannerScene, crowd: readonly Foe[], r: Rect): { x: number; y: number } {
  const cx = (r.col + r.cols / 2) * scene.cellPx;
  const cy = (r.row + r.rows / 2) * scene.cellPx;
  // Near the box, and of the thick of the crowd rather than a straggler.
  const mid = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1] as number;
  const mx = mid(crowd.map((f) => f.x));
  const my = mid(crowd.map((f) => f.y));
  const far = (f: Foe): number => Math.hypot(f.x - cx, f.y - f.level - cy) + Math.hypot(f.x - mx, f.y - my);
  const near = [...crowd].sort((a, b) => far(a) - far(b))[0] as Foe;
  const cell = scene.cellPx;
  // At the edge of its picture, so the line crosses nobody.
  const x = Math.max(near.x - near.level * 0.7, Math.min(near.x + near.level * 0.7, Math.max(r.col * cell, Math.min((r.col + r.cols) * cell, near.x))));
  const y = Math.max(near.y - near.level * 2, Math.min(near.y + near.level * 0.2, Math.max(r.row * cell, Math.min((r.row + r.rows) * cell, near.y))));
  return { x: Math.round(x), y: Math.round(y) };
}
