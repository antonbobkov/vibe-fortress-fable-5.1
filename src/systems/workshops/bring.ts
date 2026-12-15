/** `12` § Studies, Brought: a dwarf who knows a craft brings its workshop. */
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { WorkshopOperator } from './operate';
import { applyOrderCommand } from './orders';

/**
 * The orders naming a study, every workshop's and the global ones, removed as `RemoveWorkOrder`
 * removes them (a job of one is cancelled); last first, so the indices hold.
 */
export function removeStudyOrders(op: WorkshopOperator, studyId: string): void {
  const recipe = -op.studies.number(studyId);
  const entities = op.ctx.world.entities;
  for (const id of entities.with(C.Workshop)) {
    const orders = op.workshop(id)?.orders ?? [];
    for (let index = orders.length - 1; index >= 0; index -= 1) {
      if (orders[index]?.recipe === recipe) applyOrderCommand(op, { type: 'RemoveWorkOrder', workshopId: id, index });
    }
  }
  for (let index = op.globalOrders.length - 1; index >= 0; index -= 1) {
    if (op.globalOrders[index]?.recipe === recipe) applyOrderCommand(op, { type: 'RemoveWorkOrder', workshopId: 0, index });
  }
}

/**
 * The bringing check for these dwarves, in id order: each living dwarf of the fortress with a
 * workshop's bringing craft at `CRAFT_KNOWN_LEVEL` makes it known, once a type, with
 * `WorkshopBrought`; the orders of its study go. Nothing happens while the fortress knows everything.
 */
export function bringWorkshops(op: WorkshopOperator, dwarves: readonly EntityId[], emit: (event: GameEvent) => void): void {
  if (!op.studies.on) return;
  const entities = op.ctx.world.entities;
  for (const dwarf of dwarves.slice().sort((a, b) => a - b)) {
    if (!entities.alive(dwarf) || entities.get(dwarf, C.Creature)?.faction !== 'fortress') continue;
    for (const { row, skill } of op.studies.brings(entities, dwarf)) {
      op.studies.complete(row.id);
      removeStudyOrders(op, row.id);
      emit({ type: 'WorkshopBrought', workshopType: row.workshop as string, dwarfId: dwarf, skill });
    }
  }
}

/** Every living dwarf of the fortress, for the check on `Embarked` and when the study state begins. */
export function fortressDwarves(op: WorkshopOperator): EntityId[] {
  const entities = op.ctx.world.entities;
  return entities.with(C.Skills).filter((id) => entities.get(id, C.Creature)?.faction === 'fortress');
}
