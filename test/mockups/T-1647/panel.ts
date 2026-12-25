/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647, mock-up code, NOT FOR MASTER: the panel "Our raids", three ways. */
import { C } from '@core/components';
import { markPortrait } from '@ui/graphical/portraits';
import { bar, label, tabs } from '@ui/widgets';
import { at, PLACES, REACH, type Place } from './data';
import { icon, keys, pick, rule, say, sign } from './draw';
import { MARK } from './map';
import { KIND_GLYPH, type Kind } from './marks';

const ST = (): string => MARK.style;
export const squadsOf = (ctx: any): any[] => ctx.readers.of('16').squads();
export const nameOf = (ctx: any, id: number): string => ctx.readers.entities.get(id, C.Creature)?.name ?? '';
export const face = (s: any, ctx: any, id: number, col: number, row: number, n = 2): void => markPortrait(s, ctx, { col, row, cols: n, rows: n }, id);
const kindSign = (s: any, k: Kind, col: number, row: number, big = false): void => { if (big && s.mode === 'graphics') icon(s, `icon:raid/${ST()}/${k}`, col, row, 3, 3); else sign(s, `icon:raid/${ST()}/${k}`, KIND_GLYPH[k][0], KIND_GLYPH[k][1], col, row); };
const nm = (p: Place): string => (p.kind === 'unknown' ? p.name.charAt(0).toUpperCase() + p.name.slice(1) : p.name);
const daysText = (p: Place): string => (p.days > REACH ? `${p.days} days: too far` : `${p.days} days ${p.way}`);
const good = (s: any, sprite: string, ch: string, colour: string, col: number, row: number): void => sign(s, sprite, ch, colour, col, row);

const wanted = (s: any, col: number, row: number, cols: number): number => { row = say(s, col, row, cols, 'We lack: brimstone (for Tova\'s staff), flux, horn', 'value', { hang: 9 }); return row; };

/** The party that is away: who, and how far along it is. */
export function away(s: any, ctx: any, col: number, row: number, cols: number, full: boolean): number {
  const g = s.mode === 'graphics'; const sq = squadsOf(ctx)[1]; const p = at('Reedmoor');
  kindSign(s, 'bandits', col, row, true); const x = col + (g ? 4 : 2);
  row = say(s, x, row, cols - 4, `Our raid on ${p.name}`, 'key'); row = say(s, x, row, cols - 4, `${sq.name}, ${sq.members.length} of 6, and two mules`);
  if (g) { sq.members.forEach((id: number, k: number) => face(s, ctx, id, col + k * 3, row)); if (full) say(s, col + 16, row, cols - 16, 'storm; turn back at a third down', 'dim'); row += 2; } else if (full) row = say(s, col, row, cols, 'storm; turn back at a third down', 'dim');
  row += full ? 1 : 0;
  bar(s, col, row, 6, 11, cols, s.theme.good); row += 1;
  label(s, col, row, '26 Spring', { fg: s.theme.dim, keys: false }); label(s, col + Math.floor(cols / 2) - 4, row, 'at it', { fg: s.theme.dim, keys: false }); label(s, col + cols - 8, row, '9 Summer', { fg: s.theme.value, keys: false }); row += 1;
  if (full) { row = say(s, col, row + 1, cols, 'Left 26 Spring. Home by 9 Summer, in 5 days. If it went well, a runner comes two days sooner.'); row = say(s, col, row, cols, 'Nothing can be sent after them.', 'dim'); } else row = say(s, col, row, cols, 'Home by 9 Summer, in 5 days.');
  return row;
}
const TALES: [Kind, string, string, string, string][] = [
  ['cave', 'Grey Maw', '12 Autumn, Y3', 'won: 6 of 6 came home', 'good'],
  ['bandits', 'Crowford', '3 Spring, Y4', 'turned back: 5 of 6 came home', 'alert'],
  ['barrow', 'The Green Kings', '19 Spring, Y4', 'won: 6 of 6 came home', 'good'],
];
function tales(s: any, col: number, row: number, cols: number, full: boolean): number {
  for (const [k, n, d, o, t] of TALES.slice().reverse()) {
    if (full && n === 'Crowford') pick(s, col - 1, row, cols + 1, 1);
    kindSign(s, k, col, row); label(s, col + 2, row, n, { keys: false }); label(s, col + cols - d.length, row, d, { fg: s.theme.dim, keys: false }); row += 1;
    row = say(s, col, row, cols, o, t as any, { indent: 2 });
    if (full && n === 'Crowford') { row = say(s, col, row, cols, 'Ketil Ashbeard fell at the north gap. They left the salt behind.', 'dim', { indent: 2 }); keys(s, col + 2, row, [['Enter', 'watch it'], ['p', 'keep it']]); row += 1; }
  }
  return row;
}
const foot = (s: any, rect: any, row: number, list: any[][]): void => { row = rule(s, rect.col + 1, row, rect.cols - 2); for (const l of list) { keys(s, rect.col + 1, row, l as any); row += 1; } };

/** A: tabs, a page each. */
export function tabbed(tab: number) {
  return (s: any, rect: any, ctx: any): void => {
    const col = rect.col + 1, cols = rect.cols - 2; let row = rect.row + 1;
    tabs(s, col, row, [{ key: '1', label: 'Places' }, { key: '2', label: 'Away 1' }, { key: '3', label: 'Tales 3' }], tab, () => {}, 1); row += 2;
    if (tab === 1) { row = away(s, ctx, col, row, cols, true); row = rule(s, col, row + 1, cols, 'At home'); row = say(s, col, row, cols, 'The Hearthguard (6), The Iron Shields (6), 55 dwarves in all.'); foot(s, rect, row + 1, [[['v', 'who went'], ['w', 'far map']]]); return; }
    if (tab === 2) { row = tales(s, col, row, cols, true); foot(s, rect, row + 1, [[['↑↓', 'choose']]]); return; }
    row = wanted(s, col, row, cols) + 1;
    const g = 2;
    for (const p of PLACES) {
      const on = p.name === 'Cinder Hole'; if (on && s.mode === 'graphics') pick(s, col - 1, row, cols + 1);
      const far = p.days > REACH; kindSign(s, p.kind, col, row);
      label(s, col + g, row, nm(p), { fg: on ? s.theme.key : far || p.kind === 'unknown' ? s.theme.dim : s.theme.text, keys: false }); const d = far ? 'too far' : `${p.days} days ${p.way}`; label(s, col + cols - d.length, row, d, { fg: far ? s.theme.alert : s.theme.value, keys: false }); row += 1;
      row = say(s, col, row, cols, p.kind === 'unknown' ? 'only heard of' : `${p.what}: ${p.who}`, 'dim', { indent: g });
      if (p.kind !== 'unknown') row = say(s, col, row, cols, p.holds, p.want !== undefined ? 'good' : 'text', { indent: g });
      if (p.ours !== undefined) row = say(s, col, row, cols, p.ours, 'gold', { indent: g });
    }
    foot(s, rect, row, [[['Enter', 'send a party'], ['s', 'scouts']], [['w', 'far map']]]);
  };
}
/** B: one page: who is away, the places a line each with the chosen one opened, the last tales. */
export function onePage(s: any, rect: any, ctx: any): void {
  const col = rect.col + 1, cols = rect.cols - 2; let row = rect.row + 1; const g = s.mode === 'graphics';
  row = away(s, ctx, col, row, cols, false);
  row = rule(s, col, row + 1, cols, 'Places'); row = wanted(s, col, row, cols) + 1;
  for (const p of PLACES) {
    const on = p.name === 'Cinder Hole'; if (on && g) pick(s, col - 1, row, cols + 1);
    const far = p.days > REACH; kindSign(s, p.kind, col, row); const name = nm(p);
    label(s, col + 2, row, name, { fg: on ? s.theme.key : far || p.kind === 'unknown' ? s.theme.dim : s.theme.text, keys: false }); const d = far ? 'too far' : `${p.days} days ${p.way.padEnd(2)}`; label(s, col + cols - d.length, row, d, { fg: far ? s.theme.alert : s.theme.value, keys: false });
    if (p.want !== undefined) label(s, col + 3 + nm(p).length, row, p.want, { fg: s.theme.good, keys: false });
    else if (p.ours === 'a pewter mug: ours') label(s, col + 3 + nm(p).length, row, 'ours', { fg: s.color('artifact_gold'), keys: false });
    row += 1;
    if (on) { row = say(s, col, row, cols, `${p.what}, ${p.state}: ${p.who}`, 'dim', { indent: 2 }); row = say(s, col, row, cols, p.holds, 'good', { indent: 2 }); keys(s, col + 2, row, [['Enter', 'send'], ['s', 'send scouts']], 1); row += 1; }
  }
  row = rule(s, col, row + 1, cols, 'Tales'); row = tales(s, col, row, cols, false); keys(s, col + 2, row, [['a', 'all the tales']]); row += 1;
  foot(s, rect, row, [[['↑↓', 'choose'], ['w', 'far map']]]);
}
/** C: by what the hall lacks. */
export function byWant(s: any, rect: any, ctx: any): void {
  const col = rect.col + 1, cols = rect.cols - 2; let row = rect.row + 1; void ctx;
  row = say(s, col, row, cols, 'Away: our raid on Reedmoor. Home by 9 Summer.', 'key', { hang: 2 }); row += 1;
  const head = (sprite: string, ch: string, colour: string, w: string, why: string): void => { good(s, sprite, ch, colour, col, row); label(s, col + 2, row, w, { fg: s.theme.value, keys: false }); label(s, col + 3 + w.length, row, why, { fg: s.theme.dim, keys: false }); row += 1; };
  const line = (p: Place, what: string, on = false): void => { if (on) pick(s, col - 1, row, cols + 1); kindSign(s, p.kind, col + 2, row); label(s, col + 4, row, nm(p), { fg: on ? s.theme.key : s.theme.text, keys: false }); const d = daysText(p); label(s, col + cols - d.length, row, d, { fg: s.theme.value, keys: false }); row += 1; row = say(s, col, row, cols, what, 'dim', { indent: 4 }); };
  row = rule(s, col, row, cols, 'We lack');
  head('item:raw_stone', '∙', 'yellow', 'Brimstone', "for Tova's staff"); line(at('Cinder Hole'), '14 lie there; 5 cave crawlers', true); row += 1;
  head('item:raw_stone', '∙', 'white', 'Flux', 'for steel'); row = say(s, col, row, cols, 'No place we know of holds any. Send scouts to the cave in the north, or ask the traders.', 'dim', { indent: 4 }); row += 1;
  head('item:horn', 'ƒ', 'white', 'Horn', 'for a bow'); row = say(s, col, row, cols, 'None known.', 'dim', { indent: 4 });
  row = rule(s, col, row, cols, 'Ours, and out there');
  head('item:mug', 'u', 'gray', 'A pewter mug', 'stolen in Year 2'); line(at("Crow's Knuckle"), 'a band of goblins; iron arms too'); row += 1;
  head('item:anvil', '⌂', 'gray', 'An anvil', 'from our old hall'); line(at('Emberhall'), 'its own dead, by night');
  row = rule(s, col, row, cols, 'Other places');
  for (const n of ['The Long Sleepers', 'Reedmoor', 'a cave', "The dawn troll's lair", 'a camp', "Ash's Spite"]) { const p = at(n); kindSign(s, p.kind, col, row); label(s, col + 2, row, nm(p), { fg: p.kind === 'unknown' ? s.theme.dim : s.theme.text, keys: false }); const d = p.days > REACH ? 'too far' : daysText(p); label(s, col + cols - d.length, row, d, { fg: p.days > REACH ? s.theme.alert : s.theme.value, keys: false }); row += 1; }
  foot(s, rect, row, [[['Enter', 'send a party'], ['s', 'scouts']], [['w', 'far map'], ['a', 'tales 3']]]);
}
