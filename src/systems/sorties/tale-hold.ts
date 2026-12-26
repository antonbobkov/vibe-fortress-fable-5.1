/** What the tale of a goblin hold tells besides what every tale does (`02-systems/27-sorties.md` § The tale, *Of a hold*): the wall, how they were through it, the walk, and the captain's end. */

import type { PocketInput, PocketMoment, PocketResult, PocketTaking } from '@core/pocket';
import type { EntityId } from '@core/types';
import { onCaptain } from './hold';

const CAPTAIN = 'gloam_captain';

/** The writer's hands, as far as they are needed here. */
export interface HoldTeller {
  tell(at: number, beat: string, weight: number, say?: () => Readonly<Record<string, string>>): void;
  name(id: EntityId): string;
  has(id: EntityId | undefined): id is EntityId;
  number(n: number): string;
  beast(species: string, n: number): string;
  good(taking: Pick<PocketTaking, 'good' | 'material' | 'count' | 'art'>): string;
}

/** A line that is told whenever there is room. */
const MUST = 100;

export function holdBeats(input: PocketInput, result: PocketResult, t: HoldTeller): void {
  const { moments } = result;
  const first = (kind: PocketMoment['kind']): PocketMoment | undefined => moments.find((m) => m.kind === kind);

  // ---------- the wall ----------
  const again = first('keg_up');
  if (again !== undefined && t.has(again.who) && t.has(again.by)) tellTwo(t, again, 'keg_up', 92);
  const gate = first('gate');
  if (gate !== undefined && t.has(gate.who)) {
    const { who, what, n = 0 } = gate;
    t.tell(gate.at, `gate.${what}`, MUST, () => ({ who: t.name(who) }));
    if (n > 0) t.tell(gate.at, n === 1 ? 'gate.under.one' : 'gate.under.many', 58, () => ({ n: t.number(n), foes: t.beast('gloam_warrior', n) }));
  } else if (gate === undefined && input.way !== 'sneak' && result.holders.came > 0) t.tell(result.ticks, 'gate.stood', MUST);
  const over = first('over');
  if (over !== undefined && t.has(over.who)) t.tell(over.at, 'over', 96, () => ({ who: t.name(over.who as EntityId) }));

  // ---------- its people ----------
  const pen = first('pen');
  if (pen !== undefined) t.tell(pen.at, 'pen', 63, () => ({ beasts: t.beast(pen.what ?? '', pen.n ?? 2) }));
  const walk = first('walk');
  if (walk !== undefined && moments.some((m) => m.kind === 'holder_died' && m.what === 'gloam_archer' && m.at <= walk.at && t.has(m.by))) t.tell(walk.at, 'walk', 61);
  const captains = input.holders.filter((h) => h.species === CAPTAIN).length;
  const slain = moments.filter((m) => m.kind === 'holder_died' && m.what === CAPTAIN);
  const last = slain.at(-1);
  const taken = result.takings.find((g) => g.what === 'artifact' && g.art !== undefined);
  if (last !== undefined) {
    const { by } = last;
    const beat = slain.length === captains ? 'captain.last' : 'captain.one';
    if (t.has(by)) t.tell(last.at, beat, 84, () => ({ who: t.name(by) }));
    else t.tell(last.at, `${beat}.bled`, 70);
  } else if (first('postern')?.what === CAPTAIN) t.tell(first('postern')?.at ?? 0, 'captain.ran', 60);
  // What he had is home with them, or it is not.
  if (taken !== undefined) t.tell((last ?? first('held'))?.at ?? result.ticks, 'captain.had', 94, () => ({ thing: t.good(taken) }));
  else {
    const had = input.goods?.find((g) => onCaptain(g) && g.count > 0 && g.art !== undefined);
    if (had?.art !== undefined && result.seen) t.tell(result.ticks, 'captain.has', 56, () => ({ thing: had.art?.design.name ?? '' }));
  }
}

function tellTwo(t: HoldTeller, m: PocketMoment, beat: string, weight: number): void {
  t.tell(m.at, beat, weight, () => ({ by: t.name(m.by as EntityId), who: t.name(m.who as EntityId) }));
}
