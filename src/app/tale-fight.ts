/**
 * The fight of a tale, shown again for the tale's screen (`ui/sorties/tale-show.ts`; `02-systems/27-sorties.md` § The
 * tale). Nothing that happens in it is of the hall. What is shown is the film that was made of it
 * (`pocket-film.ts`), and nothing is fought.
 *
 * A tale from before there were films has only the record of its fight, and is fought again from that on a {@link Pocket}
 * of its own. The whole of it is fought once beside the screen (`fight-runner.ts`) before anything is shown: only a
 * fight that comes to the digest of the day it was told is the fight of the tale.
 *
 * Going back is going there from the beginning: a whole fight takes a third of a second or so, a film less.
 */

import type { PocketOurs } from '@core/pocket';
import { seasonOf } from '@core/calendar';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { FilmReel } from '@core/film';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { TilePoint } from '@render/map-view';
import { endOfFilm, type FilmedEnd, type TaleFight } from '@systems/sorties';
import { AnnouncementLog, type LogLine } from '@ui/announcements';
import type { TaleShow, TaleShowState } from '@ui/sorties/tale-show';
import type { Strings } from '@ui/strings';
import { FightRunner, type FightAsked } from './fight-runner';
import { Pocket } from './pocket';
import { FilmStage, type FightStage } from './pocket-film';
import { LAND, talePlace, type TalePlace, toPlace } from './tale-place';
import { eventsThere, taleReaders, type TaleLights } from './tale-readers';

/** What the hall's log says so that the player may do something about it: here it is past doing. */
const ADVICE: ReadonlySet<string> = new Set(['NoDressing', 'NoMedic']);

export interface TaleFightOptions {
  readonly registry: Registry;
  readonly strings: Strings;
  /** Something a screen shows has changed without its asking: the whole fight is known. */
  readonly changed: () => void;
  /** What happened on the small map, for the picture of it; never the hall's screens, sounds or log. */
  readonly events?: (events: readonly GameEvent[]) => void;
  readonly runner?: FightRunner;
  /** The land the place lies in, a biome, when the hall still knows the place. */
  readonly biome?: string;
}

export class TaleFightShow implements TaleShow {
  state: TaleShowState = 'asking';
  result: FilmedEnd | null = null;
  readonly people: readonly EntityId[];
  readonly ours: readonly PocketOurs[];
  private pocket!: FightStage;
  private reel: FilmReel | null = null;
  private readonly place: TalePlace;
  private dressed!: ReaderSet;
  private lights: TaleLights = { torches: [], bearers: [] };
  private lines!: AnnouncementLog;
  cage: TilePoint | null = null;
  private seen = new Map<EntityId, TilePoint>();
  /** A run to a place further on: its events are not shown as they pass. */
  private skipping = false;
  private runner: FightRunner | null = null;
  private asked: FightAsked | null = null;

  constructor(private readonly fight: TaleFight, private readonly options: TaleFightOptions) {
    const { party } = fight.input;
    this.ours = fight.input.ours ?? [];
    this.people = [...party.squads.flatMap((s) => s.members), ...party.hands];
    this.reel = this.readFilm();
    const land = { season: seasonOf(fight.input.startTick), ...(options.biome === undefined ? {} : { biome: options.biome }) };
    this.place = talePlace(fight.input, options.registry, land, this.reel === null ? undefined : new FilmStage(this.reel, fight.input, options.registry).ground);
    this.begin();
    if (this.reel !== null) {
      this.result = fight.film?.end ?? null;
      this.state = 'ready';
      return;
    }
    this.runner = options.runner ?? new FightRunner({ seats: 1 });
    this.asked = this.runner.ask(fight.input);
    this.asked.result.then((result) => this.known(result === null ? null : endOfFilm(result)), () => this.known(null));
  }

  /** The film, where there is one that this version can show to its end. */
  private readFilm(): FilmReel | null {
    const film = this.fight.film?.film;
    if (film === undefined) return null;
    try {
      const reel = new FilmReel(film, this.options.registry);
      new FilmStage(reel, this.fight.input, this.options.registry).runTo(Infinity);
      return reel;
    } catch {
      return null;
    }
  }

  private known(result: FilmedEnd | null): void {
    this.result = result;
    this.state = result?.digest === this.fight.digest ? 'ready' : 'changed';
    this.runner?.close();
    this.options.changed();
  }

  /** The fight's first tick, with nothing of an earlier run left. */
  private begin(): void {
    const pocket = this.reel === null ? new Pocket(this.fight.input, this.options.registry) : new FilmStage(this.reel, this.fight.input, this.options.registry);
    const { world } = pocket.game;
    this.pocket = pocket;
    this.lights = { torches: [], bearers: [] };
    this.dressed = taleReaders(world.readers, this.place, () => this.lights, pocket);
    this.seen = new Map();
    this.cage = null;
    this.lines = new AnnouncementLog(this.options.strings, this.options.registry);
    this.lines.register(world.registrations.announcements);
    world.onEvents((events) => {
      const at = world.calendar.tick;
      for (const e of events) {
        if (ADVICE.has(e.type)) continue;
        // Why nobody bound the wound is advice as well.
        const said = 'untreated' in e ? { ...e, untreated: undefined } : e;
        if (this.lines.engage(said, world.readers, at) === null) this.lines.announce(said, world.readers, at);
      }
      if (!this.skipping) this.options.events?.(eventsThere(events));
    });
    this.look();
  }

  private look(): void {
    const { entities } = this.pocket.game.world;
    for (const id of entities.with(C.Position)) {
      const p = entities.get(id, C.Position);
      if (p !== undefined && entities.has(id, C.Creature)) this.seen.set(id, { x: p.x, y: p.y, z: p.z });
    }
    for (const m of this.result?.moments ?? []) if (m.kind === 'freed' && m.by !== undefined && m.at === this.pocket.ticks) this.cage = this.seen.get(m.by) ?? this.cage;
    this.light();
  }

  /**
   * The party's lights: two of it carry one in the dark, and it leaves a torch wherever the place has room for one and it
   * comes by. A party that sneaks shows none until it is heard.
   */
  private light(): void {
    const { entities } = this.pocket.game.world;
    const { map, calendar } = this.dressed;
    const { torches, bearers } = this.lights;
    const quiet = this.fight.input.way === 'sneak' && !this.pocket.heard;
    const up = quiet ? [] : this.people.flatMap((id) => {
      const p = entities.get(id, C.Position);
      return p === undefined || entities.get(id, C.Body)?.conscious === false ? [] : [p];
    });
    const planted = this.place.torches.filter((i) => torches.includes(i) || up.some((p) => {
      const t = map.unpack(i);
      return t.z === p.z && Math.max(Math.abs(t.x - LAND - p.x), Math.abs(t.y - LAND - p.y)) <= 3;
    }));
    const { map: small } = this.pocket.game;
    const carried = [...new Set([up[0], up[up.length - 1]])].flatMap((p) => {
      if (p === undefined) return [];
      const i = small.index(p.x, p.y, p.z);
      return calendar.isDaylight && map.isOutdoor(toPlace(i)) ? [] : [i];
    });
    if (planted.length !== torches.length || carried.length !== bearers.length || carried.some((i, k) => i !== bearers[k])) this.lights = { torches: planted, bearers: carried };
  }

  /** The place as the picture shows it: `tale-readers.ts`. */
  get picture(): ReaderSet { return this.dressed; }

  get readers(): ReaderSet { return this.pocket.game.world.readers; }
  get tick(): number { return this.pocket.ticks; }
  get log(): readonly LogLine[] { return this.lines.lines; }

  lastSeen(id: EntityId): TilePoint | null {
    return this.seen.get(id) ?? null;
  }

  nameOf(id: EntityId): string {
    const row = this.fight.input.party.rows.find((r) => r.id === id)?.components[C.Creature.name] as { readonly name?: string } | undefined;
    return row?.name ?? this.readers.entities.get(id, C.Creature)?.name ?? '';
  }

  foes(): readonly { readonly species: string; readonly of: number; readonly left: number; readonly guards?: true }[] {
    const { entities } = this.pocket.game.world;
    const rows = new Map<string, { species: string; of: number; left: number }>();
    // Whom the sunrise laid down is not gone: of that kind those are missing whom somebody struck down.
    const past = (this.result?.moments ?? []).filter((m) => m.at <= this.pocket.ticks);
    const laid = past.find((m) => m.kind === 'laid')?.what;
    this.pocket.foes.forEach((id) => {
      const species = this.pocket.holderOf(id)?.species ?? '';
      const row = rows.get(species) ?? { species, of: 0, left: 0 };
      row.of += 1;
      // One who lies senseless holds nothing any more: the tale has none of him standing.
      if (entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false) row.left += 1;
      rows.set(species, row);
    });
    const lain = laid === undefined ? undefined : rows.get(laid);
    if (lain !== undefined) lain.left = lain.of - past.filter((m) => m.kind === 'holder_died' && m.what === laid).length;
    return [...rows.values()].map((row) => (this.fight.input.ground.kind === 'steading' ? { ...row, guards: true as const } : row));
  }

  play(ticks: number): void {
    for (let k = 0; k < ticks && !this.pocket.done; k += 1) {
      this.pocket.runTo(this.pocket.ticks + 1);
      this.look();
    }
  }

  seek(tick: number): void {
    const to = Math.max(0, Math.min(tick, this.result?.ticks ?? tick));
    if (to === this.tick) return;
    this.skipping = true;
    if (to < this.tick) this.begin();
    this.play(to - this.tick);
    this.skipping = false;
  }

  close(): void {
    this.asked?.drop();
    this.runner?.close();
  }
}
