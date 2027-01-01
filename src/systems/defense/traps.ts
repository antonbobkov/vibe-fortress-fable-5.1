import { C } from '@core/components';
import { speciesHas } from '@core/species-flags';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { resolveMelee, weightedPickPart } from '@systems/combat';
import { underTruce } from '@systems/threats/shut-in';
import { CAGE_MAX_SIZE, STONE_FALL_DAMAGE, TRAP_JAM_PERMILLE, TRAP_SKILL } from './constants';
import type { TrapRecord } from './state';

interface MaterialRow { id: string; density: number }
interface SpeciesRow { id: string; plan: string }
interface PlanRow { id: string; parts: Record<string, { hit: number; hpFactor: number }> }

export function trapTargets(ctx: TickContext, creatureId: EntityId, mode: TrapRecord['mode']): boolean {
  const creature = ctx.world.entities.get(creatureId, C.Creature);
  // What has no body springs nothing, a ruin's old trap neither.
  if (creature === undefined || creature.bodiless === true) return false;
  // 18 § Party AI, Shut in: raiders let go by the hall's word have been told where the traps lie.
  if (underTruce(ctx, ctx.world.entities.get(creatureId, C.Hostile))) return false;
  // 08 § Vermin: too small to spring one, a ruin's old trap too.
  if (speciesHas(ctx.registry, creature.species, 'vermin')) return false;
  // A ruin's old trap is no one's: it springs on every creature, the fortress's tame animals too.
  if (mode === 'anyone') return true;
  if (mode === 'all')return ctx.world.entities.get(creatureId, C.Tame) === undefined;
  return creature.faction === 'wild' || creature.faction === 'deep' || creature.faction.startsWith('hostile:') ||
    ctx.world.entities.get(creatureId, C.Hostile)?.stealthed === true;
}

export function jamChance(corpses: number): number {
  return Math.min(1000, TRAP_JAM_PERMILLE * (corpses + 1));
}

function corpseCount(ctx: TickContext, tile: TileIndex): number {
  return ctx.readers.entities.at(tile).filter((id) => ctx.world.entities.has(id, C.Corpse)).length;
}

/** Whether the trap has a cage and the creature goes into it; not a summon (25 § Summons): it would fade inside and leave the cage held. */
function cageHolds(ctx: TickContext, trap: TrapRecord, creatureId: EntityId): boolean {
  const entities = ctx.world.entities;
  const creature = entities.get(creatureId, C.Creature);
  return creature !== undefined && creature.sizeClass <= CAGE_MAX_SIZE && entities.get(trap.loaded[0] ?? 0, C.Item) !== undefined && !entities.has(creatureId, C.Summoned);
}

export function triggerTrap(ctx: TickContext, trapId: EntityId, creatureId: EntityId, trap: TrapRecord): void {
  // A blast trap goes off only by its link (§ Trap kinds), never underfoot.
  if (trap.kind === 'blast' || trap.state !== 'armed' || !trapTargets(ctx, creatureId, trap.mode)) return;
  const entities = ctx.world.entities;
  const building = entities.get(trapId, C.Building);
  if (building?.state !== 'built') return;
  const tile = building.origin;
  // Spikes that nothing has sent up and a cage that cannot hold it do nothing: who steps there stays as hidden as he was.
  if (trap.kind === 'spike' && !building.toggled) return;
  if (trap.kind === 'cage' && !cageHolds(ctx, trap, creatureId)) return;
  const hostile = entities.get(creatureId, C.Hostile);
  if (hostile?.stealthed) entities.add(creatureId, C.Hostile, { ...hostile, stealthed: false, spotted: true });
  let outcome = 'hit';
  if (trap.kind === 'stone_fall') {
    const stoneId = trap.loaded.shift() ?? 0;
    const stone = entities.get(stoneId, C.Item);
    const density = stone === undefined ? 100 : (ctx.registry.table<MaterialRow>('materials').byIndex(stone.material)?.density ?? 100);
    const species = entities.get(creatureId, C.Creature);
    const speciesRow = species === undefined ? undefined : ctx.registry.table<SpeciesRow>('creatures').byIndex(species.species);
    const plan = speciesRow === undefined ? undefined : ctx.registry.table<PlanRow>('bodyPlans').byId(speciesRow.plan);
    const part = plan === undefined ? 'torso' : weightedPickPart(ctx.rng, plan as Parameters<typeof weightedPickPart>[1], entities.get(creatureId, C.Body), true);
    ctx.emit({ type: 'DamageDealt', defenderId: creatureId, part, damageType: 'blunt', amount: Math.round(STONE_FALL_DAMAGE * density / 100), attackerId: trapId, weaponId: 0 });
    if (stoneId !== 0) ctx.world.services.items?.uninstall?.(stoneId, tile);
    trap.state = 'spent';
  } else if (trap.kind === 'cage') {
    const creature = entities.get(creatureId, C.Creature);
    const cageId = trap.loaded[0] ?? 0;
    if (creature === undefined) return;
    trap.loaded.shift();
    const from = ctx.world.services.movement?.tileOf(creatureId) ?? tile;
    ctx.world.services.movement?.stopWalking(creatureId);
    ctx.world.services.spatial?.remove(creatureId, from);
    entities.remove(creatureId, C.Position);
    entities.add(creatureId, C.Creature, { ...creature, cagedIn: cageId });
    ctx.world.services.items?.setOccupant?.(cageId, creatureId);
    ctx.world.services.items?.uninstall?.(cageId, tile);
    trap.state = 'spent';
    outcome = 'caged';
    ctx.emit({ type: 'CreatureCaged', creatureId, species: creature.species, cageItemId: cageId });
  } else if (trap.kind === 'spike') {
    for (const weaponId of trap.loaded) {
      const result = resolveMelee(ctx, trapId, creatureId, new Map(), { weaponId, overrideSkill: TRAP_SKILL, overrideDamageType: 'pierce', surprised: true, skipXp: true });
      outcome = result.outcome;
    }
  } else {
    for (const weaponId of trap.loaded) {
      const result = resolveMelee(ctx, trapId, creatureId, new Map(), { weaponId, overrideSkill: TRAP_SKILL, surprised: true, skipXp: true });
      outcome = result.outcome;
    }
    if (ctx.rng.chance(jamChance(corpseCount(ctx, tile)))) trap.state = 'jammed';
  }
  ctx.emit({ type: 'TrapTriggered', trapId, creatureId, kind: trap.kind, outcome });
  if (trap.state === 'spent') ctx.emit({ type: 'TrapSpent', trapId });
  if (trap.state === 'jammed') ctx.emit({ type: 'TrapJammed', trapId });
}
