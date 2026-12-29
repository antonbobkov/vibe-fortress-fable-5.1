/**
 * Fights of the hall's own raids by chance, each played to its true end: whoever and whatever went in comes out once, what lay there is
 * taken or left and never both, and the record plays the same fight again (`02-systems/27-sorties.md` § The fight).
 *
 * The hall, the orders and what the place is like (a second visit, things of the hall's, cages) are drawn from the seed.
 */

import { Pocket } from '@app/pocket';
import { sortieRecord } from '@app/sortie-record';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { pocketClock, type CrossingRow, type PocketGood, type PocketInput, type PocketMarks, type PocketOurs, type PocketResult } from '@core/pocket';
import type { Registry } from '@core/registry';
import { serializeJson } from '@core/serialize';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { placeKey, type SortieOrder } from '@systems/sorties';
import { PLACE_WAVE_BUILT } from '@systems/sorties/constants';
import { TURN_BACKS } from '@systems/sorties/order';
import { TALE_LINES_HOLD, TALE_LINES_MOST, writeTale } from '@systems/sorties/tale';
import type { ArenaSquad } from '../../scenarios/wild-squad-arena';
import { dice } from './raids-fuzz';
import { raidHall } from './raid-hall';

export interface FightsRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
}

const key = (g: { readonly what: string; readonly good?: string; readonly material?: string; readonly quality?: number; readonly art?: { readonly design: { readonly name: string } } }): string =>
  `${g.what}/${g.good ?? ''}/${g.material ?? ''}/${g.quality ?? 1}/${g.art?.design.name ?? ''}`;

const sum = (rows: readonly { readonly count: number }[]): number => rows.reduce((n, r) => n + r.count, 0);

/** What is wrong with the end of a fight, read against its record. */
export function wrongWith(input: PocketInput, r: PocketResult): string[] {
  const out: string[] = [];
  const say = (text: string): void => { out.push(text); };
  const part = (row: CrossingRow, name: string): Record<string, unknown> => (row.components[name] ?? {}) as Record<string, unknown>;
  const people = input.party.rows.filter((row) => row.components['Attributes'] !== undefined).map((row) => row.id);
  const animals = input.party.rows.filter((row) => row.kind !== 'item' && row.components['Attributes'] === undefined).map((row) => row.id);
  const things = input.party.rows.filter((row) => row.kind === 'item').map((row) => row.id);

  // The people: each in one list, and his fate the same.
  const ends = new Map<EntityId, string[]>(people.map((id) => [id, []]));
  for (const [end, ids] of [['home', r.home], ['left', r.left.map((x) => x.id)], ['taken', r.taken.map((x) => x.id)], ['dead', r.dead.map((x) => x.id)]] as const) {
    for (const id of ids) if (ends.has(id)) ends.get(id)!.push(end); else say(`${id} is ${end} and did not go`);
  }
  for (const [id, at] of ends) {
    if (at.length !== 1) say(`one is ${at.join(' and ') || 'nowhere'}`);
    const fate = r.fates.filter((f) => f.id === id);
    if (fate.length !== 1 || fate[0]!.end !== at[0]) say(`one is ${at.join()} and his fate is ${fate.map((f) => f.end).join()}`);
  }
  for (const id of r.bodies) if (!r.dead.some((d) => d.id === id)) say('a body comes home of one who is not dead');
  const back = new Map(r.back.map((row) => [row.id, row]));
  if (back.size !== r.back.length) say('something comes back twice');
  for (const id of r.home) if (!back.has(id)) say('one is home and has no row');
  for (const id of people) if (back.has(id) && !r.home.includes(id) && !r.bodies.includes(id)) say('one has a row and is not home');

  // The things: each in one place, and on somebody who came.
  const lost = new Set(r.things.map((t) => t.id));
  if (lost.size !== r.things.length) say('a thing is lost twice');
  for (const id of things) if (back.has(id) === lost.has(id)) say(`a thing is ${back.has(id) ? 'home and lost' : 'neither home nor lost'}`);
  const came = new Set<EntityId>([...r.home, ...r.bodies, ...animals.filter((id) => back.has(id))]);
  for (const row of r.back) {
    if (row.kind === 'item') {
      const { carriedBy, containerId } = part(row, 'Item') as { carriedBy: number; containerId: number };
      if (carriedBy !== 0 && !came.has(carriedBy)) say('a thing comes home with one who did not');
      if (containerId !== 0 && !back.has(containerId)) say('a thing comes home in one that did not');
      if (carriedBy === 0 && containerId === 0) say('a thing comes home with nobody');
      for (const inner of (part(row, 'Container')['contents'] ?? []) as EntityId[]) if (!back.has(inner)) say('a thing comes home that names one in it that did not');
    }
    const kit = part(row, 'Equipment') as { weapon?: number; shield?: number; quiver?: number; armor?: Record<string, number>; clothing?: Record<string, number> };
    for (const id of [kit.weapon ?? 0, kit.shield ?? 0, kit.quiver ?? 0, ...Object.values(kit.armor ?? {}), ...Object.values(kit.clothing ?? {})]) {
      if (id !== 0 && (part(back.get(id) ?? row, 'Item') as { carriedBy?: number }).carriedBy !== row.id) say('one has on what is not with him');
    }
  }

  // The holders.
  const h = r.holders;
  if (h.dead + h.fled + h.down + h.standing !== h.came) say(`the holders do not add up: ${JSON.stringify(h)}`);
  if (sum(r.slain.map((s) => ({ count: s.n }))) !== h.dead) say(`the slain are not the dead: ${JSON.stringify([r.slain, h.dead])}`);
  // The dead of an old hall whom the sunrise laid down count as standing: they rise again.
  if (r.outcome === 'won' && ((h.standing > 0 && input.ground.kind !== 'ruin') || r.left.length + r.taken.length > 0)) say(`won, with ${h.standing} standing, ${r.left.length} left and ${r.taken.length} taken`);
  if ((r.outcome === 'lost') !== (r.home.length === 0)) say(`${r.outcome} with ${r.home.length} home`);
  if (r.outcome === 'slipped_out' && r.seen) say('slipped out and seen');
  if (r.ticks > pocketClock(input.ground.kind).max) say('the fight is past its time');

  // The goods: what is taken and what is left are what lay there.
  const goods = input.goods ?? [];
  if (r.remains.length !== goods.length) say('the goods are left in another list');
  goods.forEach((g, k) => {
    const left = r.remains[k]?.count ?? -1;
    if (left < 0 || left > g.count) say(`of ${g.count} ${key(g)} ${left} are left`);
  });
  const lies = new Map<string, number>();
  const went = new Map<string, number>();
  goods.forEach((g, k) => { if (g.good !== undefined) { lies.set(key(g), (lies.get(key(g)) ?? 0) + g.count); went.set(key(g), (went.get(key(g)) ?? 0) + g.count - (r.remains[k]?.count ?? 0)); } });
  for (const [what, n] of went) {
    const had = sum(r.takings.filter((t) => key(t) === what));
    if (had < n) say(`${n} of ${what} are gone from the place and ${had} came home`);
    if (had > n && (what.startsWith('artifact') || what.startsWith('animal'))) say(`${had} of ${what} came home and ${n} are gone from the place`);
  }
  if (r.home.length === 0 && r.takings.length > 0) say('nobody is home and something is taken');
  const cages = sum(r.takings.filter((t) => t.what === 'animal' && goods.some((g) => g.what === 'animal' && g.on === 'pool' && g.good === t.good)));
  if (cages > (input.cages ?? 0)) say(`${cages} newts in ${input.cages ?? 0} cages`);

  // Whom they held, and what was the hall's.
  const captives = (input.captives ?? []).map((c) => JSON.stringify(c));
  for (const c of r.freed) { const at = captives.indexOf(JSON.stringify(c)); if (at < 0) say('one is freed who was not held'); else captives.splice(at, 1); }
  for (const o of r.ours ?? []) { const row = input.ours?.find((x) => x.key === o.key); if (row === undefined || o.count < 1 || o.count > row.count) say(`${o.count} of the hall's ${JSON.stringify(row)}`); }
  if (new Set((r.ours ?? []).map((o) => o.key)).size !== (r.ours ?? []).length) say("a thing of the hall's is brought away twice");
  if (r.home.length === 0 && (r.ours ?? []).length > 0) say("nobody is home and a thing of the hall's is");

  let last = 0;
  for (const m of r.moments) { if (m.at < last || m.at > r.ticks) say(`the moment ${m.kind} is out of its time`); last = m.at; }
  return [...new Set(out)];
}

/** What § The tale promises of every tale: the road, the going in, each who fell and how many came home, and words with nothing missing. */
export function wrongTale(input: PocketInput, r: PocketResult, registry: Registry): string[] {
  const went = input.party.squads.reduce((n, s) => n + s.members.length, 0) + input.party.hands.length;
  const tale = writeTale(input, r, { place: 'Crow Hill', days: 3, way: 'ne', left: input.startTick, went, beasts: [], lost: r.home.length === 0, nth: r.ticks % 7, seed: input.seed, name: () => 'Dorin Tin' }, registry);
  const text = tale.map((l) => l.text).join(' ');
  const out: string[] = [];
  if (tale.length > (input.ground.kind === 'hold' ? TALE_LINES_HOLD : TALE_LINES_MOST)) out.push(`the tale has ${tale.length} lines`);
  for (const beat of ['road', 'in.', 'home.']) if (!tale.some((l) => l.beat.startsWith(beat))) out.push(`the tale has no ${beat} (${tale.map((l) => l.beat).join()})`);
  if (/[{}]|undefined|NaN| {2}| ,/.test(text) || tale.some((l) => l.text === '')) out.push(`the tale says "${tale.find((l) => l.text === '' || /[{}]|undefined|NaN| {2}| ,/.test(l.text))?.beat}: ${text.slice(0, 300)}"`);
  for (const d of r.dead) {
    const name = (input.party.rows.find((row) => row.id === d.id)?.components['Creature'] as { name?: string } | undefined)?.name ?? '';
    if (!text.includes(name.split(' ')[0] as string)) out.push(`the tale does not name one who fell (${tale.map((l) => l.beat).join()})`);
  }
  return out;
}

const OURS: readonly Omit<PocketOurs, 'key'>[] = [
  { what: 'item', good: 'bar', material: 'silver', count: 6 }, { what: 'item', good: 'axe', material: 'steel', quality: 4, count: 1 },
  { what: 'animal', good: 'goat', count: 1, name: 'Bim' }, { what: 'animal', good: 'mule', count: 1 }, { what: 'body', good: 'dwarf', count: 1, name: 'Urist' },
];

export function playFights(options: { readonly seed: number; readonly fights: number }): FightsRun {
  const { seed, fights } = options;
  const roll = dice(`fights/${seed}`);
  const pick = <T>(from: readonly T[]): T => from[roll(from.length)] as T;
  const kinds = [['goblin_hold', 'settlement'], ['bandit_camp', 'goblin_camp'], ['old_hall', 'barrow_field'], ['beast_lair', 'goblin_camp'], ['settlement', 'bandit_camp'], ['beast_cave']][seed % 6] as string[];
  const squad = pick<ArenaSquad>(['iron5-skilled', 'steel', 'copper', 'iron5']);
  const h = raidHall({ squad, home: 10, near: kinds, peril: pick([2, 3, 4]), startTick: roll(4) * TICKS_PER_YEAR + roll(100) * TICKS_PER_DAY });
  const { w } = h;
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  h.system().wave = PLACE_WAVE_BUILT;
  const ctx = { world: w.game.world, tick: w.game.tick, registry: w.game.registry, readers: w.readers, emit: () => undefined } as unknown as TickContext;
  const places = h.system().inReach().filter((p) => kinds.includes(p.kind));
  for (const p of places) if (h.reader().place(placeKey(p)) === undefined) h.system().learn(p, 'known', 'traders', ctx, 'hillfolk');
  const seenBefore = new Map<string, { goods: readonly PocketGood[]; marks?: PocketMarks; gone: number }>();
  const handler = h.home[2]!;
  const skills = w.game.world.entities.get(handler, C.Skills);
  if (skills !== undefined) skills.level[w.game.registry.table('skills').index('animal_care')] = 5;
  for (let n = 0; n < fights && faults.length < 20; n += 1) {
    const place = pick(places);
    const order: SortieOrder = {
      place: placeKey(place), way: pick(['storm', 'sneak'] as const), turnBack: pick(TURN_BACKS), squads: [h.squad], members: [],
      hands: h.home.slice(0, 3).filter(() => roll(2) === 0).slice(0, 2), beasts: h.mules.filter(() => roll(2) === 0), first: roll(2) === 0 ? [pick(['captive', 'arms', 'ember_newt', 'bone_pile', 'artifact', 'gem'])] : [], confirmed: [],
    };
    const real = sortieRecord(w.game, order, w.tick + 3 * TICKS_PER_DAY, n + 1);
    if (real === null) { count('no record'); continue; }
    const before = roll(3) > 0 ? seenBefore.get(order.place) : undefined;
    const newts = real.ground.volcano === true && roll(2) === 0 ? [{ what: 'animal', good: 'ember_newt', count: 1 + roll(3), on: 'pool' }] : [];
    const input: PocketInput = {
      ...real, ...(roll(2) === 0 ? {} : { holders: real.holders.filter(() => roll(3) === 0) }),
      goods: [...(before?.goods ?? real.goods ?? []), ...(before === undefined ? newts : [])], cages: roll(4),
      ...(before?.marks === undefined ? {} : { ground: { ...real.ground, marks: before.marks } }),
      ...(roll(2) === 0 ? {} : { ours: OURS.filter(() => roll(2) === 0).map((o, k) => ({ key: `line/${k}`, ...o })) }),
      ...(roll(3) === 0 && ['camp', 'stockade', 'steading', 'hold'].includes(real.ground.kind) ? { captives: [...(real.captives ?? []), { species: 'dwarf', who: 77 }, { species: 'human' }].slice(0, 3) } : {}),
    };
    const what = `${place.kind} ${order.way} ${order.turnBack}${before === undefined ? '' : ' again'} (seed ${seed}, fight ${n})`;
    let r: PocketResult;
    try {
      r = new Pocket(input).seal();
      count(`${place.kind}.${r.outcome}`);
      for (const f of [...wrongWith(input, r), ...wrongTale(input, r, w.game.registry)]) faults.push(`${what}: ${f}`);
      const again = new Pocket(JSON.parse(serializeJson(input)) as PocketInput);
      while (!again.runTo(again.ticks + 1 + roll(40)));
      if (serializeJson(again.result()) !== serializeJson(r)) faults.push(`${what}: the record plays another fight`);
    } catch (e) {
      faults.push(`${what}: ${String((e as Error).stack).slice(0, 500)}`);
      continue;
    }
    seenBefore.set(order.place, { goods: r.remains, ...(r.marks === undefined ? {} : { marks: r.marks }), gone: r.holders.dead });
  }
  return { faults, counts };
}
