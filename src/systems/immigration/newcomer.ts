/** A guest of the hall who stays (`21` § The traveller snowed in; `28` § Kin, § The Thane next door): the visitor goes and the dwarf they are from now on stands in their place. */
import { TICKS_PER_YEAR } from '@core/constants';
import { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { World } from '@core/world';
import { equipStartingClothes } from '@systems/dwarves/clothing';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { LIKES_STREAM } from '@systems/dwarves/rules/likes';
import { makeDwarf } from '@systems/dwarves/rules/make-dwarf';
import { removeLeavingEquipment } from '@systems/items/leaving';
import { KEY_PROFESSIONS } from './constants';
import { giveTrades } from './trades';

/** The new dwarf's id; 0 when the hall takes no more, or the guest stands nowhere. `stream`: the guest's own, of which `.self` and `.likes` are asked. */
export function joinHall(ctx: TickContext, stream: string, who: { readonly id: EntityId; readonly name: string; readonly sex: 0 | 1; readonly skill: string; readonly level: number }): EntityId {
  if (ctx.readers.of<DwarvesReader>('10').population() >= ctx.world.fortress.populationCap) return 0;
  const at = ctx.world.services.movement?.tileOf(who.id) ?? -1;
  if (at < 0) return 0;
  const rng = RngStream.forStream(ctx.world.seed, `${stream}.self`);
  const secondary = KEY_PROFESSIONS.find((p) => p.primary === who.skill)?.secondary;
  const made = makeDwarf(rng, ctx.registry, { skills: { [who.skill]: who.level, ...(secondary === undefined ? {} : { [secondary]: Math.ceil(who.level / 3) }) } });
  const record = { ...made, name: who.name, sex: who.sex };
  removeLeavingEquipment(ctx.world, who.id);
  ctx.world.entities.destroy(who.id);
  const id = ctx.spawn.creature(ctx.registry.table('creatures').index('dwarf'), at, 'fortress', {
    name: record.name, sex: record.sex, ageTicks: record.ageYears * TICKS_PER_YEAR, child: false,
    dwarf: dwarfComponents(record, ctx.registry, rng, 'none', RngStream.forStream(ctx.world.seed, `${stream}.${LIKES_STREAM}`)),
  });
  equipStartingClothes(ctx.world as World, id, at);
  giveTrades(ctx, id);
  return id;
}
