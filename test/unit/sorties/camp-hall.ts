/** A hall that raids a camp (T-1655): `raidHall` with wave 2 switched on, which knows the nearest camp of each kind, and fights whose end is given. */

import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { PocketCaptive, PocketInput, PocketResult } from '@core/pocket';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import { placeKey } from '@systems/sorties';
import type { ThreatsStateV1, ThreatsSystem } from '@systems/threats';
import type { SortieWords } from '@ui/sorties/words';
import { Strings } from '@ui/strings';
import { raidHall, type RaidHall } from './raid-hall';

export type CampKind = 'bandit_camp' | 'goblin_camp' | 'old_hall' | 'barrow_field' | 'beast_lair' | 'settlement' | 'goblin_hold';

export interface CampHall extends RaidHall {
  camp(kind: CampKind): string;
  /** The next raids end so, whatever the fight was; null: as they are fought. */
  ends(end: CampEnd | null): void;
  /** Raid a camp and wait until the party is told of. */
  raid(kind: CampKind, more?: Parameters<RaidHall['send']>[0]): void;
  pass(days: number): void;
  events: GameEvent[];
  words(): SortieWords;
  /** What the goblins owe the hall is due today. */
  owedNow(): void;
}

export interface CampEnd {
  readonly outcome?: PocketResult['outcome'];
  readonly seen?: boolean;
  /** Those the people of the place keep. */
  readonly taken?: readonly EntityId[];
  readonly freed?: readonly PocketCaptive[];
  /** Holders still on their feet, and holders killed. */
  readonly standing?: number;
  readonly slain?: PocketResult['slain'];
  readonly takings?: PocketResult['takings'];
  /** What of the place is opened, laid to rest or spent; and those of it who never rose. */
  readonly marks?: PocketResult['marks'];
  readonly waiting?: number;
  /** Those still standing the sunrise laid down. */
  readonly laid?: true;
  /** Wounds of the taken, as the fight left him. */
  readonly hurt?: (body: Record<string, unknown>) => Record<string, unknown>;
}

/** The hall's own things that somebody of the party has on or carries, by the record of what went. */
const thingsOf = (input: PocketInput, id: EntityId): EntityId[] =>
  input.party.rows.filter((row) => row.kind === 'item' && Number((row.components[C.Item.name] as { carriedBy: string | number }).carriedBy) === id).map((row) => row.id);

/** A fight nobody of the hall was hurt in, but for what `end` says. */
function sealedAs(end: CampEnd, result: PocketResult, input: PocketInput): PocketResult {
  const taken = end.taken ?? [];
  const lost = new Set(taken.flatMap((id) => [id, ...thingsOf(input, id)]));
  const people = input.party.rows.filter((row) => row.components[C.Body.name] !== undefined && row.components['Attributes'] !== undefined).map((row) => row.id);
  const rowOf = (id: EntityId): PocketInput['party']['rows'][number] => input.party.rows.find((row) => row.id === id)!;
  return {
    ...result, outcome: end.outcome ?? 'turned_back', seen: end.seen ?? true, home: people.filter((id) => !taken.includes(id)), left: [], dead: [], bodies: [],
    taken: taken.map((id) => {
      const row = rowOf(id);
      return { id, tile: 1, row: end.hurt === undefined ? row : { ...row, components: { ...row.components, [C.Body.name]: end.hurt(row.components[C.Body.name] as Record<string, unknown>) } } };
    }),
    ...(end.laid === undefined ? {} : { moments: [...result.moments.filter((m) => m.kind !== 'laid'), { at: 5, kind: 'laid', what: 'restless_dead' }] }),
    freed: end.freed ?? [], holders: { came: 8, dead: 8 - (end.standing ?? 0), fled: 0, down: 0, standing: end.standing ?? 0, ...(end.waiting === undefined ? {} : { waiting: end.waiting }) }, ...(end.marks === undefined ? {} : { marks: end.marks }), slain: end.slain ?? [], takings: end.takings ?? [], remains: input.goods ?? [],
    back: input.party.rows.filter((row) => !lost.has(row.id)), things: [...lost].filter((id) => !taken.includes(id)).map((id) => ({ id, tile: 1 })),
  };
}

export function campHall(options: Parameters<typeof raidHall>[0] & { readonly kinds?: readonly CampKind[] } = {}): CampHall {
  const kinds = options.kinds ?? ['bandit_camp', 'goblin_camp'];
  const wave = options.kinds === undefined ? 2 : kinds.includes('settlement') ? 5 : kinds.includes('goblin_hold') ? 4 : 3;
  const h = raidHall({ near: [...kinds].reverse(), ...options });
  const { w } = h;
  const events: GameEvent[] = [];
  const on = (): void => { h.system().wave = wave; w.game.world.onEvents((some) => { events.push(...some); }); };
  on();
  const ctx = (): TickContext => ({ world: w.game.world, tick: w.game.tick, registry: w.game.registry, readers: w.readers, emit: (e: GameEvent) => w.game.world.events.emit(e as never) }) as unknown as TickContext;
  const key: Partial<Record<CampKind, string>> = {};
  for (const kind of kinds) {
    const place = h.system().inReach().find((p) => p.kind === kind)!;
    h.system().learn(place, 'known', 'traders', ctx(), 'hillfolk');
    key[kind] = placeKey(place);
  }
  w.step(1);
  let end: CampEnd | null = {};
  h.fated((result, input) => (end === null ? result : sealedAs(end, result, input)));
  const { reload } = h;
  /** An hour, with meals and ale enough on the first of each day: this hall has no kitchen, and what lies in the open spoils. */
  const hour = (): void => {
    if (w.game.tick % TICKS_PER_DAY < 50) for (const [good, material, at] of [['easy_meal', 'dimcap', 44], ['drink', 'ale', 46]] as const) {
      const short = 900 - w.readers.of<ItemsReader>('13').countAvailable({ type: w.game.registry.table('items').index(good) });
      if (short > 0) w.spawnItem(good, material, w.index(at, 54, Z), short, 1);
    }
    w.step(50);
  };
  return {
    ...h, events,
    words: () => ({ readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) }),
    owedNow: () => {
      const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
      const state = threats.serialize() as ThreatsStateV1;
      threats.deserialize({ ...state, owed: state.owed!.map((o) => ({ ...o, notBefore: w.game.tick })) } as never, ctx() as never);
    },
    camp: (kind) => key[kind]!,
    ends: (next) => { end = next; },
    reload: () => { reload(); on(); },
    raid: (kind, more = {}) => {
      const before = h.reader().sent().length;
      const said = h.send({ place: key[kind]!, ...more });
      if (said !== 'ok') throw new Error(said);
      for (let k = 0; k < 24 * 40 && h.reader().sent()[before]?.told === undefined; k += 1) hour();
      if (h.reader().sent()[before]?.told === undefined) throw new Error('they are not home');
      for (let k = 0; k < 24 * 3 && h.reader().current() !== undefined; k += 1) hour();
      w.step(1);
    },
    pass: (n) => { for (let k = 0; k < n * 24; k += 1) hour(); },
  };
}
