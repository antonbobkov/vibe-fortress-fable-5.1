/** What a great beast does on its own ground and nowhere else: `02-systems/27-sorties.md` § The fight, *At home*. */

import { C } from '@core/components';
import { RngStream, seedFor } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import { afterToughness, armorReduction, getAttribute, throughEnchantedArmor, weightedPickPart, type BodyPlanRow } from '@systems/combat/melee';
import { addEffect } from '@systems/magic/cast';
import { skillLevel } from '@systems/magic/rune';
import { HOME_TRAITS, type HomeTrait } from '@systems/sorties/fight';
import type { PartyHost } from './pocket-party';

/** The skills of whoever has stood in a fight before. */
const ARMS = ['axe', 'sword', 'hammer', 'mace', 'spear', 'dagger', 'pick', 'bow', 'crossbow', 'sling', 'unarmed'] as const;
/** Half his pace. */
const SLOWED = 50;

export class BeastsAtHome {
  private readonly rng: RngStream;
  /** The next tick each may do it, once it has seen one of them. */
  private readonly next = new Map<EntityId, number>();

  /** Those that have done it once. */
  private readonly told = new Set<EntityId>();

  constructor(private readonly host: PartyHost) {
    this.rng = new RngStream(seedFor(host.input.seed, 'at_home'));
  }

  step(): void {
    // It wakes to a thief no better than it ever did: he is away with what he holds.
    if (this.host.input.way === 'sneak') return;
    for (const id of this.host.standing()) {
      const holder = this.host.holderOf(id);
      const trait = holder?.kind === 'beast' && holder.great === true ? HOME_TRAITS[holder.species] : undefined;
      if (trait === undefined || this.host.game.world.entities.get(id, C.Hostile)?.behaviorState === 'asleep') continue;
      if ((this.next.get(id) ?? 0) > this.host.ticks) continue;
      const hit = this.reached(id, trait);
      if (hit.length === 0) continue;
      this.next.set(id, this.host.ticks + trait.every);
      if (!this.told.has(id)) this.host.note('at_home', { by: id, what: holder?.species ?? '', n: hit.length });
      this.told.add(id);
      for (const who of hit) this.feel(who, id, trait);
    }
  }

  private at(id: EntityId): TileIndex {
    return this.host.game.movement.tileOf(id);
  }

  /** Whom it comes to: nobody when there is none in reach and in sight. */
  private reached(id: EntityId, { shape, reach }: HomeTrait): EntityId[] {
    const { map, world } = this.host.game;
    const from = this.at(id);
    const [x, y, z] = [map.xOf(from), map.yOf(from), map.zOf(from)];
    const near = this.host.onFeet().map((who) => {
      const tile = this.at(who);
      return { who, tile, dx: map.xOf(tile) - x, dy: map.yOf(tile) - y };
    }).filter(({ tile, dx, dy }) => map.zOf(tile) === z && Math.max(Math.abs(dx), Math.abs(dy)) <= reach && world.readers.pathing.lineOfSight(from, tile))
      .sort((a, b) => Math.max(Math.abs(a.dx), Math.abs(a.dy)) - Math.max(Math.abs(b.dx), Math.abs(b.dy)) || a.who - b.who);
    const mark = near[0];
    if (mark === undefined || shape === 'round') return near.map((n) => n.who);
    // On the line through the nearest, or a step beside it.
    const long = Math.max(Math.abs(mark.dx), Math.abs(mark.dy));
    return near.filter(({ dx, dy }) => dx * mark.dx + dy * mark.dy > 0 && Math.abs(dx * mark.dy - dy * mark.dx) <= long).map((n) => n.who);
  }

  private feel(who: EntityId, by: EntityId, trait: HomeTrait): void {
    const { world, registry, tick } = this.host.game;
    const { entities } = world;
    const { damage, type = 'blunt', through = type === 'blunt' ? 25 : 0, breath, reels, slows, scares } = trait;
    if (damage !== undefined) {
      const species = registry.table<{ id: string; plan: string }>('creatures').byIndex(entities.get(who, C.Creature)?.species ?? 0);
      const plan = registry.table<BodyPlanRow>('bodyPlans').byId(species?.plan ?? '');
      const part = plan === undefined ? 'torso' : weightedPickPart(this.rng, plan, entities.get(who, C.Body), false);
      const raw = breath === true && (entities.get(who, C.Equipment)?.shield ?? 0) !== 0 ? damage / 2 : damage;
      const past = Math.max((raw * through) / 100, raw - armorReduction(entities, registry, who, part, type, tick));
      const amount = afterToughness(throughEnchantedArmor(entities, registry, who, part, type, past), getAttribute(entities, who, 'tou'));
      if (amount > 0) world.emit({ type: 'DamageDealt', defenderId: who, part, damageType: type, amount, attackerId: by, weaponId: 0 });
    }
    const soldier = entities.get(who, C.Soldier);
    if (reels !== undefined && soldier !== undefined) soldier.cooldownUntil = Math.max(soldier.cooldownUntil, tick + reels);
    if (slows !== undefined) addEffect(entities, who, { kind: 'slow', value: SLOWED, until: tick + slows, sourceId: by }, registry);
    if (scares !== undefined && ARMS.every((skill) => skillLevel(entities, registry, who, skill) <= scares.level)) {
      if (addEffect(entities, who, { kind: 'flee', value: 1, until: tick + scares.ticks, sourceId: by }, registry)) world.emit({ type: 'PutToFlight', id: who, sourceId: by });
    }
  }
}
