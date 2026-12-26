/**
 * What a people who hold a place do on the small map (`02-systems/27-sorties.md` § The fight, *A people*): two keep watch, an
 * alarm wakes the rest and brings them to the gap, each keeps to his post, and whom they fell they bind and drag off. Whom they go
 * for, how they strike, and when they break and run are 18's and 16's.
 */

import { C, type Hostile } from '@core/components';
import type { RngStream } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import { LOOK_TICKS, RISE_TICKS, SEEN_METAL, SEEN_SOFT, SEIZE_TICKS, WATCH_DOZES, WATCH_TILES } from '@systems/sorties/fight';
import type { PartyHost } from './pocket-party';

/** What they need to know of the party, and what they do to it. */
export interface GarrisonHost {
  /** Whether a dwarf wears metal. */
  metal(id: EntityId): boolean;
  /** One of them has seen a dwarf. */
  alarm(id: EntityId, by: EntityId): void;
  /** Whether one on the walk of a hold sees down to a tile. */
  overlooks(from: TileIndex, to: TileIndex): boolean;
  /** The party's fallen who are in nobody's arms. */
  lying(): EntityId[];
  seize(id: EntityId, by: EntityId): void;
  wake(id: EntityId, by: EntityId): void;
}

/** How far within a gap those stand who are called to it. */
const GAP_TILES = 3;
/** How near a fallen dwarf one is who leaves the fight to bind him. */
const BIND_NEAR_TILES = 8;

export class GarrisonConduct {
  /** On watch, and has seen nothing yet. */
  readonly unaware = new Set<EntityId>();
  /** One of them has called the others. */
  alarmed = false;
  /** Archers on the walk of a hold (`pocket-hold.ts`): they keep up there, whoever falls below. */
  readonly aloft = new Set<EntityId>();
  private readonly rising = new Map<EntityId, { readonly at: number; readonly by: EntityId }>();
  private readonly seizing = new Map<EntityId, { readonly who: EntityId; until: number }>();
  private readonly members: readonly EntityId[];

  constructor(private readonly host: PartyHost, private readonly rng: RngStream, readonly asleep: Set<EntityId>, private readonly party: GarrisonHost) {
    this.members = host.holders.filter((id) => this.hostile(id)?.post !== undefined);
    const resting = this.members.some((id) => asleep.has(id));
    for (const id of this.members) {
      const h = this.hostile(id) as Hostile;
      if (h.behaviorState !== 'watch') continue;
      h.quiet = true;
      if (resting && rng.chance(WATCH_DOZES)) {
        h.behaviorState = 'asleep';
        asleep.add(id);
        host.note('dozes', { who: id, what: this.speciesOf(id) });
      } else this.unaware.add(id);
    }
  }

  step(seen: boolean): void {
    if (this.members.length === 0) return;
    if (!seen) return this.look();
    if (!this.alarmed) {
      const { combat } = this.host.game.world.services;
      const first = this.host.standing().find((id) => (combat?.targetOf(id) ?? 0) !== 0);
      if (first !== undefined) this.party.alarm(first, combat?.targetOf(first) ?? 0);
    }
    for (const [id, up] of [...this.rising]) {
      if (this.host.ticks < up.at) continue;
      this.rising.delete(id);
      this.party.wake(id, up.by);
    }
    if (!this.host.broke) this.keepPosts();
  }

  /** 27 § The fight, *The watch*: each looks about now and then at every dwarf near him in sight, in id order, until he makes one out. */
  private look(): void {
    const { ticks, game } = this.host;
    for (const id of this.unaware) {
      if (ticks % LOOK_TICKS !== id % LOOK_TICKS) continue;
      const at = this.at(id);
      for (const dwarf of this.host.onFeet()) {
        const far = this.apart(at, this.at(dwarf));
        if (far > WATCH_TILES || !(game.world.readers.pathing.lineOfSight(at, this.at(dwarf)) || this.party.overlooks(at, this.at(dwarf)))) continue;
        const shows = this.party.metal(dwarf) ? SEEN_METAL : SEEN_SOFT;
        if (!this.rng.chance(Math.floor((shows * (WATCH_TILES + 1 - Math.max(1, far))) / WATCH_TILES))) continue;
        this.party.alarm(id, dwarf);
        return;
      }
    }
  }

  /** The alarm: who is awake stands to, who sleeps gets up in his own time, and those who fight hand to hand come to the gap the party is nearest to. */
  toArms(first: EntityId, by: EntityId): void {
    if (this.members.length === 0 || this.alarmed) return;
    this.alarmed = true;
    this.host.note('alarm', { who: first, by, what: this.speciesOf(first) });
    for (const id of this.unaware) {
      const h = this.hostile(id);
      if (h === undefined) continue;
      h.behaviorState = 'garrison';
      delete h.quiet;
    }
    this.unaware.clear();
    for (const id of this.members) {
      if (!this.asleep.has(id)) continue;
      delete this.hostile(id)?.quiet;
      this.rising.set(id, { at: this.host.ticks + this.rng.int(...RISE_TICKS), by });
    }
    this.standTo(this.at(by));
  }

  /** Those who fight hand to hand gather within the gap that is nearest to a tile. */
  standTo(foe: TileIndex): void {
    const { map, pathing } = this.host.game;
    const { gaps = [], goal } = this.host.ground;
    const gap = gaps.slice().sort((a, b) => this.apart(a, foe) - this.apart(b, foe) || a - b)[0];
    if (gap === undefined) return;
    const inside: TileIndex[] = [];
    for (let dy = -GAP_TILES; dy <= GAP_TILES; dy += 1) {
      for (let dx = -GAP_TILES; dx <= GAP_TILES; dx += 1) {
        const t = map.offset(gap, dx, dy, 0);
        if (t >= 0 && pathing.graph.passable(t, 'walker') && this.apart(t, goal) < this.apart(gap, goal) && this.host.game.world.readers.pathing.lineOfSight(t, gap)) inside.push(t);
      }
    }
    inside.sort((a, b) => this.apart(a, gap) - this.apart(b, gap) || a - b);
    if (inside.length === 0) return;
    let [k, below] = [0, 0];
    for (const id of this.members) {
      const h = this.hostile(id);
      if (h?.post === undefined) continue;
      if (h.role !== 'warriors') {
        // One who shoots stays where he is, but nobody can shoot from another level: who sleeps above comes down.
        const { posts } = this.host.ground;
        if (map.zOf(h.post.tile) !== map.zOf(gap)) h.post = { ...h.post, tile: posts[below++ % posts.length] as TileIndex };
        continue;
      }
      h.post = { ...h.post, tile: inside[k % inside.length] as TileIndex };
      k += 1;
    }
  }

  /** They want their prisoners alive: nobody strikes one who has fallen, and one of those near binds him. With nobody to bind and no foe each is at his post. */
  private keepPosts(): void {
    const { combat } = this.host.game.world.services;
    const { entities } = this.host.game.world;
    const fallen = this.party.lying();
    const taken = new Set([...this.seizing.values()].map((s) => s.who));
    for (const id of this.host.standing()) {
      const h = this.hostile(id);
      if (h?.post === undefined || this.aloft.has(id) || this.asleep.has(id) || h.behaviorState === 'flee' || h.nerveLost === true) {
        this.seizing.delete(id);
        continue;
      }
      const foe = combat?.targetOf(id) ?? 0;
      if (foe !== 0 && entities.get(foe, C.Body)?.conscious === false) combat?.clearTarget(id);
      const had = this.seizing.get(id);
      if (had !== undefined) {
        if (fallen.includes(had.who)) this.bind(id, h, had);
        else this.free(id, h);
        continue;
      }
      const fights = (combat?.targetOf(id) ?? 0) !== 0;
      const { tile, reach } = h.post;
      const who = fallen.filter((d) => !taken.has(d) && this.apart(this.at(d), tile) <= reach && (!fights || (this.apart(this.at(d), this.at(id)) <= BIND_NEAR_TILES && !this.beset(id))))
        .sort((a, b) => this.apart(this.at(a), this.at(id)) - this.apart(this.at(b), this.at(id)) || a - b)[0];
      if (who !== undefined) {
        taken.add(who);
        const work = { who, until: -1 };
        this.seizing.set(id, work);
        h.behaviorState = 'bind';
        h.wakesNear = false;
        combat?.clearTarget(id);
        this.bind(id, h, work);
      } else if (!fights && this.at(id) !== tile) this.walk(id, tile);
    }
  }

  private bind(id: EntityId, h: Hostile, work: { readonly who: EntityId; until: number }): void {
    if (this.apart(this.at(id), this.at(work.who)) > 1) {
      work.until = -1;
      this.walk(id, this.at(work.who));
    } else if (work.until < 0) {
      work.until = this.host.ticks + SEIZE_TICKS;
      this.host.game.movement.stopWalking(id);
    } else if (this.host.ticks >= work.until) {
      this.free(id, h);
      this.party.seize(work.who, id);
    }
  }

  private free(id: EntityId, h: Hostile): void {
    this.seizing.delete(id);
    if (h.behaviorState === 'bind') h.behaviorState = 'garrison';
  }

  /** One who is struck at his work leaves it. */
  struck(id: EntityId): void {
    const h = this.hostile(id);
    if (h !== undefined && this.seizing.has(id)) this.free(id, h);
  }

  /** Whether one of the party is up beside him. */
  private beset(id: EntityId): boolean {
    return this.host.onFeet().some((d) => this.apart(this.at(d), this.at(id)) <= 1);
  }

  private speciesOf(id: EntityId): string {
    return this.host.holderOf(id)?.species ?? '';
  }

  private hostile(id: EntityId): Hostile | undefined {
    return this.host.game.world.entities.get(id, C.Hostile);
  }

  private at(id: EntityId): TileIndex {
    return this.host.game.movement.tileOf(id);
  }

  private apart(a: TileIndex, b: TileIndex): number {
    const { map } = this.host.game;
    return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
  }

  private walk(id: EntityId, tile: TileIndex): void {
    const { game } = this.host;
    game.movement.walkTo(id, tile, 'combat', { tick: game.tick, emit: (e) => { game.world.emit(e); } });
  }
}
