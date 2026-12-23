/**
 * T-1481's text panels, mock-up code, NOT FOR MASTER: the lines of the design in the game's own font, colours,
 * wrapping (`wrapHang`) and widths (a side panel's 36 cells, 34 of text; a dialog's 60).
 */
import { rasterize } from '@app/screenshot';
import { SIDEBAR_COLS } from '@core/constants';
import { glyphChars } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { wrapHang } from '@ui/widgets/label';
import { gameMasks, registry } from './mock';
import { SCENES } from './scenes';

type Tone = 'text' | 'text_dim' | 'text_key' | 'text_value' | 'text_good' | 'text_bad' | 'alert' | 'note' | 'heading';
interface Row { text: string; tone: Tone; right?: string; mark?: boolean }
const palette = new Palette(registry);
const NEW = 0x143a24;
/** What the game's own screens write for a character its font has not (`src/ui/surface.ts`). */
const SWAP: Record<string, string> = { '×': 'x', '…': '»', '−': '-' };
const at = new Map(glyphChars(registry).map((ch, k) => [ch, k] as const));
const glyph = (ch: string): number => at.get(ch) ?? at.get(SWAP[ch] ?? '?')!;

/** One row; `mark`: a new one, on a green ground (the mock-up's mark, not the game's). */
const r = (text: string, tone: Tone = 'text', right?: string): Row => ({ text, tone, ...(right === undefined ? {} : { right }) });
const n = (text: string, tone: Tone = 'text', right?: string): Row => ({ ...r(text, tone, right), mark: true });

function panel(title: string, rows: readonly (Row | null)[], cols = SIDEBAR_COLS): ReturnType<typeof rasterize> {
  const width = cols - 2;
  const lines: { text: string; row: Row | null; last: boolean }[] = [];
  for (const row of rows) {
    if (row === null) { lines.push({ text: '', row: null, last: false }); continue; }
    const room = row.right === undefined ? width : width - row.right.length - 1;
    const parts = row.right !== undefined ? [row.text.length > room ? `${row.text.slice(0, room - 1)}»` : row.text] : wrapHang(row.text, width, row.tone === 'text_dim' ? 0 : 2);
    parts.forEach((text, k) => lines.push({ text, row, last: k === 0 }));
  }
  const buf = new CellBuffer(cols, lines.length + 2);
  const bg = palette.color('panel_bg');
  for (let y = 0; y < lines.length + 2; y += 1) for (let x = 0; x < cols; x += 1) buf.set(x, y, glyph(' '), bg, bg);
  const put = (x: number, y: number, text: string, fg: number, ground: number): void => { Array.from(text).forEach((ch, k) => { if (x + k < cols) buf.set(x + k, y, glyph(ch), fg, ground); }); };
  put(1, 0, title, palette.color('text_key'), bg);
  lines.forEach(({ text, row, last }, y) => {
    if (row === null) return;
    const ground = row.mark === true ? NEW : bg;
    if (row.mark === true) for (let x = 0; x < cols; x += 1) buf.set(x, y + 1, glyph(' '), ground, ground);
    const tone = row.tone === 'heading' ? 'text_key' : row.tone;
    put(1, y + 1, text, palette.color(tone), ground);
    if (last && row.right !== undefined) put(cols - 1 - row.right.length, y + 1, row.right, palette.color('text_dim'), ground);
  });
  return rasterize(buf, gameMasks(), 2);
}

const HELP = "Coffins from stock are placed here for the next dead, far end first; short of stock, Tomb #1 orders them at the mason's or carpenter's. [+] [-] change it.";
const ready = (a: number, b: number): Row => r(`Coffins ready: ${a} of ${b}`, a < b ? 'text_bad' : 'text_value', '[-][+]');

SCENES['panels'] = async (_saves, out) => {
  // 7: the tomb panel, three tombs; A as the design has it, B the pick.
  out('tomb-a-grand', panel('Tomb #1', [
    r('Grand tomb · value 1840 · 42 tiles', 'text_value'), ready(2, 2), r(HELP, 'text_dim'),
    n("Rest here: 12 of the hall's dead"), n('Ancestors near: +1 to all', 'text_good'), n('A burial here: +20 for friends'), n('Who lies here', 'heading'),
    n('Thorgrim Marbleheart mason Y1'), n('Sigrun Ambermark weaponsmith Y2'), n('Orm Ashbrow mason Y3'), n('Embla Pinefist grower Y3'), n('Hrolf Notchbrow, a stranger Y4'), n('… 8 more', 'text_dim'),
  ]));
  const who = (rows: [string, string][], more: number): Row[] => [n('Who lies here', 'heading'), ...rows.map(([a, b]) => n(a, 'text', b)), ...(more > 0 ? [n(`… ${more} more`, 'text_dim')] : [])];
  out('tomb-b-grand', panel('Tomb #1', [
    r('Grand tomb · value 1840 · 42 tiles', 'text_value'),
    n('Ancestors near: +1 to all', 'text_good'), n('A burial here: +20 for friends'), ready(2, 2), r(HELP, 'text_dim'), null,
    ...who([['Hrolf Notchbrow', 'a stranger, Y4'], ['Embla Pinefist', 'grower, Y3'], ['Orm Ashbrow', 'mason, Y3'], ['Sigrun Ambermark', 'weaponsmith, Y2'], ['Thorgrim Marbleheart', 'mason, Y1']], 8).map((x, k) => (k === 0 ? n('Who lies here: 13', 'heading') : x)),
  ]));
  out('tomb-b-fine', panel('Tomb #1', [
    r('Fine tomb · value 620 · 20 tiles', 'text_value'),
    n('Ancestors: a fine tomb with 5 dead steadies the hall', 'text_good'), n('A burial here: +15 for friends'), ready(1, 2), r(HELP, 'text_dim'), null,
    n('Who lies here: 5', 'heading'), n('Unn Bearfist', 'text', 'grower, Y4'), n('Embla Pinefist', 'text', 'grower, Y3'), n('Orm Ashbrow', 'text', 'mason, Y3'), n('Sigrun Ambermark', 'text', 'weaponsmith, Y2'), n('Thorgrim Marbleheart', 'text', 'mason, Y1'),
  ]));
  out('tomb-b-bare', panel('Tomb #1', [
    r('Bare tomb · value 40 · 9 tiles', 'text_value'),
    n('Ancestors: 1 of 5 dead', 'text_dim'), n('A burial here: +10 for friends'), ready(2, 2), r(HELP, 'text_dim'), null,
    n('Who lies here: 1', 'heading'), n('Orm Ashbrow', 'text', 'mason, Y1'),
  ]));
  // 8: Look, at long names.
  const look: [string, string, Row[]][] = [
    ['coffin', '■ limestone coffin', [n('Thorgrim Marbleheart. Weaponsmith. 3 years in the hall. Slew 12 enemies. Killed by a bone-caller, Year 3. Told the one about the cat.')]],
    ['lingerer', '☺ Thorgrim Marbleheart  lingering', [n('Was a weaponsmith. Died Day 12 of Autumn, Y3: killed by a wolf.'), n('Here since Day 15, 9 nights'), n("Haunt  Weaponsmith's forge #1"), n('Habit  Tidy: puts one loose thing away each night. 19 nights more.'), n('Wish   The hall kills a wolf.'), n('  or   A coffin, or a name on a slab. Body: lies at (54,49,z17)'), n('Costs  −1 to all while he stays', 'text_bad')]],
    ['skull', '☻ the skull of Hrolf Notchbrow', [n('He rises on the first night of autumn until this is buried. Risen 2 times.'), n('To be buried: waiting for a free coffin', 'text_dim')]],
    ['bog', '% bog body', [n("One of the mere's dead. It will walk on the next mist night unless it is buried."), n('[Bury]', 'text_key')]],
    ['good', '○ fine gold ring', [n('From the barrow at (60,31,z29). Its keeper wants it back.')]],
    ['keeper', 'Z barrow wight', [n('Keeps the barrow at (60,31,z29). Goes no farther from it than 12 tiles by night, 2 by day.')]],
    ['risen', '☻ Thorgrim Marbleheart  risen', [n("Raised by a bone-caller; falls in 19 hours, or within the hour of its caller's death."), n('Was Thorgrim Marbleheart, weaponsmith.')]],
  ];
  for (const [name, title, rows] of look) out(`look-${name}`, panel(title, rows));
  // 9: Threats on the worst night.
  const top = [r('Peril 4', 'text_value'), r('Renown 72: goods 41, trade 9, people 16, deeds 6', 'text_value'), r('Wealth and population have drawn the Gloam: they come as at peril 5.', 'text_dim')];
  const siege = [r('Active: a horde of Gloam, 23 of 24, attacking', 'text_bad'), n('  9 warriors, 6 archers, 3 trollkin, 2 captains, 2 hexers, a bone-caller', 'text_bad')];
  const caller = [n('Bone-caller: can raise 3 more. 2 risen stand.', 'text_bad'), n('Bodies in the open: 7', 'text_bad')];
  const rest = [r('  Morale: steady', 'text_bad'), r('Ram making for the gate at (52,47,z29).', 'text_bad')];
  const others = r('Active: restless dead ×8, a revenant, drowned dead ×3, a bog body', 'text_bad');
  const tail = [r('Raids every 9 to 14 days'), r('Sieges every 24 to 40 days'), r('Thieves every 12 to 20 days')];
  out('threats-a', panel('Threats', [...top, others, ...siege, ...rest, ...caller, n('Coming: Hrolf Notchbrow, tomorrow night, on the old field.', 'alert'), n('Coming: mist on the mere, tomorrow night. 2 drowned and 1 bog body.', 'alert'), n('The mere: 2 of 5 buried.'), ...tail]));
  out('threats-b', panel('Threats', [...top, ...siege, ...caller.map((c) => ({ ...c, text: `  ${c.text}` })), ...rest, others, n('Coming tomorrow night:', 'alert'), n('  Hrolf Notchbrow, on the old field', 'alert'), n('  mist on the mere: 2 drowned, 1 bog body (2 of 5 buried)', 'alert'), ...tail]));
  // 10: the Units list's end, and the barrow's dialog.
  const units = ([['Berit Flintbrow', 'hauling'], ['Embla Pinefist', 'sleeping'], ['Gyda Oakhammer', 'eating']] as const).map(([a, b]) => r(a, 'text', b));
  const ling = [n('The lingering (2 of 4)', 'heading'), n('☺ Orm Ashbrow', 'text', '9 days'), n('☺ Thorgrim Marbleheart', 'text', '31 days')];
  out('units-a', panel('Units: Dwarves (40)', [r('… 37 rows above', 'text_dim'), ...units, null, ...ling]));
  out('units-b', panel('Units: Dwarves (40)', [...ling, null, ...units, r('… 37 rows below', 'text_dim')]));
  // The confirm dialog is one paragraph and two keys (`src/ui/screens/confirm.ts`): 60 cells, two of margin.
  const dialog = (text: string): ReturnType<typeof panel> => panel('', [...wrapHang(text, 56, 0).map((l) => r(` ${l}`)), null, r(' [y] Yes  [n] No', 'text_key')], 60);
  const keeper = 'A keeper lies with the goods. It will wake. It goes no farther from its grave than 12 tiles by night and 2 by day, and no door opens for it. Putting every good back lets it sleep and mends half the insult. Dig?';
  const costs = (a: number, b: number): string => `This mound is a Hillfolk grave. Opening it costs 10 standing with the Hillfolk (now ${a}, then ${b}), and so does each grave after it. Below 0 they trade meanly; at −50 their caravans stop.`;
  out('barrow-a', dialog(`${costs(54, 44)} At 50 their bandits leave you alone. This takes you below it. ${keeper}`));
  out('barrow-a0', dialog(`${costs(12, 2)} ${keeper}`));
  out('barrow-b', dialog('Open this Hillfolk grave? It costs 10 standing (54, then 44), and so does each one after it. Under 50 their bandits come for you again. The keeper wakes: it stays within 12 tiles by night and 2 by day, and doors hold it. Put every good back and it sleeps, and 5 standing returns.'));
};
