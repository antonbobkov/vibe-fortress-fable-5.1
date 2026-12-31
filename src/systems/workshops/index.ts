/** 12 Workshops & Professions. */
import { C } from '@core/components';
import { reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import { CLOTH_KEPT, FOOD_KEPT, WorkshopOperator } from './operate';
import { applyOrderCommand, applyWorkerCommand, dropMemorialOrders, dropWishOrders } from './orders';
import { makeReader, type WorkshopsReader } from './reader';
import { keepHospitalOrders } from './hospital-orders';
import { keepTombOrders } from './tomb-orders';
import type { WorkshopsStateV1 } from './state';
import { bringWorkshops, fortressDwarves } from './bring';

export { meanQuality, qualityForRoll, rollQuality } from './quality';
export { civilianProfession, isWeaponSkill, militaryTitle } from './professions';
export { mealName } from './meals';
export { brewByMaterial, cheapestMaterials, CLOTH_KEPT, FOOD_KEPT, KEPT_FOR_IDEA, KEPT_FOR_NAME, leaveNamed, MATERIAL_KEPT, recipeInputFilter, outputFilter, resolveMaterial, resolveOutputMaterial, WorkshopOperator, type RecipeRow } from './operate';
export type { WorkshopsReader, StudyView } from './reader';
export { TRIAL_PREFIX, bringsOf, startingWorkshops, type StudyRow } from './studies';

export const WORKSHOPS_ID = '12';

export class WorkshopsSystem extends BaseSystem<WorkshopsStateV1> {
  readonly id = WORKSHOPS_ID;
  readonly order = 12;
  override readonly ownsCommands: readonly CommandType[] = ['AddWorkOrder', 'EditWorkOrder', 'RemoveWorkOrder', 'ReorderWorkOrder', 'SetWorkshopWorker', 'SuspendWorkshop'];
  override readonly subscribes: readonly EventType[] = ['BuildingCompleted', 'BuildingRemoved', 'JobCancelled', 'JobCompleted', 'SkillLevelUp', 'CreatureDied', 'BuildingStateChanged', 'DayPassed', 'Embarked', 'ImmigrantsArrived', 'Buried', 'SeasonChanged', 'WhimJudged'];
  private op: WorkshopOperator | null = null;
  private readerRef: WorkshopsReader | null = null;
  private ticked = false;

  get operator(): WorkshopOperator { if (this.op === null) throw new Error('12 workshops: before init'); return this.op; }

  override init(ctx: InitContext): void {
    const op = new WorkshopOperator(ctx);
    this.op = op;
    this.readerRef = makeReader(op);
    ctx.register.jobProducer(op.producer());
    ctx.register.panel({ id: 'orders', title: 'Orders', hotkey: 'o' });
    ctx.register.inspector('building', { id: 'workshop', order: 30 });
    ctx.register.announcement('WorkshopBlocked', { severity: 'note', stringKey: 'announce.workshop_missing_input', oneOf: { field: 'reason', values: ['missing_input'] } });
    ctx.register.announcement('WorkshopBlocked', { severity: 'note', stringKey: 'announce.workshop_cloth_kept', oneOf: { field: 'reason', values: [CLOTH_KEPT] } });
    ctx.register.announcement('WorkshopBlocked', { severity: 'note', stringKey: 'announce.workshop_food_kept', oneOf: { field: 'reason', values: [FOOD_KEPT] } });
    ctx.register.announcement('MasterworkCreated', { severity: 'note', stringKey: 'announce.masterwork' });
    ctx.register.announcement('WorkshopBlocked', { severity: 'alert', stringKey: 'announce.workshop_blocked', oneOf: { field: 'reason', values: ['no_magma'] } });
    ctx.register.announcement('WorkshopBlocked', { severity: 'alert', stringKey: 'announce.workshop_no_container', oneOf: { field: 'reason', values: ['no_empty_container'] } });
    ctx.register.announcement('WorkOrderSkipped', { severity: 'note', stringKey: 'announce.order_skipped' });
    // 25 § The burst rune: a runesmith under skill 3 spoiled the stone.
    ctx.register.announcement('RecipeSpoiled', { severity: 'note', stringKey: 'announce.recipe_spoiled' });
    // 12 § Studies: a study done, and a workshop a dwarf's craft brings.
    ctx.register.announcement('StudyCompleted', { severity: 'alert', stringKey: 'announce.study_completed.workshop', oneOf: { field: 'opens', values: ['workshop'] } });
    ctx.register.announcement('StudyCompleted', { severity: 'alert', stringKey: 'announce.study_completed.recipes', oneOf: { field: 'opens', values: ['recipes'] } });
    ctx.register.announcement('WorkshopBrought', { severity: 'alert', stringKey: 'announce.workshop_brought' });
  }

  /**
   * 12 § Studies, Which fortresses study: a new fortress that studies has the empty study state from
   * its arrival (a new game's when `STUDIES_AT_EMBARK` is on, not a testing one), and the bringing
   * check for its party runs then, so the paused arrival knows its brought workshops. Their
   * `WorkshopBrought` alerts are queued with `Embarked`, for the first tick's dispatch; the check on
   * `Embarked` then finds them known.
   */
  beginStudiesAtArrival(): void {
    const op = this.operator;
    if (op.studies.on) return;
    op.studies.begin();
    bringWorkshops(op, fortressDwarves(op), (event) => op.ctx.world.emit(event));
  }

  /**
   * 12 § Studies, Which fortresses study: the fortress begins with no study done (the scenario
   * option `studies`); its dwarves' crafts bring their workshops at once. No change when it has
   * begun already.
   */
  beginStudies(): void {
    const op = this.operator;
    op.mergeRegistered();
    if (op.studies.on) return;
    op.studies.begin();
    bringWorkshops(op, fortressDwarves(op), (event) => op.ctx.world.emit(event));
  }

  override tick(_ctx: TickContext): void {
    this.ticked = true;
    this.operator.mergeRegistered();
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    const op = this.operator;
    if (event.type === 'BuildingCompleted') op.ensure(event['id'] as number);
    else if (event.type === 'BuildingRemoved') {
      const id = event['id'] as number;
      const jobId = op.workshop(id)?.currentJobId ?? 0;
      if (jobId !== 0) op.ctx.world.services.jobs.cancel(jobId, 'building_removed');
      op.ctx.world.entities.remove(id, C.Workshop);
    }
    else if (event.type === 'CreatureDied') {
      dropWishOrders(op, event['id'] as number);
      for (const id of op.ctx.world.entities.with(C.Workshop)) {
        if (op.workshop(id)?.assignedWorker === event['id'])
          applyWorkerCommand(op, { type: 'SetWorkshopWorker', workshopId: id, dwarfId: 0 });
      }
    }
    else if (event.type === 'SkillLevelUp') {
      op.professionCache.delete(event['id'] as number);
      bringWorkshops(op, [event['id'] as number], (e) => ctx.emit(e));
    }
    // 12 § Studies: a party or a wave brings what its crafts know (nothing while the fortress knows everything).
    else if (event.type === 'Embarked') bringWorkshops(op, fortressDwarves(op), (e) => ctx.emit(e));
    else if (event.type === 'ImmigrantsArrived') bringWorkshops(op, (event['ids'] as number[] | undefined) ?? [], (e) => ctx.emit(e));
    // 12 § Operation 2: a door, hatch or bridge that changes may bring inputs back within reach.
    else if (event.type === 'BuildingStateChanged') op.clearOutOfReach();
    else if (event.type === 'Buried') dropMemorialOrders(op, event['dwarfId'] as number);
    // 12 § Work orders, For the Thane's wish: its orders end with the season, or as soon as the wish is judged.
    else if (event.type === 'SeasonChanged' || event.type === 'WhimJudged') dropWishOrders(op);
    // 12 § Work orders, Coffins for a tomb and For the hospital: the standing orders of both, once a day.
    else if (event.type === 'DayPassed') { keepTombOrders(op); keepHospitalOrders(op); }
  }

  override applyCommand(cmd: Command, _ctx: TickContext): CommandResult {
    this.operator.mergeRegistered();
    if (cmd.type === 'AddWorkOrder' || cmd.type === 'EditWorkOrder' || cmd.type === 'RemoveWorkOrder' || cmd.type === 'ReorderWorkOrder') return applyOrderCommand(this.operator, cmd);
    if (cmd.type === 'SetWorkshopWorker' || cmd.type === 'SuspendWorkshop') return applyWorkerCommand(this.operator, cmd);
    return reject('not_found');
  }

  override reader(): WorkshopsReader { if (this.readerRef === null) throw new Error('12 workshops: reader before init'); return this.readerRef; }

  serialize(): WorkshopsStateV1 {
    const op = this.operator;
    const studies = op.studies.serialize();
    return { stateVersion: 1, globalOrders: op.globalOrders.map((o) => ({ ...o })),
      ...(op.nextOrderSerial === 0 ? {} : { nextOrderSerial: op.nextOrderSerial }),
      professionCache: Array.from(op.professionCache.entries()).sort((a, b) => a[0] - b[0]), rng: op.ctx.rng.state(), ticked: this.ticked,
      ...(studies === undefined ? {} : { studies }) };
  }

  deserialize(state: WorkshopsStateV1, ctx: InitContext): void {
    if (this.op === null) this.init(ctx);
    const op = this.operator;
    op.globalOrders.splice(0, op.globalOrders.length, ...state.globalOrders.map((o) => ({ ...o })));
    op.nextOrderSerial = state.nextOrderSerial ?? 0;
    op.professionCache.clear();
    for (const [id, title] of state.professionCache) op.professionCache.set(id, title);
    op.ctx.rng.setState(state.rng);
    this.ticked = state.ticked;
    // An older save has no study state: it knows everything (save-format.md).
    op.studies.load(state.studies);
    if (this.ticked) op.mergeRegistered();
  }
}
