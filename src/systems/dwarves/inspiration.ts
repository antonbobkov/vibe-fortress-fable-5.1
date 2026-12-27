/**
 * `02-systems/10-dwarves.md` § Inspiration: once a season a master of a making skill may be inspired
 * to make one artifact. The idea is offered, held after a yes, and worked at a bench once the hall
 * has what it needs. Everything is drawn on a stream of its own, and nothing while no dwarf is a
 * master.
 */

import type { ArtifactDesign } from '@core/artifacts';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C, ItemFlag, type Building, type Item, type WorkOrder } from '@core/components';
import { yearOf } from '@core/calendar';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { InitContext, JobProducer, TickContext } from '@core/system';
import type { EntityId, Quality, Tick, TileIndex } from '@core/types';
import { LESSER } from '@content/artifacts';
import { artifactFacts, ARTIFACT_STREAMS, artifactValue, type ArtifactParts, type ItemFilter, type ItemsReader } from '@systems/items';
import { INSPIRE_FLOOR_PERCENT } from '@systems/items/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { Job, JobSink } from '@systems/jobs';
import { HALF_FUELS_PER_JOB } from '@systems/workshops/constants';
import { recipeInputFilter, type RecipeRow } from '@systems/workshops/operate';
import { qualityForRoll } from '@systems/workshops/quality';
import type { WorkshopsReader } from '@systems/workshops/reader';
import {
  INSPIRE_BASE_PERMILLE, INSPIRE_BUDGET_MAX, INSPIRE_HOLD_DAYS, INSPIRE_HOLD_PER_BUDGET, INSPIRE_HOLD_PER_LEVEL, INSPIRE_LEVEL_PERMILLE, INSPIRE_LIKE_PERMILLE,
  INSPIRE_FIRST_DAY, INSPIRE_FROM_YEAR, INSPIRE_HALL_REST_DAYS, INSPIRE_LAST_DAY, INSPIRE_MASTER_LEVEL, INSPIRE_MIN_LEVEL, INSPIRE_MISSING_MAX, INSPIRE_OFFER_DAYS, INSPIRE_PRIORITY, INSPIRE_QUALITY_BONUS, INSPIRE_REST_DAYS, INSPIRE_REST_SHORT_DAYS,
  INSPIRE_UNANSWERED_MAX, INSPIRE_WAIT_ANSWER_DAYS, INSPIRE_WAIT_HOLD_DAYS, INSPIRE_WORK_TICKS,
} from './constants';
import type { DwarvesReader } from './reader';
import type { LikeDef } from './rules/likes';
import { Reach } from './reach';
import { jobXp } from './rules/skills';
import { grantXp } from './skills';

/** The making skills, in the order a tie is settled. */
export const MAKING_SKILLS = ['weaponsmithing', 'armorsmithing', 'carpentry', 'leatherworking', 'clothesmaking', 'crafting', 'runesmithing', 'masonry'] as const;

/** One line of what an inspiration needs, as a recipe input names it: the stuff of the recipe, the heart of its dearest trait, the dwarf's own. */
export interface InspireNeed {
  readonly match: string;
  readonly material?: string;
  readonly count: number;
  readonly part: 'stuff' | 'heart' | 'own';
}

/** An idea in one dwarf's head (saved; ids as strings, as a design holds them). */
export interface Inspiration {
  readonly id: number;
  readonly dwarfId: EntityId;
  readonly skill: string;
  /** The dwarf's level in the skill when the idea came. */
  readonly level: number;
  readonly budget: number;
  readonly recipe: string;
  readonly design: ArtifactDesign;
  needs: InspireNeed[];
  state: 'offered' | 'held' | 'working';
  answerBy: Tick;
  /** "Not now" was said once. */
  deferred?: true;
  holdUntil?: Tick;
  jobBench?: EntityId;
}

/** `DwarvesState`'s fields of § Inspiration, each absent while empty. */
export interface InspirationState {
  inspirations?: Inspiration[];
  inspireRest?: [EntityId, Tick][];
  inspireSeq?: number;
  /** When the hall's last idea came. Absent: never, as in older saves. */
  inspireLast?: Tick;
  /** The day of the season its roll comes on; absent: rolled already, or no master as the season turned. */
  inspireDay?: number;
}

/** A line of an inspiration as a panel shows it. The fuel its bench burns is a line of its own (`match: 'fuel'`). */
export interface InspireNeedView {
  readonly match: string;
  readonly material?: string;
  readonly count: number;
  readonly have: number;
  readonly own?: true;
}

/** `dwarves.inspirations()`: one inspiration, as the offer and the list show it. */
export interface InspirationView {
  readonly id: number;
  readonly dwarfId: EntityId;
  readonly skill: string;
  readonly level: number;
  readonly state: 'offered' | 'held' | 'working';
  readonly design: ArtifactDesign;
  readonly parts: ArtifactParts;
  readonly needs: readonly InspireNeedView[];
  /** The workshop type it is made at, and whether one stands unsuspended. */
  readonly bench: string;
  readonly benchStands: boolean;
  /** The least and the best quality it can come out at; null for a type that has none. */
  readonly quality: readonly [Quality, Quality] | null;
  /** The least it will be worth. */
  readonly worth: number;
  /** Days left to answer, and how many days a yes holds it. */
  readonly answerDays: number;
  readonly holdFor: number;
  readonly deferred: boolean;
  /** Days left of the hold; undefined before a yes. */
  readonly holdDays?: number;
  /** 0 … 1000 of the work, once it has begun. */
  readonly progress?: number;
}

/** `dwarves.inspired()`: whose an idea is and where it stands. */
export interface InspirationMark { readonly id: number; readonly dwarfId: EntityId; readonly state: 'offered' | 'held' | 'working' }

/** What a held inspiration keeps from the orders that name no material (12 § Materials kept for orders). */
export interface InspireKept { readonly id: number; readonly filter: ItemFilter; readonly count: number }

interface BuildingRow { readonly id: string; readonly tags: readonly string[]; readonly magmaVariantOf?: string; readonly workTile?: number; readonly outputTile?: number }
interface Line { readonly filter: ItemFilter; readonly count: number; have: number }

/** The one type that is made in somebody's likeness. */
const LIKENESS_TYPE = 'statue';

export const INSPIRED_JOB = 'inspired_work';
/** The producer of the `inspired_work` job (`jobs.md`). */
const PRODUCER = 'dwarves';
const FUEL = 'fuel';
const HALF_FUEL = 'fuel_half';
/** A recipe's input with no order over it. */
const NO_ORDER: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };
/** Not the fortress's to count as lying in the hall. */
const NOT_LYING = ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;
/** The raw form of a material, by its class: what "the dwarf's own" asks two of. */
const RAW_FORM: Readonly<Record<string, string>> = { wood: 'log', metal: 'bar', stone: 'raw_stone', obsidian: 'raw_stone' };
/** The heart in place of one the hall lacks too much for, or that can come from nowhere. */
const ANY_GEM: InspireNeed = { match: 'cut_gem', count: 1, part: 'heart' };
/** The recipe's stuff, and its fuel, twice over. */
const TWICE = 2;
/** The experience of this many jobs of the recipe. */
const XP_JOBS = 10;

const daysLeft = (until: Tick, now: Tick): number => Math.max(0, Math.ceil((until - now) / TICKS_PER_DAY));

export class Inspirations {
  /** In the order they came. */
  readonly all: Inspiration[] = [];
  /** The dwarves resting, and until when. */
  readonly rest = new Map<EntityId, Tick>();
  private seq = 0;
  /** When the hall's last idea came, 0 for never. */
  private last: Tick = 0;
  /** The day of this season the roll comes on, 0 for none. */
  seasonDay = 0;
  private ctxRef: InitContext | null = null;

  init(ctx: InitContext): void {
    this.ctxRef = ctx;
    ctx.register.jobProducer(this.producer());
  }

  private get ctx(): InitContext {
    if (this.ctxRef === null) throw new Error('10 inspiration: used before init');
    return this.ctxRef;
  }

  private get registry(): Registry { return this.ctx.registry; }
  private get items(): ItemsReader { return this.ctx.readers.of<ItemsReader>('13'); }
  private get dwarves(): DwarvesReader { return this.ctx.readers.of<DwarvesReader>('10'); }
  private get now(): Tick { return this.ctx.world.calendar.tick; }

  // ---------- the season's roll ----------

  /** The dwarf's inspired skill: the highest of the making skills, the first on a tie. */
  private skillOf(id: EntityId): { skill: string; level: number } {
    let best = { skill: MAKING_SKILLS[0] as string, level: 0 };
    for (const skill of MAKING_SKILLS) {
      const level = this.dwarves.skill(id, skill);
      if (level > best.level) best = { skill, level };
    }
    return best;
  }

  /** § Inspiration, When: as the season turns, a hall with a master draws the day of the season its idea may come on. */
  season(ctx: TickContext): void {
    this.seasonDay = this.dwarves.adults().some((id) => mayHaveIdeas(this.skillOf(id).level, ctx.tick))
      ? ctx.world.rngFor(ARTIFACT_STREAMS.inspired).int(INSPIRE_FIRST_DAY, INSPIRE_LAST_DAY) : 0;
  }

  /** § Inspiration, When: on that day each master with a free place draws once; one that landed is inspired. */
  private roll(ctx: TickContext): void {
    if (!ctx.readers.has('13') || this.all.filter((i) => i.state === 'offered').length >= INSPIRE_UNANSWERED_MAX) return;
    const makers = this.dwarves.adults().map((id) => ({ id, ...this.skillOf(id) })).filter(({ id, level }) => mayHaveIdeas(level, ctx.tick) && (level >= INSPIRE_MASTER_LEVEL || this.last === 0 || ctx.tick - this.last >= INSPIRE_HALL_REST_DAYS * TICKS_PER_DAY) &&
      this.all.filter((i) => i.dwarfId === id).length < places(level) && (this.rest.get(id) ?? 0) <= ctx.tick);
    if (makers.length === 0) return;
    const rng = ctx.world.rngFor(ARTIFACT_STREAMS.inspired);
    const landed = makers.filter(({ level }) => rng.int(0, 999) < INSPIRE_BASE_PERMILLE + INSPIRE_LEVEL_PERMILLE * (level - INSPIRE_MIN_LEVEL));
    if (landed.length === 0) return;
    const maker = landed.length === 1 ? landed[0] as (typeof landed)[number] : rng.pick(landed);
    const idea = this.idea(maker.id, maker.skill, maker.level, rng);
    if (idea === null) return;
    this.offer(idea, ctx);
  }

  /** 28 § The maker: a guest's lesson moves a master who has a place free; on a stream of its own, so the season's roll is as it was. */
  moved(dwarfId: EntityId, ctx: TickContext): void {
    if (!ctx.readers.has('13') || !this.dwarves.adults().includes(dwarfId) || this.all.some((i) => i.state === 'offered')) return;
    const { skill, level } = this.skillOf(dwarfId);
    if (!mayHaveIdeas(level, ctx.tick) || this.all.filter((i) => i.dwarfId === dwarfId).length >= places(level) || (this.rest.get(dwarfId) ?? 0) > ctx.tick) return;
    const idea = this.idea(dwarfId, skill, level, RngStream.forStream(ctx.world.seed, `28.idea.${ctx.tick}`));
    if (idea !== null) this.offer(idea, ctx);
  }

  private offer(idea: Omit<Inspiration, 'id' | 'state' | 'answerBy'>, ctx: TickContext): void {
    this.seq += 1;
    const inspiration: Inspiration = { id: this.seq, ...idea, state: 'offered', answerBy: ctx.tick + INSPIRE_OFFER_DAYS * TICKS_PER_DAY };
    this.all.push(inspiration);
    this.last = ctx.tick;
    ctx.emit({ type: 'InspirationOffered', ...this.named(inspiration) });
  }

  /** What every event of an inspiration says of it. */
  private named(i: Inspiration): { inspirationId: number; dwarfId: EntityId; name: string; itemType: string; material: string } {
    return { inspirationId: i.id, dwarfId: i.dwarfId, name: i.design.name, itemType: i.design.type, material: i.design.material };
  }

  /** § Inspiration, The design and The needs; null when the hall lacks too much for any. */
  private idea(dwarfId: EntityId, skill: string, level: number, rng: RngStream): Omit<Inspiration, 'id' | 'state' | 'answerBy'> | null {
    const facts = artifactFacts(this.registry);
    const source = facts.source(`inspired_${skill}`);
    const budget = Math.min(INSPIRE_BUDGET_MAX, source.budget + Math.floor(over(level) / 2) + rng.int(0, source.roll ?? 0));
    const likes = this.likesOf(dwarfId);
    // What can come from nowhere is asked for by no line: the candidates that need it are left out before the draws.
    const reach = new Reach(this.registry, this.ctx.readers, (need) => this.lying(need));
    const short = (n: InspireNeed): boolean => this.lying(n) < n.count;
    const recipesFor = (t: string, m: string): RecipeRow[] => this.recipesOf(skill, t).filter((r) => this.recipeTakes(r, m) && this.stuff(r, m).every((n) => reach.comes(n)));
    const lessers = source.lesser ?? [];
    const candidates = [...new Set([...source.materials.filter((m) => m !== LESSER), ...lessers, ...likes.flatMap((l) => l.material ?? [])])];

    const fitting = source.types.filter((t) => facts.fits(t, 'inspired', budget) && candidates.some((m) => recipesFor(t, m).length > 0));
    const type = this.liked(facts.roomy(fitting, 'inspired', budget), likes, 'item', rng);
    if (type === null) return null;

    const takes = (m: string): boolean => recipesFor(type, m).length > 0;
    const lesser = lessers.filter(takes);
    const listed = source.materials.filter((m) => (m === LESSER ? lesser.length > 0 : takes(m)));
    const own = likes.flatMap((l) => (l.material !== undefined && !listed.includes(l.material) && takes(l.material) ? [l.material] : []));
    let material = this.liked(listed, likes, 'material', rng, own);
    if (material === LESSER) material = rng.pick(lesser);
    if (material === null) return null;

    const drawn = facts.design({ road: 'inspired', budget, type, material, ...(source.quirkPermille === undefined ? {} : { quirkPermille: source.quirkPermille }) }, rng,
      (name) => this.all.some((i) => i.design.name === name) || this.items.artifacts().some((a) => a.name === name));
    if (drawn === null) return null;
    // A channel's recipe names its gem: one on whose spell each of its traits does something.
    const gems = facts.channelGems(type, drawn.traits);
    const ways = (m: string): RecipeRow[] => {
      const all = recipesFor(type, m);
      const apt = all.filter((r) => gems.includes(this.gemOf(r) ?? ''));
      return apt.length > 0 ? apt : all;
    };
    const recipes = ways(material);
    let recipe = recipes.length === 1 ? recipes[0] as RecipeRow : rng.pick(recipes);

    const heart = facts.heartOf(drawn);
    let hearts: InspireNeed[] = heart === undefined ? [] : [{ match: heart.item, ...(heart.material === undefined ? {} : { material: heart.material }), count: heart.count, part: 'heart' }];
    if (hearts.some((n) => !reach.comes(n))) hearts = [ANY_GEM];
    const wishes = likes.flatMap((l): InspireNeed[] => {
      const raw = l.material === undefined ? undefined : this.rawForm(l.material);
      return raw === undefined ? [] : [{ match: raw, material: l.material as string, count: TWICE, part: 'own' }];
    });
    let owns: InspireNeed[] = likes.some((l) => l.material === material) ? [] : wishes.filter((n) => reach.comes(n)).slice(0, 1);
    const lines = (): InspireNeed[] => merged([...this.stuff(recipe, material as string), ...hearts, ...owns]);
    const tooMany = (): boolean => lines().filter(short).length > INSPIRE_MISSING_MAX;
    // At most one line the hall is short of: the dwarf's own is given up first, then the heart is any cut gem, then the material is one the hall holds enough of.
    if (tooMany() && owns.some(short)) owns = [];
    if (tooMany() && hearts.some(short)) hearts = [ANY_GEM];
    if (tooMany()) {
      const wayOf = (m: string): RecipeRow | undefined => { const all = ways(m); return all.includes(recipe) ? recipe : all[0]; };
      const held = [...new Set([...listed, ...lesser, ...own])].filter((m) => {
        const way = m === LESSER || !facts.mayBeOf(drawn, m) ? undefined : wayOf(m);
        return way !== undefined && this.stuff(way, m).every((n) => n.material !== m || !short(n));
      });
      if (held.length > 0) {
        material = held.length === 1 ? held[0] as string : rng.pick(held);
        recipe = wayOf(material) ?? recipe;
      }
    }
    if (tooMany() && hearts.some(short)) hearts = [];
    if (tooMany()) return null;
    const of = type === LIKENESS_TYPE ? this.likeness(rng) : undefined;
    return { dwarfId, skill, level, budget, recipe: recipe.id, design: { ...drawn, material, ...(of === undefined ? {} : { of }) }, needs: lines() };
  }

  /** § Inspiration, The design: whose likeness a statue is: one of the hall's remembered dead, or nobody's while it has none. */
  private likeness(rng: RngStream): string | undefined {
    const names = this.ctx.readers.has('14') ? this.ctx.readers.of<BuildingsReader>('14').remembered().map((r) => r.name) : [];
    return names.length === 0 ? undefined : rng.pick(names);
  }

  /** One of the candidates: one the dwarf likes at `INSPIRE_LIKE_PERMILLE` (`beside`: liked ones the list leaves out), else one draw; null of none. */
  private liked(candidates: readonly string[], likes: readonly LikeDef[], of: 'item' | 'material', rng: RngStream, beside: readonly string[] = []): string | null {
    const wanted = likes.map((l) => l[of]).filter((id): id is string => id !== undefined && (candidates.includes(id) || beside.includes(id)));
    if (wanted.length > 0 && rng.chance(INSPIRE_LIKE_PERMILLE)) return wanted.length === 1 ? wanted[0] as string : rng.pick(wanted);
    return candidates.length === 0 ? null : rng.pick(candidates);
  }

  private likesOf(id: EntityId): LikeDef[] {
    if (!this.registry.hasTable('likes')) return [];
    const table = this.registry.table<LikeDef>('likes');
    return (this.ctx.world.entities.get(id, C.Personality)?.likes ?? []).map((k) => table.byIndex(k)).filter((r): r is LikeDef => r !== undefined);
  }

  private rawForm(material: string): string | undefined {
    const row = this.registry.table<{ id: string; class: string }>('materials');
    return row.has(material) ? RAW_FORM[row.byId(material)?.class ?? ''] : undefined;
  }

  // ---------- recipes and needs ----------

  private recipesOf(skill: string, type: string): RecipeRow[] {
    return this.registry.table<RecipeRow>('recipes').where(`inspired:${skill}:${type}`, (r) => r.skill === skill && r.outputs[0]?.item === type).slice();
  }

  private recipeRow(id: string): RecipeRow | undefined {
    return this.registry.table<RecipeRow>('recipes').byId(id);
  }

  /** The input a recipe's product takes its material from. */
  private sourceInput(r: RecipeRow): RecipeRow['inputs'][number] | undefined {
    const rule = r.outputs[0]?.material;
    return rule !== undefined && 'from' in rule ? r.inputs[rule.index] : undefined;
  }

  /** The gem a channel's recipe sets in it; undefined for any other recipe. */
  private gemOf(r: RecipeRow): string | undefined {
    const rule = r.outputs[0]?.stone;
    const input = rule === undefined ? undefined : r.inputs[rule.index];
    return input === undefined ? undefined : input.material ?? input.match;
  }

  /** Whether the recipe can make its product of the material: its source input takes it, by name, by its list, or by the class its item is of. */
  private recipeTakes(r: RecipeRow, material: string): boolean {
    const input = this.sourceInput(r);
    if (input === undefined || !artifactFacts(this.registry).takesMaterial(r.outputs[0]?.item ?? '', material)) return false;
    if (input.materials !== undefined) return input.materials.includes(material);
    if (input.material !== undefined && input.material !== 'any') return input.material === material;
    // An input that names no material takes what its items are made of: bones no obsidian, a log no metal.
    return this.partsOf(input.match, material).length > 0;
  }

  /** The alternatives of a match that are made of the material, by its class: of "shell, bones or horn" shell alone for chitin. */
  private partsOf(match: string, material: string): string[] {
    const cls = this.registry.table<{ id: string; class: string }>('materials').byId(material)?.class ?? '';
    return match.split('|').filter((item) => (item === 'log' ? cls === 'wood' : item === 'bar' ? cls === 'metal' : item === 'raw_stone' ? cls === 'stone' : item.startsWith(cls)));
  }

  /** The recipe's inputs twice over, its source input in the design's material and, of several alternatives, only those made of it. */
  private stuff(r: RecipeRow, material: string): InspireNeed[] {
    const source = this.sourceInput(r);
    return r.inputs.map((input): InspireNeed => {
      const named = input === source ? material : input.material === 'any' ? undefined : input.material;
      const parts = input === source && input.match.includes('|') ? this.partsOf(input.match, material) : [];
      return { match: parts.length === 0 ? input.match : parts.join('|'), ...(named === undefined ? {} : { material: named }), count: input.count * TWICE, part: 'stuff' };
    });
  }

  private filterOf(need: Pick<InspireNeed, 'match' | 'material' | 'count'>): ItemFilter {
    const { match, material, count } = need;
    return { ...recipeInputFilter(this.registry, { match, count, ...(material === undefined ? {} : { material }) }, NO_ORDER), noArt: true };
  }

  /** The item types a filter takes, by type, alternatives or tag. */
  private typesOf(filter: ItemFilter): readonly number[] {
    if (filter.type !== undefined) return [filter.type];
    if (filter.types !== undefined) return filter.types;
    if (filter.tag === undefined) return [];
    const { tag } = filter;
    const table = this.registry.table<{ id: string; tags?: readonly string[] }>('items');
    return table.where(`tag:${tag}`, (row) => row.tags?.includes(tag) === true).map((row) => table.index(row.id));
  }

  /** Units of a line lying in the hall: in stock, or held there for the moment (forbidden, reserved, at the depot). */
  private lying(need: Pick<InspireNeed, 'match' | 'material' | 'count'>): number {
    const filter = this.filterOf(need);
    const types = this.typesOf(filter);
    const answers = (it: Item): boolean => types.includes(it.type) && it.art === undefined && it.carriedBy === 0 && (it.flags & NOT_LYING) === 0 &&
      (filter.materialId === undefined || it.material === filter.materialId);
    let units = 0;
    for (const id of this.items.ofTypes(types)) {
      const it = this.items.get(id);
      if (it !== undefined && answers(it)) units += it.count;
    }
    return units;
  }

  /**
   * The lines of an inspiration with what of each is to be had, those that name most first, so that
   * the two logs of oak are not counted among the two of any wood. The fuel, unless `powered`, comes
   * last: bars of it, or half fuels two for one.
   */
  private lines(i: Inspiration, powered: boolean): Line[] {
    const lines: Line[] = i.needs.map((n) => ({ filter: this.filterOf(n), count: n.count, have: 0 }));
    const vague = (l: Line): number => this.typesOf(l.filter).length * 2 + (l.filter.materialId === undefined ? 1 : 0);
    lines.sort((a, b) => vague(a) - vague(b));
    if (!powered && this.recipeRow(i.recipe)?.fuel === true) lines.push({ filter: { tag: FUEL }, count: TWICE, have: 0 });
    lines.forEach((line, k) => { line.have = this.had(line, lines.slice(0, k)); });
    const fuel = lines[lines.length - 1];
    if (fuel?.filter.tag === FUEL && fuel.have < fuel.count) {
      const half: Line = { filter: { tag: HALF_FUEL }, count: TWICE * HALF_FUELS_PER_JOB, have: 0 };
      half.have = this.had(half, lines.slice(0, -1));
      if (half.have >= half.count) lines[lines.length - 1] = half;
    }
    return lines;
  }

  private had(line: Line, before: readonly Line[]): number {
    const types = this.typesOf(line.filter);
    const taken = before.reduce((sum, b) => {
      const same = line.filter.materialId === undefined || b.filter.materialId === undefined || b.filter.materialId === line.filter.materialId;
      return same && this.typesOf(b.filter).some((t) => types.includes(t)) ? sum + Math.min(b.have, b.count) : sum;
    }, 0);
    return Math.max(0, this.items.countAvailable(line.filter) - taken);
  }

  // ---------- the answer ----------

  /** `AnswerInspiration { inspirationId, answer }`. */
  answer(cmd: Command, ctx: TickContext): CommandResult {
    const { answer } = cmd;
    if (answer !== 'yes' && answer !== 'later' && answer !== 'no') return reject('bad_setting');
    const i = this.all.find((x) => x.id === cmd['inspirationId']);
    if (i === undefined) return reject('no_inspiration');
    if (answer !== 'no' && i.state !== 'offered') return reject('already_held');
    if (answer === 'later') {
      if (i.deferred === true) return reject('already_deferred');
      i.deferred = true;
      i.answerBy = ctx.tick + INSPIRE_OFFER_DAYS * TICKS_PER_DAY;
    } else if (answer === 'yes') {
      i.state = 'held';
      i.holdUntil = ctx.tick + holdDays(i) * TICKS_PER_DAY;
    } else {
      this.forget(i, 'inspiration_refused');
      this.sleepOn(i.dwarfId, INSPIRE_REST_SHORT_DAYS, ctx.tick);
    }
    ctx.emit({ type: 'InspirationAnswered', ...this.named(i), answer });
    return OK;
  }

  /** It is gone, and its job with it. */
  private forget(i: Inspiration, reason: string): void {
    this.all.splice(this.all.indexOf(i), 1);
    const job = this.jobOf(i);
    if (job !== undefined) this.ctx.world.services.jobs.cancel(job.id, reason);
  }

  private sleepOn(dwarfId: EntityId, days: number, now: Tick): void {
    this.rest.set(dwarfId, Math.max(this.rest.get(dwarfId) ?? 0, now + days * TICKS_PER_DAY));
  }

  private lapse(i: Inspiration, why: 'unanswered' | 'unmade' | 'maker_gone', ctx: TickContext): void {
    this.forget(i, 'inspiration_lapsed');
    if (why !== 'maker_gone') this.sleepOn(i.dwarfId, INSPIRE_REST_SHORT_DAYS, ctx.tick);
    ctx.emit({ type: 'InspirationLapsed', ...this.named(i), why });
  }

  /** The maker has died: every idea of that dwarf goes with it. */
  gone(dwarfId: EntityId, ctx: TickContext): void {
    for (const i of this.all.filter((x) => x.dwarfId === dwarfId)) this.lapse(i, 'maker_gone', ctx);
    this.rest.delete(dwarfId);
  }

  // ---------- the days ----------

  /** Each `DayPassed`: the clocks, the work that can begin, then the season's roll on its day. */
  day(ctx: TickContext, dayOfSeason: number): void {
    this.clocks(ctx);
    if (this.seasonDay === 0 || dayOfSeason < this.seasonDay) return;
    this.seasonDay = 0;
    this.roll(ctx);
  }

  private clocks(ctx: TickContext): void {
    for (const [id, until] of [...this.rest]) if (until <= ctx.tick) this.rest.delete(id);
    if (this.all.length === 0) return;
    // One who is away with a raid, or held far off (27), is still the maker.
    const away = new Set(this.dwarves.away());
    const living = new Set([...this.dwarves.list(), ...away]);
    for (const i of this.all.slice()) {
      if (!living.has(i.dwarfId)) { this.gone(i.dwarfId, ctx); continue; }
      if (i.state === 'offered') {
        if (ctx.tick >= i.answerBy) this.lapse(i, 'unanswered', ctx);
        else if (daysLeft(i.answerBy, ctx.tick) === INSPIRE_WAIT_ANSWER_DAYS) this.waiting(i, INSPIRE_WAIT_ANSWER_DAYS, ctx);
        continue;
      }
      const job = this.jobOf(i);
      // Work begun is finished, however long it takes; nothing else outlasts the hold.
      if ((job?.progress ?? 0) > 0) { this.dropHopeless(job as Job); continue; }
      const until = i.holdUntil ?? ctx.tick;
      if (ctx.tick >= until) this.lapse(i, 'unmade', ctx);
      else {
        // Nor does a bench wait for a maker who is off the map.
        if (job !== undefined && away.has(i.dwarfId)) ctx.jobs.cancel(job.id, 'worker_gone');
        else if (job !== undefined) this.dropHopeless(job);
        if (daysLeft(until, ctx.tick) === INSPIRE_WAIT_HOLD_DAYS && this.jobOf(i) === undefined) this.waiting(i, INSPIRE_WAIT_HOLD_DAYS, ctx);
      }
    }
    const held = this.all.filter((i) => i.state === 'held').sort((a, b) => (a.holdUntil ?? 0) - (b.holdUntil ?? 0) || a.id - b.id);
    for (const i of held) if (!this.all.some((o) => o.dwarfId === i.dwarfId && o.state === 'working')) this.begin(i, ctx);
  }

  private waiting(i: Inspiration, days: number, ctx: TickContext): void {
    const missing = this.view(i).needs.filter((n) => n.have < n.count).map(({ match, material, count, have }) => ({ match, ...(material === undefined ? {} : { material }), count: count - have }));
    ctx.emit({ type: 'InspirationWaiting', ...this.named(i), daysLeft: days, state: i.state, missing });
  }

  /** A job blocked for an input the hall can no longer give is let go; the idea is held again. */
  private dropHopeless(job: Job): void {
    if (job.state !== 'blocked' || job.blockedReason !== 'missing_input') return;
    const short = job.inputs.some((input) => this.items.countAvailable(input.filter) + this.unitsIn(input.reserved, input.delivered) < input.count);
    if (short) this.ctx.world.services.jobs.cancel(job.id, 'missing_input');
  }

  private unitsIn(...lists: readonly (readonly EntityId[])[]): number {
    let units = 0;
    for (const id of new Set(lists.flat())) units += this.items.get(id)?.count ?? 0;
    return units;
  }

  // ---------- the work ----------

  private jobOf(i: Inspiration): Job | undefined {
    if (i.state !== 'working') return undefined;
    return this.ctx.readers.of<{ byKey(key: string): Job | undefined }>('11').byKey(jobKey(i.id));
  }

  /** Built, unsuspended and, for a magma variant, powered. */
  private benchReady(id: EntityId): boolean {
    const { entities } = this.ctx.world;
    const b = entities.get(id, C.Building);
    const ws = entities.get(id, C.Workshop);
    return b !== undefined && ws !== undefined && b.state === 'built' && !ws.suspended && (this.rowOf(b).magmaVariantOf === undefined || this.powered(id));
  }

  private powered(id: EntityId): boolean {
    return this.ctx.readers.has('12') && this.ctx.readers.of<WorkshopsReader>('12').isMagmaPowered(id);
  }

  private rowOf(b: Building): BuildingRow {
    return this.registry.table<BuildingRow>('buildings').byIndex(b.type) as BuildingRow;
  }

  /** The benches of the type that stand ready, those with no job in hand first. */
  private benches(type: string): EntityId[] {
    const { entities } = this.ctx.world;
    const ready = entities.with(C.Workshop).filter((id) => {
      const b = entities.get(id, C.Building);
      if (b === undefined) return false;
      const row = this.rowOf(b);
      return (row.magmaVariantOf ?? row.id) === type && this.benchReady(id);
    });
    const busy = (id: EntityId): number => ((entities.get(id, C.Workshop)?.currentJobId ?? 0) === 0 ? 0 : 1);
    return ready.sort((a, b) => busy(a) - busy(b) || a - b);
  }

  /** § Inspiration, The work begins: every line can be met from stock within reach of a bench the maker can reach. */
  private begin(i: Inspiration, ctx: TickContext): void {
    const recipe = this.recipeRow(i.recipe);
    const at = ctx.world.services.movement?.tileOf(i.dwarfId) ?? -1;
    if (recipe === undefined || at < 0) return;
    for (const bench of this.benches(recipe.workshop)) {
      if (this.all.some((o) => o.jobBench === bench)) continue;
      const b = ctx.world.entities.get(bench, C.Building) as Building;
      const tile = this.tileOf(b, 'workTile', 4);
      if (!ctx.readers.pathing.reachable(at, tile, 'walker')) continue;
      const lines = this.lines(i, this.powered(bench));
      if (lines.some((l) => l.have < l.count)) continue;
      if (lines.some((l) => this.unitsIn(this.items.findItems(l.filter, l.count, tile, 'walker', { reservable: true })) < l.count)) continue;
      ctx.jobs.create(jobKey(i.id), {
        type: INSPIRED_JOB, target: { kind: 'building', ref: bench }, workTile: tile, priority: INSPIRE_PRIORITY,
        inputs: lines.map(({ filter, count }) => ({ filter, count })),
        // No skill among the data: the work takes as long whoever is the master.
        data: { assignedWorker: i.dwarfId, inspirationId: i.id, inputUnits: true, anchorTile: tile },
      });
      i.state = 'working';
      i.jobBench = bench;
      ctx.emit({ type: 'InspirationReady', ...this.named(i), benchId: bench, bench: recipe.workshop });
      return;
    }
  }

  private tileOf(b: Building, which: 'workTile' | 'outputTile', other: number): TileIndex {
    return b.footprint[this.rowOf(b)[which] ?? other] ?? b.origin;
  }

  private producer(): JobProducer {
    const working = (raw: unknown): Inspiration | undefined => this.all.find((i) => i.id === (raw as Job).data['inspirationId']);
    return {
      id: PRODUCER,
      produce: (_ctx, raw) => {
        for (const i of this.all) {
          if (i.state !== 'working') continue;
          // The bench taken apart, suspended or cold: the job goes, its goods lie where they are, and the idea is held again.
          if (!(raw as JobSink).exists(jobKey(i.id))) this.holdAgain(i);
          else if (!this.benchReady(i.jobBench ?? 0)) (raw as JobSink).cancelKey(jobKey(i.id), 'building_removed');
        }
      },
      workCentiTicks: () => INSPIRE_WORK_TICKS * 100,
      onComplete: (raw, ctx) => {
        const i = working(raw);
        if (i !== undefined) this.made(i, raw as Job, ctx);
      },
      onJobEvent: (event: GameEvent) => {
        if (event.type !== 'JobCancelled') return;
        const i = this.all.find((x) => x.state === 'working' && !this.ctx.world.services.jobs.exists(jobKey(x.id)));
        if (i !== undefined) this.holdAgain(i);
      },
    };
  }

  private holdAgain(i: Inspiration): void {
    i.state = 'held';
    delete i.jobBench;
  }

  /** § Inspiration, The work, its last tick: the goods are consumed and the artifact is laid. */
  private made(i: Inspiration, job: Job, ctx: TickContext): void {
    const recipe = this.recipeRow(i.recipe);
    const b = ctx.world.entities.get(job.target.ref, C.Building);
    const api = ctx.world.services.items;
    if (recipe === undefined || b === undefined || api?.layArtifact === undefined || job.inputs.some((input) => this.unitsIn(input.delivered) < input.count)) {
      this.holdAgain(i);
      return;
    }
    const spent = this.consume(job, b, ctx);
    const rng = ctx.world.rngFor(ARTIFACT_STREAMS.inspired);
    const level = this.dwarves.skill(i.dwarfId, i.skill);
    const quality = qualityForRoll(level, rng.int(0, 40) + INSPIRE_QUALITY_BONUS);
    const gem = this.gemOf(recipe);
    this.all.splice(this.all.indexOf(i), 1);
    const itemId = api.layArtifact(i.design, this.quality(i, level) === null ? 1 : quality, this.tileOf(b, 'outputTile', 7), {
      road: 'inspired', how: 'made', crafterId: i.dwarfId, floor: Math.floor((spent * INSPIRE_FLOOR_PERCENT) / 100),
      from: ctx.world.entities.get(i.dwarfId, C.Creature)?.name ?? '', ...(gem === undefined ? {} : { stone: gem }),
    });
    ctx.emit({ type: 'ArtifactMade', itemId, name: i.design.name, makerId: i.dwarfId, quality: this.items.get(itemId)?.quality ?? quality, inspirationId: i.id, recipeId: i.recipe });
    const wits = ctx.world.entities.get(i.dwarfId, C.Attributes)?.wit ?? 0;
    grantXp(ctx.world.entities, this.registry, i.dwarfId, i.skill, jobXp(recipe.xp, wits) * XP_JOBS, (e) => ctx.emit(e));
    this.sleepOn(i.dwarfId, INSPIRE_REST_DAYS, ctx.tick);
  }

  /** The delivered goods are used up; what they were worth, in marks. The Hollow hears deepsilver worked with rune (25 § Deepsilver), and dung and peat smoke (05 § Smoke). */
  private consume(job: Job, b: Building, ctx: TickContext): number {
    const items = this.registry.table<{ id: string; tags?: readonly string[] }>('items');
    const metals = this.registry.table<{ id: string; runePressure?: number }>('metals');
    const runeWork = this.rowOf(b).tags.includes('rune_work');
    let worth = 0;
    let smoky = false;
    for (const input of job.inputs) {
      let left = input.count;
      let pressure = 0;
      for (const id of input.delivered) {
        const it = this.items.get(id);
        const take = Math.min(left, it?.count ?? 0);
        if (it === undefined || take <= 0) continue;
        worth += (this.items.value(id) * take) / it.count;
        smoky ||= input.filter.tag !== undefined && items.byIndex(it.type)?.tags?.includes('smoky') === true;
        const metal = this.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '';
        if (runeWork && metals.has(metal)) pressure += take * (metals.byId(metal)?.runePressure ?? 0);
        ctx.world.services.items?.consume(id, take);
        left -= take;
      }
      if (pressure > 0) ctx.emit({ type: 'DeepsilverWorked', amount: pressure, tile: b.origin });
    }
    if (smoky) ctx.emit({ type: 'SmokyFuelBurned', workshopId: job.target.ref, tile: b.footprint[4] ?? b.origin });
    return worth;
  }

  // ---------- what others read ----------

  /** The `inspired_work` job made for a bench, or 0: 12 gives it the bench when the job in hand is done. */
  jobAt(benchId: EntityId): number {
    const i = this.all.find((x) => x.jobBench === benchId);
    return i === undefined ? 0 : this.jobOf(i)?.id ?? 0;
  }

  /** What the held ideas keep: a line's units, less those its job has reserved or holds. */
  kept(): InspireKept[] {
    const out: InspireKept[] = [];
    for (const i of this.all) {
      if (i.state === 'offered') continue;
      const job = this.jobOf(i);
      const lines = job === undefined ? i.needs.map((n) => ({ filter: this.filterOf(n), count: n.count }))
        : job.inputs.map((input) => ({ filter: input.filter, count: input.count - this.unitsIn(input.reserved, input.delivered) }));
      for (const { filter, count } of lines) if (count > 0 && filter.tag === undefined) out.push({ id: i.id, filter, count });
    }
    return out;
  }

  /** The least and the best quality at a level, or null for a type with none. */
  private quality(i: Inspiration, level: number): readonly [Quality, Quality] | null {
    if (this.items.def(i.design.type)?.quality !== true) return null;
    return [qualityForRoll(level, INSPIRE_QUALITY_BONUS), qualityForRoll(level, INSPIRE_QUALITY_BONUS + 40)];
  }

  view(i: Inspiration): InspirationView {
    const recipe = this.recipeRow(i.recipe);
    const facts = artifactFacts(this.registry);
    const parts = facts.parts(facts.artOf(i.design, 'inspired', 0));
    const bench = recipe?.workshop ?? '';
    const benches = this.benches(bench);
    const job = this.jobOf(i);
    const lines = this.lines(i, benches.some((id) => this.powered(id)));
    const keyOf = (filter: ItemFilter): string => JSON.stringify(filter);
    const needs = i.needs.map((n): InspireNeedView => ({
      match: n.match, ...(n.material === undefined ? {} : { material: n.material }), count: n.count,
      have: job !== undefined ? n.count : lines.find((l) => keyOf(l.filter) === keyOf(this.filterOf(n)))?.have ?? 0, ...(n.part === 'own' ? { own: true as const } : {}),
    }));
    const fuel = lines.find((l) => l.filter.tag === FUEL || l.filter.tag === HALF_FUEL);
    if (fuel !== undefined) {
      needs.push({ match: FUEL, count: TWICE, have: job !== undefined ? TWICE : fuel.filter.tag === HALF_FUEL ? Math.floor(fuel.have / HALF_FUELS_PER_JOB) : fuel.have });
    }
    const quality = this.quality(i, this.dwarves.skill(i.dwarfId, i.skill));
    return {
      id: i.id, dwarfId: i.dwarfId, skill: i.skill, level: i.level, state: i.state, design: i.design, parts, needs, bench, benchStands: benches.length > 0, quality,
      worth: this.worth(i, parts.traitPoints, quality), answerDays: daysLeft(i.answerBy, this.now), holdFor: holdDays(i), deferred: i.deferred === true,
      ...(i.holdUntil === undefined ? {} : { holdDays: daysLeft(i.holdUntil, this.now) }), ...(job === undefined ? {} : { progress: job.progress }),
    };
  }

  /** The least it will be worth: at its least quality, and never under its goods'. */
  private worth(i: Inspiration, traitPoints: number, quality: readonly [Quality, Quality] | null): number {
    const materials = this.registry.table<{ id: string; value: number }>('materials');
    const priced = (material: string | undefined, type: string): number => {
      const mult = this.items.def(type)?.mult ?? 0;
      return material !== undefined && materials.has(material) ? ((materials.byId(material)?.value ?? 0) * mult) / 1000 : 0;
    };
    // A line of any kind of a thing is priced as the thing named for its material, or not at all: the sum is a least.
    const goods = i.needs.reduce((sum, n) => sum + n.count * priced(n.material ?? n.match, n.match.split('|')[0] ?? ''), 0);
    const def = this.items.def(i.design.type);
    return artifactValue(materials.byId(i.design.material)?.value ?? 0, def?.mult ?? 0, quality?.[0] ?? 1, quality !== null, traitPoints, Math.floor((goods * INSPIRE_FLOOR_PERCENT) / 100));
  }

  /** Who has an idea and where it stands, with nothing worked out: read by the map every frame. */
  marks(): InspirationMark[] {
    return this.all.map(({ id, dwarfId, state }) => ({ id, dwarfId, state }));
  }

  views(): InspirationView[] {
    return this.all.map((i) => this.view(i));
  }

  /** The masters who rest, and for how many days, soonest first. */
  resting(): { dwarfId: EntityId; days: number }[] {
    return [...this.rest].map(([dwarfId, until]) => ({ dwarfId, days: daysLeft(until, this.now) })).filter((r) => r.days > 0).sort((a, b) => a.days - b.days || a.dwarfId - b.dwarfId);
  }

  serialize(): InspirationState {
    return {
      ...(this.all.length === 0 ? {} : { inspirations: this.all.map((i) => structuredClone(i)) }),
      ...(this.rest.size === 0 ? {} : { inspireRest: [...this.rest].sort((a, b) => a[0] - b[0]) }),
      ...(this.seq === 0 ? {} : { inspireSeq: this.seq }),
      ...(this.last === 0 ? {} : { inspireLast: this.last }),
      ...(this.seasonDay === 0 ? {} : { inspireDay: this.seasonDay }),
    };
  }

  restore(state: InspirationState): void {
    this.all.splice(0, this.all.length, ...(state.inspirations ?? []).map((i) => structuredClone(i)));
    this.rest.clear();
    for (const [id, until] of state.inspireRest ?? []) this.rest.set(id, until);
    this.seq = state.inspireSeq ?? 0;
    this.last = state.inspireLast ?? 0;
    this.seasonDay = state.inspireDay ?? 0;
  }
}

/** The levels over `INSPIRE_MASTER_LEVEL`, from which an idea grows. */
const over = (level: number): number => Math.max(0, level - INSPIRE_MASTER_LEVEL);

/** § Inspiration, Who: a master at any time, one of `INSPIRE_MIN_LEVEL` from `INSPIRE_FROM_YEAR` on. */
function mayHaveIdeas(level: number, tick: Tick): boolean {
  return level >= INSPIRE_MASTER_LEVEL || (level >= INSPIRE_MIN_LEVEL && yearOf(tick) >= INSPIRE_FROM_YEAR);
}

/** How many inspirations a dwarf of the level may have at once: 1 from `INSPIRE_MIN_LEVEL`, 2 from 16, 3 at 20. */
export function places(level: number): number {
  return level < INSPIRE_MIN_LEVEL ? 0 : 1 + Math.floor(over(level) / 4);
}

const holdDays = (i: Pick<Inspiration, 'level' | 'budget'>): number =>
  INSPIRE_HOLD_DAYS + INSPIRE_HOLD_PER_LEVEL * over(i.level) + INSPIRE_HOLD_PER_BUDGET * i.budget;

const jobKey = (id: number): string => `inspire:${id}`;

/** Lines that ask for the same thing are one line of their sum. */
function merged(needs: readonly InspireNeed[]): InspireNeed[] {
  const out: InspireNeed[] = [];
  for (const n of needs) {
    const at = out.findIndex((o) => o.match === n.match && o.material === n.material);
    const same = out[at];
    if (same === undefined) out.push(n);
    else out[at] = { ...same, count: same.count + n.count };
  }
  return out;
}
