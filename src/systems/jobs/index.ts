/**
 * 11 Jobs & labor: the system. `02-systems/11-jobs-and-labor.md` (all), `algorithms/jobs-and-
 * hauling.md` § Jobs tick, § Assignment, § Job steps, `03-content/jobs.md` (job types, loaded as
 * content) and `skills-and-professions.md` § Labors.
 *
 * The board is installed as the world's jobs API (D-049): producers registered through
 * `register.jobProducer` are polled every tick in registration order; 10 queues and steps workers.
 */

import { C } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import { BaseSystem, Registrations, type InitContext, type TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { estDistance } from './assign';
import { JobBoard } from './board';
import { dropSpareTools, dropStrandedTools, dropToolsOfTheUnable, dropUnusableLaunchers, dropUnusedTools, itemSourceOf } from './items-adapter';
import { NO_ITEMS } from './producers';
import {
  applyCancelJob,
  applySetJobPriority,
  applySetLabor,
  applySetLaborPriority,
  applyFetchDead,
  applySetStandingOrder,
} from './commands';
import { makeReader, type JobsReader } from './reader';
import type { Job, JobsStateV1 } from './state';

export { JobBoard, RETRY_TRIGGERS, type JobTypeRow } from './board';
export { callOffUnclaimed, NO_ITEMS, type ItemSource, type JobSink, type JobSpec } from './producers';
export type { JobsReader, JobCounts } from './reader';
export type { DeathView } from './death-place';
export * from './assign';
export { workCentiTicks, chooseStand } from './steps';
export { itemSourceOf, toolFilter } from './items-adapter';
export { IRON_TOOL_PERMILLE, PACED_TOOLS, toolPermilleOf } from './tool-pace';
export type { Job, JobState, ItemFilter, Tool } from './state';

export const JOBS_ID = '11';

/** 13's reader id. */
const ITEMS_READER = '13';

const COMMAND_HANDLERS: Partial<Record<CommandType, (board: JobBoard, cmd: Command, ctx: TickContext) => CommandResult>> = {
  SetLabor: applySetLabor,
  SetLaborPriority: applySetLaborPriority,
  CancelJob: applyCancelJob,
  SetJobPriority: applySetJobPriority,
  SetStandingOrder: applySetStandingOrder,
  FetchDead: applyFetchDead,
};

export class JobsSystem extends BaseSystem<JobsStateV1> {
  /** § Blocking and retry, *Where one of us fell*: whether this hall fetches its dead; not so in a fight abroad (27). */
  protected readonly mindsTheDead: boolean = true;
  readonly id = JOBS_ID;
  readonly order = 11;
  override readonly subscribes: readonly EventType[] = [
    'TilesChanged',
    'BuildingStateChanged',
    'FluidsChanged',
    'ItemCreated',
    'ItemDestroyed',
    'ItemMerged',
    'ItemRotted',
    'ItemReleased',
    'StocksChanged',
    'CreatureDied',
    'CreatureUnconscious',
    'CreatureStunned',
    'CorpseCreated',
    'ImmigrantsArrived',
    'NeedCritical',
    'AlertChanged',
    'ThreatNearby',
    'ToolDropped',
    'CavernKeptOut',
    'CavernFreed',
  ];
  override readonly ownsCommands: readonly CommandType[] = ['SetLabor', 'SetLaborPriority', 'CancelJob', 'SetJobPriority', 'SetStandingOrder', 'FetchDead'];

  private boardRef: JobBoard | null = null;
  private readerRef: JobsReader | null = null;
  private registrations: Registrations | null = null;
  private producersRead = false;
  /**
   * What the jobs listed at the first `ItemDestroyed` of a tick's dispatch. The items of the others were gone by then too,
   * and no job takes up an item that is gone: one that is not here is in no job. Not saved.
   */
  private listed: { readonly tick: number; readonly board: JobBoard; readonly items: ReadonlySet<EntityId> } | null = null;

  get board(): JobBoard {
    if (this.boardRef === null) throw new Error('11 jobs: used before init');
    return this.boardRef;
  }

  /** The init context, for connecting 13 on load (D-082). */
  private initCtx: InitContext | null = null;

  override init(ctx: InitContext): void {
    this.initCtx = ctx;
    this.boardRef?.dispose();
    const board = new JobBoard(ctx.world, ctx.registry, ctx.readers);
    this.boardRef = board;
    this.readerRef = makeReader(board);
    this.registrations = ctx.register instanceof Registrations ? ctx.register : null;
    ctx.world.services.jobs = board;
    ctx.register.panel({ id: 'jobs', title: 'Jobs', hotkey: 'j' });
    // § Job steps, *Turned back*: the work that drives everybody off is told, once a day for each danger.
    ctx.register.announcement('JobTurnedBack', { severity: 'alert', stringKey: 'announce.job_turned_back', keyField: 'danger' });
    // § Blocking and retry, *Where one of us fell*.
    ctx.register.announcement('DeadAwaited', { severity: 'note', stringKey: 'announce.dead_awaited', keyField: 'how', oneOf: { field: 'how', values: ['leave', 'now', 'wait', 'over'] } });
    ctx.register.announcement('TradesTakenUp', { severity: 'note', stringKey: 'announce.trades_taken_up' });
    ctx.register.panel({ id: 'labors', title: 'Labors', hotkey: 'l' });
    ctx.register.inspector('creature', { id: 'current_job', order: 20 });
  }

  /** Registration is read lazily on the first tick (`module-interfaces.md` § Registration APIs). */
  private readProducers(): void {
    if (this.producersRead) return;
    this.producersRead = true;
    const board = this.board;
    for (const p of this.registrations?.jobProducers ?? []) if (!board.producers.includes(p)) board.producers.push(p);
  }

  /** 13's items replace the D-054 seam once 13 is present (T-M2-02). */
  private connectItems(ctx: Pick<TickContext, 'world' | 'readers'>): void {
    const board = this.board;
    if (board.items !== NO_ITEMS) return;
    const api = ctx.world.services.items;
    if (api === null || !ctx.readers.has(ITEMS_READER)) return;
    const map = board.world.map;
    board.items = itemSourceOf(api, ctx.readers.of<ItemsReader>(ITEMS_READER), ctx.readers.entities, board.registry,
      (a, b) => (a < 0 || b < 0 ? 0 : estDistance(map.unpack(a), map.unpack(b))), map, () => board.keptTiles());
  }

  override tick(ctx: TickContext): void {
    this.readProducers();
    this.connectItems(ctx);
    dropStrandedTools(this.board, ctx);
    dropUnusableLaunchers(this.board, ctx);
    dropSpareTools(this.board, ctx);
    dropUnusedTools(this.board, ctx);
    dropToolsOfTheUnable(this.board, ctx);
    this.board.tick(ctx);
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    const board = this.board;
    const type = event.type;
    if (type === 'TilesChanged') {
      const map = board.world.map;
      const chunks = new Set<number>();
      for (const t of event['tiles'] as readonly TileIndex[]) chunks.add(map.chunkOf(t));
      board.trigger('unreachable', chunks);
    } else if (type === 'BuildingStateChanged') {
      board.trigger('unreachable');
    } else if (type === 'FluidsChanged') {
      board.trigger('unreachable');
      board.trigger('no_magma');
    } else if (type === 'ItemCreated') {
      board.trigger('missing_input');
      board.trigger('no_tool');
    } else if (type === 'ItemDestroyed') {
      if (this.listed?.tick !== ctx.tick || this.listed.board !== board) this.listed = { tick: ctx.tick, board, items: board.listedItems() };
      if (this.listed.items.has(event['id'] as EntityId)) board.letGo(event['id'] as EntityId, true);
      board.trigger('missing_input');
    } else if (type === 'ItemRotted') {
      board.itemRotted(event['id'] as EntityId);
    } else if (type === 'ItemMerged') {
      // T-684: a stack a job lists merged into another. Stacks merge only under one reservation, so
      // a stack still this job's follows into the stack it joined; one whose reservation lapsed is
      // dropped as a destroyed one is, and the job fetches again.
      const itemId = event['id'] as EntityId;
      const into = event['into'] as EntityId;
      let dropped = false;
      for (const id of board.ids) {
        const job = board.jobs.get(id);
        if (job === undefined) continue;
        const follows = ctx.world.entities.get(into, C.Item)?.reservedBy === job.id;
        for (const input of job.inputs) {
          for (const key of ['reserved', 'delivered'] as const) {
            const list = input[key];
            if (!list.includes(itemId)) continue;
            input[key] = follows && !list.includes(into) ? list.map((it) => (it === itemId ? into : it)) : list.filter((it) => it !== itemId);
            if (!follows) {
              job.data['inputsInvalidated'] = true;
              dropped = true;
            }
          }
        }
      }
      if (dropped) board.trigger('missing_input');
    } else if (type === 'ItemReleased' || type === 'StocksChanged') {
      board.trigger('missing_input');
    } else if (type === 'CavernKeptOut') {
      board.setAsideKeptOut();
    } else if (type === 'CavernFreed') {
      board.takeUpKeptOut();
    } else if (type === 'ToolDropped') {
      board.trigger('no_tool');
    } else if (type === 'ImmigrantsArrived') {
      board.trigger('no_worker');
      board.trigger('no_hunter');
    } else if (type === 'CreatureDied') {
      board.workerDied(event['id'] as EntityId);
      // § Blocking and retry, *Where one of us fell*: nobody else goes there now, nor goes on there.
      if (this.mindsTheDead && board.deaths.note(event)) board.setAsideKeptOut();
      // 09 § Hunting: a quarry that died is a kill; one gone without a death (it left the map) is not.
      for (const id of board.ids) {
        const job = board.jobs.get(id) as Job;
        if ((job.data['animal'] ?? job.target.ref) === event['id'] && board.typeId(job) === 'hunt' && typeof job.data['diedTick'] !== 'number') job.data['diedTick'] = ctx.tick;
      }
    } else if (type === 'CreatureUnconscious') {
      // § Job steps, interruptions: a worker that goes down gives its job back in the same tick.
      board.releaseDown(event['id'] as EntityId);
    } else if (type === 'CreatureStunned') {
      // 17 knocks a stunned creature out in this same dispatch, after 11 has seen the event, and its
      // `CreatureUnconscious` comes a tick later: the job is given back now.
      const id = event['id'] as EntityId;
      const until = event['until'];
      if (typeof until === 'number' && until > ctx.tick && ctx.world.entities.alive(id) && ctx.world.entities.has(id, C.Body)) {
        board.releaseDown(id, true);
      }
    } else if (type === 'CorpseCreated') {
      // A hunt job hauls the corpse of the creature it hunted (09 § Hunting).
      for (const id of board.ids) {
        const job = board.jobs.get(id) as Job;
        if ((job.data['animal'] ?? job.target.ref) === event['creatureId'] && board.typeId(job) === 'hunt') job.data['corpseId'] = event['itemId'] as EntityId;
      }
    } else if (type === 'NeedCritical' || type === 'ThreatNearby') {
      // "A need at or above its critical threshold interrupts any job"; jobs marked not
      // interruptible in `jobs.md` are short enough to finish first.
      const id = event['id'] as EntityId;
      const jobId = board.workerOf(id).jobId;
      const job = jobId === 0 ? undefined : board.jobs.get(jobId);
      if (job !== undefined && (board.typeRow(job).interruptible || type === 'ThreatNearby')) {
        // § Job steps, interruptions (T-660): a critical need lets a worker carrying an input to a
        // building deliver it first; the job is interrupted when it has been put down.
        // A carrier with a patient in its arms brings it to its bed first: the need waits for the few steps left.
        if (type === 'NeedCritical' && board.carriedBy(id) !== 0) return;
        if (type === 'NeedCritical' && board.carriesInput(job, id)) job.data['interruptOnDelivery'] = true;
        else if (type === 'ThreatNearby') board.threatInterrupt(id, event['hostileId'] as EntityId);
        else board.interrupt(id, true);
      }
    } else if (type === 'AlertChanged') {
      if (event['to'] === 'hearth') {
        const onDuty = ctx.readers.has('16')
          ? (id: EntityId) => ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id)
          : () => false;
        for (const id of board.workers()) {
          const jobId = board.workerOf(id).jobId;
          if (jobId !== 0 && !onDuty(id)) {
            const job = board.jobs.get(jobId);
            if (job !== undefined && board.typeRow(job).interruptible && board.shelteredFrom(job, id)) {
              board.interrupt(id, true);
            }
          }
        }
      }
    }
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    const handler = COMMAND_HANDLERS[cmd.type];
    if (handler === undefined) return reject('not_found');
    const result = handler(this.board, cmd, ctx);
    return result.ok ? OK : result;
  }

  override reader(): JobsReader {
    if (this.readerRef === null) throw new Error('11 jobs: reader before init');
    return this.readerRef;
  }

  serialize(): JobsStateV1 {
    return { ...this.board.serialize(), ticked: this.producersRead };
  }

  /**
   * The producers and 13's items are connected on the first tick; a game saved after it has them
   * connected before its first loaded tick, because 10 steps workers before 11 ticks (D-082).
   */
  deserialize(state: JobsStateV1, ctx: InitContext): void {
    if (this.boardRef === null) this.init(ctx);
    this.board.deserialize(state);
    if (state.ticked === true) {
      this.readProducers();
      const connect = this.initCtx ?? ctx;
      if (connect !== undefined) this.connectItems(connect);
    }
  }
}
