/** 21 § Arrival, *Their work*: what a newcomer to a grown hall leaves to better hands. */
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { JobsReader } from '@systems/jobs';
import { SKILLED_LEVEL } from '@systems/jobs/constants';
import { levelAtLabor } from '@systems/jobs/trades';
import { PLAIN_LABORS, TRADES_FROM_ADULTS } from './constants';

/** Sets a newcomer's work by the hall as it stood before it and those who came with it (`with`). A small hall needs every hand for everything. */
export function giveTrades(ctx: TickContext, id: EntityId, party: readonly EntityId[] = []): void {
  if (!ctx.readers.has('11')) return;
  const { entities } = ctx.world;
  const adult = (who: EntityId): boolean => (entities.get(who, C.Creature)?.ageTicks ?? 0) >= ADULT_AGE_YEARS * TICKS_PER_YEAR;
  const hall = ctx.readers.of<DwarvesReader>('10').list().filter((who) => who !== id && !party.includes(who) && adult(who));
  if (!adult(id) || hall.length < TRADES_FROM_ADULTS) return;
  const jobs = ctx.readers.of<JobsReader>('11');
  const trades = ctx.registry.table('labors').ids().filter((labor) => !PLAIN_LABORS.includes(labor));
  ctx.jobs.leaveTrades?.(id, trades.filter((labor) => levelAtLabor(entities, ctx.registry, id, labor) === 0 &&
    hall.some((who) => jobs.laborEnabled(who, labor) && levelAtLabor(entities, ctx.registry, who, labor) >= SKILLED_LEVEL)));
}
