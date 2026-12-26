/**
 * A goblin hold on the small map (`02-systems/27-sorties.md` § The fight, *The hold*): how the party is through its gate or
 * over its wall, and what its people do besides what every garrison does (`pocket-garrison.ts`). The archers on the walk
 * shoot down from the gaps of the battlements by 16's own rule and go along the wall for a better place; the trollkin are let
 * out of their pen; and whoever has had enough runs by a little door in the north.
 */

import { C, type Hostile } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { PocketMeans } from '@core/pocket';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { lineOfSightRanged } from '@systems/combat/ranged';
import {
  HEW_GATE, HOLD_BREAK_PERCENT, HOLD_HALL_GUARD, DIG_MINER, KEG_FUSE_TICKS, KEG_SET_TICKS, PEN_TICKS, ROPE_CLEAR_TILES, ROPE_TICKS, ROPE_WAIT_TICKS, WALK_IDLE_TICKS, WALK_LOOK_TICKS, WALK_NEAR_TILES, WALK_SHOT_TILES,
} from '@systems/sorties/fight';
import type { HoldWays } from '@systems/sorties/ground-hold';
import { shake } from '@systems/threats/morale';
import { BLAST_KNOCK_RADIUS, BLAST_WOUND_PERCENT } from '@systems/terrain/constants';
import { knockDown, woundHeavily } from '@systems/terrain/blast';
import type { GarrisonConduct } from './pocket-garrison';
import type { PartyHost } from './pocket-party';
import type { RngStream } from '@core/rng';

/** What the hold needs of the party's conduct. */
export interface HoldParty {
  readonly garrison: GarrisonConduct;
  /** Those who came to fight and are on their feet. */
  fighters(): EntityId[];
  hurt(id: EntityId): boolean;
  miner(): EntityId | undefined;
  send(id: EntityId, tile: TileIndex): void;
  /** They are seen from the wall. */
  spotted(by: EntityId, dwarf: EntityId): void;
  /** There is a way in where there was none. */
  opened(): void;
}

/** How wide the wounds of a keg go from the middle of the gate. */
const KEG_TILES = 2;
/** The steps from one place to the next of the round on the wall, and how long one looks out there. */
const ROUND_STEP = 7;
const ROUND_LOOKS = 12;
/** How many hew at the gate at once. */
const HEWERS = 3;
/** How far along the wall an archer looks for a better place. */
const WALK_SEARCH_TILES = 12;
const SQUAD_LOOK_TICKS = 20;

export class HoldConduct {
  /** The party has yet to be through the gate, or over the wall. */
  shut = true;
  private readonly means: PocketMeans;
  private readonly archers: readonly EntityId[];
  private readonly beasts: readonly EntityId[];
  /** The walk is theirs to clear, and to shoot down from when it is clear: every squad but the first who strike. */
  private readonly walkers: readonly EntityId[];
  /** The keg: who has it, or where it lies since he fell. */
  private keg: { bearer: EntityId; lies: TileIndex; until: number; lit: boolean } | null = null;
  private hewn = 0;
  private rope: { since: number; until: number; who: EntityId } | null = null;
  private alarmedAt = -1;
  private penned = true;
  private posternShut = true;
  private walkTold = false;
  private breaks = false;
  /** The squads that are after those on the walk. */
  private climbers: ReadonlySet<EntityId> = new Set();
  /** Of an archer: since when he has had no mark. */
  private readonly idle = new Map<EntityId, number>();
  private readonly rounds = new Map<EntityId, { at: number; until: number }>();
  /** Archers who have a dwarf at their throat: they are 18's. */
  private readonly down = new Set<EntityId>();

  constructor(private readonly host: PartyHost, private readonly ways: HoldWays, private readonly rng: RngStream, private readonly party: HoldParty) {
    this.means = host.input.means ?? 'axes';
    const at = (where: string): EntityId[] => host.holders.filter((id) => { const h = host.holderOf(id); return h?.kind === 'raider' && h.at === where; });
    this.archers = at('walk');
    this.beasts = at('pen');
    const strikers = (id: EntityId): number => (host.game.world.entities.get(id, C.Squad)?.members ?? []).filter((m) => !this.shoots(m)).length;
    const first = [...host.squads].sort((a, b) => strikers(b) - strikers(a) || a - b)[0];
    this.walkers = host.squads.filter((id) => id !== first);
    // Nobody is at home: the gate stands open.
    if (host.holders.length === 0) {
      this.shut = false;
      this.open(ways.gate.tiles);
    }
    const { round } = ways;
    this.archers.forEach((id, k) => { this.rounds.set(id, { at: Math.floor((k * round.length) / this.archers.length), until: 0 }); });
  }

  // ---------- the party before the wall ----------

  /** One tick of the party's work at a wall that is still shut; it has gathered. */
  work(): void {
    if (!this.shut) return;
    if (this.means === 'ropes') return this.climb();
    const first = this.party.fighters()[0];
    if (this.alarmedAt < 0 && first !== undefined) this.party.spotted(this.archers.find((id) => this.up(id)) ?? this.host.standing()[0] ?? 0, first);
    if (this.means === 'axes') this.hew();
    else this.carryKeg();
  }

  private fit(): EntityId[] {
    return this.party.fighters().filter((id) => !this.party.hurt(id));
  }

  /** One runs with it to the gate, sets it, lights it and runs; the rest wait out of bowshot. When he falls another takes it up. */
  private carryKeg(): void {
    const { ticks, ground } = this.host;
    const { gate } = this.ways;
    const swift = (id: EntityId): number => this.host.game.world.entities.get(id, C.Attributes)?.agi ?? 0;
    if (this.keg === null) {
      const bearer = this.fit().sort((a, b) => swift(b) - swift(a) || a - b)[0];
      if (bearer !== undefined) this.keg = { bearer, lies: -1, until: -1, lit: false };
      return;
    }
    const { keg } = this;
    if (keg.lit) {
      if (ticks >= keg.until) this.blow(keg.bearer);
      else if (this.up(keg.bearer)) this.party.send(keg.bearer, ground.way.at(-1) as TileIndex);
      return;
    }
    if (!this.up(keg.bearer)) {
      if (keg.lies < 0) keg.lies = this.at(keg.bearer);
      keg.until = -1;
      const next = (this.fit().length > 0 ? this.fit() : this.party.fighters()).sort((a, b) => this.apart(this.at(a), keg.lies) - this.apart(this.at(b), keg.lies) || a - b)[0];
      if (next === undefined) return;
      if (this.apart(this.at(next), keg.lies) > 1) return this.party.send(next, keg.lies);
      this.host.note('keg_up', { who: next, by: keg.bearer });
      this.keg = { bearer: next, lies: -1, until: -1, lit: false };
      return;
    }
    const spot = gate.stand[1] as TileIndex;
    if (this.at(keg.bearer) !== spot) {
      keg.until = -1;
      this.party.send(keg.bearer, spot);
    } else if (keg.until < 0) keg.until = ticks + KEG_SET_TICKS;
    else if (ticks >= keg.until) {
      keg.lit = true;
      keg.until = ticks + KEG_FUSE_TICKS;
    }
  }

  /** The gate goes up, and the walk over it, with all who stand about it. */
  private blow(by: EntityId): void {
    const { game } = this.host;
    const { entities } = game.world;
    const middle = this.ways.gate.tiles[4] as TileIndex;
    const ctx = this.ctx();
    const near = [...this.host.standing(), ...this.host.onFeet()].filter((id) => game.map.zOf(this.at(id)) === game.map.zOf(middle));
    const under = near.filter((id) => this.apart(this.at(id), middle) <= KEG_TILES);
    for (const id of under) woundHeavily(ctx, id, BLAST_WOUND_PERCENT);
    for (const id of near) if (!under.includes(id) && this.apart(this.at(id), middle) <= KEG_TILES + BLAST_KNOCK_RADIUS) knockDown(ctx, this.rng, id);
    const above = [...this.host.standing()].filter((id) => this.ways.gate.over.includes(this.at(id)));
    this.open(this.ways.gate.tiles);
    const { terrain } = game.world.services;
    for (const t of this.ways.gate.over) terrain.setKind(t, TileKind.Open, 0);
    for (const id of above) game.movement.fall(id, ctx);
    game.world.emit({ type: 'Blasted', tile: middle, tiles: [...this.ways.gate.tiles], kegs: 1, cause: this.means === 'burst_rune' ? 'rune' : 'charge', byId: by });
    const ours = new Set(this.host.people);
    this.through(by, new Set([...under.filter((id) => !ours.has(id)), ...above]).size);
    for (const id of this.archers) if (entities.alive(id)) this.idle.delete(id);
  }

  /** Three at a time, and the miner, under the archers all the while. */
  private hew(): void {
    const { stand } = this.ways.gate;
    const miner = this.party.miner();
    const crew = this.fit().filter((id) => !this.shoots(id)).sort((a, b) => a - b).slice(0, HEWERS - (miner === undefined ? 0 : 1));
    if (miner !== undefined && this.up(miner)) crew.push(miner);
    crew.forEach((id, k) => {
      const spot = stand[k % stand.length] as TileIndex;
      if (this.at(id) !== spot) this.party.send(id, spot);
      else this.hewn += id === miner ? DIG_MINER : 1;
    });
    if (this.hewn < HEW_GATE || crew[0] === undefined) return;
    this.open(this.ways.gate.tiles);
    this.through(crew[0], 0);
  }

  private through(who: EntityId, n: number): void {
    this.shut = false;
    this.host.note('gate', { who, what: this.means, n });
    this.party.opened();
  }

  /** They lie in the grass till the round has gone by, and go up by their ropes one after another. */
  private climb(): void {
    const { ticks, game } = this.host;
    const { rope } = this.ways;
    this.rope ??= { since: ticks, until: -1, who: 0 };
    if (this.rope.until < 0) {
      const by = this.host.standing().some((id) => this.party.garrison.unaware.has(id) && game.map.zOf(this.at(id)) === game.map.zOf(rope.top) && this.apart(this.at(id), rope.top) < ROPE_CLEAR_TILES);
      if (by && ticks - this.rope.since < ROPE_WAIT_TICKS) return;
      const who = this.fit().sort((a, b) => this.apart(this.at(a), rope.foot) - this.apart(this.at(b), rope.foot) || a - b)[0];
      if (who === undefined) return;
      this.rope = { ...this.rope, who, until: ticks + ROPE_TICKS };
    }
    if (ticks < this.rope.until) return;
    const { terrain } = game.world.services;
    terrain.setKind(rope.over, TileKind.Open, 0);
    terrain.setKind(rope.tile, TileKind.Ramp, game.map.materialAt(rope.tile));
    this.shut = false;
    this.host.note('over', { who: this.rope.who, n: this.party.fighters().length });
    this.party.opened();
  }

  private open(tiles: readonly TileIndex[]): void {
    const { map, world } = this.host.game;
    const { terrain } = world.services;
    for (const t of tiles) {
      terrain.setKind(t, TileKind.Floor, map.materialAt(map.offset(t, 0, 0, -1)));
      terrain.setFlag(t, TileFlag.Outdoor, true);
      terrain.setFlag(t, TileFlag.Discovered, true);
    }
  }

  // ---------- its people ----------

  /** One tick of theirs, whatever the party is at. */
  step(fighting: boolean): void {
    const { host } = this;
    const { garrison } = this.party;
    if (!garrison.alarmed) return this.goRound();
    if (this.alarmedAt < 0) {
      this.alarmedAt = host.ticks;
      // To a storm they stand behind the gate, wherever it comes from; the beasts wait for their keepers.
      if (this.shut) garrison.standTo(this.ways.gate.inside);
      // Their captain is among them; his second keeps the hall.
      const captain = host.holders.find((id) => { const h = host.holderOf(id); return h?.kind === 'raider' && h.captain; });
      if (captain !== undefined && !garrison.asleep.has(captain)) this.post(captain, this.ways.gate.inside);
      for (const id of this.beasts) this.post(id, this.at(id));
      this.keepHall();
    }
    this.loseHeart();
    if (this.penned && host.ticks >= this.alarmedAt + PEN_TICKS) {
      this.penned = false;
      const out = this.beasts.filter((id) => this.up(id));
      if (out.length > 0) {
        this.open(this.ways.bars);
        for (const id of out) this.post(id, host.ground.goal);
        host.note('pen', { n: out.length, what: 'trollkin' });
      }
    }
    if (this.posternShut) {
      const runs = host.standing().find((id) => host.broke || this.hostile(id)?.behaviorState === 'flee');
      if (runs !== undefined) {
        this.posternShut = false;
        this.open(this.ways.postern);
        host.note('postern', { who: runs, what: host.holderOf(runs)?.species ?? '' });
      }
    }
    for (const id of this.archers) this.shootDown(id);
    if (fighting && !this.shut) this.clearWalk();
  }

  /** One in `HOLD_HALL_GUARD` of those with blades stays in the hall with the second captain; the party meets them there. */
  private keepHall(): void {
    const { host } = this;
    const blades = host.holders.filter((id) => { const h = host.holderOf(id); return h?.kind === 'raider' && h.role === 'warriors' && h.at !== 'gap' && !this.beasts.includes(id) && this.up(id); });
    const { map, pathing } = host.game;
    const seats: TileIndex[] = [];
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
      const t = map.offset(host.ground.goal, dx, dy, 0);
      if (t >= 0 && pathing.graph.passable(t, 'walker') && host.game.world.readers.pathing.lineOfSight(t, host.ground.goal)) seats.push(t);
    }
    blades.filter((_, k) => k % HOLD_HALL_GUARD === HOLD_HALL_GUARD - 1).forEach((id, k) => { if (seats.length > 0) this.post(id, seats[(k * 3) % seats.length] as TileIndex); });
  }

  /** They have a door at the back, and think of it sooner than raiders far from home do: they break when `HOLD_BREAK_PERCENT` of them are down. */
  private loseHeart(): void {
    const { host } = this;
    if (host.broke || this.breaks) return;
    if (host.standing().length * 100 > host.holders.length * (100 - HOLD_BREAK_PERCENT)) return;
    this.breaks = true;
    const partyId = host.holders.map((id) => this.hostile(id)?.partyId ?? 0).find((id) => id !== 0) ?? 0;
    const people = host.game.world.entities.get(partyId, C.Party);
    if (people !== undefined) shake(people, -100);
  }

  /** By night one after the other goes round on the wall and looks out. */
  private goRound(): void {
    const { round } = this.ways;
    for (const id of this.archers) {
      const way = this.rounds.get(id);
      if (way === undefined || !this.party.garrison.unaware.has(id) || this.hostile(id)?.behaviorState !== 'watch') continue;
      const next = round[way.at % round.length] as TileIndex;
      if (this.at(id) !== next) this.walk(id, next);
      else if (way.until === 0) way.until = this.host.ticks + ROUND_LOOKS;
      else if (this.host.ticks >= way.until) this.rounds.set(id, { at: way.at + ROUND_STEP, until: 0 });
      this.post(id, this.at(id));
    }
  }

  /** An archer on the walk has his mark below him from a gap of the battlements. With a dwarf up there beside him, or when all is lost, he does as any goblin does. */
  private shootDown(id: EntityId): void {
    const { garrison } = this.party;
    const { map, world } = this.host.game;
    const h = this.hostile(id);
    if (h === undefined || !this.up(id) || this.down.has(id) || h.behaviorState === 'asleep') return;
    const at = this.at(id);
    const dwarves = this.host.onFeet();
    if (this.host.broke || h.nerveLost === true || map.zOf(at) !== map.zOf(this.ways.round[0] as TileIndex) || dwarves.some((d) => map.zOf(this.at(d)) === map.zOf(at) && this.apart(this.at(d), at) <= WALK_NEAR_TILES)) {
      this.down.add(id);
      garrison.aloft.delete(id);
      h.behaviorState = 'garrison';
      delete h.wakesNear;
      this.post(id, at);
      return;
    }
    garrison.aloft.add(id);
    // 18 leaves him alone: he goes for nobody he would have to climb down to.
    h.behaviorState = 'watch';
    h.wakesNear = false;
    delete h.quiet;
    const { ticks } = this.host;
    if (ticks % WALK_LOOK_TICKS !== id % WALK_LOOK_TICKS) return;
    const { combat } = world.services;
    const marks = dwarves.map((d) => ({ d, tile: this.at(d) })).sort((a, b) => this.apart(a.tile, at) - this.apart(b.tile, at) || a.d - b.d);
    const mark = marks.find((m) => this.reaches(at, m.tile));
    if (mark !== undefined) {
      this.idle.delete(id);
      if (combat?.targetOf(id) !== mark.d) combat?.setTarget(id, mark.d);
      this.host.game.movement.stopWalking(id);
      return;
    }
    if ((combat?.targetOf(id) ?? 0) !== 0) combat?.clearTarget(id);
    const since = this.idle.get(id) ?? ticks;
    this.idle.set(id, since);
    if (ticks - since < WALK_IDLE_TICKS) return;
    this.idle.set(id, ticks);
    const taken = new Set(this.archers.filter((other) => other !== id && this.up(other)).map((other) => this.hostile(other)?.post?.tile ?? -1));
    const place = [...this.ways.gaps, ...this.ways.round].filter((t) => !taken.has(t) && map.kindAt(t) === TileKind.Floor && this.apart(t, at) <= WALK_SEARCH_TILES)
      .sort((a, b) => this.apart(a, at) - this.apart(b, at) || a - b).find((t) => marks.some((m) => this.reaches(t, m.tile)));
    if (place === undefined) return;
    this.post(id, place);
    this.walk(id, place);
  }

  /** The other squads' work, and everybody's when nobody is left in the yard: whoever is still up on the walk. */
  private clearWalk(): void {
    const { ticks, squads, ground } = this.host;
    if (ticks % SQUAD_LOOK_TICKS !== 0 || this.archers.length === 0) return;
    const { map, world } = this.host.game;
    const top = map.zOf(this.ways.round[0] as TileIndex);
    const left = this.archers.filter((id) => this.up(id) && map.zOf(this.at(id)) === top);
    const below = this.host.standing().some((id) => map.zOf(this.at(id)) !== top);
    if (left.length === 0 && !this.walkTold) {
      this.walkTold = true;
      this.host.note('walk');
      const over = this.ways.round.slice().sort((a, b) => this.apart(a, ground.goal) - this.apart(b, ground.goal) || a - b)[0] as TileIndex;
      for (const id of this.climbers) { const squad = world.entities.get(id, C.Squad); if (squad !== undefined) squad.station = squad.members.some((m) => this.up(m) && this.shoots(m)) ? over : ground.goal; }
    }
    this.climbers = new Set(left.length === 0 ? [] : squads.filter((id) => this.walkers.includes(id) || !below));
    for (const id of this.climbers) {
      const squad = world.entities.get(id, C.Squad);
      const from = squad?.members.find((m) => this.up(m));
      if (squad !== undefined && from !== undefined) squad.station = this.at([...left].sort((a, b) => this.apart(this.at(a), this.at(from)) - this.apart(this.at(b), this.at(from)) || a - b)[0] as EntityId);
    }
  }

  /** Whether a squad has a place of its own to go to while the others go elsewhere. */
  busy(squad: EntityId): boolean {
    return this.climbers.has(squad);
  }

  /** Whether one on the walk sees down to a tile. */
  reaches(from: TileIndex, to: TileIndex): boolean {
    const { map, world } = this.host.game;
    return map.zOf(from) !== map.zOf(to) && lineOfSightRanged(map, from, to, WALK_SHOT_TILES, world.readers.of<BuildingsReader>('14'));
  }

  // ---------- small things ----------

  private shoots(id: EntityId): boolean {
    const { entities } = this.host.game.world;
    return (entities.get(id, C.Equipment)?.quiver ?? 0) !== 0;
  }

  private post(id: EntityId, tile: TileIndex): void {
    const h = this.hostile(id);
    if (h?.post !== undefined) h.post = { ...h.post, tile };
  }

  private hostile(id: EntityId): Hostile | undefined {
    return this.host.game.world.entities.get(id, C.Hostile);
  }

  private up(id: EntityId): boolean {
    const { entities } = this.host.game.world;
    return id !== 0 && entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false;
  }

  private at(id: EntityId): TileIndex {
    return this.host.game.movement.tileOf(id);
  }

  private apart(a: TileIndex, b: TileIndex): number {
    const { map } = this.host.game;
    return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
  }

  private ctx(): { readonly world: PartyHost['game']['world']; readonly tick: number; readonly emit: PartyHost['game']['world']['emit'] } {
    const { game } = this.host;
    return { world: game.world, tick: game.tick, emit: (e) => { game.world.emit(e); } };
  }

  private walk(id: EntityId, tile: TileIndex): void {
    const { game } = this.host;
    game.movement.walkTo(id, tile, 'combat', this.ctx());
  }
}
