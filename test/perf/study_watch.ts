/**
 * T-1229: what a sweep's seed worked out and was brought (`12` § Studies), read only: it changes
 * nothing in the timeline. For each workshop type a study opens, the day it became known and how
 * (`brought:<skill>` by a dwarf's craft, `studied`, or `never`), the day the script's player first
 * ordered its study and the trials made; for each recipe study, the day ordered and done; the trials'
 * dwarves, and what the trials used up, by the trial's input. A fortress that knows everything
 * (studies off) has `studying: false` and empty records.
 *
 * Beds, studies on and off alike (play-test 13: no bed until the farmer's workshop was worked out):
 * the day the first building tagged `sleep` was completed and its type, the day the fortress first
 * had as many as its adults, and the share of the nights slept on the floor in each 28-day season of
 * the first year.
 */
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import type { TestWorld } from '../scenarios/test-world';
import { studyLog } from '../scenarios/script-studies';

export interface StudyFigures {
  readonly studying: boolean;
  /** Per workshop type a study opens: known day (null: never), how, first ordered day, trials, size. */
  readonly workshops: Record<string, { day: number | null; how: string; ordered: number | null; trials: number; size: number }>;
  /** Per recipe study ordered or done: ordered day, done day (null: not done), trials, size. */
  readonly recipes: Record<string, { ordered: number | null; done: number | null; trials: number; size: number }>;
  /** Trials made in all, the dwarves who made them, and the units used up by each trial input's match. */
  readonly trials: number;
  readonly trialDwarves: number;
  readonly spent: Record<string, number>;
  /** Refused script commands by what they asked for (a workshop type or a recipe id). */
  readonly asked: Record<string, number>;
  /** The first sleep building completed (day, type), the day beds first matched the adults, floor nights by season of year 1. */
  readonly beds: { first: number | null; firstType: string | null; enough: number | null; floorPct: number[]; nights: number[] };
}

export class StudyWatch {
  private readonly known = new Map<string, { day: number; how: string }>();
  private readonly recipesDone = new Map<string, number>();
  private readonly trials = new Map<string, number>();
  private readonly dwarves = new Set<number>();
  private firstBed: { day: number; type: string } | null = null;
  private enoughBeds: number | null = null;
  private sleepBuildings = 0;
  private readonly floor = [0, 0, 0, 0];
  private readonly nights = [0, 0, 0, 0];
  private readonly unsub: () => void;

  constructor(private readonly w: TestWorld) {
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
    const buildingRows = w.game.registry.table<{ id: string; tags?: string[] }>('buildings');
    this.unsub = w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'WorkshopBrought') {
          const type = String(e['workshopType']);
          if (!this.known.has(type)) this.known.set(type, { day: day(), how: `brought:${String(e['skill'])}` });
        } else if (e.type === 'StudyCompleted') {
          if (e['opens'] === 'workshop') this.known.set(String(e['workshopType']), { day: day(), how: 'studied' });
          else this.recipesDone.set(String(e['studyId']), day());
        } else if (e.type === 'StudyAdvanced') {
          const id = String(e['studyId']);
          this.trials.set(id, (this.trials.get(id) ?? 0) + 1);
          this.dwarves.add(Number(e['dwarfId']));
        } else if (e.type === 'BuildingCompleted') {
          const b = w.game.world.entities.get(Number(e['id']), C.Building);
          const row = b === undefined ? undefined : buildingRows.byIndex(b.type);
          if (row?.tags?.includes('sleep') === true) {
            this.sleepBuildings += 1;
            this.firstBed ??= { day: day(), type: row.id };
            if (this.enoughBeds === null && this.sleepBuildings >= w.readers.of<DwarvesReader>('10').adults().length) this.enoughBeds = day();
          }
        } else if (e.type === 'Slept') {
          const season = Math.floor((day() - 1) / 28);
          if (season < 4) {
            this.nights[season] = (this.nights[season] ?? 0) + 1;
            if (e['onFloor'] === true) this.floor[season] = (this.floor[season] ?? 0) + 1;
          }
        }
      }
    });
  }

  stop(): void { this.unsub(); }

  get figures(): StudyFigures {
    const reader = this.w.readers.of<WorkshopsReader>('12');
    const table = this.w.game.registry.table<StudyRow>('studies');
    const rows = table.ids().map((id) => table.byId(id) as StudyRow);
    const log = studyLog(this.w);
    const orderedDay = (id: string): number | null => {
      const tick = log.ordered.get(id);
      return tick === undefined ? null : Math.floor(tick / TICKS_PER_DAY) + 1;
    };
    const workshops: StudyFigures['workshops'] = {};
    const recipes: StudyFigures['recipes'] = {};
    const spent: Record<string, number> = {};
    let total = 0;
    for (const row of rows) {
      const trials = this.trials.get(row.id) ?? 0;
      total += trials;
      for (const input of row.trial) spent[input.match] = (spent[input.match] ?? 0) + trials * input.count;
      if (row.workshop !== undefined) {
        const k = this.known.get(row.workshop);
        workshops[row.workshop] = { day: k?.day ?? null, how: k?.how ?? 'never', ordered: orderedDay(row.id), trials, size: row.size };
      } else if (log.ordered.has(row.id) || this.recipesDone.has(row.id)) {
        recipes[row.id] = { ordered: orderedDay(row.id), done: this.recipesDone.get(row.id) ?? null, trials, size: row.size };
      }
    }
    const beds = { first: this.firstBed?.day ?? null, firstType: this.firstBed?.type ?? null, enough: this.enoughBeds,
      floorPct: this.floor.map((f, i) => Math.round((1000 * f) / Math.max(1, this.nights[i] ?? 0)) / 10), nights: [...this.nights] };
    return { studying: reader.studying(), workshops, recipes, trials: total, trialDwarves: this.dwarves.size, spent, asked: Object.fromEntries(log.asked), beds };
  }
}
