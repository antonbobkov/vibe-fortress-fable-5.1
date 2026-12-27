/**
 * 21 § The traveller snowed in, in the Units panel (`ui-screens/panels.md` § Units, The traveller): the
 * line over the dwarves while a stranger is at the door or by the hearth, the page that says who they
 * are, what they eat till spring and what they may pay with, and takes the answer; and the words of
 * their log lines. Read afresh each frame, as the hall is now.
 */

import type { Rect } from '@render/cellbuffer';
import type { ReaderSet } from '@core/readers';
import { SEASON_NAMES } from '@core/calendar';
import { C } from '@core/components';
import type { ImmigrationReader, TravellerView } from '@systems/immigration';
import { beastName } from '../beast-lines';
import { capitalize, listText } from '../messages';
import { civWords } from '../raid-lines';
import type { Surface } from '../surface';
import { pageWords } from '../voices';
import { button, label, separator } from '../widgets';
import type { PanelContext } from './context';
import { drawRows, type IdeaRow } from './units-ideas';

type Ctx = Pick<PanelContext, 'readers' | 'registry' | 'strings' | 'lastSaid'>;

/** The traveller who is on the map, or null: on their way out too. */
export function travellerOf(readers: ReaderSet): TravellerView | null {
  return readers.has('21') ? readers.of<Partial<ImmigrationReader>>('21').traveller?.() ?? null : null;
}

/** The same while there is something to say to them: at the door, or a guest. */
export function travellerAsked(readers: ReaderSet): TravellerView | null {
  const who = travellerOf(readers);
  return who === null || who.phase === 'leaving' ? null : who;
}

/** "a brewer of the Hillfolk". */
function travellerWho(ctx: Ctx, skill: string, civ: string): string {
  return ctx.strings.get('ui.traveller.who', { trade: ctx.strings.get(`ui.traveller.trade.${skill}`), civ: civWords(ctx.registry, civ) });
}

/** Their line in the panel. */
export function travellerLine(ctx: Ctx, who: TravellerView): string {
  const hungry = who.phase === 'guest' && who.hungry > 0;
  return ctx.strings.get(who.phase === 'door' ? 'ui.units.traveller.door' : hungry ? 'ui.units.traveller.hungry' : 'ui.units.traveller.guest', { name: who.name, who: travellerWho(ctx, who.skill, who.civ) });
}

/** What they may pay with, in the order the page names it. */
const PAYS = ['tale', 'mark', 'stay'] as const;

/** The page's rows in their groups: who they are; what they take and do; what they may pay with. */
function travellerRows(ctx: Ctx, who: TravellerView): IdeaRow[][] {
  const s = ctx.strings;
  const door = who.phase === 'door';
  // What is a voice goes with the line that told of their knock.
  const said = (row: string, params: Record<string, string | number> = {}): string => pageWords(s, `ui.traveller.${row}`, ctx.lastSaid?.('announce.traveller.offered'), params);
  const first: IdeaRow[] = [
    { text: door ? said('title.door') : s.get('ui.traveller.title.guest'), tone: 'key' },
    { text: capitalize(`${who.name}, ${travellerWho(ctx, who.skill, who.civ)}.`), tone: 'text' },
    { text: said(`why.${who.why}`), tone: 'text' },
    ...(door && who.known !== null ? [{ text: said(`known.${who.known}`), tone: 'dim' } as const] : []),
    ...(who.flaw === null ? [] : [{ text: said(`flaw.${who.flaw}`), tone: 'dim' } as const]),
    ...(door ? [{ text: s.get('ui.traveller.waits', { n: who.hours }), tone: 'value' } as const] : []),
  ];
  const takes: IdeaRow[] = [];
  if (who.days > 0) {
    takes.push({ text: s.get('ui.traveller.takes', { n: who.days }), tone: 'text' });
    for (const { part, have, need } of who.parts) {
      const text = s.get(`ui.traveller.part.${part}`, { n: need });
      const enough = have >= need;
      takes.push({ text: s.get(enough ? 'ui.inspiration.has' : 'ui.inspiration.lacks', { text }), tone: enough ? 'text' : 'bad', hang: 2, right: s.get('ui.inspiration.have', { have }), rightTone: enough ? 'good' : 'bad' });
    }
  } else takes.push({ text: s.get('ui.traveller.spring'), tone: 'text' });
  const pupil = who.pupil === 0 ? undefined : ctx.readers.entities.get(who.pupil, C.Creature)?.name;
  const skill = (ctx.registry.table<{ id: string; name: string }>('skills').byId(who.skill)?.name ?? who.skill).toLowerCase();
  takes.push({ text: pupil === undefined ? s.get('ui.traveller.sits') : s.get('ui.traveller.teaches', { name: pupil, skill }), tone: 'text' });
  takes.push({ text: s.get('ui.traveller.bare'), tone: who.hungry > 0 ? 'bad' : 'dim' });
  return [first, takes, [{ text: said('pays', { list: listText(s, PAYS.filter((pay) => who.pays.includes(pay)).map((pay) => s.get(`ui.traveller.pay.${pay}`)), 'or') }), tone: 'gold' }]];
}

/** An answer of a page: its key, its words and what it does. */
export type PageAnswer = readonly [key: string, text: string, run: () => void];

/** The page of whoever stands at the door, theirs or a guest's (28), in the panel's place: its rows in their groups, the answers under it as buttons. */
export function drawVisitorPage(s: Surface, whole: Rect, groups: readonly IdeaRow[][], answers: readonly PageAnswer[]): { row: number; ends: number[] } {
  const col = whole.col + 1;
  const cols = whole.cols - 2;
  const end = whole.row + whole.rows - answers.length;
  let row = whole.row;
  groups.forEach((group, k) => {
    if (row >= end) return;
    if (k > 0) { separator(s, col, row, cols); row += 1; }
    row += drawRows(s, { col, row, cols, rows: Math.max(0, end - row) }, group);
  });
  return { row, ends: answers.map(([key, text, run], k) => button(s, col, row + k, key, text, run)) };
}

/** Their page; that a no costs nothing stands beside it. */
export function drawTravellerPage(s: Surface, whole: Rect, ctx: Ctx, who: TravellerView, keys: { yes(): void; no(): void; back(): void }): void {
  const door = who.phase === 'door';
  const answers: readonly PageAnswer[] = [
    ...(door ? [['y', ctx.strings.get('ui.traveller.yes'), keys.yes] as const] : []),
    ['x', ctx.strings.get(door ? 'ui.traveller.no' : 'ui.traveller.send_on'), keys.no],
    ['Esc', ctx.strings.get('ui.inspiration.back'), keys.back],
  ];
  const { row, ends } = drawVisitorPage(s, whole, travellerRows(ctx, who), answers);
  const no = answers.findIndex(([key]) => key === 'x');
  const at = (ends[no] ?? 0) + 2;
  label(s, whole.col + 1 + at, row + no, ctx.strings.get('ui.midwinter.free'), { fg: s.theme.dim, width: whole.cols - 2 - at, keys: false });
}

/** What their log lines fill in: who they are; the tale they told, or the place they marked; what they tell of the hall. */
export function travellerParams(ctx: Ctx, e: Readonly<Record<string, unknown>>): Record<string, string | number> {
  const s = ctx.strings;
  const [what, of] = [String(e['what'] ?? ''), String(e['of'] ?? '')];
  const out: Record<string, string | number> = {};
  if (typeof e['skill'] === 'string') out['who'] = travellerWho(ctx, e['skill'], String(e['civ'] ?? ''));
  if (e['pay'] === 'tale') {
    out['tale'] = s.get(what === 'vault' ? `ui.traveller.tale.vault.${of}` : `ui.traveller.tale.${what}`, {
      name: of, beast: what === 'beast' ? beastName(ctx.registry, of) : '', civ: civWords(ctx.registry, String(e['civ'] ?? '')),
      season: s.get(`ui.season.${SEASON_NAMES[Number(e['n'] ?? 0)] ?? 'spring'}`).toLowerCase(), n: Number(e['n'] ?? 0),
      side: typeof e['side'] !== 'string' ? '' : e['side'] === 'under' ? s.get('ui.traveller.side.under') : s.get('ui.traveller.side', { way: s.get(`ui.sorties.way.${e['side']}`) }),
    });
  }
  if (e['pay'] === 'mark') {
    const material = ctx.registry.table<{ id: string; name: string }>('materials').byId(of)?.name ?? of;
    out['mark'] = s.get(`ui.traveller.mark.${what}`, { material: capitalize(material), ...ctx.readers.map.unpack(Number(e['tile'] ?? 0)) });
  }
  if (e['fate'] !== undefined) out['told'] = e['refused'] === true ? s.get(`ui.traveller.told.${String(e['fate'])}`) : '';
  return out;
}
