/** `12` § Studies: what a fortress knows, and the studies that make the rest known. */
import { C } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { EntityStore } from '@core/entities';
import type { RecipeRow } from './operate';
import { CRAFT_KNOWN_LEVEL, STUDY_POINTS_BASE, STUDY_POINTS_PER_LEVEL, STUDY_TRIAL_TICKS, STUDY_TRIAL_XP } from './constants';

/** A row of `studies` (`workshops-and-recipes.md` § Studies). */
export interface StudyRow {
  readonly id: string;
  readonly name: string;
  /** The workshop type the study is done at (its magma variant too). */
  readonly at: string;
  /** The crafts the study uses; the worker's highest of them counts. */
  readonly skill: readonly string[];
  readonly size: number;
  /** What one trial uses up, as a recipe's inputs. */
  readonly trial: RecipeRow['inputs'];
  readonly after?: string;
  /** A workshop study: the workshop type it opens. */
  readonly workshop?: string;
  /** A workshop study: the crafts that bring the workshop at `CRAFT_KNOWN_LEVEL`. */
  readonly broughtBy?: readonly string[];
  /** A recipe study: the recipes it opens. */
  readonly recipes?: readonly string[];
}

/** `schemas/system-state.md` WorkshopsState `studies`: absent, the fortress knows everything. */
export interface StudiesStateV1 {
  /** Workshop types studied or brought, sorted. */
  knownWorkshops: string[];
  /** Study ids done, sorted. */
  done: string[];
  /** Study id and points, sorted by id; done studies left out. */
  points: [string, number][];
}

/** A study's trial recipe id: the study's id after this prefix. */
export const TRIAL_PREFIX = 'study:';

/** What a fortress knows and how far its studies are (12 § Studies). */
export class Studies {
  /** Null: the fortress knows everything (a fortress with no study state). */
  private known: Set<string> | null = null;
  private readonly done = new Set<string>();
  private readonly points = new Map<string, number>();
  readonly rows: readonly StudyRow[];
  private readonly byId = new Map<string, StudyRow>();
  private readonly ofWorkshop = new Map<string, StudyRow>();
  private readonly ofRecipe = new Map<string, StudyRow>();

  constructor(private readonly registry: Registry) {
    const table = registry.hasTable('studies') ? registry.table<StudyRow>('studies') : null;
    this.rows = table === null ? [] : table.ids().map((id) => table.byId(id) as StudyRow).sort((a, b) => table.index(a.id) - table.index(b.id));
    for (const row of this.rows) {
      this.byId.set(row.id, row);
      if (row.workshop !== undefined) this.ofWorkshop.set(row.workshop, row);
      for (const recipe of row.recipes ?? []) this.ofRecipe.set(recipe, row);
    }
  }

  /** The fortress has a study state: it does not know everything. */
  get on(): boolean { return this.known !== null; }

  /** The empty study state of a new fortress (12 § Studies, Which fortresses study); no change when it has one. */
  begin(): void {
    if (this.known === null) this.known = new Set();
  }

  row(id: string): StudyRow | undefined { return this.byId.get(id); }

  /** The study row's number, the negative of which a study order holds as its `recipe`. */
  number(id: string): number { return this.registry.table('studies').index(id); }

  /** The study of a trial recipe, or of an order's negative recipe number. */
  ofNumber(n: number): StudyRow | undefined {
    if (n >= 0 || !this.registry.hasTable('studies')) return undefined;
    const id = this.registry.table('studies').idOf(-n);
    return id === undefined ? undefined : this.byId.get(id);
  }

  /** The workshop type a study opens, or that a recipe study's workshop is. */
  studyOfWorkshop(type: string): StudyRow | undefined { return this.ofWorkshop.get(this.base(type)); }
  studyOfRecipe(recipeId: string): StudyRow | undefined { return this.ofRecipe.get(recipeId); }

  private base(type: string): string {
    const buildings = this.registry.table<{ id: string; magmaVariantOf?: string }>('buildings');
    return buildings.byId(type)?.magmaVariantOf ?? type;
  }

  /** A workshop type the fortress may place: one no study opens, a known one, or any when it knows everything. */
  knowsWorkshop(type: string): boolean {
    if (this.known === null) return true;
    const base = this.base(type);
    return !this.ofWorkshop.has(base) || this.known.has(base);
  }

  /** A recipe the fortress may order: one no study opens, one whose study is done, or any when it knows everything. */
  knowsRecipe(recipeId: string): boolean {
    if (this.known === null) return true;
    const study = this.ofRecipe.get(recipeId);
    return study === undefined || this.done.has(study.id);
  }

  /** The study is done, or its workshop known some other way; every study is, when the fortress knows everything. */
  isDone(id: string): boolean {
    if (this.known === null) return true;
    const row = this.byId.get(id);
    return this.done.has(id) || (row?.workshop !== undefined && this.known.has(row.workshop));
  }

  pointsOf(id: string): number { return this.points.get(id) ?? 0; }

  /** The worker's best of the study's skills: its id and level (the first named on a tie). */
  bestSkill(row: StudyRow, entities: EntityStore, dwarf: EntityId): { skill: string; level: number } {
    const levels = entities.get(dwarf, C.Skills)?.level;
    const table = this.registry.table('skills');
    let best = { skill: row.skill[0] as string, level: -1 };
    for (const skill of row.skill) {
      const level = levels?.[table.index(skill)] ?? 0;
      if (level > best.level) best = { skill, level };
    }
    return { skill: best.skill, level: Math.max(0, best.level) };
  }

  /** The points one trial adds by a worker at `level` in the study's skill (12 § Studies, Trials). */
  static pointsFor(level: number): number { return STUDY_POINTS_BASE + STUDY_POINTS_PER_LEVEL * level; }

  /** Adds a trial's points; the study's points after them (the caller completes it at its size). */
  addPoints(id: string, added: number): number {
    const points = this.pointsOf(id) + added;
    this.points.set(id, points);
    return points;
  }

  /** The study is done: what it opens is known for good. */
  complete(id: string): void {
    if (this.known === null) return;
    const row = this.byId.get(id);
    this.done.add(id);
    this.points.delete(id);
    if (row?.workshop !== undefined) this.known.add(row.workshop);
  }

  /**
   * 12 § Studies, Brought: the workshop studies whose workshop this dwarf's skills bring and that are
   * not known yet, in table order, each with the skill that brings it (the first named that reaches).
   */
  brings(entities: EntityStore, dwarf: EntityId): { row: StudyRow; skill: string }[] {
    if (this.known === null) return [];
    const levels = entities.get(dwarf, C.Skills)?.level;
    if (levels === undefined) return [];
    const table = this.registry.table('skills');
    const out: { row: StudyRow; skill: string }[] = [];
    for (const row of this.rows) {
      if (row.workshop === undefined || this.known.has(row.workshop)) continue;
      const skill = row.broughtBy?.find((k) => (levels[table.index(k)] ?? 0) >= CRAFT_KNOWN_LEVEL);
      if (skill !== undefined) out.push({ row, skill });
    }
    return out;
  }

  /** The workshop types a skill brings at a level, from the content alone (12 § Interfaces `bringsOf`). */
  bringsOf(skill: string, level: number): string[] {
    return bringsOfRows(this.rows, skill, level);
  }

  /** The trial recipe of a study: its trial as inputs, no outputs, never listed among its workshop's recipes. */
  trialRecipe(row: StudyRow): RecipeRow {
    return { id: `${TRIAL_PREFIX}${row.id}`, name: row.name, workshop: row.at, skill: row.skill[0] as string, inputs: row.trial,
      outputs: [], baseTicks: STUDY_TRIAL_TICKS, fuel: false, quality: false, xp: STUDY_TRIAL_XP, study: row.id };
  }

  serialize(): StudiesStateV1 | undefined {
    if (this.known === null) return undefined;
    return {
      knownWorkshops: Array.from(this.known).sort(),
      done: Array.from(this.done).sort(),
      points: Array.from(this.points.entries()).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
    };
  }

  load(state: StudiesStateV1 | undefined): void {
    this.done.clear();
    this.points.clear();
    if (state === undefined) {
      this.known = null;
      return;
    }
    this.known = new Set(state.knownWorkshops);
    for (const id of state.done) this.done.add(id);
    for (const [id, points] of state.points) this.points.set(id, points);
  }
}

/** The study rows of the content, in table order; none when it has no `studies` table. */
function studyRows(registry: Registry): readonly StudyRow[] {
  if (!registry.hasTable('studies')) return [];
  const table = registry.table<StudyRow>('studies');
  return table.ids().map((id) => table.byId(id) as StudyRow).sort((a, b) => table.index(a.id) - table.index(b.id));
}

function bringsOfRows(rows: readonly StudyRow[], skill: string, level: number): string[] {
  if (level < CRAFT_KNOWN_LEVEL) return [];
  return rows.filter((row) => row.workshop !== undefined && row.broughtBy?.includes(skill) === true).map((row) => row.workshop as string);
}

/**
 * 12 § Studies, Brought: the workshop types a skill brings at a level, in table order, from the
 * content alone; the reader's `bringsOf`, for the embark screen before a world exists.
 */
export function bringsOf(registry: Registry, skill: string, level: number): string[] {
  return bringsOfRows(studyRows(registry), skill, level);
}

/**
 * 12 § Studies: the workshop types a fortress that studies knows from its start, those no study
 * opens (magma variants left out: each goes by its base), in table order.
 */
export function startingWorkshops(registry: Registry): string[] {
  const opened = new Set(studyRows(registry).map((row) => row.workshop).filter((w): w is string => w !== undefined));
  const buildings = registry.table<{ id: string; category: string; magmaVariantOf?: string }>('buildings');
  return buildings.ids().map((id) => buildings.byId(id) as { id: string; category: string; magmaVariantOf?: string })
    .filter((row) => row.category === 'workshop' && row.magmaVariantOf === undefined && !opened.has(row.id))
    .map((row) => row.id);
}
