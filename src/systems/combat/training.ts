/**
 * Barracks and archery range training sessions.
 * `02-systems/16-combat.md` § Training,
 * `04-implementation/algorithms/combat-and-health.md` § Threat scan, duties, training.
 */

import { TICKS_PER_HOUR } from '@core/constants';
import { C, type Squad } from '@core/components';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import { itemEffect, wieldedItem } from '@systems/items/item-effects';
import { BODY_SLOTS, type Alert, type BodySlot, type EntityId, type TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { WARDEN_TRAINING_BONUS_PERCENT } from '@systems/dwarves/constants';
import { grantXp } from '@systems/dwarves';
import {
  SPAR_INJURY_PERMILLE,
  SPAR_TICKS,
  TRAIN_BREAK_PERMILLE,
  TRAIN_SHIFT_HOURS,
  TRAIN_SHOTS,
  TRAIN_TAPER_LEVEL,
  TRAIN_XP,
} from './constants';
import { getSkill, shieldOf, weaponOf } from './melee';
import { findAmmoForShooter } from './ranged';
import { isChannelRow } from '@systems/magic/cast';

export interface BarracksInfo {
  readonly zoneId: EntityId;
  readonly tiles: readonly TileIndex[];
  readonly tier: number;
}

/**
 * Finds the barracks zone assigned to a squad or available.
 */
export function getBarracksForSquad(
  ctx: Pick<TickContext, 'readers'>,
  squadId: EntityId,
  barracksZoneId: EntityId,
): BarracksInfo | null {
  if (!ctx.readers.has('14')) return null;
  const buildings = ctx.readers.of<BuildingsReader>('14');

  // Look for zone with squadId setting
  const bZones = buildings.zonesOfType('barracks');
  for (const zId of bZones) {
    const z = buildings.zone(zId);
    if (z && (z.settings['squadId'] === squadId || z.settings['squad'] === squadId)) {
      const room = buildings.room(zId);
      return { zoneId: zId, tiles: z.tiles, tier: room?.tier ?? 0 };
    }
  }

  if (barracksZoneId !== 0) {
    const z = buildings.zone(barracksZoneId);
    if (z && z.tiles.length > 0) {
      const room = buildings.room(barracksZoneId);
      return { zoneId: barracksZoneId, tiles: z.tiles, tier: room?.tier ?? 0 };
    }
  }

  // Fallback to first barracks zone if exists
  if (bZones.length > 0) {
    const firstId = bZones[0] as EntityId;
    const z = buildings.zone(firstId);
    if (z && z.tiles.length > 0) {
      const room = buildings.room(firstId);
      return { zoneId: firstId, tiles: z.tiles, tier: room?.tier ?? 0 };
    }
  }

  return null;
}

/**
 * Checks if a member of a squad with station is currently on station shift.
 * Shifts swap every TRAIN_SHIFT_HOURS (6 hours).
 */
export function isOnStationShift(squad: Squad, memberId: EntityId, tick: number): boolean {
  if (squad.station === null) return false;
  const sorted = squad.members.slice().sort((a, b) => a - b);
  const memberIdx = sorted.indexOf(memberId);
  if (memberIdx < 0) return false;
  const shiftCount = Math.ceil(sorted.length / 2);
  const isFirstHalf = memberIdx < shiftCount;
  const shiftIndex = Math.floor(tick / (TRAIN_SHIFT_HOURS * TICKS_PER_HOUR)) % 2;
  return shiftIndex === 0 ? !isFirstHalf : isFirstHalf;
}

/**
 * The fortress's living Warden, or 0; 0 too while he is away with a raid (27 § Being away), who drills nobody. `10` § Titles: a dwarf may hold several titles and the
 * `Title` component caches only the first in title-table order, so a Thane who is also the Warden
 * reads `thane` there; the holder record (10's `holder`) is asked first (T-1405).
 */
export function wardenOf(ctx: TickContext): EntityId {
  const entities = ctx.world.entities;
  if (ctx.readers.has('10')) {
    const id = ctx.readers.of<{ holder(title: 'warden'): EntityId }>('10').holder('warden');
    return id !== 0 && entities.alive(id) && !entities.has(id, C.Away) ? id : 0;
  }
  for (const id of entities.with(C.Title)) {
    if (entities.alive(id) && entities.get(id, C.Title)?.title === 'warden') return id;
  }
  return 0;
}

/** Whether the fortress has an appointed, alive Warden. */
export function hasWarden(ctx: TickContext): boolean {
  return wardenOf(ctx) !== 0;
}

/**
 * Grants a session's experience to one skill: halved once the skill is at TRAIN_TAPER_LEVEL or above
 * (16 § Training), so drill makes a soldier Proficient and fighting makes it more.
 */
function grantTrainingXp(ctx: TickContext, m: EntityId, skill: string, amount: number): void {
  const entities = ctx.world.entities;
  const xp = getSkill(entities, ctx.registry, m, skill) >= TRAIN_TAPER_LEVEL ? Math.floor(amount / 2) : amount;
  grantXp(entities, ctx.registry, m, skill, xp, (e) => ctx.emit(e));
}

/**
 * 16 § Training (T-1420): a sparring session's experience per skill, `TRAIN_XP`, or 25% more under a
 * Warden (10 § Titles), rounded down; a solo drill grants half of it, rounded down.
 */
export function sessionXp(warden: boolean, solo = false): number {
  const xp = warden ? Math.floor((TRAIN_XP * (100 + WARDEN_TRAINING_BONUS_PERCENT)) / 100) : TRAIN_XP;
  return solo ? Math.floor(xp / 2) : xp;
}

/** 16 § Training (T-1420): the damage of a sparring session's light bruise. */
export const SPAR_BRUISE_DAMAGE = 2;

/**
 * Step training for squads in 'train' mode.
 */
export function stepTraining(
  ctx: TickContext,
  rng: RngStream,
  sessionEnds: Map<EntityId, number>,
  alert: Alert,
): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const registry = ctx.registry;

  // Training only happens in 'calm' alert (watchful and hearth force active duty)
  if (alert !== 'calm') return;

  const wardenBonus = sessionXp(hasWarden(ctx));

  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (!squad || squad.mode !== 'train') continue;

    const barracks = getBarracksForSquad(ctx, squadId, squad.barracksZoneId);
    if (!barracks || barracks.tiles.length === 0) continue;

    // Keep the cache in step with an explicit assignment.
    if (squad.barracksZoneId !== barracks.zoneId) {
      squad.barracksZoneId = barracks.zoneId;
    }

    // Find present members on barracks tiles
    const present: EntityId[] = [];
    for (const m of squad.members) {
      if (!entities.alive(m)) continue;
      const soldier = entities.get(m, C.Soldier);
      if (!soldier || !soldier.onDuty) continue;
      const brain = entities.get(m, C.Brain);
      if (brain !== undefined && (brain.behavior === 'need' || brain.behavior === 'flee' || brain.behavior === 'retreat' || brain.behavior === 'patient')) continue;

      if (isOnStationShift(squad, m, ctx.tick)) continue;

      const pos = entities.get(m, C.Position);
      if (!pos) continue;
      const tile = map.index(pos.x, pos.y, pos.z);
      if (barracks.tiles.includes(tile)) {
        present.push(m);
      }
    }

    if (present.length === 0) continue;

    // Check for archery target building in barracks
    let archeryTargetTile = -1;
    if (ctx.readers.has('14')) {
      const buildings = ctx.readers.of<BuildingsReader>('14');
      for (const t of barracks.tiles) {
        const bId = buildings.at(t);
        if (bId !== 0 && buildings.get(bId)?.typeId === 'archery_target') {
          archeryTargetTile = t;
          break;
        }
      }
    }

    const rangedPracticing: EntityId[] = [];
    // 25 § Channels: a channel holder drills alone, for runecraft, and spends no rune.
    const channelHolders = present.filter((m) => isChannelRow(weaponOf(entities, registry, m)?.weaponDef));

    // Archery range practice for ranged members if target building exists
    if (archeryTargetTile >= 0) {
      for (const m of present) {
        const w = weaponOf(entities, registry, m);
        if (w?.weaponDef.launcher?.ammo !== undefined) {
          rangedPracticing.push(m);
          const nextTick = sessionEnds.get(m) ?? 0;
          if (ctx.tick >= nextTick) {
            sessionEnds.set(m, ctx.tick + SPAR_TICKS);

            const ammoType = w.weaponDef.launcher.ammo;

            // Fire up to TRAIN_SHOTS bolts/arrows. 16 § Training (T-1408): a practice shot at the
            // target breaks at `TRAIN_BREAK_PERMILLE`, below combat's `AMMO_BREAK_PERMILLE`.
            for (let s = 0; s < TRAIN_SHOTS; s++) {
              const ammoItemId = findAmmoForShooter(entities, registry, m, ammoType);
              if (ammoItemId !== 0) {
                const ammoItem = entities.get(ammoItemId, C.Item);
                if (ammoItem) {
                  const items = ctx.world.services.items;
                  if (items === null) continue;
                  // The last unit leaves the soldier: a quiver slot that names the stack is cleared, as a shot clears it (ranged.ts).
                  const equip = entities.get(m, C.Equipment);
                  if (ammoItem.count <= 1 && equip?.quiver === ammoItemId) equip.quiver = 0;
                  if (ammoItem.count > 1) {
                    items.consume(ammoItemId, 1);
                    if (!rng.chance(TRAIN_BREAK_PERMILLE)) {
                      ctx.world.services.spawn.item(ammoItem.type, ammoItem.material, archeryTargetTile, 1, ammoItem.quality);
                    }
                  } else if (rng.chance(TRAIN_BREAK_PERMILLE)) {
                    items.destroy(ammoItemId, 'training_break');
                  } else {
                    items.setOwner(ammoItemId, 0);
                    items.dropAt(ammoItemId, archeryTargetTile);
                  }
                }
              }
            }

            const skillName = w.weaponDef.skill;
            grantTrainingXp(ctx, m, skillName, wardenBonus);
            ctx.emit({ type: 'TrainingSession', squadId, members: [m] });
          }
        }
      }
    }

    // Melee sparring / solo drills for remaining present members
    const meleeMembers = present.filter((m) => !rangedPracticing.includes(m) && !channelHolders.includes(m));
    meleeMembers.sort((a, b) => a - b);

    // Form consecutive pairs
    const pairs: [EntityId, EntityId][] = [];
    for (let i = 0; i + 1 < meleeMembers.length; i += 2) {
      pairs.push([meleeMembers[i] as EntityId, meleeMembers[i + 1] as EntityId]);
    }
    const solo = meleeMembers.length % 2 === 1 ? meleeMembers[meleeMembers.length - 1] : undefined;

    // Process pairs
    for (const [m1, m2] of pairs) {
      const nextTick = Math.max(sessionEnds.get(m1) ?? 0, sessionEnds.get(m2) ?? 0);
      if (ctx.tick >= nextTick) {
        sessionEnds.set(m1, ctx.tick + SPAR_TICKS);
        sessionEnds.set(m2, ctx.tick + SPAR_TICKS);

        // 25 § Enchantments in combat, `train_xp_percent`: a weapon of either teaches both.
        const teaches = Math.max(...[m1, m2].map((m) => itemEffect(entities, registry, wieldedItem(entities, m), 'train_xp_percent')));
        const xp = teaches === 0 ? wardenBonus : Math.floor((wardenBonus * (100 + teaches)) / 100);
        for (const m of [m1, m2]) {
          const w = weaponOf(entities, registry, m);
          if (w) {
            grantTrainingXp(ctx, m, w.weaponDef.skill, xp);
          }
          grantTrainingXp(ctx, m, 'dodge', xp);

          const equip = entities.get(m, C.Equipment);
          if (shieldOf(entities, registry, m) !== 0) {
            grantTrainingXp(ctx, m, 'shield', xp);
          }
          if (equip && Object.values(equip.armor).some((id) => id !== 0)) {
            grantTrainingXp(ctx, m, 'armor_use', xp);
          }
        }

        // Sparring injury roll
        const w1 = weaponOf(entities, registry, m1);
        const w2 = weaponOf(entities, registry, m2);
        const isTrain1 = (w1?.weaponDef as { training?: boolean } | undefined)?.training === true;
        const isTrain2 = (w2?.weaponDef as { training?: boolean } | undefined)?.training === true;

        if (!isTrain1 && !isTrain2) {
          if (rng.int(0, 999) < SPAR_INJURY_PERMILLE) {
            const defender = rng.int(0, 1) === 0 ? m1 : m2;
            const attacker = defender === m1 ? m2 : m1;
            const b = entities.get(defender, C.Body);
            if (b) {
              const nonDestroyed: number[] = [];
              for (let i = 0; i < b.parts.length; i++) {
                if (!b.parts[i]?.destroyed) nonDestroyed.push(i);
              }
              if (nonDestroyed.length > 0) {
                const partIdx = nonDestroyed[rng.int(0, nonDestroyed.length - 1)] as number;
                const slotName = BODY_SLOTS[partIdx] as BodySlot;
                const weaponEntityId = weaponOf(entities, registry, attacker)?.item ?? 0;
                ctx.emit({
                  type: 'DamageDealt',
                  defenderId: defender,
                  part: slotName,
                  damageType: 'blunt',
                  amount: SPAR_BRUISE_DAMAGE, // light bruise
                  attackerId: attacker,
                  weaponId: weaponEntityId,
                });
              }
            }
          }
        }

        ctx.emit({ type: 'TrainingSession', squadId, members: [m1, m2] });
      }
    }

    // Process solo: the odd one out, then every channel holder (its weapon skill is runecraft).
    const soloDrill = (m: EntityId): void => {
      const nextTick = sessionEnds.get(m) ?? 0;
      if (ctx.tick >= nextTick) {
        sessionEnds.set(m, ctx.tick + SPAR_TICKS);
        const soloXp = sessionXp(hasWarden(ctx), true);

        const w = weaponOf(entities, registry, m);
        if (w) {
          grantTrainingXp(ctx, m, w.weaponDef.skill, soloXp);
        }
        grantTrainingXp(ctx, m, 'dodge', soloXp);

        const equip = entities.get(m, C.Equipment);
        if (shieldOf(entities, registry, m) !== 0) {
          grantTrainingXp(ctx, m, 'shield', soloXp);
        }
        if (equip && Object.values(equip.armor).some((id) => id !== 0)) {
          grantTrainingXp(ctx, m, 'armor_use', soloXp);
        }

        ctx.emit({ type: 'TrainingSession', squadId, members: [m] });
      }
    };
    if (solo !== undefined) soloDrill(solo);
    for (const m of channelHolders.slice().sort((a, b) => a - b)) soloDrill(m);
  }
}
