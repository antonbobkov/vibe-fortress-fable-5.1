/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647, mock-up code, NOT FOR MASTER: the send screen, three ways. */
import { C } from '@core/components';
import { ConfirmScreen } from '@ui/screens/confirm';
import { button, label } from '@ui/widgets';
import { icon, keys, pick, rule, say, sign, tone, type Tone } from './draw';
import { registry } from './mock';
import { face, nameOf, squadsOf } from './panel';

export interface State { run: number; refuse?: string }
const DONE: readonly Tone[] = ['good', 'good', 'alert', 'good', 'good', 'good', 'bad', 'good', 'good', 'alert', 'good', 'good'];
export const RED = 'danger';
const tally = (n: number): [number, number, number] => { const d = DONE.slice(0, n); return [d.filter((x) => x === 'good').length, d.filter((x) => x === 'alert').length, d.filter((x) => x === 'bad').length]; };
const words = (n: number): string => { const [w, t, l] = tally(n); return [`${w} won`, ...(t > 0 ? [`${t} turned back`] : []), ...(l > 0 ? [`${l} lost`] : [])].join(', '); };
const txt = (s: any, col: number, row: number, t: string, c: Tone = 'text'): void => { label(s, col, row, t, { fg: tone(s, c), keys: false }); };
/** A choice of several: the chosen one a lit plate. */
function choice(s: any, col: number, row: number, list: readonly string[], on: number, gap = 1): number {
  let c = col; list.forEach((w, k) => { const t = ` ${w} `; const rect = { col: c, row, cols: t.length, rows: 1 }; if (k === on) { s.mark({ kind: 'tab', rect, active: true }); label(s, c, row, t, { fg: s.theme.key, keys: false }); if (s.mode !== 'graphics') s.invert(rect); } else { s.mark({ kind: 'button', rect, state: 'normal' }); label(s, c, row, t, { keys: false }); } c += t.length + gap; }); return c;
}
const box = (s: any, col: number, row: number, on: boolean): void => { if (s.mode === 'graphics') { s.mark({ kind: 'toggle', rect: { col, row, cols: 3, rows: 1 }, on, look: 'switch' }); } label(s, col, row, on ? '[x]' : '[ ]', { fg: on ? s.theme.key : s.theme.dim, keys: false }); };
/** Twelve lamps, one a trial fight, lit as each ends. */
function lamps(s: any, col: number, row: number, n: number, w: number, h: number, gap: number): void {
  for (let k = 0; k < 12; k += 1) { const c = col + k * (w + gap); const t = k < n ? (DONE[k] as Tone) : 'dim'; for (let r = 0; r < h; r += 1) for (let q = 0; q < w; q += 1) s.put(c + q, row + r, s.glyphs.index(k < n ? '█' : '░'), tone(s, t), s.theme.black); if (s.mode === 'graphics') for (let r = 0; r < h; r += 1) s.mark({ kind: 'toggle', rect: { col: c, row: row + r, cols: w, rows: 1 }, on: k < n, look: 'lamp' }); }
}
const kit = (ctx: any, id: number): { arms: string; loud: boolean } => {
  const e = ctx.readers.entities; const its = e.with(C.Item).filter((i: number) => e.get(i, C.Item).carriedBy === id).map((i: number) => { const t = e.get(i, C.Item); return [registry.table('items').idOf(t.type), registry.table('materials').idOf(t.material)] as [string, string]; });
  const f = (...n: string[]): string | null => { const q = its.find(([t]: [string, string]) => n.includes(t)); return q === undefined ? null : `${q[1]} ${q[0].replace('short_', '').replace('_', ' ')}`; };
  const mail = f('mail_shirt'); return { arms: `${f('short_sword', 'mace', 'spear', 'axe') ?? 'fists'}, ${(mail ?? f('breastplate') ?? 'cloth').replace(' shirt', '').replace('breastplate', 'plate')}`, loud: mail !== null };
};
const medic = (ctx: any): number => ctx.readers.entities.with(C.Creature).find((i: number) => nameOf(ctx, i) === 'Mette Boarspark') ?? 0;
const REF = 'Our raid on Reedmoor is still out.';
export { REF };

/** A: everything in the side panel, the hall in view. */
export function side(st: State) {
  return (s: any, rect: any, ctx: any): void => {
    const col = rect.col + 1, cols = rect.cols - 2; let row = rect.row; const sq = squadsOf(ctx)[2];
    row = say(s, col, row, cols, '8 days SW: 8 out, 1 there, 8 home', 'dim');
    row = rule(s, col, row, cols, 'Who goes');
    for (const [k, q] of squadsOf(ctx).entries()) { box(s, col, row, k === 2); txt(s, col + 4, row, q.name); txt(s, col + cols - 6, row, `${q.members.length} of 6`, 'dim'); row += 1; if (k === 2 && s.mode === 'graphics') { sq.members.forEach((id: number, n: number) => face(s, ctx, id, col + 4 + n * 3, row)); row += 2; } }
    txt(s, col, row, 'Medic'); choice(s, col + 6, row, ['Mette Boarspark'], 0); row += 1; txt(s, col, row, 'Miner'); choice(s, col + 6, row, ['nobody'], -1); row += 1;
    txt(s, col, row, 'Mules'); button(s, col + 6, row, '-', '', () => {}); txt(s, col + 11, row, '2', 'value'); button(s, col + 13, row, '+', '', () => {}); txt(s, col + 18, row, 'room for 102', 'dim'); row += 1;
    row = say(s, col, row, cols, 'Food 30 of 30, drink 48 of 48, cages 3 of 3. 53 stay at home.', 'dim');
    row = rule(s, col, row, cols, 'What they do');
    txt(s, col, row, 'Go in'); choice(s, col + 11, row, ['sneak', 'storm'], 0); row += 1;
    txt(s, col, row, 'Take first'); choice(s, col + 11, row, ['brimstone'], -1); row += 1; choice(s, col + 11, row, ['ember newts', '+'], -1); row += 1;
    txt(s, col, row, 'Turn back'); choice(s, col + 11, row, ['at a third down'], 0); row += 1;
    row = rule(s, col, row, cols, 'How it may go');
    lamps(s, col, row, st.run, 1, 1, 1); row += 1;
    txt(s, col, row, st.run < 12 ? `${st.run} of 12 trial fights:` : '12 trial fights:', 'dim'); row += 1; txt(s, col, row, words(st.run), 'value'); row += 1;
    row = say(s, col, row, cols, 'Down: one a fight, three at worst.'); row = say(s, col, row, cols, 'Likely home: brimstone 12, newts 3.', 'good');
    row = say(s, col, row, cols, 'Four wear mail. A sneak in mail is three times as loud.', 'alert');
    row = rule(s, col, row, cols, 'If none come home');
    row = say(s, col, row, cols, 'We lose 7 dwarves, 2 mules, and kit worth 2,340 ☼.', 'bad');
    row = rule(s, col, row, cols); row = say(s, col, row, cols, 'Home by 22 Summer.', 'value');
    keys(s, col, row, [['Enter', 'Send them'], ['Esc', 'Not now']]);
  };
}

/** B: a screen of its own, three columns read from left to right. */
export class SendScreen extends ConfirmScreen {
  constructor(readonly game: any, readonly st: State) { super(registry as never, game.strings, 'c_retire', { fortress: '' }, () => {}); }
  override draw(s: any): void {
    const ctx = { readers: this.game.host.readers, registry }; const t = s.theme; const g = s.mode === 'graphics';
    const wide = s.cols - (g ? 10 : 2), high = 43, left = Math.floor((s.cols - wide) / 2), up = Math.floor((s.rows - high) / 2);
    s.fill({ col: left, row: up, cols: wide, rows: high }, g ? t.panelBg : t.black); s.mark({ kind: 'panel', rect: { col: left, row: up, cols: wide, rows: high }, title: 'Our raid on Cinder Hole' });
    if (!g) { const line = (c: number, r: number, ch: string): void => s.put(c, r, s.glyphs.index(ch), t.separator ?? t.dim, t.black); for (let c = left; c < left + wide; c += 1) { line(c, up, '─'); line(c, up + high - 1, '─'); } for (let r = up; r < up + high; r += 1) { line(left, r, '│'); line(left + wide - 1, r, '│'); } line(left, up, '┌'); line(left + wide - 1, up, '┐'); line(left, up + high - 1, '└'); line(left + wide - 1, up + high - 1, '┘'); }
    label(s, left + 1, up, 'Our raid on Cinder Hole', { fg: t.key, bg: t.panelBg, keys: false });
    if (g) icon(s, 'icon:raid/A/cave', left + 2, up + 2, 3, 3); const hx = left + (g ? 6 : 2);
    txt(s, hx, up + 2, 'A beast cave, scouted this spring. 5 cave crawlers.'); txt(s, hx, up + 3, 'It holds brimstone 14, ember newts 3, obsidian 6.', 'good'); txt(s, hx, up + 4, '8 days out, 1 there, 8 days home: back by 22 Summer.', 'value');
    const W = Math.floor((wide - 10) / 3), X = [left + 2, left + 2 + W + 3, left + 2 + 2 * (W + 3)] as const; const top = up + 6;
    for (const [k, n] of ['1  Who goes', '2  What they do', '3  How it may go'].entries()) rule(s, X[k] as number, top, W, n);
    // who goes
    let row = top + 2; let x: number = X[0];
    for (const [k, q] of squadsOf(ctx).entries()) {
      box(s, x, row, k === 2); txt(s, x + 4, row, q.name, k === 2 ? 'key' : 'text'); const r = `${q.members.length} of 6 fit`; txt(s, x + W - r.length, row, r, 'dim'); row += 1;
      if (k === 2) { for (const id of q.members) { const m = kit(ctx, id); face(s, ctx, id, x + 4, row); const c = x + (g ? 7 : 4); txt(s, c, row, nameOf(ctx, id)); txt(s, c, row + 1, m.arms, 'dim'); if (m.loud) txt(s, x + W - 4, row + 1, 'loud', 'alert'); row += g ? 3 : 2; } }
      else row += 1;
    }
    row = rule(s, x, row + (g ? 0 : 1), W, 'With them');
    const mid = medic(ctx); txt(s, x, row, 'Medic'); face(s, ctx, mid, x + 8, row, 1); choice(s, x + 10, row, ['Mette Boarspark'], 0); row += 1;
    txt(s, x, row, 'Miner'); choice(s, x + 10, row, ['nobody'], -1); txt(s, x + 19, row, 'one frees more rock', 'dim'); row += 1;
    txt(s, x, row, 'Mules'); button(s, x + 10, row, '-', '', () => {}); txt(s, x + 15, row, '2', 'value'); button(s, x + 17, row, '+', '', () => {}); row += 1;
    row = say(s, x, row + 1, W, '7 dwarves go. 53 stay at home.', 'value');
    // what they do
    x = X[1]; row = top + 2; txt(s, x, row, 'How they go in', 'value'); row += 1;
    const card = (c: number, w: number, on: boolean, name: string, key: string, body: string): void => { if (on && g) pick(s, c, row, w); txt(s, c + 1, row, name, on ? 'key' : 'text'); if (on && !g) pick(s, c, row, 7); void key; say(s, c + 1, row + 1, w - 1, body, 'dim'); };
    const half = Math.floor(W / 2); card(x, half, true, 'Sneak', '', 'By night. Take a load each and go. If they wake, fight.'); card(x + half + 1, half - 1, false, 'Storm', '', 'At dawn. Fight till they break, then take all.'); row += 6;
    txt(s, x, row, 'What they take first', 'value'); row += 1;
    for (const [k, [n, sp, ch, w]] of ([['brimstone', 'item:raw_stone', '∙', 'for Tova\'s staff'], ['ember newts', 'creature:ember_newt', 'n', '3 cages'], ['choose a third', '', ' ', '']] as const).entries()) { txt(s, x + 1, row, String(k + 1), 'dim'); if (sp !== '') sign(s, sp, ch, 'yellow', x + 3, row); choice(s, x + 5, row, [n], -1); txt(s, x + W - w.length, row, w, 'dim'); row += 1; }
    row += 1; txt(s, x, row, 'When they turn back', 'value'); row += 1;
    for (const [k, [n, w]] of ([['when the first is down', ''], ['when a third are down', '3 of 7'], ['when half are down', '4 of 7'], ['never', '']] as const).entries()) { if (k === 1 && g) pick(s, x, row, W); txt(s, x + 1, row, k === 1 ? '•' : '∙', k === 1 ? 'key' : 'dim'); txt(s, x + 3, row, n, k === 1 && g ? 'key' : 'text'); if (w !== '') txt(s, x + W - w.length - 1, row, w, 'dim'); if (k === 1 && !g) pick(s, x, row, 26); row += 1; }
    row += 1; txt(s, x, row, 'What they carry', 'value'); row += 1;
    for (const [n, a, sp] of [['Food', '30 of 30', 'item:cured_meat'], ['Drink', '48 of 48', 'item:mug'], ['Cages', '3 of 3', 'item:cage'], ['Room home', '102', 'item:bag']] as const) { icon(s, sp, x + 1, row); txt(s, x + 3, row, n); txt(s, x + W - a.length - 1, row, a, n === 'Room home' ? 'text' : 'good'); row += 1; }
    row = say(s, x, row, W, 'About 34 things of middling weight, or 10 heavy ones.', 'dim', { indent: 3 });
    row = say(s, x, row + 1, W, 'They cannot be called back. What is set here is all they know.', 'dim');
    // how it may go
    x = X[2]; row = top + 2; const n = this.st.run;
    txt(s, x, row, n < 12 ? 'Trying the fight out...' : 'Tried out twelve times', 'value'); const r = `${n} of 12`; txt(s, x + W - r.length, row, r, 'dim'); row += 1;
    lamps(s, x, row, n, 2, 2, 1); row += 3;
    const [w, b, l] = tally(n); let c = x; for (const [q, m, tt] of [[w, 'won', 'good'], [b, 'turned back', 'alert'], [l, 'lost', 'bad']] as const) { const v = `${q} ${m}`; txt(s, c, row, v, tt); c += v.length + 3; } row += 2;
    const pair = (a: string, v: string, tt: Tone): void => { txt(s, x, row, a, 'dim'); row = say(s, x + 13, row, W - 13, v, tt); };
    pair('Struck down', n < 12 ? 'about one' : 'one, three at worst', 'text'); pair('Likely home', n < 12 ? 'brimstone, newts' : 'brimstone 12, newts 3', 'good');
    row = say(s, x, row + 1, W, 'Four wear mail. A sneak in mail is three times as loud.', 'alert');
    row = say(s, x, row, W, 'A goblin raid may come while they are away (Threats: from 8 Summer).', 'alert') + 1;
    const h = 7; if (g) s.mark({ kind: 'card', rect: { col: x - 1, row, cols: W + 2, rows: h }, tone: 'danger' }); const pad = g ? 1 : 0;
    row += g ? 1 : 0; txt(s, x + pad, row, 'If none come home', 'bad'); say(s, x + pad, row + 1, W - 2 * pad, 'We lose 7 dwarves and 2 mules, and kit worth 2,340 ☼. The crawlers take no prisoners. The hall goes on with 53.');
    row = up + high - 6;
    if (this.st.refuse !== undefined) { say(s, x, row, W, this.st.refuse, 'alert'); label(s, x, row + 2, '[Enter] Send them', { fg: t.dim, keys: false }); keys(s, x + 20, row + 2, [['Esc', 'Not now']]); } else { row = say(s, x, row, W, 'Home by 22 Summer.', 'value'); keys(s, x, row + 1, [['Enter', 'Send them'], ['Esc', 'Not now']]); }
  }
}

/** C: two small windows over the hall, one after the other. */
export class StepScreen extends ConfirmScreen {
  constructor(readonly game: any, readonly step: 1 | 2, readonly st: State) { super(registry as never, game.strings, 'c_retire', { fortress: '' }, () => {}); }
  override draw(s: any): void {
    const ctx = { readers: this.game.host.readers, registry }; const g = s.mode === 'graphics'; const w = 58, h = this.step === 1 ? 34 : 34; const col = Math.floor((s.cols - w) / 2), top = Math.floor((s.rows - h) / 2);
    s.fill({ col, row: top, cols: w, rows: h }, s.theme.panelBg); s.mark({ kind: 'panel', rect: { col, row: top, cols: w, rows: h }, title: 'Our raid on Cinder Hole' }); label(s, col + 1, top, 'Our raid on Cinder Hole', { fg: s.theme.key, bg: s.theme.panelBg, keys: false });
    const x = col + 2, W = w - 4; let row = top + 2; const sq = squadsOf(ctx)[2];
    const st = `${this.step} of 2`; label(s, col + w - 2 - st.length, top + 1, st, { fg: s.theme.dim, bg: s.theme.panelBg, keys: false });
    if (this.step === 1) {
      row = say(s, x, row, W, 'Who goes? 8 days out, 1 there, 8 days home.', 'value') + 1;
      for (const [k, q] of squadsOf(ctx).entries()) { box(s, x, row, k === 2); txt(s, x + 4, row, q.name, k === 2 ? 'key' : 'text'); txt(s, x + W - 10, row, `${q.members.length} of 6 fit`, 'dim'); row += 1; q.members.forEach((id: number, n: number) => face(s, ctx, id, x + 4 + n * 4, row, 3)); row += g ? 4 : 1; }
      row = rule(s, x, row, W, 'With them'); txt(s, x, row, 'Medic'); choice(s, x + 10, row, ['Mette Boarspark'], 0); row += 1; txt(s, x, row, 'Miner'); choice(s, x + 10, row, ['nobody'], -1); row += 1; txt(s, x, row, 'Mules'); button(s, x + 10, row, '-', '', () => {}); txt(s, x + 15, row, '2', 'value'); button(s, x + 17, row, '+', '', () => {}); row += 2;
      row = say(s, x, row, W, '7 dwarves go. 53 stay at home. The hall can spare the food (30) and the drink (48).');
      keys(s, x, top + h - 2, [['Enter', 'Next: what they do'], ['Esc', 'Not now']]);
    } else {
      txt(s, x, row, `${sq.name}, a medic, two mules`, 'dim'); row += 2;
      txt(s, x, row, 'Go in'); choice(s, x + 12, row, ['sneak', 'storm'], 0); row += 2; txt(s, x, row, 'Take first'); choice(s, x + 12, row, ['brimstone', 'ember newts', '+'], -1); row += 2; txt(s, x, row, 'Turn back'); choice(s, x + 12, row, ['first down', 'a third', 'half', 'never'], 1); row += 2;
      row = rule(s, x, row, W, 'How it may go'); row = say(s, x, row + 1, W, this.st.run < 12 ? `${this.st.run} of 12 trial fights: ${words(this.st.run)}` : `Tried twelve times: ${words(12)}.`, 'value');
      const [a, b, c] = tally(this.st.run); let cx = x; const cell = W / 12; for (const [n, tt] of [[a, 'good'], [b, 'alert'], [c, 'bad'], [12 - this.st.run, 'dim']] as const) { const k = Math.round(n * cell); for (let q = 0; q < k; q += 1) s.put(cx + q, row, s.glyphs.index(tt === 'dim' ? '░' : '█'), tone(s, tt as Tone), s.theme.panelBg); cx += k; } row += 2;
      row = say(s, x, row, W, 'Down: one a fight, three at worst.'); row = say(s, x, row, W, 'Likely home: brimstone 12, ember newts 3.', 'good'); row = say(s, x, row, W, 'Four wear mail. A sneak in mail is three times as loud.', 'alert') + 1;
      row = say(s, x, row, W, 'If none come home we lose 7 dwarves, 2 mules, and kit worth 2,340 ☼. The hall goes on with 53.', 'bad') + 1; row = say(s, x, row, W, 'Home by 22 Summer.', 'value');
      keys(s, x, top + h - 2, [['Enter', 'Send them'], ['Bksp', 'back'], ['Esc', 'Not now']]);
    }
  }
}
/** The odds, asked once more. */
export class Odds extends ConfirmScreen {
  constructor(readonly game: any) { super(registry as never, game.strings, 'c_retire', { fortress: '' }, () => {}); (this as any).text = 'Four fights in twelve, nobody came home. Send them?'; }
}
