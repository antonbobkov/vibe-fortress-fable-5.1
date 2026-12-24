/**
 * One idea of an inspired dwarf, whole, and its answer: `02-systems/10-dwarves.md` § Inspiration.
 * A modal box over the fortress, which keeps its speed under it. It reads the idea each frame, so
 * what the hall has and the days left are today's.
 */
import type { KeyPress } from '@platform/input';
import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { tierName, type DwarvesReader, type InspirationView } from '@systems/dwarves';
import { benchName, ideaOf, ideaThing, makerName, needText, shortOf } from '../inspiration';
import type { KeyContext } from '../keymap';
import { wrapText } from '../messages';
import { marks } from '../panels/context';
import { clickHit, type CellPointer, type Screen } from '../screen';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button } from '../widgets';
import { INSPIRATION_COLS } from '../constants';

export interface InspirationHost {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  submit(command: Command): void;
  confirm(id: string, params: Readonly<Record<string, string | number>>, answer: (yes: boolean) => void): void;
  /** Close the dialog, with a word on the status row. */
  close(notice?: string): void;
}

type Tone = 'title' | 'text' | 'dim' | 'alert' | 'value';
interface Line { readonly text: string; readonly tone?: Tone; readonly right?: string; readonly indent?: number }

export class InspirationScreen implements Screen {
  readonly id = 'inspiration' as const;
  private last: Surface | null = null;

  constructor(readonly ideaId: number, private readonly host: InspirationHost) {}

  translatedKeys(): readonly KeyContext[] { return ['inspiration']; }
  captionKeys(): readonly KeyContext[] { return ['inspiration']; }

  get idea(): InspirationView | undefined {
    return ideaOf(this.host.readers, this.ideaId);
  }

  // ---------- the answer ----------

  private get names(): { dwarf: string; name: string } {
    const idea = this.idea;
    return idea === undefined ? { dwarf: '', name: '' } : { dwarf: makerName(this.host.readers, this.host.strings, idea.dwarfId), name: idea.design.name };
  }

  private say(answer: 'yes' | 'later' | 'no'): void {
    const said = this.host.strings.get(`ui.inspiration.said.${answer}`, this.names);
    this.host.submit({ type: 'AnswerInspiration', inspirationId: this.ideaId, answer });
    this.host.close(said);
  }

  yes(): void {
    if (this.idea?.state === 'offered') this.say('yes');
  }

  later(): void {
    if (this.idea?.state === 'offered' && !this.idea.deferred) this.say('later');
  }

  /** Asked first: the idea does not come back. */
  no(): void {
    if (this.idea !== undefined) this.host.confirm('c_inspiration_no', this.names, (sure) => { if (sure) this.say('no'); });
  }

  // ---------- the words ----------

  /** The whole of the idea, as lines of `width` cells. */
  lines(width: number): Line[] {
    const { strings: s, registry, readers } = this.host;
    const env = { strings: s, registry };
    const { idea } = this;
    if (idea === undefined) return [{ text: s.get('ui.inspiration.gone'), tone: 'dim' }];
    const out: Line[] = [];
    const say = (text: string, tone: Tone = 'text', indent = 0): void => { for (const part of wrapText(text, width - indent, 6)) out.push({ text: part, tone, indent }); };
    const blank = (): void => { out.push({ text: '' }); };
    const { design, parts } = idea;
    const dwarf = makerName(readers, s, idea.dwarfId);
    const trade = registry.table<{ id: string; name: string; profession?: string }>('skills').byId(idea.skill);
    say(s.get(`ui.inspiration.title.${idea.state}`, { dwarf }), 'title');
    say(s.get('ui.inspiration.maker', { tier: tierName(idea.level), trade: (trade?.profession ?? trade?.name ?? idea.skill).toLowerCase(), level: idea.level }), 'dim');
    blank();
    say(s.get('ui.inspiration.what', { name: design.name, thing: ideaThing(env, design.type, design.material) }), 'value');
    const quirkPoints = parts.quirk?.points ?? 0;
    say(s.get(parts.quirk === undefined ? 'ui.inspiration.strength' : 'ui.inspiration.strength_quirk', { n: parts.strength, traits: parts.traitPoints, quirk: quirkPoints }));
    for (const part of parts.traits) {
      say(s.get('ui.inspiration.trait', { name: part.name, n: part.points }));
      if (part.line !== '') say(part.line, 'dim', 2);
    }
    if (parts.quirk !== undefined) {
      say(s.get('ui.inspiration.quirk', { name: parts.quirk.name, n: quirkPoints }));
      if (parts.quirk.line !== '') say(parts.quirk.line, 'dim', 2);
    }
    blank();
    out.push({ text: s.get('ui.inspiration.needs'), tone: 'dim', right: s.get('ui.inspiration.have') });
    for (const need of idea.needs) {
      const text = needText(env, need);
      out.push({ text: need.own === true ? s.get('ui.inspiration.own', { text }) : text, right: String(need.have), ...(need.have < need.count ? { tone: 'alert' as const } : {}) });
    }
    if (idea.needs.some((need) => need.own === true)) say(s.get('ui.inspiration.own_why', { dwarf }), 'dim');
    const bench = benchName(env, idea.bench);
    say(s.get(idea.benchStands ? 'ui.inspiration.bench' : 'ui.inspiration.no_bench', { bench }), idea.benchStands ? 'text' : 'alert');
    blank();
    if (idea.quality !== null) {
      const [low, high] = idea.quality;
      const key = low === high ? 'ui.inspiration.quality_one' : high === low + 1 ? 'ui.inspiration.quality_two' : 'ui.inspiration.quality';
      say(s.get(key, { least: s.get(`ui.item.quality.${low}`), best: s.get(`ui.item.quality.${high}`) }));
    }
    say(s.get('ui.inspiration.worth', { worth: marks(idea.worth) }));
    blank();
    if (idea.state === 'offered') {
      say(s.get('ui.inspiration.answer_within', { n: idea.answerDays }));
      say(s.get('ui.inspiration.held_after', { n: idea.holdFor }));
    } else if (idea.state === 'working') {
      const percent = Math.floor((idea.progress ?? 0) / 10);
      say(s.get((idea.progress ?? 0) === 0 ? 'ui.inspiration.gathering' : 'ui.inspiration.at_work', { percent, bench, dwarf }));
    } else {
      const ready = shortOf(idea).length === 0 && idea.benchStands;
      const other = readers.of<DwarvesReader>('10').inspirations().some((i) => i.dwarfId === idea.dwarfId && i.state === 'working');
      say(s.get(!ready ? 'ui.inspiration.still_short' : other ? 'ui.inspiration.other_first' : 'ui.inspiration.all_there', { dwarf }));
      say(s.get('ui.inspiration.hold_left', { n: idea.holdDays ?? 0 }));
    }
    return out;
  }

  draw(surface: Surface): void {
    this.last = surface;
    const t = surface.theme;
    const width = Math.min(surface.cols - 4, INSPIRATION_COLS);
    const inner = width - 4;
    const lines = this.lines(inner);
    const rows = Math.min(surface.rows, lines.length + 4);
    const col = Math.max(0, Math.floor((surface.cols - width) / 2));
    const row = Math.max(0, Math.floor((surface.rows - rows) / 2));
    const box = { col, row, cols: width, rows };
    surface.fill(box, t.panelBg);
    surface.mark({ kind: 'panel', rect: box });
    const colours = { title: t.key, text: t.text, dim: t.dim, alert: t.alert, value: t.value };
    lines.slice(0, rows - 4).forEach((line, k) => {
      const fg = colours[line.tone ?? 'text'];
      const right = line.right ?? '';
      surface.text(col + 2 + (line.indent ?? 0), row + 1 + k, line.text, fg, t.panelBg, inner - (line.indent ?? 0) - (right === '' ? 0 : right.length + 1));
      if (right !== '') surface.text(col + 2 + inner - right.length, row + 1 + k, right, fg, t.panelBg);
    });
    const { strings: s } = this.host;
    const { idea } = this;
    let at = col + 2;
    const press = (key: string, text: string, run: () => void, enabled = true): void => { at += button(surface, at, row + rows - 2, key, text, run, { enabled }) + 2; };
    if (idea?.state === 'offered') {
      press('y', s.get('ui.inspiration.yes'), () => this.yes());
      press('n', s.get(idea.deferred ? 'ui.inspiration.later_said' : 'ui.inspiration.later'), () => this.later(), !idea.deferred);
      press('x', s.get('ui.inspiration.no'), () => this.no());
    } else if (idea !== undefined) press('x', s.get('ui.inspiration.give_up'), () => this.no());
    press('Esc', s.get('ui.inspiration.back'), () => this.host.close());
  }

  key(press: KeyPress): boolean {
    const k = press.key.toLowerCase();
    if (k === 'y') this.yes();
    else if (k === 'n') this.later();
    else if (k === 'x') this.no();
    else if (press.key === 'Esc' || press.key === 'Escape') this.host.close();
    // A modal box: no key falls through to the fortress.
    return true;
  }

  pointerDown(p: CellPointer): void {
    clickHit(this.last, p);
  }
}
