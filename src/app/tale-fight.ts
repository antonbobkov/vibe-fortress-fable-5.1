/**
 * The fight of a tale, fought again for the tale's screen (`ui/sorties/tale-show.ts`; `02-systems/27-sorties.md` § The
 * tale). It is a {@link Pocket} of its own, made from the record the tale kept, so nothing that happens in it is of the
 * hall. The whole of it is fought once beside the screen (`fight-runner.ts`) before anything is shown: only a
 * fight that comes to the digest of the day it was told is the fight of the tale.
 *
 * Going back is fighting again from the beginning: a whole fight takes a third of a second or so.
 */

import type { PocketResult } from '@core/pocket';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { TilePoint } from '@render/map-view';
import type { TaleFight } from '@systems/sorties';
import { AnnouncementLog, type LogLine } from '@ui/announcements';
import type { TaleShow, TaleShowState } from '@ui/sorties/tale-show';
import type { Strings } from '@ui/strings';
import { FightRunner, type FightAsked } from './fight-runner';
import { Pocket } from './pocket';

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
}

export class TaleFightShow implements TaleShow {
  state: TaleShowState = 'asking';
  result: PocketResult | null = null;
  readonly people: readonly EntityId[];
  private pocket!: Pocket;
  private lines!: AnnouncementLog;
  private seen = new Map<EntityId, TilePoint>();
  /** A run to a place further on: its events are not shown as they pass. */
  private skipping = false;
  private readonly runner: FightRunner;
  private readonly asked: FightAsked;

  constructor(private readonly fight: TaleFight, private readonly options: TaleFightOptions) {
    const { party } = fight.input;
    this.people = [...party.squads.flatMap((s) => s.members), ...party.hands];
    this.begin();
    this.runner = options.runner ?? new FightRunner({ seats: 1 });
    this.asked = this.runner.ask(fight.input);
    this.asked.result.then((result) => this.known(result), () => this.known(null));
  }

  private known(result: PocketResult | null): void {
    this.result = result;
    this.state = result?.digest === this.fight.digest ? 'ready' : 'changed';
    this.runner.close();
    this.options.changed();
  }

  /** The fight's first tick, with nothing of an earlier run left. */
  private begin(): void {
    const pocket = new Pocket(this.fight.input, this.options.registry);
    const { world } = pocket.game;
    this.pocket = pocket;
    this.seen = new Map();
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
      if (!this.skipping) this.options.events?.(events);
    });
    this.look();
  }

  private look(): void {
    const { entities } = this.pocket.game.world;
    for (const id of entities.with(C.Position)) {
      const p = entities.get(id, C.Position);
      if (p !== undefined && entities.has(id, C.Creature)) this.seen.set(id, { x: p.x, y: p.y, z: p.z });
    }
  }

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

  foes(): readonly { readonly species: string; readonly of: number; readonly left: number }[] {
    const { entities } = this.pocket.game.world;
    const rows = new Map<string, { species: string; of: number; left: number }>();
    this.pocket.foes.forEach((id, k) => {
      const species = this.fight.input.holders[k]?.species ?? '';
      const row = rows.get(species) ?? { species, of: 0, left: 0 };
      row.of += 1;
      if (entities.alive(id) && entities.has(id, C.Position)) row.left += 1;
      rows.set(species, row);
    });
    return [...rows.values()];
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
    this.asked.drop();
    this.runner.close();
  }
}
