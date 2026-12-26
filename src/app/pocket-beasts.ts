/** What a great beast does on its own ground and nowhere else, and what a place has for whoever comes there: `02-systems/27-sorties.md` § The fight, *At home* and *What the place has for them*. */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { PocketWork } from '@core/pocket';
import { RngStream, seedFor } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import { blowPast } from '@systems/combat/melee';
import { addEffect, putToFlight } from '@systems/magic/cast';
import { skillLevel } from '@systems/magic/rune';
import { GROUND_PERILS, HOME_TRAITS, type HomeTrait } from '@systems/sorties/fight';
import { TOP } from '@systems/sorties/ground-cave';
import { BARROW_KEEPER } from '@systems/threats/barrow-keeper';
import type { PartyHost } from './pocket-party';

/** The skills of whoever has stood in a fight before. */
const ARMS = ['axe', 'sword', 'hammer', 'mace', 'spear', 'dagger', 'pick', 'bow', 'crossbow', 'sling', 'unarmed'] as const;
/** Half his pace. */
const SLOWED = 50;

export class BeastsAtHome {
  private readonly rng: RngStream;
  /** The next tick each may do it, once it has seen one of them. */
  private readonly next = new Map<EntityId, number>();

  /** Since the last stones fell: ticks of fighting under the roof, for each of the party in metal. */
  private noise = 0;
  /** The kinds that have done it once. */
  private readonly told = new Set<string>();

  constructor(private readonly host: PartyHost) {
    this.rng = new RngStream(seedFor(host.input.seed, 'at_home'));
  }

  step(): void {
    // It wakes to a thief no better than it ever did: he is away with what he holds.
    if (this.host.input.way === 'sneak') return;
    for (const id of this.host.standing()) {
      const holder = this.host.holderOf(id);
      const trait = holder?.kind !== 'beast' ? undefined : holder.great === true ? HOME_TRAITS[holder.species] : holder.species === BARROW_KEEPER ? this.cold : undefined;
      if (trait === undefined || this.host.game.world.entities.get(id, C.Hostile)?.behaviorState === 'asleep') continue;
      if ((this.next.get(id) ?? 0) > this.host.ticks) continue;
      const hit = this.reached(id, trait);
      if (hit.length === 0) continue;
      this.next.set(id, this.host.ticks + trait.every);
      const what = holder?.species ?? '';
      if (!this.told.has(what)) this.host.note('at_home', { by: id, what, n: hit.length });
      this.told.add(what);
      for (const who of hit) this.feel(who, id, trait);
    }
  }

  /** Metal rings in a cave: a fight in it brings stones down from the roof, on friend and foe. */
  roof(metal: (id: EntityId) => boolean): void {
    if (this.host.input.ground.kind !== 'cave') return;
    const { map } = this.host.game;
    const under = (id: EntityId): boolean => map.zOf(this.at(id)) !== TOP;
    const some = this.host.onFeet().filter(under);
    this.noise += some.filter(metal).length;
    if (this.noise < GROUND_PERILS.roof.noise * (this.along('miner') ? GROUND_PERILS.roof.miner : 1)) return;
    this.noise = 0;
    const mark = this.at(this.rng.pick(some));
    const near = (id: EntityId): boolean => map.zOf(this.at(id)) === map.zOf(mark) && Math.max(Math.abs(map.xOf(this.at(id)) - map.xOf(mark)), Math.abs(map.yOf(this.at(id)) - map.yOf(mark))) <= 1;
    const hit = [...some, ...this.host.standing()].filter(near);
    if (!this.told.has('roof')) this.host.note('at_home', { what: 'roof', n: hit.length });
    this.told.add('roof');
    for (const who of hit) this.feel(who, 0, { shape: 'round', reach: 1, type: 'blunt', through: 100, ...GROUND_PERILS.roof });
  }

  private along(work: PocketWork): boolean {
    return (this.host.input.party.works ?? []).some((w) => w.work === work);
  }

  /** What the dead of a mound do: a medic along has something hot for whoever they have chilled. */
  private get cold(): HomeTrait {
    const { trait, medic } = GROUND_PERILS.cold;
    return this.along('medic') ? { ...trait, damage: ((trait.damage ?? 0) * medic) / 100 } : trait;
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

  private feel(who: EntityId, by: EntityId, trait: Omit<HomeTrait, 'every'>): void {
    const { world, registry, tick } = this.host.game;
    const { entities } = world;
    const { damage, type = 'blunt', through = type === 'blunt' ? 25 : 0, breath, reels, slows, scares } = trait;
    const ctx = { world, registry, tick, emit: (e: GameEvent) => { world.emit(e); } };
    if (damage !== undefined) blowPast(ctx, this.rng, who, by, { damage: breath === true && (entities.get(who, C.Equipment)?.shield ?? 0) !== 0 ? damage / 2 : damage, type, through });
    const soldier = entities.get(who, C.Soldier);
    if (reels !== undefined && soldier !== undefined) soldier.cooldownUntil = Math.max(soldier.cooldownUntil, tick + reels);
    if (slows !== undefined) addEffect(entities, who, { kind: 'slow', value: SLOWED, until: tick + slows, sourceId: by }, registry);
    if (scares !== undefined && ARMS.every((skill) => skillLevel(entities, registry, who, skill) <= scares.level)) putToFlight(ctx, who, by, scares.ticks);
  }
}
