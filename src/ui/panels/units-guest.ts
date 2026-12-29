/**
 * 28 (guests), in the Units panel (`ui-screens/panels.md` § Units, Guests): the line over the dwarves while
 * somebody is at the door, in the hall or on the way, the page that says who they are, what they want, what
 * it takes and what may come of it, and takes the answer; and the words of their log lines.
 */

import type { Rect } from '@render/cellbuffer';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';
import { dayOfSeasonOf, seasonOf, SEASON_NAMES } from '@core/calendar';
import type { GuestView, ImmigrationReader } from '@systems/immigration';
import { capitalize, listText } from '../messages';
import type { Surface } from '../surface';
import { pageWords } from '../voices';
import type { PanelContext } from './context';
import type { IdeaRow } from './units-ideas';
import { drawVisitorPage, type PageAnswer } from './units-traveller';

type Ctx = Pick<PanelContext, 'readers' | 'registry' | 'strings' | 'lastSaid'>;
export type GuestAnswer = 'yes' | 'no' | 'sell';

/** Who is here or to come, or null: on their way out too. */
export function guestOf(readers: ReaderSet): GuestView | null {
  return readers.has('21') ? readers.of<Partial<ImmigrationReader>>('21').guest?.() ?? null : null;
}

/** The same while there is something to say to them. */
export function guestAsked(readers: ReaderSet): GuestView | null {
  const who = guestOf(readers);
  return who === null || who.phase === 'leaving' ? null : who;
}

const tradeOf = (ctx: Ctx, skill: string | undefined): string => ctx.strings.get(`ui.guest.trade.${skill ?? 'crafting'}`);

/** What a piece is called: by its own name, or as one of its kind. */
function pieceOf(ctx: Ctx, item: string | undefined): string {
  const name = item ?? '';
  return ctx.registry.table<{ id: string; name: string }>('items').ids().some((id) => ctx.registry.table<{ id: string; name: string }>('items').byId(id)?.name === name) ? ctx.strings.get('ui.guest.our_piece', { item: name }) : name;
}

const relationOf = (ctx: Ctx, relation: string | undefined): string => ctx.strings.get(`ui.guest.relation.${relation ?? 'cousin'}`);

/** What every text about them may name. */
function wordsOf(ctx: Ctx, who: GuestView): Record<string, string | number> {
  return { name: who.name, trade: tradeOf(ctx, who.skill), item: pieceOf(ctx, who.item), dead: who.deadName ?? '', relation: relationOf(ctx, who.relation), hall: who.hall ?? '', n: who.days };
}

/** A row of their page that is a voice: it goes with the line that told of their coming. */
const said = (ctx: Ctx, who: GuestView, row: string, words: Record<string, string | number> = {}): string =>
  pageWords(ctx.strings, `ui.guest.${row}`, ctx.lastSaid?.(`announce.guest.came.${who.kind}`), words);

/** Their line in the panel. */
export function guestLine(ctx: Ctx, who: GuestView): string {
  const words = wordsOf(ctx, who);
  if (who.phase === 'door' || who.phase === 'word') return capitalize(ctx.strings.get(`ui.units.guest.door.${who.kind}`, words));
  if (who.phase === 'road') return ctx.strings.get('ui.units.guest.road', words);
  if (who.hungry > 0) return ctx.strings.get('ui.units.guest.hungry', words);
  return ctx.strings.get(who.kind === 'thane' ? 'ui.units.guest.thane' : 'ui.units.guest.in_hall', words);
}

/** Whether the piece may be sold them now. */
export const guestBuys = (who: GuestView): boolean => who.kind === 'maker' && who.phase === 'guest' && who.offer?.free === true;

function wants(ctx: Ctx, who: GuestView, words: Record<string, string | number>): IdeaRow[] {
  const s = ctx.strings;
  const door = who.phase === 'door' || who.phase === 'word';
  const out: IdeaRow[] = [{ text: capitalize(said(ctx, who, `who.${who.kind}`, words)), tone: 'text' }, { text: said(ctx, who, `wants.${who.kind}`, words), tone: 'text' }];
  if (who.kind === 'kin') out.push({ text: s.get(who.grave === true ? 'ui.guest.kin.grave' : who.body === true ? 'ui.guest.kin.body' : 'ui.guest.kin.nothing', words), tone: who.grave === true ? 'good' : 'bad' });
  if (who.phase === 'road') out.push({ text: s.get('ui.guest.road', words), tone: 'value' });
  if (who.asks) out.push({ text: s.get('ui.guest.maker.asks', words), tone: 'bad' });
  if (door) out.push({ text: s.get(who.kind === 'thane' ? 'ui.guest.rider_waits' : 'ui.guest.waits', { n: who.hours }), tone: 'value' });
  return out;
}

/** What the evening, or a stay, takes, as it stands. */
export function guestTakes(ctx: Ctx, who: GuestView, words: Record<string, string | number>): IdeaRow[] {
  const s = ctx.strings;
  const out: IdeaRow[] = [{ text: said(ctx, who, `takes.${who.kind}`, words), tone: 'text' }];
  for (const { part, have, need, spoils } of who.parts ?? []) {
    const tier = (n: number): string => s.get(`ui.room_tier.${ctx.registry.table<{ id: string; tier: number }>('roomTiers').ids().find((id) => ctx.registry.table<{ id: string; tier: number }>('roomTiers').byId(id)?.tier === n) ?? 'bare'}`);
    const text = s.get(`ui.guest.part.${part}`, { n: need, tier: tier(need) });
    const enough = have >= need;
    out.push({ text: s.get(enough ? 'ui.inspiration.has' : 'ui.inspiration.lacks', { text }), tone: enough ? 'text' : 'bad', hang: 2, right: part === 'hall' ? tier(have) : s.get('ui.inspiration.have', { have }), rightTone: enough ? 'good' : 'bad' });
    if (spoils !== undefined) out.push({ text: s.get('ui.midwinter.spoils', { n: spoils }), tone: 'dim', indent: 2 });
  }
  // 28 § The Thane next door: from the yes to the evening the good meals are kept.
  if (who.kind === 'thane' && who.parts !== undefined && (who.phase === 'road' || who.phase === 'guest')) out.push({ text: s.get('ui.guest.kept'), tone: 'dim' });
  if (who.grade !== undefined) out.push({ text: said(ctx, who, `grade.${who.grade}`), tone: who.grade === 'poor' ? 'bad' : who.grade === 'great' ? 'good' : 'value' });
  if (who.hungry > 0) out.push({ text: s.get('ui.guest.hungry'), tone: 'bad' });
  return out;
}

function leaves(ctx: Ctx, who: GuestView, words: Record<string, string | number>): IdeaRow[] {
  const s = ctx.strings;
  const out: IdeaRow[] = [{ text: said(ctx, who, `leaves.${who.kind}`, words), tone: 'gold' }];
  if (who.offer !== undefined && who.phase === 'guest') {
    const bearer = who.offer.bearer === 0 ? undefined : ctx.readers.entities.get(who.offer.bearer, C.Creature)?.name;
    out.push({ text: s.get('ui.guest.offer', { ...words, n: who.offer.bars }), tone: 'text' });
    if (!who.offer.free) out.push({ text: bearer === undefined ? s.get('ui.guest.offer.built') : s.get('ui.guest.offer.borne', { name: bearer }), tone: 'dim' });
  }
  return out;
}

/** The page in the panel's place, the answers under it as buttons. */
export function drawGuestPage(s: Surface, whole: Rect, ctx: Ctx, who: GuestView, keys: { answer(answer: GuestAnswer): void; back(): void }): void {
  const words = wordsOf(ctx, who);
  const door = who.phase === 'door' || who.phase === 'word';
  const answers: readonly PageAnswer[] = [
    ...(door ? [['y', ctx.strings.get(who.kind === 'thane' ? 'ui.guest.yes.thane' : 'ui.guest.yes'), () => keys.answer('yes')] as const] : []),
    ...(guestBuys(who) ? [['s', ctx.strings.get('ui.guest.sell', { ...words, n: who.offer?.bars ?? 0 }), () => keys.answer('sell')] as const] : []),
    ['x', ctx.strings.get(who.phase === 'guest' ? 'ui.guest.send_on' : who.kind === 'thane' ? 'ui.guest.no.thane' : 'ui.guest.no'), () => keys.answer('no')],
    ['Esc', ctx.strings.get('ui.inspiration.back'), keys.back],
  ];
  const title: IdeaRow = { text: ctx.strings.get(`ui.guest.title.${door ? 'door' : who.phase === 'road' ? 'road' : 'guest'}`), tone: 'key' };
  drawVisitorPage(s, whole, [[title, ...wants(ctx, who, words)], guestTakes(ctx, who, words), leaves(ctx, who, words)], answers);
}

/** What their log lines fill in. */
export function guestParams(ctx: Ctx, e: Readonly<Record<string, unknown>>): Record<string, string | number> {
  const s = ctx.strings;
  const out: Record<string, string | number> = {};
  if (typeof e['skill'] === 'string') { out['trade'] = tradeOf(ctx, e['skill']); out['craft'] = (ctx.registry.table<{ id: string; name: string }>('skills').byId(e['skill'])?.name ?? e['skill']).toLowerCase(); }
  if (typeof e['item'] === 'string') out['item'] = pieceOf(ctx, e['item']);
  if (typeof e['deadName'] === 'string') out['dead'] = e['deadName'];
  if (typeof e['relation'] === 'string') out['relation'] = relationOf(ctx, e['relation']);
  if (typeof e['hall'] === 'string') out['hall'] = e['hall'];
  if (typeof e['bars'] === 'number') out['bars'] = e['bars'];
  if (typeof e['due'] === 'number') out['date'] = s.get('ui.guest.date', { n: dayOfSeasonOf(e['due']), season: s.get(`ui.season.${SEASON_NAMES[seasonOf(e['due'])] ?? 'spring'}`) });
  if (Array.isArray(e['short'])) out['short'] = e['short'].length === 0 ? s.get('ui.guest.short.none') : s.get('ui.guest.short', { list: listText(s, e['short'].map((part) => s.get(`ui.guest.short.${String(part)}`)), 'and') });
  if (typeof e['pupil'] === 'number') out['pupil'] = ctx.readers.entities.get(e['pupil'], C.Creature)?.name ?? s.get('ui.guest.nobody');
  else if (e['end'] === 'lesson') out['pupil'] = s.get('ui.guest.nobody');
  if (typeof e['byId'] === 'number') out['by'] = ctx.readers.entities.get(e['byId'], C.Creature)?.name ?? s.get('ui.guest.the_watch');
  return out;
}
