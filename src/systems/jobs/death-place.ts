/**
 * 11 § Blocking and retry, *Where one of us fell*: a place out of the hall where a beast killed a dwarf of the hall is kept in mind
 * while the beast, or another of its kind, is about there. Nobody is sent there to work, nor for the body, for some days at
 * most, or for as long as the player says so (`FetchDead`).
 */
import { C } from '@core/components';
import { FLUID_DEEP_LEVEL, TICKS_PER_DAY } from '@core/constants';
import { FluidType, TileFlag } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import type { ReaderSetLike, WorldLike } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { THREAT_RADIUS } from '@systems/dwarves/constants';
import { BEAST_ABOUT_TILES, BODY_TILES, DEATH_PLACE_TILES, DEATH_WAIT_DAYS, NEAR_HALL_TILES, SHORE_DAYS, SHORE_TILES } from './constants';

/** What the player said of a body: it is left till the beast has gone, or fetched all the same; `wait` takes either back. */
export type FetchDeadHow = 'leave' | 'now' | 'wait';

/** Those who come with a raid or a siege, or to rob, are no beasts: the alert, their party and 18's rules say who goes out to them. */
const PEOPLES: readonly string[] = ['hostile:gloam', 'hostile:hillfolk'];

/** Saved (`system-state.md` `JobsState`), in the order of the deaths. */
export interface DeathPlace {
  /** The dwarf who fell there. */
  readonly id: EntityId;
  readonly name: string;
  readonly tile: TileIndex;
  readonly since: Tick;
  /** The beast that killed the dwarf, its species and its faction then: another of them counts as it does. */
  readonly by: EntityId;
  readonly species: number;
  readonly faction: string;
  /** Something of the hall's stands close by: the body alone waits, and only while the beast is beside it. */
  readonly near?: true;
  /** What the player said; absent: nothing yet. */
  how?: 'leave' | 'now';
  /** The days are over with the beast still about, and the player has been told so. */
  told?: true;
}

/** A place as the panels and the log read it. */
export interface DeathView extends Readonly<DeathPlace> {
  /** The beast that is about there now, the killer first; 0 when none is. */
  readonly beast: EntityId;
  /** The tick at which work there goes on though the beast is about, and, with no word from the player, the body is fetched. */
  readonly until: Tick;
  /** Whether nobody is sent for the body now. */
  readonly waits: boolean;
}

type View = { readonly world: WorldLike; readonly readers: ReaderSetLike; readonly registry: Registry };

export class DeathPlaces {
  readonly list: DeathPlace[] = [];
  /** Which beast is about at a place, and the tiles kept from, asked once a tick. Derived. */
  private about: { tick: Tick; beasts: Map<EntityId, EntityId>; shut?: ((tile: TileIndex) => boolean) | null } = { tick: -1, beasts: new Map() };

  constructor(private readonly view: View) {}

  private get now(): Tick {
    return this.view.world.calendar.tick;
  }

  /** A dwarf of the hall has died: when a beast did it, the place is kept in mind. Whether it is. */
  note(event: GameEvent): boolean {
    const { entities } = this.view.world;
    const [id, tile, by] = [Number(event['id']), Number(event['tile'] ?? -1), Number(event['killerId'] ?? 0)];
    const beast = by === 0 ? undefined : entities.get(by, C.Creature);
    if (event['faction'] !== 'fortress' || Number(event['petOf'] ?? 0) !== 0 || !this.ours(event) || beast === undefined || !this.view.world.map.validIndex(tile)) return false;
    if (beast.faction !== 'wild' && beast.faction !== 'deep' && (!beast.faction.startsWith('hostile') || PEOPLES.includes(beast.faction))) return false;
    if (this.list.some((p) => p.id === id)) return false;
    this.list.push({
      id, name: String(event['name'] ?? ''), tile, since: this.now, by, species: beast.species, faction: beast.faction,
      ...(this.byTheHall(tile) ? { near: true as const } : {}),
    });
    this.about.tick = -1;
    return true;
  }

  private ours(event: GameEvent): boolean {
    return event['species'] === this.view.registry.table('creatures').index('dwarf');
  }

  private byTheHall(tile: TileIndex): boolean {
    if (!this.view.readers.has('14')) return false;
    const { map } = this.view.world;
    const buildings = this.view.readers.of<BuildingsReader>('14');
    const at = map.unpack(tile);
    for (let y = Math.max(0, at.y - NEAR_HALL_TILES); y <= Math.min(map.h - 1, at.y + NEAR_HALL_TILES); y += 1) {
      for (let x = Math.max(0, at.x - NEAR_HALL_TILES); x <= Math.min(map.w - 1, at.x + NEAR_HALL_TILES); x += 1) {
        if (buildings.at(map.index(x, y, at.z)) !== 0) return true;
      }
    }
    return false;
  }

  /** The beast that is about at a place: the killer, else the nearest of its kind; 0 for none. */
  beastAt(place: DeathPlace): EntityId {
    if (this.about.tick !== this.now) this.about = { tick: this.now, beasts: new Map() };
    const known = this.about.beasts.get(place.id);
    if (known !== undefined) return known;
    const { entities, map } = this.view.world;
    const at = map.unpack(place.tile);
    let best: EntityId = 0;
    let bestOff = Infinity;
    for (const id of entities.with(C.Creature)) {
      const c = entities.get(id, C.Creature);
      const p = entities.get(id, C.Position);
      if (c === undefined || p === undefined || c.species !== place.species || c.faction !== place.faction || (c.cagedIn ?? 0) !== 0) continue;
      const off = Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) + 2 * Math.abs(p.z - at.z);
      if (off > (place.near === true ? THREAT_RADIUS : BEAST_ABOUT_TILES) || (off >= bestOff && id !== place.by)) continue;
      best = id;
      if (id === place.by) break;
      bestOff = off;
    }
    this.about.beasts.set(place.id, best);
    return best;
  }

  private until(place: DeathPlace): Tick {
    return place.since + DEATH_WAIT_DAYS * TICKS_PER_DAY;
  }

  /** Whether nobody is sent for the body: while the beast is about, for some days, or as long as the player says so. */
  private bodyWaits(place: DeathPlace): boolean {
    return place.how !== 'now' && (place.how === 'leave' || this.now < this.until(place)) && this.beastAt(place) !== 0;
  }

  /** Whether nobody is sent to work round about: while the beast is about, for those days; not close by the hall. */
  private workWaits(place: DeathPlace): boolean {
    return place.near !== true && this.now < this.until(place) && this.beastAt(place) !== 0;
  }

  /** The killer, while it is one of the water (`amphibious` or `aquatic`) that killed within `SHORE_DAYS` and is about still; 0 for none. */
  private swimmer(place: DeathPlace): EntityId {
    if (this.now >= place.since + SHORE_DAYS * TICKS_PER_DAY) return 0;
    const { entities } = this.view.world;
    const cls = entities.get(place.by, C.Motion)?.movementClass;
    if ((cls !== 'amphibious' && cls !== 'aquatic') || (entities.get(place.by, C.Creature)?.cagedIn ?? 0) !== 0) return 0;
    return this.off(place.by, place.tile) <= BEAST_ABOUT_TILES ? place.by : 0;
  }

  /** How far a creature is from a tile, a level counting for two; Infinity off the map. */
  private off(id: EntityId, tile: TileIndex): number {
    const p = this.view.world.entities.get(id, C.Position);
    if (p === undefined) return Infinity;
    const at = this.view.world.map.unpack(tile);
    return Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) + 2 * Math.abs(p.z - at.z);
  }

  /** Whether a tile lies by the water such a killer may be in: work there waits, close by the hall too. */
  private shore(place: DeathPlace, tile: TileIndex): boolean {
    const beast = this.swimmer(place);
    if (beast === 0 || this.off(beast, tile) > BEAST_ABOUT_TILES) return false;
    const { map } = this.view.world;
    const [a, b] = [map.unpack(tile), map.unpack(place.tile)];
    if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) + 2 * Math.abs(a.z - b.z) > BEAST_ABOUT_TILES || !map.hasFlag(tile, TileFlag.Outdoor)) return false;
    // A bank lies one level above its water, or level with it.
    for (let z = a.z - 1; z <= a.z; z += 1) for (let y = a.y - SHORE_TILES; y <= a.y + SHORE_TILES; y += 1) for (let x = a.x - SHORE_TILES; x <= a.x + SHORE_TILES; x += 1) {
      if (!map.inBounds(x, y, z)) continue;
      const t = map.index(x, y, z);
      if (map.fluidLevelAt(t) >= FLUID_DEEP_LEVEL && map.fluidTypeAt(t) === FluidType.Water) return true;
    }
    return false;
  }

  /** Whether a place keeps the hall from a tile now. */
  private keeps(place: DeathPlace, tile: TileIndex): boolean {
    const { map } = this.view.world;
    if (!map.validIndex(tile)) return false;
    if (this.shore(place, tile)) return true;
    const [a, b] = [map.unpack(tile), map.unpack(place.tile)];
    const off = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    if (off > DEATH_PLACE_TILES || Math.abs(a.z - b.z) > 1) return false;
    return off <= BODY_TILES ? this.bodyWaits(place) : this.workWaits(place);
  }

  /** The place that keeps the hall from one of these tiles now, the first death's first. */
  over(tiles: readonly TileIndex[]): DeathView | null {
    const place = this.list.find((p) => tiles.some((t) => this.keeps(p, t)));
    if (place === undefined) return null;
    const seen = this.seen(place);
    return seen.beast !== 0 ? seen : { ...seen, beast: this.swimmer(place) };
  }

  /** The tiles the hall is kept from now; null while there are none. */
  shut(): ((tile: TileIndex) => boolean) | null {
    if (this.list.length === 0) return null;
    if (this.about.tick !== this.now) this.about = { tick: this.now, beasts: new Map() };
    if (this.about.shut === undefined) {
      const held = this.list.filter((p) => this.bodyWaits(p) || this.workWaits(p) || this.swimmer(p) !== 0);
      this.about.shut = held.length === 0 ? null : (tile) => held.some((p) => this.keeps(p, tile));
    }
    return this.about.shut;
  }

  seen(place: DeathPlace): DeathView {
    return { ...place, beast: this.beastAt(place), until: this.until(place), waits: this.bodyWaits(place) };
  }

  /** The place where a dwarf fell, while it is kept in mind. */
  of(dwarfId: EntityId): DeathPlace | undefined {
    return this.list.find((p) => p.id === dwarfId);
  }

  /** What the player says of a body; false when it says nothing new. */
  say(place: DeathPlace, how: FetchDeadHow): boolean {
    if (how === (place.how ?? 'wait')) return false;
    if (how === 'wait') delete place.how;
    else place.how = how;
    this.about.tick = -1;
    return true;
  }

  /**
   * Each hour: a place is forgotten once its days are over and nothing is about there. Those whose days are over with the
   * beast still about and no word from the player are returned, once each: somebody is about to go. One whose body is
   * in its grave by then, or eaten, has nobody going for it.
   */
  look(): DeathView[] {
    if (this.list.length === 0) return [];
    this.list.splice(0, this.list.length, ...this.list.filter((p) => this.now < this.until(p) || this.beastAt(p) !== 0));
    this.about.tick = -1;
    const due = this.list.filter((p) => p.told !== true && p.how === undefined && this.now >= this.until(p));
    for (const p of due) p.told = true;
    return due.filter((p) => this.lies(p.id)).map((p) => this.seen(p));
  }

  /** Whether the body of a dead dwarf still lies somewhere, for somebody to fetch: not buried or burned in the days of waiting, nor eaten. */
  private lies(dwarfId: EntityId): boolean {
    if (!this.view.readers.has('14')) return true;
    const dead = this.view.readers.of<BuildingsReader>('14').hallDead().find((d) => d.id === dwarfId);
    return dead === undefined || (!dead.buried && this.view.world.entities.alive(dead.corpseId));
  }

  load(list: readonly DeathPlace[]): void {
    this.list.splice(0, this.list.length, ...list.map((p) => ({ ...p })));
    this.about.tick = -1;
  }
}
